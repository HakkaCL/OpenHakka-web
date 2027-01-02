import type { HistLexSourceId, SourceId } from "../types";

export type CitationFormat = "apa" | "mla" | "lsa" | "gbt7714" | "bibtex";

export const CITATION_FORMATS: CitationFormat[] = ["apa", "mla", "lsa", "gbt7714", "bibtex"];

export interface EntryCitationSources {
  hasCoreRecord?: boolean;
  glossSources?: string[];
  exampleSources?: string[];
  /** Canonical source IDs used by any displayed field on the entry. */
  provenanceSources?: SourceId[];
  hasMoe?: boolean;
  hasHakkaCert?: boolean;
  histLexSources?: HistLexSourceId[];
  hasCldf?: boolean;
  hasMcpdict?: boolean;
  hasHkilang?: boolean;
  /** True when this page shows HakkaCL's standard Huiyang lexicon. */
  usesToHakka?: boolean;
  /** True when this page shows readings from Hakka-Char-Tables. */
  usesCharTables?: boolean;
  /** True when this page shows words from Hakka-Word-Tables. */
  usesWordTables?: boolean;
}

export interface CitationReleases {
  cldf?: string;
  toHakka?: string;
  charTables?: string;
  wordTables?: string;
  glossary?: string;
  histDicts?: string;
  histDictsVersions?: Record<string, string>;
}

export interface EntryCitationOpts {
  key: string;
  title: string;
  path: string;
  builtAt?: string;
  /** Access date; defaults to the day the citation is generated. */
  accessedAt?: string | Date;
  sources?: EntryCitationSources;
  /** Release identifiers recorded in the site manifest. */
  releases?: CitationReleases;
}

export interface CitationItem {
  id: string;
  labelZhHant: string;
  labelZhHans: string;
  labelEn: string;
  license: string;
  text: string;
}

interface UpstreamSourceDef {
  id: string;
  labelZhHant: string;
  labelZhHans: string;
  labelEn: string;
  license: string;
  bibType: "misc" | "book";
  bibFields: Array<[string, string]>;
  bibNote: string;
  apa: string;
  mla: string;
  lsa: string;
  gbt7714: string;
  /** Undated / continuously updated web sources need a retrieval date. */
  retrievedOnline?: boolean;
}

const DEFAULT_CITATION_RELEASES: Required<CitationReleases> = {
  cldf: "v0.1.5",
  toHakka: "v0.2.1",
  charTables: "v1.0.1",
  wordTables: "v1.0.1",
  glossary: "v0.1.1",
  histDicts: "snapshot-2027.01.01",
  histDictsVersions: {
    rey1926: "0.5.0",
    maciver1926: "0.4.0",
  },
};

function formatBibEntry(
  entryType: "misc" | "book",
  citeKey: string,
  fields: Array<[string, string]>,
  note?: string,
): string {
  const lines = fields.map(([k, v], i) => {
    const suffix = note || i < fields.length - 1 ? "," : "";
    return `  ${k} = {${v}}${suffix}`;
  });
  if (note) {
    lines.push(`  note = {${note}}`);
  }
  return `@${entryType}{${citeKey},\n${lines.join("\n")}\n}`;
}

const APA_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// MLA abbreviates every month except May, June, and July.
const MLA_MONTHS = [
  "Jan.",
  "Feb.",
  "Mar.",
  "Apr.",
  "May",
  "June",
  "July",
  "Aug.",
  "Sept.",
  "Oct.",
  "Nov.",
  "Dec.",
];

interface AccessDateParts {
  iso: string;
  apa: string;
  mla: string;
  lsa: string;
}

/**
 * Access dates are the day the reader generated the citation. A date-only
 * string is treated as a calendar date (not UTC midnight), so callers and
 * tests can pass e.g. "2027-01-01" without a timezone shift.
 */
function formatAccessDate(value?: string | Date): AccessDateParts {
  let date: Date | null = null;
  const isoMatch = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim()) : null;
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const candidate = new Date(year, month - 1, day);
    if (
      candidate.getFullYear() === year &&
      candidate.getMonth() === month - 1 &&
      candidate.getDate() === day
    ) {
      date = candidate;
    }
  } else {
    const candidate = value instanceof Date ? value : value ? new Date(value) : new Date();
    if (!Number.isNaN(candidate.getTime())) date = candidate;
  }
  if (!date) date = new Date();

  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    iso: `${year}-${pad(month)}-${pad(day)}`,
    apa: `${APA_MONTHS[month - 1]} ${day}, ${year}`,
    mla: `${day} ${MLA_MONTHS[month - 1]} ${year}`,
    lsa: `${day} ${APA_MONTHS[month - 1]} ${year}`,
  };
}

function resolveCitationReleases(releases?: CitationReleases): Required<CitationReleases> {
  return {
    cldf: releases?.cldf ?? DEFAULT_CITATION_RELEASES.cldf,
    toHakka: releases?.toHakka ?? DEFAULT_CITATION_RELEASES.toHakka,
    charTables: releases?.charTables ?? DEFAULT_CITATION_RELEASES.charTables,
    wordTables: releases?.wordTables ?? DEFAULT_CITATION_RELEASES.wordTables,
    glossary: releases?.glossary ?? DEFAULT_CITATION_RELEASES.glossary,
    histDicts: releases?.histDicts ?? DEFAULT_CITATION_RELEASES.histDicts,
    histDictsVersions: {
      ...DEFAULT_CITATION_RELEASES.histDictsVersions,
      ...(releases?.histDictsVersions ?? {}),
    },
  };
}

function stripVersionPrefix(version: string): string {
  return version.replace(/^v/i, "");
}

function versionWithPrefix(version: string): string {
  return `v${stripVersionPrefix(version)}`;
}

function apaWithRetrieval(text: string, accessed: AccessDateParts): string {
  const match = /(https?:\/\/\S+)\s*$/.exec(text);
  if (!match) return text;
  const prefix = text.slice(0, match.index).trimEnd();
  return `${prefix} Retrieved ${accessed.apa}, from ${match[1]}`;
}

