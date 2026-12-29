import { ArrowUpRight } from "lucide-react";
import type { Locale } from "../types";
import { useI18n } from "../i18n/messages";

export type ExternalLinkTone = "hakka" | "general" | "phonology" | "lingnan";

export interface ExternalCharLink {
  id: string;
  label: string;
  href: string;
  tone: ExternalLinkTone;
  title?: string;
}

const TONE_CLASSES: Record<ExternalLinkTone, string> = {
  hakka: "border-seal/25 bg-seal-soft/75 text-seal hover:border-seal/50 hover:bg-seal-soft",
  general:
    "border-paper-border bg-paper-elevated text-ink-secondary hover:border-paper-borderStrong hover:text-ink",
  phonology:
    "border-ochre/30 bg-ochre-soft/80 text-ochre hover:border-ochre/55 hover:bg-ochre-soft",
  lingnan:
    "border-indigoHakka/25 bg-indigoHakka-soft/85 text-indigoHakka-ink hover:border-indigoHakka/50 hover:bg-indigoHakka-soft",
};

function pick(locale: Locale, zhHant: string, zhHans: string, en: string): string {
  return locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;
}

export function buildCharExternalLinks(
  char: string,
  cpHex: string,
  locale: Locale,
): ExternalCharLink[] {
  const enc = encodeURIComponent(char);
  const codepoint = cpHex.toUpperCase();

  return [
    // Hakka
    {
      id: "atlas",
      label: pick(locale, "HakkaAtlas 地圖", "HakkaAtlas 地图", "HakkaAtlas"),
      href: `https://atlas.hakkacl.org/#char=${enc}`,
      tone: "hakka",
    },
    {
      id: "syndict",
      label: pick(locale, "薪典", "薪典", "SynDict"),
      href: `https://www.syndict.com/ci?q=${enc}`,
      tone: "hakka",
    },
    {
      id: "moedict",
      label: pick(locale, "萌典・客語", "萌典・客语", "Moedict (Hakka)"),
      href: `https://www.moedict.tw/:${enc}`,
      tone: "hakka",
    },
    {
      id: "zdic-keyu",
      label: pick(locale, "漢典・客語", "汉典・客语", "Zdic (Hakka)"),
      href: `https://zdic.net/hans/${enc}/keyu`,
      tone: "hakka",
    },
    // General / Sinological
    {
      id: "zdic",
      label: pick(locale, "漢典", "汉典", "Zdic"),
      href: `https://zdic.net/hans/${enc}`,
      tone: "general",
    },
    {
      id: "ccamc",
      label: pick(locale, "古今文字集成", "古今文字集成", "CCAMC"),
      href: `http://www.ccamc.co/cjkv.php?cjkv=${enc}`,
      tone: "general",
    },
    {
      id: "cuhk-mf",
      label: pick(locale, "漢語多功能字庫", "汉语多功能字库", "CUHK Multi-Function"),
      href: `https://humanum.arts.cuhk.edu.hk/Lexis/lexi-mf/search.php?word=${enc}`,
      tone: "general",
    },
    {
      id: "zi-tools",
      label: pick(locale, "字統", "字统", "Zi.tools"),
      href: `https://zi.tools/zi/${enc}`,
      tone: "general",
    },
    {
      id: "wiktionary",
      label: pick(locale, "維基詞典", "维基词典", "ZH Wiktionary"),
      href: `https://zh.wiktionary.org/wiki/${enc}`,
      tone: "general",
    },
    {
      id: "unihan",
      label: "Unihan",
      href: `https://www.unicode.org/cgi-bin/GetUnihanData.pl?codepoint=${codepoint}`,
      tone: "general",
      title: `Unihan U+${codepoint}`,
    },
    // Historical Phonology
    {
      id: "ytenx",
      label: pick(locale, "韻典網", "韵典网", "Ytenx"),
      href: `https://ytenx.org/zim?dzih=${enc}&dzyen=1&jtkb=1&jtkd=1&jtdt=1&jtgt=1`,
      tone: "phonology",
    },
    // Lingnan Sister Dialects
    {
      id: "jyutdict",
      label: pick(locale, "泛粵大典", "泛粤大典", "Jyutdict"),
      href: `https://jyutdict.org/detail?chara=${enc}`,
      tone: "lingnan",
    },
    {
      id: "jyut-net",
      label: pick(locale, "粵音資料集叢", "粤音资料集丛", "Jyut.net"),
      href: `https://jyut.net/query?q=${enc}`,
      tone: "lingnan",
    },
    {
      id: "jyutjyu",
      label: pick(locale, "粵語辭叢", "粤语辞丛", "Jyutjyu"),
      href: `https://jyutjyu.com/word/${enc}`,
      tone: "lingnan",
    },
  ];
}

export function ExternalCharLinks({ char, cpHex }: { char: string; cpHex: string }) {
  const { locale } = useI18n();
  const links = buildCharExternalLinks(char, cpHex, locale);

  return (
    <section
      aria-label={pick(locale, "外部辭書快速查詢", "外部辞书快速查询", "Quick External Lookup")}
      className="space-y-3 rounded-xl border border-paper-border bg-paper/55 px-4 py-3.5 sm:px-5 sm:py-4"
    >
      <div className="flex items-center gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
          {pick(locale, "外部辭書快速查詢", "外部辞书快速查询", "Quick External Lookup")}
        </h2>
        <span className="rounded-md border border-paper-border bg-paper-elevated px-1.5 py-0.5 font-serif text-sm leading-none text-ink">
          {char}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {links.map((link) => (
          <a
            key={link.id}
            href={link.href}
            target="_blank"
            rel="noreferrer"
            title={link.title}
            className={`group inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium shadow-sheet transition-colors ${TONE_CLASSES[link.tone]}`}
          >
            <span>{link.label}</span>
            <ArrowUpRight className="h-3 w-3 opacity-45 transition-opacity group-hover:opacity-85" />
          </a>
        ))}
      </div>
    </section>
  );
}
