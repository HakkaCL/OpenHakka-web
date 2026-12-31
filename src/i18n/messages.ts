import { createContext, useContext } from "react";
import type { Locale } from "../types";

export interface Messages {
  siteTitle: string;
  navTitle: string;
  siteSubtitle: string;
  navDict: string;
  navGuide: string;
  navAnnotate: string;
  navReview: string;
  navAbout: string;
  aboutTitle: string;
  guideLinkLabel: string;
  fleetIme: string;
  fleetAtlas: string;
  heroEyebrow: string;
  heroTitle: string;
  heroDesc: string;
  searchPlaceholder: string;
  quickTryLabel: string;
  shuffleLabel: string;
  shuffleQuickTryAria: string;
  statsWords: string;
  statsChars: string;
  statsVarieties: string;
  statsSynsets: string;
  featuredTitle: string;
  featuredCharsTitle: string;
  resultsCount: (n: number) => string;
  resultsCountCapped: (shown: number, total: number) => string;
  searchAriaLabel: string;
  clearSearchAria: string;
  submitSearchAria: string;
  filterDialectAria: string;
  referenceDialectAria: string;
  hppInputAria: string;
  loadingGeneric: string;
  loadingMap: string;
  loadingLexicon: string;
  copyFailed: string;
  closeLabel: string;
  zoomInAria: string;
  zoomOutAria: string;
  resetViewAria: string;
  toggleLabelsAria: string;
  closeInspectorAria: string;
  copyPronAria: string;
  localeGroupAria: string;
  primaryNavAria: string;
  mobileNavAria: string;
  notFoundTitle: string;
  notFoundDesc: string;
  retryLabel: string;
  loadErrorLabel: string;
  showMoreLabel: (remaining: number) => string;
  noResults: string;
  loadingIndex: string;
  loadingExtended: string;
  extendedReady: string;
  skipToMain: string;
  unexpectedErrorTitle: string;
  unexpectedErrorDesc: string;
  reloadPageLabel: string;
  huiyangRefTag: string;
  dialectLabel: string;
  notationLabel: string;
  nlFuzzyLabel: string;
  gradeAll: string;
  gradeA: string;
  gradeB: string;
  gradeC: string;
  gradeU: string;
  typeAll: string;
  typeWord: string;
  typeChar: string;
  matchExact: string;
  matchPrefix: string;
  matchContains: string;
  matchMandarin: string;
  matchEnglish: string;
  matchPinyin: string;
  matchFuzzy: string;
  backToDict: string;
  backToHomeLabel: string;
  searchWorkspacePrompt: string;
  glossTitle: string;
  noGlossYet: string;
  variantsTitle: string;
  synsetTitle: string;
  saveBookmark: string;
  savedBookmark: string;
  recentLabel: string;
  bookmarksLabel: string;
  clearLabel: string;
  charsBreakdown: string;
  dialectMatrixTitle: string;
  examplesTitle: string;
  tryInIme: string;
  openInAnnotator: string;
  copyBibtex: string;
  copied: string;
  reportEntry: string;
  mcTitle: string;
  microMapTitle: string;
  microMapSub: string;
  openInAtlas: string;
  compoundsTitle: string;
  homophonesTitle: string;
  allVarietiesTitle: string;
  filterVarietiesPlaceholder: string;
  annTitle: string;
  annDesc: string;
  annInputLabel: string;
  annPreviewLabel: string;
  annUpload: string;
  annSamples: string;
  annSandhi: string;
  annMarks: string;
  annExportPrint: string;
  annExportHtml: string;
  annExportInline: string;
  annExportSrt: string;
  annExportEpub: string;
  annApplyOne: string;
  annApplyAll: string;
  annOpenDict: string;
  annCustomPlaceholder: string;
  reviewTitle: string;
  reviewDesc: string;
  reviewSubmit: string;
  settingsLabel: string;
  tocLabel: string;
  showMoreVarieties: (n: number) => string;
  showLessVarieties: string;
  charsSidebarTitle: string;
  wordsColumnTitle: string;
  detailsLabel: string;
  otherRefsLabel: (n: number) => string;
  enOnlyNote: string;
  externalRefsTitle: string;
  moeRefTitle: string;
  footerNote: string;
}

