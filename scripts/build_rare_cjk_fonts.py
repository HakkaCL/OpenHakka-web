#!/usr/bin/env python3
"""Subset SIL OFL 1.1 rare-CJK fallback fonts for all rare Hanzi in public/data.

Usage:
  OPENHAKKA_SOURCE_FONTS_DIR=/path/to/fonts python3 scripts/build_rare_cjk_fonts.py
  python3 scripts/build_rare_cjk_fonts.py --fonts-dir /path/to/fonts

Expected source font files inside --fonts-dir:
  - NotoSansCJKtc-Regular.otf   (SIL OFL 1.1) -> public/fonts/openhakka-rare-exta.woff2
  - PlangothicP1-Regular.ttf    (SIL OFL 1.1) -> public/fonts/openhakka-rare-p1.woff2
  - PlangothicP2-Regular.ttf    (SIL OFL 1.1) -> public/fonts/openhakka-rare-p2.woff2
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

from fontTools.ttLib import TTFont


def collect_rare_codepoints(data_dir: Path) -> tuple[set[int], set[int], set[int]]:
    bmp_rare: set[int] = set()
    p2_rare: set[int] = set()
    p3_rare: set[int] = set()

    def scan(node: Any) -> None:
        if isinstance(node, str):
            for ch in node:
                cp = ord(ch)
                if (0x3400 <= cp <= 0x4DBF) or (0x9FA6 <= cp <= 0x9FFF) or (0xF900 <= cp <= 0xFAFF):
                    bmp_rare.add(cp)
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

    return bmp_rare, p2_rare, p3_rare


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


def main() -> int:
    parser = argparse.ArgumentParser(description="Build OpenHakka rare-CJK WOFF2 fallback subsets.")
    parser.add_argument(
        "--fonts-dir",
        default=os.environ.get("OPENHAKKA_SOURCE_FONTS_DIR"),
        help="Directory containing NotoSansCJKtc-Regular.otf, PlangothicP1-Regular.ttf, PlangothicP2-Regular.ttf.",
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
    args = parser.parse_args()

    if not args.fonts_dir:
        print("Error: pass --fonts-dir or set OPENHAKKA_SOURCE_FONTS_DIR.", file=sys.stderr)
        return 2

    fonts_dir = Path(args.fonts_dir)
    data_dir = Path(args.data_dir)
    out_dir = Path(args.out_dir)

    noto_src = fonts_dir / "NotoSansCJKtc-Regular.otf"
    p1_src = fonts_dir / "PlangothicP1-Regular.ttf"
    p2_src = fonts_dir / "PlangothicP2-Regular.ttf"
    for p in (noto_src, p1_src, p2_src):
        if not p.is_file():
            print(f"Error: missing source font: {p}", file=sys.stderr)
            return 2

    bmp_rare, p2_rare, p3_rare = collect_rare_codepoints(data_dir)
    all_targets = bmp_rare | p2_rare | p3_rare
    print(
        f"Scanned {data_dir}: BMP rare={len(bmp_rare)}, Plane 2={len(p2_rare)}, "
        f"Plane 3={len(p3_rare)}, total={len(all_targets)}"
    )

    noto_cmap = set(TTFont(str(noto_src)).getBestCmap().keys())
    exta_cps = bmp_rare & noto_cmap
    bmp_overflow = bmp_rare - noto_cmap
    p1_cps = p2_rare | bmp_overflow
    p2_cps = p3_rare

    out_dir.mkdir(parents=True, exist_ok=True)
    cov_exta = subset_font(noto_src, out_dir / "openhakka-rare-exta.woff2", exta_cps)
    cov_p1 = subset_font(p1_src, out_dir / "openhakka-rare-p1.woff2", p1_cps)
    cov_p2 = subset_font(p2_src, out_dir / "openhakka-rare-p2.woff2", p2_cps)

    combined = cov_exta | cov_p1 | cov_p2
    missed = all_targets - combined
    if missed:
        sample = ", ".join(f"U+{cp:X}" for cp in sorted(missed)[:20])
        print(f"Error: {len(missed)} rare codepoints still uncovered: {sample}", file=sys.stderr)
        return 1

    print(f"Verified 100% rare-CJK coverage: {len(all_targets & combined)}/{len(all_targets)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
