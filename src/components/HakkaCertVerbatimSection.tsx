import { useState } from "react";
import type { HakkaCertEntry, NotationMode } from "../types";
import type { EntryCitationOpts } from "../engine/citation";
import { matchHakkaCertGroup } from "../engine/entryHelpers";
import { formatHakkaCertReading } from "../engine/phonology";
import type { SourceInfoSelection } from "../engine/sourceRegistry";
import { useI18n } from "../i18n/messages";
import { DictSourceBlock } from "./DictSourceBlock";
import { SourceInfoButton } from "./SourceInfoButton";
import { SourceInfoModal } from "./SourceInfoModal";

interface Props {
  entry: HakkaCertEntry;
  navigate: (path: string) => void;
  notation: NotationMode;
  nlFuzzy: boolean;
  separated?: boolean;
  showHeading?: boolean;
  requestedHeadword?: string;
  activeReadingFilter?: string | null;
  onOpenCite?: () => void;
  citationOpts?: EntryCitationOpts;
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
  separated = false,
  requestedHeadword,
  activeReadingFilter = null,
  onOpenCite,
  citationOpts,
}: Props) {
  const { locale } = useI18n();
  const l = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;
  const [activeDialect, setActiveDialect] = useState<string | null>(null);
  const [sourceInfo, setSourceInfo] = useState<SourceInfoSelection | null>(null);
  const showNum = entry.items.length > 1;

  const dedupeBracketDisplay = (formatted: string) =>
    formatted.replace(/^(.+?)【\1】$/, "$1");

  const meta = (
    <>
      {requestedHeadword && requestedHeadword !== entry.title && (
        <>
          <span>
            {l("異形詞「", "异形词「", "variant “")}
            <button
              type="button"
              onClick={() => navigate(`/word/${encodeURIComponent(entry.title)}`)}
              className="font-serif text-ink-secondary underline decoration-paper-borderStrong underline-offset-2 transition-colors hover:text-seal hover:decoration-seal"
            >
              {entry.title}
            </button>
            {l("」", "」", "”")}
          </span>
          <span aria-hidden="true">·</span>
        </>
      )}
      <span>
        {l(
          "CC BY-NC-ND 3.0 臺灣（僅供非商業用途）",
          "CC BY-NC-ND 3.0 台湾（仅供非商业用途）",
          "CC BY-NC-ND 3.0 TW (Non-commercial only)",
        )}
      </span>
    </>
  );

  return (
    <>
      <DictSourceBlock
        id="hakka-cert"
        title={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {l(
              "客家委員會《115 年度客語能力認證基本詞彙》",
              "客家委员会《115 年度客语能力认证基本词汇》",
              "Hakka Affairs Council Basic Certification Vocabulary (2026)",
            )}
            <SourceInfoButton
              sources={["hakka_cert_115"]}
              context={l("辭典原文", "辞典原文", "Verbatim dictionary entry")}
              onOpen={setSourceInfo}
            />
          </span>
        }
        meta={meta}
        separated={separated}
      >
      {/* Verbatim groups — unified top reading strip + inline badge + 16px body */}
      <div className="space-y-4" lang="zh-Hant">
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
            activeRow.hw !== entry.title
              ? `${l("原詞目：", "原词目：", "Original entry: ")}${activeRow.hw}`
              : "",
          ]
            .filter(Boolean)
            .join(" · ");

          const dimmed = Boolean(
            activeReadingFilter && !matchHakkaCertGroup(group.rows, activeReadingFilter),
          );

          const body = (
            <div className="space-y-2">
              <div className="text-[16px] leading-relaxed text-ink">
                {activeRow.pos?.map((p) => (
                  <span
                    key={p}
                    className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle text-[11px] font-medium leading-none text-ink-secondary"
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
                  {activeRow.nt ? `${l("備註：", "备注：", "Note: ")}${activeRow.nt}` : ""}
                </p>
              )}
            </div>
          );

          return (
            <div
              key={`${group.lv}-${group.no}-${gIdx}`}
              className={`${
                gIdx > 0 ? "border-t border-paper-border/50 pt-4 space-y-3" : "space-y-3"
              } ${
                dimmed
                  ? "rounded-lg border border-paper-border/70 bg-paper/55 p-3"
                  : ""
              }`}
            >
              {dimmed && (
                <div className="text-[11px] font-medium text-ink-muted">
                  {l("其他讀音", "其他读音", "Other reading")}
                </div>
              )}
              {/* Flush-left 5-dialect strip */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                {group.rows.map((row) => {
                  const selected = row.d === activeRow.d;
                  return (
                    <button
                      key={`${group.lv}-${group.no}-${row.d}`}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setActiveDialect(row.d)}
                      className="inline-flex items-center gap-1.5 text-left transition-opacity hover:opacity-80"
                      title={`${row.d} · ${row.hw} · ${row.py}`}
                    >
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] leading-none ${
                          selected && group.rows.length > 1
                            ? "bg-paper-border text-ink font-semibold"
                            : "bg-paper-warm text-ink-secondary font-medium"
                        }`}
                      >
                        {CERT_SHORT_TAG[row.d] ?? row.d}
                      </span>
                      <span className="font-ipa text-[14px] text-ink">
                        {dedupeBracketDisplay(
                          formatHakkaCertReading(row.d, row.py, notation, nlFuzzy),
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              {showNum ? (
                <div className="grid grid-cols-[24px_1fr] gap-2">
                  <span className="font-mono text-sm font-semibold leading-relaxed text-ink-muted">
                    {gIdx + 1}.
                  </span>
                  {body}
                </div>
              ) : (
                body
              )}
            </div>
          );
        })}
      </div>
      </DictSourceBlock>
      <SourceInfoModal
        selection={sourceInfo}
        onClose={() => setSourceInfo(null)}
        citationOpts={citationOpts}
        onOpenCite={
          onOpenCite
            ? () => {
                setSourceInfo(null);
                onOpenCite();
              }
            : undefined
        }
      />
    </>
  );
}
