export type ButtonVariant =
  | "primary"
  | "secondary"
  | "subtle"
  | "sealSoft"
  | "ochreSoft"
  | "ochre"
  | "ghost";

export type ControlSize = "sm" | "md" | "lg";

const BTN_BASE =
  "inline-flex items-center justify-center gap-1.5 rounded-md border font-medium leading-none whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/40 disabled:cursor-not-allowed";

const BTN_SIZES: Record<ControlSize, string> = {
  sm: "h-7 px-2.5 text-xs",
  md: "h-8 px-3 text-xs",
  lg: "h-9 px-4 text-xs",
};

const BTN_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border-transparent bg-seal text-seal-on hover:bg-seal-hover disabled:border-paper-control disabled:bg-paper-warm disabled:text-ink-muted disabled:opacity-100",
  secondary:
    "border-paper-borderStrong bg-paper-elevated text-ink hover:border-seal/60 hover:text-seal disabled:opacity-50",
  subtle:
    "border-paper-border bg-paper text-ink-secondary hover:border-paper-borderStrong hover:text-ink disabled:opacity-50",
  sealSoft:
    "border-seal/35 bg-seal-soft text-seal hover:bg-seal hover:text-seal-on disabled:opacity-50",
  ochreSoft:
    "border-ochre/35 bg-ochre-soft text-ochre hover:bg-ochre hover:text-ochre-on disabled:opacity-50",
  ochre:
    "border-transparent bg-ochre text-ochre-on hover:opacity-90 disabled:opacity-50",
  ghost:
    "border-transparent bg-transparent text-ink-secondary hover:bg-paper-warm hover:text-ink disabled:opacity-50",
};

export function btnClass(variant: ButtonVariant = "subtle", size: ControlSize = "md"): string {
  return `${BTN_BASE} ${BTN_SIZES[size]} ${BTN_VARIANTS[variant]}`;
}

const ICON_BTN_SIZES: Record<ControlSize, string> = {
  sm: "h-7 w-7",
  md: "h-8 w-8",
  lg: "h-9 w-9",
};

export function iconBtnClass(size: ControlSize = "md"): string {
  return `inline-flex shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-paper-warm hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/40 ${ICON_BTN_SIZES[size]}`;
}

const INPUT_SIZES: Record<ControlSize, string> = {
  sm: "h-7 px-2.5 text-xs",
  md: "h-8 px-3 text-xs",
  lg: "h-9 px-3 text-sm",
};

export function inputClass(size: ControlSize = "md"): string {
  return `rounded-md border border-paper-control bg-paper-elevated text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30 ${INPUT_SIZES[size]}`;
}

const SELECT_SIZES: Record<ControlSize, string> = {
  sm: "h-7 px-2 text-xs",
  md: "h-8 px-2.5 text-xs",
  lg: "h-9 px-3 text-sm",
};

export function selectClass(size: ControlSize = "md"): string {
  return `rounded-md border border-paper-control bg-paper-elevated text-ink-secondary focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30 ${SELECT_SIZES[size]}`;
}

export type UnderlineTabSize = "header" | "mobileHeader" | "bar" | "md" | "sm";

const UNDERLINE_TAB_SIZES: Record<UnderlineTabSize, string> = {
  header: "h-14 text-[13.5px]",
  mobileHeader: "h-10 text-[12.5px]",
  bar: "h-10 text-xs",
  md: "h-9 text-xs",
  sm: "h-8 text-xs",
};

export function underlineTabClass(
  active: boolean,
  size: UnderlineTabSize = "md",
  accentText = false,
): string {
  const activeTone = accentText
    ? "border-seal font-medium text-seal"
    : "border-seal font-medium text-ink";
  return `inline-flex shrink-0 items-center gap-1.5 -mb-px border-b-2 leading-none whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/40 ${UNDERLINE_TAB_SIZES[size]} ${
    active
      ? activeTone
      : "border-transparent text-ink-secondary hover:border-paper-borderStrong hover:text-ink"
  }`;
}

export const SEGMENTED_TRACK =
  "inline-flex h-8 items-stretch divide-x divide-paper-border overflow-hidden rounded-md border border-paper-border bg-paper-elevated text-xs";

export function segmentedItemClass(active: boolean): string {
  return `inline-flex items-center justify-center gap-1 px-2.5 leading-none whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-seal/40 disabled:opacity-40 disabled:cursor-not-allowed ${
    active
      ? "bg-seal-soft font-medium text-seal"
      : "text-ink-secondary hover:bg-paper-warm/70 hover:text-ink"
  }`;
}

export const SURFACE_CARD = "rounded-lg border border-paper-border bg-paper";
