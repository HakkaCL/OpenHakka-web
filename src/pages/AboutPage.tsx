import { useState } from "react";
import { ArrowRight, Check, Copy, ExternalLink } from "lucide-react";
import type { Manifest } from "../types";
import { useAnnounce } from "../engine/a11y";
import { copyToClipboard } from "../engine/clipboard";
import { formatDialectName, formatDialectNote } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { GradeBadge } from "../components/GradeBadge";
import { AppLink } from "../components/AppLink";

interface Props {
  manifest: Manifest;
  navigate: (path: string) => void;
}

type CopySlot = "bibtex" | "apa";

export function AboutPage({ manifest, navigate }: Props) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const [copyStatus, setCopyStatus] = useState<Record<CopySlot, "idle" | "ok" | "err">>({
    bibtex: "idle",
    apa: "idle",
  });

  const l = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;

  const sheCount = manifest.cldfVarieties.filter((v) => v.isShe).length;
  const hakkaCount = Math.max(0, manifest.counts.cldfVarieties - sheCount);
  const builtYear = (manifest.builtAt || "2026").slice(0, 4);
  const builtDate = (manifest.builtAt || "").slice(0, 10);

  const g = manifest.counts.grades;
  const totalWords = manifest.counts.words || 1;
  const gradeSegments = [
    {
      k: "A" as const,
      label: t.gradeA,
      count: g.A ?? 0,
      bar: "bg-malachite",
      text: "text-malachite",
      desc: l(
        "OpenHakka 原創編纂並經人工核驗之核心詞條，含繁中／英文雙語釋義、同義詞組或例句。",
        "OpenHakka 原创编纂并经人工核验的核心词条，含繁中／英文双语释义、同义词组或例句。",
        "Original OpenHakka entries reviewed manually, with bilingual Chinese/English glosses, synsets, or examples.",
      ),
    },
    {
      k: "B" as const,
      label: t.gradeB,
      count: g.B ?? 0,
      bar: "bg-ochre",
      text: "text-ochre",
      desc: l(
        "明確標注客家話來源的開放詞義（含 Zenodo《梅惠客家話詞表》及中英文維基詞典客語條目）。",
        "明确标注客家话来源的开放词义（含 Zenodo《梅惠客家话词表》及中英文维基词典客语条目）。",
        "Open glosses explicitly tagged as Hakka (Zenodo Meizhou–Huizhou wordlist and Hakka-tagged Wiktionary senses).",
      ),
    },
    {
      k: "C" as const,
      label: t.gradeC,
      count: g.C ?? 0,
      bar: "bg-indigoHakka",
      text: "text-indigoHakka-ink",
      desc: l(
        "通用中文或方言參考詞義（CC-CEDICT 與維基詞典通用義項），供反查與對照理解。",
        "通用中文或方言参考词义（CC-CEDICT 与维基词典通用义项），供反查与对照理解。",
        "General Chinese reference glosses (CC-CEDICT and general Wiktionary senses) for reverse lookup and orientation.",
      ),
    },
    {
      k: "U" as const,
      label: t.gradeU,
      count: g.U ?? 0,
      bar: "bg-paper-ungraded",
      text: "text-ink-muted",
      desc: l(
        "已完成多方言讀音對齊但尚缺開放授權釋義之詞條，優先於「貢獻詞條」頁開放社群補寫。",
        "已完成多方言读音对齐但尚缺开放授权释义的词条，优先在「贡献词条」页开放社群补写。",
        "Entries with aligned multi-dialect readings awaiting an open-licensed definition, prioritized in the review queue.",
      ),
    },
  ];
  const hasClampedSegment = gradeSegments.some(
    (seg) => seg.count > 0 && (seg.count / totalWords) * 100 < 0.6,
  );

  const bibtexText = `@misc{openhakka${builtYear},
  author = {{HakkaCL}},
  title = {OpenHakka: Open Multi-Dialect Hakka Dictionary and Ruby Typesetter},
  version = {${manifest.version}},
  year = {${builtYear}},
  url = {https://openhakka.com},
  note = {MIT / CC BY 4.0 / CC BY-SA 4.0; isolated reference editions retain upstream licenses}
}`;

  const apaText = `HakkaCL. (${builtYear}). OpenHakka: Open Multi-Dialect Hakka Dictionary & Ruby Typesetter (Version ${manifest.version}) [Digital dictionary]. https://openhakka.com`;

  const copyText = async (slot: CopySlot, text: string) => {
    setCopyStatus((prev) => ({ ...prev, [slot]: "idle" }));
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopyStatus((prev) => ({ ...prev, [slot]: "ok" }));
      announce(t.copied);
      window.setTimeout(() => {
        setCopyStatus((prev) => (prev[slot] === "ok" ? { ...prev, [slot]: "idle" } : prev));
      }, 2200);
    } else {
      setCopyStatus((prev) => ({ ...prev, [slot]: "err" }));
      announce(t.copyFailed);
      window.setTimeout(() => {
        setCopyStatus((prev) => (prev[slot] === "err" ? { ...prev, [slot]: "idle" } : prev));
      }, 3200);
    }
  };

  const tocItems = [
    { id: "overview", label: l("計畫與架構", "计划与架构", "Overview & architecture") },
    { id: "dialects", label: l("方言涵蓋", "方言覆盖", "Dialect coverage") },
    { id: "grades", label: l("釋義分級", "释义分级", "Gloss grading") },
    { id: "sources", label: l("來源與授權", "来源与授权", "Sources & licenses") },
    { id: "cite", label: l("學術引用", "学术引用", "How to cite") },
    { id: "ecosystem", label: l("相關專案與貢獻", "相关项目与贡献", "Ecosystem & contribute") },
  ];

  const sourceRows: Array<{
    name: string;
    detail: string;
    license: string;
    href?: string;
    note?: string;
  }> = [
    {
      name: "OpenHakka-web & @hakkacl/hakka",
      detail: l(
        "前端應用、OHB2 倒排檢索引擎、Viterbi 注音排版與多格式匯出",
        "前端应用、OHB2 倒排检索引擎、Viterbi 注音排版与多格式导出",
        "Web application, OHB2 inverted search engine, Viterbi annotator, and exporters",
      ),
      license: "MIT",
      href: "https://github.com/HakkaCL/OpenHakka-web",
    },
    {
      name: l(
        "HakkaCL 核心詞表與比較集",
        "HakkaCL 核心词表与比较集",
        "HakkaCL Core Lexicon & Comparative Corpus",
      ),
      detail: l(
        `to-hakka、Hakka-Char-Tables、Hakka-Word-Tables、Hakka-CLDF（${manifest.counts.cldfVarieties} 點）與 OpenHakka 詞義庫；香港新界詞字源自 hkilang/TTS（MIT）`,
        `to-hakka、Hakka-Char-Tables、Hakka-Word-Tables、Hakka-CLDF（${manifest.counts.cldfVarieties} 点）与 OpenHakka 词义库；香港新界词字源自 hkilang/TTS（MIT）`,
        `to-hakka, Hakka-Char-Tables, Hakka-Word-Tables, Hakka-CLDF (${manifest.counts.cldfVarieties} varieties), and OpenHakka glossary; HK New Territories sourced from hkilang/TTS (MIT)`,
      ),
      license: "CC BY 4.0",
      href: "https://github.com/HakkaCL/Hakka-CLDF",
    },
    {
      name: l("多語開放釋義語料", "多语开放释义语料", "Open multilingual glosses"),
      detail: l(
        `Zenodo 24754884《梅惠客家話詞表》（${(manifest.counts.zenodoEntries ?? 0).toLocaleString()} 條）、中英文維基詞典（kaikki.org）與 CC-CEDICT`,
        `Zenodo 24754884《梅惠客家话词表》（${(manifest.counts.zenodoEntries ?? 0).toLocaleString()} 条）、中英文维基词典（kaikki.org）与 CC-CEDICT`,
        `Zenodo 24754884 Meizhou–Huizhou Hakka Wordlist (${(manifest.counts.zenodoEntries ?? 0).toLocaleString()} entries), Chinese/English Wiktionary (kaikki.org), and CC-CEDICT`,
      ),
      license: "CC BY-SA 4.0",
      href: "https://zenodo.org/records/24754884",
    },
    {
      name: l("公有領域歷史辭書（1926）", "公有领域历史辞书（1926）", "1926 historical lexica"),
      detail: l(
        `雷卻利《客法大辭典》與紀多納《客英大辭典》原書資料（${(manifest.counts.histLexEntries ?? 0).toLocaleString()} 詞頭），獨立保存於 hist_lex/；結構化整理與繁體參考中譯為 CC BY 4.0`,
        `雷却利《客法大辞典》与纪多纳《客英大辞典》原书数据（${(manifest.counts.histLexEntries ?? 0).toLocaleString()} 词头），独立保存于 hist_lex/；结构化整理与繁体参考中译为 CC BY 4.0`,
        `Rey (1926) and MacIver (1926) historical dictionaries (${(manifest.counts.histLexEntries ?? 0).toLocaleString()} headwords) stored in hist_lex/; structured edition & zh-Hant glosses CC BY 4.0`,
      ),
      license: "Public Domain / CC BY 4.0",
      href: "https://github.com/HakkaCL/Hakka-Historical-Dicts",
    },
    {
      name: l("臺灣客語辭典（隔離參考）", "台湾客语辞典（隔离参考）", "Taiwan Hakka Dictionary (isolated)"),
      detail: l(
        `源自 g0v/moedict-data-hakka（${(manifest.counts.moeNdEntries ?? 0).toLocaleString()} 條），僅於獨立唯讀區塊原樣顯示，絕不改作、轉簡或混入衍生索引`,
        `源自 g0v/moedict-data-hakka（${(manifest.counts.moeNdEntries ?? 0).toLocaleString()} 条），仅在独立只读区块原样显示，绝不改作、转简或混入衍生索引`,
        `Via g0v/moedict-data-hakka (${(manifest.counts.moeNdEntries ?? 0).toLocaleString()} entries); served verbatim in an isolated read-only panel and never merged into derivative indexes`,
      ),
      license: "CC BY-ND 3.0 TW",
      href: "https://github.com/g0v/moedict-data-hakka",
    },
    {
      name: l(
        "客委會《115 年度客語能力認證基本詞彙》（隔離參考）",
        "客委会《115 年度客语能力认证基本词汇》（隔离参考）",
        "Hakka Cert. Basic Vocabulary (isolated)",
      ),
      detail: l(
        `五腔原文資料（${(manifest.counts.hakkaCertNcndEntries ?? 0).toLocaleString()} 詞頭），僅供非商業用途；獨立保存於 hakka_cert_ncnd/，可用 build:data:no-nc 完整排除`,
        `五腔原文数据（${(manifest.counts.hakkaCertNcndEntries ?? 0).toLocaleString()} 词头），仅供非商业用途；独立保存于 hakka_cert_ncnd/，可用 build:data:no-nc 完整排除`,
        `Five-dialect official glossary (${(manifest.counts.hakkaCertNcndEntries ?? 0).toLocaleString()} headwords), non-commercial only; isolated in hakka_cert_ncnd/ and excluded via build:data:no-nc`,
      ),
      license: "CC BY-NC-ND 3.0 TW",
      href: "https://elearning.hakka.gov.tw/hakka/download-files",
    },
    {
      name: l("離線矢量底圖與開源字型", "离线矢量底图与开源字体", "Offline basemaps & typefaces"),
      detail: l(
        "行政區劃參考 DataV.GeoAtlas、自然地貌 Natural Earth 1:50m（Public Domain）；音標與罕用字子集為 Charis 7.000、Noto CJK TC 與 Plangothic",
        "行政区划参考 DataV.GeoAtlas、自然地貌 Natural Earth 1:50m（Public Domain）；音标与罕用字子集为 Charis 7.000、Noto CJK TC 与 Plangothic",
        "DataV.GeoAtlas boundaries & Natural Earth 1:50m (Public Domain); self-hosted Charis 7.000 IPA, Noto CJK TC, and Plangothic rare-glyph subsets",
      ),
      license: "Public Domain / SIL OFL 1.1",
      href: "https://github.com/HakkaCL/OpenHakka-web/blob/main/NOTICE.md",
    },
  ];

  const ecosystemLinks = [
    {
      name: "HakkaAtlas",
      desc: l("客家方言數字地圖集與互動音韻分佈圖", "客家方言数字地图集与互动音韵分布图", "Interactive digital atlas of Hakka dialectology"),
      href: "https://atlas.hakkacl.org",
    },
    {
      name: "HakkaIME",
      desc: l("支援標準惠陽與多腔客語的網頁輸入法", "支持标准惠阳与多腔客语的网页输入法", "Web-based Hakka input method engine"),
      href: "https://ime.hakkacl.org",
    },
    {
      name: "@hakkacl/hakka",
      desc: l("客家話記音轉換、切分與計算語言學開源庫", "客家话记音转换、切分与计算语言学开源库", "Open-source Hakka romanization and NLP toolkit"),
      href: "https://github.com/HakkaCL/hakka",
    },
    {
      name: "OpenHakka-web",
      desc: l("詞典原始碼、建置腳本與 Issue 審校追蹤", "词典源代码、构建脚本与 Issue 审校追踪", "Source repository, build scripts, and contribution tracking"),
      href: "https://github.com/HakkaCL/OpenHakka-web",
    },
  ];

  return (
    <div className="min-h-[calc(100vh-120px)] bg-paper-elevated animate-rise">
      <article className="mx-auto grid max-w-[1140px] items-start gap-10 px-4 py-8 sm:px-6 sm:py-10 lg:grid-cols-[210px_1fr]">
        {/* Left sticky table of contents */}
        <aside className="hidden lg:block lg:sticky lg:top-[84px] self-start space-y-6">
          <div>
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-seal">
              {t.tocLabel}
            </div>
            <nav aria-label={t.tocLabel} className="flex flex-col gap-1.5 text-[13px] text-ink-secondary">
              {tocItems.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="transition-colors hover:text-ink"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-paper-border pt-5 text-xs text-ink-secondary">
            <AppLink
              to="/review"
              onNavigate={navigate}
              className="inline-flex items-center justify-between text-left transition-colors hover:text-seal"
            >
              <span>{t.navReview}</span>
              <ArrowRight className="h-3.5 w-3.5 text-ink-muted" />
            </AppLink>
            <AppLink
              to="/guide"
              onNavigate={navigate}
              className="inline-flex items-center justify-between text-left transition-colors hover:text-seal"
            >
              <span>{t.navGuide}</span>
              <ArrowRight className="h-3.5 w-3.5 text-ink-muted" />
            </AppLink>
            <a
              href="https://github.com/HakkaCL/OpenHakka-web"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-between transition-colors hover:text-seal"
            >
              <span>GitHub</span>
              <ExternalLink className="h-3.5 w-3.5 text-ink-muted" />
            </a>
          </div>
        </aside>

        {/* Right editorial reading column */}
        <div className="max-w-[760px] min-w-0 space-y-12">
          <header className="space-y-4 border-b border-paper-border pb-6">
            <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink text-balance sm:text-[38px]">
              {t.aboutTitle}
            </h1>
            <p className="text-[15px] leading-relaxed text-ink-secondary">
              {l(
                "OpenHakka 是由 HakkaCL 維護的開放、跨方言客家話詞典與文章／字幕注音排版工具。所有詞條皆明確區分讀音來源、釋義等級與授權邊界，讓社群檢索、語言學研究與教材排版都能在無後端負擔的瀏覽器環境中透明進行。",
                "OpenHakka 是由 HakkaCL 维护的开放、跨方言客家话词典与文章／字幕注音排版工具。所有词条均明确区分读音来源、释义等级与授权边界，让社群检索、语言学研究与教材排版都能在无后端负担的浏览器环境中透明进行。",
                "OpenHakka is an open, multi-dialect Hakka dictionary and ruby typesetting desk maintained by HakkaCL. Every entry separates reading provenance, definition grading, and licensing boundaries so community lookup, linguistic research, and publication typesetting stay transparent in the browser.",
              )}
            </p>
            <div className="space-y-1 font-mono text-xs tabular-nums text-ink-muted">
              <p>
                {l(
                  `版本 v${manifest.version}${builtDate ? ` · 建置於 ${builtDate}` : ""} · ${manifest.counts.words.toLocaleString()} 詞條 · ${manifest.counts.chars.toLocaleString()} 單字`,
                  `版本 v${manifest.version}${builtDate ? ` · 构建于 ${builtDate}` : ""} · ${manifest.counts.words.toLocaleString()} 词条 · ${manifest.counts.chars.toLocaleString()} 单字`,
                  `v${manifest.version}${builtDate ? ` · Built ${builtDate}` : ""} · ${manifest.counts.words.toLocaleString()} words · ${manifest.counts.chars.toLocaleString()} chars`,
                )}
              </p>
              <p>
                {l(
                  `${manifest.dialects.length} 核心腔 · ${manifest.counts.cldfVarieties} 比較點（${hakkaCount} 客家話＋${sheCount} 畬話，${manifest.counts.cldfForms.toLocaleString()} 條讀音）`,
                  `${manifest.dialects.length} 核心腔 · ${manifest.counts.cldfVarieties} 比较点（${hakkaCount} 客家话＋${sheCount} 畲话，${manifest.counts.cldfForms.toLocaleString()} 条读音）`,
                  `${manifest.dialects.length} core dialects · ${manifest.counts.cldfVarieties} comparative points (${hakkaCount} Hakka + ${sheCount} She, ${manifest.counts.cldfForms.toLocaleString()} forms)`,
                )}
              </p>
            </div>
          </header>

          {/* Overview & Architecture */}
          <section id="overview" className="scroll-mt-24 space-y-3">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("計畫定位與離線架構", "计划定位与离线架构", "Mission & offline-first architecture")}
            </h2>
            <p className="text-[15px] leading-relaxed text-ink-secondary">
              {l(
                "詞典託管於 Cloudflare Pages 靜態邊緣網路。首屏僅下載精簡的 manifest.json 即可呈現介面，其餘詞條與單字資料會在獨立的 Web Worker 中分三層串流載入 OHB2 二進制倒排索引（熱詞 → 核心詞 → 擴展詞），並搭配 256 桶細粒度分片與瀏覽器 Cache API 持久化快取，做到零主線程阻塞的毫秒級跨腔與三語反查。",
                "词典托管于 Cloudflare Pages 静态边缘网络。首屏仅下载精简的 manifest.json 即可呈现界面，其余词条与单字数据会在独立的 Web Worker 中分三层流式加载 OHB2 二进制倒排索引（热词 → 核心词 → 扩展词），并搭配 256 桶细粒度分片与浏览器 Cache API 持久化缓存，做到零主线程阻塞的毫秒级跨腔与三语反查。",
                "Hosted on Cloudflare Pages, OpenHakka boots from a compact manifest.json and progressively streams three-tier OHB2 binary inverted indexes (hot → core → extended) inside a dedicated Web Worker, paired with 256-bucket entry shards and Cache API persistence for responsive client-side lookup without main-thread stalls.",
              )}
            </p>
            <p className="text-[15px] leading-relaxed text-ink-secondary">
              {l(
                "分佈微地圖採用 100% 離線矢量 GeoJSON 底圖，不依賴海外第三方瓦片服務；文章與字幕注音排版（Viterbi DP 消歧、EPUB 3 / SRT / HTML / PDF 匯出）亦完全在瀏覽器本機完成。站內貢獻詞條透過 Cloudflare Turnstile 驗證後直接建立 GitHub Issue，保持資料審校流程公開可追蹤。",
                "分布微地图采用 100% 离线矢量 GeoJSON 底图，不依赖海外第三方瓦片服务；文章与字幕注音排版（Viterbi DP 消歧、EPUB 3 / SRT / HTML / PDF 导出）亦完全在浏览器本机完成。站内贡献词条通过 Cloudflare Turnstile 验证后直接建立 GitHub Issue，保持数据审校流程公开可追踪。",
                "Distribution micro-maps render from bundled offline GeoJSON vectors with zero third-party overseas tile dependencies. Viterbi ruby typesetting and EPUB 3 / SRT / HTML / PDF export run entirely in the browser. Community submissions pass Cloudflare Turnstile and open traceable GitHub Issues directly for editorial review.",
              )}
            </p>
          </section>

          {/* Dialect Coverage */}
          <section id="dialects" className="scroll-mt-24 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("收錄方言與比較基座", "收录方言与比较基座", "Dialect coverage")}
            </h2>
            <p className="text-[15px] leading-relaxed text-ink-secondary">
              {l(
                `目前收錄 ${manifest.dialects.length} 個核心精校方言腔（標準惠陽及 10 個比較與田野點），並整合 Hakka-CLDF 跨時代比較資料集共 ${manifest.counts.cldfVarieties} 個方言點（${hakkaCount} 客家話＋${sheCount} 畬話，橫跨 1860–2024 年文獻與調查）以及《廣韻》中古音地位。`,
                `目前收录 ${manifest.dialects.length} 个核心精校方言腔（标准惠阳及 10 个比较与田野点），并整合 Hakka-CLDF 跨时代比较数据集共 ${manifest.counts.cldfVarieties} 个方言点（${hakkaCount} 客家话＋${sheCount} 畲话，横跨 1860–2024 年文献与调查）以及《广韵》中古音地位。`,
                `OpenHakka covers ${manifest.dialects.length} curated core dialects (Standard Huiyang plus 10 comparative and fieldwork varieties), alongside ${manifest.counts.cldfVarieties} Hakka-CLDF varieties (${hakkaCount} Hakka + ${sheCount} She, spanning 1860–2024 sources) and Middle Chinese Guangyun positions.`,
              )}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-paper-borderStrong text-xs font-semibold text-ink-muted">
                    <th className="py-2.5 pr-4">{l("方言腔", "方言腔", "Variety")}</th>
                    <th className="py-2.5 px-3 text-right">{l("單字數", "单字数", "Chars")}</th>
                    <th className="py-2.5 px-3 text-right">{l("詞條數", "词条数", "Words")}</th>
                    <th className="py-2.5 pl-4">{l("說明", "说明", "Notes")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-border/80">
                  {manifest.dialects.map((d) => (
                    <tr key={d.slug}>
                      <td className="py-2.5 pr-4 font-medium text-ink whitespace-nowrap">
                        {formatDialectName(d, locale)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-ink-secondary">
                        {d.charCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-ink-secondary">
                        {d.wordCount.toLocaleString()}
                      </td>
                      <td className="py-2.5 pl-4 text-xs text-ink-muted">
                        {formatDialectNote(d, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Transparent A/B/C/U Grading */}
          <section id="grades" className="scroll-mt-24 space-y-5">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("釋義透明分級", "释义透明分级", "Definition grading")}
            </h2>
            <div className="space-y-3">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-paper-warm">
                {gradeSegments.map((seg) => {
                  const pct = (seg.count / totalWords) * 100;
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={seg.k}
                      className={seg.bar}
                      style={{ width: `${Math.max(pct, 0.6)}%` }}
                      title={`${seg.k} · ${seg.label}: ${seg.count.toLocaleString()} (${pct.toFixed(1)}%)`}
                    />
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                {gradeSegments.map((seg) => (
                  <span key={seg.k} className="inline-flex items-center gap-1.5 text-ink-secondary">
                    <span className={`h-2 w-2 rounded-full ${seg.bar}`} />
                    <span className={`font-medium ${seg.text}`}>{seg.label}</span>
                    <span className="font-mono tabular-nums text-ink-muted">
                      {seg.count.toLocaleString()}
                    </span>
                  </span>
                ))}
              </div>
              {hasClampedSegment && (
                <p className="text-[11px] text-ink-muted">
                  {l(
                    "註：為便於辨識，占比低於 0.6% 的區段在進度條上以最小寬度顯示，準確數值以圖例為準。",
                    "注：为便于辨识，占比低于 0.6% 的区段在进度条上以最小宽度显示，准确数值以图例为准。",
                    "Note: segments under 0.6% use a minimum bar width for legibility; exact counts appear in the legend.",
                  )}
                </p>
              )}
            </div>

            <dl className="divide-y divide-paper-border/80 border-t border-paper-border">
              {gradeSegments.map((seg) => (
                <div key={seg.k} className="grid gap-2 py-3.5 sm:grid-cols-[120px_1fr] sm:items-baseline">
                  <dt className="flex items-center gap-2">
                    <GradeBadge grade={seg.k} compact />
                    <span className="text-xs font-medium text-ink">{seg.label}</span>
                  </dt>
                  <dd className="text-sm leading-relaxed text-ink-secondary">{seg.desc}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Sources & License Isolation */}
          <section id="sources" className="scroll-mt-24 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("資料來源、授權隔離與字型致謝", "数据来源、授权隔离与字体致谢", "Sources, license isolation & fonts")}
            </h2>
            <p className="text-[15px] leading-relaxed text-ink-secondary">
              {l(
                "本專案嚴格區分程式碼授權與語言資料授權，不收錄未獲授權的現代版權辭典釋義；受禁止改作或非商業限制之參考辭書皆存放於獨立隔離分片，原樣唯讀呈現，絕不混入核心詞庫、檢索索引或注音排版詞表。",
                "本项目严格区分代码授权与语言数据授权，不收录未获授权的现代版权辞典释义；受禁止改作或非商业限制的参考辞书均存放于独立隔离分片，原样只读呈现，绝不混入核心词库、检索索引或注音排版词表。",
                "Software and linguistic data are licensed separately. No copyrighted modern dictionary definitions are redistributed, and no-derivatives or non-commercial reference editions remain strictly isolated in read-only shards outside all derivative indexes.",
              )}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-paper-borderStrong text-xs font-semibold text-ink-muted">
                    <th className="py-2.5 pr-4">{l("項目與來源", "项目与来源", "Source")}</th>
                    <th className="py-2.5 px-3">{l("範圍與隔離方式", "范围与隔离方式", "Scope & boundary")}</th>
                    <th className="py-2.5 pl-3 text-right whitespace-nowrap">{l("授權", "授权", "License")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-border/80">
                  {sourceRows.map((row) => (
                    <tr key={row.name}>
                      <td className="py-3 pr-4 align-top font-medium text-ink">
                        {row.href ? (
                          <a
                            href={row.href}
                            target="_blank"
                            rel="noreferrer"
                            className="inline underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                          >
                            {row.name}
                            <ExternalLink className="ml-1 inline h-3 w-3 align-[-1px] text-ink-muted" />
                          </a>
                        ) : (
                          row.name
                        )}
                      </td>
                      <td className="py-3 px-3 align-top text-xs leading-relaxed text-ink-secondary">
                        {row.detail}
                      </td>
                      <td className="py-3 pl-3 align-top text-right font-mono text-[11px] text-ink-muted whitespace-nowrap">
                        {row.license}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-ink-muted">
              <a
                href="https://github.com/HakkaCL/OpenHakka-web/blob/main/NOTICE.md"
                target="_blank"
                rel="noreferrer"
                className="underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
              >
                {l("檢視完整 NOTICE.md 授權清單 ↗", "查看完整 NOTICE.md 授权清单 ↗", "View full NOTICE.md attributions ↗")}
              </a>
            </p>
          </section>

          {/* Academic Citations */}
          <section id="cite" className="scroll-mt-24 space-y-5">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("學術引用", "学术引用", "How to cite")}
            </h2>
            <div className="space-y-4">
              <div className="space-y-2 border-b border-paper-border pb-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-secondary">BibTeX</span>
                  <div className="flex items-center gap-2">
                    {copyStatus.bibtex === "err" && (
                      <span role="alert" className="text-[11px] text-seal">{t.copyFailed}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => void copyText("bibtex", bibtexText)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper px-3 py-1 text-xs text-ink-secondary transition-colors hover:border-seal/50 hover:text-seal"
                    >
                      {copyStatus.bibtex === "ok" ? (
                        <Check className="h-3.5 w-3.5 text-malachite" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copyStatus.bibtex === "ok" ? t.copied : l("複製 BibTeX", "复制 BibTeX", "Copy BibTeX")}
                    </button>
                  </div>
                </div>
                <pre className="overflow-x-auto rounded-lg bg-paper-warm p-3.5 font-mono text-xs leading-relaxed text-ink">
                  <code>{bibtexText}</code>
                </pre>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-secondary">APA</span>
                  <div className="flex items-center gap-2">
                    {copyStatus.apa === "err" && (
                      <span role="alert" className="text-[11px] text-seal">{t.copyFailed}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => void copyText("apa", apaText)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper px-3 py-1 text-xs text-ink-secondary transition-colors hover:border-seal/50 hover:text-seal"
                    >
                      {copyStatus.apa === "ok" ? (
                        <Check className="h-3.5 w-3.5 text-malachite" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copyStatus.apa === "ok" ? t.copied : l("複製 APA", "复制 APA", "Copy APA")}
                    </button>
                  </div>
                </div>
                <p className="rounded-lg bg-paper-warm p-3.5 text-xs leading-relaxed text-ink">
                  {apaText}
                </p>
              </div>
            </div>
          </section>

          {/* Ecosystem & Contribute */}
          <section id="ecosystem" className="scroll-mt-24 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("HakkaCL 姊妹工具與參與貢獻", "HakkaCL 姊妹工具与参与贡献", "Ecosystem & contribute")}
            </h2>
            <ul className="divide-y divide-paper-border/80 border-y border-paper-border">
              {ecosystemLinks.map((item) => (
                <li key={item.name} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
                  <div className="space-y-0.5">
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-ink transition-colors hover:text-seal"
                    >
                      <span>{item.name}</span>
                      <ExternalLink className="h-3.5 w-3.5 text-ink-muted" />
                    </a>
                    <p className="text-xs text-ink-secondary">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <AppLink
                to="/review"
                onNavigate={navigate}
                className="inline-flex items-center gap-1.5 rounded-full bg-seal px-4 py-2 text-xs font-medium text-seal-on transition-colors hover:bg-seal-hover"
              >
                <span>{l("前往補充詞條釋義", "前往补充词条释义", "Contribute definitions")}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </AppLink>
              <AppLink
                to="/guide"
                onNavigate={navigate}
                className="inline-flex items-center gap-1.5 rounded-full border border-paper-borderStrong bg-paper px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-seal/50 hover:text-seal"
              >
                <span>{l("查閱擴展客拼方案", "查阅扩展客拼方案", "Explore H++ guide")}</span>
              </AppLink>
            </div>
          </section>
        </div>
      </article>
    </div>
  );
}
