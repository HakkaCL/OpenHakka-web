import type { HistLexSourceId } from "../types";

export interface EntryCitationSources {
  hasCoreRecord?: boolean;
  glossSources?: string[];
  exampleSources?: string[];
  hasMoe?: boolean;
  hasHakkaCert?: boolean;
  histLexSources?: HistLexSourceId[];
  hasCldf?: boolean;
}

function mapRawSourceToBibNote(raw: string): string | null {
  const s = raw.trim();
  if (!s || s === "OpenHakka 詞義庫" || s === "OpenHakka") return null;
  if (s.includes("梅惠客家話詞表") || s.toLowerCase().includes("zenodo")) {
    return "Meizhou--Huizhou Hakka Wordlist (SynDict and contributors, 2026, DOI: 10.5281/zenodo.24754884, CC BY-SA 4.0)";
  }
  if (s.startsWith("維基詞典")) {
    return "Chinese Wiktionary contributors via kaikki.org (CC BY-SA 4.0)";
  }
  if (s.startsWith("Wiktionary")) {
    return "English Wiktionary contributors via kaikki.org (CC BY-SA 4.0)";
  }
  if (s === "CC-CEDICT") {
    return "CC-CEDICT / MDBG (CC BY-SA 4.0)";
  }
  if (s.startsWith("客家語維基百科")) {
    return "Hakka Wikipedia contributors (CC BY-SA 4.0)";
  }
  return s;
}

function collectUpstreamBibNotes(sources: EntryCitationSources): string[] {
  const out: string[] = [];
  const push = (item: string | null) => {
    if (item && !out.includes(item)) out.push(item);
  };

  for (const raw of sources.glossSources ?? []) {
    push(mapRawSourceToBibNote(raw));
  }
  for (const raw of sources.exampleSources ?? []) {
    push(mapRawSourceToBibNote(raw));
  }
  if (sources.hasCldf) {
    push("Hakka-CLDF comparative readings (HakkaCL, MCPDict, HKILANG; CC BY 4.0 / MIT)");
  }
  for (const hist of sources.histLexSources ?? []) {
    if (hist === "rey1926") {
      push("Rey (1926) Hakka--French Dictionary (Public Domain; ref. ZH CC BY 4.0)");
    } else if (hist === "maciver1926") {
      push("MacIver & MacKenzie (1926) Hakka--English Dictionary (Public Domain; ref. ZH CC BY 4.0)");
    } else if (hist === "schaank1897") {
      push("Schaank (1897) Het Loeh-Foeng-Dialect (Public Domain)");
    }
  }
  if (sources.hasMoe) {
    push("Taiwan MOE Hakka Dictionary (Taiwan Ministry of Education, CC BY-ND 3.0 TW)");
  }
  if (sources.hasHakkaCert) {
    push("Hakka Affairs Council Certification Vocabulary (CC BY-NC-ND 3.0 TW)");
  }
  return out;
}

export function buildEntryBibtex({
  key,
  title,
  path,
  builtAt,
  sources,
}: {
  key: string;
  title: string;
  path: string;
  builtAt?: string;
  sources?: EntryCitationSources;
}): string {
  const year = (builtAt || "2026").slice(0, 4);
  const url = `https://openhakka.com${path.startsWith("/") ? path : `/${path}`}`;

  const hist = [...new Set(sources?.histLexSources ?? [])];
  const hasMoe = Boolean(sources?.hasMoe);
  const hasHakkaCert = Boolean(sources?.hasHakkaCert);
  const hasVerbatim = hasMoe || hasHakkaCert || hist.length > 0;

  if (sources?.hasCoreRecord === false && hasVerbatim) {
    if (hasMoe && !hasHakkaCert && hist.length === 0) {
      return `@misc{${key},\n  author = {{Taiwan Ministry of Education}},\n  title = {${title} — Dictionary of Frequently-Used Taiwan Hakka (臺灣客語辭典)},\n  url = {${url}},\n  note = {CC BY-ND 3.0 TW; accessed verbatim via OpenHakka; official site: https://hakkadict.moe.edu.tw/}\n}`;
    }
    if (hasHakkaCert && !hasMoe && hist.length === 0) {
      return `@misc{${key},\n  author = {{Hakka Affairs Council (Taiwan)}},\n  title = {${title} — Hakka Proficiency Certification Basic Vocabulary (115年度客語能力認證基本詞彙)},\n  year = {2026},\n  url = {${url}},\n  note = {CC BY-NC-ND 3.0 TW (non-commercial only); accessed verbatim via OpenHakka; source: https://elearning.hakka.gov.tw/hakka/download-files}\n}`;
    }
    if (!hasMoe && !hasHakkaCert && hist.length === 1) {
      if (hist[0] === "rey1926") {
        return `@book{${key},\n  author = {Rey, Charles},\n  title = {${title} — Dictionnaire Chinois-Français dialecte Hac-ka},\n  year = {1926},\n  publisher = {Imprimerie de la Société des Missions-Étrangères, Hong Kong},\n  url = {${url}},\n  note = {Public Domain original; structured edition and Traditional Chinese reference gloss by HakkaCL (CC BY 4.0) via OpenHakka}\n}`;
      }
      if (hist[0] === "maciver1926") {
        return `@book{${key},\n  author = {MacIver, Donald and MacKenzie, M. C.},\n  title = {${title} — A Chinese-English Dictionary: Hakka-Dialect as Spoken in Kwang-Tung Province},\n  year = {1926},\n  publisher = {Presbyterian Mission Press, Shanghai},\n  url = {${url}},\n  note = {Public Domain original; structured edition and Traditional Chinese reference gloss by HakkaCL (CC BY 4.0) via OpenHakka}\n}`;
      }
    }
    const fallbackNotes = collectUpstreamBibNotes(sources);
    return `@misc{${key},\n  author = {{OpenHakka / HakkaCL (Verbatim Reference Compilation)}},\n  title = {${title} — OpenHakka Reference Entry},\n  year = {${year}},\n  url = {${url}},\n  note = {Verbatim reference entry compiling: ${fallbackNotes.join("; ")}. Please cite the primary source(s) directly.}\n}`;
  }

  const upstreamNotes = sources ? collectUpstreamBibNotes(sources) : [];
  if (upstreamNotes.length > 0) {
    return `@misc{${key},\n  author = {{OpenHakka / HakkaCL Contributors}},\n  title = {${title} — OpenHakka Open Dictionary},\n  year = {${year}},\n  url = {${url}},\n  note = {Includes material from: ${upstreamNotes.join("; ")}. Please also cite the primary source(s) used.}\n}`;
  }

  return `@misc{${key},\n  author = {{OpenHakka / HakkaCL Contributors}},\n  title = {${title} — OpenHakka Open Dictionary},\n  year = {${year}},\n  url = {${url}}\n}`;
}
