import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Copy, ExternalLink, Send, X } from "lucide-react";
import type { Manifest } from "../types";
import {
  buildGitHubFallbackUrl,
  formatContributionPlainText,
  validateContributionPayload,
  type CleanContribution,
  type ContributionApiConfig,
  type ContributionMode,
  type ContributionSubmitResult,
  type ContributionTrigger,
  type CorrectionKind,
} from "../engine/contribution";
import type { SubmittedContribution } from "../engine/userStorage";
import { formatDialectName } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";

interface Props {
  trigger: ContributionTrigger | null;
  manifest: Manifest;
  activeDialect: string;
  dark: boolean;
  onClose: () => void;
  onSubmitted: (item: SubmittedContribution) => void;
}

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "light" | "dark" | "auto";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

let cachedConfigPromise: Promise<ContributionApiConfig> | null = null;
let turnstileScriptPromise: Promise<void> | null = null;

function fetchApiConfig(): Promise<ContributionApiConfig> {
  if (!cachedConfigPromise) {
    cachedConfigPromise = fetch("/api/contribute")
      .then((res) => (res.ok ? (res.json() as Promise<ContributionApiConfig>) : { enabled: false, turnstileSiteKey: null }))
      .catch(() => ({ enabled: false, turnstileSiteKey: null }));
  }
  return cachedConfigPromise;
}

function loadTurnstileScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if ((window as unknown as { turnstile?: TurnstileApi }).turnstile) return Promise.resolve();
  if (!turnstileScriptPromise) {
    turnstileScriptPromise = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Turnstile script failed to load"));
      document.head.appendChild(s);
    });
  }
  return turnstileScriptPromise;
}

const CORRECTION_KINDS: CorrectionKind[] = ["reading", "gloss", "example", "variant", "other"];

