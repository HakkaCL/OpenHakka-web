import type { ReactNode } from "react";

interface Props {
  id?: string;
  lang?: string;
  title: ReactNode;
  meta?: ReactNode;
  separated?: boolean;
  children: ReactNode;
}

/**
 * Shared editorial wrapper for every dictionary source inside the unified `#glosses` section.
 * Places the source title and license/provenance at the top so consecutive sources read cleanly.
 */
export function DictSourceBlock({
  id,
  lang,
  title,
  meta,
  separated = false,
  children,
}: Props) {
  return (
    <div
      id={id}
      lang={lang}
      className={
        separated
          ? "scroll-mt-24 space-y-3.5 border-t border-paper-border pt-5"
          : "scroll-mt-24 space-y-3.5"
      }
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-[12px] font-semibold tracking-[0.03em] text-ink-secondary">
          {title}
        </h3>
        {meta && (
          <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-ink-muted">
            {meta}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
