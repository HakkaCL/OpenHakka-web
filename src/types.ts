import sourceRegistry from "../data/sources.json";

export type QualityGrade = "A" | "B" | "C" | "U";

/** Stable source identifier; every value resolves to an entry in data/sources.json. */
export type SourceId = keyof typeof sourceRegistry.sources;

/** A content value whose sources are preserved when values from multiple sources are merged. */
export interface SourcedValue<T> {
  value: T;
  sources: SourceId[];
}

export type NotationMode =
  | "hpp"
  | "hpp_diacritic"
  | "toneless"
  | "ipa"
  | "ipa_narrow"
  | "ipa_value"
  | "ipa_chao"
  | "gd"
  | "hkilang"
  | "hkilang_numeric";

export type Locale = "zh-Hant" | "zh-Hans" | "en";

export type ThemeMode = "system" | "light" | "dark";

export interface DialectMeta {
  slug: string;
  name: string;
  nameEn: string;
  cldfId: string;
  toneValues: Record<string, string>;
  note: string;
  noteEn: string;
  isFieldwork: boolean;
  hasSandhi: boolean;
  charCount: number;
  wordCount: number;
}

export interface CldfVarietyMeta {
  id: string;
  name: string;
  subgroup: string;
  loc: string;
  tier: string;
  lat: number | null;
  lng: number | null;
  year: number | null;
  isHist: boolean;
  isShe: boolean;
  toneValues?: Record<string, string>;
}

export interface FeaturedWordPreview {
  w: string;
  p: string;
  zh: string;
  en: string;
}

export interface FeaturedCharPreview {
  c: string;
  r?: Record<string, string[]>;
  mc?: string;
}

export interface RecommendPool {
  words: string[];
  chars: string[];
  mandarin: [string, string][];
  english: string[];
  pinyin: string[];
}

export interface Manifest {
  version: string;
  builtAt: string;
  /** Version of the WordRecord provenance schema emitted by the build. */
  provenanceSchemaVersion?: number;
  cldfRelease?: string;
  toHakkaRelease?: string;
  charTablesRelease?: string;
  wordTablesRelease?: string;
  glossaryRelease?: string;
  histDictsRelease?: string;
  histDictsVersions?: Record<string, string>;
  tiengongCommit?: string;
  counts: {
    words: number;
    searchHot?: number;
    searchCore: number;
    searchExtended: number;
    chars: number;
    cldfVarieties: number;
    cldfForms: number;
    synsets: number;
    kwicWords: number;
    grades: Record<string, number>;
    blankMultiDialect: number;
    moeNdEntries?: number;
    moeNdWordMatches?: number;
    moeNdCharMatches?: number;
    hakkaCertNcndEntries?: number;
    hakkaCertNcndWordMatches?: number;
    hakkaCertNcndCharMatches?: number;
    histLexEntries?: number;
    histLexWordMatches?: number;
    histLexCharMatches?: number;
    zenodoEntries?: number;
    tiengongEntries?: number;
    tiengongWordMatches?: number;
    tiengongCharMatches?: number;
  };
  dialects: DialectMeta[];
  cldfVarieties: CldfVarietyMeta[];
  featuredWords: string[];
  featuredChars: string[];
  featuredWordItems?: FeaturedWordPreview[];
  featuredCharItems?: FeaturedCharPreview[];
  recommendPool?: RecommendPool;
  simpTradCount: number;
}

export interface CharRecord {
  mc?: string;
  mp?: [string, string, string, string, string, string];
  /** 反切 for the primary Guangyun position */
  mcf?: string;
  /** Additional Guangyun positions and their 反切 (primary excluded) */
  mce?: [string, string][];
  r?: Record<string, string[]>;
  /** Per-dialect Guangyun position aligned to each reading in `r` */
  rmc?: Record<string, string[]>;
  s?: string;
  /** Preferred Traditional form (first item of `ts` when `ts` is present) */
  t?: string;
  /** All canonical Traditional candidates for a one-to-many Simplified char */
  ts?: string[];
  /** Orthographic variants (異體 / 異形) from the build-time relation graph */
  v?: string[];
  g?: QualityGrade;
  zh?: string;
  /** Upstream source tag for `zh` when not Grade A (e.g. 維基詞典（客語） / 維基詞典（中文）) */
  zs?: string;
  en?: string;
  /** Upstream source tag for `en` when not Grade A (e.g. Wiktionary (Hakka) / CC-CEDICT / Wiktionary (Chinese)) */
  es?: string;
  pos?: string;
  reg?: string;
  /** Multi-sense curated OpenHakka glossary definitions (when a single char has >1 Grade A sense) */
  gl?: Array<{
    sourceId?: SourceId;
    zh?: string;
    en?: string;
    pos?: string;
    reg?: string;
    note?: string;
    lang?: "hak";
  }>;
  ex?: { hak: string; zh?: string; en?: string };
  cw?: string[];
  /** Repositories contributing the displayed compound words: "to-hakka" / "word". */
  cwsrc?: string[];
  /** Per-dialect pipe-separated syllable of this char inside each `cw` compound (polyphonic chars only) */
  cws?: Record<string, string>;
  /** Canonical data-source attribution for the generated character record. */
  provenance: CharProvenance;
}

export interface CharProvenance {
  /** Source for each dialect's readings in `r`, keyed by dialect slug. */
  readings?: Record<string, SourceId>;
  /** Source for the Guangyun fields `mc`/`mp`/`mcf`/`mce`. */
  guangyun?: SourceId;
  /** Canonical sources for the displayed gloss text. */
  zh?: SourceId;
  en?: SourceId;
  /** Canonical source for the `ex` example, when present. */
  ex?: SourceId;
}

