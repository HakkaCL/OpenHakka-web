import type { CharRecord, SearchRow } from "../types";
import {
  SearchIndex,
  type MatchKind,
  type SearchFilters,
  type SearchResultItem,
} from "./searchIndex";

export type { MatchKind, SearchFilters, SearchResultItem };

interface CachedIndex {
  ext: SearchRow[] | null;
  cc: Record<string, CharRecord>;
  st: Record<string, string>;
  index: SearchIndex;
}

const indexCache = new WeakMap<SearchRow[], CachedIndex>();

function getOrBuildIndex(
  searchCore: SearchRow[],
  searchExtended: SearchRow[] | null,
  coreChars: Record<string, CharRecord>,
  simpTrad: Record<string, string>,
): SearchIndex {
  const existing = indexCache.get(searchCore);
  if (
    existing &&
    existing.ext === searchExtended &&
    existing.cc === coreChars &&
    existing.st === simpTrad
  ) {
    return existing.index;
  }

  let index: SearchIndex;
  if (existing && existing.ext === null && searchExtended !== null) {
    index = existing.index;
    index.appendRows(searchExtended);
    if (existing.cc !== coreChars || existing.st !== simpTrad) {
      index.setCoreChars(coreChars, simpTrad);
    }
  } else {
    index = new SearchIndex();
    index.setCoreChars(coreChars, simpTrad);
    index.appendRows(searchCore);
    if (searchExtended) {
      index.appendRows(searchExtended);
    }
  }

  indexCache.set(searchCore, { ext: searchExtended, cc: coreChars, st: simpTrad, index });
  return index;
}

export function runUnifiedSearch(
  rawQuery: string,
  searchCore: SearchRow[],
  searchExtended: SearchRow[] | null,
  coreChars: Record<string, CharRecord>,
  simpTrad: Record<string, string>,
  filters: SearchFilters = {},
): SearchResultItem[] {
  const index = getOrBuildIndex(searchCore, searchExtended, coreChars, simpTrad);
  return index.search(rawQuery, filters);
}