const ZH_HANT: Messages = {
  siteTitle: "客家話開放詞典",
  navTitle: "客家話開放詞典",
  siteSubtitle: "OpenHakka",
  navDict: "詞典查詢",
  navGuide: "擴展客拼",
  navAnnotate: "注音排版",
  navReview: "貢獻詞條",
  navAbout: "關於詞典",
  aboutTitle: "關於客家話開放詞典",
  guideLinkLabel: "方案說明",
  fleetIme: "客語輸入法",
  fleetAtlas: "方言地圖集",
  heroEyebrow: "開放 · 跨腔 · 可溯源",
  heroTitle: "面向全球客家社群的\n多方言開放詞典與排版工作臺",
  heroDesc:
    "整合十一個核心精校方言腔、231 個 CLDF 歷史與現代比較點（215 客家話＋16 畬話）、A/B/C 透明分級釋義與兩部 1926 年公有領域歷史辭書；支援繁簡英三語反查與零後端文章／字幕注音排版。",
  searchPlaceholder: "搜尋漢字、普通話、英文或客家話拼音…",
  quickTryLabel: "試搜：",
  shuffleLabel: "換一批",
  shuffleQuickTryAria: "換一批推薦詞條",
  statsWords: "詞條",
  statsChars: "單字",
  statsVarieties: "方言點",
  statsSynsets: "同義組",
  featuredTitle: "精選詞條",
  featuredCharsTitle: "精選單字",
  resultsCount: (n) => `找到 ${n} 筆`,
  resultsCountCapped: (shown, total) => `共 ${total.toLocaleString()} 筆（顯示前 ${shown} 筆）`,
  searchAriaLabel: "搜尋詞典",
  clearSearchAria: "清除搜尋",
  submitSearchAria: "送出搜尋",
  filterDialectAria: "按方言腔篩選",
  referenceDialectAria: "選擇調值參考方言腔",
  hppInputAria: "輸入擴展客拼",
  loadingGeneric: "載入中…",
  loadingMap: "正在載入地圖…",
  loadingLexicon: "正在載入詞表…",
  copyFailed: "複製失敗，請手動選取文字複製。",
  closeLabel: "關閉",
  zoomInAria: "放大地圖",
  zoomOutAria: "縮小地圖",
  resetViewAria: "重設地圖視角",
  toggleLabelsAria: "顯示或隱藏讀音標籤",
  closeInspectorAria: "關閉方言點詳情",
  copyPronAria: "複製讀音",
  localeGroupAria: "介面語言",
  primaryNavAria: "主導覽",
  mobileNavAria: "行動版導覽",
  notFoundTitle: "找不到這個頁面",
  notFoundDesc: "連結可能有誤或頁面不存在，請返回詞典首頁重新搜尋。",
  retryLabel: "重試",
  loadErrorLabel: "資料載入失敗，請檢查網路連線後重試。",
  showMoreLabel: (remaining) => `顯示更多（尚餘 ${remaining} 筆）`,
  noResults: "未找到符合條件的詞條，可試試簡繁漢字、無調客拼或英文關鍵詞。",
  loadingIndex: "正在載入詞典索引…",
  loadingExtended: "正在載入擴展詞庫…",
  extendedReady: "",
  skipToMain: "跳至正文",
  unexpectedErrorTitle: "頁面發生未預期錯誤",
  unexpectedErrorDesc: "很抱歉，畫面暫時無法正常顯示。你可以重新載入頁面或返回詞典首頁。",
  reloadPageLabel: "重新載入",
  huiyangRefTag: "惠陽參考",
  dialectLabel: "預設腔調",
  notationLabel: "記音方案",
  nlFuzzyLabel: "泥來合流 n→l",
  gradeAll: "全部等級",
  gradeA: "已核驗",
  gradeB: "跨腔客語",
  gradeC: "通用詞義",
  gradeU: "待補釋義",
  typeAll: "全部",
  typeWord: "詞彙",
  typeChar: "單字",
  matchExact: "精確命中",
  matchPrefix: "前綴",
  matchContains: "包含",
  matchMandarin: "普通話",
  matchEnglish: "English",
  matchPinyin: "客拼",
  matchFuzzy: "模糊音",
  backToDict: "返回詞典",
  backToHomeLabel: "返回首頁",
  searchWorkspacePrompt: "輸入漢字、普通話、英文或客拼繼續檢索，或從下方挑選詞條",
  glossTitle: "釋義",
  noGlossYet: "暫無釋義",
  variantsTitle: "異形寫法",
  synsetTitle: "同義詞",
  saveBookmark: "收藏",
  savedBookmark: "已收藏",
  recentLabel: "最近：",
  bookmarksLabel: "收藏：",
  clearLabel: "清除",
  charsBreakdown: "單字",
  dialectMatrixTitle: "各腔讀音",
  examplesTitle: "例句",
  tryInIme: "輸入法",
  openInAnnotator: "注音排版",
  copyBibtex: "引用 (BibTeX)",
  copied: "已複製",
  reportEntry: "反饋修訂",
  mcTitle: "中古音",
  microMapTitle: "方言分佈",
  microMapSub: "",
  openInAtlas: "HakkaAtlas 地圖",
  compoundsTitle: "相關詞彙",
  homophonesTitle: "同音字",
  allVarietiesTitle: "全部方言點",
  filterVarietiesPlaceholder: "篩選方言點或地區…",
  annTitle: "文章注音排版",
  annDesc: "貼上文章或字幕即刻標注讀音，點擊字可切換多音字，支援列印與匯出。",
  annInputLabel: "原文（支援 .txt / .srt）",
  annPreviewLabel: "預覽（點擊字可改音）",
  annUpload: "載入檔案",
  annSamples: "示例：",
  annSandhi: "連讀變調",
  annMarks: "顯示標記",
  annExportPrint: "列印 / PDF",
  annExportHtml: "下載 HTML",
  annExportInline: "複製 字(音)",
  annExportSrt: "匯出 .srt",
  annExportEpub: "下載 EPUB",
  annApplyOne: "僅套用此處",
  annApplyAll: "全文同字套用",
  annOpenDict: "查詞典",
  annCustomPlaceholder: "自訂讀音，如 voi5",
  reviewTitle: "待補釋義詞條",
  reviewDesc: "尚缺釋義的高頻跨腔詞條，歡迎點擊補充。",
  reviewSubmit: "補充釋義",
  settingsLabel: "腔調與記音",
  tocLabel: "目錄",
  showMoreVarieties: (n) => `顯示餘下 ${n} 個方言點`,
  showLessVarieties: "收合列表",
  charsSidebarTitle: "相關單字",
  wordsColumnTitle: "詞條",
  detailsLabel: "詳情",
  otherRefsLabel: (n) => `更多辭書參考（${n}）`,
  enOnlyNote: "補充中文釋義",
  externalRefsTitle: "外部辭書",
  moeRefTitle: "臺灣客語辭典",
  footerNote: "OpenHakka 客家話開放詞典 · HakkaCL · 開放資料與分級授權",
};

