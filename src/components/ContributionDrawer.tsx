import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Copy, ExternalLink, Send, X } from "lucide-react";
import type { Manifest } from "../types";
import {
  buildGitHubFallbackUrl,
  formatContributionError,
  formatContributionPlainText,
  validateContributionPayload,
  type CleanContribution,
  type ContributionApiConfig,
  type ContributionMode,
  type ContributionSubmitResult,
  type ContributionTrigger,
  type CorrectionKind,
} from "../engine/contribution";
import {
  buildContributionReturnUrl,
  buildContributionHandoffUrl,
  CONTRIBUTION_SUBMITTED_EVENT,
  contributionDraftStorageKey,
  contributionSiteBaseUrl,
  createContributionHandoff,
  ContributionHandoffTooLargeError,
  type ContributionFormDraft,
  type ContributionSubmissionNotice,
} from "../engine/contributionHandoff";
import { useAnnounce, useDialogFocus } from "../engine/a11y";
import { copyToClipboard } from "../engine/clipboard";
import {
  clearContributionDraft,
  loadContributionDraft,
  saveContributionDraft,
  type SubmittedContribution,
} from "../engine/userStorage";
import { formatDialectName } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";
import { btnClass, iconBtnClass } from "./ui/controls";
import { isNativeApp, openExternalUrl } from "../platform/native";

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

let cachedConfig: ContributionApiConfig | null = null;
let inflightConfigPromise: Promise<ContributionApiConfig> | null = null;
let turnstileScriptPromise: Promise<void> | null = null;

