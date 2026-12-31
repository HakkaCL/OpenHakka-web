import { useEffect, useRef, useState } from "react";
import { Monitor, Moon, SlidersHorizontal, Sun, X } from "lucide-react";
import type { DialectMeta, Locale, NotationMode, ThemeMode } from "../types";
import {
  getNotationFamily,
  NOTATION_FAMILIES,
} from "../engine/phonology";
import { formatDialectName, formatShortDialectTag } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { useDialogFocus } from "../engine/a11y";
import { AppLink } from "./AppLink";
import {
  btnClass,
  iconBtnClass,
  SEGMENTED_TRACK,
  segmentedItemClass,
  underlineTabClass,
} from "./ui/controls";

export type RouteName = "dict" | "word" | "char" | "guide" | "annotate" | "review" | "about" | "notfound";

interface HeaderProps {
  route: RouteName;
  navigate: (path: string) => void;
  dialects: DialectMeta[];
  activeDialect: string;
  setActiveDialect: (slug: string) => void;
  notation: NotationMode;
  setNotation: (mode: NotationMode) => void;
  nlFuzzy: boolean;
  setNlFuzzy: (v: boolean) => void;
  locale: Locale;
  setLocale: (loc: Locale) => void;
  dark: boolean;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  cycleTheme: () => void;
}

const SHORT_NOTATION: Record<NotationMode, { zh: string; zhHans: string; en: string }> = {
  hpp: { zh: "客拼", zhHans: "客拼", en: "H++" },
  hpp_diacritic: { zh: "調符", zhHans: "调符", en: "Diac." },
  toneless: { zh: "無調", zhHans: "无调", en: "Toneless" },
  ipa: { zh: "IPA", zhHans: "IPA", en: "IPA" },
  ipa_narrow: { zh: "嚴式 IPA", zhHans: "严式 IPA", en: "Narrow" },
  ipa_value: { zh: "五度", zhHans: "五度", en: "Values" },
  ipa_chao: { zh: "趙號", zhHans: "赵号", en: "Chao" },
  gd: { zh: "廣拼", zhHans: "广拼", en: "GD60" },
  hkilang: { zh: "HKILANG", zhHans: "HKILANG", en: "HKILANG" },
  hkilang_numeric: { zh: "HK 1–6", zhHans: "HK 1–6", en: "HK 1–6" },
};

const LOCALE_CHOICES: ReadonlyArray<{
  loc: Locale;
  label: string;
  short: string;
}> = [
  { loc: "zh-Hant", label: "繁體中文", short: "繁" },
  { loc: "zh-Hans", label: "简体中文", short: "简" },
  { loc: "en", label: "English", short: "EN" },
];

