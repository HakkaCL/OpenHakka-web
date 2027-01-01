import { describe, expect, it } from "vitest";
import { strToU8, zlibSync } from "fflate";
import {
  buildContributionHandoffUrl,
  contributionDraftStorageKey,
  contributionTriggerFromHandoff,
  createContributionHandoff,
  decodeContributionHandoff,
  encodeContributionHandoff,
  ContributionHandoffTooLargeError,
  MAX_CONTRIBUTION_HANDOFF_TOKEN_LENGTH,
  parseContributionHandoffHash,
  type ContributionFormDraft,
  type ContributionHandoff,
} from "../contributionHandoff";
import type { ContributionTrigger } from "../contribution";

const trigger: ContributionTrigger = {
  mode: "correction",
  headword: "屋下",
  dialect: "huiyang",
  currentReading: "vug5 ha1",
  contextDialects: { huiyang: "vug5 ha1", meixian: "vug5 ha1" },
  fieldworkPts: 12,
};

const draft: ContributionFormDraft = {
  headword: "屋下",
  dialect: "huiyang",
  customDialect: "",
  correctionKind: "reading",
  suggestedReading: "vug7 ha1",
  mandarin: "家里",
  zhGloss: "屋企；家。",
  enGloss: "home",
  exampleHak: "轉屋下。",
  exampleZh: "回家。",
  note: "聲調需要核對。",
  contributor: "阿明",
  ccByConsent: true,
  showOptional: true,
};

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return globalThis
    .btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

describe("contribution handoff", () => {
  it("round-trips trigger context and every form field", () => {
    const handoff = createContributionHandoff(trigger, draft);
    const token = encodeContributionHandoff(handoff);

    expect(token.startsWith("v1.")).toBe(true);
    expect(token).toMatch(/^v1\.[A-Za-z0-9_-]+$/);
    expect(token.length).toBeLessThanOrEqual(MAX_CONTRIBUTION_HANDOFF_TOKEN_LENGTH);
    expect(decodeContributionHandoff(token)).toEqual({
      version: 1,
      trigger: {
        mode: trigger.mode,
        headword: trigger.headword,
        dialect: trigger.dialect,
        currentReading: trigger.currentReading,
        contextDialects: trigger.contextDialects,
        fieldworkPts: trigger.fieldworkPts,
      },
      draft,
    });
  });

  it("builds a /review URL with the draft only in the fragment", () => {
    const handoff = createContributionHandoff(trigger, draft);
    const url = new URL(buildContributionHandoffUrl("https://openhakka.com", handoff));

    expect(url.origin).toBe("https://openhakka.com");
    expect(url.pathname).toBe("/review");
    expect(url.search).toBe("");
    const token = new URLSearchParams(url.hash.slice(1)).get("contribute");
    expect(token).toBe(encodeContributionHandoff(handoff));
    expect(parseContributionHandoffHash(url.hash)).toEqual(handoff);
  });

  it("restores the trigger context and marks it as a handoff", () => {
    const handoff = createContributionHandoff(trigger, draft);
    const restored = contributionTriggerFromHandoff(handoff);

    expect(restored).toEqual({
      mode: "correction",
      headword: "屋下",
      dialect: "huiyang",
      currentReading: "vug5 ha1",
      contextDialects: trigger.contextDialects,
      fieldworkPts: 12,
      fromHandoff: true,
    });
    expect("onNext" in restored).toBe(false);
  });

  it("accepts partial drafts and the new-word flow", () => {
    const handoff = createContributionHandoff(
      { mode: "new-word", headword: "", dialect: "hong-kong" },
      { headword: "新詞", dialect: "hong-kong", ccByConsent: false },
    );
    const decoded = decodeContributionHandoff(encodeContributionHandoff(handoff));
    expect(decoded?.trigger.headword).toBe("");
    expect(decoded?.draft).toEqual({
      headword: "新詞",
      dialect: "hong-kong",
      ccByConsent: false,
    });
    expect(contributionDraftStorageKey(handoff.trigger)).toBe("new-word:");
  });

  it("keeps browser draft keys identical to the drawer convention", () => {
    expect(contributionDraftStorageKey(trigger)).toBe("correction:屋下");
  });

  it("rejects malformed, unknown-version, and oversized tokens", () => {
    expect(decodeContributionHandoff("")).toBeNull();
    expect(decodeContributionHandoff("v2.AAAA")).toBeNull();
    expect(decodeContributionHandoff("v1.not*base64")).toBeNull();
    expect(decodeContributionHandoff(`v1.${"A".repeat(200_000)}`)).toBeNull();
    expect(parseContributionHandoffHash("#contribute=")).toBeNull();
    expect(parseContributionHandoffHash("#other=1")).toBeNull();
  });

  it("bounds decompression output even when the compressed token is small", () => {
    const oversized = {
      version: 1,
      trigger: { mode: "new-word", headword: "測試" },
      draft: { note: "a".repeat(256 * 1024) },
    };
    const token =
      "v1." + toBase64Url(zlibSync(strToU8(JSON.stringify(oversized)), { level: 9 }));

    expect(token.length).toBeLessThan(MAX_CONTRIBUTION_HANDOFF_TOKEN_LENGTH);
    expect(decodeContributionHandoff(token)).toBeNull();
  });

  it("refuses to create a URL when the form payload is incompressible and too large", () => {
    const random = new Uint8Array(30_000);
    globalThis.crypto.getRandomValues(random);
    const noisy = Array.from(random, (byte) => String.fromCharCode(33 + (byte % 90))).join("");
    const handoff: ContributionHandoff = createContributionHandoff(
      { mode: "new-word", headword: "" },
      { headword: "x", note: noisy },
    );

    expect(() => buildContributionHandoffUrl("https://openhakka.com", handoff)).toThrow(
      ContributionHandoffTooLargeError,
    );
  });
});
