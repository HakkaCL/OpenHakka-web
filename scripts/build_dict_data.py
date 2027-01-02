#!/usr/bin/env python3
"""Build static sharded data bundles for `OpenHakka-web` (openhakka.com).

Data sources (all openly licensed — zero copyrighted modern dictionary glosses):
- HakkaCL/to-hakka (CC BY 4.0): Standard Huiyang chars/words + simp/trad bridge
- HakkaCL/Hakka-Char-Tables (CC BY 4.0 / HKILANG MIT): 10 core character tables
- HakkaCL/Hakka-Word-Tables (CC BY 4.0 / HKILANG MIT): 9 core fieldwork word tables
- HakkaCL/Hakka-CLDF (CC BY 4.0): 231 Hakka & She varieties + Middle Chinese positions
- CC-CEDICT (CC BY-SA 4.0): general Chinese-English glosses (Grade C)
- English Wiktionary via kaikki.org (CC BY-SA 4.0): Hakka-tagged senses (Grade B)
  and general Chinese/dialect senses (Grade C)
- Chinese Wiktionary via kaikki.org zh-extract (CC BY-SA 4.0): Hakka-tagged
  Chinese senses (Grade B) and general Chinese senses (Grade C)
- Zenodo 24754884 / SynDict and contributors (薪典及貢獻者, © 2026, `梅惠客家話詞表.csv`, CC BY-SA 4.0):
  Meizhou–Huizhou Hakka senses, Mandarin equivalents, synsets & examples (Grade B)
- HakkaCL/Hakka-CLDF `MC_Readings` (CC0 1.0 upstream): complete 廣韻 positions
  and 反切 per character, compiled from nk2028/tshet-uinh-data
- HakkaCL/OpenHakka-Glossary v0.1.1 (`data/glossary.tsv`, CC BY 4.0): Pan-Hakka vernacular A/B-grade entries, synsets & 1:1 Hakka–English parallel examples
- Hakka Wikipedia eval sentences (CC BY-SA 4.0, optional local source): KWIC examples

Outputs go to `public/data/` (gitignored) and `data/review/blank_panhakka_queue.tsv`.
Raw upstream downloads are cached in `.cache/` for fast deterministic rebuilds.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import io
import json
import math
import os
import re
import shutil
import struct
import sys
import tarfile
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE_DIR = ROOT / ".cache"
OUT_DIR = ROOT / "public" / "data"
GLOSSARY_TSV = ROOT / "data" / "glossary" / "core_hakka_glossary.tsv"
PANHAKKA_GLOSSARY_TSV = ROOT / "data" / "glossary" / "panhakka_original_glossary.tsv"
REVIEW_OUT_TSV = ROOT / "data" / "review" / "blank_panhakka_queue.tsv"
_WIKI_ENV = os.environ.get("OPENHAKKA_WIKI_TSV", "").strip()
_WIKI_KWIC_DEFAULT = ROOT / "data" / "corpus" / "hakka_wiki_kwic.tsv"
_WIKI_EVAL_FALLBACK = ROOT / "data" / "corpus" / "hakka_wiki_eval.tsv"
WIKI_LOCAL_FALLBACK = (
    Path(_WIKI_ENV)
    if _WIKI_ENV
    else (_WIKI_KWIC_DEFAULT if _WIKI_KWIC_DEFAULT.exists() else _WIKI_EVAL_FALLBACK)
)

# Xu Zhaoquan (徐兆泉)《臺灣四縣腔‧海陸腔客家話辭典》 (2009, 南天書局, CC BY-SA 4.0)
# Digital conversion via Taiwanese-Corpus/moedict-data-tiengong (Audrey Tang, CC0).
TIENGONG_REPO = "Taiwanese-Corpus/moedict-data-tiengong"
TIENGONG_COMMIT = "52a8160"
TIENGONG_SRC_LABEL = "臺灣四縣腔‧海陸腔客語辭典（徐兆泉）"
TIENGONG_FILES: tuple[tuple[str, str], ...] = (
    ("四縣腔辭典.html", "四縣"),
    ("海陸腔辭典.html", "海陸"),
)
# Verified PUA mappings only (confirmed against 書名頁-序.doc & parse.p6):
# - U+E738 = 【例】 marker, U+E897..U+E8A0 = ①..⑩ sense numbers
# - U+E4EA = 𠊎 (first-person singular), U+E4E3 = 摎 (comitative/and)
TIENGONG_PUA_MAP: dict[str, str] = {
    "\ue738": "【例】",
    "\ue897": "①",
    "\ue898": "②",
    "\ue899": "③",
    "\ue89a": "④",
    "\ue89b": "⑤",
    "\ue89c": "⑥",
    "\ue89d": "⑦",
    "\ue89e": "⑧",
    "\ue89f": "⑨",
    "\ue8a0": "⑩",
    "\ue4ea": "𠊎",
    "\ue4e3": "摎",
}
_TIENGONG_PUA_RE = re.compile(r"[\ue000-\uf8ff\U000f0000-\U0010ffff]")
_TIENGONG_SINGLE_HDR_RE = re.compile(
    r"^([\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U000323af])\s*\(([^)]*)\)"
)
_TIENGONG_ENTRY_HEAD_RE = re.compile(
    r"([\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U000323af\ue000-\uf8ff]{2,12})$"
)
_TIENGONG_PINYIN_START_RE = re.compile(
    r"^[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔù]+\s"
)
_TIENGONG_INLINE_TAG_RE = re.compile(r"<[^>]+>")
_TIENGONG_BLOCK_SPLIT_RE = re.compile(r"</p>|</div>|<br\s*/?>", re.I)

UA = "OpenHakka-DictBuilder/0.1 (https://github.com/HakkaCL/OpenHakka-web)"
NUM_BUCKETS = 256
OPENCC_DIR = ROOT / "scripts" / "vendor" / "opencc"
CLDF_RELEASE_TAG = "v0.1.5"
TO_HAKKA_RELEASE_TAG = "v0.2.1"
CHAR_TABLES_RELEASE_TAG = "v1.0.1"
WORD_TABLES_RELEASE_TAG = "v1.0.1"
GLOSSARY_RELEASE_TAG = "v0.1.1"
# Hakka-Historical-Dicts publishes date snapshots; this snapshot contains
# rey1926 v0.5.0 and maciver1926 v0.4.0.
HIST_DICTS_RELEASE_TAG = "snapshot-2027.01.01"

SOURCE_REGISTRY_PATH = ROOT / "data" / "sources.json"
SOURCE_REGISTRY = json.loads(SOURCE_REGISTRY_PATH.read_text(encoding="utf-8"))
if SOURCE_REGISTRY.get("schemaVersion") != 1:
    raise RuntimeError(
        f"Unsupported source registry schemaVersion: {SOURCE_REGISTRY.get('schemaVersion')!r}"
    )
SOURCE_IDS = frozenset(SOURCE_REGISTRY["sources"])
PROVENANCE_SCHEMA_VERSION = 2

SID_CORE_GLOSSARY = "openhakka_core_glossary"
SID_PAN_GLOSSARY = "openhakka_pan_glossary"
SID_SYNDICT = "syndict2026meihui"
SID_TIENGONG = "hsu2009tiengong"
SID_WIKT_ZH = "wiktionary_zh"
SID_WIKT_EN = "wiktionary_en"
SID_CC_CEDICT = "cc_cedict"
SID_WIKIPEDIA_HAK = "wikipedia_hak"
SID_TO_HAKKA = "to_hakka"
SID_CHAR_TABLES = "hakkacl_char_tables"
SID_WORD_TABLES = "hakkacl_word_tables"
SID_CLDF = "hakkacl_cldf"
WORD_TABLE_SOURCE_IDS = {
    "to-hakka": SID_TO_HAKKA,
    "char": SID_CHAR_TABLES,
    "word": SID_WORD_TABLES,
}
CHAR_SOURCE_IDS = {
    "to-hakka": SID_TO_HAKKA,
    "char": SID_CHAR_TABLES,
}

# Pin the core HakkaCL pronunciation and glossary sources to release tags so a
# citation can identify the exact version that produced a build.
SOURCE_RELEASE_TAGS = {
    "to-hakka": TO_HAKKA_RELEASE_TAG,
    "char": CHAR_TABLES_RELEASE_TAG,
    "word": WORD_TABLES_RELEASE_TAG,
    "glossary": GLOSSARY_RELEASE_TAG,
}


def _require_source_id(source_id: str) -> str:
    if source_id not in SOURCE_IDS:
        raise ValueError(f"Unknown sourceId: {source_id!r}")
    return source_id


def _add_unique(values: list[str], value: str) -> None:
    if value not in values:
        values.append(value)


def _add_sourced_value(
    values: list[dict[str, object]],
    value: str,
    source_id: str,
    *,
    max_values: int | None = None,
) -> bool:
    """Add a value with provenance, merging sources for duplicate values.

    Existing values always receive the new source even when the list is at its
    maximum size. `max_values` only limits newly appended values.
    """
    _require_source_id(source_id)
    for item in values:
        if item["value"] == value:
            sources = item["sources"]
            if not isinstance(sources, list):
                raise TypeError("Sourced value has a non-list sources field")
            _add_unique(sources, source_id)
            return True
    if max_values is not None and len(values) >= max_values:
        return False
    values.append({"value": value, "sources": [source_id]})
    return True


def _validate_word_provenance(record: dict[str, object]) -> None:
    """Fail the build when any content field lacks a valid source attribution."""
    provenance = record.get("provenance")
    if not isinstance(provenance, dict):
        raise ValueError(f"{record.get('w')!r}: missing provenance object")
    headword_sources = provenance.get("headword")
    if not isinstance(headword_sources, list) or not headword_sources:
        raise ValueError(f"{record.get('w')!r}: missing headword provenance")
    for source_id in headword_sources:
        _require_source_id(str(source_id))
    for key in ("referenceReading", "conceptId"):
        if key in provenance:
            _require_source_id(str(provenance[key]))

    readings = record.get("d")
    if not isinstance(readings, dict):
        raise ValueError(f"{record.get('w')!r}: readings must be an object")
    for rows in readings.values():
        if not isinstance(rows, list):
            raise ValueError(f"{record.get('w')!r}: reading rows must be a list")
        for row in rows:
            if not isinstance(row, dict):
                raise ValueError(f"{record.get('w')!r}: reading row must be an object")
            _require_source_id(str(row.get("sourceId")))

    for field in ("gl", "ex"):
        rows = record.get(field)
        if rows is None:
            continue
        if not isinstance(rows, list):
            raise ValueError(f"{record.get('w')!r}: {field} must be a list")
        for row in rows:
            if not isinstance(row, dict):
                raise ValueError(f"{record.get('w')!r}: {field} row must be an object")
            _require_source_id(str(row.get("sourceId")))

    for field in ("md", "syn"):
        values = record.get(field)
        if values is None:
            continue
        if not isinstance(values, list):
            raise ValueError(f"{record.get('w')!r}: {field} must be a list")
        for item in values:
            if not isinstance(item, dict):
                raise ValueError(f"{record.get('w')!r}: {field} entries must be sourced objects")
            if not isinstance(item.get("value"), str):
                raise ValueError(f"{record.get('w')!r}: {field} value must be a string")
            sources = item.get("sources")
            if not isinstance(sources, list) or not sources:
                raise ValueError(f"{record.get('w')!r}: {field} item lacks sources")
            for source_id in sources:
                _require_source_id(str(source_id))


def _validate_char_provenance(char: str, record: dict[str, object]) -> None:
    """Validate that every sourced character field points at a registered source."""
    provenance = record.get("provenance")
    if not isinstance(provenance, dict):
        raise ValueError(f"{char!r}: missing provenance object")

    for field in ("zh", "en", "ex", "guangyun"):
        if field in provenance:
            _require_source_id(str(provenance[field]))

    for field in ("zh", "en", "ex"):
        if bool(record.get(field)) != (field in provenance):
            raise ValueError(f"{char!r}: {field} provenance does not match content")

    has_guangyun = any(field in record for field in ("mc", "mp", "mcf", "mce"))
    if has_guangyun != ("guangyun" in provenance):
        raise ValueError(f"{char!r}: guangyun provenance does not match content")

    readings = record.get("r")
    if readings is None:
        if "readings" in provenance:
            raise ValueError(f"{char!r}: readings provenance without readings")
        return
    if not isinstance(readings, dict):
        raise ValueError(f"{char!r}: readings must be an object")

    reading_sources = provenance.get("readings")
    if not isinstance(reading_sources, dict):
        raise ValueError(f"{char!r}: missing readings provenance")
    if set(reading_sources) != set(readings):
        raise ValueError(f"{char!r}: readings provenance does not match r")
    for source_id in reading_sources.values():
        _require_source_id(str(source_id))


def _load_opencc_table(name: str) -> dict[str, str]:
    """Load an OpenCC text dictionary, keeping the first (preferred) candidate."""
    table: dict[str, str] = {}
    with (OPENCC_DIR / name).open(encoding="utf-8") as fh:
        for line in fh:
            line = line.rstrip("\n")
            if not line or line.startswith("#") or "\t" not in line:
                continue
            src, dst = line.split("\t", 1)
            table[src] = dst.split(" ")[0]
    return table


def _load_opencc_candidates(name: str) -> dict[str, list[str]]:
    """Load all candidates (OpenCC STCharacters can be one-to-many)."""
    table: dict[str, list[str]] = {}
    with (OPENCC_DIR / name).open(encoding="utf-8") as fh:
        for line in fh:
            line = line.rstrip("\n")
            if not line or line.startswith("#") or "\t" not in line:
                continue
            src, dst = line.split("\t", 1)
            table[src] = [candidate for candidate in dst.split(" ") if candidate]
    return table


# OpenCC is the authority for *display* conversion.  The to-hakka bridge is
# intentionally kept separate below: it is a lookup lexicon (and contains
# variant→canonical shorthands), not a Simplified/Traditional standard.
OPENCC_TS_CHARS = _load_opencc_table("TSCharacters.txt")
OPENCC_TS_PHRASES = _load_opencc_table("TSPhrases.txt")
OPENCC_ST_CANDIDATES = _load_opencc_candidates("STCharacters.txt")
OPENCC_TS_MAX_PHRASE = max(map(len, OPENCC_TS_PHRASES), default=1)
OPENCC_SIMPLIFIED_TARGETS = set(OPENCC_TS_CHARS.values())


def _opencc_longest_match(
    text: str,
    chars: dict[str, str],
    phrases: dict[str, str],
    max_phrase: int,
) -> str:
    """Longest-match conversion (equivalent to OpenCC's dictionary pass here)."""
    out: list[str] = []
    i = 0
    n = len(text)
    while i < n:
        matched = False
        for size in range(min(max_phrase, n - i), 0, -1):
            chunk = text[i : i + size]
            if chunk in phrases:
                out.append(phrases[chunk])
                i += size
                matched = True
                break
            if size == 1 and chunk in chars:
                out.append(chars[chunk])
                i += 1
                matched = True
                break
        if not matched:
            out.append(text[i])
            i += 1
    return "".join(out)


def to_simp_display(text: str) -> str:
    """Canonical Simplified Chinese display form, with phrase-level disambiguation."""
    return _opencc_longest_match(
        text,
        OPENCC_TS_CHARS,
        OPENCC_TS_PHRASES,
        OPENCC_TS_MAX_PHRASE,
    )


def _canonicalize_variant(ch: str, canonical: dict[str, str]) -> str:
    seen: set[str] = set()
    while ch in canonical and ch not in seen:
        seen.add(ch)
        ch = canonical[ch]
    return ch


def to_trad_display_chars(ch: str, canonical: dict[str, str]) -> list[str]:
    """All Traditional candidates for a Simplified character, canonicalized."""
    forms: list[str] = []
    for candidate in OPENCC_ST_CANDIDATES.get(ch, [ch]):
        form = _canonicalize_variant(candidate, canonical)
        if form != ch and form not in forms:
            forms.append(form)
    return forms


def traditional_display_forms(
    ch: str,
    cedict_candidates: set[str],
    ch_is_cedict_headword: bool,
    canonical: dict[str, str],
) -> list[str]:
    """Choose the Traditional display candidates for one character.

    CC-CEDICT is used as the primary evidence because it lists actual
    Traditional headwords and their Simplified mapping.  This avoids turning
    OpenCC s2t's sense-specific alternatives (e.g. 旋→鏇) into a false 繁 link.
    OpenCC is only a fallback for rare Simplified characters absent from
    CC-CEDICT.  Pure variants (爲/麪/僞) are canonicalized or dropped.
    """
    opencc_forms = to_trad_display_chars(ch, canonical)
    if cedict_candidates:
        canonical_candidates = {
            _canonicalize_variant(candidate, canonical)
            for candidate in cedict_candidates
        }
        canonical_candidates.discard(ch)
        # Keep OpenCC's preference order for known forms, then append any
        # additional Traditional headwords attested by CC-CEDICT.
        ordered = [form for form in opencc_forms if form in canonical_candidates]
        ordered.extend(sorted(canonical_candidates - set(ordered)))
        return ordered
    if not ch_is_cedict_headword:
        return opencc_forms
    return []


def is_orthographic_variant(ch: str, pure_variants: set[str]) -> bool:
    """True for variant forms that are not themselves standard Simplified forms.

    Example: 眞 is a variant of 真, while 从 is both a variant of 從 and a
    standard Simplified character; only the former should suppress 簡/繁 links.
    """
    return ch in pure_variants and ch not in OPENCC_SIMPLIFIED_TARGETS

# Taiwan Hakka Affairs Council — 115年度《客語能力認證基本詞彙》 (CC BY-NC-ND 3.0 臺灣)
# Strictly isolated in public/data/hakka_cert_ncnd/ — NEVER mixed into core/search/annotator/review.
HAKKA_CERT_115_ODS: tuple[tuple[int, str, str], ...] = (
    (761, "基礎級", "四縣"), (762, "初級", "四縣"),
    (767, "基礎級", "海陸"), (768, "初級", "海陸"),
    (773, "基礎級", "大埔"), (774, "初級", "大埔"),
    (779, "基礎級", "饒平"), (780, "初級", "饒平"),
    (785, "基礎級", "詔安"), (786, "初級", "詔安"),
    (736, "中級", "四縣"), (737, "中高級", "四縣"),
    (741, "中級", "海陸"), (742, "中高級", "海陸"),
    (746, "中級", "大埔"), (747, "中高級", "大埔"),
    (751, "中級", "饒平"), (752, "中高級", "饒平"),
    (756, "中級", "詔安"), (757, "中高級", "詔安"),
)
HAKKA_CERT_LEVEL_ORDER = {"基礎級": 0, "初級": 1, "中級": 2, "中高級": 3}
HAKKA_CERT_DIALECT_ORDER = {"四縣": 0, "海陸": 1, "大埔": 2, "饒平": 3, "詔安": 4}
_CERT_SPLIT_RE = re.compile(r"[（()）【】\[\]/／]")
_ODS_NS = {
    "table": "urn:oasis:names:tc:opendocument:xmlns:table:1.0",
    "text": "urn:oasis:names:tc:opendocument:xmlns:text:1.0",
}


def should_skip_nc(cli_skip_nc: bool = False) -> bool:
    return cli_skip_nc or os.environ.get("OPENHAKKA_SKIP_NC", "").strip().lower() in ("1", "true", "yes")


def extract_cert_lookup_keys(raw_hw: str) -> list[str]:
    """Extract deduplicated lookup keys from a verbatim headword without modifying stored text."""
    seen: set[str] = set()
    out: list[str] = []
    for part in _CERT_SPLIT_RE.split(raw_hw.strip()):
        k = part.strip()
        if k and k not in seen:
            seen.add(k)
            out.append(k)
    return out


def _ods_cell_text(cell_el: ET.Element) -> str:
    ps = cell_el.findall("text:p", _ODS_NS)
    if ps:
        return "\n".join("".join(p.itertext()) for p in ps).strip()
    return "".join(cell_el.itertext()).strip()


def _natural_no_key(no: str) -> tuple[tuple[int, int | str], ...]:
    parts = re.split(r"(\d+)", no)
    return tuple((0, int(p)) if p.isdigit() else (1, p) for p in parts if p)


def parse_hakka_cert_ods(ods_path: Path, level: str, dialect: str) -> list[tuple[str, dict[str, object]]]:
    """Parse one official 115年度 Hakka Cert ODS sheet verbatim (9-col 中高級 or 10-col 基礎/初/中級)."""
    rep_attr = f"{{{_ODS_NS['table']}}}number-columns-repeated"
    rows_out: list[tuple[str, dict[str, object]]] = []
    with zipfile.ZipFile(ods_path) as zf:
        root = ET.fromstring(zf.read("content.xml"))
    tables = root.findall(".//table:table", _ODS_NS)
    if len(tables) != 1:
        raise ValueError(f"Expected 1 sheet in {ods_path.name}, found {len(tables)}")
    header: list[str] | None = None
    is_combined = False
    for r_el in tables[0].findall("table:table-row", _ODS_NS):
        vals: list[str] = []
        for c_el in r_el.findall("table:table-cell", _ODS_NS):
            rep = int(c_el.attrib.get(rep_attr, "1"))
            txt = _ods_cell_text(c_el)
            if rep > 20 and not txt:
                continue
            vals.extend([txt] * rep)
            if len(vals) > 15:
                break
        while vals and not vals[-1]:
            vals.pop()
        if not vals:
            continue
        if header is None:
            header = vals
            is_combined = (len(header) == 9) or (len(header) > 3 and "詞義/例句" in header[3])
            if not is_combined and len(header) < 10:
                raise ValueError(f"Unexpected header in {ods_path.name}: {header}")
            continue
        no = vals[0] if len(vals) > 0 else ""
        hw = vals[1] if len(vals) > 1 else ""
        if not hw:
            continue
        py = vals[2] if len(vals) > 2 else ""
        row: dict[str, object] = {"d": dialect, "hw": hw, "py": py}
        if is_combined:
            gx = vals[3] if len(vals) > 3 else ""
            tr = vals[4] if len(vals) > 4 else ""
            nt = vals[5] if len(vals) > 5 else ""
            pos1 = vals[6] if len(vals) > 6 else ""
            pos2 = vals[7] if len(vals) > 7 else ""
            cat = vals[8] if len(vals) > 8 else ""
            if gx:
                row["gx"] = gx
        else:
            g = vals[3] if len(vals) > 3 else ""
            e = vals[4] if len(vals) > 4 else ""
            tr = vals[5] if len(vals) > 5 else ""
            nt = vals[6] if len(vals) > 6 else ""
            pos1 = vals[7] if len(vals) > 7 else ""
            pos2 = vals[8] if len(vals) > 8 else ""
            cat = vals[9] if len(vals) > 9 else ""
            if g:
                row["g"] = g
            if e:
                row["e"] = e
        if tr:
            row["tr"] = tr
        if nt:
            row["nt"] = nt
        pos = [p for p in (pos1, pos2) if p]
        if pos:
            row["pos"] = pos
        if cat:
            row["cat"] = cat
        rows_out.append((no, row))
    return rows_out


# Public Domain historical dictionaries (from HakkaCL/Hakka-Historical-Dicts)
# Merged into public/data/hist_lex/x000..x255.json (one source block per dictionary).
HIST_LEX_SOURCES: tuple[tuple[str, str, str], ...] = (
    ("rey1926", "data/rey1926/rey1926.json.gz", "0.5.0"),
    ("maciver1926", "data/maciver1926/maciver1926.json.gz", "0.4.0"),
)


def _resolve_hist_lex_bundle(src_id: str, rel_path: str, version: str) -> Path | None:
    env_dir = os.environ.get("OPENHAKKA_HIST_LEX_DIR", "").strip()
    if env_dir:
        cand = Path(env_dir) / rel_path
        if cand.exists():
            return cand
    sibling = ROOT.parent / "Hakka-Historical-Dicts" / rel_path
    if sibling.exists():
        return sibling
    try:
        return download_cached(
            gh_raw_url(REPOS["hist-dicts"], rel_path, HIST_DICTS_RELEASE_TAG),
            f"hist_lex_{src_id}_{version}.json.gz",
            binary=True,
        )
    except Exception as exc:
        print(f"  [hist_lex] Warning: unable to fetch {src_id} ({rel_path}): {exc}", flush=True)
        return None


def build_hist_lex_shards(
    words_keys: set[str],
    char_keys: set[str],
) -> tuple[int, int, int]:
    """Load historical dictionary gzipped bundles and shard into public/data/hist_lex/x000..x255.json."""
    hist_dir = OUT_DIR / "hist_lex"
    hist_dir.mkdir(parents=True, exist_ok=True)
    for old in hist_dir.glob("*.json"):
        old.unlink()

    merged: dict[str, list[dict[str, object]]] = defaultdict(list)
    loaded_sources: list[str] = []
    for src_id, rel_path, version in HIST_LEX_SOURCES:
        bundle_path = _resolve_hist_lex_bundle(src_id, rel_path, version)
        if bundle_path is None:
            continue
        payload = json.loads(gzip.decompress(bundle_path.read_bytes()).decode("utf-8"))
        if not isinstance(payload, dict):
            raise RuntimeError(f"[hist_lex] Unexpected bundle shape for {src_id}")
        if payload.get("source") != src_id or payload.get("version") != version:
            raise RuntimeError(
                f"[hist_lex] {src_id} from {HIST_DICTS_RELEASE_TAG} reports "
                f"{payload.get('source')} v{payload.get('version')}, expected {version}"
            )
        entries = payload.get("entries")
        if not isinstance(entries, dict):
            raise RuntimeError(f"[hist_lex] Unexpected bundle shape for {src_id}")
        loaded_sources.append(src_id)
        for title, senses in entries.items():
            if not title or not isinstance(senses, list) or not senses:
                continue
            merged[str(title)].append({"src": src_id, "senses": senses})

    hist_buckets: list[dict[str, object]] = [{} for _ in range(NUM_BUCKETS)]
    for title, sources in merged.items():
        hist_buckets[bucket_index(title)][title] = {"title": title, "sources": sources}

    total_bytes = 0
    for bidx in range(NUM_BUCKETS):
        out_str = json.dumps(hist_buckets[bidx], ensure_ascii=False, separators=(",", ":"))
        (hist_dir / f"x{bidx:03d}.json").write_text(out_str, encoding="utf-8")
        total_bytes += len(out_str.encode("utf-8"))

    hist_titles = set(merged.keys())
    word_matches = len(hist_titles & words_keys)
    char_matches = len(hist_titles & char_keys)
    print(
        f"  [hist_lex] sources={loaded_sources} -> {len(hist_titles):,} titles "
        f"-> {NUM_BUCKETS} shards (avg {total_bytes / NUM_BUCKETS / 1024:.1f} KiB raw, "
        f"word_overlap={word_matches:,}, char_overlap={char_matches:,})",
        flush=True,
    )
    return len(hist_titles), word_matches, char_matches


def build_hakka_cert_ncnd_shards(
    words_keys: set[str],
    char_keys: set[str],
) -> tuple[int, int, int]:
    """Download, parse, and write isolated CC BY-NC-ND 3.0 TW shards under public/data/hakka_cert_ncnd/."""
    cert_dir = OUT_DIR / "hakka_cert_ncnd"
    cert_dir.mkdir(parents=True, exist_ok=True)
    for old in cert_dir.glob("*.json"):
        old.unlink()

    grouped: dict[str, dict[tuple[str, str], dict[str, dict[str, object]]]] = defaultdict(
        lambda: defaultdict(dict)
    )
    total_rows = 0
    for fid, level, dialect in HAKKA_CERT_115_ODS:
        url = f"https://elearning.hakka.gov.tw/hakka/files/downloads/{fid}.ods"
        ods_path = download_cached(url, f"hakka_cert_115_{fid}.ods", binary=True)
        parsed = parse_hakka_cert_ods(ods_path, level, dialect)
        total_rows += len(parsed)
        for no, row in parsed:
            for key in extract_cert_lookup_keys(str(row["hw"])):
                by_dia = grouped[key][(level, no)]
                if dialect not in by_dia:
                    by_dia[dialect] = row

    cert_buckets: list[dict[str, object]] = [{} for _ in range(NUM_BUCKETS)]
    for title, groups in grouped.items():
        items = []
        for (lv, no), by_dia in sorted(
            groups.items(),
            key=lambda kv: (HAKKA_CERT_LEVEL_ORDER.get(kv[0][0], 99), _natural_no_key(kv[0][1])),
        ):
            rows = sorted(
                by_dia.values(),
                key=lambda r: HAKKA_CERT_DIALECT_ORDER.get(str(r["d"]), 99),
            )
            items.append({"lv": lv, "no": no, "rows": rows})
        cert_buckets[bucket_index(title)][title] = {"title": title, "items": items}

    total_bytes = 0
    for bidx in range(NUM_BUCKETS):
        payload = json.dumps(cert_buckets[bidx], ensure_ascii=False, separators=(",", ":"))
        (cert_dir / f"h{bidx:03d}.json").write_text(payload, encoding="utf-8")
        total_bytes += len(payload.encode("utf-8"))

    cert_titles = set(grouped.keys())
    word_matches = len(cert_titles & words_keys)
    char_matches = len(cert_titles & char_keys)
    print(
        f"  [hakka_cert_ncnd] {total_rows:,} verbatim rows -> {len(cert_titles):,} lookup titles "
        f"-> {NUM_BUCKETS} isolated shards (avg {total_bytes / NUM_BUCKETS / 1024:.1f} KiB raw, "
        f"word_overlap={word_matches:,}, char_overlap={char_matches:,})",
        flush=True,
    )
    return len(cert_titles), word_matches, char_matches

# Universal CJK orthodox orthographic variants (bidirectional; safe across ALL sources incl. CC-CEDICT)
ORTHO_VARIANT_PAIRS: tuple[tuple[str, str], ...] = (
    ("竈", "灶"), ("鉢", "缽"), ("着", "著"), ("裏", "裡"), ("牀", "床"),
    ("綫", "線"), ("羣", "群"), ("麪", "麵"), ("麺", "麵"), ("峯", "峰"),
    ("衞", "衛"), ("爲", "為"), ("啓", "啟"), ("枱", "檯"), ("菓", "果"),
    ("菸", "煙"), ("脚", "腳"), ("鷄", "雞"), ("濶", "闊"), ("邨", "村"),
    ("衆", "眾"), ("眞", "真"), ("値", "值"), ("敎", "教"), ("册", "冊"),
    ("强", "強"), ("説", "說"), ("户", "戶"), ("温", "溫"), ("黄", "黃"),
    ("内", "內"), ("污", "汙"), ("滙", "匯"), ("効", "效"), ("敍", "敘"),
    ("喫", "吃"), ("豔", "艷"), ("糭", "粽"), ("糉", "粽"), ("晒", "曬"),
)

# Hakka-native same-morpheme orthographic pairs (ONLY for Hakka-specific sources — NEVER Mandarin CC-CEDICT / general Chinese)
HAKKA_VARIANT_PAIRS: tuple[tuple[str, str], ...] = (
    ("唔", "毋"), ("冇", "無"), ("佢", "渠"), ("𠊎", "厓"), ("𠊎", "涯"),
)


def _build_variant_tables(
    pairs: tuple[tuple[str, str], ...],
) -> tuple[dict[str, str], dict[str, str], dict[str, tuple[str, ...]]]:
    lr: dict[str, str] = {}
    rl: dict[str, str] = {}
    adj: dict[str, list[str]] = defaultdict(list)
    for a, b in pairs:
        lr.setdefault(a, b)
        rl.setdefault(b, a)
        if b not in adj[a]:
            adj[a].append(b)
        if a not in adj[b]:
            adj[b].append(a)
    return lr, rl, {k: tuple(v) for k, v in adj.items()}


_ORTHO_LR, _ORTHO_RL, _ORTHO_ADJ = _build_variant_tables(ORTHO_VARIANT_PAIRS)
_ALL_LR, _ALL_RL, _ALL_ADJ = _build_variant_tables(ORTHO_VARIANT_PAIRS + HAKKA_VARIANT_PAIRS)


def gen_orthographic_variants(
    word: str, include_hakka: bool = False, limit: int = 16
) -> list[str]:
    """Generate non-destructive orthographic lookup candidates (never rewrites headwords)."""
    lr = _ALL_LR if include_hakka else _ORTHO_LR
    rl = _ALL_RL if include_hakka else _ORTHO_RL
    adj = _ALL_ADJ if include_hakka else _ORTHO_ADJ
    out: list[str] = []
    seen: set[str] = {word}
    full_lr = "".join(lr.get(ch, ch) for ch in word)
    full_rl = "".join(rl.get(ch, ch) for ch in word)
    for cand in (full_lr, full_rl):
        if cand not in seen:
            seen.add(cand)
            out.append(cand)
            if len(out) >= limit:
                return out
    for i, ch in enumerate(word):
        alts = adj.get(ch)
        if not alts:
            continue
        for alt in alts:
            cand = word[:i] + alt + word[i + 1 :]
            if cand not in seen:
                seen.add(cand)
                out.append(cand)
                if len(out) >= limit:
                    return out
    return out


def lookup_with_variant(
    table: dict[str, dict[str, object]],
    word: str,
    include_hakka: bool = False,
) -> tuple[dict[str, object] | None, str]:
    exact = table.get(word)
    if exact is not None:
        return exact, ""
    for cand in gen_orthographic_variants(word, include_hakka=include_hakka):
        hit = table.get(cand)
        if hit is not None:
            return hit, cand
    return None, ""


def lookup_glossary_with_variant(
    table: dict[str, list[dict[str, object]]],
    word: str,
    include_hakka: bool = True,
) -> tuple[list[dict[str, object]], str]:
    exact = table.get(word)
    if exact:
        return exact, ""
    for cand in gen_orthographic_variants(word, include_hakka=include_hakka):
        hit = table.get(cand)
        if hit:
            return hit, cand
    return [], ""

# 10+1 core dialect catalog (canonical order)
CORE_DIALECTS: list[dict[str, object]] = [
    {
        "slug": "huiyang",
        "name": "標準惠陽",
        "nameEn": "Standard Huiyang",
        "cldfId": "huiyang",
        "toneValues": {"1": "44", "2": "11", "3": "31", "5": "53", "7": "1", "8": "5"},
        "note": "廣義惠陽／新惠通用基準（泥來分立 n/l、保留 ien/ied、遇三 u、流攝 eu）",
        "noteEn": "General Huiyang baseline (n/l distinct, ien/ied, Yu-III u, Liu eu)",
        "charSrc": ("to-hakka", "data/standard/惠陽標準_chars.tsv"),
        "wordSrc": ("to-hakka", "data/standard/惠陽標準_words.tsv"),
        "isFieldwork": False,
        "hasSandhi": False,
    },
    {
        "slug": "huiyang-1987",
        "name": "惠陽 1987",
        "nameEn": "Huiyang (1987)",
        "cldfId": "huiyang-1987",
        "toneValues": {"1": "44", "2": "11", "3": "31", "5": "53", "7": "1", "8": "5"},
        "note": "周日健（1987）單音節表（泥來分立 n/l、遇三 u、三四等 ian）",
        "noteEn": "Zhou Rijian (1987) monosyllables (n/l distinct, Yu-III u)",
        "charSrc": ("char", "data/huiyang-1987/惠陽1987.tsv"),
        "wordSrc": None,
        "isFieldwork": True,
        "hasSandhi": False,
    },
    {
        "slug": "huiyang-danshui",
        "name": "惠陽淡水",
        "nameEn": "Huiyang Danshui",
        "cldfId": "huiyang-danshui",
        "toneValues": {"1": "44", "2": "11", "3": "31", "5": "53", "7": "1", "8": "5"},
        "note": "《惠陽縣志》（2003）淡水鎮塘邊村（泥來合流 l、遇三 iu、三四等無 i）",
        "noteEn": "Huiyang County Gazetteer (2003), Danshui (n/l merged to l)",
        "charSrc": ("char", "data/huiyang-danshui/惠陽淡水.tsv"),
        "wordSrc": ("word", "data/huiyang-danshui/惠陽淡水.tsv"),
        "isFieldwork": True,
        "hasSandhi": False,
    },
    {
        "slug": "hongkong-newterritories",
        "name": "香港新界",
        "nameEn": "Hong Kong NT",
        "cldfId": "hongkong-newterritories",
        "toneValues": {"1": "13", "2": "11", "3": "31", "5": "53", "7": "31", "8": "53"},
        "note": "香港本土語言保育協會（MIT）",
        "noteEn": "Association for Conservation of Hong Kong Indigenous Languages (MIT)",
        "charSrc": ("char", "data/hongkong-newterritories/香港新界.tsv"),
        "wordSrc": ("word", "data/hongkong-newterritories/香港新界.tsv"),
        "isFieldwork": True,
        "hasSandhi": False,
    },
    {
        "slug": "shenzhen-baoan",
        "name": "深圳寶安",
        "nameEn": "Shenzhen Bao'an",
        "cldfId": "shenzhen-baoan",
        "toneValues": {},
        "note": "《客家話大辭典》寶安腔網絡版（流攝 iu、喉塞 'iu）",
        "noteEn": "Bao'an Hakka dictionary online (Liu iu, glottal 'iu)",
        "charSrc": ("char", "data/shenzhen-baoan/深圳寶安.tsv"),
        "wordSrc": ("word", "data/shenzhen-baoan/深圳寶安.tsv"),
        "isFieldwork": True,
        "hasSandhi": False,
    },
    {
        "slug": "huidong-daling",
        "name": "惠東大嶺",
        "nameEn": "Huidong Daling",
        "cldfId": "huidong-daling",
        "toneValues": {"1": "44", "2": "11", "3": "31", "5": "53", "7": "1", "8": "5"},
        "note": "《客家話通用詞典》「惠」欄＋周日健 1994",
        "noteEn": "Huidong Daling (2004/1994)",
        "charSrc": ("char", "data/huidong-daling/惠東大嶺.tsv"),
        "wordSrc": ("word", "data/huidong-daling/惠東大嶺.tsv"),
        "isFieldwork": True,
        "hasSandhi": False,
    },
    {
        "slug": "meixian",
        "name": "梅縣",
        "nameEn": "Meixian",
        "cldfId": "meixian",
        "toneValues": {"1": "44", "2": "11", "3": "31", "5": "52", "7": "1", "8": "5"},
        "note": "張維耿（2020）＋黃雪貞（1995）梅城標準音",
        "noteEn": "Meicheng standard (Zhang 2020 + Huang 1995)",
        "charSrc": ("char", "data/meixian/梅縣.tsv"),
        "wordSrc": ("word", "data/meixian/梅縣.tsv"),
        "isFieldwork": True,
        "hasSandhi": True,
    },
    {
        "slug": "dabu-baihou",
        "name": "大埔百侯",
        "nameEn": "Dabu Baihou",
        "cldfId": "dabu-baihou",
        "toneValues": {"1": "45", "2": "224", "3": "31", "5": "51", "7": "21", "8": "5"},
        "note": "何耿鏞（2012）＋母語者基礎詞（廣東梅州大埔百侯）",
        "noteEn": "Guangdong Dabu Baihou (He 2012 + fieldwork)",
        "charSrc": ("char", "data/dabu-baihou/大埔百侯.tsv"),
        "wordSrc": ("word", "data/dabu-baihou/大埔百侯.tsv"),
        "isFieldwork": True,
        "hasSandhi": True,
    },
    {
        "slug": "xingning",
        "name": "興寧",
        "nameEn": "Xingning",
        "cldfId": "xingning",
        "toneValues": {"1": "44", "2": "11", "3": "21", "5": "52", "7": "2", "8": "5"},
        "note": "饒秉才（2017）《興寧客家話詞典》",
        "noteEn": "Rao Bingcai (2017) Xingning dictionary",
        "charSrc": ("char", "data/xingning/興寧.tsv"),
        "wordSrc": ("word", "data/xingning/興寧.tsv"),
        "isFieldwork": True,
        "hasSandhi": False,
    },
    {
        "slug": "wuhua",
        "name": "五華",
        "nameEn": "Wuhua",
        "cldfId": "wuhua",
        "toneValues": {"1": "55", "2": "35", "3": "31", "5": "51", "7": "1", "8": "5"},
        "note": "朱炳玉（2010）華城話",
        "noteEn": "Zhu Bingyu (2010) Huacheng, Wuhua",
        "charSrc": ("char", "data/wuhua/五華.tsv"),
        "wordSrc": ("word", "data/wuhua/五華.tsv"),
        "isFieldwork": True,
        "hasSandhi": True,
    },
    {
        "slug": "changting",
        "name": "長汀",
        "nameEn": "Changting",
        "cldfId": "changting",
        "toneValues": {"1": "33", "2": "24", "3": "42", "5": "54", "6": "21"},
        "note": "周存（2023）《長汀話詞典》（五調無入聲）",
        "noteEn": "Zhou Cun (2023) Changting dictionary (5 tones, no checked tones)",
        "charSrc": ("char", "data/changting/長汀.tsv"),
        "wordSrc": ("word", "data/changting/長汀.tsv"),
        "isFieldwork": True,
        "hasSandhi": True,
    },
]

REPOS = {
    "to-hakka": "HakkaCL/to-hakka",
    "char": "HakkaCL/Hakka-Char-Tables",
    "word": "HakkaCL/Hakka-Word-Tables",
    "glossary": "HakkaCL/OpenHakka-Glossary",
    "cldf": "HakkaCL/Hakka-CLDF",
    "hist-dicts": "HakkaCL/Hakka-Historical-Dicts",
}

HAN_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U000323af]")
WORD_BUCKET_MASK = NUM_BUCKETS - 1