function mlaWithAccessDate(text: string, accessed: AccessDateParts): string {
  const base = text.trim();
  return `${base}${base.endsWith(".") ? "" : "."} Accessed ${accessed.mla}.`;
}

function lsaWithAccessDate(text: string, accessed: AccessDateParts): string {
  const base = text.trim().replace(/\.$/, "");
  return `${base} (accessed ${accessed.lsa}).`;
}

function gbt7714WithAccessDate(text: string, accessed: AccessDateParts): string {
  const match = /(https?:\/\/\S+)\s*$/.exec(text);
  if (!match) return text;
  const prefix = text.slice(0, match.index).trimEnd();
  const separator = prefix.endsWith(".") ? " " : ". ";
  return `${prefix}${separator}[${accessed.iso}]. ${match[1]}`;
}

const HAKKA_DATASET_LICENSE = "CC BY 4.0";

function makeToHakkaDef(release: string): UpstreamSourceDef {
  const version = stripVersionPrefix(release);
  const shown = versionWithPrefix(release);
  const title = "to-hakka Standard Huiyang Character and Word Tables";
  return {
    id: "to_hakka",
    labelZhHant: `to-hakka ${shown}（標準惠陽字詞表）`,
    labelZhHans: `to-hakka ${shown}（标准惠阳字词表）`,
    labelEn: `to-hakka ${shown} (Standard Huiyang lexicon)`,
    license: "CC BY 4.0 (data) · MIT (code)",
    bibType: "misc",
    bibFields: [
      ["author", "{HakkaCL contributors}"],
      ["title", title],
      ["version", version],
      ["year", "2027"],
      ["url", "https://github.com/HakkaCL/to-hakka"],
    ],
    bibNote: "Data CC BY 4.0; code MIT; upstream data sources are listed in NOTICE.md",
    apa: `HakkaCL contributors. (2027). ${title} (Version ${version}) [Data set]. GitHub. https://github.com/HakkaCL/to-hakka`,
    mla: `HakkaCL contributors. "${title}." Version ${version}, GitHub, 2027, https://github.com/HakkaCL/to-hakka.`,
    lsa: `HakkaCL contributors. 2027. ${title} (Version ${version}). https://github.com/HakkaCL/to-hakka.`,
    gbt7714: `HakkaCL Contributors. ${title} (Version ${version})[DS/OL]. GitHub, 2027. https://github.com/HakkaCL/to-hakka.`,
  };
}

function makeCharTablesDef(release: string): UpstreamSourceDef {
  const version = stripVersionPrefix(release);
  const shown = versionWithPrefix(release);
  const title = "Hakka Char Tables: Hakka Character-Pronunciation Tables";
  return {
    id: "hakkacl_char_tables",
    labelZhHant: `客家話字音表 ${shown}（Hakka Char Tables）`,
    labelZhHans: `客家话字音表 ${shown}（Hakka Char Tables）`,
    labelEn: `Hakka Char Tables ${shown}`,
    license: HAKKA_DATASET_LICENSE,
    bibType: "misc",
    bibFields: [
      ["author", "{HakkaCL contributors}"],
      ["title", title],
      ["version", version],
      ["year", "2027"],
      ["url", "https://github.com/HakkaCL/Hakka-Char-Tables"],
    ],
    bibNote: "CC BY 4.0; original source books are listed in the repository NOTICE.md",
    apa: `HakkaCL contributors. (2027). ${title} (Version ${version}) [Data set]. GitHub. https://github.com/HakkaCL/Hakka-Char-Tables`,
    mla: `HakkaCL contributors. "${title}." Version ${version}, GitHub, 2027, https://github.com/HakkaCL/Hakka-Char-Tables.`,
    lsa: `HakkaCL contributors. 2027. ${title} (Version ${version}). https://github.com/HakkaCL/Hakka-Char-Tables.`,
    gbt7714: `HakkaCL Contributors. ${title} (Version ${version})[DS/OL]. GitHub, 2027. https://github.com/HakkaCL/Hakka-Char-Tables.`,
  };
}

function makeWordTablesDef(release: string): UpstreamSourceDef {
  const version = stripVersionPrefix(release);
  const shown = versionWithPrefix(release);
  const title = "Hakka Word Tables: Hakka Word-Pronunciation Tables";
  return {
    id: "hakkacl_word_tables",
    labelZhHant: `客家話詞音表 ${shown}（Hakka Word Tables）`,
    labelZhHans: `客家话词音表 ${shown}（Hakka Word Tables）`,
    labelEn: `Hakka Word Tables ${shown}`,
    license: HAKKA_DATASET_LICENSE,
    bibType: "misc",
    bibFields: [
      ["author", "{HakkaCL contributors}"],
      ["title", title],
      ["version", version],
      ["year", "2027"],
      ["url", "https://github.com/HakkaCL/Hakka-Word-Tables"],
    ],
    bibNote: "CC BY 4.0; original source books are listed in the repository NOTICE.md",
    apa: `HakkaCL contributors. (2027). ${title} (Version ${version}) [Data set]. GitHub. https://github.com/HakkaCL/Hakka-Word-Tables`,
    mla: `HakkaCL contributors. "${title}." Version ${version}, GitHub, 2027, https://github.com/HakkaCL/Hakka-Word-Tables.`,
    lsa: `HakkaCL contributors. 2027. ${title} (Version ${version}). https://github.com/HakkaCL/Hakka-Word-Tables.`,
    gbt7714: `HakkaCL Contributors. ${title} (Version ${version})[DS/OL]. GitHub, 2027. https://github.com/HakkaCL/Hakka-Word-Tables.`,
  };
}

