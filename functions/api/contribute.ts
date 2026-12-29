import { buildGitHubIssue, validateContributionPayload } from "../../src/engine/contribution";

interface Env {
  GITHUB_TOKEN?: string;
  GITHUB_REPO?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}

interface PagesCtx {
  request: Request;
  env: Env;
}

const MAX_BODY_BYTES = 20_000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 8;
const RATE_MAX_KEYS = 2000;
const ipHits = new Map<string, number[]>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function isAllowedOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return (
      host === "openhakka.com" ||
      host === "www.openhakka.com" ||
      host === "openhakka-web.pages.dev" ||
      host.endsWith(".openhakka-web.pages.dev") ||
      host === "localhost" ||
      host === "127.0.0.1"
    );
  } catch {
    return false;
  }
}

function checkRateLimit(ip: string): boolean {
  if (!ip) return true;
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;
  const prev = ipHits.get(ip) ?? [];
  const recent = prev.filter((ts) => ts > cutoff);
  if (recent.length >= RATE_MAX_REQUESTS) {
    ipHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  if (ipHits.size >= RATE_MAX_KEYS) {
    ipHits.clear();
  }
  ipHits.set(ip, recent);
  return true;
}

async function verifyTurnstile(secret: string, token: string, remoteIp: string): Promise<boolean> {
  const form = new URLSearchParams({
    secret,
    response: token,
    ...(remoteIp ? { remoteip: remoteIp } : {}),
  });
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { success?: boolean };
  return data.success === true;
}

export const onRequestGet = async ({ env }: PagesCtx): Promise<Response> => {
  const turnstileSiteKey =
    env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY ? env.TURNSTILE_SITE_KEY : null;
  return jsonResponse({
    enabled: Boolean(env.GITHUB_TOKEN),
    turnstileSiteKey,
  });
};

export const onRequestPost = async ({ request, env }: PagesCtx): Promise<Response> => {
  const origin = request.headers.get("Origin");
  if (origin && !isAllowedOrigin(origin)) {
    return jsonResponse({ error: "Origin not allowed" }, 403);
  }

  const contentType = request.headers.get("Content-Type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonResponse({ error: "Expected application/json" }, 415);
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: "Payload too large" }, 413);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return jsonResponse({ error: "Malformed JSON" }, 400);
  }

  const rawObj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (rawObj && typeof rawObj.elapsedMs === "number" && rawObj.elapsedMs < 600) {
    return jsonResponse({ error: "Submission too fast" }, 400);
  }

  const validated = validateContributionPayload(raw);
  if (!validated.ok) {
    return jsonResponse({ error: validated.error }, 400);
  }

  if (!env.GITHUB_TOKEN) {
    return jsonResponse(
      { error: "Contribution API is not configured yet", fallbackAvailable: true },
      503,
    );
  }

  const ip = request.headers.get("CF-Connecting-IP") ?? "";
  if (env.TURNSTILE_SECRET_KEY) {
    const token =
      rawObj && typeof rawObj.turnstileToken === "string" ? rawObj.turnstileToken.trim() : "";
    if (!token) {
      return jsonResponse({ error: "Missing Turnstile verification token" }, 403);
    }
    const ok = await verifyTurnstile(env.TURNSTILE_SECRET_KEY, token, ip);
    if (!ok) {
      return jsonResponse({ error: "Turnstile verification failed" }, 403);
    }
  }

  if (!checkRateLimit(ip)) {
    return jsonResponse({ error: "Too many submissions, please try again later" }, 429);
  }

  const repo = env.GITHUB_REPO || "HakkaCL/OpenHakka-web";
  const issue = buildGitHubIssue(validated.data);

  const ghRes = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "openhakka-contribute",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(issue),
  });

  if (!ghRes.ok) {
    return jsonResponse(
      { error: "Failed to record contribution upstream", fallbackAvailable: true },
      502,
    );
  }

  const created = (await ghRes.json()) as { number: number; html_url: string };
  return jsonResponse({ issueNumber: created.number, issueUrl: created.html_url }, 201);
};
