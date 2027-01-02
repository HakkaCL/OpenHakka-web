import { describe, expect, it } from "vitest";
import {
  buildGitHubFallbackUrl,
  buildGitHubIssue,
  escapeMarkdown,
  formatContributionError,
  formatContributionPlainText,
  validateContributionPayload,
} from "../contribution";

describe("contribution schema, validation, and issue builder", () => {
  it("validates all four contribution modes", () => {
    const newGloss = validateContributionPayload({
      mode: "new-gloss",
      headword: "斷掌",
      dialect: "huiyang",
      mandarin: "通貫掌",
      zhGloss: "掌心僅有一道橫貫紋路。",
      ccByConsent: true,
      fieldworkPts: 4,
      contextDialects: { huiyang: "don5 zong3", meixian: "ton5 zong3" },
    });
    expect(newGloss.ok).toBe(true);

    const correction = validateContributionPayload({
      mode: "correction",
      headword: "發夢",
      dialect: "huiyang",
      correctionKind: "reading",
      suggestedReading: "讀如「撥」",
      ccByConsent: true,
    });
    expect(correction.ok).toBe(true);

    const newWord = validateContributionPayload({
      mode: "new-word",
      headword: "食晏",
      dialect: "other",
      customDialect: "廣東河源紫金",
      mandarin: "吃午飯",
      ccByConsent: true,
    });
    expect(newWord.ok).toBe(true);

    const charCorr = validateContributionPayload({
      mode: "char-correction",
      headword: "𠊎",
      dialect: "huiyang",
      note: "補充口語讀音說明",
      ccByConsent: true,
    });
    expect(charCorr.ok).toBe(true);
  });

  it("rejects missing required fields, missing consent, honeypot, and oversized inputs", () => {
    expect(
      validateContributionPayload({ mode: "new-gloss", headword: "發夢", zhGloss: "x", ccByConsent: false }).ok,
    ).toBe(false);
    expect(
      validateContributionPayload({ mode: "new-gloss", headword: "發夢", ccByConsent: true }).ok,
    ).toBe(false);
    expect(
      validateContributionPayload({
        mode: "new-word",
        headword: "測試",
        mandarin: "测试",
        ccByConsent: true,
        website: "https://spam.example",
      }).ok,
    ).toBe(false);
    expect(
      validateContributionPayload({
        mode: "new-gloss",
        headword: "測試",
        zhGloss: "x".repeat(1501),
        ccByConsent: true,
      }).ok,
    ).toBe(false);
    expect(
      validateContributionPayload({
        mode: "correction",
        headword: "測試",
        ccByConsent: true,
      }).ok,
    ).toBe(false);
  });

  it("escapes @mentions, links, and code fence breakouts and emits 13-column tsvDraft", () => {
    expect(escapeMarkdown("hi @everyone [phish](https://evil.example)")).toBe(
      "hi \\@everyone \\[phish\\]\\(https://evil\\.example\\)",
    );

    const parsed = validateContributionPayload({
      mode: "new-gloss",
      headword: "測試詞",
      dialect: "huiyang",
      mandarin: "测试",
      zhGloss: "說明 ```\n@admin [bad](https://x.y)",
      exampleHak: "𠊎試下。",
      exampleZh: "我試一下。",
      contributor: "@tester",
      ccByConsent: true,
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const issue = buildGitHubIssue(parsed.data, "2026-12-29T05:00:00.000Z");
    expect(issue.title).toBe("[補充釋義] 測試詞");
    expect(issue.labels).toEqual(["community-contribution", "type:new-gloss"]);
    expect(issue.body).toContain("\\@admin");
    expect(issue.body).toContain("\\[bad\\]\\(https://x\\.y\\)");
    expect(issue.body).toContain("<!-- openhakka-contribution:v1 -->");

    const match = /```json\n([\s\S]*?)\n```/.exec(issue.body);
    expect(match).not.toBeNull();
    const jsonPayload = JSON.parse(match![1]);
    expect(jsonPayload.schema).toBe("openhakka-contribution/v1");
    expect(Object.keys(jsonPayload.tsvDraft)).toEqual([
      "headword",
      "mandarin",
      "english",
      "pos",
      "register",
      "hak_gloss",
      "en_gloss",
      "example_hak",
      "example_zh",
      "example_en",
      "concept_id",
      "grade",
      "note",
    ]);
    expect(jsonPayload.tsvDraft.headword).toBe("測試詞");
    expect(jsonPayload.tsvDraft.hak_gloss).toBe("說明 ```\n@admin [bad](https://x.y)");

    const url = buildGitHubFallbackUrl(parsed.data);
    expect(url.startsWith("https://github.com/HakkaCL/OpenHakka-web/issues/new?")).toBe(true);
    expect(url.length).toBeLessThan(8000);
  });

  it("returns structured validation codes and localized error messages", () => {
    const res = validateContributionPayload({
      mode: "new-gloss",
      headword: "測試",
      zhGloss: "釋義",
      ccByConsent: false,
    });
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe("consent_required");
    expect(formatContributionError(res, "zh-Hant")).toContain("CC BY 4.0");
    expect(formatContributionError(res, "zh-Hant")).toContain("勾選");
    expect(formatContributionError(res, "zh-Hans")).toContain("勾选");
    expect(formatContributionError(res, "en")).toBe("CC BY 4.0 originality consent is required");

    const tooLong = validateContributionPayload({
      mode: "new-gloss",
      headword: "測試",
      zhGloss: "a".repeat(1501),
      ccByConsent: true,
    });
    expect(tooLong.ok).toBe(false);
    if (tooLong.ok) return;
    expect(tooLong.code).toBe("field_too_long");
    expect(formatContributionError(tooLong, "zh-Hans")).toContain("中文释义");
  });

  it("never claims CC BY 4.0 confirmation in fallback outputs when ccByConsent is false", () => {
    const draft = {
      mode: "new-gloss" as const,
      headword: "測試詞",
      dialect: "huiyang",
      zhGloss: "未勾選測試",
      ccByConsent: false,
    };
    const issue = buildGitHubIssue(draft, "2026-12-31T00:00:00.000Z");
    expect(issue.body).toContain("待確認（尚未勾選 CC BY 4.0 原創確認");
    expect(issue.body).not.toContain("已確認原創並同意以 CC BY 4.0");
    expect(issue.body).toContain('"license": "PENDING-CC-BY-4.0"');

    const plain = formatContributionPlainText(draft);
    expect(plain).toContain("待確認（尚未勾選 CC BY 4.0 原創確認）");
    expect(plain).not.toContain("授權：CC BY 4.0 原創確認");
  });
});