function makeGlossaryDef(release: string): UpstreamSourceDef {
  const version = stripVersionPrefix(release);
  const shown = versionWithPrefix(release);
  const title = "OpenHakka Glossary: Pan-Hakka Vernacular Glossary and Hakka–English Parallel Corpus";
  const bibTitle = "OpenHakka Glossary: Pan-Hakka Vernacular Glossary and Hakka--English Parallel Corpus";
  return {
    id: "openhakka_glossary",
    labelZhHant: `OpenHakka 詞義庫 ${shown}（OpenHakka Glossary）`,
    labelZhHans: `OpenHakka 词义库 ${shown}（OpenHakka Glossary）`,
    labelEn: `OpenHakka Glossary ${shown}`,
    license: HAKKA_DATASET_LICENSE,
    bibType: "misc",
    bibFields: [
      ["author", "{HakkaCL contributors}"],
      ["title", bibTitle],
      ["version", version],
      ["year", "2027"],
      ["url", "https://github.com/HakkaCL/OpenHakka-Glossary"],
    ],
    bibNote:
      "CC BY 4.0; pan-Hakka vernacular definitions and 1:1 Hakka--English parallel corpus; editorial references are listed in NOTICE.md",
    apa: `HakkaCL contributors. (2027). ${title} (Version ${version}) [Data set]. GitHub. https://github.com/HakkaCL/OpenHakka-Glossary`,
    mla: `HakkaCL contributors. "${title}." Version ${version}, GitHub, 2027, https://github.com/HakkaCL/OpenHakka-Glossary.`,
    lsa: `HakkaCL contributors. 2027. ${title} (Version ${version}). https://github.com/HakkaCL/OpenHakka-Glossary.`,
    gbt7714: `HakkaCL Contributors. ${title} (Version ${version})[DS/OL]. GitHub, 2027. https://github.com/HakkaCL/OpenHakka-Glossary.`,
  };
}

function makeCldfDef(release: string): UpstreamSourceDef {
  const version = stripVersionPrefix(release);
  const shown = versionWithPrefix(release);
  const title =
    "Hakka-CLDF: Cross-Linguistic Data Formats Dataset and Quantitative Dialectology Pipeline Across 229 Hakka and She Varieties (1860–2024)";
  return {
    id: "hakkacl_cldf",
    labelZhHant: `Hakka-CLDF ${shown}（231 點方言比較數據集）`,
    labelZhHans: `Hakka-CLDF ${shown}（231 点方言比较数据集）`,
    labelEn: `Hakka-CLDF ${shown} (231 comparative varieties)`,
    license: "CC BY 4.0 (data) · MIT (code)",
    bibType: "misc",
    bibFields: [
      ["author", "{HakkaCL contributors}"],
      ["title", title],
      ["version", version],
      ["year", "2027"],
      ["url", "https://github.com/HakkaCL/Hakka-CLDF"],
    ],
    bibNote: "Data CC BY 4.0; code MIT; see CITATION.cff for the accompanying paper",
    apa: `HakkaCL contributors. (2027). ${title} (Version ${version}) [Data set]. GitHub. https://github.com/HakkaCL/Hakka-CLDF`,
    mla: `HakkaCL contributors. "${title}." Version ${version}, GitHub, 2027, https://github.com/HakkaCL/Hakka-CLDF.`,
    lsa: `HakkaCL contributors. 2027. ${title} (Version ${version}). https://github.com/HakkaCL/Hakka-CLDF.`,
    gbt7714: `HakkaCL Contributors. ${title} (Version ${version})[DS/OL]. GitHub, 2027. https://github.com/HakkaCL/Hakka-CLDF.`,
  };
}

function makeHistDictsDef(
  releases: Required<CitationReleases>,
  used: HistLexSourceId[],
): UpstreamSourceDef {
  const snapshot = releases.histDicts;
  const snapshotShown = /^snapshot-/.test(snapshot) ? snapshot.replace(/^snapshot-/, "") : snapshot;
  const year = /^snapshot-(\d{4})/.exec(snapshot)?.[1] ?? "2027";
  const components = used
    .map((id) => {
      const version = releases.histDictsVersions[id];
      return version ? `${id} ${versionWithPrefix(version)}` : null;
    })
    .filter((value): value is string => Boolean(value));
  const descriptor = components.length
    ? `Snapshot ${snapshotShown}; ${components.join(", ")}`
    : `Snapshot ${snapshotShown}`;
  const title = "Hakka Historical Dicts";
  return {
    id: "hakkacl_hist_dicts",
    labelZhHant: `客家話歷史辭書數據集（Hakka Historical Dicts，快照 ${snapshotShown}）`,
    labelZhHans: `客家话历史辞书数据集（Hakka Historical Dicts，快照 ${snapshotShown}）`,
    labelEn: `Hakka Historical Dicts (snapshot ${snapshotShown})`,
    license: HAKKA_DATASET_LICENSE,
    bibType: "misc",
    bibFields: [
      ["author", "{HakkaCL contributors}"],
      ["title", title],
      ["version", snapshot],
      ["year", year],
      ["url", "https://github.com/HakkaCL/Hakka-Historical-Dicts"],
    ],
    bibNote: `${components.length ? `${components.join("; ")}; ` : ""}CC BY 4.0`,
    apa: `HakkaCL contributors. (${year}). ${title} (${descriptor}) [Data set]. GitHub. https://github.com/HakkaCL/Hakka-Historical-Dicts`,
    mla: `HakkaCL contributors. "${title}." ${descriptor}, GitHub, ${year}, https://github.com/HakkaCL/Hakka-Historical-Dicts.`,
    lsa: `HakkaCL contributors. ${year}. ${title} (${descriptor}). https://github.com/HakkaCL/Hakka-Historical-Dicts.`,
    gbt7714: `HakkaCL Contributors. ${title} (${descriptor})[DS/OL]. GitHub, ${year}. https://github.com/HakkaCL/Hakka-Historical-Dicts.`,
  };
}

function mapRawSourceToKey(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (s === "OpenHakka 詞義庫" || s === "OpenHakka") return "openhakka_glossary";
  if (s.includes("梅惠客家話詞表") || s.toLowerCase().includes("zenodo")) {
    return "syndict2026meihui";
  }
  if (s.startsWith("維基詞典")) return "wiktionary_zh";
  if (s.startsWith("Wiktionary")) return "wiktionary_en";
  if (s === "CC-CEDICT") return "cc_cedict";
  if (s.startsWith("客家語維基百科")) return "wikipedia_hak";
  if (s.includes("徐兆泉") || s.includes("臺灣四縣腔‧海陸腔客語辭典")) return "hsu2009tiengong";
  return null;
}