function fetchApiConfig(): Promise<ContributionApiConfig> {
  if (isNativeApp()) {
    return Promise.resolve({ enabled: false, turnstileSiteKey: null });
  }
  if (cachedConfig?.enabled) return Promise.resolve(cachedConfig);
  if (!inflightConfigPromise) {
    inflightConfigPromise = fetch("/api/contribute", { cache: "no-store" })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<ContributionApiConfig>)
          : { enabled: false, turnstileSiteKey: null },
      )
      .catch(() => ({ enabled: false, turnstileSiteKey: null }))
      .then((cfg) => {
        inflightConfigPromise = null;
        if (cfg.enabled) cachedConfig = cfg;
        return cfg;
      });
  }
  return inflightConfigPromise;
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
  const { locale, t: msgs } = useI18n();
  const announce = useAnnounce();
  const trigger = props.trigger;
  const nativeHandoff = isNativeApp();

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
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<ContributionSubmitResult | null>(null);
  const [copiedFallback, setCopiedFallback] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const openedAtRef = useRef<number>(Date.now());
  const pendingNativeNextRef = useRef<{ headword: string; onNext: () => void } | null>(null);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const turnstileBoxRef = useRef<HTMLDivElement>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement>(null);
  const errorBannerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const draftKey = trigger ? `${trigger.mode}:${trigger.headword}` : "";

  const copy = useMemo(() => {
    if (locale === "en") {
      return {
        titles: {
          "new-gloss": "Add Definition",
          correction: "Suggest Correction",
          "new-word": "Contribute New Word",
          "char-correction": "Suggest Character Reading",
        } satisfies Record<ContributionMode, string>,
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
        suggestedReading: "Suggested reading",
        suggestedReadingPlaceholder: "e.g. bod7 or sounds like 「撥」",
        correctionNote: "Correction / explanation",
        correctionNotePlaceholder: "Tell us what should be changed and why…",
        moreOptional: "More optional fields (reading / example / English / nickname)",
        hideOptional: "Hide optional fields",
        exampleHak: "Hakka example sentence",
        exampleZh: "Mandarin translation",
        enGloss: "English gloss",
        note: "Extra note",
        contributor: "Attribution nickname (no email or phone)",
        contributorPlaceholder: "e.g. A-Ming (shown publicly)",
        consent:
          "I confirm this comes from my own native knowledge or original notes and agree to license it under CC BY 4.0.",
        submit: "Submit contribution",
        submitting: "Submitting…",
        successTitle: (n: number) => `Thank you! Recorded as #${n}.`,
        successSub: "It will be reviewed and merged into OpenHakka Dictionary.",
        returnToApp: "Return to OpenHakka app",
        viewRecord: "View public record",
        nextEntry: "Next blank entry",
        done: "Done",
        fallbackHint: "Or submit using an option below:",
        fallbackGithub: "Open prefilled GitHub issue",
        copyDraft: "Copy draft",
        copied: "Copied",
        turnstileWait: "Please complete the quick security check below.",
        turnstileBlocked:
          "Security check failed to load (network or blocker). Use an option below:",
        apiDisabled:
          "Direct submission is unavailable right now. Use an option below:",
        nativeHandoffNotice:
          "Android finishes submissions on the official website. Everything you enter here is carried over automatically.",
        continueOnWebsite: "Continue on website",
        handoffRestored: "Your draft from the app has been restored.",
        handoffTooLarge:
          "This draft is too large to carry in a link. Shorten it or use the GitHub option below.",
        handoffOpenFailed:
          "Could not open the website. Check that a browser is available and try again.",
        draftRestored: "Restored your unsaved draft.",
        clearDraft: "Discard draft",
        confirmCloseMsg: "You have unsaved text (saved as a local draft for this session). Close drawer?",
        keepEditing: "Keep editing",
        closeKeepDraft: "Close (keep draft)",
        discardAndClose: "Discard & close",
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
        suggestedReading: "建议读音",
        suggestedReadingPlaceholder: "如：bod7 或读如「拨」",
        correctionNote: "修订说明 / 中文释义",
        correctionNotePlaceholder: "告诉我们哪里需要修正或补充…",
        moreOptional: "更多选填：读音 / 例句 / 英文 / 署名",
        hideOptional: "收起选填项",
        exampleHak: "客语例句",
        exampleZh: "例句普通话译文",
        enGloss: "英文释义",
        note: "补充备注",
        contributor: "致谢署名（昵称，勿填联系方式）",
        contributorPlaceholder: "如：阿明（将公开显示）",
        consent:
          "我确认以上内容基于个人母语知识或原创整理，并同意以 CC BY 4.0 开放授权收录。",
        submit: "提交贡献",
        submitting: "提交中…",
        successTitle: (n: number) => `感谢贡献！已记录为 #${n}`,
        successSub: "维护者核对后会合入开放词典。",
        returnToApp: "返回 OpenHakka App",
        viewRecord: "查看公开记录",
        nextEntry: "继续补充下一条",
        done: "完成",
        fallbackHint: "或改用以下方式提交：",
        fallbackGithub: "改用 GitHub 预填提交",
        copyDraft: "复制投稿内容",
        copied: "已复制",
        turnstileWait: "请先完成下方的安全验证。",
        turnstileBlocked:
          "安全验证未能加载（可能受网络或拦截插件影响），可改用以下方式提交：",
        apiDisabled:
          "站内直传暂未启用，可改用以下方式提交：",
        nativeHandoffNotice:
          "Android 版会带你到官网完成安全验证和提交，当前填写的内容会自动带过去。",
        continueOnWebsite: "带草稿去官网提交",
        handoffRestored: "已带入你在 App 中填写的内容。",
        handoffTooLarge:
          "草稿内容太长，无法通过链接携带。请精简内容，或改用下方 GitHub 提交。",
        handoffOpenFailed: "无法打开官网。请检查浏览器后重试。",
        draftRestored: "已恢复未提交的暂存草稿。",
        clearDraft: "清空草稿",
        confirmCloseMsg: "尚有未提交内容（已暂存为本次会话草稿），确定关闭吗？",
        keepEditing: "继续编辑",
        closeKeepDraft: "关闭并保留草稿",
        discardAndClose: "放弃草稿并关闭",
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
      suggestedReading: "建議讀音",
      suggestedReadingPlaceholder: "如：bod7 或讀如「撥」",
      correctionNote: "修訂說明 / 中文釋義",
      correctionNotePlaceholder: "告訴我們哪裡需要修正或補充…",
      moreOptional: "更多選填：讀音 / 例句 / 英文 / 署名",
      hideOptional: "收合選填項",
      exampleHak: "客語例句",
      exampleZh: "例句普通話譯文",
      enGloss: "英文釋義",
      note: "補充備註",
      contributor: "致謝署名（暱稱，勿填聯絡方式）",
      contributorPlaceholder: "如：阿明（將公開顯示）",
      consent:
        "我確認以上內容基於個人母語知識或原創整理，並同意以 CC BY 4.0 開放授權收錄。",
      submit: "提交貢獻",
      submitting: "提交中…",
      successTitle: (n: number) => `感謝貢獻！已記錄為 #${n}`,
      successSub: "維護者核對後會合入開放詞典。",
      returnToApp: "返回 OpenHakka App",
      viewRecord: "查看公開記錄",
      nextEntry: "繼續補充下一條",
      done: "完成",
      fallbackHint: "或改用以下方式提交：",
      fallbackGithub: "改用 GitHub 預填提交",
      copyDraft: "複製投稿內容",
      copied: "已複製",
      turnstileWait: "請先完成下方的安全驗證。",
      turnstileBlocked:
        "安全驗證未能載入（可能受網路或攔截外掛影響），可改用以下方式提交：",
      apiDisabled:
        "站內直傳暫未啟用，可改用以下方式提交：",
      nativeHandoffNotice:
        "Android 版會帶你到官網完成安全驗證與提交，目前填寫的內容會自動帶過去。",
      continueOnWebsite: "帶草稿去官網提交",
      handoffRestored: "已帶入你在 App 填寫的內容。",
      handoffTooLarge:
        "草稿內容太長，無法透過連結攜帶。請精簡內容，或改用下方 GitHub 提交。",
      handoffOpenFailed: "無法開啟官網。請檢查瀏覽器後重試。",
      draftRestored: "已恢復未提交的暫存草稿。",
      clearDraft: "清空草稿",
      confirmCloseMsg: "尚有未提交內容（已暫存為本次會話草稿），確定關閉嗎？",
      keepEditing: "繼續編輯",
      closeKeepDraft: "關閉並保留草稿",
      discardAndClose: "放棄草稿並關閉",
      close: "關閉",
    };
  }, [locale]);

  useEffect(() => {
    if (!trigger || nativeHandoff) return;
    fetchApiConfig().then(setConfig);
  }, [trigger, nativeHandoff]);

  useEffect(() => {
    const handleSubmitted = (event: Event) => {
      const detail = (event as CustomEvent<ContributionSubmissionNotice>).detail;
      const pending = pendingNativeNextRef.current;
      if (!pending || !detail || detail.headword !== pending.headword) return;
      pendingNativeNextRef.current = null;
      window.setTimeout(pending.onNext, 0);
    };
    window.addEventListener(CONTRIBUTION_SUBMITTED_EVENT, handleSubmitted);
    return () => window.removeEventListener(CONTRIBUTION_SUBMITTED_EVENT, handleSubmitted);
  }, []);

  useEffect(() => {
    if (!trigger) return;
    const key = contributionDraftStorageKey(trigger);
    openedAtRef.current = Date.now();
    const saved = loadContributionDraft<ContributionFormDraft>(key);

    const hasDraftContent = Boolean(
      saved &&
        (saved.suggestedReading ||
          saved.mandarin ||
          saved.zhGloss ||
          saved.enGloss ||
          saved.exampleHak ||
          saved.exampleZh ||
          saved.note ||
          saved.customDialect ||
          saved.contributor ||
          saved.ccByConsent ||
          (trigger.mode === "new-word" && saved.headword)),
    );

    setHeadword(hasDraftContent && saved?.headword ? saved.headword : trigger.headword);
    setDialect(hasDraftContent && saved?.dialect ? saved.dialect : trigger.dialect || props.activeDialect || "huiyang");
    setCustomDialect(hasDraftContent ? saved?.customDialect ?? "" : "");
    setCorrectionKind(
      hasDraftContent && saved?.correctionKind
        ? saved.correctionKind
        : trigger.mode === "char-correction"
          ? "reading"
          : "gloss",
    );
    setSuggestedReading(hasDraftContent ? saved?.suggestedReading ?? "" : "");
    setMandarin(hasDraftContent ? saved?.mandarin ?? "" : "");
    setZhGloss(hasDraftContent ? saved?.zhGloss ?? "" : "");
    setEnGloss(hasDraftContent ? saved?.enGloss ?? "" : "");
    setExampleHak(hasDraftContent ? saved?.exampleHak ?? "" : "");
    setExampleZh(hasDraftContent ? saved?.exampleZh ?? "" : "");
    setNote(hasDraftContent ? saved?.note ?? "" : "");
    setContributor(hasDraftContent ? saved?.contributor ?? "" : "");
    setWebsite("");
    setCcByConsent(hasDraftContent ? Boolean(saved?.ccByConsent) : false);
    setShowOptional(hasDraftContent ? Boolean(saved?.showOptional) : false);
    setRestoredDraft(hasDraftContent);
    setConfirmDiscard(false);
    setErrorMsg(null);
    setSubmitted(null);
    setCopiedFallback(false);
    setCopyFailed(false);
    setTurnstileToken("");
    setTurnstileFailed(false);
    const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
    if (api && widgetIdRef.current) {
      try {
        api.reset(widgetIdRef.current);
      } catch {
        // ignore
      }
    }
    setHydratedKey(key);
  }, [trigger, props.activeDialect]);

  const isDirty = Boolean(
    trigger &&
      !submitted &&
      (customDialect.trim() ||
        suggestedReading.trim() ||
        mandarin.trim() ||
        zhGloss.trim() ||
        enGloss.trim() ||
        exampleHak.trim() ||
        exampleZh.trim() ||
        note.trim() ||
        contributor.trim() ||
        ccByConsent ||
        (trigger.mode === "new-word" && headword.trim() && headword.trim() !== trigger.headword)),
  );

  useEffect(() => {
    if (!trigger || submitted || !draftKey) return;
    if (hydratedKey !== draftKey) return;
    if (isDirty) {
      saveContributionDraft(draftKey, {
        headword,
        dialect,
        customDialect,
        correctionKind,
        suggestedReading,
        mandarin,
        zhGloss,
        enGloss,
        exampleHak,
        exampleZh,
        note,
        contributor,
        ccByConsent,
        showOptional,
      });
    } else {
      clearContributionDraft(draftKey);
    }
  }, [
    trigger,
    submitted,
    draftKey,
    hydratedKey,
    isDirty,
    headword,
    dialect,
    customDialect,
    correctionKind,
    suggestedReading,
    mandarin,
    zhGloss,
    enGloss,
    exampleHak,
    exampleZh,
    note,
    contributor,
    ccByConsent,
    showOptional,
  ]);

  const requestClose = () => {
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    props.onClose();
  };

  const handleDiscardAndClose = () => {
    if (draftKey) clearContributionDraft(draftKey);
    setConfirmDiscard(false);
    props.onClose();
  };

  const handleClearDraft = () => {
    if (draftKey) clearContributionDraft(draftKey);
    setCustomDialect("");
    setSuggestedReading("");
    setMandarin("");
    setZhGloss("");
    setEnGloss("");
    setExampleHak("");
    setExampleZh("");
    setNote("");
    setCcByConsent(false);
    setRestoredDraft(false);
    if (trigger?.mode === "new-word") setHeadword(trigger.headword);
  };

  useDialogFocus(Boolean(trigger), drawerPanelRef, requestClose);

  useEffect(() => {
    if (confirmDiscard) {
      window.requestAnimationFrame(() => keepEditingBtnRef.current?.focus());
    }
  }, [confirmDiscard]);

  useEffect(() => {
    if (errorMsg) {
      window.requestAnimationFrame(() => {
        errorBannerRef.current?.scrollIntoView({ block: "nearest" });
        errorBannerRef.current?.focus();
      });
    }
  }, [errorMsg]);

  useEffect(() => {
    if (!trigger || submitted || !config?.turnstileSiteKey || !turnstileBoxRef.current) return;
    let alive = true;
    setTurnstileFailed(false);
    loadTurnstileScript()
      .then(() => {
        if (!alive || !turnstileBoxRef.current) return;
        const api = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
        if (!api) {
          setTurnstileFailed(true);
          return;
        }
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
          callback: (token) => {
            setTurnstileFailed(false);
            setTurnstileToken(token);
          },
          "expired-callback": () => setTurnstileToken(""),
          "error-callback": () => {
            setTurnstileToken("");
            setTurnstileFailed(true);
          },
        });
      })
      .catch(() => {
        if (alive) setTurnstileFailed(true);
      });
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
    ccByConsent,
    ...(trigger.contextDialects ? { contextDialects: trigger.contextDialects } : {}),
    ...(trigger.fieldworkPts !== undefined ? { fieldworkPts: trigger.fieldworkPts } : {}),
  });

  const handleCopyFallback = async () => {
    const text = formatContributionPlainText(buildCurrentClean());
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopyFailed(false);
      setCopiedFallback(true);
      announce(copy.copied);
      window.setTimeout(() => setCopiedFallback(false), 1800);
    } else {
      setCopiedFallback(false);
      setCopyFailed(true);
      announce(msgs.copyFailed);
      window.setTimeout(() => setCopyFailed(false), 3000);
    }
  };

  const handleNativeHandoff = async () => {
    setSubmitting(true);
    try {
      const handoff = createContributionHandoff(trigger, {
        headword,
        dialect,
        customDialect,
        correctionKind,
        suggestedReading,
        mandarin,
        zhGloss,
        enGloss,
        exampleHak,
        exampleZh,
        note,
        contributor,
        ccByConsent,
        showOptional,
      });
      const url = buildContributionHandoffUrl(contributionSiteBaseUrl(), handoff);
      await openExternalUrl(url);
      pendingNativeNextRef.current =
        trigger.onNext && trigger.headword
          ? { headword: trigger.headword, onNext: trigger.onNext }
          : null;
      if (draftKey) clearContributionDraft(draftKey);
      setSubmitting(false);
      props.onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ContributionHandoffTooLargeError
          ? copy.handoffTooLarge
          : copy.handoffOpenFailed,
      );
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || submitted) return;
    setErrorMsg(null);

    if (nativeHandoff) {
      await handleNativeHandoff();
      return;
    }

    if (config && !config.enabled) {
      setErrorMsg(copy.apiDisabled);
      return;
    }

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
      setErrorMsg(formatContributionError(validated, locale));
      return;
    }
    if (config?.turnstileSiteKey && turnstileFailed) {
      setErrorMsg(copy.turnstileBlocked);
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
        const friendlyError =
          res.status === 429
            ? locale === "en"
              ? "Too many submissions in a short time. Please wait a moment and retry, or use the GitHub link below."
              : locale === "zh-Hans"
                ? "提交过于频繁，请稍后重试，或直接使用下方 GitHub 链接提交。"
                : "提交過於頻繁，請稍後重試，或直接使用下方 GitHub 連結提交。"
            : res.status >= 500
              ? locale === "en"
                ? "The submission service is temporarily unavailable. Please retry or use the GitHub link below."
                : locale === "zh-Hans"
                  ? "投稿服务暂时不可用，请重试或使用下方 GitHub 链接提交。"
                  : "投稿服務暫時無法使用，請重試或使用下方 GitHub 連結提交。"
              : data.error ||
                (locale === "en"
                  ? `Submission failed (${res.status}). Please check your entries or use the GitHub link below.`
                  : locale === "zh-Hans"
                    ? `提交未成功（${res.status}），请检查内容或改用下方 GitHub 链接提交。`
                    : `提交未成功（${res.status}），請檢查內容或改用下方 GitHub 連結提交。`);
        setErrorMsg(friendlyError);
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
      if (draftKey) clearContributionDraft(draftKey);
      setRestoredDraft(false);
      setSubmitted(result);
      props.onSubmitted({
        headword: validated.data.headword,
        issueNumber: result.issueNumber,
        issueUrl: result.issueUrl,
        submittedAt: new Date().toISOString(),
      });
    } catch {
      setErrorMsg(
        locale === "en"
          ? "Network error while submitting. Check your connection and retry, or use the GitHub link below."
          : locale === "zh-Hans"
            ? "网络异常导致提交失败，请检查网络后重试，或使用下方 GitHub 链接提交。"
            : "網路異常導致提交失敗，請檢查連線後重試，或使用下方 GitHub 連結提交。",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const returnToAppUrl =
    submitted && trigger.fromHandoff
      ? buildContributionReturnUrl({
          headword: headword.trim() || trigger.headword,
          issueNumber: submitted.issueNumber,
          issueUrl: submitted.issueUrl,
          submittedAt: new Date().toISOString(),
        })
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contrib-drawer-title"
    >
      <div
        className="absolute inset-0 bg-ink/40 backdrop-blur-[1px]"
        onClick={requestClose}
        aria-hidden="true"
      />
      <div
        ref={drawerPanelRef}
        className="relative z-10 flex h-full w-full max-w-[500px] flex-col border-l border-paper-border bg-paper-elevated shadow-card"
      >
        {/* Drawer header */}
        <div className="flex items-center justify-between gap-4 border-b border-paper-border px-5 py-4">
          <h2 id="contrib-drawer-title" className="font-serif text-lg font-semibold text-ink">
            {copy.titles[trigger.mode]}
            {headwordLocked && (
              <span className="ml-2 font-serif text-seal">{trigger.headword}</span>
            )}
          </h2>
          <button
            type="button"
            onClick={requestClose}
            aria-label={copy.close}
            className={iconBtnClass("md")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Unsaved draft close confirmation bar */}
        {confirmDiscard && (
          <div
            role="alert"
            className="space-y-2 border-b border-ochre/30 bg-ochre-soft px-5 py-3 text-xs text-ochre"
          >
            <p className="font-medium">{copy.confirmCloseMsg}</p>
            <div className="flex flex-wrap gap-2">
              <button
                ref={keepEditingBtnRef}
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className={btnClass("secondary", "sm")}
              >
                {copy.keepEditing}
              </button>
              <button
                type="button"
                onClick={props.onClose}
                className={btnClass("ochreSoft", "sm")}
              >
                {copy.closeKeepDraft}
              </button>
              <button
                type="button"
                onClick={handleDiscardAndClose}
                className={btnClass("sealSoft", "sm")}
              >
                {copy.discardAndClose}
              </button>
            </div>
          </div>
        )}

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
                {returnToAppUrl && (
                  <a
                    href={returnToAppUrl}
                    className={`${btnClass("primary", "lg")} px-5 text-sm`}
                  >
                    {copy.returnToApp}
                    <ArrowRight className="h-4 w-4" />
                  </a>
                )}
                {trigger.onNext && (
                  <button
                    type="button"
                    onClick={trigger.onNext}
                    className={`${btnClass("primary", "lg")} px-5 text-sm`}
                  >
                    {copy.nextEntry}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={props.onClose}
                  className={`${btnClass("subtle", "lg")} px-5 text-sm font-normal`}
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
            <form id="contribution-form" noValidate onSubmit={handleSubmit} className="space-y-4">
              {nativeHandoff && (
                <div className="rounded-lg border border-malachite/25 bg-malachite-soft px-3.5 py-2.5 text-xs text-malachite">
                  <p className="font-medium">{copy.nativeHandoffNotice}</p>
                </div>
              )}
              {!nativeHandoff && config && !config.enabled && (
                <div className="space-y-2 rounded-lg border border-ochre/30 bg-ochre-soft px-3.5 py-2.5 text-xs text-ochre">
                  <p className="font-medium">{copy.apiDisabled}</p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={buildGitHubFallbackUrl(buildCurrentClean())}
                      target="_blank"
                      rel="noreferrer"
                      className={`${btnClass("secondary", "sm")} border-ochre/40 text-[11px]`}
                    >
                      {copy.fallbackGithub}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyFallback}
                      className={`${btnClass("subtle", "sm")} bg-paper-elevated text-[11px] font-normal`}
                    >
                      <Copy className="h-3 w-3" />
                      {copiedFallback ? copy.copied : copy.copyDraft}
                    </button>
                  </div>
                  {copyFailed && (
                    <p role="alert" className="text-[11px] text-seal">
                      {msgs.copyFailed}
                    </p>
                  )}
                </div>
              )}

              {restoredDraft && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-malachite/25 bg-malachite-soft px-3.5 py-2 text-xs text-malachite">
                  <span>{trigger.fromHandoff ? copy.handoffRestored : copy.draftRestored}</span>
                  <button
                    type="button"
                    onClick={handleClearDraft}
                    className="shrink-0 underline underline-offset-2 hover:text-seal"
                  >
                    {copy.clearDraft}
                  </button>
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
                    className="w-full rounded-md border border-paper-control bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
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
                          aria-pressed={active}
                          onClick={() => setCorrectionKind(k)}
                          className={`inline-flex h-7 items-center rounded-md border px-2.5 text-xs leading-none transition-colors ${
                            active
                              ? "border-seal/40 bg-seal-soft font-medium text-seal"
                              : "border-transparent bg-paper-warm/70 text-ink-secondary hover:bg-paper-warm hover:text-ink"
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
                  className="w-full rounded-md border border-paper-control bg-paper px-3 py-2 text-sm text-ink focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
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
                  className="w-full rounded-md border border-paper-control bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
                />
              )}

              {/* Primary fields by mode */}
              {isCorrection ? (
                correctionKind === "example" ? (
                  <>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-ink-secondary">{copy.exampleHak}</span>
                      <input
                        type="text"
                        value={exampleHak}
                        onChange={(e) => setExampleHak(e.target.value)}
                        className="w-full rounded-md border border-paper-control bg-paper px-3 py-2 text-sm text-ink focus:border-seal focus:outline-none focus:ring-2 focus:ring-seal/30"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-ink-secondary">{copy.exampleZh}</span>
                      <input
                        type="text"
                        value={exampleZh}
                        onChange={(e) => setExampleZh(e.target.value)}
                        className="w-full rounded-md border border-paper-control bg-paper px-3 py-2 text-sm text-ink focus:border-seal focus:outline-none focus:ring-2 focus:ring-seal/30"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-ink-secondary">
                        {copy.correctionNote}
                      </span>
                      <textarea
                        rows={2}
                        value={zhGloss}
                        onChange={(e) => setZhGloss(e.target.value)}
                        placeholder={copy.correctionNotePlaceholder}
                        className="w-full rounded-md border border-paper-control bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus:ring-2 focus:ring-seal/30"
                      />
                    </label>
                  </>
                ) : (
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
                      className="w-full rounded-md border border-paper-control bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus:ring-2 focus:ring-seal/30"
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
                      className="w-full rounded-md border border-paper-control bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus:ring-2 focus:ring-seal/30"
                    />
                  </label>
                </>
                )
              ) : (
                <>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">{copy.mandarin}</span>
                    <input
                      type="text"
                      value={mandarin}
                      onChange={(e) => setMandarin(e.target.value)}
                      placeholder={copy.mandarinPlaceholder}
                      className="w-full rounded-md border border-paper-control bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">{copy.zhGloss}</span>
                    <textarea
                      rows={3}
                      value={zhGloss}
                      onChange={(e) => setZhGloss(e.target.value)}
                      placeholder={copy.zhGlossPlaceholder}
                      className="w-full rounded-md border border-paper-control bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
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
                        className="w-full rounded-md border border-paper-control bg-paper-elevated px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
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
                        className="w-full rounded-md border border-paper-control bg-paper-elevated px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
                      />
                    </label>
                  )}
                  {!(isCorrection && correctionKind === "example") && (
                    <>
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-ink-secondary">{copy.exampleHak}</span>
                        <input
                          type="text"
                          value={exampleHak}
                          onChange={(e) => setExampleHak(e.target.value)}
                          className="w-full rounded-md border border-paper-control bg-paper-elevated px-3 py-1.5 text-sm text-ink focus:border-seal focus:outline-none focus:ring-2 focus:ring-seal/30"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-ink-secondary">{copy.exampleZh}</span>
                        <input
                          type="text"
                          value={exampleZh}
                          onChange={(e) => setExampleZh(e.target.value)}
                          className="w-full rounded-md border border-paper-control bg-paper-elevated px-3 py-1.5 text-sm text-ink focus:border-seal focus:outline-none focus:ring-2 focus:ring-seal/30"
                        />
                      </label>
                    </>
                  )}
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">{copy.enGloss}</span>
                    <input
                      type="text"
                      value={enGloss}
                      onChange={(e) => setEnGloss(e.target.value)}
                      className="w-full rounded-md border border-paper-control bg-paper-elevated px-3 py-1.5 text-sm text-ink focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-ink-secondary">{copy.note}</span>
                    <textarea
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="w-full rounded-md border border-paper-control bg-paper-elevated px-3 py-1.5 text-sm text-ink focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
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
                      className="w-full rounded-md border border-paper-control bg-paper-elevated px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-seal focus:outline-none focus-visible:ring-2 focus-visible:ring-seal/30"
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
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-paper-control text-seal focus:ring-seal"
                />
                <span>{copy.consent}</span>
              </label>

              {/* Managed Turnstile widget */}
              {config?.turnstileSiteKey && (
                turnstileFailed ? (
                  <div className="space-y-2 rounded-lg border border-ochre/30 bg-ochre-soft px-3.5 py-2.5 text-xs text-ochre">
                    <p>{copy.turnstileBlocked}</p>
                  </div>
                ) : (
                  <div ref={turnstileBoxRef} className="pt-1" />
                )
              )}

              {/* Error + graceful fallback */}
              {errorMsg && (
                <div
                  ref={errorBannerRef}
                  tabIndex={-1}
                  role="alert"
                  className="space-y-2 rounded-lg border border-seal/30 bg-seal-soft px-3.5 py-2.5 text-xs text-seal focus:outline-none focus:ring-2 focus:ring-seal/50"
                >
                  <p className="font-medium">{errorMsg}</p>
                  <p className="text-ink-secondary">{copy.fallbackHint}</p>
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    <a
                      href={buildGitHubFallbackUrl(buildCurrentClean())}
                      target="_blank"
                      rel="noreferrer"
                      className={`${btnClass("sealSoft", "sm")} border-seal/40 bg-paper-elevated text-[11px]`}
                    >
                      {copy.fallbackGithub}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyFallback}
                      className={`${btnClass("subtle", "sm")} bg-paper-elevated text-[11px] font-normal`}
                    >
                      <Copy className="h-3 w-3" />
                      {copiedFallback ? copy.copied : copy.copyDraft}
                    </button>
                  </div>
                  {copyFailed && <p className="text-[11px] text-seal">{msgs.copyFailed}</p>}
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
              onClick={requestClose}
              className={`${btnClass("subtle", "md")} px-4 font-normal`}
            >
              {copy.close}
            </button>
            <button
              type="submit"
              form="contribution-form"
              disabled={
                submitting ||
                (!nativeHandoff && (config === null || Boolean(config && !config.enabled)))
              }
              className={`${btnClass("primary", "md")} px-5`}
            >
              {nativeHandoff ? (
                <ExternalLink className="h-3.5 w-3.5" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              {nativeHandoff
                ? copy.continueOnWebsite
                : submitting
                  ? copy.submitting
                  : config === null
                    ? msgs.loadingGeneric
                    : copy.submit}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
