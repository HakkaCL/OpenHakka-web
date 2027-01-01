import { strFromU8, strToU8, unzlibSync, zlibSync } from "fflate";
import type {
  ContributionMode,
  ContributionTrigger,
  CorrectionKind,
} from "./contribution";

export const DEFAULT_CONTRIBUTION_SITE_URL = "https://openhakka.com";
export const CONTRIBUTION_HANDOFF_PARAM = "contribute";
export const MAX_CONTRIBUTION_HANDOFF_TOKEN_LENGTH = 32_000;
export const CONTRIBUTION_SUBMITTED_EVENT = "openhakka:contribution-submitted";

const CONTRIBUTION_RETURN_BASE = "org.hakkacl.openhakka://contribution/submitted";
const CONTRIBUTION_ISSUE_URL =
  /^https:\/\/github\.com\/HakkaCL\/OpenHakka-web\/issues\/\d+$/;

const HANDOFF_VERSION = 1;
const HANDOFF_PREFIX = "v1.";
const MAX_HANDOFF_JSON_BYTES = 64 * 1024;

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

export interface ContributionFormDraft {
  headword?: string;
  dialect?: string;
  customDialect?: string;
  correctionKind?: CorrectionKind;
  suggestedReading?: string;
  mandarin?: string;
  zhGloss?: string;
  enGloss?: string;
  exampleHak?: string;
  exampleZh?: string;
  note?: string;
  contributor?: string;
  ccByConsent?: boolean;
  showOptional?: boolean;
}

export interface ContributionHandoffTrigger {
  mode: ContributionMode;
  headword: string;
  dialect?: string;
  currentReading?: string;
  contextDialects?: Record<string, string>;
  fieldworkPts?: number;
}

export interface ContributionHandoff {
  version: 1;
  trigger: ContributionHandoffTrigger;
  draft: ContributionFormDraft;
}

export interface ContributionSubmissionNotice {
  headword: string;
  issueNumber: number;
  issueUrl: string;
  submittedAt: string;
}

export class ContributionHandoffTooLargeError extends Error {
  constructor() {
    super("Contribution draft is too large for a browser handoff link");
    this.name = "ContributionHandoffTooLargeError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function optionalString(
  source: Record<string, unknown>,
  key: string,
  maxLength: number,
): string | undefined | null {
  const value = source[key];
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > maxLength) return null;
  return value;
}

function optionalBoolean(
  source: Record<string, unknown>,
  key: string,
): boolean | undefined | null {
  const value = source[key];
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") return null;
  return value;
}

