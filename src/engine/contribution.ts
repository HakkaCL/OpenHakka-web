import type { Locale } from "../types";

export type ContributionMode = "new-gloss" | "correction" | "new-word" | "char-correction";

export type CorrectionKind = "reading" | "gloss" | "example" | "variant" | "other";

export type ContributionValidationCode =
  | "invalid_json"
  | "spam"
  | "invalid_mode"
  | "headword_required"
  | "headword_too_long"
  | "consent_required"
  | "field_too_long"
  | "invalid_correction_kind"
  | "gloss_or_mandarin_required"
  | "correction_detail_required"
  | "too_many_context_dialects";

export interface ContributionValidationError {
  code: ContributionValidationCode;
  error: string;
  field?: string;
  max?: number;
}

export interface ContributionPayload {
  mode: ContributionMode;
  headword: string;
  dialect: string;
  customDialect?: string;
  correctionKind?: CorrectionKind;
  currentReading?: string;
  suggestedReading?: string;
  mandarin?: string;
  zhGloss?: string;
  enGloss?: string;
  exampleHak?: string;
  exampleZh?: string;
  note?: string;
  contributor?: string;
  ccByConsent: boolean;
  contextDialects?: Record<string, string>;
  fieldworkPts?: number;
  website?: string; // honeypot
  turnstileToken?: string;
  elapsedMs?: number;
}

export interface CleanContribution {
  mode: ContributionMode;
  headword: string;
  dialect: string;
  customDialect?: string;
  correctionKind?: CorrectionKind;
  currentReading?: string;
  suggestedReading?: string;
  mandarin?: string;
  zhGloss?: string;
  enGloss?: string;
  exampleHak?: string;
  exampleZh?: string;
  note?: string;
  contributor?: string;
  ccByConsent: boolean;
  contextDialects?: Record<string, string>;
  fieldworkPts?: number;
}

export interface ContributionTrigger {
  mode: ContributionMode;
  headword: string;
  dialect?: string;
  currentReading?: string;
  contextDialects?: Record<string, string>;
  fieldworkPts?: number;
  onNext?: () => void;
  /** Opened from an Android draft-handoff link rather than native in-app state. */
  fromHandoff?: boolean;
}

export interface ContributionApiConfig {
  enabled: boolean;
  turnstileSiteKey: string | null;
}

export interface ContributionSubmitResult {
  issueNumber: number;
  issueUrl: string;
}

const VALID_MODES = new Set<ContributionMode>([
  "new-gloss",
  "correction",
  "new-word",
  "char-correction",
]);

const VALID_CORRECTION_KINDS = new Set<CorrectionKind>([
  "reading",
  "gloss",
  "example",
  "variant",
  "other",
]);

const MODE_TITLE_TAG: Record<ContributionMode, string> = {
  "new-gloss": "補充釋義",
  correction: "詞條修訂",
  "new-word": "新增詞條",
  "char-correction": "字音修訂",
};

const MODE_DESC: Record<ContributionMode, string> = {
  "new-gloss": "New Gloss (Blank Queue / Missing ZH)",
  correction: "Entry Correction",
  "new-word": "New Headword Submission",
  "char-correction": "Character Reading Correction",
};

const CORRECTION_KIND_DESC: Record<CorrectionKind, string> = {
  reading: "讀音有誤 / Reading",
  gloss: "釋義補充 / Gloss",
  example: "新增例句 / Example",
  variant: "異形寫法 / Variant",
  other: "其他 / Other",
};

