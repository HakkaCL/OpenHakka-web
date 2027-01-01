import sourceRegistry from "../../data/sources.json";
import type { SourceId } from "../types";

export interface SourceMetadata {
  title: string;
  author: string;
  license: string;
  licenseUrl: string;
  url: string;
  version: string;
  note?: string;
}

export interface SourceInfoSelection {
  sources: SourceId[];
  /** Localized field label, for example 釋義, 例句, or 普通話對應. */
  context: string;
}

const SOURCE_METADATA = sourceRegistry.sources as Record<SourceId, SourceMetadata>;

const OPENHAKKA_OWNED_SOURCE_IDS: ReadonlySet<SourceId> = new Set<SourceId>([
  "openhakka_core_glossary",
  "openhakka_pan_glossary",
  "to_hakka",
  "hakkacl_char_tables",
  "hakkacl_word_tables",
  "hakkacl_cldf",
  "hakkacl_hist_dicts",
]);

/**
 * Character records still expose legacy display labels (`zs`/`es`) rather
 * than canonical provenance. Map the known labels here before showing source UI.
 */
const LEGACY_SOURCE_LABELS: Readonly<Record<string, SourceId>> = {
  "OpenHakka 詞義庫": "openhakka_core_glossary",
  OpenHakka: "openhakka_core_glossary",
  "梅惠客家話詞表": "syndict2026meihui",
  "梅惠客家話詞表（薪典及貢獻者）": "syndict2026meihui",
  "梅惠客家话词表（薪典及贡献者）": "syndict2026meihui",
  "維基詞典（中文）": "wiktionary_zh",
  "維基詞典（客語）": "wiktionary_zh",
  "Wiktionary (Chinese)": "wiktionary_en",
  "Wiktionary (Hakka)": "wiktionary_en",
  Wiktionary: "wiktionary_en",
  "CC-CEDICT": "cc_cedict",
  "客家語維基百科": "wikipedia_hak",
};

export function getSourceMetadata(sourceId: SourceId): SourceMetadata {
  return SOURCE_METADATA[sourceId];
}

export function isOwnSource(sourceId: SourceId): boolean {
  return OPENHAKKA_OWNED_SOURCE_IDS.has(sourceId);
}

export function isThirdPartySource(sourceId: SourceId): boolean {
  return !isOwnSource(sourceId);
}

export function hasThirdPartySources(sources: readonly SourceId[]): boolean {
  return sources.some(isThirdPartySource);
}

export function uniqueSources(sources: readonly SourceId[]): SourceId[] {
  return Array.from(new Set(sources));
}

export function sourceIdFromLegacyLabel(raw: string): SourceId | null {
  return LEGACY_SOURCE_LABELS[raw.trim()] ?? null;
}