const ZH_HANS: Messages = {
  ...ZH_HANT,
  siteTitle: "客家话开放词典",
  navTitle: "客家话开放词典",
  navDict: "词典查询",
  navGuide: "扩展客拼",
  navAnnotate: "注音排版",
  navReview: "贡献词条",
  navAbout: "关于词典",
  aboutTitle: "关于客家话开放词典",
  guideLinkLabel: "方案说明",
  fleetIme: "客语输入法",
  fleetAtlas: "方言地图集",
  heroEyebrow: "开放 · 跨腔 · 可溯源",
  heroTitle: "面向全球客家社群的\n多方言开放词典与排版工作台",
  heroDesc:
    "整合十一个核心精校方言腔、231 个 CLDF 历史与现代比较点（215 客家话＋16 畲话）、A/B/C 透明分级释义与两部 1926 年公有领域历史辞书；支持繁简英三语反查与零后端文章／字幕注音排版。",
  searchPlaceholder: "搜索汉字、普通话、英文或客家话拼音…",
  quickTryLabel: "试搜：",
  shuffleLabel: "换一批",
  shuffleQuickTryAria: "换一批推荐词条",
  statsWords: "词条",
  statsChars: "单字",
  statsVarieties: "方言点",
  statsSynsets: "同义组",
  featuredTitle: "精选词条",
  featuredCharsTitle: "精选单字",
  resultsCount: (n) => `找到 ${n} 笔`,
  resultsCountCapped: (shown, total) => `共 ${total.toLocaleString()} 笔（显示前 ${shown} 笔）`,
  searchAriaLabel: "搜索词典",
  clearSearchAria: "清除搜索",
  submitSearchAria: "提交搜索",
  filterDialectAria: "按方言腔筛选",
  referenceDialectAria: "选择调值参考方言腔",
  hppInputAria: "输入扩展客拼",
  loadingGeneric: "加载中…",
  loadingMap: "正在加载地图…",
  loadingLexicon: "正在加载词表…",
  copyFailed: "复制失败，请手动选取文字复制。",
  closeLabel: "关闭",
  zoomInAria: "放大地图",
  zoomOutAria: "缩小地图",
  resetViewAria: "重设地图视角",
  toggleLabelsAria: "显示或隐藏读音标签",
  closeInspectorAria: "关闭方言点详情",
  copyPronAria: "复制读音",
  localeGroupAria: "界面语言",
  primaryNavAria: "主导航",
  mobileNavAria: "移动版导航",
  notFoundTitle: "找不到这个页面",
  notFoundDesc: "链接可能有误或页面不存在，请返回词典首页重新搜索。",
  retryLabel: "重试",
  loadErrorLabel: "数据加载失败，请检查网络连接后重试。",
  showMoreLabel: (remaining) => `显示更多（剩余 ${remaining} 笔）`,
  noResults: "未找到符合条件的词条，可试试简繁汉字、无调客拼或英文关键词。",
  loadingIndex: "正在加载词典索引…",
  loadingExtended: "正在加载扩展词库…",
  extendedReady: "",
  skipToMain: "跳至正文",
  unexpectedErrorTitle: "页面发生未预期错误",
  unexpectedErrorDesc: "很抱歉，画面暂时无法正常显示。你可以重新加载页面或返回词典首页。",
  reloadPageLabel: "重新加载",
  huiyangRefTag: "惠阳参考",
  dialectLabel: "默认腔调",
  notationLabel: "记音方案",
  nlFuzzyLabel: "泥来合流 n→l",
  gradeAll: "全部等级",
  gradeA: "已核验",
  gradeB: "跨腔客语",
  gradeC: "通用词义",
  gradeU: "待补释义",
  typeAll: "全部",
  typeWord: "词汇",
  typeChar: "单字",
  matchExact: "精确命中",
  matchPrefix: "前缀",
  matchContains: "包含",
  matchMandarin: "普通话",
  matchPinyin: "客拼",
  matchFuzzy: "模糊音",
  backToDict: "返回词典",
  backToHomeLabel: "返回首页",
  searchWorkspacePrompt: "输入汉字、普通话、英文或客拼继续检索，或从下方挑选词条",
  glossTitle: "释义",
  noGlossYet: "暂无释义",
  variantsTitle: "异形写法",
  synsetTitle: "同义词",
  saveBookmark: "收藏",
  savedBookmark: "已收藏",
  recentLabel: "最近：",
  bookmarksLabel: "收藏：",
  clearLabel: "清除",
  charsBreakdown: "单字",
  dialectMatrixTitle: "各腔读音",
  examplesTitle: "例句",
  tryInIme: "输入法",
  openInAnnotator: "注音排版",
  copyBibtex: "引用 (BibTeX)",
  copied: "已复制",
  reportEntry: "反馈修订",
  mcTitle: "中古音",
  microMapTitle: "方言分布",
  microMapSub: "",
  openInAtlas: "HakkaAtlas 地图",
  compoundsTitle: "相关词汇",
  homophonesTitle: "同音字",
  allVarietiesTitle: "全部方言点",
  filterVarietiesPlaceholder: "筛选方言点或地区…",
  annTitle: "文章注音排版",
  annDesc: "粘贴文章或字幕即刻标注读音，点击字可切换多音字，支持打印与导出。",
  annInputLabel: "原文（支持 .txt / .srt）",
  annPreviewLabel: "预览（点击字可改音）",
  annUpload: "加载文件",
  annSamples: "示例：",
  annSandhi: "连读变调",
  annMarks: "显示标记",
  annExportPrint: "打印 / PDF",
  annExportHtml: "下载 HTML",
  annExportInline: "复制 字(音)",
  annExportSrt: "导出 .srt",
  annExportEpub: "下载 EPUB",
  annApplyOne: "仅套用此处",
  annApplyAll: "全文同字套用",
  annOpenDict: "查词典",
  annCustomPlaceholder: "自定义读音，如 voi5",
  reviewTitle: "待补释义词条",
  reviewDesc: "尚缺释义的高频跨腔词条，欢迎点击补充。",
  reviewSubmit: "补充释义",
  settingsLabel: "腔调与记音",
  tocLabel: "目录",
  showMoreVarieties: (n) => `显示余下 ${n} 个方言点`,
  showLessVarieties: "收起列表",
  charsSidebarTitle: "相关单字",
  wordsColumnTitle: "词条",
  detailsLabel: "详情",
  otherRefsLabel: (n) => `更多辞书参考（${n}）`,
  enOnlyNote: "补充中文释义",
  externalRefsTitle: "外部辞书",
  moeRefTitle: "台湾客语辞典",
  footerNote: "OpenHakka 客家话开放词典 · HakkaCL · 开放数据与分级授权",
};