export interface WordDialectReading {
  p: string;
  t: string;
  s: string;
  /** Dataset that supplied this reading and its source label `s`. */
  sourceId: SourceId;
  n?: string;
}

export interface GlossSource {
  grade: "A" | "B" | "C";
  src: string;
  license: string;
  lang?: "hak";
  zh?: string;
  en?: string;
  pos?: string;
  reg?: string;
  note?: string;
  py?: string;
  via?: string;
}

/** A WordRecord gloss with canonical dataset provenance; `src` and `license` are display snapshots. */
export interface WordGlossSource extends GlossSource {
  sourceId: SourceId;
}

export interface WordExample {
  hak: string;
  hakS?: string;
  zh?: string;
  en?: string;
  src: string;
  /** Canonical dataset source; `src` is the display snapshot. */
  sourceId: SourceId;
}

export interface WordProvenance {
  /** Datasets that supplied the headword to the word index. */
  headword: SourceId[];
  /** Dataset that supplied the selected reference reading `p`. */
  referenceReading?: SourceId;
  /** Dataset that supplied `cid`. */
  conceptId?: SourceId;
}

export interface WordRecord {
  w: string;
  s: string;
  g: QualityGrade;
  p: string;
  ps?: string;
  d: Record<string, WordDialectReading[]>;
  gl?: WordGlossSource[];
  /** Mandarin equivalents; equal values from multiple sources are merged with their source list. */
  md?: Array<SourcedValue<string>>;
  cid?: string;
  var?: string[];
  /** Synonym-group members; equal values from multiple sources are merged with their source list. */
  syn?: Array<SourcedValue<string>>;
  ex?: WordExample[];
  provenance: WordProvenance;
}

/**
 * Compact search row tuple from search_core.json / search_extended.json:
 * [headword, simp, primaryHpp, toneless, dialectMask, grade, zhSnippet, enSnippet, mandarinPipe, altHppPipe?]
 */
export type SearchRow = [
  string,
  string,
  string,
  string,
  number,
  QualityGrade,
  string,
  string,
  string,
  string?,
];

export interface ReadingSense {
  /** Original source-language gloss, when the source supplies one. */
  g?: string;
  /** Source-structured Chinese reference gloss, when distinct from `g`. */
  gZh?: string;
  /** English gloss supplied by the source, never an inferred translation. */
  en?: string;
  source: string;
  ref?: string;
  license?: string;
}

export type ReadingUsageKind =
  | "literary"
  | "colloquial"
  | "base"
  | "alternate"
  | "special";

export interface ReadingUsageLabel {
  kind: ReadingUsageKind;
  /** The source's literal marker, e.g. 文/白/本讀/口語/又讀. */
  raw: string;
  source: string;
  ref?: string;
  license?: string;
}

/**
 * One pronunciation record for a character in one variety. `id` is the
 * upstream CLDF form ID and is the stable identity used across table, map,
 * annotations, and future sense bindings.
 */
export interface CldfReading {
  id: string;
  varietyId: string;
  value: string;
  form: string;
  mc: string;
  toneClass: string;
  toneContour: string;
  source: string;
  license: string;
  /**
   * Optional. Populate only from a license-compatible source that identifies
   * this exact variety and reading. None of the current verbatim MOE or
   * certification sources may be merged here.
   */
  senses?: ReadingSense[];
  /** Optional. Same provenance rule as `senses`. */
  usageLabels?: ReadingUsageLabel[];
}

export interface AnnotatorLexicon {
  dialect: string;
  name: string;
  toneValues: Record<string, string>;
  chars: Record<string, string[]>;
  charTags: Record<string, string>;
  words: Record<string, string[]>;
  weights: Record<string, number>;
  simpTrad: Record<string, string>;
}

export interface ReviewItem {
  w: string;
  pts: number;
  p: string;
  d: Record<string, string>;
}

export interface ReviewQueueData {
  totalBlankMultiDialect: number;
  shown: number;
  items: ReviewItem[];
}

export interface MoeDefinition {
  type?: string;
  def: string;
  example?: string[];
}

export interface MoeHeteronym {
  audio_id?: string;
  pinyin?: string;
  definitions?: MoeDefinition[];
  synonyms?: string;
  antonyms?: string;
}

export interface MoeEntry {
  title: string;
  heteronyms: MoeHeteronym[];
}

export interface HakkaCertDialectRow {
  d: string;
  hw: string;
  py: string;
  g?: string;
  e?: string;
  gx?: string;
  tr?: string;
  nt?: string;
  pos?: string[];
  cat?: string;
}

export interface HakkaCertGroup {
  lv: string;
  no: string;
  rows: HakkaCertDialectRow[];
}

export interface HakkaCertEntry {
  title: string;
  items: HakkaCertGroup[];
}

export type HistLexSourceId = "rey1926" | "maciver1926" | "schaank1897";

export interface HistLexSubentry {
  h: string;
  r: string;
  hpp?: string;
  g: string;
  gZh?: string;
  dmg?: boolean;
  c?: string[];
}

export interface HistLexSense {
  r: string;
  hpp?: string;
  g: string;
  gZh?: string;
  dmg?: boolean;
  l: "fr" | "en";
  p?: number | null;
  xr?: string[];
  ex?: HistLexSubentry[];
  litEx?: HistLexSubentry[];
  litCount?: number;
}

export interface HistLexSourceBlock {
  src: HistLexSourceId;
  senses: HistLexSense[];
}

export interface HistLexEntry {
  title: string;
  sources: HistLexSourceBlock[];
}
