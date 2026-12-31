import type { CldfReading, Locale } from "../types";
import { classifyFormBucket, type MapColorMode } from "./mapGrouping";

export type DisplayReading = CldfReading & { display: string };

export interface ReadingFilter {
  mc: string | null;
  bucket: string | null;
  colorMode: MapColorMode;
  locale: Locale;
}

export function readingBucket(
  reading: Pick<CldfReading, "value" | "form"> & { display?: string },
  colorMode: MapColorMode,
  locale: Locale,
): string {
  return classifyFormBucket(
    reading.value,
    reading.form,
    colorMode,
    locale,
    reading.display ?? reading.value,
  );
}

/**
 * The single definition of a form-level filter. A reading must satisfy every
 * active condition; a point/row matches only when at least one of its readings
 * satisfies all of them.
 */
export function readingMatchesFilter(reading: DisplayReading, filter: ReadingFilter): boolean {
  if (filter.mc && reading.mc !== filter.mc) return false;
  if (filter.bucket !== null && readingBucket(reading, filter.colorMode, filter.locale) !== filter.bucket) {
    return false;
  }
  return true;
}

export function hasReadingFilter(filter: ReadingFilter): boolean {
  return Boolean(filter.mc) || filter.bucket !== null;
}
