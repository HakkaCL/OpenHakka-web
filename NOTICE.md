# NOTICE — Data, Font & Third-Party Attributions

`OpenHakka-web` (`openhakka.com`) separates software license from linguistic data and font licenses so every component can be audited and reused cleanly.

## Software
- Application source code, search engine, Viterbi annotator, exporters, and build scripts: **MIT License** (`LICENSE`).

## Linguistic Data Sources
1. **HakkaCL Curated Tables & Core Glossary (CC BY 4.0)**
   - [`HakkaCL/to-hakka`](https://github.com/HakkaCL/to-hakka) — Standard Huiyang lexicon (`惠陽標準_{chars,words}.tsv`)
   - [`HakkaCL/Hakka-Char-Tables`](https://github.com/HakkaCL/Hakka-Char-Tables) — 10 core Hakka character tables (incl. `惠陽1987` & `惠陽淡水` archived separately)
   - [`HakkaCL/Hakka-Word-Tables`](https://github.com/HakkaCL/Hakka-Word-Tables) — 9 core fieldwork word tables
   - [`HakkaCL/Hakka-CLDF`](https://github.com/HakkaCL/Hakka-CLDF) — CLDF 1.2 comparative dataset across 231 Hakka & She varieties (1860–2024) and Middle Chinese positions
   - Character-page readings retain the per-form CLDF form ID as their stable identity. The old core `r`/`rmc` arrays remain for search compatibility only and are no longer the source of character-page reading tables or mastheads.
   - `data/glossary/core_hakka_glossary.tsv` & `data/glossary/panhakka_original_glossary.tsv` — Original OpenHakka entries and synsets (unified as `OpenHakka 詞義庫`)
2. **Hong Kong New Territories Word/Char Source (MIT)**
   - [`hkilang/TTS`](https://github.com/hkilang/TTS) via `Hakka-Char-Tables` / `Hakka-Word-Tables`
3. **Open Multilingual Glosses & Examples (CC BY-SA 4.0)**
   - **CC-CEDICT** (MDBG, CC BY-SA 4.0) — General Chinese–English glosses marked explicitly as **Grade C**
   - **Chinese Wiktionary (`zh.wiktionary.org`) via `kaikki.org` (`zh-extract.jsonl.gz`)** (CC BY-SA 4.0) — Hakka-tagged Chinese definitions marked **Grade B**; general Chinese definitions marked **Grade C**
   - **English Wiktionary via `kaikki.org` (wiktextract)** (CC BY-SA 4.0) — Hakka-tagged definitions marked **Grade B**; general Chinese/dialect definitions marked **Grade C**
   - **Cia, Vun (2026), *Meizhou–Huizhou Hakka Wordlist: A Chinese Dialect Vocabulary Dataset* (`梅惠客家話詞表.csv`)** via Zenodo ([`10.5281/zenodo.24754884`](https://zenodo.org/records/24754884), **CC BY-SA 4.0**) — Meizhou–Huizhou Hakka senses, Mandarin equivalents, synsets, and bilingual examples marked **Grade B**
   - **Hakka Wikipedia (`hak.wikipedia.org`)** (CC BY-SA 4.0) — Real KWIC contextual sentences (when present during build)
4. **Public Domain Historical Lexica & Structured Edition (Public Domain / CC BY 4.0)**
   - **Charles Rey (1926), *Dictionnaire Chinois–Français, dialecte Hac-ka*** & **Donald MacIver (1926), *A Chinese–English Dictionary: Hakka-Dialect*** via [`HakkaCL/Hakka-Historical-Dicts`](https://github.com/HakkaCL/Hakka-Historical-Dicts) — Original dictionary content is **Public Domain**; structured dataset organization and Traditional Chinese reference glosses (`gZh`) are licensed **CC BY 4.0** and stored in `public/data/hist_lex/`.
   - These historical glosses are reading-grouped but describe Jiaying 1926, not a CLDF variety. They stay in the dedicated historical-lexicon panel and are not merged into CLDF reading records.
5. **Isolated Read-Only Verbatim Reference — CC BY-ND 3.0 TW**
   - **《臺灣客語辭典》（原《臺灣客家語常用詞辭典》）** via [`g0v/moedict-data-hakka`](https://github.com/g0v/moedict-data-hakka) (`dict-hakka.json`, **CC BY-ND 3.0 臺灣** — Attribution-NoDerivatives).
   - Stored strictly isolated in `public/data/moe_nd/m{00..31}.json` as unmodified verbatim JSON entries; **never** modified, truncated, converted to Simplified Chinese, re-romanized, or merged into `word_buckets/`, `core_chars.json`, `search_*.json`, `annotator/`, `review_queue.json`, or any derivative MIT / CC BY 4.0 / CC BY-SA 4.0 dataset.
   - Displayed only inside a dedicated, read-only, `lang="zh-Hant"` verbatim panel (`MoeVerbatimSection.tsx`) with full attribution and links back to the official website and Moedict.
   - The source's explicit `文`/`白` reading markers are shown verbatim inside that isolated panel. Its definitions are not copied into CLDF reading objects or the unified character table.
6. **Isolated Read-Only Non-Commercial Verbatim Reference — CC BY-NC-ND 3.0 TW**
   - **客家委員會《115 年度客語能力認證基本詞彙》**（基礎級／初級／中級／中高級，四縣／海陸／大埔／饒平／詔安五腔，20 份官方 `.ods` 檔）via [哈客網路學院](https://elearning.hakka.gov.tw/hakka/download-files)（對應出版品 ISBN `978-986-05-6080-0`、`978-986-05-6353-5`，版權頁標註「臺灣創用CC授權條款」**姓名標示－非商業性－禁止改作** / **CC BY-NC-ND 3.0 臺灣**）。
   - Stored strictly isolated in `public/data/hakka_cert_ncnd/h{000..255}.json` as unmodified verbatim entries; **never** modified, truncated, converted to Simplified Chinese, re-romanized, or merged into `word_buckets/`, `core_chars.json`, `search_*.bin`, `search_*.json`, `annotator/`, `seo_top_entries.json`, `review_queue.json`, or any derivative dataset.
   - Displayed only inside a dedicated, read-only, `lang="zh-Hant"` verbatim panel (`HakkaCertVerbatimSection.tsx`) with explicit `CC BY-NC-ND 3.0 臺灣（僅供非商業用途）` attribution and link back to 哈客網路學院.
   - **Downstream commercial opt-out**: pass `--skip-nc` (`npm run build:data:no-nc`) or set `OPENHAKKA_SKIP_NC=1` when running `scripts/build_dict_data.py` to exclude all `hakka_cert_ncnd/` shards cleanly (`loadHakkaCertEntry` performs zero requests when disabled).
7. **Copyright Boundary**
   - No copyrighted modern dictionary definitions are copied or redistributed.
   - Academia Sinica `minhakka2.ling.sinica.edu.tw` databases are **not** scraped; only outbound links are provided where helpful.
8. **Orthographic Display Tables — Apache License 2.0**
   - `scripts/vendor/opencc/TSCharacters.txt`, `TSPhrases.txt`, and `STCharacters.txt` are unmodified dictionary tables from [OpenCC](https://github.com/BYVoid/OpenCC), used only to render canonical Simplified/Traditional display forms and for phrase-level disambiguation. The license text is included at `scripts/vendor/opencc/LICENSE`. OpenCC tables are **not** mined as Hakka gloss data and do not replace HakkaCL/to-hakka's lookup bridge.
9. **Middle Chinese Readings — CC0 1.0**
   - [`nk2028/tshet-uinh-data`](https://github.com/nk2028/tshet-uinh-data) (`韻書/廣韻.csv`, **CC0 1.0**) via [`HakkaCL/Hakka-CLDF`](https://github.com/HakkaCL/Hakka-CLDF) `parameters.csv` → `MC_Readings` — complete《廣韻》音韻地位與反切 per character, used to show every Guangyun reading rather than only the primary position.

## Cartographic Data Sources
- **Standard China Administrative Boundaries (`public/geo/china_provinces.geojson`, `china_outline.geojson`, `china_ten_dash.geojson`)**: Compiled from Aliyun **DataV.GeoAtlas (`areas_v3`)** standard China administrative boundaries (34 provincial-level units including Hong Kong & Macau SARs, Taiwan Province, Hainan, standard national boundary, and ten-dash line).
- **Surrounding East/Southeast Asia Coastlines & Rivers (`public/geo/land.geojson`, `rivers.geojson`, `graticule.geojson`)**: Pure physical land coastlines and rivers derived from [Natural Earth 1:50m Physical Vectors](https://www.naturalearthdata.com/) — **Public Domain**.
- **100% Offline Vector Architecture**: Both basemap themes (`Paper Atlas` and `Inkstone Atlas`) render purely from bundled local GeoJSON without third-party overseas map tiles.

## Typefaces
- **`HakkaAtlas IPA`** (`src/assets/fonts/HakkaAtlasIPA-*.woff2`): Subset of SIL Global's **Charis 7.000**, licensed under **SIL Open Font License 1.1** (`src/assets/fonts/OFL-Charis.txt`).
- **`OpenHakka Serif Rare`** (`public/fonts/openhakka-serif-rare-*.woff2`): Sliced `unicode-range` subsets of **Noto Serif CJK TC** covering BMP URO characters missing from Google Fonts' `Noto Serif TC / SC` plus CJK Extension A, late URO, and Compatibility Ideographs present in OpenHakka data (**SIL Open Font License 1.1**; renamed per OFL Reserved Font Name terms).
- **`OpenHakka Sans Rare`** (`public/fonts/openhakka-sans-bmp-*.woff2`): Sliced `unicode-range` subsets of **Noto Sans CJK TC** covering BMP URO characters missing from Google Fonts' `Noto Sans TC / SC` present in OpenHakka data (**SIL Open Font License 1.1**; renamed per OFL Reserved Font Name terms).
- **`OpenHakka Rare ExtA`** (`public/fonts/openhakka-rare-exta.woff2`): Subset of **Noto Sans CJK TC** covering CJK Extension A, late URO, and Compatibility Ideographs present in OpenHakka data (**SIL Open Font License 1.1**; renamed per OFL Reserved Font Name terms).
- **`OpenHakka Rare P1` / `OpenHakka Rare P2`** (`public/fonts/openhakka-rare-p1.woff2`, `public/fonts/openhakka-rare-p2.woff2`): Subsets of **Plangothic P1 / P2** covering CJK Extensions B–H and `U+FAD4` present in OpenHakka data (**SIL Open Font License 1.1**; renamed per OFL Reserved Font Name terms). Reproducible via `scripts/build_rare_cjk_fonts.py`.