export function Header(props: HeaderProps) {
  const { t, locale } = useI18n();
  const [prefsOpen, setPrefsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const themeRadioRefs = useRef<Record<ThemeMode, HTMLButtonElement | null>>({
    system: null,
    light: null,
    dark: null,
  });

  useDialogFocus(prefsOpen, panelRef, () => setPrefsOpen(false));

  useEffect(() => {
    if (!prefsOpen) return;
    const onDown = (e: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPrefsOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("pointerdown", onDown);
    };
  }, [prefsOpen]);

  const activeDialectMeta = props.dialects.find((d) => d.slug === props.activeDialect);
  const dialectSummary = activeDialectMeta
    ? formatDialectName(activeDialectMeta, locale)
    : props.activeDialect;
  const dialectShortSummary = activeDialectMeta
    ? formatShortDialectTag(activeDialectMeta.slug, activeDialectMeta.nameEn, locale)
    : props.activeDialect.slice(0, 2);
  const notationSummary =
    locale === "en"
      ? SHORT_NOTATION[props.notation].en
      : locale === "zh-Hans"
        ? SHORT_NOTATION[props.notation].zhHans
        : SHORT_NOTATION[props.notation].zh;

  const isDictActive = props.route === "dict" || props.route === "word" || props.route === "char";

  const pillClass = (active: boolean) => underlineTabClass(active, "header", true);

  return (
    <header className="no-print sticky top-0 z-30 border-b border-paper-border bg-paper/95 backdrop-blur-md">
      <div className="relative mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-4 sm:gap-3 sm:px-6">
        {/* Left: Brand Lockup */}
        <AppLink
          to="/"
          onNavigate={props.navigate}
          className="group flex min-w-0 flex-1 items-center gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/60 sm:flex-none sm:shrink-0 sm:gap-2.5"
        >
          <img
            src={props.dark ? "/hakkacl-symbol-on-dark.svg" : "/hakkacl-symbol-color.svg"}
            alt=""
            width={30}
            height={30}
            className="h-7 w-7 shrink-0 sm:h-[30px] sm:w-[30px]"
          />
          <span className="truncate font-serif text-sm font-semibold tracking-tight text-ink group-hover:text-seal transition-colors sm:text-[16px]">
            {t.navTitle}
          </span>
        </AppLink>

        {/* Center: Zero-Box Editorial Underline Nav */}
        <nav
          aria-label={t.primaryNavAria}
          className="hidden lg:flex h-14 items-stretch gap-6"
        >
          <AppLink
            to="/"
            onNavigate={props.navigate}
            aria-current={isDictActive ? "page" : undefined}
            className={pillClass(isDictActive)}
          >
            {t.navDict}
          </AppLink>
          <AppLink
            to="/guide"
            onNavigate={props.navigate}
            aria-current={props.route === "guide" ? "page" : undefined}
            className={pillClass(props.route === "guide")}
          >
            {t.navGuide}
          </AppLink>
          <AppLink
            to="/annotate"
            onNavigate={props.navigate}
            aria-current={props.route === "annotate" ? "page" : undefined}
            className={pillClass(props.route === "annotate")}
          >
            {t.navAnnotate}
          </AppLink>
          <AppLink
            to="/review"
            onNavigate={props.navigate}
            aria-current={props.route === "review" ? "page" : undefined}
            className={pillClass(props.route === "review")}
          >
            {t.navReview}
          </AppLink>
        </nav>

        {/* Right: Utilities & Phonology Preferences Popover */}
        <div className="flex shrink-0 items-center gap-1.5 text-xs sm:gap-2">
          {/* Phonology Preferences Trigger + Popover */}
          <div className="sm:relative" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setPrefsOpen((v) => !v)}
              aria-expanded={prefsOpen}
              aria-haspopup="dialog"
              aria-controls="header-prefs-dialog"
              aria-label={`${t.settingsLabel}: ${dialectSummary} · ${notationSummary}`}
              className={`${btnClass(prefsOpen ? "sealSoft" : "subtle", "md")} h-9 sm:h-8 px-2.5 sm:px-3 font-normal`}
              title={t.settingsLabel}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden font-medium">{dialectShortSummary}</span>
              <span className="hidden sm:inline font-medium">{dialectSummary}</span>
              <span className="text-ink-muted">·</span>
              <span className="font-mono text-[11px]">{notationSummary}</span>
            </button>

            {prefsOpen && (
              <>
              <div
                aria-hidden="true"
                onClick={() => setPrefsOpen(false)}
                className="fixed inset-0 top-14 z-40 bg-ink/25 sm:bg-transparent"
              />
              <div
                id="header-prefs-dialog"
                ref={panelRef}
                role="dialog"
                aria-modal="true"
                aria-label={t.settingsLabel}
                className="absolute left-3 right-3 top-full mt-2 max-h-[calc(100dvh-76px)] overflow-y-auto overscroll-contain rounded-lg border border-paper-borderStrong bg-paper-elevated p-4 shadow-card z-50 space-y-4 sm:left-auto sm:right-0 sm:w-[340px] sm:max-h-[calc(100dvh-80px)]"
              >
                <div className="flex items-center justify-between border-b border-paper-border pb-2.5 sm:hidden">
                  <span className="text-xs font-semibold text-ink">{t.settingsLabel}</span>
                  <button
                    type="button"
                    onClick={() => setPrefsOpen(false)}
                    aria-label={t.closeLabel}
                    className={iconBtnClass("lg")}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="sm:hidden">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                    {t.localeGroupAria}
                  </div>
                  <div role="group" aria-label={t.localeGroupAria} className="grid grid-cols-3 gap-1.5">
                    {LOCALE_CHOICES.map(({ loc, label }) => {
                      const active = props.locale === loc;
                      return (
                        <button
                          key={loc}
                          type="button"
                          lang={loc}
                          title={label}
                          aria-label={label}
                          aria-pressed={active}
                          onClick={() => props.setLocale(loc)}
                          className={`inline-flex h-8 items-center justify-center rounded-md border px-2.5 text-xs leading-none transition-colors ${
                            active
                              ? "border-seal/40 bg-seal-soft font-medium text-seal"
                              : "border-transparent bg-transparent text-ink-secondary hover:bg-paper-warm/70 hover:text-ink"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                    {t.dialectLabel}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {props.dialects.map((d) => {
                      const active = d.slug === props.activeDialect;
                      return (
                        <button
                          key={d.slug}
                          type="button"
                          aria-pressed={active}
                          onClick={() => props.setActiveDialect(d.slug)}
                          className={`inline-flex h-8 items-center justify-start rounded-md border px-2.5 text-left text-xs leading-none transition-colors ${
                            active
                              ? "border-seal/40 bg-seal-soft font-medium text-seal"
                              : "border-transparent bg-transparent text-ink-secondary hover:bg-paper-warm/70 hover:text-ink"
                          }`}
                        >
                          {formatDialectName(d, locale)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-paper-border pt-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                      {t.notationLabel}
                    </span>
                    <AppLink
                      to="/guide"
                      onNavigate={(p) => {
                        setPrefsOpen(false);
                        props.navigate(p);
                      }}
                      className="text-[11px] text-seal hover:text-seal-hover transition-colors"
                    >
                      {t.guideLinkLabel} ↗
                    </AppLink>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {NOTATION_FAMILIES.map((family) => {
                      const activeFamily = getNotationFamily(props.notation);
                      const isActive = family.id === activeFamily.id;
                      const label =
                        locale === "en" ? family.en : locale === "zh-Hans" ? family.zhHans : family.zh;
                      return (
                        <button
                          key={family.id}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => {
                            if (!isActive) props.setNotation(family.styles[0].mode);
                          }}
                          className={`inline-flex h-8 items-center justify-start rounded-md border px-2.5 text-left text-xs leading-none transition-colors ${
                            isActive
                              ? "border-seal/40 bg-seal-soft font-medium text-seal"
                              : "border-transparent bg-transparent text-ink-secondary hover:bg-paper-warm/70 hover:text-ink"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  {(() => {
                    const activeFamily = getNotationFamily(props.notation);
                    if (activeFamily.styles.length <= 1) return null;
                    return (
                      <div className="mt-2.5 rounded-md bg-paper-warm/60 p-2 space-y-1.5">
                        <div className="text-[11px] font-medium tracking-[0.06em] text-ink-muted">
                          {locale === "en"
                            ? "Tone / Detail Style"
                            : locale === "zh-Hans"
                              ? "声调／标记样式"
                              : "聲調／標記樣式"}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeFamily.styles.map((styleOpt) => {
                            const active = props.notation === styleOpt.mode;
                            const label =
                              locale === "en"
                                ? styleOpt.en
                                : locale === "zh-Hans"
                                  ? styleOpt.zhHans
                                  : styleOpt.zh;
                            return (
                              <button
                                key={styleOpt.mode}
                                type="button"
                                aria-pressed={active}
                                onClick={() => props.setNotation(styleOpt.mode)}
                                className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11px] leading-none transition-colors ${
                                  active
                                    ? "border-seal/40 bg-paper-elevated font-medium text-seal shadow-sheet"
                                    : "border-transparent text-ink-secondary hover:bg-paper-elevated/60 hover:text-ink"
                                }`}
                              >
                                <span>{label}</span>
                                <span
                                  className={`font-ipa text-[11px] ${
                                    active ? "text-seal" : "text-ink-muted"
                                  }`}
                                >
                                  {styleOpt.sample}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex items-center justify-between border-t border-paper-border pt-3">
                  <span id="header-nl-fuzzy-label" className="text-xs text-ink-secondary">
                    {t.nlFuzzyLabel}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={props.nlFuzzy}
                    aria-labelledby="header-nl-fuzzy-label"
                    onClick={() => props.setNlFuzzy(!props.nlFuzzy)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                      props.nlFuzzy
                        ? "border-seal bg-seal"
                        : "border-paper-borderStrong bg-paper-warm"
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
                        props.nlFuzzy ? "translate-x-[18px]" : "translate-x-[2px]"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-paper-border pt-3">
                  <span className="text-xs text-ink-secondary shrink-0">
                    {locale === "en" ? "Theme" : locale === "zh-Hans" ? "外观" : "外觀"}
                  </span>
                  {(() => {
                    const options = [
                      { mode: "system" as ThemeMode, zh: "跟隨設備", zhHans: "跟随设备", en: "System", Icon: Monitor },
                      { mode: "light" as ThemeMode, zh: "淺色", zhHans: "浅色", en: "Light", Icon: Sun },
                      { mode: "dark" as ThemeMode, zh: "深色", zhHans: "深色", en: "Dark", Icon: Moon },
                    ] as const;
                    return (
                      <div
                        role="radiogroup"
                        aria-label={locale === "en" ? "Theme" : locale === "zh-Hans" ? "外观" : "外觀"}
                        className={`${SEGMENTED_TRACK} text-[11px]`}
                      >
                        {options.map(({ mode, zh, zhHans, en, Icon }, idx) => {
                          const active = props.themeMode === mode;
                          return (
                            <button
                              key={mode}
                              ref={(el) => {
                                themeRadioRefs.current[mode] = el;
                              }}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              tabIndex={active ? 0 : -1}
                              onClick={() => props.setThemeMode(mode)}
                              onKeyDown={(e) => {
                                let nextIdx = -1;
                                if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                                  nextIdx = (idx + 1) % options.length;
                                } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                                  nextIdx = (idx - 1 + options.length) % options.length;
                                }
                                if (nextIdx >= 0) {
                                  e.preventDefault();
                                  const nextMode = options[nextIdx].mode;
                                  props.setThemeMode(nextMode);
                                  themeRadioRefs.current[nextMode]?.focus();
                                }
                              }}
                              className={`${segmentedItemClass(active)} px-2`}
                            >
                              <Icon className="h-3 w-3 shrink-0" />
                              <span>{locale === "en" ? en : locale === "zh-Hans" ? zhHans : zh}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
              </>
            )}
          </div>

          <span aria-hidden="true" className="hidden sm:block h-4 w-px bg-paper-border" />

          {/* Borderless Editorial Locale Switcher */}
          <div
            role="group"
            aria-label={t.localeGroupAria}
            className="hidden h-8 items-center gap-0.5 text-xs sm:inline-flex"
          >
            {LOCALE_CHOICES.map(({ loc, label, short }) => (
              <button
                key={loc}
                type="button"
                lang={loc}
                title={label}
                aria-label={label}
                aria-pressed={props.locale === loc}
                onClick={() => props.setLocale(loc)}
                className={`inline-flex h-7 min-w-[26px] items-center justify-center rounded-md px-1.5 leading-none transition-colors ${
                  props.locale === loc
                    ? "bg-paper-warm font-semibold text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {short}
              </button>
            ))}
          </div>

          {/* Theme Mode Cycle Button (System -> Light -> Dark) */}
          {(() => {
            const themeLabel =
              props.themeMode === "system"
                ? locale === "en"
                  ? "Theme: System (click for Light)"
                  : locale === "zh-Hans"
                    ? "外观：跟随设备（点击切换浅色）"
                    : "外觀：跟隨設備（點擊切換淺色）"
                : props.themeMode === "light"
                  ? locale === "en"
                    ? "Theme: Light (click for Dark)"
                    : locale === "zh-Hans"
                      ? "外观：浅色（点击切换深色）"
                      : "外觀：淺色（點擊切換深色）"
                  : locale === "en"
                    ? "Theme: Dark (click for System)"
                    : locale === "zh-Hans"
                      ? "外观：深色（点击切换跟随设备）"
                      : "外觀：深色（點擊切換跟隨設備）";
            return (
              <button
                type="button"
                onClick={props.cycleTheme}
                aria-label={themeLabel}
                title={themeLabel}
                className={`hidden sm:inline-flex ${iconBtnClass("md")} text-ink-secondary`}
              >
                {props.themeMode === "system" ? (
                  <Monitor className="h-3.5 w-3.5" />
                ) : props.themeMode === "light" ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>
            );
          })()}
        </div>
      </div>

      {/* Slim Mobile-only Underline Route Tabs */}
      <nav
        aria-label={t.mobileNavAria}
        className="flex lg:hidden items-stretch gap-5 overflow-x-auto border-t border-paper-border/70 px-4"
      >
        <AppLink
          to="/"
          onNavigate={props.navigate}
          aria-current={isDictActive ? "page" : undefined}
          className={underlineTabClass(isDictActive, "mobileHeader", true)}
        >
          {t.navDict}
        </AppLink>
        <AppLink
          to="/guide"
          onNavigate={props.navigate}
          aria-current={props.route === "guide" ? "page" : undefined}
          className={underlineTabClass(props.route === "guide", "mobileHeader", true)}
        >
          {t.navGuide}
        </AppLink>
        <AppLink
          to="/annotate"
          onNavigate={props.navigate}
          aria-current={props.route === "annotate" ? "page" : undefined}
          className={underlineTabClass(props.route === "annotate", "mobileHeader", true)}
        >
          {t.navAnnotate}
        </AppLink>
        <AppLink
          to="/review"
          onNavigate={props.navigate}
          aria-current={props.route === "review" ? "page" : undefined}
          className={underlineTabClass(props.route === "review", "mobileHeader", true)}
        >
          {t.navReview}
        </AppLink>
      </nav>
    </header>
  );
}
