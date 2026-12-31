import type { NotationMode } from "../types";
import { formatNotationLabel, getNotationFamily } from "../engine/phonology";
import { useI18n } from "../i18n/messages";

const PRIMARY_MODES: Array<{ mode: NotationMode; zh: string; zhHans: string; en: string }> = [
  { mode: "hpp", zh: "擴展客拼", zhHans: "扩展客拼", en: "H++" },
  { mode: "hpp_diacritic", zh: "調符", zhHans: "调符", en: "Diac." },
  { mode: "ipa", zh: "IPA", zhHans: "IPA", en: "IPA" },
  { mode: "ipa_value", zh: "五度", zhHans: "五度", en: "Values" },
];

export function NotationPills({
  notation,
  setNotation,
}: {
  notation: NotationMode;
  setNotation: (mode: NotationMode) => void;
}) {
  const { locale } = useI18n();
  const isCustom = !PRIMARY_MODES.some((item) => item.mode === notation);
  const family = getNotationFamily(notation);
  const canCycleFamily = isCustom && family.styles.length > 1;
  const currentIdx = family.styles.findIndex((s) => s.mode === notation);
  const nextStyle = canCycleFamily
    ? family.styles[(currentIdx + 1) % family.styles.length]
    : null;
  const activeLabel = formatNotationLabel(notation, locale);

  return (
    <div
      role="group"
      aria-label={locale === "en" ? "Notation scheme" : locale === "zh-Hans" ? "记音方案" : "記音方案"}
      className="inline-flex flex-wrap items-center gap-0.5 rounded-full border border-paper-border/80 bg-paper-warm p-0.5 text-[11px]"
    >
      {PRIMARY_MODES.map((item) => {
        const active = notation === item.mode;
        return (
          <button
            key={item.mode}
            type="button"
            aria-pressed={active}
            onClick={() => setNotation(item.mode)}
            className={`rounded-full px-2.5 py-1 transition-all whitespace-nowrap border ${
              active
                ? "border-seal/35 bg-paper-elevated font-medium text-seal shadow-sheet"
                : "border-transparent text-ink-secondary hover:text-ink"
            }`}
          >
            {locale === "en" ? item.en : locale === "zh-Hans" ? item.zhHans : item.zh}
          </button>
        );
      })}
      {canCycleFamily && nextStyle ? (
        <button
          type="button"
          aria-pressed={true}
          onClick={() => setNotation(nextStyle.mode)}
          title={
            locale === "en"
              ? `Click to switch to ${nextStyle.en}`
              : locale === "zh-Hans"
                ? `点击切换为 ${nextStyle.zhHans}`
                : `點擊切換為 ${nextStyle.zh}`
          }
          className="rounded-full border border-seal/35 bg-paper-elevated px-2.5 py-1 font-medium text-seal shadow-sheet whitespace-nowrap transition-colors hover:border-seal/60"
        >
          {activeLabel} ⇄
        </button>
      ) : (
        isCustom && (
          <span
            title={
              locale === "en"
                ? "Current notation (change in header settings)"
                : locale === "zh-Hans"
                  ? "当前记音方案（可在顶栏设置中更改）"
                  : "目前記音方案（可於頂欄設定更改）"
            }
            className="px-2 py-1 font-medium text-seal whitespace-nowrap"
          >
            {activeLabel}
          </span>
        )
      )}
    </div>
  );
}