def bucket_index(text: str) -> int:
    """Deterministic FNV-1a-like hash modulo NUM_BUCKETS (mirrored in TypeScript!)."""
    h = 2166136261
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * 16777619) & 0xFFFFFFFF
    return h % NUM_BUCKETS


def strip_tone(syl: str) -> str:
    return re.sub(r"[\d*]+$", "", syl.strip())


def fuzzy_pinyin_key(raw: str) -> str:
    """Mirror `fuzzyPinyinKey()` in `src/engine/phonology.ts`."""
    cleaned = re.sub(r"[\d*'\"`]+", "", raw.lower().strip())
    out: list[str] = []
    for s in cleaned.split():
        x = re.sub(r"^yi", "i", s)
        x = re.sub(r"^y", "i", x)
        x = re.sub(r"^wu", "u", x)
        x = re.sub(r"^w", "u", x)
        x = re.sub(r"^zh", "z", x)
        x = re.sub(r"^ch", "c", x)
        x = re.sub(r"^sh", "s", x)
        x = re.sub(r"^f", "v", x)
        x = re.sub(r"^rh", "r", x)
        if x.startswith("n") and not x.startswith("ng"):
            x = "l" + x[1:]
        x = re.sub(r"p$", "b", x)
        x = re.sub(r"t$", "d", x)
        x = re.sub(r"k$", "g", x)
        out.append(x)
    return " ".join(out)


