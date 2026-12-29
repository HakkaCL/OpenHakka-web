#!/usr/bin/env python3
"""Subset SIL OFL 1.1 rare-CJK fallback fonts for all rare & BMP-gap Hanzi in public/data.

Usage:
  OPENHAKKA_SOURCE_FONTS_DIR=/path/to/fonts python3 scripts/build_rare_cjk_fonts.py
  python3 scripts/build_rare_cjk_fonts.py --fonts-dir /path/to/fonts --supplement-only

Expected source font files inside --fonts-dir:
  - NotoSerifCJKtc-Regular.otf  (SIL OFL 1.1) -> public/fonts/openhakka-serif-rare-{0..7}.woff2
  - NotoSansCJKtc-Regular.otf   (SIL OFL 1.1) -> public/fonts/openhakka-sans-bmp-{0..4}.woff2
                                                 (and openhakka-rare-exta.woff2 unless --supplement-only)
  - PlangothicP1-Regular.ttf    (SIL OFL 1.1) -> public/fonts/openhakka-rare-p1.woff2 (unless --supplement-only)
  - PlangothicP2-Regular.ttf    (SIL OFL 1.1) -> public/fonts/openhakka-rare-p2.woff2 (unless --supplement-only)

Generates src/rareFonts.css with exact unicode-range rules so normal pages only download
the tiny slice(s) covering missing characters.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path
from typing import Any

from fontTools.ttLib import TTFont

CHROME_UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)
GOOGLE_FONTS_CSS_URL = (
    "https://fonts.googleapis.com/css2?"
    "family=Noto+Sans+SC:wght@400&family=Noto+Sans+TC:wght@400&"
    "family=Noto+Serif+SC:wght@400&family=Noto+Serif+TC:wght@400&display=swap"
)
SERIF_SLICES = 8
SANS_SLICES = 5
UNICODE_RANGE_RE = re.compile(r"U\+([0-9A-Fa-f]+)(?:-([0-9A-Fa-f]+))?")
FONT_FACE_RE = re.compile(r"@font-face\s*\{([^}]+)\}", re.S)
FONT_FAMILY_RE = re.compile(r"font-family:\s*['\"]([^'\"]+)['\"]")
UNICODE_RANGE_PROP_RE = re.compile(r"unicode-range:\s*([^;]+);")


def parse_unicode_range(expr: str) -> set[int]:
    cps: set[int] = set()
    for m in UNICODE_RANGE_RE.finditer(expr):
        start = int(m.group(1), 16)
        end = int(m.group(2), 16) if m.group(2) else start
        cps.update(range(start, end + 1))
    return cps


def fetch_google_fonts_bmp_coverage() -> tuple[set[int], set[int]]:
    req = urllib.request.Request(GOOGLE_FONTS_CSS_URL, headers={"User-Agent": CHROME_UA})
    with urllib.request.urlopen(req, timeout=30) as resp:
        css = resp.read().decode("utf-8")

    by_family: dict[str, set[int]] = {
        "Noto Serif TC": set(),
        "Noto Serif SC": set(),
        "Noto Sans TC": set(),
        "Noto Sans SC": set(),
    }
    for block in FONT_FACE_RE.findall(css):
        fm = FONT_FAMILY_RE.search(block)
        um = UNICODE_RANGE_PROP_RE.search(block)
        if not fm or not um:
            continue
        fam = fm.group(1)
        if fam in by_family:
            by_family[fam].update(parse_unicode_range(um.group(1)))

    for fam, cps in by_family.items():
        if not cps:
            raise RuntimeError(f"Failed to parse unicode-range coverage for {fam} from Google Fonts")
        bmp_cnt = sum(1 for cp in cps if 0x4E00 <= cp <= 0x9FA5)
        print(f"Google Fonts {fam}: {len(cps)} total codepoints ({bmp_cnt} in URO 4E00-9FA5)")

    serif_cov = by_family["Noto Serif TC"] | by_family["Noto Serif SC"]
    sans_cov = by_family["Noto Sans TC"] | by_family["Noto Sans SC"]
    return serif_cov, sans_cov


def collect_cjk_codepoints(data_dir: Path) -> tuple[set[int], set[int], set[int], set[int]]:
    bmp_uro: set[int] = set()
    exta_rare: set[int] = set()
    p2_rare: set[int] = set()
    p3_rare: set[int] = set()

    def scan(node: Any) -> None:
        if isinstance(node, str):
            for ch in node:
                cp = ord(ch)
                if 0x4E00 <= cp <= 0x9FA5:
                    bmp_uro.add(cp)
                elif (0x3400 <= cp <= 0x4DBF) or (0x9FA6 <= cp <= 0x9FFF) or (0xF900 <= cp <= 0xFAFF):
                    exta_rare.add(cp)
                elif 0x20000 <= cp <= 0x2FA1F:
                    p2_rare.add(cp)
                elif 0x30000 <= cp <= 0x323AF:
                    p3_rare.add(cp)
        elif isinstance(node, list):
            for item in node:
                scan(item)
        elif isinstance(node, dict):
            for k, v in node.items():
                scan(k)
                scan(v)

    for json_path in sorted(data_dir.rglob("*.json")):
        scan(json.loads(json_path.read_text(encoding="utf-8")))

    return bmp_uro, exta_rare, p2_rare, p3_rare


def split_even(codepoints: set[int], slices: int) -> list[list[int]]:
    ordered = sorted(codepoints)
    if not ordered:
        return []
    count = min(slices, len(ordered))
    base, rem = divmod(len(ordered), count)
    chunks: list[list[int]] = []
    idx = 0
    for i in range(count):
        size = base + (1 if i < rem else 0)
        chunks.append(ordered[idx : idx + size])
        idx += size
    return chunks


def collapse_ranges(codepoints: set[int] | list[int]) -> str:
    ordered = sorted(set(codepoints))
    if not ordered:
        return ""
    ranges: list[str] = []
    start = prev = ordered[0]
    for cp in ordered[1:]:
        if cp == prev + 1:
            prev = cp
        else:
            ranges.append(f"U+{start:04X}" if start == prev else f"U+{start:04X}-{prev:04X}")
            start = prev = cp
    ranges.append(f"U+{start:04X}" if start == prev else f"U+{start:04X}-{prev:04X}")
    return ", ".join(ranges)


def subset_font(src_path: Path, dst_path: Path, codepoints: set[int]) -> set[int]:
    if not codepoints:
        raise ValueError(f"Empty codepoint set for {dst_path.name}")
    unicodes_arg = ",".join(f"U+{cp:X}" for cp in sorted(codepoints))
    cmd = [
        "pyftsubset",
        str(src_path),
        f"--unicodes={unicodes_arg}",
        "--flavor=woff2",
        "--no-hinting",
        f"--output-file={dst_path}",
    ]
    subprocess.run(cmd, check=True)
    out_cmap = set(TTFont(str(dst_path)).getBestCmap().keys())
    missing = codepoints - out_cmap
    if missing:
        sample = ", ".join(f"U+{cp:X}" for cp in sorted(missing)[:10])
        raise RuntimeError(f"{dst_path.name} missing {len(missing)} glyphs: {sample}")
    size_kb = dst_path.stat().st_size / 1024
    print(f"Wrote {dst_path} — {len(codepoints)} glyphs, {size_kb:.1f} KB")
    return out_cmap


def subset_slices(
    src_path: Path, out_dir: Path, prefix: str, codepoints: set[int], num_slices: int
) -> list[tuple[str, set[int]]]:
    for stale in sorted(out_dir.glob(f"{prefix}-*.woff2")):
        stale.unlink()
    results: list[tuple[str, set[int]]] = []
    for idx, chunk in enumerate(split_even(codepoints, num_slices)):
        filename = f"{prefix}-{idx}.woff2"
        chunk_set = set(chunk)
        cov = subset_font(src_path, out_dir / filename, chunk_set)
        results.append((filename, cov))
    return results


def format_font_face(family: str, url_path: str, unicode_range: str) -> str:
    return (
        "@font-face {\n"
        f'  font-family: "{family}";\n'
        "  font-style: normal;\n"
        "  font-weight: 400 700;\n"
        "  font-display: swap;\n"
        f'  src: url("{url_path}") format("woff2");\n'
        f"  unicode-range: {unicode_range};\n"
        "}\n"
    )


def versioned_font_url(out_dir: Path, filename: str) -> str:
    digest = hashlib.sha256((out_dir / filename).read_bytes()).hexdigest()[:8]
    return f"/fonts/{filename}?v={digest}"


def write_rare_fonts_css(
    out_dir: Path,
    css_out: Path,
    serif_slices: list[tuple[str, set[int]]],
    sans_slices: list[tuple[str, set[int]]],
    p1_extra_bmp: set[int],
) -> None:
    blocks: list[str] = [
        "/* Auto-generated by scripts/build_rare_cjk_fonts.py — do not edit by hand. */\n",
        "/* SIL OFL 1.1 Noto Serif/Sans CJK TC & Plangothic P1/P2 unicode-range slices. */\n\n",
    ]
    for filename, cov in serif_slices:
        blocks.append(
            format_font_face("OpenHakka Serif Rare", versioned_font_url(out_dir, filename), collapse_ranges(cov))
        )
    blocks.append("\n")
    for filename, cov in sans_slices:
        blocks.append(
            format_font_face("OpenHakka Sans Rare", versioned_font_url(out_dir, filename), collapse_ranges(cov))
        )
    blocks.append("\n")
    blocks.append(
        format_font_face(
            "OpenHakka Rare ExtA",
            versioned_font_url(out_dir, "openhakka-rare-exta.woff2"),
            "U+3400-4DBF, U+9FA6-9FFF, U+F900-FAFF",
        )
    )
    p1_ranges = sorted({0xFAD4} | p1_extra_bmp)
    p1_range_str = f"{collapse_ranges(p1_ranges)}, U+20000-2FA1F"
    blocks.append(
        format_font_face("OpenHakka Rare P1", versioned_font_url(out_dir, "openhakka-rare-p1.woff2"), p1_range_str)
    )
    blocks.append(
        format_font_face("OpenHakka Rare P2", versioned_font_url(out_dir, "openhakka-rare-p2.woff2"), "U+30000-323AF")
    )

    css_out.parent.mkdir(parents=True, exist_ok=True)
    css_out.write_text("".join(blocks), encoding="utf-8")
    print(f"Wrote {css_out} ({len(blocks)} chunks, {css_out.stat().st_size / 1024:.1f} KB)")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build OpenHakka rare & BMP-gap CJK WOFF2 fallback subsets.")
    parser.add_argument(
        "--fonts-dir",
        default=os.environ.get("OPENHAKKA_SOURCE_FONTS_DIR"),
        help="Directory containing NotoSerifCJKtc-Regular.otf, NotoSansCJKtc-Regular.otf, and (optional) PlangothicP1/P2.",
    )
    parser.add_argument(
        "--data-dir",
        default="public/data",
        help="Dictionary JSON data directory to scan (default: public/data).",
    )
    parser.add_argument(
        "--out-dir",
        default="public/fonts",
        help="Output directory for subsetted WOFF2 files (default: public/fonts).",
    )
    parser.add_argument(
        "--css-out",
        default="src/rareFonts.css",
        help="Output path for generated unicode-range stylesheet (default: src/rareFonts.css).",
    )
    parser.add_argument(
        "--supplement-only",
        action="store_true",
        help="Only rebuild Noto Serif/Sans BMP-gap & Ext-A supplement slices; keep existing openhakka-rare-{exta,p1,p2}.woff2.",
    )
    args = parser.parse_args()

    if not args.fonts_dir:
        print("Error: pass --fonts-dir or set OPENHAKKA_SOURCE_FONTS_DIR.", file=sys.stderr)
        return 2

    fonts_dir = Path(args.fonts_dir)
    data_dir = Path(args.data_dir)
    out_dir = Path(args.out_dir)
    css_out = Path(args.css_out)

    noto_serif_src = fonts_dir / "NotoSerifCJKtc-Regular.otf"
    noto_sans_src = fonts_dir / "NotoSansCJKtc-Regular.otf"
    p1_src = fonts_dir / "PlangothicP1-Regular.ttf"
    p2_src = fonts_dir / "PlangothicP2-Regular.ttf"

    required = [noto_serif_src, noto_sans_src]
    if not args.supplement_only:
        required.extend([p1_src, p2_src])
    for p in required:
        if not p.is_file():
            print(f"Error: missing source font: {p}", file=sys.stderr)
            return 2

    bmp_uro, exta_rare, p2_rare, p3_rare = collect_cjk_codepoints(data_dir)
    all_rare = exta_rare | p2_rare | p3_rare
    print(
        f"Scanned {data_dir}: BMP URO={len(bmp_uro)}, ExtA/Comp={len(exta_rare)}, "
        f"Plane 2={len(p2_rare)}, Plane 3={len(p3_rare)}"
    )

    gf_serif_cov, gf_sans_cov = fetch_google_fonts_bmp_coverage()
    serif_bmp_gap = bmp_uro - gf_serif_cov
    sans_bmp_gap = bmp_uro - gf_sans_cov
    print(
        f"Google Fonts BMP gaps: serif={len(serif_bmp_gap)}, sans={len(sans_bmp_gap)} "
        f"(U+8DE2 跢 in serif_gap={0x8DE2 in serif_bmp_gap}, sans_gap={0x8DE2 in sans_bmp_gap})"
    )

    serif_cmap = set(TTFont(str(noto_serif_src)).getBestCmap().keys())
    sans_cmap = set(TTFont(str(noto_sans_src)).getBestCmap().keys())

    serif_targets = (serif_bmp_gap | exta_rare) & serif_cmap
    serif_missing = (serif_bmp_gap | exta_rare) - serif_cmap
    sans_targets = sans_bmp_gap & sans_cmap
    sans_missing = sans_bmp_gap - sans_cmap

    out_dir.mkdir(parents=True, exist_ok=True)

    if args.supplement_only:
        exta_path = out_dir / "openhakka-rare-exta.woff2"
        p1_path = out_dir / "openhakka-rare-p1.woff2"
        p2_path = out_dir / "openhakka-rare-p2.woff2"
        for existing in (exta_path, p1_path, p2_path):
            if not existing.is_file():
                print(f"Error: --supplement-only requires existing {existing}", file=sys.stderr)
                return 2
        cov_exta = set(TTFont(str(exta_path)).getBestCmap().keys())
        cov_p1 = set(TTFont(str(p1_path)).getBestCmap().keys())
        cov_p2 = set(TTFont(str(p2_path)).getBestCmap().keys())
    else:
        exta_cps = exta_rare & sans_cmap
        bmp_overflow = (exta_rare - sans_cmap) | (serif_missing & set(TTFont(str(p1_src)).getBestCmap().keys()))
        p1_cps = p2_rare | bmp_overflow
        p2_cps = p3_rare
        cov_exta = subset_font(noto_sans_src, out_dir / "openhakka-rare-exta.woff2", exta_cps)
        cov_p1 = subset_font(p1_src, out_dir / "openhakka-rare-p1.woff2", p1_cps)
        cov_p2 = subset_font(p2_src, out_dir / "openhakka-rare-p2.woff2", p2_cps)

    serif_slices = subset_slices(noto_serif_src, out_dir, "openhakka-serif-rare", serif_targets, SERIF_SLICES)
    sans_slices = subset_slices(noto_sans_src, out_dir, "openhakka-sans-bmp", sans_targets, SANS_SLICES)

    serif_total_kb = sum((out_dir / name).stat().st_size for name, _ in serif_slices) / 1024
    sans_total_kb = sum((out_dir / name).stat().st_size for name, _ in sans_slices) / 1024
    print(f"Serif supplement total: {len(serif_targets)} glyphs across {len(serif_slices)} slices, {serif_total_kb:.1f} KB")
    print(f"Sans supplement total:  {len(sans_targets)} glyphs across {len(sans_slices)} slices, {sans_total_kb:.1f} KB")

    if serif_missing:
        p1_covered = serif_missing & cov_p1
        still_missing = serif_missing - cov_p1
        print(
            f"Note: {len(serif_missing)} codepoint(s) in (serif_bmp_gap | exta_rare) absent from "
            f"NotoSerifCJKtc-Regular.otf: " + ", ".join(f"U+{cp:X} ({chr(cp)})" for cp in sorted(serif_missing)[:20])
        )
        print(f"  Covered by openhakka-rare-p1.woff2: {len(p1_covered)}; uncovered: {len(still_missing)}")
        if still_missing:
            print("  Still uncovered: " + ", ".join(f"U+{cp:X} ({chr(cp)})" for cp in sorted(still_missing)[:20]))
    if sans_missing:
        print(
            f"Note: {len(sans_missing)} codepoint(s) in sans_bmp_gap absent from "
            f"NotoSansCJKtc-Regular.otf: " + ", ".join(f"U+{cp:X} ({chr(cp)})" for cp in sorted(sans_missing)[:20])
        )

    p1_extra_bmp = {cp for cp in cov_p1 if cp < 0x10000}
    write_rare_fonts_css(out_dir, css_out, serif_slices, sans_slices, p1_extra_bmp)

    rare_combined = cov_exta | cov_p1 | cov_p2
    missed_rare = all_rare - rare_combined
    if missed_rare:
        sample = ", ".join(f"U+{cp:X}" for cp in sorted(missed_rare)[:20])
        print(f"Error: {len(missed_rare)} rare codepoints still uncovered: {sample}", file=sys.stderr)
        return 1

    print(f"Verified 100% rare-CJK coverage: {len(all_rare & rare_combined)}/{len(all_rare)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