export function ContributionDrawer(props: Props) {
  const { locale } = useI18n();
  const trigger = props.trigger;

  const [config, setConfig] = useState<ContributionApiConfig | null>(null);
  const [headword, setHeadword] = useState("");
  const [dialect, setDialect] = useState(props.activeDialect);
  const [customDialect, setCustomDialect] = useState("");
  const [correctionKind, setCorrectionKind] = useState<CorrectionKind>("reading");
  const [suggestedReading, setSuggestedReading] = useState("");
  const [mandarin, setMandarin] = useState("");
  const [zhGloss, setZhGloss] = useState("");
  const [enGloss, setEnGloss] = useState("");
  const [exampleHak, setExampleHak] = useState("");
  const [exampleZh, setExampleZh] = useState("");
  const [note, setNote] = useState("");
  const [contributor, setContributor] = useState("");
  const [ccByConsent, setCcByConsent] = useState(false);
  const [website, setWebsite] = useState(""); // honeypot
  const [showOptional, setShowOptional] = useState(false);

  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<ContributionSubmitResult | null>(null);
  const [copiedFallback, setCopiedFallback] = useState(false);

  const openedAtRef = useRef<number>(Date.now());
  const turnstileBoxRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  const copy = useMemo(() => {
    if (locale === "en") {
      return {
        titles: {
          "new-gloss": "Add Definition",
          correction: "Suggest Correction",
          "new-word": "Contribute New Word",
          "char-correction": "Suggest Character Reading",
        } satisfies Record<ContributionMode, string>,
        subtitle: "No GitHub account required — takes about 15 seconds.",
        headword: "Headword",
        headwordPlaceholder: "e.g. 食晏",
        dialect: "Your Hakka variety",
        dialectOther: "Other (specify location)",
        customDialectPlaceholder: "e.g. Zijin, Heyuan",
        currentReading: "Current reading",
        contextReadings: "Reference readings",
        kindLabel: "What needs updating?",
        kinds: {
          reading: "Reading",
          gloss: "Definition",
          example: "Example",
          variant: "Variant",
          other: "Other",
        } satisfies Record<CorrectionKind, string>,
        mandarin: "Mandarin equivalent",
        mandarinPlaceholder: "e.g. 吃午飯",
        zhGloss: "Chinese definition",
        zhGlossPlaceholder: "Explain in one short sentence…",
        suggestedReading: "Suggested reading (homophone OK)",
        suggestedReadingPlaceholder: "e.g. bod7 or sounds like 「撥」",
        correctionNote: "Correction / explanation",
        correctionNotePlaceholder: "Tell us what should be changed and why…",
        moreOptional: "More optional fields (reading / example / English / nickname)",
        hideOptional: "Hide optional fields",
        exampleHak: "Hakka example sentence",
        exampleZh: "Mandarin translation",
        enGloss: "English gloss",
        note: "Extra note",
        contributor: "Public attribution nickname (do NOT enter private email or phone)",
        contributorPlaceholder: "Optional — shown publicly in contributor credits",
        consent:
          "I confirm this comes from my own native knowledge or original notes (not copied from copyrighted dictionaries) and agree to license it under CC BY 4.0.",
        submit: "Submit contribution",
        submitting: "Submitting…",
        successTitle: (n: number) => `Thank you! Recorded as #${n}.`,
        successSub: "It will be reviewed and merged into the open dictionary.",
        viewRecord: "View public record",
        nextEntry: "Next blank entry",
        done: "Done",
        fallbackHint: "You can also send this prefilled draft via GitHub or copy it:",
        fallbackGithub: "Open prefilled GitHub issue",
        copyDraft: "Copy draft",
        copied: "Copied",
        notConfiguredNotice:
          "Direct server submission is not enabled yet — submitting will give you a one-click copy/GitHub fallback.",
        turnstileWait: "Please complete the quick security check below.",
        close: "Close",
      };
    }
    if (locale === "zh-Hans") {
      return {
        titles: {
          "new-gloss": "补充释义",
          correction: "反馈修订",
          "new-word": "贡献新词",
          "char-correction": "纠正／补充字音",
        } satisfies Record<ContributionMode, string>,
        subtitle: "无需注册 GitHub 账号，约 15 秒即可提交。",
        headword: "词头",
        headwordPlaceholder: "如：食晏",
        dialect: "你熟悉的方言腔",
        dialectOther: "其他腔调（自填地名）",
        customDialectPlaceholder: "如：广东河源紫金",
        currentReading: "当前读音",
        contextReadings: "各腔参考读音",
        kindLabel: "问题类型",
        kinds: {
          reading: "读音有误",
          gloss: "释义补充",
          example: "新增例句",
          variant: "异形写法",
          other: "其他",
        } satisfies Record<CorrectionKind, string>,
        mandarin: "普通话对应",
        mandarinPlaceholder: "如：吃午饭",
        zhGloss: "中文释义",
        zhGlossPlaceholder: "用一两句话说明意思或用法…",
        suggestedReading: "建议读音（不会客拼可直接写同音字）",
        suggestedReadingPlaceholder: "如：bod7 或读如「拨」",
        correctionNote: "修订说明 / 中文释义",
        correctionNotePlaceholder: "告诉我们哪里需要修正或补充…",
        moreOptional: "更多选填：读音 / 例句 / 英文 / 署名",
        hideOptional: "收起选填项",
        exampleHak: "客语例句",
        exampleZh: "例句普通话译文",
        enGloss: "英文释义",
        note: "补充备注",
        contributor: "公开致谢署名（昵称，请勿填写邮箱或手机号）",
        contributorPlaceholder: "可选，将公开显示在贡献记录中",
        consent:
          "我确认以上内容基于个人母语知识或原创整理（非复制受版权保护辞书），并同意以 CC BY 4.0 开放授权收录。",
        submit: "提交贡献",
        submitting: "提交中…",
        successTitle: (n: number) => `感谢贡献！已记录为 #${n}`,
        successSub: "维护者核对后会合入开放词典。",
        viewRecord: "查看公开记录",
        nextEntry: "继续补充下一条",
        done: "完成",
        fallbackHint: "也可直接复制内容或改用 GitHub 预填提交：",
        fallbackGithub: "改用 GitHub 预填提交",
        copyDraft: "复制投稿内容",
        copied: "已复制",
        notConfiguredNotice: "站内直传接口尚未配置密钥，提交失败时可一键复制或改用 GitHub 预填提交。",
        turnstileWait: "请先完成下方的安全验证。",
        close: "关闭",
      };
    }
    return {
      titles: {
        "new-gloss": "補充釋義",
        correction: "反饋修訂",
        "new-word": "貢獻新詞",
        "char-correction": "糾正／補充字音",
      } satisfies Record<ContributionMode, string>,
      subtitle: "無需註冊 GitHub 帳號，約 15 秒即可提交。",
      headword: "詞頭",
      headwordPlaceholder: "如：食晏",
      dialect: "你熟悉的方言腔",
      dialectOther: "其他腔調（自填地名）",
      customDialectPlaceholder: "如：廣東河源紫金",
      currentReading: "目前讀音",
      contextReadings: "各腔參考讀音",
      kindLabel: "問題類型",
      kinds: {
        reading: "讀音有誤",
        gloss: "釋義補充",
        example: "新增例句",
        variant: "異形寫法",
        other: "其他",
      } satisfies Record<CorrectionKind, string>,
      mandarin: "普通話對應",
      mandarinPlaceholder: "如：吃午飯",
      zhGloss: "中文釋義",
      zhGlossPlaceholder: "用一兩句話說明意思或用法…",
      suggestedReading: "建議讀音（不會客拼可直接寫同音字）",
      suggestedReadingPlaceholder: "如：bod7 或讀如「撥」",
      correctionNote: "修訂說明 / 中文釋義",
      correctionNotePlaceholder: "告訴我們哪裡需要修正或補充…",
      moreOptional: "更多選填：讀音 / 例句 / 英文 / 署名",
      hideOptional: "收合選填項",
      exampleHak: "客語例句",
      exampleZh: "例句普通話譯文",
      enGloss: "英文釋義",
      note: "補充備註",
      contributor: "公開致謝署名（暱稱，請勿填寫信箱或手機號）",
      contributorPlaceholder: "可選，將公開顯示於貢獻記錄中",
      consent:
        "我確認以上內容基於個人母語知識或原創整理（非複製受版權保護辭書），並同意以 CC BY 4.0 開放授權收錄。",
      submit: "提交貢獻",
      submitting: "提交中…",
      successTitle: (n: number) => `感謝貢獻！已記錄為 #${n}`,
      successSub: "維護者核對後會合入開放詞典。",
      viewRecord: "查看公開記錄",
      nextEntry: "繼續補充下一條",
      done: "完成",
      fallbackHint: "也可直接複製內容或改用 GitHub 預填提交：",
      fallbackGithub: "改用 GitHub 預填提交",
      copyDraft: "複製投稿內容",
      copied: "已複製",
      notConfiguredNotice: "站內直傳介面尚未啟用金鑰，提交失敗時可一鍵複製或改用 GitHub 預填提交。",
      turnstileWait: "請先完成下方的安全驗證。",
      close: "關閉",
    };
  }, [locale]);

  useEffect(() => {
    if (!trigger) return;
    fetchApiConfig().then(setConfig);
  }, [trigger]);

  useEffect(() => {
    if (!trigger) return;
    openedAtRef.current = Date.now();
    setHeadword(trigger.headword);
    setDialect(trigger.dialect || props.activeDialect || "huiyang");
    setCustomDialect("");
    setCorrectionKind(trigger.mode === "char-correction" ? "reading" : "gloss");
    setSuggestedReading("");
    setMandarin("");
    setZhGloss("");
    setEnGloss("");
    setExampleHak("");
    setExampleZh("");
    setNote("");
    setWebsite("");
    setCcByConsent(false);
    setShowOptional(false);
    setErrorMsg(null);
    setSubmitted(null);
    setCopiedFallback(false);
    setTurnstileToken("");
    const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
    if (api && widgetIdRef.current) {
      try {
        api.reset(widgetIdRef.current);
      } catch {
        // ignore
      }
    }
  }, [trigger, props.activeDialect]);

  useEffect(() => {
    if (!trigger) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [trigger, props.onClose]);

  useEffect(() => {
    if (!trigger || submitted || !config?.turnstileSiteKey || !turnstileBoxRef.current) return;
    let alive = true;
    loadTurnstileScript()
      .then(() => {
        if (!alive || !turnstileBoxRef.current) return;
        const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
        if (!api) return;
        if (widgetIdRef.current) {
          try {
            api.remove(widgetIdRef.current);
          } catch {
            // ignore
          }
          widgetIdRef.current = null;
        }
        widgetIdRef.current = api.render(turnstileBoxRef.current, {
          sitekey: config.turnstileSiteKey!,
          theme: props.dark ? "dark" : "light",
          callback: (token) => setTurnstileToken(token),
          "expired-callback": () => setTurnstileToken(""),
          "error-callback": () => setTurnstileToken(""),
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
      const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
      if (api && widgetIdRef.current) {
        try {
          api.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [trigger, submitted, config?.turnstileSiteKey, props.dark]);

  if (!trigger) return null;

  const isCorrection = trigger.mode === "correction" || trigger.mode === "char-correction";
  const headwordLocked = trigger.mode !== "new-word" && trigger.headword.length > 0;

  const buildCurrentClean = (): CleanContribution => ({
    mode: trigger.mode,
    headword: headword.trim() || trigger.headword,
    dialect,
    ...(dialect === "other" && customDialect.trim() ? { customDialect: customDialect.trim() } : {}),
    ...(isCorrection ? { correctionKind } : {}),
    ...(trigger.currentReading ? { currentReading: trigger.currentReading } : {}),
    ...(suggestedReading.trim() ? { suggestedReading: suggestedReading.trim() } : {}),
    ...(mandarin.trim() ? { mandarin: mandarin.trim() } : {}),
    ...(zhGloss.trim() ? { zhGloss: zhGloss.trim() } : {}),
    ...(enGloss.trim() ? { enGloss: enGloss.trim() } : {}),
    ...(exampleHak.trim() ? { exampleHak: exampleHak.trim() } : {}),
    ...(exampleZh.trim() ? { exampleZh: exampleZh.trim() } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
    ...(contributor.trim() ? { contributor: contributor.trim() } : {}),
    ccByConsent: true,
    ...(trigger.contextDialects ? { contextDialects: trigger.contextDialects } : {}),
    ...(trigger.fieldworkPts !== undefined ? { fieldworkPts: trigger.fieldworkPts } : {}),
  });

  const handleCopyFallback = () => {
    const text = formatContributionPlainText(buildCurrentClean());
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedFallback(true);
    window.setTimeout(() => setCopiedFallback(false), 1800);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || submitted) return;
    setErrorMsg(null);

    const payload = {
      mode: trigger.mode,
      headword,
      dialect,
      customDialect,
      correctionKind: isCorrection ? correctionKind : undefined,
      currentReading: trigger.currentReading,
      suggestedReading,
      mandarin,
      zhGloss,
      enGloss,
      exampleHak,
      exampleZh,
      note,
      contributor,
      ccByConsent,
      contextDialects: trigger.contextDialects,
      fieldworkPts: trigger.fieldworkPts,
      website,
      turnstileToken,
      elapsedMs: Date.now() - openedAtRef.current,
    };

    const validated = validateContributionPayload(payload);
    if (!validated.ok) {
      setErrorMsg(validated.error);
      return;
    }
    if (config?.turnstileSiteKey && !turnstileToken) {
      setErrorMsg(copy.turnstileWait);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/contribute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<ContributionSubmitResult> & {
        error?: string;
      };
      if (!res.ok || !data.issueNumber || !data.issueUrl) {
        setErrorMsg(data.error || `HTTP ${res.status}`);
        const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
        if (api && widgetIdRef.current) {
          try {
            api.reset(widgetIdRef.current);
          } catch {
            // ignore
          }
          setTurnstileToken("");
        }
        return;
      }
      const result: ContributionSubmitResult = {
        issueNumber: data.issueNumber,
        issueUrl: data.issueUrl,
      };
      setSubmitted(result);
      props.onSubmitted({
        headword: validated.data.headword,
        issueNumber: result.issueNumber,
        issueUrl: result.issueUrl,
        submittedAt: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="absolute inset-0 bg-ink/40 backdrop-blur-[1px]"
        onClick={props.onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full w-full max-w-[500px] flex-col border-l border-paper-border bg-paper-elevated shadow-card">
        {/* Drawer header */}
        <div className="flex items-start justify-between gap-4 border-b border-paper-border px-5 py-4">
          <div>
            <h2 className="font-serif text-lg font-semibold text-ink">
              {copy.titles[trigger.mode]}
              {headwordLocked && (
                <span className="ml-2 font-serif text-seal">{trigger.headword}</span>
              )}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">{copy.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            aria-label={copy.close}
            className="rounded-full p-1.5 text-ink-muted transition-colors hover:bg-paper-warm hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {submitted ? (
            <div className="space-y-6 py-8 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-malachite" />
              <div className="space-y-1.5">
                <h3 className="font-serif text-xl font-semibold text-ink">
                  {copy.successTitle(submitted.issueNumber)}
                </h3>
                <p className="text-sm text-ink-secondary">{copy.successSub}</p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {trigger.onNext && (
                  <button
                    type="button"
                    onClick={trigger.onNext}
                    className="inline-flex items-center gap-1.5 rounded-full bg-seal px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-seal-hover"
                  >
                    {copy.nextEntry}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={props.onClose}
                  className="rounded-full border border-paper-border px-5 py-2 text-sm text-ink-secondary transition-colors hover:border-paper-borderStrong hover:text-ink"
                >
                  {copy.done}
                </button>
              </div>
              <div>
                <a
                  href={submitted.issueUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-ink-muted underline decoration-paper-borderStrong underline-offset-4 hover:text-seal"
                >
                  {copy.viewRecord} (#{submitted.issueNumber})
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ) : (
            <form id="contribution-form" onSubmit={handleSubmit} className="space-y-4">
              {config && !config.enabled && (
                <div className="rounded-lg border border-ochre/30 bg-ochre-soft/60 px-3 py-2 text-xs text-ink-secondary">
                  {copy.notConfiguredNotice}
                </div>
              )}

              {/* Context reference readings */}
              {(trigger.currentReading ||
                (trigger.contextDialects && Object.keys(trigger.contextDialects).length > 0)) && (
                <div className="rounded-lg border border-paper-border bg-paper px-3.5 py-2.5 text-xs space-y-1">
                  {trigger.currentReading && (
                    <div>
                      <span className="text-ink-muted">{copy.currentReading}：</span>
                      <span className="font-ipa text-seal">{trigger.currentReading}</span>
                    </div>
                  )}
                  {trigger.contextDialects && Object.keys(trigger.contextDialects).length > 0 && (
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      <span className="text-ink-muted">{copy.contextReadings}：</span>
                      {Object.entries(trigger.contextDialects).map(([slug, pron]) => {
                        const dm = props.manifest.dialects.find((d) => d.slug === slug);
                        return (
                          <span key={slug} className="text-ink-secondary">
                            {dm ? formatDialectName(dm, locale) : slug}{" "}
                            <span className="font-ipa text-seal">{pron}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Honeypot */}
              <div className="sr-only" aria-hidden="true">
                <label>
                  Website
                  <input
                    type="text"
                    name="website"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                  />
                </label>
              </div>

              {/* Headword */}
              {!headwordLocked && (
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-ink-secondary">
                    {copy.headword} <span className="text-seal">*</span>
                  </span>
                  <input
                    type="text"
                    required
                    value={headword}
                    onChange={(e) => setHeadword(e.target.value)}
                    placeholder={copy.headwordPlaceholder}
                    className="w-full rounded-lg border border-paper-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
                  />
                </label>
              )}

              {/* Correction kind segmented pills */}
              {isCorrection && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-ink-secondary">{copy.kindLabel}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CORRECTION_KINDS.map((k) => {
                      const active = correctionKind === k;
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setCorrectionKind(k)}
                          className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                            active
                              ? "border-seal/40 bg-seal-soft font-medium text-seal"
                              : "border-paper-border bg-paper text-ink-secondary hover:text-ink"
                          }`}
                        >
                          {copy.kinds[k]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Dialect selector */}
              <label className="block space-y-1">
                <span className="text-xs font-medium text-ink-secondary">{copy.dialect}</span>
                <select
                  value={dialect}
                  onChange={(e) => setDialect(e.target.value)}
                  className="w-full rounded-lg border border-paper-border bg-paper px-3 py-2 text-sm text-ink focus:border-seal focus:outline-none"
                >
                  {props.manifest.dialects.map((dm) => (
                    <option key={dm.slug} value={dm.slug}>
                      {formatDialectName(dm, locale)}
                    </option>
                  ))}
                  <option value="other">{copy.dialectOther}</option>
                </select>
              </label>

              {dialect === "other" && (
                <input
                  type="text"
                  value={customDialect}
                  onChange={(e) => setCustomDialect(e.target.value)}
                  placeholder={copy.customDialectPlaceholder}
                  className="w-full rounded-lg border border-paper-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
                />
              )}

              {/* Primary fields by mode */}
              {isCorrection ? (
                <>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">
                      {copy.suggestedReading}
                    </span>
                    <input
                      type="text"
                      value={suggestedReading}
                      onChange={(e) => setSuggestedReading(e.target.value)}
                      placeholder={copy.suggestedReadingPlaceholder}
                      className="w-full rounded-lg border border-paper-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">
                      {copy.correctionNote}
                    </span>
                    <textarea
                      rows={3}
                      value={zhGloss}
                      onChange={(e) => setZhGloss(e.target.value)}
                      placeholder={copy.correctionNotePlaceholder}
                      className="w-full rounded-lg border border-paper-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">{copy.mandarin}</span>
                    <input
                      type="text"
                      value={mandarin}
                      onChange={(e) => setMandarin(e.target.value)}
                      placeholder={copy.mandarinPlaceholder}
                      className="w-full rounded-lg border border-paper-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">{copy.zhGloss}</span>
                    <textarea
                      rows={3}
                      value={zhGloss}
                      onChange={(e) => setZhGloss(e.target.value)}
                      placeholder={copy.zhGlossPlaceholder}
                      className="w-full rounded-lg border border-paper-border bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
                    />
                  </label>
                </>
              )}

              {/* Progressive disclosure optional section */}
              <button
                type="button"
                onClick={() => setShowOptional((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-seal"
              >
                {showOptional ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                {showOptional ? copy.hideOptional : copy.moreOptional}
              </button>

              {showOptional && (
                <div className="space-y-3 rounded-lg border border-paper-border/80 bg-paper/60 p-3.5">
                  {!isCorrection && (
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-ink-secondary">
                        {copy.suggestedReading}
                      </span>
                      <input
                        type="text"
                        value={suggestedReading}
                        onChange={(e) => setSuggestedReading(e.target.value)}
                        placeholder={copy.suggestedReadingPlaceholder}
                        className="w-full rounded-lg border border-paper-border bg-paper-elevated px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
                      />
                    </label>
                  )}
                  {isCorrection && (
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-ink-secondary">{copy.mandarin}</span>
                      <input
                        type="text"
                        value={mandarin}
                        onChange={(e) => setMandarin(e.target.value)}
                        placeholder={copy.mandarinPlaceholder}
                        className="w-full rounded-lg border border-paper-border bg-paper-elevated px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
                      />
                    </label>
                  )}
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">{copy.exampleHak}</span>
                    <input
                      type="text"
                      value={exampleHak}
                      onChange={(e) => setExampleHak(e.target.value)}
                      className="w-full rounded-lg border border-paper-border bg-paper-elevated px-3 py-1.5 text-sm text-ink focus:border-seal focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">{copy.exampleZh}</span>
                    <input
                      type="text"
                      value={exampleZh}
                      onChange={(e) => setExampleZh(e.target.value)}
                      className="w-full rounded-lg border border-paper-border bg-paper-elevated px-3 py-1.5 text-sm text-ink focus:border-seal focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">{copy.enGloss}</span>
                    <input
                      type="text"
                      value={enGloss}
                      onChange={(e) => setEnGloss(e.target.value)}
                      className="w-full rounded-lg border border-paper-border bg-paper-elevated px-3 py-1.5 text-sm text-ink focus:border-seal focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">{copy.note}</span>
                    <textarea
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="w-full rounded-lg border border-paper-border bg-paper-elevated px-3 py-1.5 text-sm text-ink focus:border-seal focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">
                      {copy.contributor}
                    </span>
                    <input
                      type="text"
                      value={contributor}
                      onChange={(e) => setContributor(e.target.value)}
                      placeholder={copy.contributorPlaceholder}
                      className="w-full rounded-lg border border-paper-border bg-paper-elevated px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none"
                    />
                  </label>
                </div>
              )}

              {/* CC BY 4.0 consent */}
              <label className="flex items-start gap-2.5 pt-1 text-xs leading-relaxed text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={ccByConsent}
                  onChange={(e) => setCcByConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-paper-borderStrong text-seal focus:ring-seal"
                />
                <span>{copy.consent}</span>
              </label>

              {/* Managed Turnstile widget */}
              {config?.turnstileSiteKey && <div ref={turnstileBoxRef} className="pt-1" />}

              {/* Error + graceful fallback */}
              {errorMsg && (
                <div className="space-y-2 rounded-lg border border-seal/30 bg-seal-soft px-3.5 py-2.5 text-xs text-seal">
                  <p className="font-medium">{errorMsg}</p>
                  <p className="text-ink-secondary">{copy.fallbackHint}</p>
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    <a
                      href={buildGitHubFallbackUrl(buildCurrentClean())}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full border border-seal/40 bg-paper-elevated px-3 py-1 text-[11px] font-medium text-seal hover:bg-paper"
                    >
                      {copy.fallbackGithub}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyFallback}
                      className="inline-flex items-center gap-1 rounded-full border border-paper-border bg-paper-elevated px-3 py-1 text-[11px] text-ink-secondary hover:text-ink"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedFallback ? copy.copied : copy.copyDraft}
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Drawer footer */}
        {!submitted && (
          <div className="flex items-center justify-end gap-2.5 border-t border-paper-border bg-paper/60 px-5 py-3.5">
            <button
              type="button"
              onClick={props.onClose}
              className="rounded-full border border-paper-border px-4 py-1.5 text-xs text-ink-secondary transition-colors hover:border-paper-borderStrong hover:text-ink"
            >
              {copy.close}
            </button>
            <button
              type="submit"
              form="contribution-form"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-full bg-seal px-5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-seal-hover disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {submitting ? copy.submitting : copy.submit}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
