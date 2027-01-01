import { describe, expect, it } from "vitest";
import { strToU8, zlibSync } from "fflate";
import {
  buildContributionHandoffUrl,
  buildContributionReturnUrl,
  contributionDraftStorageKey,
  contributionTriggerFromHandoff,
  createContributionHandoff,
  decodeContributionHandoff,
  encodeContributionHandoff,
  ContributionHandoffTooLargeError,
  MAX_CONTRIBUTION_HANDOFF_TOKEN_LENGTH,
  parseContributionHandoffHash,
  parseContributionReturnUrl,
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

  it("round-trips the website-to-app submission callback", () => {
    const notice = {
      headword: "屋下",
      issueNumber: 42,
      issueUrl: "https://github.com/HakkaCL/OpenHakka-web/issues/42",
      submittedAt: "2027-01-01T15:00:00.000Z",
    };
    const url = new URL(buildContributionReturnUrl(notice));

    expect(url.protocol).toBe("org.hakkacl.openhakka:");
    expect(url.hostname).toBe("contribution");
    expect(url.pathname).toBe("/submitted");
    expect(parseContributionReturnUrl(url.toString())).toEqual(notice);
  });

  it("rejects forged contribution callbacks", () => {
    const valid =
      "org.hakkacl.openhakka://contribution/submitted?headword=%E5%B1%8B%E4%B8%8B&issueNumber=42&issueUrl=https%3A%2F%2Fgithub.com%2FHakkaCL%2FOpenHakka-web%2Fissues%2F42&submittedAt=2027-01-01T15%3A00%3A00.000Z";

    expect(parseContributionReturnUrl(valid)).not.toBeNull();
    expect(parseContributionReturnUrl(valid.replace("org.hakkacl.openhakka:", "other:"))).toBeNull();
    expect(parseContributionReturnUrl(valid.replace("issueNumber=42", "issueNumber=0"))).toBeNull();
    expect(parseContributionReturnUrl(valid.replace("issues%2F42", "issues%2F99"))).toBeNull();
    expect(
      parseContributionReturnUrl(valid.replace("github.com%2FHakkaCL", "evil.example%2FHakkaCL")),
    ).toBeNull();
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
