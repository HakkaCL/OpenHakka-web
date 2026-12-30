import { ChevronRight } from "lucide-react";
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

export function ExternalCharLinks({
  char,
  cpHex,
  compactMobile = false,
}: {
  char: string;
  cpHex: string;
  compactMobile?: boolean;
}) {
  const { locale, t } = useI18n();
  const links = buildCharExternalLinks(char, cpHex, locale);

  const groups: Array<{ title: string; items: ExternalCharLink[] }> = [
    {
      title: pick(locale, "客語辭書", "客语辞书", "Hakka Dictionaries"),
      items: links.filter((l) => l.tone === "hakka"),
    },
    {
      title: pick(locale, "字形字源", "字形字源", "Glyphs & Etymology"),
      items: links.filter((l) => l.tone === "general"),
    },
    {
      title: pick(locale, "音韻與姊妹方言", "音韵与姊妹方言", "Phonology & Sister Dialects"),
      items: links.filter((l) => l.tone === "phonology" || l.tone === "lingnan"),
    },
  ];

  if (compactMobile) {
    return (
      <details className="rounded-lg border border-paper-border bg-paper px-4 py-3 text-xs">
        <summary className="cursor-pointer font-medium text-ink">
          {t.externalRefsTitle}（{links.length}）
        </summary>
        <div className="mt-3 space-y-3 border-t border-paper-border pt-3">
          {groups.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="text-[11px] text-ink-muted">{group.title}</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-ink-secondary">
                {group.items.map((link) => (
                  <a
                    key={link.id}
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    title={link.title}
                    className="underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </details>
    );
  }

  return (
    <div aria-label={t.externalRefsTitle} className="space-y-4">
      <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
        {t.externalRefsTitle}
      </div>

      {groups.map((group) => (
        <div key={group.title} className="space-y-1.5">
          <div className="text-[11px] text-ink-muted">{group.title}</div>
          <div className="flex flex-col gap-1.5 text-xs text-ink-secondary">
            {group.items.map((link) => (
              <a
                key={link.id}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                title={link.title}
                className="inline-flex items-center gap-1 transition-colors hover:text-seal"
              >
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                <span>{link.label}</span>
              </a>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