def encode_ohb2(rows: list[list[object]]) -> bytes:
    """Encode search rows into compact OHB2 columnar binary format (adds alt_hpp column)."""
    n = len(rows)
    grade_code = {"A": 0, "B": 1, "C": 2, "U": 3}
    grade_bonus = {"A": 180, "B": 90, "C": 35, "U": 0}
    d_masks: list[int] = []
    metas: list[int] = []
    cols: list[list[str]] = [[] for _ in range(10)]

    for row in rows:
        hw = str(row[0]).replace("\0", "")
        simp = str(row[1]).replace("\0", "")
        hpp = str(row[2]).replace("\0", "")
        tone = str(row[3]).replace("\0", "")
        d_mask = int(row[4]) & 0xFFFFFFFF  # type: ignore[arg-type]
        grade = str(row[5])
        zh = str(row[6]).replace("\0", "")
        en = str(row[7]).replace("\0", "")
        md = str(row[8]).replace("\0", "")
        alt = str(row[9]).replace("\0", "") if len(row) > 9 else ""

        fk = fuzzy_pinyin_key(tone)
        zc = re.sub(r"「[^」]*」", "", zh) if zh else ""
        dc = d_mask.bit_count()
        hw_len = min(255, len(hw))
        g_code = grade_code.get(grade, 3)
        bonus = grade_bonus.get(grade, 0) + min(100, dc * 12)
        meta = (g_code & 0x3) | ((dc & 0x3F) << 2) | ((hw_len & 0xFF) << 8) | ((bonus & 0xFFFF) << 16)

        d_masks.append(d_mask)
        metas.append(meta)
        cols[0].append(hw)
        cols[1].append(simp)
        cols[2].append(hpp)
        cols[3].append(tone)
        cols[4].append("" if fk == tone else fk)
        cols[5].append(zh)
        cols[6].append("" if zc == zh else zc)
        cols[7].append(en)
        cols[8].append(md)
        cols[9].append(alt)

    col_blobs = [
        b"" if all(s == "" for s in col) else "\0".join(col).encode("utf-8")
        for col in cols
    ]
    header = struct.pack("<12I", 0x3242484F, n, *(len(b) for b in col_blobs))
    d_mask_buf = struct.pack(f"<{n}I", *d_masks) if n else b""
    meta_buf = struct.pack(f"<{n}I", *metas) if n else b""
    return b"".join([header, d_mask_buf, meta_buf, *col_blobs])


def download_cached(url: str, cache_name: str, *, binary: bool = False) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    target = CACHE_DIR / cache_name
    if target.exists() and target.stat().st_size > 0:
        return target
    safe_url = urllib.parse.quote(url, safe=":/?=&%-._~")
    print(f"  [fetch] {cache_name} <- {safe_url[:90]}...", flush=True)
    req = urllib.request.Request(safe_url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=180) as r:
        data = r.read()
    target.write_bytes(data)
    return target


def gh_raw_url(repo: str, path: str, ref: str = "main") -> str:
    qpath = urllib.parse.quote(path)
    return f"https://raw.githubusercontent.com/{repo}/{ref}/{qpath}"


def read_tsv_rows(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f, delimiter="\t"))


def clean_gloss(text: str) -> str:
    t = re.sub(r"__[A-Z]+__", "", text)
    t = t.replace("^‡", "").replace("‡", "")
    t = re.sub(r"^\^\s*", "", t.strip())
    t = re.sub(r"\s+", " ", t).strip()
    t = t.replace("[[", "").replace("]]", "")
    return t


def is_junk_wikt_gloss(g: str) -> bool:
    low = g.lower()
    return (
        not g
        or low.startswith("alternative form of")
        or low.startswith("alternative spelling of")
        or low.startswith("obsolete form of")
        or low.startswith("variant of")
        or low.startswith("used in ")
        or "short for" == low
        or "erhua form of" in low
    )


HAKKA_TAG_MARKERS = (
    "Hakka", "客家", "客語", "客话", "四縣", "四县", "海陸", "海陆",
    "梅縣", "梅县", "惠陽", "惠阳", "大埔", "饒平", "饶平", "詔安", "诏安",
)

NON_HAKKA_DIALECT_MARKERS = (
    "Cantonese", "Min-Nan", "Wu", "Min-Dong", "Jin", "Xiang", "Gan",
    "Hokkien", "Teochew", "Shanghainese", "Hainanese", "Puxian", "Min-Bei",
    "Pinghua", "Leizhou", "粵語", "粤语", "廣東話", "广东话", "閩南語", "闽南语",
    "臺語", "台语", "潮州", "吳語", "吴语", "上海話", "上海话", "湘語", "湘语",
    "贛語", "赣语", "晉語", "晋语", "閩東語", "闽东语", "福州話", "福州话",
)

ZH_WIKT_REDIRECT_RE = re.compile(r"^(參見|参见|見|见|同|亦作|通)\s*[「『“\"《]")


def is_junk_zh_wikt_gloss(g: str) -> bool:
    if not g:
        return True
    if len(g) <= 1 and not HAN_RE.match(g):
        return True
    if g.endswith((
        "的簡化字", "的简化字", "的異體字", "的异体字",
        "的簡體", "的简体", "的繁體", "的繁体",
        "的古字", "的俗字",
    )):
        return True
    if ZH_WIKT_REDIRECT_RE.match(g):
        return True
    if re.match(r"^(?:關於|关于)「.+?」的(?:發音|发音)和(?:釋義|释义)[，,]\s*(?:請見|请见)", g):
        return True
    return False


def extract_zh_wiktionary(
    path: Path,
    target_words: set[str],
    target_chars: set[str],
    simp_to_trad_fn,
) -> dict[str, dict[str, object]]:
    """Stream kaikki.org Chinese Wiktionary zh-extract.jsonl.gz and extract zh glosses."""
    out: dict[str, dict[str, object]] = {}
    native_trad_keys: set[str] = set()
    matched = 0
    total_lines = 0
    print("  [parse] Streaming kaikki.org zh-extract.jsonl.gz...", flush=True)
    with gzip.open(path, "rt", encoding="utf-8", errors="replace") as f:
        for line in f:
            total_lines += 1
            if total_lines % 50000 == 0:
                print(f"    ...{total_lines:,} lines, {matched:,} matched", flush=True)
            if '"lang_code": "zh"' not in line and '"lang_code":"zh"' not in line:
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError:
                continue
            if obj.get("lang_code") != "zh":
                continue
            word = obj.get("word", "")
            if not word:
                continue

            is_native = word in target_words or word in target_chars
            if is_native:
                target_key = word
                native_trad_keys.add(target_key)
            else:
                trad_w = simp_to_trad_fn(word)
                if trad_w != word and (trad_w in target_words or trad_w in target_chars):
                    if trad_w in native_trad_keys:
                        continue
                    target_key = trad_w
                else:
                    continue

            senses = obj.get("senses") or []
            hak_glosses: list[str] = []
            gen_glosses: list[str] = []
            pos = str(obj.get("pos") or "")
            if pos == "unknown":
                pos = ""

            for s in senses:
                raw_gs = s.get("glosses") or []
                if not raw_gs:
                    continue
                g = clean_gloss(str(raw_gs[-1]))
                if is_junk_zh_wikt_gloss(g):
                    continue
                if len(g) > 90:
                    g = g[:87].rstrip() + "…"
                tags = s.get("tags") or []
                raw_tags = s.get("raw_tags") or []
                tag_blob = " ".join(str(x) for x in (*tags, *raw_tags))
                is_hak = any(m in tag_blob for m in HAKKA_TAG_MARKERS)
                is_other_dialect_only = (not is_hak) and any(
                    m in tag_blob for m in NON_HAKKA_DIALECT_MARKERS
                )
                if is_other_dialect_only:
                    continue
                if is_hak:
                    if g not in hak_glosses and len(hak_glosses) < 3:
                        hak_glosses.append(g)
                else:
                    if g not in gen_glosses and len(gen_glosses) < 3:
                        gen_glosses.append(g)

            if not hak_glosses and not gen_glosses:
                continue

            prev = out.get(target_key)
            if prev is None:
                out[target_key] = {
                    "hak": hak_glosses,
                    "gen": gen_glosses,
                    "pos": pos,
                }
                matched += 1
            else:
                ph: list[str] = prev["hak"]  # type: ignore[assignment]
                pg: list[str] = prev["gen"]  # type: ignore[assignment]
                for g in hak_glosses:
                    if g not in ph and len(ph) < 3:
                        ph.append(g)
                for g in gen_glosses:
                    if g not in pg and len(pg) < 3:
                        pg.append(g)
                if not prev["pos"] and pos:
                    prev["pos"] = pos
    print(f"  [parse] zh-wikt done: {total_lines:,} JSONL lines -> {matched:,} matched entries.", flush=True)
    return out


def load_curated_glossary(path: Path = GLOSSARY_TSV) -> tuple[dict[str, list[dict[str, object]]], dict[str, list[str]]]:
    """Load curated OpenHakka glossary TSV, preserving multiple ordered senses per headword."""
    entries: dict[str, list[dict[str, object]]] = defaultdict(list)
    synsets: dict[str, list[str]] = defaultdict(list)
    if not path.exists():
        return {}, {}
    with path.open(encoding="utf-8-sig") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            hw = (row.get("headword") or "").strip()
            if not hw:
                continue
            cid = (row.get("concept_id") or "").strip()
            gloss_val = (row.get("hak_gloss") or row.get("zh_gloss") or "").strip()
            rec: dict[str, object] = {
                "hw": hw,
                "zh": gloss_val,
                "en": (row.get("en_gloss") or "").strip(),
                "md": [x.strip() for x in (row.get("mandarin") or "").split("|") if x.strip()],
                "enKeys": [x.strip() for x in (row.get("english") or "").split("|") if x.strip()],
                "pos": (row.get("pos") or "").strip(),
                "reg": (row.get("register") or "").strip(),
                "exHak": (row.get("example_hak") or "").strip(),
                "exZh": (row.get("example_zh") or "").strip(),
                "exEn": (row.get("example_en") or "").strip(),
                "cid": cid,
                "grade": (row.get("grade") or "A").strip() or "A",
                "note": (row.get("note") or "").strip(),
            }
            entries[hw].append(rec)
            if cid:
                if hw not in synsets[cid]:
                    synsets[cid].append(hw)
    return dict(entries), dict(synsets)


def _resolve_glossary_file() -> Path | None:
    """Resolve unified OpenHakka-Glossary TSV: env -> sibling repo -> pinned GitHub release -> local fallback."""
    env_tsv = os.environ.get("OPENHAKKA_GLOSSARY_TSV", "").strip()
    if env_tsv:
        cand = Path(env_tsv)
        if cand.exists():
            return cand
    env_dir = os.environ.get("OPENHAKKA_GLOSSARY_DIR", "").strip()
    if env_dir:
        cand = Path(env_dir) / "data" / "glossary.tsv"
        if cand.exists():
            return cand
    sibling = ROOT.parent / "OpenHakka-Glossary" / "data" / "glossary.tsv"
    if sibling.exists():
        return sibling
    try:
        return download_cached(
            gh_raw_url(REPOS["glossary"], "data/glossary.tsv", GLOSSARY_RELEASE_TAG),
            f"openhakka_glossary_{GLOSSARY_RELEASE_TAG}.tsv",
        )
    except Exception as exc:
        print(f"  [glossary] Warning: unable to fetch {REPOS['glossary']} ({GLOSSARY_RELEASE_TAG}): {exc}", flush=True)
    local_unified = ROOT / "data" / "glossary" / "glossary.tsv"
    if local_unified.exists():
        return local_unified
    return None


def split_glossary_by_grade(
    entries: dict[str, list[dict[str, object]]],
    synsets: dict[str, list[str]],
) -> tuple[dict[str, list[dict[str, object]]], dict[str, list[dict[str, object]]], dict[str, list[str]]]:
    """Split a unified OpenHakka-Glossary load into Grade A (with synsets) and Grade B dicts."""
    grade_a: dict[str, list[dict[str, object]]] = defaultdict(list)
    grade_b: dict[str, list[dict[str, object]]] = defaultdict(list)
    synsets_a: dict[str, list[str]] = defaultdict(list)
    for hw, recs in entries.items():
        for rec in recs:
            g = str(rec.get("grade") or "A").strip().upper()
            if g == "A":
                grade_a[hw].append(rec)
                cid = str(rec.get("cid") or "").strip()
                if cid and hw not in synsets_a[cid]:
                    synsets_a[cid].append(hw)
            else:
                grade_b[hw].append(rec)
    # Preserve any synsets referencing Grade A headwords in original order
    for cid, hws in synsets.items():
        for hw in hws:
            if hw in grade_a and hw not in synsets_a[cid]:
                synsets_a[cid].append(hw)
    return dict(grade_a), dict(grade_b), dict(synsets_a)


def _decode_tiengong_pua(text: str) -> str:
    for src, dst in TIENGONG_PUA_MAP.items():
        if src in text:
            text = text.replace(src, dst)
    return text


def _resolve_tiengong_file(filename: str) -> Path | None:
    env_dir = os.environ.get("OPENHAKKA_TIENGONG_DIR", "").strip()
    if env_dir:
        cand = Path(env_dir) / filename
        if cand.exists():
            return cand
    cache_name = f"tiengong_{TIENGONG_COMMIT}_{hashlib.sha1(filename.encode('utf-8')).hexdigest()[:10]}.html"
    url = f"https://raw.githubusercontent.com/{TIENGONG_REPO}/{TIENGONG_COMMIT}/{urllib.parse.quote(filename)}"
    try:
        return download_cached(url, cache_name, binary=True)
    except Exception as exc:
        print(f"  [tiengong] Failed to fetch {filename}: {exc}", flush=True)
        return None


_TIENGONG_SENSE_SPLIT_RE = re.compile(r"[①②③④⑤⑥⑦⑧⑨⑩]")
_TIENGONG_DEDUPE_PAREN_RE = re.compile(r"（[^）]*）|\([^)]*\)")
_TIENGONG_DEDUPE_PUNCT_RE = re.compile(r"[\s，。、；：！？「」『』“”‘’\"'·…—\-]+")


