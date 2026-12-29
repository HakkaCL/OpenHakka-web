import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { Manifest, NotationMode, ReviewQueueData } from "../types";
import { loadReviewQueue } from "../engine/dataLoader";
import { formatHppSequence } from "../engine/phonology";
import { formatDialectName } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";

interface Props {
  manifest: Manifest;
  notation: NotationMode;
  nlFuzzy: boolean;
  navigate: (path: string) => void;
}

export function ReviewQueuePage(props: Props) {
  const { t, locale } = useI18n();
  const [queue, setQueue] = useState<ReviewQueueData | null>(null);
  const [minPts, setMinPts] = useState(3);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let alive = true;
    loadReviewQueue()
      .then((d) => {
        if (alive) {
          setQueue(d);
          if (d.items.length > 0 && d.items.every((it) => it.pts < 3)) {
            setMinPts(2);
          }
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (!queue) return [];
    const q = search.trim();
    return queue.items.filter(
      (it) => it.pts >= minPts && (!q || it.w.includes(q) || it.p.includes(q)),
    );
  }, [queue, minPts, search]);

  const g = props.manifest.counts.grades;
  const total = props.manifest.counts.words || 1;
  const segments = [
    { k: "A", label: t.gradeA, count: g.A ?? 0, bar: "bg-malachite", text: "text-malachite" },
    { k: "B", label: t.gradeB, count: g.B ?? 0, bar: "bg-ochre", text: "text-ochre" },
    { k: "C", label: t.gradeC, count: g.C ?? 0, bar: "bg-indigoHakka", text: "text-indigoHakka-ink" },
    { k: "U", label: t.gradeU, count: g.U ?? 0, bar: "bg-paper-borderStrong", text: "text-ink-muted" },
  ];

  return (
    <div className="min-h-[calc(100vh-120px)] bg-paper-elevated animate-rise">
      <div className="mx-auto max-w-[1060px] px-4 py-8 sm:px-6 sm:py-10 space-y-8">
        <header className="space-y-2">
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {t.reviewTitle}
          </h1>
          <p className="max-w-2xl text-sm text-ink-secondary">{t.reviewDesc}</p>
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
                  style={{ width: `${Math.max(pct, seg.k === "A" ? 0.6 : 0)}%` }}
                  title={`${seg.label}: ${seg.count.toLocaleString()} (${pct.toFixed(1)}%)`}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            {segments.map((seg) => (
              <div key={seg.k} className="inline-flex items-baseline gap-1.5">
                <span className={`inline-block h-2 w-2 rounded-full ${seg.bar}`} />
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
        </section>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="text-ink-muted">
              {locale === "en" ? "Min dialects" : locale === "zh-Hans" ? "最少田野点数" : "最少田野點數"}
            </span>
            <div className="inline-flex items-center gap-0.5 rounded-full border border-paper-border/80 bg-paper-warm p-0.5">
              {[5, 4, 3, 2].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setMinPts(n)}
                  className={`rounded-full px-3 py-1 font-mono transition-all border ${
                    minPts === n
                      ? "border-seal/30 bg-paper-elevated font-medium text-seal shadow-sheet"
                      : "border-transparent text-ink-secondary hover:text-ink"
                  }`}
                >
                  ≥ {n}
                </button>
              ))}
            </div>
            <span className="font-mono text-[11px] text-ink-muted">
              {filtered.length} {locale === "en" ? "items" : locale === "zh-Hans" ? "条" : "條"}
            </span>
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={locale === "en" ? "Filter headwords…" : locale === "zh-Hans" ? "筛选词头…" : "篩選詞頭…"}
            className="w-48 rounded-full border border-paper-border bg-paper px-3.5 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
          />
        </div>

        {/* Borderless 2-column hairline list */}
        <div className="grid gap-x-10 sm:grid-cols-2">
          {filtered.slice(0, 120).map((it) => {
            const issueUrl = `https://github.com/HakkaCL/OpenHakka-web/issues/new?title=${encodeURIComponent(
              `[新增 A 級釋義] ${it.w}`,
            )}&body=${encodeURIComponent(
              `詞頭：${it.w}\n共見田野點數：${it.pts}\n參考讀音：${Object.entries(it.d)
                .map(([k, v]) => `${k}: ${v}`)
                .join(", ")}\n\n普通話對應：\nEnglish：\n中文原創釋義：\n英文原創釋義：\n客語例句：\n`,
            )}`;
            return (
              <div
                key={it.w}
                className="flex flex-col justify-between gap-2 border-b border-paper-border py-4"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => props.navigate(`/word/${encodeURIComponent(it.w)}`)}
                    className="font-serif text-[22px] font-medium text-ink transition-colors hover:text-seal"
                  >
                    {it.w}
                  </button>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-[11px] text-ink-muted">
                      {it.pts} {locale === "en" ? "dialects" : locale === "zh-Hans" ? "点共见" : "點共見"}
                    </span>
                    <a
                      href={issueUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-seal hover:text-seal-hover"
                    >
                      {t.reviewSubmit}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {Object.entries(it.d).map(([slug, p]) => {
                    const dm = props.manifest.dialects.find((d) => d.slug === slug);
                    return (
                      <span key={slug} className="text-ink-secondary">
                        <span className="text-ink-muted">
                          {dm ? formatDialectName(dm, locale) : slug}：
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
      </div>
    </div>
  );
}
