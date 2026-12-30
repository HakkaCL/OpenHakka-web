import { useState } from "react";
import type { HakkaCertEntry, NotationMode } from "../types";
import { formatHakkaCertReading } from "../engine/phonology";

interface Props {
  entry: HakkaCertEntry;
  navigate: (path: string) => void;
  notation: NotationMode;
  nlFuzzy: boolean;
  showHeading?: boolean;
  requestedHeadword?: string;
}

const CERT_EXAMPLE_RE = /(?:\r?\n\s*|\s+)例如[：:]\s*/;

/**
 * Pure visual splitter for 9-col 中高級 `華語詞義/例句` cells that contain an explicit `例如：` marker.
 * Leaves `例「...」`, `如「...」`, and plain glosses 100% untouched — zero text mutation.
 */
export function splitCertGlossExample(raw: string): { gloss: string; example: string } {
  const m = CERT_EXAMPLE_RE.exec(raw);
  if (!m) {
    return { gloss: raw, example: "" };
  }
  return {
    gloss: raw.slice(0, m.index),
    example: raw.slice(m.index + m[0].length),
  };
}

export function HakkaCertVerbatimSection({
  entry,
  navigate,
  notation,
  nlFuzzy,
  showHeading = false,
  requestedHeadword,
}: Props) {
  const [activeDialect, setActiveDialect] = useState<string | null>(null);
  const elearningUrl = `https://elearning.hakka.gov.tw/hakka/dictionary?keyword=${encodeURIComponent(entry.title)}&mode=all`;

  return (
    <div id="hakka-cert" lang="zh-Hant" className="scroll-mt-24 space-y-4">
      {showHeading && (
        <h2 className="border-b border-paper-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
          客語能力認證基本詞彙
        </h2>
      )}

      <div className="space-y-5">
        {entry.items.map((group, gIdx) => {
          const activeRow =
            (activeDialect ? group.rows.find((r) => r.d === activeDialect) : undefined) ??
            group.rows[0];
          const gxParts = activeRow.gx ? splitCertGlossExample(activeRow.gx) : null;
          const glossText = activeRow.g ?? gxParts?.gloss ?? "";
          const exampleText = activeRow.e ?? gxParts?.example ?? "";

          return (
            <div
              key={`${group.lv}-${group.no}-${gIdx}`}
              className="grid grid-cols-[26px_1fr] gap-2"
            >
              <span className="font-mono text-sm font-semibold leading-relaxed text-ink-muted">
                {gIdx + 1}.
              </span>
              <div className="space-y-2.5">
                {/* Clickable 5-dialect verbatim reading strip */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  {group.rows.map((row) => {
                    const selected = row.d === activeRow.d;
                    return (
                      <button
                        key={`${group.lv}-${group.no}-${row.d}`}
                        type="button"
                        onClick={() => setActiveDialect(row.d)}
                        className="inline-flex items-center gap-1.5 text-left transition-opacity hover:opacity-80"
                        title={`${row.hw} · ${row.py}`}
                      >
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium leading-none ${
                            selected
                              ? "bg-seal text-white"
                              : "bg-paper-warm text-ink-secondary"
                          }`}
                        >
                          {row.d}
                        </span>
                        <span
                          className={`font-ipa text-[14px] ${
                            selected ? "font-semibold text-seal" : "text-ink"
                          }`}
                        >
                          {formatHakkaCertReading(row.d, row.py, notation, nlFuzzy)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Metadata pills: level, POS, category, and verbatim source headword if different */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-paper-warm px-1.5 py-0.5 text-[10px] font-medium leading-none text-ink-secondary">
                    {group.lv}
                  </span>
                  {activeRow.pos?.map((p) => (
                    <span
                      key={p}
                      className="rounded border border-paper-borderStrong px-1.5 py-0.5 text-[10px] font-medium leading-none text-ink-secondary"
                    >
                      {p}
                    </span>
                  ))}
                  {activeRow.cat && (
                    <span className="rounded border border-paper-border px-1.5 py-0.5 text-[10px] leading-none text-ink-muted">
                      {activeRow.cat}
                    </span>
                  )}
                  {activeRow.hw !== entry.title && (
                    <span className="text-[11px] text-ink-muted">
                      原詞目：{activeRow.hw}
                    </span>
                  )}
                </div>

                {/* Verbatim gloss */}
                {glossText && (
                  <p className="whitespace-pre-line text-[16px] leading-relaxed text-ink">
                    {glossText}
                  </p>
                )}

                {/* Verbatim example & Mandarin translation */}
                {(exampleText || activeRow.tr) && (
                  <blockquote className="space-y-0.5 border-l-2 border-paper-border pl-3.5">
                    {exampleText && (
                      <p className="whitespace-pre-line font-serif text-[15px] leading-relaxed text-ink">
                        {exampleText}
                      </p>
                    )}
                    {activeRow.tr && (
                      <p className="whitespace-pre-line text-xs leading-relaxed text-ink-secondary">
                        {activeRow.tr}
                      </p>
                    )}
                  </blockquote>
                )}

                {/* Verbatim note */}
                {activeRow.nt && (
                  <p className="whitespace-pre-line text-xs leading-relaxed text-ink-muted">
                    備註：{activeRow.nt}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Explicit CC BY-NC-ND 3.0 TW attribution footer */}
      <p className="pl-[34px] text-[11px] text-ink-muted">
        客家委員會《115 年度客語能力認證基本詞彙》 ·{" "}
        {requestedHeadword && requestedHeadword !== entry.title && (
          <>
            異形詞「
            <button
              type="button"
              onClick={() => navigate(`/word/${encodeURIComponent(entry.title)}`)}
              className="font-serif text-ink-secondary underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
            >
              {entry.title}
            </button>
            」 ·{" "}
          </>
        )}
        CC BY-NC-ND 3.0 臺灣（僅供非商業用途） ·{" "}
        <a
          href={elearningUrl}
          target="_blank"
          rel="noreferrer"
          className="underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
        >
          哈客網路學院 ↗
        </a>
      </p>
    </div>
  );
}