def _tiengong_sense_key(text: str) -> str:
    s = _TIENGONG_DEDUPE_PAREN_RE.sub("", text)
    return _TIENGONG_DEDUPE_PUNCT_RE.sub("", s)


def _clean_tiengong_gloss(raw: str) -> str:
    s = re.sub(r"\s+", " ", raw).strip()
    return re.sub(r"(?:又|再|參見)\s*$", "", s).strip()


def _parse_tiengong_examples(segments: list[str], ex_list: list[str]) -> None:
    for seg in segments:
        if len(ex_list) >= 2:
            break
        cleaned_ex = _TIENGONG_SENSE_SPLIT_RE.split(seg, 1)[0]
        cleaned_ex = re.sub(r"\s*[又再]\s*$", "", cleaned_ex).strip()
        cleaned_ex = re.sub(r"\s+", "", cleaned_ex)
        if (
            cleaned_ex
            and 4 <= len(cleaned_ex) <= 80
            and not _TIENGONG_PUA_RE.search(cleaned_ex)
            and cleaned_ex not in ex_list
        ):
            ex_list.append(cleaned_ex)


def _parse_tiengong_rhs(rhs: str) -> tuple[list[str], list[str]]:
    """Split a Tiengong dictionary entry RHS into clean senses and examples."""
    senses: list[str] = []
    seen_keys: set[str] = set()
    ex_list: list[str] = []

    if _TIENGONG_SENSE_SPLIT_RE.search(rhs):
        chunks = _TIENGONG_SENSE_SPLIT_RE.split(rhs)
        preamble = _clean_tiengong_gloss(chunks[0].split("【例】", 1)[0])
        if _TIENGONG_PUA_RE.search(preamble):
            preamble = ""
        preamble_used = False
        for seg in chunks[1:]:
            seg_parts = seg.split("【例】")
            g_part = _clean_tiengong_gloss(seg_parts[0])
            if g_part and not _TIENGONG_PUA_RE.search(g_part):
                if preamble and not preamble_used:
                    sep = "" if preamble[-1] in "。：，為" else " "
                    g_part = f"{preamble}{sep}{g_part}"
                    preamble_used = True
                if len(g_part) > 160:
                    g_part = g_part[:157].rstrip() + "…"
                k = _tiengong_sense_key(g_part)
                if k and k not in seen_keys and len(senses) < 6:
                    seen_keys.add(k)
                    senses.append(g_part)
            if len(ex_list) < 2 and len(seg_parts) > 1:
                _parse_tiengong_examples(seg_parts[1:], ex_list)
    else:
        parts = rhs.split("【例】")
        g_part = _clean_tiengong_gloss(parts[0])
        if g_part and not _TIENGONG_PUA_RE.search(g_part):
            if len(g_part) > 160:
                g_part = g_part[:157].rstrip() + "…"
            senses.append(g_part)
            if len(parts) > 1:
                _parse_tiengong_examples(parts[1:], ex_list)

    return senses, ex_list


def _merge_tiengong_senses(
    prev: dict[str, object],
    rec: dict[str, object],
    max_len: int,
) -> None:
    prev_senses: list[str] = prev.setdefault("senses", [])  # type: ignore[assignment]
    seen = {_tiengong_sense_key(s) for s in prev_senses}
    for s in rec.get("senses", []):  # type: ignore[union-attr]
        s_str = str(s)
        k = _tiengong_sense_key(s_str)
        if k and k not in seen and len(prev_senses) < 6:
            seen.add(k)
            prev_senses.append(s_str)
    if prev_senses:
        joined = "；".join(prev_senses)
        prev["zh"] = joined[: max_len - 3].rstrip() + "…" if len(joined) > max_len else joined


def parse_tiengong_html(
    raw_html: str,
    dialect_tag: str,
) -> tuple[dict[str, dict[str, object]], dict[str, dict[str, object]]]:
    """Parse one Xu Zhaoquan CC BY-SA 4.0 dictionary HTML file with strict zero-PUA filtering."""
    import html as _html

    words: dict[str, dict[str, object]] = {}
    chars: dict[str, dict[str, object]] = {}
    blocks: list[str] = []
    for raw_blk in _TIENGONG_BLOCK_SPLIT_RE.split(raw_html):
        txt = _html.unescape(_TIENGONG_INLINE_TAG_RE.sub("", raw_blk))
        txt = re.sub(r"\s+", " ", txt).strip()
        if not txt:
            continue
        blocks.append(_decode_tiengong_pua(txt))

    i = 0
    n = len(blocks)
    while i < n:
        line = blocks[i]
        # 1) Multi-character entries: "<pinyin> <headword>＝<gloss>【例】<example>..."
        if "＝" in line:
            lhs, rhs = line.split("＝", 1)
            lhs_compact = re.sub(r"\s+", "", lhs)
            m = _TIENGONG_ENTRY_HEAD_RE.search(lhs_compact)
            if m:
                hw = m.group(1)
                if not _TIENGONG_PUA_RE.search(hw):
                    senses, ex_list = _parse_tiengong_rhs(rhs)
                    if senses:
                        rec: dict[str, object] = {
                            "senses": senses,
                            "zh": "；".join(senses)[:160]
                            if len("；".join(senses)) <= 160
                            else "；".join(senses)[:157].rstrip() + "…",
                            "ex": ex_list,
                            "dialects": [dialect_tag],
                        }
                        if hw not in words:
                            words[hw] = rec
                        else:
                            prev = words[hw]
                            ds: list[str] = prev["dialects"]  # type: ignore[assignment]
                            if dialect_tag not in ds:
                                ds.append(dialect_tag)
                            _merge_tiengong_senses(prev, rec, 160)
                            pe: list[str] = prev["ex"]  # type: ignore[assignment]
                            for ex in ex_list:
                                if ex not in pe and len(pe) < 2:
                                    pe.append(ex)
            i += 1
            continue

        # 2) Single-character entries: "<char>(...切/音/借用字/造字/源自...)" followed by senses
        cm = _TIENGONG_SINGLE_HDR_RE.match(line)
        if cm and any(k in cm.group(2) for k in ("切", "音", "借用字", "造字", "源自")):
            ch = cm.group(1)
            senses: list[str] = []
            seen_keys: set[str] = set()
            j = i + 1
            while j < n and j <= i + 6:
                nxt = blocks[j]
                if "＝" in nxt or _TIENGONG_SINGLE_HDR_RE.match(nxt) or _TIENGONG_PINYIN_START_RE.match(nxt):
                    break
                if _TIENGONG_SENSE_SPLIT_RE.search(nxt):
                    raw_parts = _TIENGONG_SENSE_SPLIT_RE.split(nxt)
                elif j == i + 1 and not _TIENGONG_PUA_RE.search(nxt):
                    raw_parts = [nxt]
                else:
                    raw_parts = []
                for seg in raw_parts:
                    g_part = _clean_tiengong_gloss(seg.split("【例】", 1)[0])
                    if (
                        not g_part
                        or _TIENGONG_PUA_RE.search(g_part)
                        or not HAN_RE.search(g_part)
                        or g_part.startswith("參考「")
                    ):
                        continue
                    if len(g_part) > 90:
                        g_part = g_part[:87].rstrip() + "…"
                    k = _tiengong_sense_key(g_part)
                    if k and k not in seen_keys and len(senses) < 6:
                        seen_keys.add(k)
                        senses.append(g_part)
                j += 1
            if senses and ch not in chars:
                joined = "；".join(senses)
                chars[ch] = {
                    "senses": senses,
                    "zh": joined[:87].rstrip() + "…" if len(joined) > 90 else joined,
                    "dialects": [dialect_tag],
                }
            i = j
            continue

        i += 1

    return words, chars


def load_tiengong_dict() -> tuple[dict[str, dict[str, object]], dict[str, dict[str, object]]]:
    """Load and merge Four-County (四縣) + Hailu (海陸) entries from moedict-data-tiengong."""
    merged_words: dict[str, dict[str, object]] = {}
    merged_chars: dict[str, dict[str, object]] = {}
    for filename, dtag in TIENGONG_FILES:
        fp = _resolve_tiengong_file(filename)
        if fp is None or not fp.exists():
            print(f"  [tiengong] Missing {filename}; skipping.", flush=True)
            continue
        raw_html = fp.read_text(encoding="utf-8", errors="replace")
        w_part, c_part = parse_tiengong_html(raw_html, dtag)
        for hw, rec in w_part.items():
            if hw not in merged_words:
                merged_words[hw] = rec
            else:
                prev = merged_words[hw]
                ds: list[str] = prev["dialects"]  # type: ignore[assignment]
                if dtag not in ds:
                    ds.append(dtag)
                _merge_tiengong_senses(prev, rec, 160)
                pe: list[str] = prev["ex"]  # type: ignore[assignment]
                for ex in rec["ex"]:  # type: ignore[union-attr]
                    if ex not in pe and len(pe) < 2:
                        pe.append(ex)
        for ch, rec in c_part.items():
            if ch not in merged_chars:
                merged_chars[ch] = rec
            else:
                prev_c = merged_chars[ch]
                ds = prev_c["dialects"]  # type: ignore[assignment]
                if dtag not in ds:
                    ds.append(dtag)
                _merge_tiengong_senses(prev_c, rec, 90)
        print(f"  [tiengong] Parsed {filename} ({dtag}): {len(w_part):,} words, {len(c_part):,} chars.", flush=True)
    return merged_words, merged_chars


ZENODO_STRUCT_TAG_RE = re.compile(r"【[^】]*】|［[^］]*］|\[[^\]]*\]")
ZENODO_INVIS_RE = re.compile(r"[\u200b-\u200f\ufeff]")
ZENODO_EMOJI_RE = re.compile(r"[\U00010000-\U0001ffff\u2600-\u27bf\ufe0f]+")
ZENODO_ANCHOR_PAIR_RE = re.compile(r"【([^】]+)】([^【]*)")
ZENODO_BAD_FORM_CHARS = ("(", ")", "（", "）", "【", "】", "［", "］", "[", "]", " ", "　", "…", "□")


def _clean_zenodo_md_token(raw: str) -> str:
    s = ZENODO_INVIS_RE.sub("", raw)
    s = ZENODO_EMOJI_RE.sub("", s).strip()
    if not s or not re.search(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U000323afA-Za-z0-9]", s):
        return ""
    return s


