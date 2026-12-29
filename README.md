# 客家話開放詞典｜OpenHakka-web (`openhakka.com`)

HakkaCL 開放客家話詞典與文章／字幕注音排版工具：整合 10+1 個核心精校方言腔、229 個 CLDF 比較方言點、Zenodo `梅惠客家話詞表`、維基詞典中英雙語釋義、《臺灣客語辭典》原樣隔離參考，以及純前端 Viterbi `<ruby>` 注音排版（支援 PDF / HTML / `.srt` / `.epub` 匯出）。

## 特色

- **查詞・查字・跨腔對照**：涵蓋 **105k+** 唯一詞條、**16.5k+** 漢字與 **231** 個歷史／現代方言點；分立並列 `惠陽 1987`（泥來分立）與 `惠陽淡水`（泥來合流）。
- **全能反查**：繁簡漢字、普通話 → 客家話、English → Hakka、客拼／無調／音系模糊反查（`-p/-t/-k ↔ -b/-d/-g`、`n ↔ l`、`f ↔ v`、`zh/ch/sh ↔ z/c/s`）。
- **擴展客拼（H++）速查（`/guide`）**：聲母、韻母、入聲韻尾與兩岸調值對照，內建 9 種記音即時換算。
- **互動 229 點分佈微地圖 & 《廣韻》中古音**：單字頁內嵌地理分佈散點圖與 6 槽中古音地位。
- **文章與字幕注音排版（`/annotate`）**：支援 11 個方言點 Viterbi DP 切分、擴展客拼 / 調符 / IPA（寬・嚴・調值・趙元任）/ 廣東 1960 / HKILANG、泥來合流與連讀變調切換、點擊多音字即時改音，並於瀏覽器端直出列印 PDF、獨立 HTML、雙層 `.srt` 字幕與標準 EPUB 3。
- **授權邊界清晰**：核心詞表與釋義採 CC BY 4.0 / CC BY-SA 4.0（含 Zenodo 24754884 與中英文維基詞典）；《臺灣客語辭典》（CC BY-ND 3.0 臺灣）存於獨立隔離分片 `public/data/moe_nd/` 原樣展示。

## 本機開發

```bash
npm install
npm run build:data   # 從公開來源下載並快取於 .cache/，生成 public/data/
npm run typecheck
npm test
npm run build        # 產出 dist/ 並預渲染 top 詞條／單字靜態 SEO 頁
```

## 授權

程式碼採 **MIT License**；資料與字體授權見 [NOTICE.md](NOTICE.md)。
