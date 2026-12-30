import { describe, expect, it } from "vitest";
import { cycleThemeMode, parseThemeMode, resolveIsDark } from "../theme";

describe("theme mode helpers", () => {
  it("defaults missing or unknown stored values to system", () => {
    expect(parseThemeMode(null)).toBe("system");
    expect(parseThemeMode(undefined)).toBe("system");
    expect(parseThemeMode("")).toBe("system");
    expect(parseThemeMode("sepia")).toBe("system");
    expect(parseThemeMode("light")).toBe("light");
    expect(parseThemeMode("dark")).toBe("dark");
    expect(parseThemeMode("system")).toBe("system");
  });

  it("resolves effective dark mode against OS preference", () => {
    expect(resolveIsDark("system", true)).toBe(true);
    expect(resolveIsDark("system", false)).toBe(false);
    expect(resolveIsDark("dark", false)).toBe(true);
    expect(resolveIsDark("light", true)).toBe(false);
  });

  it("cycles cleanly through system -> light -> dark -> system", () => {
    expect(cycleThemeMode("system")).toBe("light");
    expect(cycleThemeMode("light")).toBe("dark");
    expect(cycleThemeMode("dark")).toBe("system");
  });
});
