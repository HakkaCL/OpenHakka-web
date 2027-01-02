import { useState } from "react";
import { ArrowRight, Check, Copy, Download, ExternalLink } from "lucide-react";
import type { Manifest } from "../types";
import { useAnnounce } from "../engine/a11y";
import {
  buildGlossaryCitation,
  buildSiteCitation,
  CITATION_FORMATS,
  type CitationFormat,
} from "../engine/citation";
import { copyToClipboard } from "../engine/clipboard";
import { formatDialectName, formatDialectNote } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { GradeBadge } from "../components/GradeBadge";
import { AppLink } from "../components/AppLink";
import { btnClass, underlineTabClass } from "../components/ui/controls";

interface Props {
  manifest: Manifest;
  navigate: (path: string) => void;
}

const SITE_CITE_LABELS: Record<CitationFormat, string> = {
  apa: "APA",
  mla: "MLA",
  lsa: "LSA",
  gbt7714: "GB/T 7714",
  bibtex: "BibTeX",
};

export function AboutPage({ manifest, navigate }: Props) {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const [citeFormat, setCiteFormat] = useState<CitationFormat>("apa");
  const [copiedTarget, setCopiedTarget] = useState<"site" | "glossary" | null>(null);
  const [failedTarget, setFailedTarget] = useState<"site" | "glossary" | null>(null);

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
        "來自獨立倉 OpenHakka-Glossary（CC BY 4.0）的核心詞條，以通用客家白話文撰寫並經審校，附 1:1 平行英文釋義、普通話對應詞、原創例句與同義詞群。",
        "来自独立仓 OpenHakka-Glossary（CC BY 4.0）的核心词条，以通用客家白话文撰写并经审校，附 1:1 平行英文释义、普通话对应词、原创例句与同义词群。",
        "Core entries from the standalone OpenHakka-Glossary repository (CC BY 4.0), written in reviewed Pan-Hakka vernacular with 1:1 parallel English glosses, Mandarin equivalents, original examples, and synsets.",
      ),
    },
    {
      k: "B" as const,
      label: t.gradeB,
      count: g.B ?? 0,
      text: "text-ochre",
      desc: l(
        "包含 OpenHakka-Glossary 擴充詞條（CC BY 4.0），以及薪典及貢獻者《梅惠客家話詞表》、徐兆泉《臺灣四縣腔‧海陸腔客語辭典》與維基詞典的客語條目。",
        "包含 OpenHakka-Glossary 扩充词条（CC BY 4.0），以及薪典及贡献者《梅惠客家话词表》、徐兆泉《台湾四县腔‧海陆腔客语辞典》与维基词典的客语条目。",
        "Includes OpenHakka-Glossary expansion entries (CC BY 4.0) plus Hakka-tagged open sources such as the Meizhou–Huizhou Hakka Wordlist, Hsu (2009), and Hakka senses in Wiktionary.",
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

  const glossaryVersion = manifest.glossaryRelease || "v0.1.4";
  const activeSiteCitation = buildSiteCitation(citeFormat, manifest.version, manifest.builtAt);
  const activeGlossaryCitation = buildGlossaryCitation(citeFormat, glossaryVersion);

  const copyCitation = async (target: "site" | "glossary", text: string) => {
    setFailedTarget(null);
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedTarget(target);
      announce(t.copied);
      window.setTimeout(() => {
        setCopiedTarget((cur) => (cur === target ? null : cur));
      }, 2200);
    } else {
      setFailedTarget(target);
      announce(t.copyFailed);
      window.setTimeout(() => {
        setFailedTarget((cur) => (cur === target ? null : cur));
      }, 3200);
    }
  };

  const downloadBib = (filename: string, bib: string) => {
    const blob = new Blob([bib + "\n"], { type: "application/x-bibtex;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const downloadSiteBib = () => {
    const year = (manifest.builtAt || "2026").slice(0, 4);
    downloadBib(
      `openhakka${year}.bib`,
      buildSiteCitation("bibtex", manifest.version, manifest.builtAt),
    );
  };

  const downloadGlossaryBib = () => {
    downloadBib(
      `openhakka-glossary-${glossaryVersion}.bib`,
      buildGlossaryCitation("bibtex", glossaryVersion),
    );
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
    licenseHref?: string;
    href?: string;
  }> = [
    {
      name: l("OpenHakka 詞義庫（OpenHakka-Glossary）", "OpenHakka 词义库（OpenHakka-Glossary）", "OpenHakka Glossary (OpenHakka-Glossary)"),
      detail: l(
        `獨立純淨資料倉（${glossaryVersion}）：1,401 個詞頭／1,603 條義項通用客家白話文釋義，與 3,206 對 1:1 平行客英句對。`,
        `独立纯净数据仓（${glossaryVersion}）：1,401 个词头／1,603 条义项通用客家白话文释义，与 3,206 对 1:1 平行客英句对。`,
        `Standalone pure-CC BY 4.0 repository (${glossaryVersion}): 1,401 headwords / 1,603 Pan-Hakka vernacular senses and 3,206 1:1 Hakka–English parallel sentence pairs.`,
      ),
      license: "CC BY 4.0",
      licenseHref: "https://creativecommons.org/licenses/by/4.0/",
      href: "https://github.com/HakkaCL/OpenHakka-Glossary",
    },
    {
      name: l("OpenHakka 原始碼與 HakkaCL 核心字詞表", "OpenHakka 源代码与 HakkaCL 核心字词表", "OpenHakka code & HakkaCL core tables"),
      detail: l(
        "應用程式原始碼採 MIT；HakkaCL 標準核心字詞表與比較數據採 CC BY 4.0（與 BY-SA 資料彙編後整體依 CC BY-SA 4.0 釋出）。",
        "应用程序源代码采 MIT；HakkaCL 标准核心字词表与比较数据采 CC BY 4.0（与 BY-SA 数据汇编后整体依 CC BY-SA 4.0 释出）。",
        "Application code is MIT; HakkaCL core character/word tables and comparative datasets are CC BY 4.0 (compiled datasets combining BY-SA sources are CC BY-SA 4.0).",
      ),
      license: "MIT / CC BY 4.0",
      licenseHref: "https://creativecommons.org/licenses/by/4.0/",
      href: "https://github.com/HakkaCL",
    },
    {
      name: l("梅惠客家話詞表（薪典及貢獻者）", "梅惠客家话词表（薪典及贡献者）", "Meizhou–Huizhou Hakka Wordlist (SynDict & contributors)"),
      detail: l(
        "梅惠客家話 B 級釋義、普通話對應、同義詞與雙語例句（© 2026 SynDict and contributors；Zenodo DOI: 10.5281/zenodo.24754884）。",
        "梅惠客家话 B 级释义、普通话对应、同义词与双语例句（© 2026 SynDict and contributors；Zenodo DOI: 10.5281/zenodo.24754884）。",
        "Grade B Meizhou–Huizhou Hakka definitions, Mandarin equivalents, synsets, and bilingual examples (© 2026 SynDict and contributors; Zenodo DOI: 10.5281/zenodo.24754884).",
      ),
      license: "CC BY-SA 4.0",
      licenseHref: "https://creativecommons.org/licenses/by-sa/4.0/",
      href: "https://zenodo.org/records/24754884",
    },
    {
      name: l(
        "臺灣四縣腔‧海陸腔客語辭典（徐兆泉，2009）",
        "台湾四县腔‧海陆腔客语辞典（徐兆泉，2009）",
        "Dictionary of Taiwan Sixian & Hailu Hakka (Hsu, 2009)",
      ),
      detail: l(
        "徐兆泉編著（南天書局，ISBN 978-957-638-715-9），2015 年萌典松由作者以 CC BY-SA 4.0 釋出（數位轉換：唐鳳 CC0，Taiwanese-Corpus/moedict-data-tiengong），提供 B 級客語詞義、單字釋義與客語例句。",
        "徐兆泉编著（南天书局，ISBN 978-957-638-715-9），2015 年萌典松由作者以 CC BY-SA 4.0 释出（数字转换：唐凤 CC0，Taiwanese-Corpus/moedict-data-tiengong），提供 B 级客语词义、单字释义与客语例句。",
        "Compiled by Hsu Chiu-Chuan (SMC Publishing, ISBN 978-957-638-715-9), released under CC BY-SA 4.0 at the 2015 Moedict Hackathon (digitized by Audrey Tang, CC0, via Taiwanese-Corpus/moedict-data-tiengong), providing Grade B Hakka word/character glosses and examples.",
      ),
      license: "CC BY-SA 4.0",
      licenseHref: "https://creativecommons.org/licenses/by-sa/4.0/",
      href: "https://github.com/Taiwanese-Corpus/moedict-data-tiengong",
    },
    {
      name: l("中／英文維基詞典與客家語維基百科", "中／英文维基词典与客家语维基百科", "Chinese/English Wiktionary & Hakka Wikipedia"),
      detail: l(
        "經由 kaikki.org 整理的維基詞典客語／中文釋義與例句，以及客家語維基百科語料例句（各語言維基貢獻者）。",
        "经由 kaikki.org 整理的维基词典客语／中文释义与例句，以及客家语维基百科语料例句（各语言维基贡献者）。",
        "Hakka-tagged and general Chinese definitions and examples via kaikki.org, plus Hakka Wikipedia KWIC sentences (Wikimedia contributors).",
      ),
      license: "CC BY-SA 4.0",
      licenseHref: "https://creativecommons.org/licenses/by-sa/4.0/",
      href: "https://zh.wiktionary.org/",
    },
    {
      name: "CC-CEDICT（MDBG）",
      detail: l(
        "通用漢英詞典釋義（標記為 C 級參考），由 MDBG 及社群貢獻者維護。",
        "通用汉英词典释义（标记为 C 级参考），由 MDBG 及社群贡献者维护。",
        "General Chinese–English definitions (labeled Grade C reference), maintained by MDBG and contributors.",
      ),
      license: "CC BY-SA 4.0",
      licenseHref: "https://creativecommons.org/licenses/by-sa/4.0/",
      href: "https://www.mdbg.net/chinese/dictionary?page=cc-cedict",
    },
    {
      name: l("MCPDict 漢字音典與香港本土語言保育協會", "MCPDict 汉字音典与香港本土语言保育协会", "MCPDict & HKILANG"),
      detail: l(
        "跨方言字音比較點（osfans/MCPDict，經由 Hakka-CLDF）與香港新界客家話字詞表（hkilang/TTS）。",
        "跨方言字音比较点（osfans/MCPDict，经由 Hakka-CLDF）与香港新界客家话字词表（hkilang/TTS）。",
        "Comparative character readings from osfans/MCPDict (via Hakka-CLDF) and Hong Kong New Territories Hakka data (hkilang/TTS).",
      ),
      license: "MIT",
      licenseHref: "https://opensource.org/license/mit",
      href: "https://github.com/osfans/MCPDict",
    },
    {
      name: l("1926 年歷史辭書", "1926 年历史辞书", "1926 historical dictionaries"),
      detail: l(
        "雷卻利《客法大辭典》與紀多納、瑪堅繡《客英大辭典》的原書內容（公有領域）與結構化整理及繁體參考中譯（CC BY 4.0）。",
        "雷却利《客法大辞典》与纪多纳、玛坚绣《客英大辞典》的原书内容（公有领域）与结构化整理及繁体参考中译（CC BY 4.0）。",
        "Original Rey (1926) French–Hakka and MacIver & MacKenzie (1926) English–Hakka dictionaries (Public Domain), plus structured edition and Traditional Chinese reference glosses (CC BY 4.0).",
      ),
      license: l("公有領域 / CC BY 4.0", "公有领域 / CC BY 4.0", "Public Domain / CC BY 4.0"),
      licenseHref: "https://creativecommons.org/licenses/by/4.0/",
      href: "https://github.com/HakkaCL/Hakka-Historical-Dicts",
    },
    {
      name: l("《廣韻》中古音資料（nk2028/tshet-uinh-data）", "《广韵》中古音资料（nk2028/tshet-uinh-data）", "Guangyun Middle Chinese data (nk2028/tshet-uinh-data)"),
      detail: l(
        "各單字完整《廣韻》音韻地位與反切，經由 Hakka-CLDF 匯入。",
        "各单字完整《广韵》音韵地位与反切，经由 Hakka-CLDF 导入。",
        "Complete Guangyun phonological positions and fanqie per character, imported via Hakka-CLDF.",
      ),
      license: "CC0 1.0",
      licenseHref: "https://creativecommons.org/publicdomain/zero/1.0/",
      href: "https://github.com/nk2028/tshet-uinh-data",
    },
    {
      name: l("臺灣教育部《臺灣客語辭典》（原文對照）", "台湾教育部《台湾客语辞典》（原文对照）", "Taiwan Hakka Dictionary (Taiwan MOE, verbatim)"),
      detail: l(
        "由臺灣教育部編纂，經由 g0v/moedict-data-hakka 取得，於詞條頁獨立原文呈現。",
        "由台湾教育部编纂，经由 g0v/moedict-data-hakka 取得，于词条页独立原文呈现。",
        "Compiled by Taiwan Ministry of Education; sourced via g0v/moedict-data-hakka and displayed in a separate verbatim panel.",
      ),
      license: l("CC BY-ND 3.0 臺灣", "CC BY-ND 3.0 台湾", "CC BY-ND 3.0 TW"),
      licenseHref: "https://creativecommons.org/licenses/by-nd/3.0/tw/",
      href: "https://hakkadict.moe.edu.tw/",
    },
    {
      name: l(
        "客委會《115 年度客語能力認證基本詞彙》（原文對照）",
        "客委会《115 年度客语能力认证基本词汇》（原文对照）",
        "Hakka Affairs Council Certification Vocabulary (verbatim)",
      ),
      detail: l(
        "五腔官方詞彙，經由哈客網路學院取得，於詞條頁獨立原文呈現，僅供非商業用途。",
        "五腔官方词汇，经由哈客网络学院取得，于词条页独立原文呈现，仅供非商业用途。",
        "Official five-dialect vocabulary from Hakka Affairs Council eLearning; shown separately verbatim for non-commercial use only.",
      ),
      license: l("CC BY-NC-ND 3.0 臺灣", "CC BY-NC-ND 3.0 台湾", "CC BY-NC-ND 3.0 TW"),
      licenseHref: "https://creativecommons.org/licenses/by-nc-nd/3.0/tw/",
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
      name: "OpenHakka-Glossary",
      desc: l(
        "獨立 CC BY 4.0 客家白話文詞義庫與 3,206 對客英平行語料。",
        "独立 CC BY 4.0 客家白话文词义库与 3,206 对客英平行语料。",
        "Standalone CC BY 4.0 Pan-Hakka vernacular glossary and 3,206-pair Hakka–English parallel corpus.",
      ),
      href: "https://github.com/HakkaCL/OpenHakka-Glossary",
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
                <li key={step.title} className="rounded-lg border border-paper-border bg-paper p-4">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded bg-seal/10 font-mono text-[11px] font-semibold text-seal">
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
                "本專案原始碼以 MIT 釋出；詞義庫為 CC BY 4.0；彙編後包含 BY-SA 語料的核心詞典數據集整體採 CC BY-SA 4.0（相同方式分享）。受限制的參考辭書則以隔離分片原文對照呈現，維持原授權條款，不混入衍生數據集。",
                "本项目源代码以 MIT 释出；词义库为 CC BY 4.0；汇编后包含 BY-SA 语料的核心词典数据集整体采 CC BY-SA 4.0（相同方式分享）。受限制的参考辞书则以隔离分片原文对照呈现，维持原授权条款，不混入衍生数据集。",
                "Source code is released under MIT and the glossary under CC BY 4.0; the compiled core dictionary dataset incorporating BY-SA sources is distributed under CC BY-SA 4.0 (ShareAlike). Restricted reference dictionaries remain in isolated verbatim panels under their original licenses.",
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
                        {row.licenseHref ? (
                          <a
                            href={row.licenseHref}
                            target="_blank"
                            rel="noreferrer"
                            className="underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
                          >
                            {row.license}
                          </a>
                        ) : (
                          row.license
                        )}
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
                "詞典網站與獨立詞義庫分別授權、分別引用：下方可一次切換 APA、MLA、LSA、GB/T 7714 與 BibTeX 格式，各自複製或下載 .bib；個別詞條／單字頁的「引用」按鈕則會依該頁實際收錄來源動態列出完整引用。",
                "词典网站与独立词义库分别授权、分别引用：下方可一次切换 APA、MLA、LSA、GB/T 7714 与 BibTeX 格式，各自复制或下载 .bib；个别词条／单字页的「引用」按钮则会依该页实际收录来源动态列出完整引用。",
                "The dictionary website and the standalone glossary are licensed and cited separately. Switch between APA, MLA, LSA, GB/T 7714, and BibTeX below to copy or download each .bib file; on individual entry pages, the “Cite” button dynamically lists the exact sources shown.",
              )}
            </p>
            <div className="space-y-4">
              <div className="border-b border-paper-border">
                <div
                  role="tablist"
                  aria-label={l("引用格式", "引用格式", "Citation format")}
                  className="flex items-center gap-4 overflow-x-auto"
                >
                  {CITATION_FORMATS.map((fmt) => {
                    const active = citeFormat === fmt;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setCiteFormat(fmt);
                          setCopiedTarget(null);
                          setFailedTarget(null);
                        }}
                        className={underlineTabClass(active, "bar", active)}
                      >
                        {SITE_CITE_LABELS[fmt]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {(
                [
                  {
                    target: "site" as const,
                    title: l(
                      "OpenHakka 詞典網站（openhakka.com）",
                      "OpenHakka 词典网站（openhakka.com）",
                      "OpenHakka Dictionary website (openhakka.com)",
                    ),
                    meta: `v${manifest.version} · CC BY-SA 4.0`,
                    text: activeSiteCitation,
                    onDownload: downloadSiteBib,
                  },
                  {
                    target: "glossary" as const,
                    title: l(
                      "OpenHakka 詞義庫與客英平行語料（OpenHakka-Glossary）",
                      "OpenHakka 词义库与客英平行语料（OpenHakka-Glossary）",
                      "OpenHakka Glossary & parallel corpus (OpenHakka-Glossary)",
                    ),
                    meta: `${glossaryVersion} · CC BY 4.0`,
                    href: "https://github.com/HakkaCL/OpenHakka-Glossary",
                    text: activeGlossaryCitation,
                    onDownload: downloadGlossaryBib,
                  },
                ]
              ).map((card) => (
                <div
                  key={card.target}
                  className="min-w-0 space-y-2.5 rounded-lg border border-paper-border bg-paper p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {card.href ? (
                          <a
                            href={card.href}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-sm font-medium text-ink transition-colors hover:text-seal"
                          >
                            <span>{card.title}</span>
                            <ExternalLink className="h-3 w-3 text-ink-muted" />
                          </a>
                        ) : (
                          <h3 className="text-sm font-medium text-ink">{card.title}</h3>
                        )}
                        <span className="font-mono text-[11px] text-ink-muted">{card.meta}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {failedTarget === card.target && (
                        <span role="alert" className="text-[11px] text-seal">{t.copyFailed}</span>
                      )}
                      {citeFormat === "bibtex" && (
                        <button
                          type="button"
                          onClick={card.onDownload}
                          className={`${btnClass("subtle", "sm")} font-normal`}
                        >
                          <Download className="h-3.5 w-3.5" />
                          {l("下載 .bib", "下载 .bib", "Download .bib")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void copyCitation(card.target, card.text)}
                        className={`${btnClass("subtle", "sm")} font-normal`}
                      >
                        {copiedTarget === card.target ? (
                          <Check className="h-3.5 w-3.5 text-malachite" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedTarget === card.target
                          ? t.copied
                          : l(`複製 ${SITE_CITE_LABELS[citeFormat]}`, `复制 ${SITE_CITE_LABELS[citeFormat]}`, `Copy ${SITE_CITE_LABELS[citeFormat]}`)}
                      </button>
                    </div>
                  </div>
                  {citeFormat === "bibtex" ? (
                    <pre className="min-w-0 overflow-x-auto whitespace-pre-wrap break-words rounded bg-paper-warm p-3 font-mono text-xs leading-relaxed text-ink select-all [overflow-wrap:anywhere]">
                      <code>{card.text}</code>
                    </pre>
                  ) : (
                    <p className="min-w-0 break-words rounded bg-paper-warm p-3 text-[13px] leading-relaxed text-ink select-all [overflow-wrap:anywhere]">
                      {card.text}
                    </p>
                  )}
                </div>
              ))}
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
                className={btnClass("primary", "lg")}
              >
                <span>{l("前往貢獻詞條", "前往贡献词条", "Contribute definitions")}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </AppLink>
              <AppLink
                to="/guide"
                onNavigate={navigate}
                className={btnClass("secondary", "lg")}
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
