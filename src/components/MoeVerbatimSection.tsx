import type { MoeEntry, NotationMode } from "../types";
import { matchMoeHeteronym } from "../engine/entryHelpers";
import { formatMoeReading } from "../engine/phonology";

interface Props {
  entry: MoeEntry;
  navigate: (path: string) => void;
  notation: NotationMode;
  nlFuzzy: boolean;
  showHeading?: boolean;
  requestedHeadword?: string;
  activeReadingFilter?: string | null;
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
        className="mx-0.5 inline-block rounded bg-paper-warm px-1 py-0.5 align-baseline text-[10px] font-medium leading-none text-ink-secondary"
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
  showHeading = false,
  requestedHeadword,
  activeReadingFilter = null,
}: Props) {
  const moedictUrl = `https://www.moedict.tw/:${encodeURIComponent(entry.title)}`;

  return (
    <div id="moe" lang="zh-Hant" className="scroll-mt-24 space-y-4">
      {showHeading && (
        <h2 className="border-b border-paper-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
          臺灣客語辭典
        </h2>
      )}

      {/* Verbatim heteronyms — aligned identically with #glosses */}
      <div className="space-y-5">
        {(entry.heteronyms ?? []).map((het, hIdx) => {
          const parsedPinyin = het.pinyin ? parseMoePinyin(het.pinyin) : null;
          const syns = parseMoeRelated(het.synonyms);
          const ants = parseMoeRelated(het.antonyms);
          const dimmed = Boolean(
            activeReadingFilter && !matchMoeHeteronym(het.pinyin, activeReadingFilter),
          );

          return (
            <div
              key={`${het.audio_id ?? hIdx}`}
              className={`${
                hIdx > 0 ? "border-t border-paper-border/60 pt-4 space-y-4" : "space-y-4"
              } transition-opacity ${dimmed ? "opacity-40" : ""}`}
            >
              {/* Taiwan 6-dialect verbatim strip (muted badges matching core dialect strip) */}
              {het.pinyin && (
                <div>
                  {parsedPinyin ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      {parsedPinyin.map((it, idx) => (
                        <span key={`${it.tag}-${idx}`} className="inline-flex items-center gap-1.5" title={it.reading}>
                          <span className="rounded bg-paper-warm px-1.5 py-0.5 text-[10px] font-medium leading-none text-ink-secondary">
                            {it.tag}
                          </span>
                          <span className="font-ipa text-[14px] text-ink">
                            {formatMoeReading(it.tag, it.reading, notation, nlFuzzy)}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="font-ipa text-[14px] text-ink">{renderMoeInline(het.pinyin)}</p>
                  )}
                </div>
              )}

              {/* Verbatim definitions — identical 26px hanging-number rhythm */}
              {het.definitions && het.definitions.length > 0 && (
                <div className="space-y-4">
                  {het.definitions.map((d, dIdx) => (
                    <div key={dIdx} className="grid grid-cols-[26px_1fr] gap-2">
                      <span className="font-mono text-sm font-semibold leading-relaxed text-ink-muted">
                        {dIdx + 1}.
                      </span>
                      <div className="space-y-2">
                        <div className="text-[16px] leading-relaxed text-ink">
                          {d.type && (
                            <span className="mr-2 inline-block rounded border border-paper-borderStrong px-1.5 py-0.5 align-middle text-[10px] font-medium leading-none text-ink-secondary">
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
                    </div>
                  ))}
                </div>
              )}

              {/* Synonyms / Antonyms */}
              {(syns.length > 0 || ants.length > 0) && (
                <div className="space-y-1.5 text-xs">
                  {syns.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-ink-muted">近義詞</span>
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
                      <span className="text-ink-muted">反義詞</span>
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

      {/* Single understated CC BY-ND 3.0 TW attribution line */}
      <p className="pl-[34px] text-[11px] text-ink-muted">
        《臺灣客語辭典》 ·{" "}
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
        CC BY-ND 3.0 臺灣 ·{" "}
        <a
          href={moedictUrl}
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
