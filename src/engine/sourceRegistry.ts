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
