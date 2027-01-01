import { CircleAlert } from "lucide-react";
import type { SourceId } from "../types";
import { hasThirdPartySources, type SourceInfoSelection } from "../engine/sourceRegistry";
import { useI18n } from "../i18n/messages";

interface Props {
  sources: SourceId[];
  /** Localized label for the field this attribution describes. */
  context: string;
  onOpen: (selection: SourceInfoSelection) => void;
  className?: string;
}

/**
 * A small, low-emphasis attribution control used only when a field contains
 * third-party material. OpenHakka/HakkaCL-owned material renders no control.
 */
export function SourceInfoButton({ sources, context, onOpen, className = "" }: Props) {
  const { locale } = useI18n();
  if (!hasThirdPartySources(sources)) return null;
  const l = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;
  const label = `${l("來源說明", "来源说明", "Source details")} · ${context}`;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-haspopup="dialog"
      onClick={(event) => {
        event.stopPropagation();
        onOpen({ sources, context });
      }}
      className={`relative inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full align-middle text-ink-muted transition-colors hover:bg-paper-warm hover:text-seal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/50 after:absolute after:-inset-1 after:content-[''] ${className}`}
    >
      <CircleAlert aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.8} />
    </button>
  );
}
