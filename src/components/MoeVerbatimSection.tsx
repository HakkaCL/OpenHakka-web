import { useState } from "react";
import type { MoeEntry, NotationMode } from "../types";
import type { EntryCitationOpts } from "../engine/citation";
import { matchMoeHeteronym } from "../engine/entryHelpers";
import { formatMoeReading, splitMoeReadingMarkers } from "../engine/phonology";
import type { SourceInfoSelection } from "../engine/sourceRegistry";
import { useI18n } from "../i18n/messages";
import { DictSourceBlock } from "./DictSourceBlock";
import { SourceInfoButton } from "./SourceInfoButton";
import { SourceInfoModal } from "./SourceInfoModal";

interface Props {
  entry: MoeEntry;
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

interface ParsedPinyinItem {
  tag: string;
  reading: string;
}

export type MoeInlineToken = { kind: "text" | "tag"; value: string };

/** Pure visual splitter for Moedict boxed dialect markers (`U+20DE` / `U+20E3`). Zero text mutation. */
export function splitMoeDialectMarkers(text: string): MoeInlineToken[] {
  const tokens: MoeInlineToken[] = [];
  const re = /([四海大平安南])[\u20de\u20e3]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      tokens.push({ kind: "text", value: text.slice(last, m.index) });
    }
    tokens.push({ kind: "tag", value: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    tokens.push({ kind: "text", value: text.slice(last) });
  }
  return tokens;
}

function renderMoeInline(text: string) {
  const tokens = splitMoeDialectMarkers(text);
  if (tokens.length === 1 && tokens[0].kind === "text") return text;
  return tokens.map((tok, idx) =>
    tok.kind === "tag" ? (
      <span
        key={idx}
        className="mx-0.5 inline-block rounded bg-paper-warm px-1 py-0.5 align-baseline text-[11px] font-medium leading-none text-ink-secondary"
      >
        {tok.value}
      </span>
    ) : (
      tok.value
    ),
  );
}

/** Pure visual splitter for Moedict's boxed dialect markers (e.g. `四⃞bod²mung⁵⁵`). Zero text mutation. */
function parseMoePinyin(pinyin: string): ParsedPinyinItem[] | null {
  const re = /([四海大平安南])[\u20de\u20e3]\s*([^\s四海大平安南]+)/g;
  const items: ParsedPinyinItem[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(pinyin)) !== null) {
    items.push({ tag: m[1], reading: m[2] });
  }
  return items.length > 0 ? items : null;
}

/** Pure visual splitter for Moedict's `\ufff9` / `\ufffb` example delimiters. Zero character mutation. */
function parseMoeExample(raw: string): { hak: string; zh: string } {
  const cleanedStart = raw.startsWith("\ufff9") ? raw.slice(1) : raw;
  const idx = cleanedStart.indexOf("\ufffb");
  if (idx >= 0) {
    return {
      hak: cleanedStart.slice(0, idx),
      zh: cleanedStart.slice(idx + 1),
    };
  }
  return { hak: cleanedStart, zh: "" };
}

