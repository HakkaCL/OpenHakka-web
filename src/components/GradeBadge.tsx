import type { QualityGrade } from "../types";
import { useI18n } from "../i18n/messages";

export function GradeBadge({
  grade,
  compact = false,
}: {
  grade: QualityGrade;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const styles: Record<QualityGrade, string> = {
    A: "bg-malachite-soft text-malachite border-malachite/25",
    B: "bg-ochre-soft text-ochre border-ochre/25",
    C: "bg-indigoHakka-soft text-indigoHakka-ink border-indigoHakka/15",
    U: "bg-paper-warm text-ink-muted border-paper-border",
  };
  const label =
    grade === "A"
      ? compact
        ? "A"
        : t.gradeA
      : grade === "B"
        ? compact
          ? "B"
          : t.gradeB
        : grade === "C"
          ? compact
            ? "C"
            : t.gradeC
          : compact
            ? "—"
            : t.gradeU;

  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium tracking-wide ${
        compact ? "min-w-[24px] justify-center" : ""
      } ${styles[grade]}`}
      title={grade === "A" ? t.gradeA : grade === "B" ? t.gradeB : grade === "C" ? t.gradeC : t.gradeU}
    >
      {label}
    </span>
  );
}