function decodeBase64Url(value: string): Uint8Array | null {
  if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(
      Math.ceil(value.length / 4) * 4,
      "=",
    );
    const binary = globalThis.atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function encodeBase64Url(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return globalThis
    .btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function readTrigger(value: unknown): ContributionHandoffTrigger | null {
  if (!isRecord(value)) return null;
  const mode = value.mode;
  if (typeof mode !== "string" || !VALID_MODES.has(mode as ContributionMode)) return null;

  const headword = optionalString(value, "headword", 1_000);
  if (headword === null || headword === undefined) return null;

  const dialect = optionalString(value, "dialect", 1_000);
  const currentReading = optionalString(value, "currentReading", 1_000);
  if (dialect === null || currentReading === null) return null;

  let contextDialects: Record<string, string> | undefined;
  if (value.contextDialects !== undefined) {
    if (!isRecord(value.contextDialects)) return null;
    const entries = Object.entries(value.contextDialects);
    if (entries.length > 16) return null;
    const cleaned: Record<string, string> = {};
    for (const [key, reading] of entries) {
      if (key.length > 100 || typeof reading !== "string" || reading.length > 500) {
        return null;
      }
      cleaned[key] = reading;
    }
    contextDialects = cleaned;
  }

  let fieldworkPts: number | undefined;
  if (value.fieldworkPts !== undefined) {
    if (
      typeof value.fieldworkPts !== "number" ||
      !Number.isFinite(value.fieldworkPts) ||
      value.fieldworkPts < 0 ||
      value.fieldworkPts > 999
    ) {
      return null;
    }
    fieldworkPts = Math.floor(value.fieldworkPts);
  }

  const trigger: ContributionHandoffTrigger = {
    mode: mode as ContributionMode,
    headword,
    ...(dialect !== undefined ? { dialect } : {}),
    ...(currentReading !== undefined ? { currentReading } : {}),
    ...(contextDialects !== undefined ? { contextDialects } : {}),
    ...(fieldworkPts !== undefined ? { fieldworkPts } : {}),
  };
  return trigger;
}

function readDraft(value: unknown): ContributionFormDraft | null {
  if (!isRecord(value)) return null;

  const field = (key: string, maxLength: number) => {
    const result = optionalString(value, key, maxLength);
    return result === null ? null : result;
  };

  const headword = field("headword", 1_000);
  const dialect = field("dialect", 1_000);
  const customDialect = field("customDialect", 1_000);
  const suggestedReading = field("suggestedReading", 1_000);
  const mandarin = field("mandarin", 1_000);
  const zhGloss = field("zhGloss", 20_000);
  const enGloss = field("enGloss", 20_000);
  const exampleHak = field("exampleHak", 20_000);
  const exampleZh = field("exampleZh", 20_000);
  const note = field("note", 20_000);
  const contributor = field("contributor", 1_000);
  if (
    headword === null ||
    dialect === null ||
    customDialect === null ||
    suggestedReading === null ||
    mandarin === null ||
    zhGloss === null ||
    enGloss === null ||
    exampleHak === null ||
    exampleZh === null ||
    note === null ||
    contributor === null
  ) {
    return null;
  }

  let correctionKind: CorrectionKind | undefined;
  if (value.correctionKind !== undefined) {
    if (
      typeof value.correctionKind !== "string" ||
      !VALID_CORRECTION_KINDS.has(value.correctionKind as CorrectionKind)
    ) {
      return null;
    }
    correctionKind = value.correctionKind as CorrectionKind;
  }

  const ccByConsent = optionalBoolean(value, "ccByConsent");
  const showOptional = optionalBoolean(value, "showOptional");
  if (ccByConsent === null || showOptional === null) return null;

  return {
    ...(headword !== undefined ? { headword } : {}),
    ...(dialect !== undefined ? { dialect } : {}),
    ...(customDialect !== undefined ? { customDialect } : {}),
    ...(correctionKind !== undefined ? { correctionKind } : {}),
    ...(suggestedReading !== undefined ? { suggestedReading } : {}),
    ...(mandarin !== undefined ? { mandarin } : {}),
    ...(zhGloss !== undefined ? { zhGloss } : {}),
    ...(enGloss !== undefined ? { enGloss } : {}),
    ...(exampleHak !== undefined ? { exampleHak } : {}),
    ...(exampleZh !== undefined ? { exampleZh } : {}),
    ...(note !== undefined ? { note } : {}),
    ...(contributor !== undefined ? { contributor } : {}),
    ...(ccByConsent !== undefined ? { ccByConsent } : {}),
    ...(showOptional !== undefined ? { showOptional } : {}),
  };
}

export function createContributionHandoff(
  trigger: ContributionTrigger,
  draft: ContributionFormDraft,
): ContributionHandoff {
  return {
    version: HANDOFF_VERSION,
    trigger: {
      mode: trigger.mode,
      headword: trigger.headword,
      ...(trigger.dialect !== undefined ? { dialect: trigger.dialect } : {}),
      ...(trigger.currentReading !== undefined
        ? { currentReading: trigger.currentReading }
        : {}),
      ...(trigger.contextDialects !== undefined
        ? { contextDialects: trigger.contextDialects }
        : {}),
      ...(trigger.fieldworkPts !== undefined ? { fieldworkPts: trigger.fieldworkPts } : {}),
    },
    draft: { ...draft },
  };
}

export function contributionDraftStorageKey(
  trigger: Pick<ContributionTrigger, "mode" | "headword">,
): string {
  return `${trigger.mode}:${trigger.headword}`;
}

export function encodeContributionHandoff(handoff: ContributionHandoff): string {
  const compressed = zlibSync(strToU8(JSON.stringify(handoff)), { level: 9 });
  const token = HANDOFF_PREFIX + encodeBase64Url(compressed);
  if (token.length > MAX_CONTRIBUTION_HANDOFF_TOKEN_LENGTH) {
    throw new ContributionHandoffTooLargeError();
  }
  return token;
}

export function decodeContributionHandoff(token: string): ContributionHandoff | null {
  if (!token.startsWith(HANDOFF_PREFIX) || token.length > MAX_CONTRIBUTION_HANDOFF_TOKEN_LENGTH) {
    return null;
  }
  const compressed = decodeBase64Url(token.slice(HANDOFF_PREFIX.length));
  if (!compressed) return null;

  try {
    // Decompress into a bounded buffer so a hostile fragment cannot allocate
    // an arbitrary amount of memory.
    const output = new Uint8Array(MAX_HANDOFF_JSON_BYTES + 1);
    const inflated = unzlibSync(compressed, { out: output });
    if (inflated.length > MAX_HANDOFF_JSON_BYTES) return null;
    const raw = JSON.parse(strFromU8(inflated)) as unknown;
    if (!isRecord(raw) || raw.version !== HANDOFF_VERSION) return null;

    const trigger = readTrigger(raw.trigger);
    const draft = readDraft(raw.draft);
    if (!trigger || !draft) return null;
    return { version: HANDOFF_VERSION, trigger, draft };
  } catch {
    return null;
  }
}

export function parseContributionHandoffHash(hash: string): ContributionHandoff | null {
  const source = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!source) return null;
  const token = new URLSearchParams(source).get(CONTRIBUTION_HANDOFF_PARAM);
  return token ? decodeContributionHandoff(token) : null;
}

export function contributionSiteBaseUrl(): string {
  const configured = import.meta.env.VITE_CONTRIBUTION_SITE_URL;
  return typeof configured === "string" && configured.trim()
    ? configured.trim()
    : DEFAULT_CONTRIBUTION_SITE_URL;
}

export function buildContributionHandoffUrl(
  baseUrl: string,
  handoff: ContributionHandoff,
): string {
  const token = encodeContributionHandoff(handoff);
  const url = new URL("/review", baseUrl);
  url.hash = `${CONTRIBUTION_HANDOFF_PARAM}=${token}`;
  return url.toString();
}

export function contributionTriggerFromHandoff(
  handoff: ContributionHandoff,
): ContributionTrigger {
  return {
    ...handoff.trigger,
    fromHandoff: true,
  };
}

export function buildContributionReturnUrl(notice: ContributionSubmissionNotice): string {
  const url = new URL(CONTRIBUTION_RETURN_BASE);
  url.searchParams.set("headword", notice.headword);
  url.searchParams.set("issueNumber", String(notice.issueNumber));
  url.searchParams.set("issueUrl", notice.issueUrl);
  url.searchParams.set("submittedAt", notice.submittedAt);
  return url.toString();
}

export function parseContributionReturnUrl(rawUrl: string): ContributionSubmissionNotice | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (
    url.protocol !== "org.hakkacl.openhakka:" ||
    url.hostname !== "contribution" ||
    url.pathname !== "/submitted"
  ) {
    return null;
  }

  const headword = url.searchParams.get("headword") ?? "";
  const issueNumberRaw = url.searchParams.get("issueNumber") ?? "";
  const issueUrl = url.searchParams.get("issueUrl") ?? "";
  const issueNumber = Number(issueNumberRaw);
  if (
    !headword ||
    headword.length > 1_000 ||
    !Number.isSafeInteger(issueNumber) ||
    issueNumber <= 0 ||
    !CONTRIBUTION_ISSUE_URL.test(issueUrl)
  ) {
    return null;
  }
  if (issueUrl !== `https://github.com/HakkaCL/OpenHakka-web/issues/${issueNumber}`) {
    return null;
  }

  const submittedAtRaw = url.searchParams.get("submittedAt") ?? "";
  const submittedAt = Number.isNaN(Date.parse(submittedAtRaw))
    ? new Date().toISOString()
    : submittedAtRaw;

  return { headword, issueNumber, issueUrl, submittedAt };
}