function parseMoeRelated(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[、,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function MoeVerbatimSection({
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
  const [sourceInfo, setSourceInfo] = useState<SourceInfoSelection | null>(null);
  const l = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;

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
      <span>{l("CC BY-ND 3.0 臺灣", "CC BY-ND 3.0 台湾", "CC BY-ND 3.0 TW")}</span>
    </>
  );

  return (
    <>
      <DictSourceBlock
        id="moe"
        title={
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {l(
              "臺灣教育部《臺灣客語辭典》",
              "台湾教育部《台湾客语辞典》",
              "Taiwan Hakka Dictionary (Taiwan Ministry of Education)",
            )}
            <SourceInfoButton
              sources={["moe_taiwan_hakka"]}
              context={l("辭典原文", "辞典原文", "Verbatim dictionary entry")}
              onOpen={setSourceInfo}
            />
          </span>
        }
        meta={meta}
        separated={separated}
      >
      {/* Verbatim heteronyms — unified top reading strip + inline badge + 16px body */}
      <div className="space-y-4" lang="zh-Hant">
        {(entry.heteronyms ?? []).map((het, hIdx) => {
          const parsedPinyin = het.pinyin ? parseMoePinyin(het.pinyin) : null;
          const syns = parseMoeRelated(het.synonyms);
          const ants = parseMoeRelated(het.antonyms);
          const dimmed = Boolean(
            activeReadingFilter && !matchMoeHeteronym(het.pinyin, activeReadingFilter),
          );
          const defs = het.definitions ?? [];
          const showNum = defs.length > 1;

          return (
            <div
              key={`${het.audio_id ?? hIdx}`}
              className={`${
                hIdx > 0 ? "border-t border-paper-border/50 pt-4 space-y-3" : "space-y-3"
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
              {/* Taiwan 6-dialect verbatim strip */}
              {het.pinyin && (
                <div>
                  {parsedPinyin ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      {parsedPinyin.map((it, idx) => (
                        <span key={`${it.tag}-${idx}`} className="inline-flex items-center gap-1.5" title={it.reading}>
                          <span className="rounded bg-paper-warm px-1.5 py-0.5 text-[11px] font-medium leading-none text-ink-secondary">
                            {it.tag}
                          </span>
                          <span className="inline-flex flex-wrap items-center gap-x-1 font-ipa text-[14px] text-ink">
                            {splitMoeReadingMarkers(it.reading).map((part, partIdx) => (
                              <span
                                key={`${part.reading}-${partIdx}`}
                                className="inline-flex items-center gap-1"
                              >
                                {partIdx > 0 && <span className="text-ink-muted">/</span>}
                                {formatMoeReading(it.tag, part.reading, notation, nlFuzzy)}
                                {part.marker && (
                                  <span
                                    title={l(
                                      `原典標記：${part.marker === "文" ? "文讀" : "白讀"}`,
                                      `原典标记：${part.marker === "文" ? "文读" : "白读"}`,
                                      `Original label: ${part.marker === "文" ? "literary reading" : "colloquial reading"}`,
                                    )}
                                    className="rounded bg-paper-warm px-1 py-0.5 font-sans text-[10px] font-medium leading-none text-ink-secondary"
                                  >
                                    {part.marker}
                                  </span>
                                )}
                              </span>
                            ))}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="font-ipa text-[14px] text-ink">{renderMoeInline(het.pinyin)}</p>
                  )}
                </div>
              )}

              {/* Verbatim definitions — omit redundant `1.` when single definition */}
              {defs.length > 0 && (
                <div className="space-y-3.5">
                  {defs.map((d, dIdx) => {
                    const body = (
                      <div className="space-y-2">
                        <div className="text-[16px] leading-relaxed text-ink">
                          {d.type && (
                            <span className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle text-[11px] font-medium leading-none text-ink-secondary">
                              {d.type}
                            </span>
                          )}
                          <span>{renderMoeInline(d.def)}</span>
                        </div>
                        {d.example && d.example.length > 0 && (
                          <div className="space-y-2">
                            {d.example.map((exRaw, eIdx) => {
                              const { hak, zh } = parseMoeExample(exRaw);
                              return (
                                <blockquote
                                  key={eIdx}
                                  className="border-l-2 border-paper-border pl-3.5 space-y-0.5"
                                >
                                  <p className="font-serif text-[15px] leading-relaxed text-ink">
                                    {renderMoeInline(hak)}
                                  </p>
                                  {zh && (
                                    <p className="text-xs leading-relaxed text-ink-secondary">
                                      {renderMoeInline(zh)}
                                    </p>
                                  )}
                                </blockquote>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                    return showNum ? (
                      <div key={dIdx} className="grid grid-cols-[24px_1fr] gap-2">
                        <span className="font-mono text-sm font-semibold leading-relaxed text-ink-muted">
                          {dIdx + 1}.
                        </span>
                        {body}
                      </div>
                    ) : (
                      <div key={dIdx}>{body}</div>
                    );
                  })}
                </div>
              )}

              {/* Synonyms / Antonyms */}
              {(syns.length > 0 || ants.length > 0) && (
                <div className="space-y-1.5 text-xs">
                  {syns.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-ink-muted">{l("近義詞", "近义词", "Synonyms")}</span>
                      {syns.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => navigate(`/word/${encodeURIComponent(term)}`)}
                          className="font-serif text-sm text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  )}
                  {ants.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-ink-muted">{l("反義詞", "反义词", "Antonyms")}</span>
                      {ants.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => navigate(`/word/${encodeURIComponent(term)}`)}
                          className="font-serif text-sm text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
                        >
                          {term}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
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
