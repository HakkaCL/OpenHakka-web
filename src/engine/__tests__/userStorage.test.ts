import { afterEach, describe, expect, it, vi } from "vitest";
import { loadPrefs, loadThemeMode, savePrefs, saveThemeMode } from "../userStorage";

function makeMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
}

describe("userStorage preferences and safe theme persistence", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists and restores hkilang_numeric notation", () => {
    vi.stubGlobal("window", { localStorage: makeMemoryStorage() });
    savePrefs({
      activeDialect: "huiyang",
      notation: "hkilang_numeric",
      nlFuzzy: false,
      locale: "zh-Hant",
    });
    expect(loadPrefs().notation).toBe("hkilang_numeric");
  });

  it("safely falls back when localStorage throws", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("quota");
        },
      },
    });
    expect(loadThemeMode()).toBe("system");
    expect(() => saveThemeMode("dark")).not.toThrow();
  });

  it("persists valid theme modes", () => {
    vi.stubGlobal("window", { localStorage: makeMemoryStorage() });
    saveThemeMode("dark");
    expect(loadThemeMode()).toBe("dark");
    saveThemeMode("light");
    expect(loadThemeMode()).toBe("light");
  });
});
