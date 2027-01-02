# 客家話開放詞典｜OpenHakka

[![Deploy](https://github.com/HakkaCL/OpenHakka-web/actions/workflows/deploy.yml/badge.svg)](https://github.com/HakkaCL/OpenHakka-web/actions/workflows/deploy.yml)

An open, edge-hosted multi-dialect Hakka dictionary, Hakka Pinyin Plus
(H++) reference guide, and zero-backend browser ruby typesetter covering
**105,085 words**, **16,550 characters**, **10+1 curated core dialects**, and
**231 comparative Hakka & She varieties (215 Hakka + 16 She, 714,323 forms)**.

面向全球客家社群的開放客家話詞典與文章／字幕注音排版工具，整合
[`HakkaCL/to-hakka`](https://github.com/HakkaCL/to-hakka)、
[`HakkaCL/Hakka-Char-Tables`](https://github.com/HakkaCL/Hakka-Char-Tables)、
[`HakkaCL/Hakka-Word-Tables`](https://github.com/HakkaCL/Hakka-Word-Tables)、
[`HakkaCL/OpenHakka-Glossary`](https://github.com/HakkaCL/OpenHakka-Glossary)、
[`HakkaCL/Hakka-CLDF`](https://github.com/HakkaCL/Hakka-CLDF) 與
[`HakkaCL/hakka`](https://github.com/HakkaCL/hakka)（`@hakkacl/hakka`）等開源基座。
檢索與注音排版完全於瀏覽器端離線級執行，託管於 Cloudflare Pages，並以輕量
Pages Function 承接站內社群詞條貢獻。

**線上詞典：** https://openhakka.com

---

## 功能

- **跨腔查詞・查字與全能反查**：收錄 **105,085** 條唯一詞條、**16,550** 漢字、**10+1** 個核心精校方言腔（標準惠陽、惠陽 1987、惠陽淡水、香港新界、深圳寶安、惠東大嶺、梅縣、大埔百侯、興寧、五華、長汀）與 **231** 個 CLDF 歷史／現代比較點（215 客家話＋16 畬話）；支援簡繁漢字、普通話 → 客家話、English → Hakka、全 11 核心腔多方言讀音／無調／音系模糊反查（`-p/-t/-k ↔ -b/-d/-g`、`n ↔ l`、`f ↔ v`、`zh/ch/sh ↔ z/c/s`）。
- **三層二進制索引與 Web Worker 毫秒級檢索**：首屏僅載入精簡 `manifest.json` 即刻呈現，其餘索引於獨立 Web Worker 分三層串流載入 `OHB2` 列式二進制分片（`search_hot.bin` 2,000 條熱詞預載 → `search_core.bin` 37,332 條核心詞 → `search_extended.bin` 67,753 條擴展詞，合計 105,085 條唯一詞條；內含全 11 腔別音列），搭配 256 桶細粒度詞條分片、Cache API 持久化快取（`openhakka-search-v2`）與懸停預取，零主線程阻塞。
- **擴展客拼（H++）速查（`/guide`）**：聲母、韻母、入聲韻尾、元音舌位圖與兩岸調值對照，內建 10 種記音方案即時換算。
- **互動 231 點分佈微地圖與《廣韻》中古音**：單字頁內嵌全離線標準中國行政區劃矢量底圖（`Paper Atlas` / `Inkstone Atlas` 雙主題，涵蓋 215 客家話＋16 畬話點）；主音提供 6 槽中古音地位，並完整列出該字全部《廣韻》音韻地位與反切。
- **文章與字幕注音排版（`/annotate`）**：支援 11 個方言點 Viterbi DP 切分消歧、擴展客拼／調符／IPA（寬・嚴・調值・趙元任）／廣東 1960／HKILANG、泥來合流與連讀變調切換、點擊多音字即時改音，並於瀏覽器端直出列印 PDF、獨立 HTML、行內 `字(音)`、雙層 `.srt` 字幕與標準 EPUB 3。
- **站內社群投稿與待補釋義（`/review`）**：可於站內直接為待補詞條撰寫釋義、針對任意詞條／單字反饋修訂或貢獻新詞；經 Cloudflare Turnstile 安全驗證後，由 `functions/api/contribute.ts` 自動建立帶結構化 `openhakka-contribution/v1` JSON 與 13 欄 TSV 草稿的 GitHub Issue（標記 `community-contribution`），便於後續審校合入。
- **分級溯源與授權隔離**：核心詞表與釋義透明標註 A／B／C／U 分級與來源（[`HakkaCL/OpenHakka-Glossary`](https://github.com/HakkaCL/OpenHakka-Glossary) `v0.1.0` 提供 1,401 詞頭 / 1,603 義項通用客家白話文釋義與 3,206 對客英平行語料，`CC BY 4.0`；B 級另含薪典及貢獻者《梅惠客家話詞表》、徐兆泉《臺灣四縣腔‧海陸腔客家話辭典》（`Taiwanese-Corpus/moedict-data-tiengong`）與維基詞典客語條目，並配客家語維基百科 KWIC 例句；C 級含中英文維基詞典通用義與 CC-CEDICT，`CC BY-SA 4.0`；原始碼 `MIT`，彙編後核心數據集整體依 `CC BY-SA 4.0` 釋出）；收錄公有領域歷史辭書雷卻利《客法大辭典》（1926 · 嘉應州，33,298 詞頭，`v0.5.0`）與紀多納、瑪堅繡《客英大辭典》（1926 · 嘉應州，33,289 詞頭，`v0.4.0`；原書公有領域／結構化整理與繁體參考中譯 `gZh` 為 CC BY 4.0，來自 [`HakkaCL/Hakka-Historical-Dicts`](https://github.com/HakkaCL/Hakka-Historical-Dicts)（`snapshot-2027.01.01`），`public/data/hist_lex/`，並附擴展客拼 H++ 轉換與原書對照）；兩套受限授權辭書以獨立隔離分片原樣保存、不混入衍生索引，並於展示層預設 H++ 且支援 10 種標音方案即時換算：臺灣教育部《臺灣客語辭典》（14,712 條，CC BY-ND 3.0 臺灣，`public/data/moe_nd/`）與客委會《115 年度客語能力認證基本詞彙》（8,627 條／25,935 筆五腔原文，CC BY-NC-ND 3.0 臺灣，僅供非商業用途，`public/data/hakka_cert_ncnd/`）；下游如需排除非商業分片，可執行 `npm run build:data:no-nc`（`--skip-nc` / `OPENHAKKA_SKIP_NC=1`）。
- **專業 IPA／罕用字排版與多語介面**：自託管 SIL Charis 7.000 子集（`HakkaAtlas IPA`）、Noto Serif/Sans CJK TC BMP／Ext-A 缺字補片（`openhakka-serif-rare-*.woff2`、`openhakka-sans-bmp-*.woff2`）與 Plangothic 擴展區字型，支援繁體中文、簡體中文、English 三語及淺色／深色主題。

---

## 專案結構

```text
OpenHakka-web/
  src/
    App.tsx                      # 路由、全域狀態、詞典預取與貢獻抽屜協調
    pages/
      DictionaryPage.tsx         # 首頁搜尋、動態品質輪換「試搜」與黏性檢索工作台
      WordDetailPage.tsx         # 詞條頁：跨腔讀音、分級釋義、同義詞與隔離辭書參考
      CharDetailPage.tsx         # 單字頁：中古音、各腔讀音與 231 點分佈微地圖
      PhonologyGuidePage.tsx     # 擴展客拼（H++）速查與 10 方案換算
      AnnotatorPage.tsx          # 文章／字幕 Viterbi 注音排版與多格式匯出
      ReviewQueuePage.tsx        # 待補釋義清單與社群貢獻入口
      AboutPage.tsx              # 關於詞典：離線架構、方言涵蓋、分級授權與學術引用
    components/                  # Header、ContributionDrawer、DialectMicroMap、VowelTrapezoid 等
    engine/                      # OHB2 倒排檢索 Worker、Viterbi 切分、匯出器、投稿校驗與 Vitest 測試
    i18n/                        # 繁體中文／簡體中文／English 介面與方言名本地化
    assets/fonts/                # 自託管 SIL Charis 7.000 IPA WOFF2 子集與 OFL 授權
  functions/
    api/contribute.ts            # Cloudflare Pages Function：Turnstile 校驗與 GitHub Issue 建單
  data/
    corpus/                      # 客家語維基百科 KWIC 語料（CC BY-SA 4.0）
    review/                      # 待補釋義佇列（編譯產出）
  public/
    data/                        # 編譯產出：manifest、OHB2 二進制索引、256 桶詞字分片與隔離參考分片
    fonts/                       # 自託管 Noto Serif/Sans CJK TC 缺字補片與 Plangothic 擴展字型 WOFF2
    geo/                         # 離線標準中國行政區劃與自然地貌 GeoJSON
    _headers                     # Cloudflare Pages 快取與 Brotli Content-Type 規則
  scripts/
    build_dict_data.py           # 從公開來源下載快取並編譯靜態數據與 OHB2 索引
    build_rare_cjk_fonts.py      # 生成 Google Fonts BMP／Ext-A 缺字補片與 src/rareFonts.css
    prerender_seo.mjs            # 預渲染 Top 500 詞條／Top 200 單字靜態 SEO 頁與 sitemap
```

---

## 本機開發

需要 Node.js 20+ 與 Python 3.10+：

```bash
npm ci
npm run build:data        # 從公開來源下載並快取於 .cache/，生成 public/data/
npm run build:data:no-nc  # 排除 CC BY-NC-ND 認證詞彙分片（--skip-nc / OPENHAKKA_SKIP_NC=1）
npm run dev               # 啟動本機開發伺服器（http://localhost:5173）
npm run typecheck         # TypeScript 嚴格類型檢查
npm test                  # Vitest 單元測試
npm run test:data         # 資料測試
npm run build             # 產出 dist/ 並預渲染靜態 SEO 頁
```

生成於 `public/data/` 與 `.cache/` 的大型資料分片不提交至倉庫，本機與 CI 皆透過 `npm run build:data` 重新建置。

---

## 測試與部署

- GitHub Actions（[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)）在每次推送 `main` 與 PR 時自動建置資料分片、執行 `npm run typecheck` 與 `npm test`，並打包預渲染 `dist/`。
- 推送至 `main` 後自動部署至 Cloudflare Pages（專案 `openhakka-web`，綁定網域 https://openhakka.com）。
- 站內投稿端點 `POST /api/contribute` 需於 Cloudflare Pages 專案設定三個生產環境 Secret：`GITHUB_TOKEN`（僅具本倉庫 `Issues: Read and write` 權限）、`TURNSTILE_SITE_KEY` 與 `TURNSTILE_SECRET_KEY`。

---

## 授權與資料來源

- **程式碼**：[MIT License](LICENSE)。
- **詞條資料字典與來源模型**：[DATA_DICTIONARY.md](DATA_DICTIONARY.md)；可機讀來源表見 `data/sources.json`。
- **語言數據、底圖與字型授權**：詳見 [NOTICE.md](NOTICE.md)（涵蓋 `MIT`、`CC BY 4.0`、`CC BY-SA 4.0`、`CC BY-ND 3.0 TW`、`CC BY-NC-ND 3.0 TW`、Public Domain 與 SIL OFL 1.1）。
- **HakkaCL 姊妹專案**：[`OpenHakka-Glossary`](https://github.com/HakkaCL/OpenHakka-Glossary)（通用客家白話文詞義庫與客英平行語料）、[`HakkaAtlas`](https://github.com/HakkaCL/HakkaAtlas)（客家方言數字地圖集）、[`rime-hakka-web`](https://github.com/HakkaCL/rime-hakka-web)（客家話網頁輸入法）、[`hakka`](https://github.com/HakkaCL/hakka)（多語言計算語言學庫）、[`to-hakka`](https://github.com/HakkaCL/to-hakka)（標準惠陽腔轉拼音庫）、[`Hakka-CLDF`](https://github.com/HakkaCL/Hakka-CLDF)（231 點方言比較數據集）、[`Hakka-Historical-Dicts`](https://github.com/HakkaCL/Hakka-Historical-Dicts)（公有領域客家歷史辭書資料集）。

歡迎透過 [站內貢獻頁](https://openhakka.com/review) 直接補充釋義與修訂讀音，或於本倉庫提交 Issue 與 PR。