export function escapeMarkdown(value: string): string {
  // Escape Markdown punctuation including @, [, ], (, ), <, > so user input
  // cannot trigger @mentions, spoof links, or inject HTML/headings.
  return value.replace(/[\\`*_[\]{}()<>#+.!|@~-]/g, "\\$&");
}

export function safeJsonForFence(obj: unknown): string {
  return JSON.stringify(obj, null, 2).replace(/```/g, "\\u0060\\u0060\\u0060");
}

function cleanStr(val: unknown): string {
  return typeof val === "string" ? val.trim() : "";
}

function checkMax(val: string, max: number, label: string): string | null {
  if (val.length > max) {
    return `${label} exceeds maximum length of ${max} characters`;
  }
  return null;
}

export function formatContributionError(
  err: ContributionValidationError,
  locale: Locale,
): string {
  const fieldLabels: Record<string, { zhHant: string; zhHans: string; en: string }> = {
    dialect: { zhHant: "方言腔", zhHans: "方言腔", en: "dialect" },
    customDialect: { zhHant: "自填地名", zhHans: "自填地名", en: "custom dialect" },
    currentReading: { zhHant: "目前讀音", zhHans: "当前读音", en: "current reading" },
    suggestedReading: { zhHant: "建議讀音", zhHans: "建议读音", en: "suggested reading" },
    mandarin: { zhHant: "普通話對應", zhHans: "普通话对应", en: "Mandarin equivalent" },
    contributor: { zhHant: "署名", zhHans: "署名", en: "nickname" },
    zhGloss: { zhHant: "中文釋義", zhHans: "中文释义", en: "Chinese definition" },
    enGloss: { zhHant: "英文釋義", zhHans: "英文释义", en: "English gloss" },
    exampleHak: { zhHant: "客語例句", zhHans: "客语例句", en: "Hakka example" },
    exampleZh: { zhHant: "例句譯文", zhHans: "例句译文", en: "example translation" },
    note: { zhHant: "補充備註", zhHans: "补充备注", en: "note" },
  };
  if (locale === "en") return err.error;
  const f = err.field ? fieldLabels[err.field] : undefined;
  const fieldName = f ? (locale === "zh-Hans" ? f.zhHans : f.zhHant) : err.field ?? "";
  switch (err.code) {
    case "invalid_json":
      return locale === "zh-Hans" ? "提交内容格式无效，请重试。" : "提交內容格式無效，請重試。";
    case "spam":
      return locale === "zh-Hans" ? "提交被反垃圾检查拦截，请勿填写隐藏栏位。" : "提交被反垃圾檢查攔截，請勿填寫隱藏欄位。";
    case "invalid_mode":
      return locale === "zh-Hans" ? "投稿类型无效，请关闭重开后再试。" : "投稿類型無效，請關閉重開後再試。";
    case "headword_required":
      return locale === "zh-Hans" ? "请填写词头。" : "請填寫詞頭。";
    case "headword_too_long":
      return locale === "zh-Hans" ? "词头请勿超过 40 个字。" : "詞頭請勿超過 40 個字。";
    case "consent_required":
      return locale === "zh-Hans"
        ? "请先勾选确认原创内容并同意以 CC BY 4.0 开放授权收录。"
        : "請先勾選確認原創內容並同意以 CC BY 4.0 開放授權收錄。";
    case "field_too_long":
      return locale === "zh-Hans"
        ? `${fieldName}超过字数上限（最多 ${err.max ?? ""} 字）。`
        : `${fieldName}超過字數上限（最多 ${err.max ?? ""} 字）。`;
    case "invalid_correction_kind":
      return locale === "zh-Hans" ? "请选择有效的修订类别。" : "請選擇有效的修訂類別。";
    case "gloss_or_mandarin_required":
      return locale === "zh-Hans"
        ? "请至少填写「普通话对应」或「中文释义」。"
        : "請至少填寫「普通話對應」或「中文釋義」。";
    case "correction_detail_required":
      return locale === "zh-Hans"
        ? "请至少填写建议读音、释义、例句或修订说明之一。"
        : "請至少填寫建議讀音、釋義、例句或修訂說明之一。";
    case "too_many_context_dialects":
      return locale === "zh-Hans" ? "参考方言读音过多，请刷新页面后重试。" : "參考方言讀音過多，請重新整理頁面後再試。";
  }
}

export function validateContributionPayload(
  raw: unknown,
): { ok: true; data: CleanContribution } | ({ ok: false } & ContributionValidationError) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, code: "invalid_json", error: "Invalid JSON payload" };
  }
  const obj = raw as Record<string, unknown>;

  // Honeypot must remain empty
  if (typeof obj.website === "string" && obj.website.trim().length > 0) {
    return { ok: false, code: "spam", error: "Rejected spam submission" };
  }

  const mode = cleanStr(obj.mode) as ContributionMode;
  if (!VALID_MODES.has(mode)) {
    return { ok: false, code: "invalid_mode", error: "Invalid contribution mode" };
  }

  const headword = cleanStr(obj.headword);
  if (!headword) {
    return { ok: false, code: "headword_required", error: "Headword is required" };
  }
  if ([...headword].length > 40) {
    return {
      ok: false,
      code: "headword_too_long",
      error: "Headword must be 40 characters or fewer",
    };
  }

  if (obj.ccByConsent !== true) {
    return {
      ok: false,
      code: "consent_required",
      error: "CC BY 4.0 originality consent is required",
    };
  }

  const dialect = cleanStr(obj.dialect) || "huiyang";
  const customDialect = cleanStr(obj.customDialect);
  const currentReading = cleanStr(obj.currentReading);
  const suggestedReading = cleanStr(obj.suggestedReading);
  const mandarin = cleanStr(obj.mandarin);
  const zhGloss = cleanStr(obj.zhGloss);
  const enGloss = cleanStr(obj.enGloss);
  const exampleHak = cleanStr(obj.exampleHak);
  const exampleZh = cleanStr(obj.exampleZh);
  const note = cleanStr(obj.note);
  const contributor = cleanStr(obj.contributor);

  const lengthChecks: Array<[string, number, string]> = [
    [dialect, 60, "dialect"],
    [customDialect, 120, "customDialect"],
    [currentReading, 120, "currentReading"],
    [suggestedReading, 120, "suggestedReading"],
    [mandarin, 120, "mandarin"],
    [contributor, 120, "contributor"],
    [zhGloss, 1500, "zhGloss"],
    [enGloss, 1500, "enGloss"],
    [exampleHak, 1500, "exampleHak"],
    [exampleZh, 1500, "exampleZh"],
    [note, 1500, "note"],
  ];
  for (const [val, max, label] of lengthChecks) {
    const err = checkMax(val, max, label);
    if (err) {
      return { ok: false, code: "field_too_long", error: err, field: label, max };
    }
  }

  let correctionKind: CorrectionKind | undefined;
  const rawKind = cleanStr(obj.correctionKind);
  if (rawKind) {
    if (!VALID_CORRECTION_KINDS.has(rawKind as CorrectionKind)) {
      return { ok: false, code: "invalid_correction_kind", error: "Invalid correctionKind" };
    }
    correctionKind = rawKind as CorrectionKind;
  }

  if (mode === "new-gloss" || mode === "new-word") {
    if (!zhGloss && !mandarin) {
      return {
        ok: false,
        code: "gloss_or_mandarin_required",
        error: "Please provide a Chinese definition or Mandarin equivalent",
      };
    }
  } else if (!suggestedReading && !zhGloss && !mandarin && !exampleHak && !note) {
    return {
      ok: false,
      code: "correction_detail_required",
      error: "Please provide a suggested reading, definition, example, or note",
    };
  }

  let contextDialects: Record<string, string> | undefined;
  if (obj.contextDialects && typeof obj.contextDialects === "object" && !Array.isArray(obj.contextDialects)) {
    const entries = Object.entries(obj.contextDialects as Record<string, unknown>);
    if (entries.length > 16) {
      return {
        ok: false,
        code: "too_many_context_dialects",
        error: "Too many contextDialects entries",
      };
    }
    const cleaned: Record<string, string> = {};
    for (const [k, v] of entries) {
      const ck = k.trim();
      const cv = typeof v === "string" ? v.trim() : "";
      if (!ck || ck.length > 60 || cv.length > 120) continue;
      cleaned[ck] = cv;
    }
    if (Object.keys(cleaned).length > 0) {
      contextDialects = cleaned;
    }
  }

  let fieldworkPts: number | undefined;
  if (typeof obj.fieldworkPts === "number" && Number.isFinite(obj.fieldworkPts) && obj.fieldworkPts >= 0) {
    fieldworkPts = Math.min(999, Math.floor(obj.fieldworkPts));
  }

  const data: CleanContribution = {
    mode,
    headword,
    dialect,
    ccByConsent: true,
    ...(customDialect ? { customDialect } : {}),
    ...(correctionKind ? { correctionKind } : {}),
    ...(currentReading ? { currentReading } : {}),
    ...(suggestedReading ? { suggestedReading } : {}),
    ...(mandarin ? { mandarin } : {}),
    ...(zhGloss ? { zhGloss } : {}),
    ...(enGloss ? { enGloss } : {}),
    ...(exampleHak ? { exampleHak } : {}),
    ...(exampleZh ? { exampleZh } : {}),
    ...(note ? { note } : {}),
    ...(contributor ? { contributor } : {}),
    ...(contextDialects ? { contextDialects } : {}),
    ...(fieldworkPts !== undefined ? { fieldworkPts } : {}),
  };

  return { ok: true, data };
}

