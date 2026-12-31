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
  const builtDate = (manifest.builtAt || "").slice(0, 10);

  const g = manifest.counts.grades;
  const gradeSegments = [
    {
      k: "A" as const,
      label: t.gradeA,
      count: g.A ?? 0,
      text: "text-malachite",
      desc: l(
        "由 OpenHakka 編寫並經人工校對的釋義，含繁中、英文釋義，部分附同義詞或例句。",
        "由 OpenHakka 编写并经人工校对的释义，含繁中、英文释义，部分附同义词或例句。",
        "Written by OpenHakka and manually checked, with Chinese and English glosses; some include synonyms or examples.",
      ),
    },
    {
      k: "B" as const,
      label: t.gradeB,
      count: g.B ?? 0,
      text: "text-ochre",
      desc: l(
        "來自明確標為客家話的開放資料，例如《梅惠客家話詞表》和維基詞典的客家話條目。",
        "来自明确标为客家话的开放资料，例如《梅惠客家话词表》和维基词典的客家话条目。",
        "From open sources explicitly tagged as Hakka, such as the Meizhou–Huizhou wordlist and Hakka senses in Wiktionary.",
      ),
    },
    {
      k: "C" as const,
      label: t.gradeC,
      count: g.C ?? 0,
      text: "text-indigoHakka-ink",
      desc: l(
        "取自通用中文詞典的釋義，可作理解參考，但不一定是客家話特有說法。",
        "取自通用中文词典的释义，可作理解参考，但不一定是客家话特有说法。",
        "General Chinese dictionary definitions — useful for understanding, though not necessarily specific to Hakka.",
      ),
    },
    {
      k: "U" as const,
      label: t.gradeU,
      count: g.U ?? 0,
      text: "text-ink-muted",
      desc: l(
        "已收錄各地讀音，但尚缺釋義；歡迎到「貢獻詞條」補上。",
        "已收录各地读音，但尚缺释义；欢迎到「贡献词条」补上。",
        "Readings are already available, but the definition is still missing — contributions are welcome.",
      ),
    },
  ];

  const usageSteps = [
    {
      title: l("查詞", "查词", "Look up words"),
      desc: l(
        "在主頁輸入漢字、普通話、英文或客家話拼音，也可以點「試搜」的詞條開始。",
        "在主页输入汉字、普通话、英文或客家话拼音，也可以点「试搜」的词条开始。",
        "Enter Chinese characters, Mandarin, English, or Hakka romanization on the home page — or start from a suggested entry.",
      ),
    },
    {
      title: l("看各地讀音", "看各地读音", "Compare pronunciations"),
      desc: l(
        "詞條頁列出各核心方言腔的讀音與釋義；單字頁還有更多方言點的讀音和分佈地圖。",
        "词条页列出各核心方言腔的读音与释义；单字页还有更多方言点的读音和分布地图。",
        "Entries show readings and definitions across the core dialects. Character pages add more varieties and a distribution map.",
      ),
    },
    {
      title: l("加注音", "加注音", "Add ruby annotations"),
      desc: l(
        "到「注音排版」貼上文章或字幕，為文字加上客家話讀音，並匯出 EPUB、SRT、HTML 或 PDF。",
        "到「注音排版」贴上文章或字幕，为文字加上客家话读音，并导出 EPUB、SRT、HTML 或 PDF。",
        "Paste an article or subtitle into Ruby Typesetter to add Hakka readings, then export as EPUB, SRT, HTML, or PDF.",
      ),
    },
  ];

  const bibtexText = `@misc{openhakka${(manifest.builtAt || "2026").slice(0, 4)},
  author = {{HakkaCL}},
  title = {OpenHakka: Open Multi-Dialect Hakka Dictionary and Ruby Typesetter},
  version = {${manifest.version}},
  year = {${(manifest.builtAt || "2026").slice(0, 4)}},
  url = {https://openhakka.com},
  note = {MIT / CC BY 4.0 / CC BY-SA 4.0; isolated reference editions retain upstream licenses}
}`;

  const apaText = `HakkaCL. (${(manifest.builtAt || "2026").slice(0, 4)}). OpenHakka: Open Multi-Dialect Hakka Dictionary & Ruby Typesetter (Version ${manifest.version}) [Digital dictionary]. https://openhakka.com`;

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
    { id: "usage", label: l("怎麼查", "怎么查", "Using the dictionary") },
    { id: "dialects", label: l("收錄方言", "收录方言", "Dialects") },
    { id: "grades", label: l("釋義分級", "释义分级", "Definition grades") },
    { id: "sources", label: l("資料來源", "数据来源", "Sources & licenses") },
    { id: "cite", label: l("引用方式", "引用方式", "How to cite") },
    { id: "ecosystem", label: l("相關工具與貢獻", "相关工具与贡献", "Tools & contributing") },
  ];

  const sourceRows: Array<{
    name: string;
    detail: string;
    license: string;
    href?: string;
  }> = [
    {
      name: l("OpenHakka 與 HakkaCL 詞表", "OpenHakka 与 HakkaCL 词表", "OpenHakka & HakkaCL word tables"),
      detail: l(
        "核心方言讀音、人工校對的釋義、同義詞，以及 1926 年歷史辭書的整理本。",
        "核心方言读音、人工校对的释义、同义词，以及 1926 年历史辞书的整理本。",
        "Core dialect readings, manually checked definitions, synonyms, and the edited 1926 historical dictionaries.",
      ),
      license: "MIT / CC BY 4.0",
      href: "https://github.com/HakkaCL",
    },
    {
      name: l("開放詞典語料", "开放词典语料", "Open dictionary sources"),
      detail: l(
        "《梅惠客家話詞表》、中文與英文維基詞典、CC-CEDICT 等公開內容。",
        "《梅惠客家话词表》、中文与英文维基词典、CC-CEDICT 等公开内容。",
        "The Meizhou–Huizhou Hakka Wordlist, Chinese and English Wiktionary, CC-CEDICT, and other open content.",
      ),
      license: "CC BY-SA 4.0",
      href: "https://zenodo.org/records/24754884",
    },
    {
      name: l("1926 年歷史辭書", "1926 年历史辞书", "1926 historical dictionaries"),
      detail: l(
        "雷卻利《客法大辭典》與紀多納《客英大辭典》的原書內容。",
        "雷却利《客法大辞典》与纪多纳《客英大辞典》的原书内容。",
        "The original Rey (1926) French–Hakka and MacIver (1926) English–Hakka dictionaries.",
      ),
      license: l("公有領域 / CC BY 4.0", "公有领域 / CC BY 4.0", "Public Domain / CC BY 4.0"),
      href: "https://github.com/HakkaCL/Hakka-Historical-Dicts",
    },
    {
      name: l("臺灣客語辭典（原文對照）", "台湾客语辞典（原文对照）", "Taiwan Hakka Dictionary (verbatim)"),
      detail: l(
        "由 g0v/moedict-data-hakka 取得的辭書內容，在詞條頁獨立顯示。",
        "由 g0v/moedict-data-hakka 取得的辞书内容，在词条页独立显示。",
        "Dictionary content from g0v/moedict-data-hakka, shown separately on entry pages.",
      ),
      license: "CC BY-ND 3.0 TW",
      href: "https://github.com/g0v/moedict-data-hakka",
    },
    {
      name: l(
        "客委會客語能力認證基本詞彙（原文對照）",
        "客委会客语能力认证基本词汇（原文对照）",
        "Hakka Affairs Council Certification Vocabulary (verbatim)",
      ),
      detail: l(
        "五腔官方詞彙，在詞條頁獨立顯示，僅供非商業用途。",
        "五腔官方词汇，在词条页独立显示，仅供非商业用途。",
        "The official five-dialect vocabulary, shown separately on entry pages; non-commercial use only.",
      ),
      license: "CC BY-NC-ND 3.0 TW",
      href: "https://elearning.hakka.gov.tw/hakka/download-files",
    },
  ];

  const ecosystemLinks = [
    {
      name: "HakkaAtlas",
      desc: l(
        "互動的客家方言地圖，看看詞彙與讀音在各地怎麼分佈。",
        "互动的客家方言地图，看看词汇与读音在各地怎么分布。",
        "An interactive atlas of Hakka dialects: see how words and readings vary from place to place.",
      ),
      href: "https://atlas.hakkacl.org",
    },
    {
      name: "HakkaIME",
      desc: l(
        "網頁版的客語輸入法，支援標準惠陽與多種腔調。",
        "网页版的客语输入法，支持标准惠阳与多种腔调。",
        "A web-based Hakka input method supporting Standard Huiyang and other varieties.",
      ),
      href: "https://ime.hakkacl.org",
    },
    {
      name: "@hakkacl/hakka",
      desc: l(
        "供開發者使用的客家話記音轉換、分詞與計算語言學工具庫。",
        "供开发者使用的客家话记音转换、分词与计算语言学工具库。",
        "An open-source Hakka romanization and NLP toolkit for developers.",
      ),
      href: "https://github.com/HakkaCL/hakka",
    },
    {
      name: "OpenHakka-web",
      desc: l(
        "本詞典的原始碼、建置說明與問題回報。",
        "本词典的源代码、构建说明与问题回报。",
        "Source code, build notes, and issue tracking for this dictionary.",
      ),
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
                "OpenHakka 是一個免費、免登入的客家話詞典。可以查漢字、詞語在不同地區的客家話讀音與意思，也可以用來為文章和字幕加上客家話注音。",
                "OpenHakka 是一个免费、免登录的客家话词典。可以查汉字、词语在不同地区的客家话读音和意思，也可以用来为文章和字幕加上客家话注音。",
                "OpenHakka is a free, no-sign-up Hakka dictionary. Look up how characters and words are read and what they mean across Hakka varieties — or use it to add Hakka ruby annotations to articles and subtitles.",
              )}
            </p>
            <p className="font-mono text-xs tabular-nums text-ink-muted">
              {l(
                `收錄 ${manifest.counts.words.toLocaleString()} 個詞條、${manifest.counts.chars.toLocaleString()} 個單字${builtDate ? ` · 更新於 ${builtDate}` : ""}`,
                `收录 ${manifest.counts.words.toLocaleString()} 个词条、${manifest.counts.chars.toLocaleString()} 个单字${builtDate ? ` · 更新于 ${builtDate}` : ""}`,
                `${manifest.counts.words.toLocaleString()} entries, ${manifest.counts.chars.toLocaleString()} characters${builtDate ? ` · Updated ${builtDate}` : ""}`,
              )}
            </p>
          </header>

          {/* How to use */}
          <section id="usage" className="scroll-mt-24 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("怎麼查", "怎么查", "Using the dictionary")}
            </h2>
            <ol className="grid gap-3 sm:grid-cols-3">
              {usageSteps.map((step, i) => (
                <li key={step.title} className="rounded-xl border border-paper-border bg-paper p-4">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-seal/10 font-mono text-[11px] font-semibold text-seal">
                      {i + 1}
                    </span>
                    <h3 className="text-sm font-semibold text-ink">{step.title}</h3>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{step.desc}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* Dialect Coverage */}
          <section id="dialects" className="scroll-mt-24 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("收錄哪些方言", "收录哪些方言", "Dialects covered")}
            </h2>
            <p className="text-[15px] leading-relaxed text-ink-secondary">
              {l(
                `目前以 ${manifest.dialects.length} 個核心方言腔為主，詞條的讀音與釋義主要建立在這些腔調上：`,
                `目前以 ${manifest.dialects.length} 个核心方言腔为主，词条的读音与释义主要建立在这些腔调上：`,
                `OpenHakka focuses on ${manifest.dialects.length} core dialects, where most readings and definitions come from:`,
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
            <p className="text-sm leading-relaxed text-ink-secondary">
              {l(
                `單字頁另收錄 Hakka-CLDF 的 ${manifest.counts.cldfVarieties} 個方言點（${hakkaCount} 個客家話、${sheCount} 個畬話，資料年代 1860–2024），方便跨地區對照。`,
                `单字页另收录 Hakka-CLDF 的 ${manifest.counts.cldfVarieties} 个方言点（${hakkaCount} 个客家话、${sheCount} 个畲话，资料年代 1860–2024），方便跨地区对照。`,
                `Character pages also include ${manifest.counts.cldfVarieties} Hakka-CLDF varieties (${hakkaCount} Hakka, ${sheCount} She; sources from 1860–2024) for cross-regional comparison.`,
              )}
            </p>
          </section>

          {/* Definition Grades */}
          <section id="grades" className="scroll-mt-24 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("釋義旁的字母是什麼意思", "释义旁的字母是什么意思", "What the definition labels mean")}
            </h2>
            <p className="text-[15px] leading-relaxed text-ink-secondary">
              {l(
                "詞條旁的 A、B、C、U 標記，代表釋義的來源與可靠程度：",
                "词条旁的 A、B、C、U 标记，代表释义的来源与可靠程度：",
                "The A, B, C, and U labels next to definitions show where they come from and how reliable they are:",
              )}
            </p>
            <dl className="divide-y divide-paper-border/80 border-t border-paper-border">
              {gradeSegments.map((seg) => (
                <div key={seg.k} className="grid gap-2 py-3.5 sm:grid-cols-[160px_1fr] sm:items-baseline">
                  <dt className="flex flex-wrap items-center gap-2">
                    <GradeBadge grade={seg.k} compact />
                    <span className={`text-xs font-medium ${seg.text}`}>{seg.label}</span>
                    <span className="font-mono text-[11px] tabular-nums text-ink-muted">
                      {seg.count.toLocaleString()}
                      {l(" 條", " 条", " entries")}
                    </span>
                  </dt>
                  <dd className="text-sm leading-relaxed text-ink-secondary">{seg.desc}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Sources & Licenses */}
          <section id="sources" className="scroll-mt-24 space-y-4">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("資料從哪裡來", "数据从哪里来", "Where the data comes from")}
            </h2>
            <p className="text-[15px] leading-relaxed text-ink-secondary">
              {l(
                "讀音與釋義來自下列公開資料，各來源的授權不同，均已標明。受限制的參考辭書只以原文對照呈現，不改寫，也不混入核心釋義。",
                "读音与释义来自下列公开资料，各来源的授权不同，均已标明。受限制的参考辞书只以原文对照呈现，不改写，也不混入核心释义。",
                "Readings and definitions come from the public sources below, each under its own license. Restricted reference dictionaries are shown verbatim for comparison only — they are never rewritten or merged into core definitions.",
              )}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-paper-borderStrong text-xs font-semibold text-ink-muted">
                    <th className="py-2.5 pr-4">{l("來源", "来源", "Source")}</th>
                    <th className="py-2.5 px-3">{l("提供什麼", "提供什么", "What it provides")}</th>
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
                {l("完整來源、字型與地圖資料的授權見 NOTICE.md ↗", "完整来源、字体与地图数据的授权见 NOTICE.md ↗", "Full source, font, and map-data attributions are in NOTICE.md ↗")}
              </a>
            </p>
          </section>

          {/* Academic Citations */}
          <section id="cite" className="scroll-mt-24 space-y-5">
            <h2 className="font-serif text-xl font-semibold text-ink">
              {l("引用方式", "引用方式", "How to cite")}
            </h2>
            <p className="text-[15px] leading-relaxed text-ink-secondary">
              {l(
                "在文章、報告或教材中引用本詞典時，可以使用以下格式：",
                "在文章、报告或教材中引用本词典时，可以使用以下格式：",
                "To cite OpenHakka in an article, report, or teaching material, use one of the formats below:",
              )}
            </p>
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
              {l("更多工具與參與", "更多工具与参与", "More tools & contributing")}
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
            <p className="text-sm leading-relaxed text-ink-secondary">
              {l(
                "發現錯誤，或想補上缺少的釋義？歡迎到「貢獻詞條」，補充內容會經人工審閱後加入。",
                "发现错误，或想补上缺少的释义？欢迎到「贡献词条」，补充内容会经人工审阅后加入。",
                "Found an error or want to fill in a missing definition? Head to Contribute — submissions are reviewed before they go in.",
              )}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <AppLink
                to="/review"
                onNavigate={navigate}
                className="inline-flex items-center gap-1.5 rounded-full bg-seal px-4 py-2 text-xs font-medium text-seal-on transition-colors hover:bg-seal-hover"
              >
                <span>{l("前往貢獻詞條", "前往贡献词条", "Contribute definitions")}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </AppLink>
              <AppLink
                to="/guide"
                onNavigate={navigate}
                className="inline-flex items-center gap-1.5 rounded-full border border-paper-borderStrong bg-paper px-4 py-2 text-xs font-medium text-ink-secondary transition-colors hover:border-seal/50 hover:text-seal"
              >
                <span>{l("查閱擴展客拼方案", "查阅扩展客拼方案", "Explore the H++ guide")}</span>
              </AppLink>
            </div>
          </section>
        </div>
      </article>
    </div>
  );
}
