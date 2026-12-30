import { useState } from "react";
import type { HakkaCertEntry, NotationMode } from "../types";
import { matchHakkaCertGroup } from "../engine/entryHelpers";
import { formatHakkaCertReading } from "../engine/phonology";

interface Props {
  entry: HakkaCertEntry;
  navigate: (path: string) => void;
  notation: NotationMode;
  nlFuzzy: boolean;
  showHeading?: boolean;
  requestedHeadword?: string;
  activeReadingFilter?: string | null;
}

const CERT_SHORT_TAG: Record<string, string> = {
  四縣: "四",
  海陸: "海",
  大埔: "大",
  饒平: "平",
  詔安: "安",
};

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
  activeReadingFilter = null,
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

      {/* Verbatim groups — aligned identically with MoeVerbatimSection & #glosses */}
      <div className="space-y-5">
        {entry.items.map((group, gIdx) => {
          const activeRow =
            (activeDialect ? group.rows.find((r) => r.d === activeDialect) : undefined) ??
            group.rows[0];
          const gxParts = activeRow.gx ? splitCertGlossExample(activeRow.gx) : null;
          const glossText = activeRow.g ?? gxParts?.gloss ?? "";
          const exampleText = activeRow.e ?? gxParts?.example ?? "";
          const metaLine = [
            group.lv,
            activeRow.cat,
            activeRow.hw !== entry.title ? `原詞目：${activeRow.hw}` : "",
          ]
            .filter(Boolean)
            .join(" · ");

          const dimmed = Boolean(
            activeReadingFilter && !matchHakkaCertGroup(group.rows, activeReadingFilter),
          );

          return (
            <div
              key={`${group.lv}-${group.no}-${gIdx}`}
              className={`${
                gIdx > 0 ? "border-t border-paper-border/60 pt-4 space-y-4" : "space-y-4"
              } transition-opacity ${dimmed ? "opacity-40" : ""}`}
            >
              {/* Flush-left 5-dialect strip — matches MoeVerbatimSection muted badges */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                {group.rows.map((row) => {
                  const selected = row.d === activeRow.d;
                  return (
                    <button
                      key={`${group.lv}-${group.no}-${row.d}`}
                      type="button"
                      onClick={() => setActiveDialect(row.d)}
                      className="inline-flex items-center gap-1.5 text-left transition-opacity hover:opacity-80"
                      title={`${row.d} · ${row.hw} · ${row.py}`}
                    >
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] leading-none ${
                          selected && group.rows.length > 1
                            ? "bg-paper-border text-ink font-semibold"
                            : "bg-paper-warm text-ink-secondary font-medium"
                        }`}
                      >
                        {CERT_SHORT_TAG[row.d] ?? row.d}
                      </span>
                      <span className="font-ipa text-[14px] text-ink">
                        {formatHakkaCertReading(row.d, row.py, notation, nlFuzzy)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Verbatim definition — identical 26px hanging-number rhythm */}
              <div className="grid grid-cols-[26px_1fr] gap-2">
                <span className="font-mono text-sm font-semibold leading-relaxed text-ink-muted">
                  {gIdx + 1}.
                </span>
                <div className="space-y-2">
                  <div className="text-[16px] leading-relaxed text-ink">
                    {activeRow.pos?.map((p) => (
                      <span
                        key={p}
                        className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-ink-secondary"
                      >
                        {p}
                      </span>
                    ))}
                    {glossText && <span className="whitespace-pre-line">{glossText}</span>}
                  </div>

                  {(exampleText || activeRow.tr) && (
                    <blockquote className="border-l-2 border-paper-border pl-3.5 space-y-0.5">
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

                  {(metaLine || activeRow.nt) && (
                    <p className="whitespace-pre-line text-[11px] text-ink-muted">
                      {metaLine}
                      {metaLine && activeRow.nt ? " · " : ""}
                      {activeRow.nt ? `備註：${activeRow.nt}` : ""}
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Single understated CC BY-NC-ND 3.0 TW attribution line */}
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
          原條目 ↗
        </a>
      </p>
    </div>
  );
}