const UPSTREAM_SOURCE_DEFS: Record<string, UpstreamSourceDef> = {
  syndict2026meihui: {
    id: "syndict2026meihui",
    labelZhHant: "梅惠客家話詞表（薪典及貢獻者）",
    labelZhHans: "梅惠客家话词表（薪典及贡献者）",
    labelEn: "Meizhou–Huizhou Hakka Wordlist (SynDict & contributors)",
    license: "CC BY-SA 4.0",
    bibType: "misc",
    bibFields: [
      ["author", "{SynDict and contributors}"],
      ["title", "Meizhou--Huizhou Hakka Wordlist: A Chinese Dialect Vocabulary Dataset"],
      ["year", "2026"],
      ["version", "v2"],
      ["howpublished", "Zenodo"],
      ["doi", "10.5281/zenodo.24754884"],
      ["url", "https://zenodo.org/records/24754884"],
    ],
    bibNote:
      "Copyright 2026 SynDict and contributors. CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)",
    apa: "SynDict and contributors. (2026). Meizhou–Huizhou Hakka Wordlist: A Chinese Dialect Vocabulary Dataset [Data set]. Zenodo. https://doi.org/10.5281/zenodo.24754884",
    mla: 'SynDict and contributors. "Meizhou–Huizhou Hakka Wordlist: A Chinese Dialect Vocabulary Dataset." Zenodo, 2026, https://doi.org/10.5281/zenodo.24754884.',
    lsa: "SynDict and contributors. 2026. Meizhou–Huizhou Hakka Wordlist: A Chinese Dialect Vocabulary Dataset. Zenodo. https://doi.org/10.5281/zenodo.24754884.",
    gbt7714: "薪典及貢獻者 (SynDict and contributors). 梅惠客家話詞表 (Meizhou–Huizhou Hakka Wordlist)[DS/OL]. Zenodo, 2026. https://doi.org/10.5281/zenodo.24754884.",
  },
  wiktionary_zh: {
    id: "wiktionary_zh",
    retrievedOnline: true,
    labelZhHant: "中文維基詞典",
    labelZhHans: "中文维基词典",
    labelEn: "Chinese Wiktionary",
    license: "CC BY-SA 4.0",
    bibType: "misc",
    bibFields: [
      ["author", "{Wiktionary Contributors}"],
      ["title", "Chinese Wiktionary (via kaikki.org wiktextract)"],
      ["url", "https://zh.wiktionary.org/"],
    ],
    bibNote: "CC BY-SA 4.0",
    apa: "Wiktionary contributors. (n.d.). Chinese Wiktionary (via kaikki.org wiktextract). https://zh.wiktionary.org/",
    mla: 'Wiktionary contributors. "Chinese Wiktionary." Wikimedia Foundation (via kaikki.org), https://zh.wiktionary.org/.',
    lsa: "Wiktionary contributors. n.d. Chinese Wiktionary (via kaikki.org wiktextract). https://zh.wiktionary.org/.",
    gbt7714: "Wiktionary Contributors. 中文維基詞典（經由 kaikki.org）[DB/OL]. https://zh.wiktionary.org/.",
  },
  wiktionary_en: {
    id: "wiktionary_en",
    retrievedOnline: true,
    labelZhHant: "英文維基詞典",
    labelZhHans: "英文维基词典",
    labelEn: "English Wiktionary",
    license: "CC BY-SA 4.0",
    bibType: "misc",
    bibFields: [
      ["author", "{Wiktionary Contributors}"],
      ["title", "English Wiktionary (via kaikki.org wiktextract)"],
      ["url", "https://en.wiktionary.org/"],
    ],
    bibNote: "CC BY-SA 4.0",
    apa: "Wiktionary contributors. (n.d.). English Wiktionary (via kaikki.org wiktextract). https://en.wiktionary.org/",
    mla: 'Wiktionary contributors. "English Wiktionary." Wikimedia Foundation (via kaikki.org), https://en.wiktionary.org/.',
    lsa: "Wiktionary contributors. n.d. English Wiktionary (via kaikki.org wiktextract). https://en.wiktionary.org/.",
    gbt7714: "Wiktionary Contributors. English Wiktionary (via kaikki.org)[DB/OL]. https://en.wiktionary.org/.",
  },
  cc_cedict: {
    id: "cc_cedict",
    retrievedOnline: true,
    labelZhHant: "CC-CEDICT（MDBG）",
    labelZhHans: "CC-CEDICT（MDBG）",
    labelEn: "CC-CEDICT (MDBG)",
    license: "CC BY-SA 4.0",
    bibType: "misc",
    bibFields: [
      ["author", "{MDBG and CC-CEDICT Contributors}"],
      ["title", "CC-CEDICT: Chinese--English Dictionary"],
      ["url", "https://www.mdbg.net/chinese/dictionary?page=cc-cedict"],
    ],
    bibNote: "CC BY-SA 4.0",
    apa: "MDBG & CC-CEDICT contributors. (n.d.). CC-CEDICT: Chinese–English dictionary. https://www.mdbg.net/chinese/dictionary?page=cc-cedict",
    mla: 'MDBG and CC-CEDICT contributors. "CC-CEDICT: Chinese–English Dictionary." MDBG, https://www.mdbg.net/chinese/dictionary?page=cc-cedict.',
    lsa: "MDBG & CC-CEDICT contributors. n.d. CC-CEDICT: Chinese–English dictionary. https://www.mdbg.net/chinese/dictionary?page=cc-cedict.",
    gbt7714: "MDBG, CC-CEDICT Contributors. CC-CEDICT: Chinese–English Dictionary[DB/OL]. https://www.mdbg.net/chinese/dictionary?page=cc-cedict.",
  },
  wikipedia_hak: {
    id: "wikipedia_hak",
    retrievedOnline: true,
    labelZhHant: "客家語維基百科",
    labelZhHans: "客家语维基百科",
    labelEn: "Hakka Wikipedia",
    license: "CC BY-SA 4.0",
    bibType: "misc",
    bibFields: [
      ["author", "{Wikipedia Contributors}"],
      ["title", "Hakka Wikipedia (客家語維基百科)"],
      ["url", "https://hak.wikipedia.org/"],
    ],
    bibNote: "CC BY-SA 4.0",
    apa: "Wikipedia contributors. (n.d.). Hakka Wikipedia (客家語維基百科). https://hak.wikipedia.org/",
    mla: 'Wikipedia contributors. "Hakka Wikipedia (客家語維基百科)." Wikimedia Foundation, https://hak.wikipedia.org/.',
    lsa: "Wikipedia contributors. n.d. Hakka Wikipedia (客家語維基百科). https://hak.wikipedia.org/.",
    gbt7714: "Wikipedia Contributors. 客家語維基百科[DB/OL]. https://hak.wikipedia.org/.",
  },
  hkilang_tts: {
    id: "hkilang_tts",
    retrievedOnline: true,
    labelZhHant: "香港本土語言保育協會（HKILANG）",
    labelZhHans: "香港本土语言保育协会（HKILANG）",
    labelEn: "Hong Kong Hakka Lexicon (hkilang/TTS)",
    license: "MIT",
    bibType: "misc",
    bibFields: [
      ["author", "{Association for Conservation of Hong Kong Indigenous Languages}"],
      ["title", "Hong Kong Hakka Pronunciation Lexicon (hkilang/TTS)"],
      ["url", "https://github.com/hkilang/TTS"],
    ],
    bibNote: "MIT License",
    apa: "Association for Conservation of Hong Kong Indigenous Languages. (n.d.). Hong Kong Hakka Pronunciation Lexicon (hkilang/TTS) [Data set]. GitHub. https://github.com/hkilang/TTS",
    mla: 'Association for Conservation of Hong Kong Indigenous Languages. "Hong Kong Hakka Pronunciation Lexicon (hkilang/TTS)." GitHub, https://github.com/hkilang/TTS.',
    lsa: "Association for Conservation of Hong Kong Indigenous Languages. n.d. Hong Kong Hakka Pronunciation Lexicon (hkilang/TTS). https://github.com/hkilang/TTS.",
    gbt7714: "香港本土語言保育協會. Hong Kong Hakka Pronunciation Lexicon (hkilang/TTS)[DS/OL]. GitHub. https://github.com/hkilang/TTS.",
  },
  mcpdict: {
    id: "mcpdict",
    retrievedOnline: true,
    labelZhHant: "MCPDict（漢字音典）",
    labelZhHans: "MCPDict（汉字音典）",
    labelEn: "MCPDict",
    license: "MIT",
    bibType: "misc",
    bibFields: [
      ["author", "{MCPDict Contributors}"],
      ["title", "MCPDict (漢字音典)"],
      ["url", "https://github.com/osfans/MCPDict"],
    ],
    bibNote: "MIT License",
    apa: "MCPDict contributors. (n.d.). MCPDict (漢字音典) [Data set]. GitHub. https://github.com/osfans/MCPDict",
    mla: 'MCPDict contributors. "MCPDict (漢字音典)." GitHub, https://github.com/osfans/MCPDict.',
    lsa: "MCPDict contributors. n.d. MCPDict (漢字音典). https://github.com/osfans/MCPDict.",
    gbt7714: "MCPDict Contributors. 漢字音典 (MCPDict)[DS/OL]. GitHub. https://github.com/osfans/MCPDict.",
  },
  rey1926: {
    id: "rey1926",
    labelZhHant: "雷卻利《客法大辭典》（1926）",
    labelZhHans: "雷却利《客法大辞典》（1926）",
    labelEn: "Rey (1926) Hakka–French Dictionary",
    license: "Public Domain / CC BY 4.0",
    bibType: "book",
    bibFields: [
      ["author", "Rey, Charles"],
      ["title", "Dictionnaire Chinois-Français dialecte Hac-ka, précédé de quelques notions et exercices sur les tons"],
      ["year", "1926"],
      ["publisher", "Imprimerie de la Société des Missions-Étrangères"],
      ["address", "Hong Kong"],
    ],
    bibNote: "Public Domain original; structured edition and Traditional Chinese reference gloss by HakkaCL (CC BY 4.0) via https://github.com/HakkaCL/Hakka-Historical-Dicts",
    apa: "Rey, C. (1926). Dictionnaire Chinois-Français dialecte Hac-ka, précédé de quelques notions et exercices sur les tons. Imprimerie de la Société des Missions-Étrangères. (Structured edition & Traditional Chinese reference gloss: HakkaCL, CC BY 4.0).",
    mla: "Rey, Charles. Dictionnaire Chinois-Français dialecte Hac-ka, précédé de quelques notions et exercices sur les tons. Imprimerie de la Société des Missions-Étrangères, 1926.",
    lsa: "Rey, Charles. 1926. Dictionnaire Chinois-Français dialecte Hac-ka, précédé de quelques notions et exercices sur les tons. Hong Kong: Imprimerie de la Société des Missions-Étrangères.",
    gbt7714: "REY C. Dictionnaire Chinois-Français dialecte Hac-ka, précédé de quelques notions et exercices sur les tons[M]. Hong Kong: Imprimerie de la Société des Missions-Étrangères, 1926.",
  },
  maciver1926: {
    id: "maciver1926",
    labelZhHant: "紀多納、瑪堅繡《客英大辭典》（1926）",
    labelZhHans: "纪多纳、玛坚绣《客英大辞典》（1926）",
    labelEn: "MacIver & MacKenzie (1926) Hakka–English Dictionary",
    license: "Public Domain / CC BY 4.0",
    bibType: "book",
    bibFields: [
      ["author", "MacIver, Donald"],
      ["editor", "MacKenzie, M. C."],
      ["title", "A Chinese-English Dictionary: Hakka-Dialect as Spoken in Kwang-Tung Province"],
      ["year", "1926"],
      ["publisher", "Presbyterian Mission Press"],
      ["address", "Shanghai"],
    ],
    bibNote: "Revised and rearranged by M. C. MacKenzie; Public Domain original; structured edition and Traditional Chinese reference gloss by HakkaCL (CC BY 4.0) via https://github.com/HakkaCL/Hakka-Historical-Dicts",
    apa: "MacIver, D. (1926). A Chinese-English dictionary: Hakka-dialect as spoken in Kwang-Tung province (M. C. MacKenzie, Rev.). Presbyterian Mission Press. (Structured edition & Traditional Chinese reference gloss: HakkaCL, CC BY 4.0).",
    mla: "MacIver, Donald. A Chinese-English Dictionary: Hakka-Dialect as Spoken in Kwang-Tung Province. Revised and rearranged by M. C. MacKenzie, Presbyterian Mission Press, 1926.",
    lsa: "MacIver, Donald. 1926. A Chinese-English Dictionary: Hakka-Dialect as Spoken in Kwang-Tung Province. Revised and rearranged by M. C. MacKenzie. Shanghai: Presbyterian Mission Press.",
    gbt7714: "MACIVER D. A Chinese-English Dictionary: Hakka-Dialect as Spoken in Kwang-Tung Province[M]. MACKENZIE M C, rev. Shanghai: Presbyterian Mission Press, 1926.",
  },
  schaank1897: {
    id: "schaank1897",
    labelZhHant: "Schaank《陸豐方言》（1897）",
    labelZhHans: "Schaank《陆丰方言》（1897）",
    labelEn: "Schaank (1897) Het Loeh-Foeng-Dialect",
    license: "Public Domain",
    bibType: "book",
    bibFields: [
      ["author", "Schaank, Simon Hartwich"],
      ["title", "Het Loeh-Foeng-Dialect"],
      ["year", "1897"],
      ["publisher", "E. J. Brill"],
      ["address", "Leiden"],
    ],
    bibNote: "Public Domain",
    apa: "Schaank, S. H. (1897). Het Loeh-Foeng-Dialect. E. J. Brill.",
    mla: "Schaank, Simon Hartwich. Het Loeh-Foeng-Dialect. E. J. Brill, 1897.",
    lsa: "Schaank, Simon Hartwich. 1897. Het Loeh-Foeng-Dialect. Leiden: E. J. Brill.",
    gbt7714: "SCHAANK S H. Het Loeh-Foeng-Dialect[M]. Leiden: E. J. Brill, 1897.",
  },
  moe_taiwan_hakka: {
    id: "moe_taiwan_hakka",
    retrievedOnline: true,
    labelZhHant: "臺灣教育部《臺灣客語辭典》",
    labelZhHans: "台湾教育部《台湾客语辞典》",
    labelEn: "Taiwan MOE Hakka Dictionary",
    license: "CC BY-ND 3.0 TW",
    bibType: "misc",
    bibFields: [
      ["author", "{Taiwan Ministry of Education}"],
      ["title", "Dictionary of Frequently-Used Taiwan Hakka (臺灣客語辭典)"],
      ["url", "https://hakkadict.moe.edu.tw/"],
    ],
    bibNote: "CC BY-ND 3.0 TW; data mirror via g0v/moedict-data-hakka",
    apa: "Taiwan Ministry of Education. (n.d.). Dictionary of frequently-used Taiwan Hakka (臺灣客語辭典). https://hakkadict.moe.edu.tw/",
    mla: "Taiwan Ministry of Education. Dictionary of Frequently-Used Taiwan Hakka (臺灣客語辭典). https://hakkadict.moe.edu.tw/.",
    lsa: "Taiwan Ministry of Education. n.d. Dictionary of Frequently-Used Taiwan Hakka (臺灣客語辭典). https://hakkadict.moe.edu.tw/.",
    gbt7714: "臺灣教育部. 臺灣客語辭典[DB/OL]. https://hakkadict.moe.edu.tw/.",
  },
  hakka_cert_115: {
    id: "hakka_cert_115",
    labelZhHant: "客委會《115 年度客語能力認證基本詞彙》",
    labelZhHans: "客委会《115 年度客语能力认证基本词汇》",
    labelEn: "Hakka Affairs Council Certification Vocabulary (2026)",
    license: "CC BY-NC-ND 3.0 TW",
    bibType: "misc",
    bibFields: [
      ["author", "{Hakka Affairs Council (Taiwan)}"],
      ["title", "Hakka Proficiency Certification Basic Vocabulary (115年度客語能力認證基本詞彙)"],
      ["year", "2026"],
      ["url", "https://elearning.hakka.gov.tw/hakka/download-files"],
    ],
    bibNote: "CC BY-NC-ND 3.0 TW (non-commercial only)",
    apa: "Hakka Affairs Council (Taiwan). (2026). Hakka proficiency certification basic vocabulary (115年度客語能力認證基本詞彙) [Data set]. https://elearning.hakka.gov.tw/hakka/download-files",
    mla: 'Hakka Affairs Council (Taiwan). "Hakka Proficiency Certification Basic Vocabulary (115年度客語能力認證基本詞彙)." 2026, https://elearning.hakka.gov.tw/hakka/download-files.',
    lsa: "Hakka Affairs Council (Taiwan). 2026. Hakka proficiency certification basic vocabulary (115年度客語能力認證基本詞彙). https://elearning.hakka.gov.tw/hakka/download-files.",
    gbt7714: "臺灣客家委員會. 115年度客語能力認證基本詞彙[DS/OL]. 2026. https://elearning.hakka.gov.tw/hakka/download-files.",
  },
  hsu2009tiengong: {
    id: "hsu2009tiengong",
    labelZhHant: "臺灣四縣腔‧海陸腔客家話辭典（徐兆泉，2009）",
    labelZhHans: "台湾四县腔‧海陆腔客家话辞典（徐兆泉，2009）",
    labelEn: "Dictionary of Taiwan Sixian and Hailu Hakka (Hsu, 2009)",
    license: "CC BY-SA 4.0",
    bibType: "book",
    bibFields: [
      ["author", "Hsu, Chiu-Chuan (徐兆泉)"],
      ["title", "臺灣四縣腔‧海陸腔客家話辭典 (Dictionary of Taiwan Sixian and Hailu Hakka)"],
      ["year", "2009"],
      ["publisher", "SMC Publishing (南天書局)"],
      ["address", "Taipei"],
      ["isbn", "978-957-638-715-9"],
      ["url", "https://github.com/Taiwanese-Corpus/moedict-data-tiengong"],
    ],
    bibNote:
      "Released under CC BY-SA 4.0 by the author on 2015-10-03 (12th Moedict Hackathon); digital conversion by Audrey Tang (CC0), commit 52a8160",
    apa: "Hsu, C.-C. (徐兆泉). (2009). 臺灣四縣腔‧海陸腔客家話辭典 [Dictionary of Taiwan Sixian and Hailu Hakka]. SMC Publishing (南天書局). ISBN 978-957-638-715-9. (CC BY-SA 4.0 release via Taiwanese-Corpus/moedict-data-tiengong, commit 52a8160: https://github.com/Taiwanese-Corpus/moedict-data-tiengong)",
    mla: "Hsu, Chiu-Chuan (徐兆泉). 臺灣四縣腔‧海陸腔客家話辭典 [Dictionary of Taiwan Sixian and Hailu Hakka]. SMC Publishing (南天書局), 2009. ISBN 978-957-638-715-9. CC BY-SA 4.0 via Taiwanese-Corpus/moedict-data-tiengong (commit 52a8160), https://github.com/Taiwanese-Corpus/moedict-data-tiengong.",
    lsa: "Hsu, Chiu-Chuan (徐兆泉). 2009. 臺灣四縣腔‧海陸腔客家話辭典 [Dictionary of Taiwan Sixian and Hailu Hakka]. Taipei: SMC Publishing (南天書局). ISBN 978-957-638-715-9. (CC BY-SA 4.0 via https://github.com/Taiwanese-Corpus/moedict-data-tiengong, commit 52a8160).",
    gbt7714: "徐兆泉. 臺灣四縣腔‧海陸腔客家話辭典[M]. 臺北: 南天書局, 2009. ISBN 978-957-638-715-9. (2015-10-03 以 CC BY-SA 4.0 釋出；數位轉換：唐鳳 CC0，Taiwanese-Corpus/moedict-data-tiengong commit 52a8160).",
  },
};

