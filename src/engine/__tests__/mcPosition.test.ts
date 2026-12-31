import { describe, expect, it } from "vitest";
import type { CharRecord } from "../../types";
import { parseMcPosition, sortMcEntries, sortReadingsByMc } from "../mcPosition";

const fsSpec = "node:" + "fs";
const { readFileSync } = (await import(/* @vite-ignore */ fsSpec)) as {
  readFileSync: (path: string, encoding: "utf8") => string;
};

describe("Guangyun position parser", () => {
  it("parses all six display components", () => {
    expect(parseMcPosition("云合三B支平")).toEqual([
      "云", "次濁", "止", "三", "合", "平",
    ]);
    expect(parseMcPosition("見開二肴去")).toEqual([
      "見", "全清", "效", "二", "開", "去",
    ]);
    expect(parseMcPosition("澄三鍾平")).toEqual([
      "澄", "全濁", "通", "三", "", "平",
    ]);
  });

  it("agrees with every primary MC decomposition in the shipped core chars", () => {
    const chars = JSON.parse(
      readFileSync("public/data/core_chars.json", "utf8"),
    ) as Record<string, CharRecord>;
    for (const [ch, rec] of Object.entries(chars)) {
      if (!rec.mc || !rec.mp) continue;
      expect(parseMcPosition(rec.mc), ch).toEqual(rec.mp);
    }
  });

  it("rejects non-Guangyun strings", () => {
    expect(parseMcPosition("")).toBeNull();
    expect(parseMcPosition("foo")).toBeNull();
  });

  it("orders positions by tone without depending on variety order", () => {
    const positions = [
      { position: "見開二肴去", order: 1 },
      { position: "透開四青平", order: 2 },
      { position: "疑開三B真上", order: 3 },
      { position: "見開二肴平", order: 4 },
      { position: "見開二肴入", order: 5 },
    ];
    expect(sortMcEntries(positions).map((entry) => entry.position)).toEqual([
      "透開四青平",
      "見開二肴平",
      "疑開三B真上",
      "見開二肴去",
      "見開二肴入",
    ]);
  });

  it("orders CLDF readings by their Guangyun tone", () => {
    const readings = [
      { id: "b", mc: "見開二肴去" },
      { id: "a", mc: "見開二肴平" },
      { id: "c", mc: "疑開三B真上" },
    ];
    expect(sortReadingsByMc(readings).map((reading) => reading.id)).toEqual(["a", "c", "b"]);
  });
});