export function buildGitHubIssue(
  data: CleanContribution,
  submittedAt = new Date().toISOString(),
): { title: string; body: string; labels: string[] } {
  const title = `[${MODE_TITLE_TAG[data.mode]}] ${data.headword}`;
  const labels = ["community-contribution", `type:${data.mode}`];

  const dialectDisplay =
    data.dialect === "other" && data.customDialect
      ? `other (${data.customDialect})`
      : data.dialect;

  const lines: string[] = [
    `## ${MODE_TITLE_TAG[data.mode]} · ${escapeMarkdown(data.headword)}`,
    "",
    `- **類型 / Mode**: ${MODE_DESC[data.mode]}`,
    `- **詞頭 / Headword**: ${escapeMarkdown(data.headword)}`,
    `- **方言腔 / Dialect**: ${escapeMarkdown(dialectDisplay)}`,
  ];

  if (data.correctionKind) {
    lines.push(`- **修訂類別**: ${CORRECTION_KIND_DESC[data.correctionKind]}`);
  }
  if (data.fieldworkPts !== undefined) {
    lines.push(`- **共見田野點數**: ${data.fieldworkPts}`);
  }
  if (data.currentReading) {
    lines.push(`- **目前讀音**: ${escapeMarkdown(data.currentReading)}`);
  }
  if (data.suggestedReading) {
    lines.push(`- **建議讀音 / 同音字**: ${escapeMarkdown(data.suggestedReading)}`);
  }
  if (data.mandarin) {
    lines.push(`- **普通話對應**: ${escapeMarkdown(data.mandarin)}`);
  }
  if (data.zhGloss) {
    lines.push("", "### 中文釋義", escapeMarkdown(data.zhGloss));
  }
  if (data.enGloss) {
    lines.push("", "### English Gloss", escapeMarkdown(data.enGloss));
  }
  if (data.exampleHak || data.exampleZh) {
    lines.push("", "### 客語例句");
    if (data.exampleHak) lines.push(`- **客語**: ${escapeMarkdown(data.exampleHak)}`);
    if (data.exampleZh) lines.push(`- **譯文**: ${escapeMarkdown(data.exampleZh)}`);
  }
  if (data.note) {
    lines.push("", "### 備註 / 說明", escapeMarkdown(data.note));
  }
  if (data.contextDialects && Object.keys(data.contextDialects).length > 0) {
    lines.push("", "### 既有各腔參考讀音");
    for (const [slug, pron] of Object.entries(data.contextDialects)) {
      lines.push(`- ${escapeMarkdown(slug)}: ${escapeMarkdown(pron)}`);
    }
  }

  lines.push(
    "",
    "---",
    `- **公開致謝署名**: ${data.contributor ? escapeMarkdown(data.contributor) : "匿名母語者"}`,
    data.ccByConsent
      ? `- **授權確認**: 已確認原創並同意以 CC BY 4.0 開放授權收錄（\`${submittedAt}\`）`
      : `- **授權確認**: 待確認（尚未勾選 CC BY 4.0 原創確認，\`${submittedAt}\`）`,
  );

  // Machine-readable payload aligned 1:1 with data/glossary/panhakka_original_glossary.tsv (13 columns)
  const machinePayload = {
    schema: "openhakka-contribution/v1",
    submittedAt,
    mode: data.mode,
    dialect: data.dialect,
    ...(data.customDialect ? { customDialect: data.customDialect } : {}),
    ...(data.correctionKind ? { correctionKind: data.correctionKind } : {}),
    ...(data.currentReading ? { currentReading: data.currentReading } : {}),
    ...(data.suggestedReading ? { suggestedReading: data.suggestedReading } : {}),
    ...(data.contributor ? { contributor: data.contributor } : {}),
    ...(data.fieldworkPts !== undefined ? { fieldworkPts: data.fieldworkPts } : {}),
    license: data.ccByConsent ? "CC-BY-4.0" : "PENDING-CC-BY-4.0",
    tsvDraft: {
      headword: data.headword,
      mandarin: data.mandarin ?? "",
      english: "",
      pos: "",
      register: "",
      zh_gloss: data.zhGloss ?? "",
      en_gloss: data.enGloss ?? "",
      example_hak: data.exampleHak ?? "",
      example_zh: data.exampleZh ?? "",
      example_en: "",
      concept_id: "",
      grade: data.mode === "new-gloss" ? "A" : "B",
      note: data.note ?? "",
    },
  };

  lines.push(
    "",
    "<details>",
    "<summary>機器可讀結構資料（openhakka-contribution/v1）</summary>",
    "",
    "<!-- openhakka-contribution:v1 -->",
    "```json",
    safeJsonForFence(machinePayload),
    "```",
    "",
    "</details>",
    "",
    "*Submitted via OpenHakka in-site contribution drawer (no GitHub account required).*",
  );

  return {
    title,
    body: lines.join("\n"),
    labels,
  };
}