function collectUpstreamDefs(
  sources: EntryCitationSources,
  releases: Required<CitationReleases>,
): UpstreamSourceDef[] {
  const seen = new Set<string>();
  const out: UpstreamSourceDef[] = [];
  const defs: Record<string, UpstreamSourceDef> = {
    ...UPSTREAM_SOURCE_DEFS,
    to_hakka: makeToHakkaDef(releases.toHakka),
    hakkacl_char_tables: makeCharTablesDef(releases.charTables),
    hakkacl_word_tables: makeWordTablesDef(releases.wordTables),
    openhakka_glossary: makeGlossaryDef(releases.glossary),
    hakkacl_cldf: makeCldfDef(releases.cldf),
  };
  const push = (id: string | null) => {
    if (!id || seen.has(id)) return;
    const def = defs[id];
    if (!def) return;
    seen.add(id);
    out.push(def);
  };

  if (sources.usesToHakka) push("to_hakka");
  if (sources.usesCharTables) push("hakkacl_char_tables");
  if (sources.usesWordTables) push("hakkacl_word_tables");
  for (const sourceId of sources.provenanceSources ?? []) {
    push(
      sourceId === "openhakka_core_glossary" || sourceId === "openhakka_pan_glossary"
        ? "openhakka_glossary"
        : sourceId,
    );
  }
  for (const raw of sources.glossSources ?? []) {
    push(mapRawSourceToKey(raw));
  }
  for (const raw of sources.exampleSources ?? []) {
    push(mapRawSourceToKey(raw));
  }
  if (sources.hasHkilang) push("hkilang_tts");
  if (sources.hasCldf) push("hakkacl_cldf");
  if (sources.hasMcpdict) push("mcpdict");
  const histSources = Array.from(new Set(sources.histLexSources ?? []));
  if (histSources.length > 0) {
    const dataset = makeHistDictsDef(releases, histSources);
    seen.add(dataset.id);
    out.push(dataset);
    for (const hist of histSources) {
      push(hist);
    }
  }
  if (sources.hasMoe) push("moe_taiwan_hakka");
  if (sources.hasHakkaCert) push("hakka_cert_115");

  return out;
}