def _clean_zenodo_pinyin(raw: str) -> str:
    s = ZENODO_INVIS_RE.sub("", raw)
    s = re.sub(r"\([^)]*\)|（[^）]*）", "", s)
    s = re.sub(r"[——，,；;。！？!?]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _is_clean_zenodo_form(w: str) -> bool:
    return bool(
        w
        and HAN_RE.search(w)
        and len(w) <= 10
        and not any(ch in w for ch in ZENODO_BAD_FORM_CHARS)
    )


def load_zenodo_meihui(
    path: Path,
) -> tuple[dict[str, dict[str, object]], dict[str, list[str]], dict[str, str]]:
    """Parse Zenodo 24754884 (梅惠客家話詞表.csv, CC BY-SA 4.0) into senses, synsets, and reference pinyin."""
    entries: dict[str, dict[str, object]] = {}
    synsets: dict[str, list[str]] = defaultdict(list)
    ref_py: dict[str, str] = {}

    with path.open(encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            key1 = (row.get("Key1") or "").strip()
            md_list = [
                cleaned_md
                for x in (row.get("普通話") or "").split("/")
                if (cleaned_md := _clean_zenodo_md_token(x))
            ]
            forms = [x.strip() for x in (row.get("梅惠客家話") or "").split("/") if x.strip()]
            suzi_raw = (row.get("俗字") or "").strip()
            pys = [
                cleaned_py
                for x in (row.get("拼音") or "").split("/")
                if (cleaned_py := _clean_zenodo_pinyin(x))
            ]
            pos = (row.get("詞類") or "").strip()
            note_raw = (row.get("備註") or "").strip()

            examples: list[dict[str, str]] = []
            global_prose: list[str] = []
            per_form_prose: dict[str, list[str]] = defaultdict(list)
            for ln in note_raw.splitlines():
                s = ln.strip()
                if not s:
                    continue
                if "——" in s and not s.startswith(("【", "［")):
                    hak_ex, zh_ex = s.split("——", 1)
                    if hak_ex.strip() and zh_ex.strip() and len(examples) < 2:
                        examples.append({
                            "hak": hak_ex.strip(),
                            "zh": zh_ex.strip(),
                            "src": "梅惠客家話詞表（薪典及貢獻者）",
                        })
                    continue
                if "【" in s:
                    prefix = s.split("【", 1)[0]
                    prefix_clean = re.sub(r"\s+", " ", ZENODO_STRUCT_TAG_RE.sub("", prefix)).strip()
                    if prefix_clean and len(prefix_clean) <= 100:
                        global_prose.append(prefix_clean)
                    for target_raw, seg_raw in ZENODO_ANCHOR_PAIR_RE.findall(s):
                        target = target_raw.strip()
                        seg_clean = re.sub(r"\s+", " ", ZENODO_STRUCT_TAG_RE.sub("", seg_raw)).strip()
                        if target and seg_clean and len(seg_clean) <= 100:
                            per_form_prose[target].append(seg_clean)
                    continue
                cleaned = re.sub(r"\s+", " ", ZENODO_STRUCT_TAG_RE.sub("", s)).strip()
                if cleaned and len(cleaned) <= 100:
                    global_prose.append(cleaned)

            md_str = "、".join(md_list[:4])

            form_to_py: dict[str, str] = {}
            clean_variants: list[tuple[str, str, str]] = []  # (form, pinyin, anchor)
            for i, w in enumerate(forms):
                if len(forms) == len(pys):
                    py = pys[i]
                elif len(forms) == 1 and pys:
                    py = pys[0]
                elif i == 0 and pys:
                    py = pys[0]
                else:
                    py = ""
                if py and w not in form_to_py:
                    form_to_py[w] = py
                if _is_clean_zenodo_form(w):
                    clean_variants.append((w, py, w))

            if suzi_raw:
                if "【" in suzi_raw:
                    lead = suzi_raw.split("【", 1)[0].strip()
                    if lead:
                        lead_parts = [x.strip() for x in lead.split("/") if x.strip()]
                        for w in lead_parts:
                            if _is_clean_zenodo_form(w):
                                lpy = pys[0] if (len(forms) == 1 and pys) else ""
                                clean_variants.append((w, lpy, forms[0] if len(forms) == 1 else ""))
                    for anchor_raw, rhs_raw in ZENODO_ANCHOR_PAIR_RE.findall(suzi_raw):
                        anchor = anchor_raw.strip()
                        anchor_py = form_to_py.get(anchor, "")
                        for w in (x.strip() for x in rhs_raw.split("/") if x.strip()):
                            if _is_clean_zenodo_form(w):
                                clean_variants.append((w, anchor_py, anchor))
                else:
                    suzi_parts = [x.strip() for x in suzi_raw.split("/") if x.strip()]
                    for i, w in enumerate(suzi_parts):
                        if not _is_clean_zenodo_form(w):
                            continue
                        if len(forms) == 1 and pys:
                            spy = pys[0]
                        elif len(suzi_parts) == len(pys):
                            spy = pys[i]
                        else:
                            spy = ""
                        clean_variants.append((w, spy, forms[0] if len(forms) == 1 else ""))

            if not clean_variants:
                continue

            if key1:
                for w, _, _ in clean_variants:
                    if w not in synsets[key1]:
                        synsets[key1].append(w)

            for w, py, anchor in clean_variants:
                prose_for_w: list[str] = []
                for p_line in (
                    global_prose
                    + per_form_prose.get(w, [])
                    + (per_form_prose.get(anchor, []) if anchor and anchor != w else [])
                ):
                    if p_line and p_line not in prose_for_w:
                        prose_for_w.append(p_line)
                prose = " ".join(prose_for_w[:2]).strip()
                if md_str and prose and prose != md_str:
                    zh_gloss = f"{md_str}。{prose}"
                else:
                    zh_gloss = md_str or prose
                if len(zh_gloss) > 120:
                    zh_gloss = zh_gloss[:117].rstrip() + "…"

                if py and w not in ref_py:
                    ref_py[w] = py
                if w not in entries:
                    entries[w] = {
                        "zh": zh_gloss,
                        "md": list(md_list),
                        "pos": pos,
                        "key1": key1,
                        "ex": list(examples),
                        "py": py,
                    }
                else:
                    prev = entries[w]
                    if not prev["zh"] and zh_gloss:
                        prev["zh"] = zh_gloss
                    pm: list[str] = prev["md"]  # type: ignore[assignment]
                    for m in md_list:
                        if m not in pm:
                            pm.append(m)
                    pe: list[dict[str, str]] = prev["ex"]  # type: ignore[assignment]
                    for ex in examples:
                        if ex not in pe and len(pe) < 2:
                            pe.append(ex)

    return entries, dict(synsets), ref_py


def load_cedict(
    path: Path,
) -> tuple[
    dict[str, dict[str, object]],
    dict[str, str],
    dict[str, set[str]],
    set[str],
    dict[str, set[str]],
    dict[str, set[str]],
]:
    """Parse CC-CEDICT into glosses + a typed orthographic relation graph.

    Only entries whose *entire* definition is "variant of ..." (or "old
    variant of ...") are treated as pure orthographic variants.  This is
    deliberately stricter than the lookup bridge: 與 is a variant of 歟 in one
    reading but is also a normal traditional character, so it must not be
    collapsed.  The returned graph is bidirectional for display; the directed
    map is used to choose a canonical variant target.
    """
    out: dict[str, dict[str, object]] = {}
    s2t: dict[str, str] = {}
    trad_candidates: dict[str, set[str]] = defaultdict(set)
    defs_by_trad: dict[str, list[str]] = defaultdict(list)
    raw = gzip.decompress(path.read_bytes()).decode("utf-8", errors="replace")
    pat = re.compile(r"^(\S+)\s+(\S+)\s+\[([^\]]+)\]\s+/(.+)/$")
    for line in raw.splitlines():
        if not line or line.startswith("#"):
            continue
        m = pat.match(line)
        if not m:
            continue
        trad, simp, py, defs_raw = m.groups()
        raw_defs = [d.strip() for d in defs_raw.split("/") if d.strip()]
        defs_by_trad[trad].extend(raw_defs)
        defs = [clean_gloss(d) for d in defs_raw.split("/") if d.strip()]
        # Deprioritize pure variant/surname lines
        defs_filtered = [
            d for d in defs
            if not d.startswith("variant of ") and not d.startswith("old variant of ")
            and not d.startswith("CL:")
        ]
        if not defs_filtered:
            defs_filtered = defs
        if trad not in out:
            out[trad] = {"simp": simp, "py": py, "en": defs_filtered[:4]}
        else:
            existing = out[trad]["en"]
            assert isinstance(existing, list)
            for d in defs_filtered:
                if d not in existing and len(existing) < 5:
                    existing.append(d)
        if len(simp) == 1 and len(trad) == 1 and simp != trad:
            s2t.setdefault(simp, trad)
            trad_candidates[simp].add(trad)

    variant_re = re.compile(r"^(?:old |ancient |erhua )?variant of ")
    variant_graph: dict[str, set[str]] = defaultdict(set)
    variant_targets: dict[str, set[str]] = defaultdict(set)
    pure_variants: set[str] = set()
    for trad, defs in defs_by_trad.items():
        variant_defs = [d for d in defs if variant_re.match(d)]
        if not variant_defs:
            continue
        if not all(
            variant_re.match(d)
            or d.startswith("CL:")
            or d.startswith("classifier ")
            for d in defs
        ):
            continue
        pure_variants.add(trad)
        for definition in variant_defs:
            target = variant_re.sub("", definition)
            target = re.sub(r"\[[^\]]*\]", "", target)
            target = target.split("|")[0].split(",")[0].strip()
            if len(target) != 1 or target == trad:
                continue
            variant_targets[trad].add(target)
            variant_graph[trad].add(target)
            variant_graph[target].add(trad)

    return (
        out,
        s2t,
        dict(variant_graph),
        pure_variants,
        dict(variant_targets),
        dict(trad_candidates),
    )


def parse_cldf_mc_readings(raw: str) -> list[list[str]]:
    """Parse the upstream CLDF ``MC_Readings`` JSON ([音韻地位, 反切] pairs)."""
    if not raw.strip():
        return []
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError:
        return []
    if not isinstance(parsed, list):
        return []
    readings: list[list[str]] = []
    for item in parsed:
        if not isinstance(item, list) or len(item) < 2:
            continue
        position = str(item[0]).strip()
        fanqie = str(item[1]).strip()
        if position:
            readings.append([position, fanqie])
    return readings


def align_mc_to_readings(
    hpps: list[str],
    cldf_forms: list[tuple[int, str, str]],
) -> list[str]:
    """Align each site HPP reading to a CLDF per-form MC position.

    CLDF forms carry the tone class and aligned Guangyun position for each
    lect-specific reading.  The site's core-char tables are usually a subset of
    those forms, so we match tone classes as an ordered subsequence.
    """
    if not hpps:
        return []
    if not cldf_forms:
        return [""] * len(hpps)
    site_tones = [
        match.group(1) if (match := re.search(r"(\d+)$", hpp.strip())) else ""
        for hpp in hpps
    ]
    cldf_tones = [tone for _, tone, _ in cldf_forms]
    if len(site_tones) == len(cldf_tones) and all(
        a == b or not a or not b for a, b in zip(site_tones, cldf_tones)
    ):
        return [mc for _, _, mc in cldf_forms]
    indices: list[int] = []
    start = 0
    for tone in site_tones:
        if not tone:
            return [""] * len(hpps)
        try:
            index = cldf_tones.index(tone, start)
        except ValueError:
            return [""] * len(hpps)
        indices.append(index)
        start = index + 1
    return [cldf_forms[index][2] for index in indices]


EX_NON_HAKKA_TAGS = {
    "Cantonese", "Mandarin", "Min-Nan", "Min-Dong", "Wu", "Teochew", "Hokkien",
    "Taishanese", "Gan", "Xiang", "Jin", "Hong-Kong", "Taiwanese", "Sichuanese",
    "Beijing", "Shanghainese",
    "Jyutping", "POJ", "Tâi-lô", "Bàng-uâ-cê", "Wugniu", "Pinyin", "Bopomofo",
    "Peng'im", "Yale", "Guangdong", "Foochow-Romanized", "Hinghwa-Romanized",
    "Classical-Chinese", "Literary-Chinese",
}


def extract_wiktionary_hakka(path: Path, target_words: set[str], target_chars: set[str]) -> dict[str, dict[str, object]]:
    """Stream kaikki.org Chinese JSONL.gz and extract Hakka-tagged + general glosses."""
    out: dict[str, dict[str, object]] = {}
    matched = 0
    total_lines = 0
    print("  [parse] Streaming kaikki.org Chinese JSONL.gz...", flush=True)
    with gzip.open(path, "rt", encoding="utf-8", errors="replace") as f:
        for line in f:
            total_lines += 1
            if total_lines % 25000 == 0:
                print(f"    ...{total_lines:,} lines, {matched:,} matched", flush=True)
            if not line.strip():
                continue
            # Fast pre-filter before json.loads
            try:
                obj = json.loads(line)
            except json.JSONDecodeError:
                continue
            word = obj.get("word", "")
            if not word or (word not in target_words and word not in target_chars):
                continue

            # Check if Hakka-specific pronunciation/sense exists
            senses = obj.get("senses") or []
            hak_glosses: list[str] = []
            gen_glosses: list[str] = []
            examples: list[dict[str, str]] = []
            pos = obj.get("pos", "")

            has_hak_sound = any(
                "Hakka" in " ".join(s.get("tags") or [])
                for s in (obj.get("sounds") or [])
            )

            for s in senses:
                raw_gs = s.get("glosses") or []
                if not raw_gs:
                    continue
                g = clean_gloss(raw_gs[0])
                if is_junk_wikt_gloss(g):
                    continue
                tags = s.get("tags") or []
                raw_tags = s.get("raw_tags") or []
                tag_set = set(str(x) for x in tags)
                tag_blob = " ".join(str(x) for x in (*tags, *raw_tags))
                # Filter HK Cantonese slang/neologisms that inherit "Hakka" from shared headers
                if (
                    "Hong-Kong" in tag_set
                    and "Cantonese" in tag_set
                    and any(t in tag_set for t in ("slang", "neologism", "euphemistic"))
                ):
                    continue
                is_hak_sense = "Hakka" in tag_blob
                if not is_hak_sense and any(m in tag_blob for m in NON_HAKKA_DIALECT_MARKERS):
                    continue
                if is_hak_sense:
                    if g not in hak_glosses and len(hak_glosses) < 5:
                        hak_glosses.append(g)
                else:
                    # Skip overly specialized historical/archaic senses if alternatives exist
                    if g not in gen_glosses and len(gen_glosses) < 4:
                        gen_glosses.append(g)
                for ex in (s.get("examples") or []):
                    t_ex = clean_gloss(ex.get("text", ""))
                    tr_ex = clean_gloss(ex.get("english", "") or ex.get("translation", ""))
                    ex_tags = {str(x) for x in (*(ex.get("tags") or []), *(ex.get("raw_tags") or []))}
                    if ("Hakka" not in ex_tags) and (ex_tags & EX_NON_HAKKA_TAGS):
                        continue
                    if t_ex and tr_ex and ("Hakka" in ex_tags or is_hak_sense) and len(t_ex) <= 80:
                        tr_key = tr_ex.strip().lower()
                        is_simp = "Simplified-Chinese" in ex_tags
                        is_trad = "Traditional-Chinese" in ex_tags
                        existing = next((x for x in examples if x["en"].strip().lower() == tr_key), None)
                        if existing is not None:
                            if is_trad and existing["hak"] != t_ex:
                                existing["hakS"] = existing["hak"]
                                existing["hak"] = t_ex
                            elif is_simp and existing["hak"] != t_ex:
                                existing["hakS"] = t_ex
                            elif existing["hak"] != t_ex and "hakS" not in existing:
                                existing["hakS"] = t_ex
                        elif len(examples) < 2:
                            examples.append({"hak": t_ex, "en": tr_ex})

            if not hak_glosses and not gen_glosses:
                continue

            prev = out.get(word)
            if prev is None:
                out[word] = {
                    "hak": hak_glosses,
                    "gen": gen_glosses,
                    "pos": pos,
                    "ex": examples,
                    "hasHak": bool(hak_glosses or has_hak_sound),
                }
                matched += 1
            else:
                ph: list[str] = prev["hak"]  # type: ignore[assignment]
                pg: list[str] = prev["gen"]  # type: ignore[assignment]
                pe: list[dict[str, str]] = prev["ex"]  # type: ignore[assignment]
                for g in hak_glosses:
                    if g not in ph and len(ph) < 5:
                        ph.append(g)
                for g in gen_glosses:
                    if g not in pg and len(pg) < 4:
                        pg.append(g)
                for ex in examples:
                    tr_key = ex.get("en", "").strip().lower()
                    existing = next((x for x in pe if x.get("en", "").strip().lower() == tr_key and tr_key), None)
                    if existing is not None:
                        if ex.get("hakS") and not existing.get("hakS"):
                            existing["hakS"] = ex["hakS"]
                        elif ex.get("hak") and ex["hak"] != existing.get("hak") and not existing.get("hakS"):
                            existing["hakS"] = ex["hak"]
                    elif ex not in pe and len(pe) < 2:
                        pe.append(ex)
                if hak_glosses or has_hak_sound:
                    prev["hasHak"] = True
    print(f"  [parse] Done: {total_lines:,} JSONL lines -> {matched:,} matched entries.", flush=True)
    return out


def build_kwic_index(words_set: set[str], wiki_path: Path) -> dict[str, list[str]]:
    """Index up to 2 short real CC BY-SA 4.0 Hakka Wikipedia sentences per word."""
    if not wiki_path.exists():
        print("  [wiki] Local Hakka Wikipedia KWIC file not found; skipping KWIC.", flush=True)
        return {}
    kwic: dict[str, list[str]] = defaultdict(list)
    sents: list[str] = []
    seen_sents: set[str] = set()
    for line in wiki_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        if not line or line.startswith("#") or line.startswith("pageid\t"):
            continue
        cols = line.split("\t")
        if len(cols) == 3:
            text = cols[2].strip()
        else:
            text = max(cols, key=lambda c: len(HAN_RE.findall(c))).strip()
        han_len = len(HAN_RE.findall(text))
        if 6 <= han_len <= 64 and text not in seen_sents:
            seen_sents.add(text)
            sents.append(text)
    # Match multi-char words using substring scan for lengths 2..6
    for sent in sents:
        slen = len(sent)
        seen_in_sent: set[str] = set()
        for L in range(2, min(7, slen + 1)):
            for i in range(0, slen - L + 1):
                sub = sent[i : i + L]
                if sub in words_set and sub not in seen_in_sent:
                    if len(kwic[sub]) < 2:
                        kwic[sub].append(sent)
                        seen_in_sent.add(sub)
    print(f"  [wiki] Indexed KWIC examples for {len(kwic):,} words from {len(sents):,} sentences ({wiki_path.name}).", flush=True)
    return dict(kwic)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Build OpenHakka-web static dictionary data shards.")
    parser.add_argument(
        "--skip-nc",
        action="store_true",
        help="Exclude CC BY-NC-ND 3.0 TW Hakka Cert 115 verbatim shards (for commercial downstream builds).",
    )
    args = parser.parse_args(argv)
    skip_nc = should_skip_nc(args.skip_nc)

    print("=== Building hakka-dict-web static data bundles ===", flush=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "word_buckets").mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "cldf_buckets").mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "annotator").mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "moe_nd").mkdir(parents=True, exist_ok=True)
    for sub in ("word_buckets", "cldf_buckets", "moe_nd"):
        for old in (OUT_DIR / sub).glob("*.json"):
            old.unlink()
    REVIEW_OUT_TSV.parent.mkdir(parents=True, exist_ok=True)

    # 1. Fetch to-hakka simp/trad + full runtime chars/words (v0.2.1)
    st_path = download_cached(
        gh_raw_url(REPOS["to-hakka"], "data/simp_trad.tsv", TO_HAKKA_RELEASE_TAG),
        f"to_hakka_simp_trad_{TO_HAKKA_RELEASE_TAG}.tsv",
    )
    simp_trad: dict[str, str] = {}
    for line in st_path.read_text(encoding="utf-8").splitlines():
        if "\t" in line:
            s, t = line.split("\t", 1)
            if len(s) == 1 and len(t) == 1:
                simp_trad[s] = t
    # Keep a clean snapshot of to-hakka's 1-to-1 bridge before CC-CEDICT extends simp_trad.
    to_hakka_simp_trad: dict[str, str] = dict(simp_trad)

    hy_rt_chars: dict[str, list[str]] = {}
    hy_rt_tags: dict[str, str] = {}
    hy_rt_chars_path = download_cached(
        gh_raw_url(REPOS["to-hakka"], "data/huiyang_chars.tsv", TO_HAKKA_RELEASE_TAG),
        f"to_hakka_huiyang_chars_rt_{TO_HAKKA_RELEASE_TAG}.tsv",
    )
    for line in hy_rt_chars_path.read_text(encoding="utf-8").splitlines():
        if not line or "\t" not in line:
            continue
        parts = line.split("\t")
        ch = parts[0].strip()
        if len(ch) != 1:
            continue
        prons = [p.strip() for p in parts[1].split("|") if p.strip()]
        if prons:
            hy_rt_chars[ch] = prons
        if len(parts) >= 3 and parts[2].strip():
            hy_rt_tags[ch] = parts[2].strip()

    def expand_hy_default_pron(word: str) -> str | None:
        syls: list[str] = []
        for ch in word:
            c_prons = hy_rt_chars.get(ch)
            if not c_prons:
                trad = to_hakka_simp_trad.get(ch)
                if trad:
                    c_prons = hy_rt_chars.get(trad)
            if not c_prons:
                return None
            syls.append(c_prons[0])
        return " ".join(syls)

    hy_runtime_weights: dict[str, int] = {}
    hy_rt_words: dict[str, tuple[list[str], int]] = {}
    hy_rt_words_path = download_cached(
        gh_raw_url(REPOS["to-hakka"], "data/huiyang_words.tsv", TO_HAKKA_RELEASE_TAG),
        f"to_hakka_huiyang_words_rt_{TO_HAKKA_RELEASE_TAG}.tsv",
    )
    for line in hy_rt_words_path.read_text(encoding="utf-8").splitlines():
        if not line or "\t" not in line:
            continue
        parts = line.split("\t")
        w = parts[0].strip()
        if not w:
            continue
        wt = int(parts[2]) if len(parts) >= 3 and parts[2].strip().isdigit() else 10
        hy_runtime_weights[w] = wt
        raw_prons = parts[1].strip() if len(parts) >= 2 else ""
        if raw_prons:
            prons = [re.sub(r"\s+", " ", p.strip()) for p in raw_prons.split("|") if p.strip()]
        else:
            expanded = expand_hy_default_pron(w)
            prons = [expanded] if expanded else []
        if prons:
            hy_rt_words[w] = (prons, wt)

    # 2. Load OpenHakka-Glossary (unified CC BY 4.0 TSV split by `grade`) + Zenodo 24754884 + Tiengong (CC BY-SA 4.0)
    glossary_path = _resolve_glossary_file()
    if glossary_path is not None:
        print(f"Loading OpenHakka-Glossary ({GLOSSARY_RELEASE_TAG}) from {glossary_path}...", flush=True)
        unified_entries, unified_synsets = load_curated_glossary(glossary_path)
        glossary, pan_glossary, synsets = split_glossary_by_grade(unified_entries, unified_synsets)
    else:
        glossary, synsets = load_curated_glossary(GLOSSARY_TSV)
        pan_glossary, _ = load_curated_glossary(PANHAKKA_GLOSSARY_TSV)
    if pan_glossary:
        print(f"Loaded OpenHakka pan-dialect original glossary: {len(pan_glossary):,} headwords ({sum(len(v) for v in pan_glossary.values()):,} senses).", flush=True)
    print(f"Loaded curated A-grade glossary: {len(glossary)} headwords ({sum(len(v) for v in glossary.values())} senses), {len(synsets)} synsets.", flush=True)
    tiengong_words, tiengong_chars = load_tiengong_dict()
    print(
        f"Loaded Tiengong (CC BY-SA 4.0): {len(tiengong_words):,} multi-char words, {len(tiengong_chars):,} single chars.",
        flush=True,
    )
    zenodo_p = download_cached(
        "https://zenodo.org/api/records/24754884/files/%E6%A2%85%E6%83%A0%E5%AE%A2%E5%AE%B6%E8%A9%B1%E8%A9%9E%E8%A1%A8.csv/content",
        "zenodo_meihui_24754884.csv",
        binary=True,
    )
    zen_entries, zen_synsets, zen_ref_py = load_zenodo_meihui(zenodo_p)
    print(
        f"Loaded Zenodo 24754884: {len(zen_entries):,} Hakka forms, {len(zen_synsets):,} synsets.",
        flush=True,
    )

    # 3. Load all 10+1 core char & word tables
    dialect_slug_to_idx = {str(d["slug"]): i for i, d in enumerate(CORE_DIALECTS)}
    chars_data: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    chars_reading_sources: dict[str, dict[str, str]] = defaultdict(dict)
    chars_meta: dict[str, dict[str, object]] = {}
    words_readings: dict[str, dict[str, list[dict[str, str]]]] = defaultdict(lambda: defaultdict(list))
    word_repo_sources: dict[str, set[str]] = defaultdict(set)
    word_primary_hy: dict[str, str] = {}
    word_primary_hy_source: dict[str, str] = {}
    word_headword_sources: dict[str, list[str]] = defaultdict(list)
    dialect_char_counts: dict[str, int] = {}
    dialect_word_counts: dict[str, int] = {}
    annotator_chars: dict[str, dict[str, list[str]]] = {}
    annotator_char_tags: dict[str, dict[str, str]] = {}
    annotator_words: dict[str, dict[str, tuple[list[str], int]]] = {}

    for d in CORE_DIALECTS:
        slug = str(d["slug"])
        c_repo_key, c_rel = d["charSrc"]  # type: ignore[misc]
        c_path = download_cached(
            gh_raw_url(REPOS[c_repo_key], c_rel, SOURCE_RELEASE_TAGS[c_repo_key]),
            f"chars_{slug}_{SOURCE_RELEASE_TAGS[c_repo_key]}.tsv",
        )
        c_rows = read_tsv_rows(c_path)
        ck = next(iter(c_rows[0].keys()))
        c_source_id = _require_source_id(CHAR_SOURCE_IDS[c_repo_key])
        ann_c: dict[str, list[str]] = defaultdict(list)
        ann_t: dict[str, str] = {}
        seen_c: set[str] = set()
        for r in c_rows:
            ch = r[ck].strip()
            kp = r.get("客拼", "").strip()
            form = r.get("字形", "").strip()
            if not ch or not kp:
                continue
            if form == "簡" and len(ch) == 1:
                continue
            if len(ch) != 1:
                continue
            seen_c.add(ch)
            chars_reading_sources[ch][slug] = c_source_id
            if kp not in chars_data[ch][slug]:
                chars_data[ch][slug].append(kp)
            if kp not in ann_c[ch]:
                ann_c[ch].append(kp)
            if slug == "huiyang" and ch in hy_rt_tags:
                ann_t[ch] = hy_rt_tags[ch]
        dialect_char_counts[slug] = len(seen_c)
        annotator_chars[slug] = dict(ann_c)
        annotator_char_tags[slug] = ann_t

        w_src = d["wordSrc"]
        ann_w: dict[str, tuple[list[str], int]] = {}
        seen_w: set[str] = set()
        if w_src is not None:
            w_repo_key, w_rel = w_src  # type: ignore[misc]
            w_path = download_cached(
                gh_raw_url(REPOS[w_repo_key], w_rel, SOURCE_RELEASE_TAGS[w_repo_key]),
                f"words_{slug}_{SOURCE_RELEASE_TAGS[w_repo_key]}.tsv",
            )
            w_rows = read_tsv_rows(w_path)
            wk = next(iter(w_rows[0].keys()))
            word_table_source_id = _require_source_id(WORD_TABLE_SOURCE_IDS[w_repo_key])
            for r in w_rows:
                w = re.sub(r"[①②③④⑤⑥⑦⑧⑨⑩]+$", "", r[wk].strip())
                kp = re.sub(r"\s+", " ", r.get("客拼", "").strip())
                wtype = r.get("類型", "詞").strip() or "詞"
                src = r.get("來源", "").strip()
                note = r.get("註釋", "").strip()
                if not w or not kp:
                    continue
                seen_w.add(w)
                _add_unique(word_headword_sources[w], word_table_source_id)
                rec = {"p": kp, "t": wtype, "s": src, "sourceId": word_table_source_id}
                if note:
                    rec["n"] = note
                if not any(x["p"] == kp for x in words_readings[w][slug]):
                    words_readings[w][slug].append(rec)
                    word_repo_sources[w].add(w_repo_key)
                if slug == "huiyang" and w not in word_primary_hy:
                    word_primary_hy[w] = kp
                    word_primary_hy_source[w] = word_table_source_id
                if "…" not in w and "□" not in w and len(kp.split()) == len(w):
                    if w not in ann_w:
                        wt = hy_runtime_weights.get(w, 120 if wtype == "詞" else 80)
                        ann_w[w] = ([kp], wt)
                    elif kp not in ann_w[w][0]:
                        ann_w[w][0].append(kp)
        dialect_word_counts[slug] = len(seen_w)
        annotator_words[slug] = ann_w
        print(f"  [core] {slug:24s} chars={len(seen_c):6,d} words={len(seen_w):6,d}", flush=True)

    # Also ensure every A-grade glossary & Zenodo multi-char headword exists in words_readings
    for hw in glossary.keys():
        if len(hw) >= 2 and hw not in words_readings:
            words_readings[hw]  # ensure entry exists
            _add_unique(word_headword_sources[hw], SID_CORE_GLOSSARY)
    for hw in zen_entries.keys():
        if len(hw) >= 2 and hw not in words_readings:
            words_readings[hw]  # register without fabricating single-point fieldwork readings
            _add_unique(word_headword_sources[hw], SID_SYNDICT)

    # 4. Load Hakka-CLDF (231 varieties, parameters w/ Middle Chinese, 714k forms)
    cldf_langs_p = download_cached(
        gh_raw_url(REPOS["cldf"], "cldf/wordlist/languages.csv", CLDF_RELEASE_TAG),
        f"cldf_languages_{CLDF_RELEASE_TAG}.csv",
    )
    cldf_params_p = download_cached(
        gh_raw_url(REPOS["cldf"], "cldf/wordlist/parameters.csv", CLDF_RELEASE_TAG),
        f"cldf_parameters_{CLDF_RELEASE_TAG}.csv",
    )
    cldf_forms_p = CACHE_DIR / f"cldf_forms_{CLDF_RELEASE_TAG}.csv"
    if not cldf_forms_p.exists():
        tar_p = download_cached(
            f"https://github.com/HakkaCL/Hakka-CLDF/releases/download/{CLDF_RELEASE_TAG}/hakka-cldf-{CLDF_RELEASE_TAG}-cldf.tar.gz",
            f"hakka-cldf-{CLDF_RELEASE_TAG}-cldf.tar.gz",
            binary=True,
        )
        print(f"  [extract] Extracting forms.csv from hakka-cldf-{CLDF_RELEASE_TAG}-cldf.tar.gz...", flush=True)
        with tarfile.open(tar_p, "r:gz") as tf:
            member = next((m for m in tf.getmembers() if m.name.endswith("wordlist/forms.csv")), None)
            if member is None:
                raise RuntimeError(f"wordlist/forms.csv not found inside hakka-cldf-{CLDF_RELEASE_TAG}-cldf.tar.gz")
            extracted = tf.extractfile(member)
            assert extracted is not None
            cldf_forms_p.write_bytes(extracted.read())

    cldf_langs: list[dict[str, object]] = []
    lang_id_to_idx: dict[str, int] = {}
    with cldf_langs_p.open(encoding="utf-8-sig") as f:
        for idx, row in enumerate(csv.DictReader(f)):
            lid = row["ID"].strip()
            lang_id_to_idx[lid] = idx
            lat = float(row["Latitude"]) if row.get("Latitude") else None
            lng = float(row["Longitude"]) if row.get("Longitude") else None
            year = int(row["Year"]) if row.get("Year", "").isdigit() else None
            tone_values: dict[str, str] = {}
            if row.get("Tones_JSON", "").strip():
                try:
                    raw_tones = json.loads(row["Tones_JSON"])
                    if isinstance(raw_tones, dict):
                        tone_values = {
                            str(k): str(v.get("value", ""))
                            for k, v in raw_tones.items()
                            if isinstance(v, dict)
                        }
                except json.JSONDecodeError:
                    tone_values = {}
            cldf_langs.append(
                {
                    "id": lid,
                    "name": row.get("Name_Trad") or row.get("Name") or lid,
                    "subgroup": row.get("Subgroup", "").strip(),
                    "loc": row.get("Location", "").strip(),
                    "tier": row.get("Tier", "").strip(),
                    "lat": round(lat, 4) if lat is not None else None,
                    "lng": round(lng, 4) if lng is not None else None,
                    "year": year,
                    "isHist": row.get("Is_Historical") == "1",
                    "isShe": row.get("Is_She") == "1",
                    "toneValues": tone_values,
                }
            )
    curated_tone_values = {
        str(d["cldfId"]): d["toneValues"]
        for d in CORE_DIALECTS
        if d["toneValues"]
    }
    for lang in cldf_langs:
        curated = curated_tone_values.get(str(lang["id"]))
        if curated:
            lang["toneValues"] = curated

    param_id_to_char: dict[str, str] = {}
    with cldf_params_p.open(encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            pid = row["ID"].strip()
            ch = row["Name"].strip()
            if len(ch) != 1:
                continue
            param_id_to_char[pid] = ch
            mc_pos = row.get("MC_Pos", "").strip()
            meta: dict[str, object] = {}
            if mc_pos:
                meta["mc"] = mc_pos
                meta["mcParts"] = [
                    row.get("MC_Initial", "").strip(),
                    row.get("MC_Voicing", "").strip(),
                    row.get("MC_She", "").strip(),
                    row.get("MC_Division", "").strip(),
                    row.get("MC_Kaihe", "").strip(),
                    row.get("MC_Tone", "").strip(),
                ]
            mc_readings = parse_cldf_mc_readings(row.get("MC_Readings", ""))
            if mc_readings:
                meta["mcReadings"] = mc_readings
            chars_meta[ch] = meta

    cldf_buckets: list[dict[str, list[dict[str, object]]]] = [
        defaultdict(list) for _ in range(NUM_BUCKETS)
    ]
    core_dialect_slugs = {str(d["slug"]) for d in CORE_DIALECTS}
    cldf_form_mc: dict[str, dict[str, list[tuple[int, str, str]]]] = defaultdict(
        lambda: defaultdict(list)
    )
    form_rows = 0
    with cldf_forms_p.open(encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            ch = param_id_to_char.get(row.get("Parameter_ID", "").strip())
            lang_id = row.get("Language_ID", "").strip()
            lidx = lang_id_to_idx.get(lang_id)
            if ch is None or lidx is None:
                continue
            raw_val = (row.get("Value") or row.get("Form") or "").strip()
            ipa_val = (row.get("IPA") or row.get("Form") or raw_val).strip()
            if not raw_val and not ipa_val:
                continue
            bidx = ord(ch) % NUM_BUCKETS
            # Reading objects carry CLDF factual fields and the stable form ID.
            # Source-isolated MOE / certification glosses are deliberately not
            # copied into them (see NOTICE.md).
            cldf_buckets[bidx][ch].append(
                {
                    "id": (row.get("ID") or "").strip(),
                    "varietyId": lang_id,
                    "value": raw_val,
                    "form": ipa_val,
                    "mc": (row.get("MC_Pos") or "").strip(),
                    "toneClass": (row.get("Tone_Class") or "").strip(),
                    "toneContour": (row.get("Tone_Contour") or "").strip(),
                    "source": (row.get("Source") or "").strip(),
                    "license": (row.get("Provenance_License") or "").strip(),
                }
            )
            if lang_id in core_dialect_slugs:
                seq_text = row.get("ID", "").rsplit("_", 1)[-1]
                if seq_text.isdigit():
                    cldf_form_mc[lang_id][ch].append(
                        (
                            int(seq_text),
                            row.get("Tone_Class", "").strip(),
                            row.get("MC_Pos", "").strip(),
                        )
                    )
            form_rows += 1
    for by_char in cldf_form_mc.values():
        for rows in by_char.values():
            rows.sort(key=lambda item: item[0])
    print(f"  [cldf] {len(cldf_langs)} varieties, {len(param_id_to_char):,} chars, {form_rows:,} forms.", flush=True)

    # 5. Fetch CC-CEDICT + kaikki.org Chinese JSONL.gz
    cedict_p = download_cached(
        "https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz",
        "cedict.txt.gz",
        binary=True,
    )
    (
        cedict,
        cedict_s2t,
        cedict_variant_graph,
        cedict_pure_variants,
        cedict_variant_targets,
        cedict_trad_candidates,
    ) = load_cedict(cedict_p)
    for s, t in cedict_s2t.items():
        simp_trad.setdefault(s, t)
    # Directed variant→canonical map, used only to clean the preferred
    # Traditional candidate returned by OpenCC (e.g. 僞 → 偽).
    variant_canonical = {
        variant: sorted(targets)[0]
        for variant, targets in cedict_variant_targets.items()
        if targets
    }
    print(f"  [cedict] {len(cedict):,} unique trad headwords.", flush=True)

    # Helper to compute simplified/traditional display strings
    def to_simp(word: str) -> str:
        return to_simp_display(word)

    def to_trad(word: str) -> str:
        return "".join(simp_trad.get(c, c) for c in word)

    kaikki_p = download_cached(
        "https://kaikki.org/dictionary/Chinese/kaikki.org-dictionary-Chinese.jsonl.gz",
        "kaikki_chinese.jsonl.gz",
        binary=True,
    )
    all_target_words = set(words_readings.keys())
    expanded_target_words = set(all_target_words)
    for w in all_target_words:
        for cand in gen_orthographic_variants(w, include_hakka=True):
            expanded_target_words.add(cand)
    all_target_chars = set(chars_data.keys()) | set(chars_meta.keys())
    wikt = extract_wiktionary_hakka(kaikki_p, expanded_target_words, all_target_chars)

    zh_kaikki_p = download_cached(
        "https://kaikki.org/dictionary/downloads/zh/zh-extract.jsonl.gz",
        "kaikki_zhwikt.jsonl.gz",
        binary=True,
    )
    zh_wikt = extract_zh_wiktionary(zh_kaikki_p, expanded_target_words, all_target_chars, to_trad)

    # 6. Build Hakka Wikipedia KWIC index (CC BY-SA 4.0)
    kwic = build_kwic_index(all_target_words, WIKI_LOCAL_FALLBACK)

    # 7. Assemble rich word records, buckets, search indexes, and review queue
    word_buckets: list[dict[str, dict[str, object]]] = [{} for _ in range(NUM_BUCKETS)]
    search_core: list[list[object]] = []
    search_extended: list[list[object]] = []
    review_candidates: list[dict[str, object]] = []
    grade_counts = Counter()
    variant_gloss_gains = Counter()
    tiengong_word_matches = 0

    # Pre-index word -> compounds for char pages
    char_compounds: dict[str, list[tuple[int, str]]] = defaultdict(list)

    all_words_sorted = sorted(words_readings.keys())
    for w in all_words_sorted:
        dmap = words_readings[w]
        d_mask = 0
        field_pts = 0
        first_pron = ""
        first_pron_source = ""
        for slug, recs in dmap.items():
            idx = dialect_slug_to_idx[slug]
            d_mask |= (1 << idx)
            if CORE_DIALECTS[idx]["isFieldwork"]:
                field_pts += 1
            if not first_pron and recs:
                first_pron = recs[0]["p"]
                first_pron_source = str(recs[0].get("sourceId", ""))
        primary_pron = word_primary_hy.get(w, first_pron) or zen_ref_py.get(w, "")
        primary_pron_source = ""
        if word_primary_hy.get(w) is not None:
            primary_pron_source = word_primary_hy_source.get(w, SID_TO_HAKKA)
        elif first_pron:
            primary_pron_source = first_pron_source
        elif w in zen_ref_py:
            primary_pron_source = SID_SYNDICT
        primary_src = ""
        if not first_pron and w in zen_ref_py:
            primary_src = "梅惠綜合"
        toneless = " ".join(strip_tone(s) for s in primary_pron.split())

        # Determine layered glosses non-destructively (keep original headword untouched; track variant link `via`)
        # Two-tier variant lookup: Hakka pairs (唔↔毋/冇↔無/佢↔渠/𠊎↔厓/涯) ONLY for Hakka-specific sources.
        g_entries, g_via = lookup_glossary_with_variant(glossary, w, include_hakka=True)
        p_entries, p_via = lookup_glossary_with_variant(pan_glossary, w, include_hakka=True)
        z_entry, z_via = lookup_with_variant(zen_entries, w, include_hakka=True)
        t_entry, t_via = lookup_with_variant(tiengong_words, w, include_hakka=True)

        zh_exact = zh_wikt.get(w)
        zh_hak: list[str] = list(zh_exact["hak"]) if (zh_exact and zh_exact["hak"]) else []  # type: ignore[arg-type]
        zh_hak_via = ""
        zh_hak_pos = str(zh_exact["pos"]) if zh_exact else ""
        if not zh_hak:
            for cand in gen_orthographic_variants(w, include_hakka=True):
                hit = zh_wikt.get(cand)
                if hit and hit["hak"]:
                    zh_hak = list(hit["hak"])  # type: ignore[arg-type]
                    zh_hak_via = cand
                    zh_hak_pos = str(hit["pos"])
                    break

        zh_gen: list[str] = list(zh_exact["gen"]) if (zh_exact and zh_exact["gen"]) else []  # type: ignore[arg-type]
        zh_gen_via = ""
        zh_gen_pos = str(zh_exact["pos"]) if zh_exact else ""
        if not zh_gen:
            for cand in gen_orthographic_variants(w, include_hakka=False):
                hit = zh_wikt.get(cand)
                if hit and hit["gen"]:
                    zh_gen = list(hit["gen"])  # type: ignore[arg-type]
                    zh_gen_via = cand
                    zh_gen_pos = str(hit["pos"])
                    break

        w_exact = wikt.get(w)
        w_hak: list[str] = list(w_exact["hak"]) if (w_exact and w_exact["hak"]) else []  # type: ignore[arg-type]
        w_hak_via = ""
        w_hak_pos = str(w_exact["pos"]) if w_exact else ""
        if not w_hak:
            for cand in gen_orthographic_variants(w, include_hakka=True):
                hit = wikt.get(cand)
                if hit and hit["hak"]:
                    w_hak = list(hit["hak"])  # type: ignore[arg-type]
                    w_hak_via = cand
                    w_hak_pos = str(hit["pos"])
                    break

        w_gen: list[str] = list(w_exact["gen"]) if (w_exact and w_exact["gen"]) else []  # type: ignore[arg-type]
        w_gen_via = ""
        w_gen_pos = str(w_exact["pos"]) if w_exact else ""
        if not w_gen:
            for cand in gen_orthographic_variants(w, include_hakka=False):
                hit = wikt.get(cand)
                if hit and hit["gen"]:
                    w_gen = list(hit["gen"])  # type: ignore[arg-type]
                    w_gen_via = cand
                    w_gen_pos = str(hit["pos"])
                    break

        c_entry = cedict.get(w) or cedict.get(to_trad(w))
        c_via = ""
        if c_entry is None:
            c_entry, c_via = lookup_with_variant(cedict, w, include_hakka=False)

        zh_gloss = ""
        en_gloss = ""
        gloss_sources: list[dict[str, object]] = []
        mandarin_values: list[dict[str, object]] = []
        en_keys: list[str] = []
        examples: list[dict[str, str]] = []
        synonym_values: list[dict[str, object]] = []
        concept_id = ""
        grade = ""

        if g_entries:
            grade = "A"
            if g_via:
                variant_gloss_gains["glossary_A"] += 1
            for g_entry in g_entries:
                g_zh = str(g_entry["zh"])
                g_en = str(g_entry["en"])
                if g_zh and not zh_gloss:
                    zh_gloss = g_zh
                if g_en and not en_gloss:
                    en_gloss = g_en
                for md_value in g_entry["md"]:  # type: ignore[union-attr]
                    _add_sourced_value(mandarin_values, str(md_value), SID_CORE_GLOSSARY)
                en_keys.extend(g_entry["enKeys"])  # type: ignore[arg-type]
                cid_val = str(g_entry["cid"])
                if cid_val:
                    if not concept_id:
                        concept_id = cid_val
                    if cid_val in synsets:
                        for sibling in synsets[cid_val]:
                            if sibling != w:
                                _add_sourced_value(synonym_values, sibling, SID_CORE_GLOSSARY)
                gloss_sources.append({
                    "grade": "A",
                    "src": "OpenHakka 詞義庫",
                    "license": "CC BY 4.0",
                    "sourceId": SID_CORE_GLOSSARY,
                    "lang": "hak",
                    "zh": g_zh,
                    "en": g_en,
                    "pos": str(g_entry["pos"]),
                    "reg": str(g_entry["reg"]),
                    "note": str(g_entry["note"]),
                    **({"via": g_via} if g_via else {}),
                })
                if g_entry["exHak"] and len(examples) < 4:
                    ex_obj = {
                        "hak": str(g_entry["exHak"]),
                        "zh": str(g_entry["exZh"]),
                        "en": str(g_entry["exEn"]),
                        "src": "OpenHakka",
                        "sourceId": SID_CORE_GLOSSARY,
                    }
                    if ex_obj not in examples:
                        examples.append(ex_obj)

        if p_entries:
            if not grade:
                grade = "B"
            if p_via:
                variant_gloss_gains["openhakka_B"] += 1
            for p_entry in p_entries:
                p_zh = str(p_entry["zh"])
                p_en = str(p_entry["en"])
                if p_zh and not zh_gloss:
                    zh_gloss = p_zh
                if p_en and not en_gloss:
                    en_gloss = p_en
                for md_value in p_entry["md"]:  # type: ignore[union-attr]
                    _add_sourced_value(mandarin_values, str(md_value), SID_PAN_GLOSSARY)
                en_keys.extend(p_entry["enKeys"])  # type: ignore[arg-type]
                gloss_sources.append({
                    "grade": "B",
                    "src": "OpenHakka 詞義庫",
                    "license": "CC BY 4.0",
                    "sourceId": SID_PAN_GLOSSARY,
                    "lang": "hak",
                    "zh": p_zh,
                    "en": p_en,
                    "pos": str(p_entry["pos"]),
                    "reg": str(p_entry["reg"]),
                    "note": str(p_entry["note"]),
                    **({"via": p_via} if p_via else {}),
                })
                if p_entry["exHak"] and len(examples) < 4:
                    ex_obj = {
                        "hak": str(p_entry["exHak"]),
                        "zh": str(p_entry["exZh"]),
                        "en": str(p_entry["exEn"]),
                        "src": "OpenHakka",
                        "sourceId": SID_PAN_GLOSSARY,
                    }
                    if ex_obj not in examples:
                        examples.append(ex_obj)

        if z_entry:
            if not grade:
                grade = "B"
            z_zh = str(z_entry["zh"])
            if z_zh and not zh_gloss:
                zh_gloss = z_zh
            for md_value in z_entry["md"]:  # type: ignore[union-attr]
                _add_sourced_value(mandarin_values, str(md_value), SID_SYNDICT)
            zk = str(z_entry["key1"])
            if zk and zk in zen_synsets:
                for sib in zen_synsets[zk]:
                    if sib != w:
                        _add_sourced_value(synonym_values, sib, SID_SYNDICT, max_values=8)
            if z_zh:
                if z_via:
                    variant_gloss_gains["zenodo_B"] += 1
                gloss_sources.append({
                    "grade": "B",
                    "src": "梅惠客家話詞表（薪典及貢獻者）",
                    "license": "CC BY-SA 4.0",
                    "sourceId": SID_SYNDICT,
                    "zh": z_zh,
                    "pos": str(z_entry["pos"]),
                    **({"via": z_via} if z_via else {}),
                })
            for ex in (z_entry["ex"] or []):  # type: ignore[union-attr]
                if len(examples) < 4:
                    examples.append({**ex, "sourceId": SID_SYNDICT})

        if t_entry:
            t_senses = [str(s) for s in (t_entry.get("senses") or []) if str(s).strip()]  # type: ignore[union-attr]
            if not t_senses and t_entry.get("zh"):
                t_senses = [str(t_entry["zh"])]
            if t_senses:
                tiengong_word_matches += 1
                if not grade:
                    grade = "B"
                if not zh_gloss:
                    zh_gloss = t_senses[0]
                if t_via:
                    variant_gloss_gains["tiengong_B"] += 1
                for t_s in t_senses:
                    gloss_sources.append({
                        "grade": "B",
                        "src": TIENGONG_SRC_LABEL,
                        "license": "CC BY-SA 4.0",
                        "sourceId": SID_TIENGONG,
                        "zh": t_s,
                        **({"via": t_via} if t_via else {}),
                    })
            for tex in (t_entry["ex"] or []):  # type: ignore[union-attr]
                if len(examples) < 4:
                    tex_obj = {"hak": str(tex), "src": TIENGONG_SRC_LABEL, "sourceId": SID_TIENGONG}
                    if tex_obj not in examples:
                        examples.append(tex_obj)

        if zh_hak:
            if not grade:
                grade = "B"
            zh_joined = "；".join(zh_hak[:3])
            if not zh_gloss:
                zh_gloss = zh_joined
            if zh_hak_via:
                variant_gloss_gains["zhwikt_hak_B"] += 1
            gloss_sources.append({
                "grade": "B",
                "src": "維基詞典（客語）",
                "license": "CC BY-SA 4.0",
                "sourceId": SID_WIKT_ZH,
                "zh": zh_joined,
                "pos": zh_hak_pos,
                **({"via": zh_hak_via} if zh_hak_via else {}),
            })

        if w_hak:
            if not grade:
                grade = "B"
            if not en_gloss:
                en_gloss = "; ".join(w_hak[:3])
            if w_hak_via:
                variant_gloss_gains["enwikt_hak_B"] += 1
            gloss_sources.append({
                "grade": "B",
                "src": "Wiktionary (Hakka)",
                "license": "CC BY-SA 4.0",
                "sourceId": SID_WIKT_EN,
                "en": "; ".join(w_hak),
                "pos": w_hak_pos,
                **({"via": w_hak_via} if w_hak_via else {}),
            })
            en_keys.extend(w_hak[:3])

        if zh_gen:
            if not grade:
                grade = "C"
            zh_gen_joined = "；".join(zh_gen[:3])
            if not zh_gloss:
                zh_gloss = zh_gen_joined
            if zh_gen_via:
                variant_gloss_gains["zhwikt_gen_C"] += 1
            gloss_sources.append({
                "grade": "C",
                "src": "維基詞典（中文）",
                "license": "CC BY-SA 4.0",
                "sourceId": SID_WIKT_ZH,
                "zh": zh_gen_joined,
                "pos": zh_gen_pos,
                **({"via": zh_gen_via} if zh_gen_via else {}),
            })

        if w_gen and not grade:
            grade = "C"
            if not en_gloss:
                en_gloss = "; ".join(w_gen[:3])
            if w_gen_via:
                variant_gloss_gains["enwikt_gen_C"] += 1
            gloss_sources.append({
                "grade": "C",
                "src": "Wiktionary (Chinese)",
                "license": "CC BY-SA 4.0",
                "sourceId": SID_WIKT_EN,
                "en": "; ".join(w_gen[:4]),
                "pos": w_gen_pos,
                **({"via": w_gen_via} if w_gen_via else {}),
            })
            en_keys.extend(w_gen[:2])
        if w_exact:
            for ex in (w_exact["ex"] or []):  # type: ignore[union-attr]
                if len(examples) < 3:
                    examples.append({**ex, "src": "Wiktionary", "sourceId": SID_WIKT_EN})

        if c_entry:
            c_en: list[str] = c_entry["en"]  # type: ignore[assignment]
            if not grade:
                grade = "C"
            if not en_gloss:
                en_gloss = "; ".join(c_en[:3])
            if c_via:
                variant_gloss_gains["cedict_C"] += 1
            gloss_sources.append({
                "grade": "C",
                "src": "CC-CEDICT",
                "license": "CC BY-SA 4.0",
                "sourceId": SID_CC_CEDICT,
                "en": "; ".join(c_en),
                "py": str(c_entry["py"]),
                **({"via": c_via} if c_via else {}),
            })
            en_keys.extend(c_en[:2])

        # Cross-link existing orthographic variant headwords separately from lexical synonyms
        variant_siblings: list[str] = []
        for cand in gen_orthographic_variants(w, include_hakka=True):
            if cand in words_readings and cand != w and cand not in variant_siblings and len(variant_siblings) < 8:
                variant_siblings.append(cand)
        if variant_siblings:
            var_set = set(variant_siblings)
            synonym_values = [
                item for item in synonym_values if item["value"] not in var_set
            ]

        for sent in kwic.get(w, []):
            if len(examples) < 4:
                examples.append({
                    "hak": sent,
                    "src": "客家語維基百科 (CC BY-SA 4.0)",
                    "sourceId": SID_WIKIPEDIA_HAK,
                })

        final_grade = grade or "U"
        grade_counts[final_grade] += 1

        # Build bucket full record
        bidx = bucket_index(w)
        simp_form = to_simp(w)
        rich: dict[str, object] = {
            "w": w,
            "s": simp_form if simp_form != w else "",
            "g": final_grade,
            "p": primary_pron,
            "d": {slug: recs for slug, recs in dmap.items()},
        }
        if primary_src:
            rich["ps"] = primary_src
        if gloss_sources:
            rich["gl"] = gloss_sources
        if mandarin_values:
            rich["md"] = mandarin_values
        if concept_id:
            rich["cid"] = concept_id
        if variant_siblings:
            rich["var"] = variant_siblings
        if synonym_values:
            rich["syn"] = synonym_values
        if examples:
            rich["ex"] = examples
        provenance: dict[str, object] = {
            "headword": list(word_headword_sources.get(w, [])),
        }
        if primary_pron and primary_pron_source:
            provenance["referenceReading"] = primary_pron_source
        if concept_id:
            provenance["conceptId"] = SID_CORE_GLOSSARY
        rich["provenance"] = provenance
        _validate_word_provenance(rich)
        word_buckets[bidx][w] = rich

        # Search row: [hw, simp_or_empty, primary_pron, toneless, d_mask, grade, gloss_zh, gloss_en, md_pipe, alt_hpp_pipe?]
        seen_prons: set[str] = {primary_pron} if primary_pron else set()
        alt_prons: list[str] = []
        for _slug, recs in dmap.items():
            for r in recs:
                p = str(r["p"]).strip()
                if p and p not in seen_prons:
                    seen_prons.add(p)
                    alt_prons.append(p)
        alt_pipe = "|".join(alt_prons)

        snippet_en = en_gloss[:90]
        md_pipe = "|".join(str(item["value"]) for item in mandarin_values)[:50]
        s_row: list[object] = [
            w,
            simp_form if simp_form != w else "",
            primary_pron,
            toneless,
            d_mask,
            final_grade,
            zh_gloss[:55],
            snippet_en,
            md_pipe,
        ]
        if alt_pipe:
            s_row.append(alt_pipe)
        if final_grade in ("A", "B") or field_pts >= 2 or (d_mask & 1):
            search_core.append(s_row)
        else:
            search_extended.append(s_row)

        # Register compound for char pages (favor high-coverage/graded words)
        if 2 <= len(w) <= 4 and "…" not in w and "□" not in w:
            score = (100 if final_grade == "A" else 40 if final_grade == "B" else 15 if final_grade == "C" else 0) + field_pts * 8
            for ch in set(w):
                if HAN_RE.match(ch):
                    char_compounds[ch].append((score, w))

        # Blank Pan-Hakka review queue
        if final_grade == "U" and field_pts >= 2 and "…" not in w and "□" not in w:
            review_candidates.append({
                "w": w,
                "pts": field_pts,
                "p": primary_pron,
                "d": {slug: recs[0]["p"] for slug, recs in dmap.items() if recs},
            })

    # Sort review queue (filtered against isolated moe_nd title set below)
    print(f"  [variants] Non-destructive gloss gains: {dict(variant_gloss_gains)}", flush=True)
    review_candidates_raw_count = len(review_candidates)

    # 8. Build core_chars.json
    core_chars_out: dict[str, dict[str, object]] = {}
    tiengong_char_matches = 0
    all_chars = sorted(set(chars_data.keys()) | set(chars_meta.keys()))
    for ch in all_chars:
        if not HAN_RE.match(ch) and ch != "□":
            continue
        meta = chars_meta.get(ch, {})
        readings = dict(chars_data.get(ch, {}))
        if not readings and not meta.get("mc"):
            continue
        g_entries = glossary.get(ch, [])
        zh_entry = zh_wikt.get(ch)
        w_entry = wikt.get(ch)
        c_entry = cedict.get(ch)
        tg_char = tiengong_chars.get(ch)
        rec: dict[str, object] = {}
        char_provenance: dict[str, object] = {}
        if meta.get("mc"):
            rec["mc"] = meta["mc"]
            rec["mp"] = meta["mcParts"]
        if readings:
            rec["r"] = readings
            char_provenance["readings"] = {
                slug: chars_reading_sources[ch][slug] for slug in readings
            }
            reading_mc: dict[str, list[str]] = {}
            for slug, hpps in readings.items():
                forms_for_char = cldf_form_mc.get(slug, {}).get(ch)
                if not forms_for_char:
                    continue
                aligned = align_mc_to_readings(hpps, forms_for_char)
                if any(aligned):
                    reading_mc[slug] = aligned
            if reading_mc:
                rec["rmc"] = reading_mc
        mc_readings = meta.get("mcReadings")
        if rec.get("mc") and isinstance(mc_readings, list) and mc_readings:
            primary_mc = str(rec["mc"])
            primary_fanqie = next(
                (
                    fanqie
                    for position, fanqie in mc_readings
                    if position == primary_mc
                ),
                "",
            )
            if primary_fanqie:
                rec["mcf"] = primary_fanqie
            extras = [
                [position, fanqie]
                for position, fanqie in mc_readings
                if position != primary_mc
            ]
            if extras:
                rec["mce"] = extras
        if any(field in rec for field in ("mc", "mp", "mcf", "mce")):
            char_provenance["guangyun"] = SID_CLDF
        # A pure variant (眞/峯/麪) is neither a Simplified nor a Traditional
        # standard form; keep it out of 簡/繁 and expose it through 異體 instead.
        if not is_orthographic_variant(ch, cedict_pure_variants):
            simp_char = to_simp_display(ch)
            if simp_char != ch:
                rec["s"] = simp_char
            trad_forms = traditional_display_forms(
                ch,
                cedict_trad_candidates.get(ch, set()),
                ch in cedict,
                variant_canonical,
            )
            if trad_forms:
                rec["t"] = trad_forms[0]
                if len(trad_forms) > 1:
                    rec["ts"] = trad_forms
        variant_forms = sorted(
            v for v in cedict_variant_graph.get(ch, set()) if v != ch
        )
        if variant_forms:
            rec["v"] = variant_forms
        if g_entries:
            g_first = g_entries[0]
            rec["g"] = "A"
            rec["zh"] = g_first["zh"]
            rec["en"] = g_first["en"]
            if g_first.get("pos"):
                rec["pos"] = g_first["pos"]
            if g_first.get("reg"):
                rec["reg"] = g_first["reg"]
            if len(g_entries) > 1:
                rec["gl"] = [
                    {
                        "sourceId": SID_CORE_GLOSSARY,
                        "lang": "hak",
                        "zh": str(ge["zh"]),
                        **({"en": str(ge["en"])} if ge.get("en") else {}),
                        **({"pos": str(ge["pos"])} if ge.get("pos") else {}),
                        **({"reg": str(ge["reg"])} if ge.get("reg") else {}),
                        **({"note": str(ge["note"])} if ge.get("note") else {}),
                    }
                    for ge in g_entries
                ]
            if g_first.get("exHak"):
                ex_obj = {
                    k: v
                    for k, v in (
                        ("hak", g_first.get("exHak", "")),
                        ("zh", g_first.get("exZh", "")),
                        ("en", g_first.get("exEn", "")),
                    )
                    if v
                }
                rec["ex"] = ex_obj
            if rec.get("zh"):
                char_provenance["zh"] = SID_CORE_GLOSSARY
            if rec.get("en"):
                char_provenance["en"] = SID_CORE_GLOSSARY
            if rec.get("ex"):
                char_provenance["ex"] = SID_CORE_GLOSSARY
        else:
            zh_source = ""
            if zh_entry and zh_entry["hak"]:
                rec["g"] = "B"
                rec["zh"] = "；".join(zh_entry["hak"][:2])[:70]  # type: ignore[index]
                rec["zs"] = "維基詞典（客語）"
                zh_source = SID_WIKT_ZH
            elif tg_char and tg_char.get("zh"):
                tg_senses = [str(s) for s in (tg_char.get("senses") or []) if str(s).strip()]  # type: ignore[union-attr]
                if not tg_senses:
                    tg_senses = [str(tg_char["zh"])]
                rec["g"] = "B"
                rec["zh"] = tg_senses[0]
                rec["zs"] = TIENGONG_SRC_LABEL
                zh_source = SID_TIENGONG
                if len(tg_senses) > 1:
                    rec["gl"] = [{"sourceId": SID_TIENGONG, "zh": s} for s in tg_senses]
                tiengong_char_matches += 1
            elif zh_entry and zh_entry["gen"]:
                rec["zh"] = "；".join(zh_entry["gen"][:2])[:70]  # type: ignore[index]
                rec["zs"] = "維基詞典（中文）"
                zh_source = SID_WIKT_ZH
            if rec.get("zh") and zh_source:
                char_provenance["zh"] = zh_source
            en_source = ""
            if w_entry and w_entry["hak"]:
                rec.setdefault("g", "B")
                rec["en"] = "; ".join(w_entry["hak"][:3])  # type: ignore[index]
                rec["es"] = "Wiktionary (Hakka)"
                en_source = SID_WIKT_EN
            elif c_entry:
                rec.setdefault("g", "C")
                rec["en"] = "; ".join(c_entry["en"][:3])  # type: ignore[index]
                rec["es"] = "CC-CEDICT"
                en_source = SID_CC_CEDICT
            elif w_entry and w_entry["gen"]:
                rec.setdefault("g", "C")
                rec["en"] = "; ".join(w_entry["gen"][:3])  # type: ignore[index]
                rec["es"] = "Wiktionary (Chinese)"
                en_source = SID_WIKT_EN
            if rec.get("en") and en_source:
                char_provenance["en"] = en_source
            if rec.get("zh") and "g" not in rec:
                rec["g"] = "C"
        comps = char_compounds.get(ch)
        if comps:
            comps.sort(key=lambda x: (-x[0], len(x[1]), x[1]))
            top_cws = [cw for _, cw in comps[:18]]
            rec["cw"] = top_cws
            cw_sources = sorted(
                {repo for cw in top_cws for repo in word_repo_sources.get(cw, set())}
            )
            if cw_sources:
                rec["cwsrc"] = cw_sources
            poly_dialects = [slug for slug, rlist in readings.items() if len(rlist) >= 2]
            if poly_dialects and top_cws:
                cws_map: dict[str, str] = {}
                for slug in poly_dialects:
                    valid_set = set(readings.get(slug, []))
                    syls_for_slug: list[str] = []
                    any_found = False
                    for cw in top_cws:
                        pos = cw.find(ch)
                        w_recs = words_readings.get(cw, {}).get(slug)
                        syl = ""
                        if pos >= 0 and w_recs:
                            parts = w_recs[0]["p"].split()
                            if len(parts) == len(cw) and parts[pos] in valid_set:
                                syl = parts[pos]
                                any_found = True
                        syls_for_slug.append(syl)
                    if any_found:
                        cws_map[slug] = "|".join(syls_for_slug)
                if cws_map:
                    rec["cws"] = cws_map
        rec["provenance"] = char_provenance
        _validate_char_provenance(ch, rec)
        core_chars_out[ch] = rec

    # 9. Write all static JSON outputs
    print("Writing static JSON chunks...", flush=True)

    # 9b. Isolated CC BY-ND 3.0 TW verbatim reference (Taiwan MOE Hakka Dictionary via g0v/moedict-data-hakka)
    # Strictly isolated in public/data/moe_nd/ — NEVER mixed into core word/char/search/review bundles.
    moe_raw_p = download_cached(
        "https://raw.githubusercontent.com/g0v/moedict-data-hakka/master/dict-hakka.json",
        "moedict_hakka_nd.json",
        binary=True,
    )
    moe_list = json.loads(moe_raw_p.read_text(encoding="utf-8"))
    moe_buckets: list[dict[str, object]] = [{} for _ in range(NUM_BUCKETS)]
    moe_titles: set[str] = set()
    for entry in moe_list:
        title = entry.get("title")
        if not title:
            continue
        moe_titles.add(title)
        moe_buckets[bucket_index(title)][title] = entry
    moe_total_bytes = 0
    for bidx in range(NUM_BUCKETS):
        payload = json.dumps(moe_buckets[bidx], ensure_ascii=False, separators=(",", ":"))
        (OUT_DIR / "moe_nd" / f"m{bidx:03d}.json").write_text(payload, encoding="utf-8")
        moe_total_bytes += len(payload.encode("utf-8"))
    moe_word_matches = len(moe_titles & set(words_readings.keys()))
    moe_char_matches = len(moe_titles & set(core_chars_out.keys()))
    print(
        f"  [moe_nd] {len(moe_titles):,} verbatim entries -> {NUM_BUCKETS} isolated shards "
        f"(avg {moe_total_bytes / NUM_BUCKETS / 1024:.1f} KiB raw, "
        f"word_overlap={moe_word_matches:,}, char_overlap={moe_char_matches:,})",
        flush=True,
    )

    # 9c. Isolated CC BY-NC-ND 3.0 TW verbatim reference (115年度《客語能力認證基本詞彙》)
    # Strictly isolated in public/data/hakka_cert_ncnd/ — NEVER mixed into core/search/annotator/review.
    if skip_nc:
        shutil.rmtree(OUT_DIR / "hakka_cert_ncnd", ignore_errors=True)
        cert_entries, cert_word_matches, cert_char_matches = 0, 0, 0
        print("  [hakka_cert_ncnd] Skipped (--skip-nc / OPENHAKKA_SKIP_NC=1)", flush=True)
    else:
        cert_entries, cert_word_matches, cert_char_matches = build_hakka_cert_ncnd_shards(
            set(words_readings.keys()),
            set(core_chars_out.keys()),
        )

    # 9d. Public Domain historical dictionaries (HakkaCL/Hakka-Historical-Dicts)
    # Kept verbatim in public/data/hist_lex/ — NEVER mixed into modern search/review tables.
    hist_entries, hist_word_matches, hist_char_matches = build_hist_lex_shards(
        set(words_readings.keys()),
        set(core_chars_out.keys()),
    )

    # Filter truly blank multi-dialect entries using ONLY moe_titles presence (zero moe_nd text copied!)
    review_candidates = [
        rc for rc in review_candidates
        if (str(rc["w"]) not in moe_titles)
        and not any(v in moe_titles for v in gen_orthographic_variants(str(rc["w"]), include_hakka=True))
    ]
    review_candidates.sort(key=lambda r: (-int(r["pts"]), len(str(r["w"])), str(r["w"])))
    review_top = review_candidates[:1500]
    print(
        f"  [review] True zero-definition multi-dialect blanks: "
        f"{review_candidates_raw_count:,} -> {len(review_candidates):,} "
        f"(removed {review_candidates_raw_count - len(review_candidates):,} covered by verbatim moe_nd)",
        flush=True,
    )

    # Write git-trackable review TSV
    with REVIEW_OUT_TSV.open("w", encoding="utf-8", newline="\n") as f:
        f.write("word\tfieldwork_dialect_count\tprimary_hpp\tdialect_readings\n")
        for rc in review_top:
            dstr = " | ".join(f"{k}:{v}" for k, v in rc["d"].items())  # type: ignore[union-attr]
            f.write(f"{rc['w']}\t{rc['pts']}\t{rc['p']}\t{dstr}\n")
    for bidx in range(NUM_BUCKETS):
        (OUT_DIR / "word_buckets" / f"w{bidx:03d}.json").write_text(
            json.dumps(word_buckets[bidx], ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        (OUT_DIR / "cldf_buckets" / f"c{bidx:03d}.json").write_text(
            json.dumps(cldf_buckets[bidx], ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    (OUT_DIR / "core_chars.json").write_text(
        json.dumps(core_chars_out, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    (OUT_DIR / "search_core.json").write_text(
        json.dumps(search_core, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    (OUT_DIR / "search_extended.json").write_text(
        json.dumps(search_extended, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    # Precomputed OHB1 columnar binary shards:
    # - search_hot.bin: top 2,000 priority words for sub-150ms cold-start search
    # - search_core.bin: disjoint remainder of search_core
    # - search_extended.bin: full extended tail
    _grade_rank = {"A": 0, "B": 1, "C": 2, "U": 3}
    search_hot_indexed = sorted(
        enumerate(search_core),
        key=lambda item: (
            _grade_rank.get(str(item[1][5]), 3),
            -(int(item[1][4]).bit_count()),  # type: ignore[arg-type]
            item[0],
        ),
    )[:2000]
    search_hot = [item[1] for item in search_hot_indexed]
    hot_hw_set = {str(r[0]) for r in search_hot}
    search_core_rest = [r for r in search_core if str(r[0]) not in hot_hw_set]

    (OUT_DIR / "search_hot.bin").write_bytes(encode_ohb2(search_hot))
    (OUT_DIR / "search_core.bin").write_bytes(encode_ohb2(search_core_rest))
    (OUT_DIR / "search_extended.bin").write_bytes(encode_ohb2(search_extended))
    (OUT_DIR / "review_queue.json").write_text(
        json.dumps(
            {
                "totalBlankMultiDialect": len(review_candidates),
                "shown": len(review_top),
                "items": review_top,
            },
            ensure_ascii=False,
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )

    for d in CORE_DIALECTS:
        slug = str(d["slug"])
        if slug == "huiyang":
            ann_payload = {
                "dialect": slug,
                "name": d["name"],
                "toneValues": d["toneValues"],
                "chars": hy_rt_chars,
                "charTags": hy_rt_tags,
                "words": {w: ps for w, (ps, _wt) in hy_rt_words.items()},
                "weights": {w: wt for w, (_ps, wt) in hy_rt_words.items()},
                "simpTrad": to_hakka_simp_trad,
            }
        else:
            ann_payload = {
                "dialect": slug,
                "name": d["name"],
                "toneValues": d["toneValues"],
                "chars": annotator_chars[slug],
                "charTags": annotator_char_tags[slug],
                "words": {w: ps for w, (ps, _wt) in annotator_words[slug].items()},
                "weights": {w: wt for w, (_ps, wt) in annotator_words[slug].items()},
                "simpTrad": to_hakka_simp_trad,
            }
        (OUT_DIR / "annotator" / f"{slug}.json").write_text(
            json.dumps(ann_payload, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    # Top SEO prerender list
    seo_words = []
    seen_seo: set[str] = set()
    for hw in list(glossary.keys()) + [str(r[0]) for r in search_core]:
        if hw in words_readings and hw not in seen_seo and "…" not in hw and "□" not in hw:
            seen_seo.add(hw)
            bidx = bucket_index(hw)
            rec = word_buckets[bidx][hw]
            first_zh = ""
            first_en = ""
            for gl in (rec.get("gl") or []):  # type: ignore[union-attr]
                if not first_zh and gl.get("zh"):
                    first_zh = str(gl["zh"])
                if not first_en and gl.get("en"):
                    first_en = str(gl["en"])
            seo_words.append({
                "w": hw,
                "p": rec["p"],
                "g": rec["g"],
                "zh": glossary[hw][0]["zh"] if hw in glossary else first_zh,
                "en": glossary[hw][0]["en"] if hw in glossary else first_en,
            })
        if len(seo_words) >= 500:
            break

    seo_chars = []
    for ch in sorted(
        core_chars_out.keys(),
        key=lambda c: (
            0 if c in glossary else 1,
            -len(core_chars_out[c].get("r", {})),  # type: ignore[arg-type]
            -len(core_chars_out[c].get("cw", [])),  # type: ignore[arg-type]
            c,
        ),
    )[:200]:
        if ch == "□":
            continue
        cr = core_chars_out[ch]
        hy_r = (cr.get("r") or {}).get("huiyang", [""])[0]  # type: ignore[union-attr]
        seo_chars.append({
            "c": ch,
            "p": hy_r,
            "mc": cr.get("mc", ""),
            "en": cr.get("en", ""),
        })

    (OUT_DIR / "seo_top_entries.json").write_text(
        json.dumps({"words": seo_words, "chars": seo_chars}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    featured_words = [
        "𠊎兜", "轉屋下", "發夢", "上堂", "手指公", "唔使", "下晝", "㓾豬",
    ]
    featured_chars = ["𠊎", "佢", "係", "唔", "食", "轉", "細", "月"]

    # Quality-scored recommendation pool (strictly open-licensed core data; ZERO moe_nd/hakka_cert_ncnd)
    rec_cjk_re = re.compile(r"^[\u3400-\u4dbf\u4e00-\u9fff\U00020000-\U000323af]+$")
    rec_en_re = re.compile(r"^[a-z]{3,14}$")
    rec_en_stop = {
        "very", "also", "used", "only", "that", "this", "what", "when", "with", "from",
        "generic", "literal", "colloquial", "formal", "informal", "term", "word", "abba",
        "son", "old", "big", "new", "one", "two", "man", "men", "way", "day", "get",
    }

    word_scored: list[tuple[int, int, str]] = []
    grade_a_multi: list[tuple[int, str, dict[str, object]]] = []
    for bucket in word_buckets:
        for hw, rec in bucket.items():
            if not (2 <= len(hw) <= 4) or not rec_cjk_re.match(hw):
                continue
            g = str(rec.get("g", "U"))  # type: ignore[union-attr]
            if g not in ("A", "B"):
                continue
            dialects = rec.get("d") or {}  # type: ignore[union-attr]
            dc = len(dialects)  # type: ignore[arg-type]
            if g == "A" and dc >= 5:
                grade_a_multi.append((dc, hw, rec))  # type: ignore[arg-type]
            if dc < 4:
                continue
            gls = rec.get("gl") or []  # type: ignore[union-attr]
            has_zh = any(isinstance(x, dict) and x.get("zh") for x in gls)  # type: ignore[union-attr]
            if not has_zh:
                continue
            has_en = any(isinstance(x, dict) and x.get("en") for x in gls)  # type: ignore[union-attr]
            score = (
                (40 if g == "A" else 15)
                + dc * 10
                + (15 if has_en else 0)
                + min(len(gls), 4) * 8  # type: ignore[arg-type]
                + (12 if rec.get("syn") else 0)  # type: ignore[union-attr]
                + (10 if rec.get("ex") else 0)  # type: ignore[union-attr]
                + (4 if len(hw) in (2, 3) else 0)
            )
            word_scored.append((score, dc, hw))

    word_scored.sort(key=lambda x: (-x[0], -x[1], x[2]))
    recommend_words: list[str] = []
    lead_counts: Counter[str] = Counter()
    for _, _, hw in word_scored:
        fc = hw[0]
        if lead_counts[fc] >= 2:
            continue
        lead_counts[fc] += 1
        recommend_words.append(hw)
        if len(recommend_words) >= 120:
            break

    cldf_variety_counts: dict[str, int] = {}
    for bucket in cldf_buckets:
        for ch, tuples in bucket.items():
            cldf_variety_counts[ch] = len({str(t["varietyId"]) for t in tuples})

    char_scored: list[tuple[float, int, str]] = []
    for ch, rec in core_chars_out.items():
        if len(ch) != 1 or not rec_cjk_re.match(ch):
            continue
        has_zh = bool(rec.get("zh"))  # type: ignore[union-attr]
        has_en = bool(rec.get("en"))  # type: ignore[union-attr]
        has_mc = bool(rec.get("mc"))  # type: ignore[union-attr]
        dc = len(rec.get("r") or {})  # type: ignore[arg-type,union-attr]
        cw_n = len(rec.get("cw") or [])  # type: ignore[arg-type,union-attr]
        cldf_n = cldf_variety_counts.get(ch, 0)
        g = str(rec.get("g", "U"))  # type: ignore[union-attr]
        eligible = (
            (g == "A" and has_zh and dc >= 5 and cw_n >= 4)
            or (g == "B" and has_zh and has_en and dc >= 8 and cldf_n >= 100 and cw_n >= 6)
            or (g == "C" and has_zh and has_en and has_mc and dc >= 10 and cldf_n >= 180 and cw_n >= 12)
        )
        if not eligible:
            continue
        score = (
            (60 if g == "A" else 25 if g == "B" else 0)
            + dc * 6
            + min(cldf_n, 231) * 0.4
            + min(cw_n, 20) * 1.5
            + (15 if has_mc else 0)
        )
        char_scored.append((score, cldf_n, ch))

    char_scored.sort(key=lambda x: (-x[0], -x[1], x[2]))
    recommend_chars = [ch for _, _, ch in char_scored[:80]]

    grade_a_multi.sort(key=lambda x: (-x[0], x[1]))
    recommend_mandarin: list[list[str]] = []
    seen_md: set[str] = set()
    for _, hw, rec in grade_a_multi:
        hw_simp = to_simp(hw)
        for raw_m in rec.get("md") or []:  # type: ignore[union-attr]
            m = str(raw_m).strip()
            if not (2 <= len(m) <= 3) or not rec_cjk_re.match(m):
                continue
            m_simp = to_simp(m)
            if m == hw or m_simp == hw_simp or m in seen_md:
                continue
            seen_md.add(m)
            recommend_mandarin.append([m, m_simp])
            break
        if len(recommend_mandarin) >= 32:
            break

    recommend_english: list[str] = []
    seen_en: set[str] = set()
    for _, _, rec in grade_a_multi:
        gls = rec.get("gl") or []  # type: ignore[union-attr]
        en_raw = ""
        for gl in gls:
            if isinstance(gl, dict) and gl.get("grade") == "A" and gl.get("en"):
                en_raw = str(gl["en"])
                break
        if not en_raw:
            continue
        cleaned = re.sub(r"\([^)]*\)", "", en_raw).lower()
        for part in re.split(r"[;,.]", cleaned):
            cand = re.sub(r"^(?:to|the|a|an)\s+", "", part.strip())
            if rec_en_re.match(cand) and cand not in rec_en_stop and cand not in seen_en:
                seen_en.add(cand)
                recommend_english.append(cand)
                break
        if len(recommend_english) >= 32:
            break

    recommend_pinyin: list[str] = ["ngai2"]
    seen_py: set[str] = {"ngai2"}
    for _, _, rec in grade_a_multi:
        hpp = str(rec.get("p") or "").strip()
        if hpp and 1 <= len(hpp.split()) <= 2 and hpp not in seen_py:
            seen_py.add(hpp)
            recommend_pinyin.append(hpp)
        if len(recommend_pinyin) >= 28:
            break

    recommend_pool = {
        "words": recommend_words,
        "chars": recommend_chars,
        "mandarin": recommend_mandarin,
        "english": recommend_english,
        "pinyin": recommend_pinyin,
    }
    print(
        f"  [recommendPool] {len(recommend_words)} words, {len(recommend_chars)} chars, "
        f"{len(recommend_mandarin)} mandarin, {len(recommend_english)} english, "
        f"{len(recommend_pinyin)} pinyin",
        flush=True,
    )

    manifest = {
        "version": "1.0.0",
        "builtAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "provenanceSchemaVersion": PROVENANCE_SCHEMA_VERSION,
        "cldfRelease": CLDF_RELEASE_TAG,
        "toHakkaRelease": TO_HAKKA_RELEASE_TAG,
        "charTablesRelease": CHAR_TABLES_RELEASE_TAG,
        "wordTablesRelease": WORD_TABLES_RELEASE_TAG,
        "glossaryRelease": GLOSSARY_RELEASE_TAG,
        "histDictsRelease": HIST_DICTS_RELEASE_TAG,
        "histDictsVersions": {src_id: version for src_id, _rel, version in HIST_LEX_SOURCES},
        "tiengongCommit": TIENGONG_COMMIT,
        "counts": {
            "words": len(words_readings),
            "searchHot": len(search_hot),
            "searchCore": len(search_core),
            "searchExtended": len(search_extended),
            "chars": len(core_chars_out),
            "cldfVarieties": len(cldf_langs),
            "cldfForms": form_rows,
            "synsets": len(synsets),
            "kwicWords": len(kwic),
            "grades": dict(grade_counts),
            "blankMultiDialect": len(review_candidates),
            "moeNdEntries": len(moe_titles),
            "moeNdWordMatches": moe_word_matches,
            "moeNdCharMatches": moe_char_matches,
            "hakkaCertNcndEntries": cert_entries,
            "hakkaCertNcndWordMatches": cert_word_matches,
            "hakkaCertNcndCharMatches": cert_char_matches,
            "histLexEntries": hist_entries,
            "histLexWordMatches": hist_word_matches,
            "histLexCharMatches": hist_char_matches,
            "zenodoEntries": len(zen_entries),
            "tiengongEntries": len(tiengong_words),
            "tiengongWordMatches": tiengong_word_matches,
            "tiengongCharMatches": tiengong_char_matches,
        },
        "dialects": [
            {
                "slug": d["slug"],
                "name": d["name"],
                "nameEn": d["nameEn"],
                "cldfId": d["cldfId"],
                "toneValues": d["toneValues"],
                "note": d["note"],
                "noteEn": d["noteEn"],
                "isFieldwork": d["isFieldwork"],
                "hasSandhi": d["hasSandhi"],
                "charCount": dialect_char_counts[str(d["slug"])],
                "wordCount": dialect_word_counts[str(d["slug"])],
            }
            for d in CORE_DIALECTS
        ],
        "cldfVarieties": cldf_langs,
        "featuredWords": featured_words,
        "featuredChars": featured_chars,
        "recommendPool": recommend_pool,
        "simpTradCount": len(simp_trad),
    }
    (OUT_DIR / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    print("\n=== Build complete! ===", flush=True)
    print(json.dumps(manifest["counts"], ensure_ascii=False, indent=2), flush=True)
    lang_stats: dict[str, int] = defaultdict(int)
    for b in word_buckets:
        for r in b.values():
            gls = r.get("gl") or []
            has_zh = any(x.get("zh") for x in gls)  # type: ignore[union-attr]
            has_en = any(x.get("en") for x in gls)  # type: ignore[union-attr]
            lang_stats[f"grade={r['g']} zh={has_zh} en={has_en}"] += 1
    print("\n=== Gloss language breakdown ===", flush=True)
    for k in sorted(lang_stats):
        print(f"  {k}: {lang_stats[k]:,}", flush=True)
    print("\n=== Blocking initial payload gzip size ===", flush=True)
    manifest_raw = (OUT_DIR / "manifest.json").read_bytes()
    manifest_gz = len(gzip.compress(manifest_raw, compresslevel=6))
    print(f"  manifest.json: {len(manifest_raw)/1024:.1f} KiB raw, {manifest_gz/1024:.1f} KiB gz", flush=True)
    print("\n=== Background lazy index gzip sizes ===", flush=True)
    lazy_gz = 0
    for fn in ("search_hot.bin", "search_core.bin", "search_extended.bin", "core_chars.json", "search_core.json", "search_extended.json"):
        raw = (OUT_DIR / fn).read_bytes()
        gz = len(gzip.compress(raw, compresslevel=6))
        if fn.endswith(".bin") or fn == "core_chars.json":
            lazy_gz += gz
        print(f"  {fn}: {len(raw)/1024:.1f} KiB raw, {gz/1024:.1f} KiB gz", flush=True)
    print(f"  TOTAL binary + chars lazy gz: {lazy_gz/1024:.1f} KiB ({lazy_gz/1024/1024:.2f} MiB)", flush=True)
    print(f"Review queue TSV written to: {REVIEW_OUT_TSV} ({len(review_top)} rows)", flush=True)


if __name__ == "__main__":
    main()
