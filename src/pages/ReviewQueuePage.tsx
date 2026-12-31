import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Plus } from "lucide-react";
import type { Manifest, NotationMode, ReviewQueueData } from "../types";
import type { ContributionTrigger } from "../engine/contribution";
import { loadReviewQueue } from "../engine/dataLoader";
import { formatHppSequence } from "../engine/phonology";
import type { SubmittedContribution } from "../engine/userStorage";
import { formatDialectName } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { AppLink } from "../components/AppLink";

interface Props {
  manifest: Manifest;
  notation: NotationMode;
  nlFuzzy: boolean;
  navigate: (path: string) => void;
  openContribute: (trigger: ContributionTrigger) => void;
  submittedMap: Record<string, SubmittedContribution>;
}

export function ReviewQueuePage(props: Props) {
  const { t, locale } = useI18n();
  const [queue, setQueue] = useState<ReviewQueueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadSeq, setReloadSeq] = useState(0);
  const [minPts, setMinPts] = useState(3);
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(120);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(false);
    loadReviewQueue()
      .then((d) => {
        if (!alive) return;
        setQueue(d);
        if (d.items.length > 0 && d.items.filter((it) => it.pts >= 3).length < 15) {
          setMinPts(2);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setLoadError(true);
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadSeq]);

  useEffect(() => {
    setVisibleCount(120);
  }, [minPts, search]);

  const thresholdCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const n of [5, 4, 3, 2]) {
      map.set(n, queue ? queue.items.filter((it) => it.pts >= n).length : 0);
    }
    return map;
  }, [queue]);

  const filtered = useMemo(() => {
    if (!queue) return [];
    const q = search.trim();
    return queue.items.filter(
      (it) => it.pts >= minPts && (!q || it.w.includes(q) || it.p.includes(q)),
    );
  }, [queue, minPts, search]);

  const submittedMapRef = useRef(props.submittedMap);
  submittedMapRef.current = props.submittedMap;
  const filteredRef = useRef(filtered);
  filteredRef.current = filtered;

  const g = props.manifest.counts.grades;
  const total = props.manifest.counts.words || 1;
  const segments = [
    { k: "A", label: t.gradeA, count: g.A ?? 0, bar: "bg-malachite", text: "text-malachite" },
    { k: "B", label: t.gradeB, count: g.B ?? 0, bar: "bg-ochre", text: "text-ochre" },
    { k: "C", label: t.gradeC, count: g.C ?? 0, bar: "bg-indigoHakka", text: "text-indigoHakka-ink" },
    { k: "U", label: t.gradeU, count: g.U ?? 0, bar: "bg-paper-ungraded", text: "text-ink-muted" },
  ];
  const hasClampedSegment = segments.some((seg) => seg.count > 0 && (seg.count / total) * 100 < 0.6);

  return (
    <div className="min-h-[calc(100vh-120px)] bg-paper-elevated animate-rise">
      <div className="mx-auto max-w-[1060px] px-4 py-8 sm:px-6 sm:py-10 space-y-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {t.reviewTitle}
            </h1>
            <p className="max-w-2xl text-sm text-ink-secondary">{t.reviewDesc}</p>
          </div>
          <button
            type="button"
            onClick={() => props.openContribute({ mode: "new-word", headword: "" })}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-seal px-4 py-2 text-xs font-medium text-seal-on transition-colors hover:bg-seal-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            {locale === "en" ? "New word" : locale === "zh-Hans" ? "贡献新词" : "貢獻新詞"}
          </button>
        </header>

        {/* Single proportional coverage bar + inline tabular stats */}
        <section className="space-y-3 border-b border-paper-border pb-6">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-paper-warm">
            {segments.map((seg) => {
              const pct = (seg.count / total) * 100;
              if (pct <= 0) return null;
              return (
                <div
                  key={seg.k}
                  className={seg.bar}
                  style={{ width: `${Math.max(pct, 0.6)}%` }}
                  title={`${seg.k} · ${seg.label}: ${seg.count.toLocaleString()} (${pct.toFixed(1)}%)`}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            {segments.map((seg) => (
              <div key={seg.k} className="inline-flex items-baseline gap-1.5">
                <span className={`inline-block h-2 w-2 rounded-full ${seg.bar}`} />
                <span className="font-mono text-[11px] font-semibold text-ink-muted">{seg.k} ·</span>
                <span className="text-ink-secondary">{seg.label}</span>
                <span className={`font-mono font-semibold tabular-nums ${seg.text}`}>
                  {seg.count.toLocaleString()}
                </span>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  ({((seg.count / total) * 100).toFixed(1)}%)
                </span>
              </div>
            ))}
          </div>
          {hasClampedSegment && (
            <p className="text-[11px] text-ink-muted">
              {locale === "en"
                ? "Note: segments below 0.6% are widened slightly so they remain visible."
                : locale === "zh-Hans"
                  ? "注：占比低于 0.6% 的区段在示意条中保留最小可见宽度。"
                  : "註：佔比低於 0.6% 的區段在示意條中保留最小可見寬度。"}
            </p>
          )}
        </section>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-ink-muted">
              {locale === "en" ? "Min dialects" : locale === "zh-Hans" ? "最少田野点数" : "最少田野點數"}
            </span>
            <div className="inline-flex items-center gap-0.5 rounded-full border border-paper-border/80 bg-paper-warm p-0.5">
              {[5, 4, 3, 2]
                .filter((n) => !queue || (thresholdCounts.get(n) ?? 0) > 0 || minPts === n)
                .map((n) => {
                  const cnt = thresholdCounts.get(n) ?? 0;
                  const disabled = !loading && Boolean(queue) && cnt === 0;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={minPts === n}
                      disabled={disabled}
                      onClick={() => setMinPts(n)}
                      className={`min-h-[34px] sm:min-h-0 rounded-full px-3 py-1 font-mono transition-all border disabled:opacity-40 disabled:cursor-not-allowed ${
                        minPts === n
                          ? "border-seal/30 bg-paper-elevated font-medium text-seal shadow-sheet"
                          : "border-transparent text-ink-secondary hover:text-ink"
                      }`}
                    >
                      ≥ {n}
                      {queue && <span className="ml-1 text-[11px] text-ink-muted">({cnt})</span>}
                    </button>
                  );
                })}
            </div>
            <span className="font-mono text-[11px] text-ink-muted">
              {filtered.length} {locale === "en" ? "items" : locale === "zh-Hans" ? "条" : "條"}
            </span>
            {queue && queue.totalBlankMultiDialect > queue.items.length && (
              <span className="text-[11px] text-ink-muted">
                {locale === "en"
                  ? `(top ${queue.items.length.toLocaleString()} of ${queue.totalBlankMultiDialect.toLocaleString()})`
                  : locale === "zh-Hans"
                    ? `（已列前 ${queue.items.length.toLocaleString()} / 共 ${queue.totalBlankMultiDialect.toLocaleString()} 条）`
                    : `（已列前 ${queue.items.length.toLocaleString()} / 共 ${queue.totalBlankMultiDialect.toLocaleString()} 條）`}
              </span>
            )}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={locale === "en" ? "Filter headwords…" : locale === "zh-Hans" ? "筛选词头…" : "篩選詞頭…"}
            aria-label={locale === "en" ? "Filter headwords" : locale === "zh-Hans" ? "筛选词头" : "篩選詞頭"}
            className="w-48 rounded-full border border-paper-control bg-paper px-3.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus:ring-2 focus:ring-seal/30"
          />
        </div>

        {/* Loading / Error / Empty / List */}
        {loading ? (
          <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2" aria-busy="true">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="space-y-2 border-b border-paper-border py-4">
                <div className="h-6 w-28 rounded bg-paper-warm" />
                <div className="h-4 w-56 rounded bg-paper-warm/70" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-xl border border-seal/30 bg-seal-soft px-6 py-10 text-center text-sm text-seal"
          >
            <p>{t.loadErrorLabel}</p>
            <button
              type="button"
              onClick={() => setReloadSeq((n) => n + 1)}
              className="rounded-full bg-seal px-4 py-1.5 text-xs font-medium text-seal-on hover:bg-seal-hover"
            >
              {t.retryLabel}
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-paper-border bg-paper px-6 py-12 text-center space-y-3">
            <p className="text-sm text-ink-secondary">
              {locale === "en"
                ? "No entries match the current dialect-count threshold or filter."
                : locale === "zh-Hans"
                  ? "当前田野点数或筛选条件下暂无待补词条。"
                  : "目前田野點數或篩選條件下暫無待補詞條。"}
            </p>
            {(search.trim() || minPts > 2) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setMinPts(2);
                }}
                className="text-xs text-seal underline decoration-paper-borderStrong underline-offset-4 hover:decoration-seal"
              >
                {locale === "en"
                  ? "Reset filters"
                  : locale === "zh-Hans"
                    ? "重置筛选条件"
                    : "重設篩選條件"}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid items-start gap-x-10 sm:grid-cols-2">
              {filtered.slice(0, visibleCount).map((it, idx) => {
                const sub = props.submittedMap[it.w];
                const openItem = (targetIdx: number) => {
                  const list = filteredRef.current;
                  const target = list[targetIdx];
                  if (!target) return;
                  const findNextUnsubmitted = () => {
                    const liveList = filteredRef.current;
                    const liveSubmitted = submittedMapRef.current;
                    for (let j = targetIdx + 1; j < liveList.length; j += 1) {
                      if (!liveSubmitted[liveList[j].w]) {
                        openItem(j);
                        return;
                      }
                    }
                    if (targetIdx + 1 < liveList.length) {
                      openItem(targetIdx + 1);
                    } else {
                      props.openContribute({ mode: "new-word", headword: "" });
                    }
                  };
                  props.openContribute({
                    mode: "new-gloss",
                    headword: target.w,
                    contextDialects: target.d,
                    fieldworkPts: target.pts,
                    onNext: findNextUnsubmitted,
                  });
                };
                return (
                  <div
                    key={it.w}
                    className="flex flex-col justify-start gap-2 border-b border-paper-border py-4"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <AppLink
                        to={`/word/${encodeURIComponent(it.w)}`}
                        onNavigate={props.navigate}
                        className="font-serif text-[22px] font-medium text-ink transition-colors hover:text-seal"
                      >
                        {it.w}
                      </AppLink>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-[11px] text-ink-muted">
                          {it.pts} {locale === "en" ? "dialects" : locale === "zh-Hans" ? "点共见" : "點共見"}
                        </span>
                        {sub ? (
                          <a
                            href={sub.issueUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[36px] sm:min-h-[28px] items-center gap-1 rounded-full bg-malachite-soft px-3 sm:px-2.5 py-1 text-[11px] font-medium text-malachite hover:opacity-80"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {locale === "en" ? `Submitted #${sub.issueNumber}` : `已提交 #${sub.issueNumber}`}
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openItem(idx)}
                            className="inline-flex min-h-[36px] sm:min-h-[28px] items-center rounded-full border border-seal/35 bg-seal-soft px-3 sm:px-2.5 py-1 text-xs font-medium text-seal transition-colors hover:bg-seal hover:text-seal-on"
                          >
                            {t.reviewSubmit}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                      {Object.entries(it.d).map(([slug, p]) => {
                        const dm = props.manifest.dialects.find((d) => d.slug === slug);
                        return (
                          <span key={slug} className="inline-flex items-baseline gap-1 text-ink-secondary">
                            <span className="text-ink-muted">
                              {dm ? formatDialectName(dm, locale) : slug}
                              {locale === "en" ? ":" : "："}
                            </span>
                            <span className="font-ipa text-seal">
                              {formatHppSequence(p, props.notation, slug, {
                                nlFuzzy: props.nlFuzzy,
                                toneValues: dm?.toneValues,
                              })}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {filtered.length > visibleCount && (
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + 120)}
                className="w-full rounded-lg border border-paper-border bg-paper py-2.5 text-xs font-medium text-ink-secondary transition-colors hover:border-seal/50 hover:text-seal"
              >
                {t.showMoreLabel(filtered.length - visibleCount)}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