export function buildGitHubFallbackUrl(data: CleanContribution): string {
  const { title, body } = buildGitHubIssue(data);
  const cappedBody = body.length > 3600 ? `${body.slice(0, 3600)}\n...(truncated)` : body;
  return `https://github.com/HakkaCL/OpenHakka-web/issues/new?title=${encodeURIComponent(
    title,
  )}&body=${encodeURIComponent(cappedBody)}`;
}

export function formatContributionPlainText(data: CleanContribution): string {
  const lines = [
    `[${MODE_TITLE_TAG[data.mode]}] ${data.headword}`,
    `方言腔：${data.dialect === "other" && data.customDialect ? data.customDialect : data.dialect}`,
    data.currentReading ? `目前讀音：${data.currentReading}` : "",
    data.suggestedReading ? `建議讀音：${data.suggestedReading}` : "",
    data.mandarin ? `普通話對應：${data.mandarin}` : "",
    data.zhGloss ? `中文釋義：${data.zhGloss}` : "",
    data.enGloss ? `英文釋義：${data.enGloss}` : "",
    data.exampleHak ? `客語例句：${data.exampleHak}` : "",
    data.exampleZh ? `例句譯文：${data.exampleZh}` : "",
    data.note ? `備註：${data.note}` : "",
    data.contributor ? `署名：${data.contributor}` : "",
    data.ccByConsent
      ? "授權：CC BY 4.0 原創確認"
      : "授權：待確認（尚未勾選 CC BY 4.0 原創確認）",
  ];
  return lines.filter(Boolean).join("\n");
}