function formatUpstreamItem(
  def: UpstreamSourceDef,
  format: CitationFormat,
  accessed: AccessDateParts,
  viaUrl?: string,
): CitationItem {
  let text: string;
  if (format === "bibtex") {
    const bibFields: Array<[string, string]> = def.retrievedOnline
      ? [...def.bibFields, ["urldate", accessed.iso]]
      : def.bibFields;
    text = formatBibEntry(
      def.bibType,
      def.id,
      bibFields,
      viaUrl ? `${def.bibNote}; accessed verbatim via OpenHakka (${viaUrl})` : def.bibNote,
    );
  } else if (format === "apa") {
    const base = def.retrievedOnline ? apaWithRetrieval(def.apa, accessed) : def.apa;
    text = viaUrl ? `${base} (Accessed verbatim via OpenHakka: ${viaUrl})` : base;
  } else if (format === "mla") {
    const base = def.retrievedOnline ? mlaWithAccessDate(def.mla, accessed) : def.mla;
    text = viaUrl ? `${base} Accessed verbatim via OpenHakka, ${viaUrl}.` : base;
  } else if (format === "lsa") {
    const base = def.retrievedOnline ? lsaWithAccessDate(def.lsa, accessed) : def.lsa;
    text = viaUrl ? `${base} Accessed verbatim via OpenHakka: ${viaUrl}.` : base;
  } else {
    const base = def.retrievedOnline ? gbt7714WithAccessDate(def.gbt7714, accessed) : def.gbt7714;
    text = viaUrl ? `${base} (經由 OpenHakka 原文檢視: ${viaUrl})` : base;
  }
  return {
    id: def.id,
    labelZhHant: def.labelZhHant,
    labelZhHans: def.labelZhHans,
    labelEn: def.labelEn,
    license: def.license,
    text,
  };
}

