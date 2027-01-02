import type { Locale } from "../types";

export const LICENSE_URLS: Record<string, string> = {
  MIT: "https://opensource.org/license/mit",
  "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
  "CC BY-ND 3.0 TW": "https://creativecommons.org/licenses/by-nd/3.0/tw/",
  "CC BY-ND 3.0 臺灣": "https://creativecommons.org/licenses/by-nd/3.0/tw/",
  "CC BY-ND 3.0 台湾": "https://creativecommons.org/licenses/by-nd/3.0/tw/",
  "CC BY-NC-ND 3.0 TW": "https://creativecommons.org/licenses/by-nc-nd/3.0/tw/",
  "CC BY-NC-ND 3.0 臺灣": "https://creativecommons.org/licenses/by-nc-nd/3.0/tw/",
  "CC BY-NC-ND 3.0 台湾": "https://creativecommons.org/licenses/by-nc-nd/3.0/tw/",
  "Public Domain": "https://creativecommons.org/publicdomain/mark/1.0/",
  公有領域: "https://creativecommons.org/publicdomain/mark/1.0/",
  公有领域: "https://creativecommons.org/publicdomain/mark/1.0/",
};

export function getLicenseHref(license: string): string | undefined {
  const key = license.trim();
  if (!key) return undefined;
  return LICENSE_URLS[key];
}

export interface SourceAttribution {
  label: string;
  href?: string;
  license?: string;
  licenseHref?: string;
}

const pick = (locale: Locale, zhHant: string, zhHans: string, en: string) =>
  locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;

const TRAILING_LIC_RE = /\s*[（(]\s*(CC BY-SA 4\.0|CC BY 4\.0|CC BY-ND 3\.0 TW|CC BY-NC-ND 3\.0 TW|CC0 1\.0|MIT)\s*[）)]\s*$/i;

export function resolveSourceAttribution(
  rawSrc: string,
  locale: Locale,
  headword?: string,
): SourceAttribution {
  const trimmed = rawSrc.trim();
  if (!trimmed) {
    return { label: "" };
  }

  const licMatch = TRAILING_LIC_RE.exec(trimmed);
  const embeddedLicense = licMatch ? licMatch[1] : undefined;
  const base = (licMatch ? trimmed.slice(0, licMatch.index) : trimmed).trim();

  const withLic = (label: string, href: string | undefined, license: string): SourceAttribution => ({
    label,
    href,
    license,
    licenseHref: getLicenseHref(license),
  });

  if (base === "OpenHakka 詞義庫" || base === "OpenHakka") {
    return withLic(
      pick(locale, "OpenHakka 詞義庫", "OpenHakka 词义库", "OpenHakka Glossary"),
      "https://github.com/HakkaCL/OpenHakka-Glossary",
      "CC BY 4.0",
    );
  }

  if (
    base === "梅惠客家話詞表" ||
    base === "梅惠客家話詞表（薪典及貢獻者）" ||
    base === "梅惠客家话词表（薪典及贡献者）"
  ) {
    return withLic(
      pick(
        locale,
        "梅惠客家話詞表（薪典及貢獻者）",
        "梅惠客家话词表（薪典及贡献者）",
        "Meizhou–Huizhou Hakka Wordlist (SynDict & contributors)",
      ),
      "https://zenodo.org/records/24754884",
      "CC BY-SA 4.0",
    );
  }

  const zhWiktHref = headword
    ? `https://zh.wiktionary.org/wiki/${encodeURIComponent(headword)}`
    : "https://zh.wiktionary.org/";
  const enWiktHref = headword
    ? `https://en.wiktionary.org/wiki/${encodeURIComponent(headword)}`
    : "https://en.wiktionary.org/";

  if (base === "維基詞典（客語）") {
    return withLic(
      pick(locale, "中文維基詞典（客語）", "中文维基词典（客语）", "Chinese Wiktionary (Hakka)"),
      zhWiktHref,
      "CC BY-SA 4.0",
    );
  }

  if (base === "維基詞典（中文）") {
    return withLic(
      pick(locale, "中文維基詞典", "中文维基词典", "Chinese Wiktionary"),
      zhWiktHref,
      "CC BY-SA 4.0",
    );
  }

  if (base === "Wiktionary (Hakka)") {
    return withLic(
      pick(locale, "英文維基詞典（客語）", "英文维基词典（客语）", "English Wiktionary (Hakka)"),
      enWiktHref,
      "CC BY-SA 4.0",
    );
  }

  if (base === "Wiktionary (Chinese)" || base === "Wiktionary") {
    return withLic(
      pick(locale, "英文維基詞典", "英文维基词典", "English Wiktionary"),
      enWiktHref,
      "CC BY-SA 4.0",
    );
  }

  if (base === "CC-CEDICT") {
    return withLic(
      pick(locale, "CC-CEDICT（MDBG）", "CC-CEDICT（MDBG）", "CC-CEDICT (MDBG)"),
      "https://www.mdbg.net/chinese/dictionary?page=cc-cedict",
      "CC BY-SA 4.0",
    );
  }

  if (base === "客家語維基百科") {
    return withLic(
      pick(locale, "客家語維基百科", "客家语维基百科", "Hakka Wikipedia"),
      "https://hak.wikipedia.org/",
      "CC BY-SA 4.0",
    );
  }

  if (base.includes("徐兆泉") || base.includes("臺灣四縣腔‧海陸腔客語辭典")) {
    return withLic(
      pick(
        locale,
        "臺灣四縣腔‧海陸腔客語辭典（徐兆泉）",
        "台湾四县腔‧海陆腔客语辞典（徐兆泉）",
        "Dictionary of Taiwan Sixian & Hailu Hakka (Hsu, 2009)",
      ),
      "https://github.com/Taiwanese-Corpus/moedict-data-tiengong",
      "CC BY-SA 4.0",
    );
  }

  return {
    label: base,
    license: embeddedLicense,
    licenseHref: embeddedLicense ? getLicenseHref(embeddedLicense) : undefined,
  };
}