const EN: Messages = {
  siteTitle: "OpenHakka Dictionary",
  navTitle: "OpenHakka",
  siteSubtitle: "OpenHakka",
  navDict: "Dictionary",
  navGuide: "H++ Guide",
  navAnnotate: "Ruby Typesetter",
  navReview: "Contribute",
  navAbout: "About",
  aboutTitle: "About OpenHakka",
  guideLinkLabel: "Guide",
  fleetIme: "HakkaIME",
  fleetAtlas: "HakkaAtlas",
  heroEyebrow: "Open · Cross-Dialect · Provenanced",
  heroTitle: "An open multi-dialect Hakka\ndictionary & ruby typesetting desk",
  heroDesc:
    "Uniting 10+1 curated core dialects, 231 CLDF historical and modern varieties (215 Hakka + 16 She), transparent A/B/C graded glosses, and two 1926 public-domain historical lexica — with Mandarin, English, and fuzzy-pinyin reverse lookup plus client-side EPUB/SRT/PDF ruby export.",
  searchPlaceholder: "Search Hanzi, Mandarin, English, or Hakka pinyin…",
  quickTryLabel: "Try:",
  shuffleLabel: "Shuffle",
  shuffleQuickTryAria: "Shuffle suggested entries",
  statsWords: "Headwords",
  statsChars: "Characters",
  statsVarieties: "Varieties",
  statsSynsets: "Synsets",
  featuredTitle: "Featured Words",
  featuredCharsTitle: "Featured Characters",
  resultsCount: (n) => `${n} results`,
  resultsCountCapped: (shown, total) => `${total.toLocaleString()} results (showing top ${shown})`,
  searchAriaLabel: "Dictionary search",
  clearSearchAria: "Clear search",
  submitSearchAria: "Submit search",
  filterDialectAria: "Filter by dialect",
  referenceDialectAria: "Reference dialect for tone values",
  hppInputAria: "Hakka Pinyin Plus input",
  loadingGeneric: "Loading…",
  loadingMap: "Loading map…",
  loadingLexicon: "Loading lexicon…",
  copyFailed: "Copy failed — please select and copy manually.",
  closeLabel: "Close",
  zoomInAria: "Zoom in",
  zoomOutAria: "Zoom out",
  resetViewAria: "Reset view",
  toggleLabelsAria: "Toggle reading labels",
  closeInspectorAria: "Close inspector",
  copyPronAria: "Copy pronunciation",
  localeGroupAria: "Interface language",
  primaryNavAria: "Primary navigation",
  mobileNavAria: "Mobile navigation",
  notFoundTitle: "Page not found",
  notFoundDesc: "The link may be mistyped or unavailable. Return to the dictionary home to search again.",
  retryLabel: "Retry",
  loadErrorLabel: "Failed to load data. Check your connection and try again.",
  showMoreLabel: (remaining) => `Show more (${remaining} remaining)`,
  noResults: "No entries matched. Try Traditional/Simplified Hanzi, toneless pinyin, or an English keyword.",
  loadingIndex: "Loading dictionary index…",
  loadingExtended: "Loading extended lexicon…",
  extendedReady: "",
  skipToMain: "Skip to main content",
  unexpectedErrorTitle: "Something went wrong",
  unexpectedErrorDesc: "This page hit an unexpected error. You can reload the page or return to the dictionary home.",
  reloadPageLabel: "Reload page",
  huiyangRefTag: "Huiyang ref.",
  dialectLabel: "Dialect",
  notationLabel: "Notation",
  nlFuzzyLabel: "n→l merger",
  gradeAll: "All grades",
  gradeA: "Verified",
  gradeB: "Multi-Source Hakka",
  gradeC: "General ZH",
  gradeU: "Needs definition",
  typeAll: "All",
  typeWord: "Words",
  typeChar: "Chars",
  matchExact: "Exact",
  matchPrefix: "Prefix",
  matchContains: "Contains",
  matchMandarin: "Mandarin",
  matchEnglish: "English",
  matchPinyin: "Pinyin",
  matchFuzzy: "Fuzzy",
  backToDict: "Back to Dictionary",
  backToHomeLabel: "Back to home",
  searchWorkspacePrompt: "Type Hanzi, Mandarin, English, or pinyin to search, or pick an entry below",
  glossTitle: "Definitions",
  noGlossYet: "No definition yet.",
  variantsTitle: "Variants",
  synsetTitle: "Synonyms",
  saveBookmark: "Save",
  savedBookmark: "Saved",
  recentLabel: "Recent:",
  bookmarksLabel: "Saved:",
  clearLabel: "Clear",
  charsBreakdown: "Characters",
  dialectMatrixTitle: "Pronunciation",
  examplesTitle: "Examples",
  tryInIme: "Web IME",
  openInAnnotator: "Typesetter",
  copyBibtex: "Cite (BibTeX)",
  copied: "Copied",
  reportEntry: "Suggest edit",
  mcTitle: "Middle Chinese",
  microMapTitle: "Distribution",
  microMapSub: "",
  openInAtlas: "HakkaAtlas Map",
  compoundsTitle: "Compounds",
  homophonesTitle: "Homophones",
  allVarietiesTitle: "All Varieties",
  filterVarietiesPlaceholder: "Filter variety or region…",
  annTitle: "Ruby Typesetter",
  annDesc: "Paste text or subtitles for instant ruby readings. Click any character to switch polyphones, then print or export.",
  annInputLabel: "Source (.txt / .srt)",
  annPreviewLabel: "Preview (click to edit)",
  annUpload: "Load file",
  annSamples: "Samples:",
  annSandhi: "Tone sandhi",
  annMarks: "Provenance marks",
  annExportPrint: "Print / PDF",
  annExportHtml: "Download HTML",
  annExportInline: "Copy text(pron)",
  annExportSrt: "Export .srt",
  annExportEpub: "Download EPUB",
  annApplyOne: "This glyph only",
  annApplyAll: "All occurrences",
  annOpenDict: "Dictionary",
  annCustomPlaceholder: "Custom reading, e.g. voi5",
  reviewTitle: "Entries Needing Definitions",
  reviewDesc: "High-frequency Hakka entries that still need definitions.",
  reviewSubmit: "Add gloss",
  settingsLabel: "Phonology",
  tocLabel: "Contents",
  showMoreVarieties: (n) => `Show ${n} more varieties`,
  showLessVarieties: "Collapse list",
  charsSidebarTitle: "Characters",
  wordsColumnTitle: "Words",
  detailsLabel: "Details",
  otherRefsLabel: (n) => `More references (${n})`,
  enOnlyNote: "",
  externalRefsTitle: "External",
  moeRefTitle: "Taiwan Hakka Dict",
  footerNote: "OpenHakka Open Dictionary · HakkaCL · Open Data & Provenanced Licensing",
};

export const MESSAGES: Record<Locale, Messages> = {
  "zh-Hant": ZH_HANT,
  "zh-Hans": ZH_HANS,
  en: EN,
};

export const I18nContext = createContext<{
  locale: Locale;
  t: Messages;
}>({ locale: "zh-Hant", t: ZH_HANT });

export function useI18n() {
  return useContext(I18nContext);
}