const HAKKACL_DATASET_IDS = new Set([
  "openhakka_glossary",
  "to_hakka",
  "hakkacl_char_tables",
  "hakkacl_word_tables",
  "hakkacl_cldf",
  "hakkacl_hist_dicts",
]);

function formatOpenHakkaEntryItem(
  key: string,
  title: string,
  year: string,
  url: string,
  format: CitationFormat,
  upstreamDefs: UpstreamSourceDef[],
  accessed: AccessDateParts,
): CitationItem {
  let text: string;
  const hakkaclDefs = upstreamDefs.filter((def) => HAKKACL_DATASET_IDS.has(def.id));
  const thirdPartyDefs = upstreamDefs.filter((def) => !HAKKACL_DATASET_IDS.has(def.id));
  const summarize = (defs: UpstreamSourceDef[]) =>
    defs.map((def) => `${def.labelEn.replace(/&/g, "and")} — ${def.license}`).join("; ");
  const attributionParts = [
    "OpenHakka website and original editorial compilation (excluding third-party content): CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)",
  ];
  if (hakkaclDefs.length > 0) {
    attributionParts.push(
      `HakkaCL standalone datasets used on this page: ${summarize(hakkaclDefs)}`,
    );
  }
  if (thirdPartyDefs.length > 0) {
    attributionParts.push(
      `OpenHakka does not claim authorship of third-party definitions or other third-party material. This page contains material from: ${summarize(thirdPartyDefs)}. Third-party material and separately licensed verbatim sections retain their own licenses and are not covered by the OpenHakka license notices above`,
    );
  }
  const note = `${attributionParts.join("; ")}. Full attribution: https://openhakka.com/about#sources.`;
  const bibtexNote = note.replace(/([&%$#_{}~^\\])/g, "\\$1");
  if (format === "bibtex") {
    text = formatBibEntry(
      "misc",
      key,
      [
        ["author", "{OpenHakka / HakkaCL contributors}"],
        ["title", `${title} — OpenHakka Dictionary`],
        ["year", year],
        ["url", url],
        ["urldate", accessed.iso],
      ],
      bibtexNote,
    );
  } else if (format === "apa") {
    text = `OpenHakka / HakkaCL contributors. (${year}). ${title}. OpenHakka Dictionary. Retrieved ${accessed.apa}, from ${url}`;
  } else if (format === "mla") {
    text = `OpenHakka / HakkaCL contributors. "${title}." OpenHakka Dictionary, ${year}, ${url}. Accessed ${accessed.mla}.`;
  } else if (format === "lsa") {
    text = `OpenHakka / HakkaCL contributors. ${year}. ${title}. OpenHakka Dictionary. ${url} (accessed ${accessed.lsa}).`;
  } else {
    text = `OpenHakka / HakkaCL Contributors. ${title} — OpenHakka Dictionary[DB/OL]. ${year}[${accessed.iso}]. ${url}.`;
  }
  if (format !== "bibtex") {
    text = `${text} ${note}`;
  }
  return {
    id: key,
    labelZhHant: "OpenHakka Dictionary — 網站與編纂",
    labelZhHans: "OpenHakka Dictionary — 网站与编纂",
    labelEn: "OpenHakka Dictionary — website & editorial compilation",
    license: "CC BY-SA 4.0 (compilation)",
    text,
  };
}

export function buildEntryCitations(opts: EntryCitationOpts, format: CitationFormat): CitationItem[] {
  const year = (opts.builtAt || "2026").slice(0, 4);
  const accessed = formatAccessDate(opts.accessedAt);
  const releases = resolveCitationReleases(opts.releases);
  const url = `https://openhakka.com${opts.path.startsWith("/") ? opts.path : `/${opts.path}`}`;
  const upstreamDefs = opts.sources ? collectUpstreamDefs(opts.sources, releases) : [];

  if (opts.sources?.hasCoreRecord === false && upstreamDefs.length > 0) {
    return upstreamDefs.map((def) => formatUpstreamItem(def, format, accessed, url));
  }

  const primary = formatOpenHakkaEntryItem(
    opts.key,
    opts.title,
    year,
    url,
    format,
    upstreamDefs,
    accessed,
  );
  return [primary, ...upstreamDefs.map((def) => formatUpstreamItem(def, format, accessed))];
}

export function formatEntryCitationText(opts: EntryCitationOpts, format: CitationFormat): string {
  return buildEntryCitations(opts, format)
    .map((item) => item.text)
    .join("\n\n");
}

export function buildEntryBibtex(opts: EntryCitationOpts): string {
  return formatEntryCitationText(opts, "bibtex");
}

export function buildGlossaryCitation(
  format: CitationFormat,
  release: string = DEFAULT_CITATION_RELEASES.glossary,
): string {
  return formatUpstreamItem(makeGlossaryDef(release), format, formatAccessDate()).text;
}

export function buildSiteCitation(
  format: CitationFormat,
  version: string,
  builtAt?: string,
  accessedAt?: string | Date,
): string {
  const year = (builtAt || "2026").slice(0, 4);
  const accessed = formatAccessDate(accessedAt);
  if (format === "bibtex") {
    return formatBibEntry(
      "misc",
      `openhakka${year}`,
      [
        ["author", "{HakkaCL}"],
        ["title", "OpenHakka Dictionary"],
        ["version", version],
        ["year", year],
        ["url", "https://openhakka.com"],
        ["urldate", accessed.iso],
      ],
      "Code: MIT; compiled website dataset: CC BY-SA 4.0; standalone OpenHakka Glossary (HakkaCL/OpenHakka-Glossary) is cited separately under CC BY 4.0; third-party definitions and isolated reference editions retain their own licenses",
    );
  }
  if (format === "apa") {
    return `HakkaCL. (${year}). OpenHakka Dictionary (Version ${version}) [Digital dictionary]. Retrieved ${accessed.apa}, from https://openhakka.com`;
  }
  if (format === "mla") {
    return `HakkaCL. OpenHakka Dictionary. Version ${version}, ${year}, https://openhakka.com. Accessed ${accessed.mla}.`;
  }
  if (format === "lsa") {
    return `HakkaCL. ${year}. OpenHakka Dictionary (version ${version}). https://openhakka.com (accessed ${accessed.lsa}).`;
  }
  return `HakkaCL. OpenHakka Dictionary (Version ${version})[DB/OL]. ${year}[${accessed.iso}]. https://openhakka.com.`;
}
