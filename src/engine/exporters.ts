import { strToU8, zipSync } from "fflate";
import type { AnnotatedChar } from "./annotator";
import type { NotationMode } from "../types";
import { formatHppSyllable } from "./phonology";

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

export function formatTokenPron(
  token: AnnotatedChar,
  mode: NotationMode,
  dialectSlug: string,
  nlFuzzy: boolean,
  toneValues?: Record<string, string>,
): string | null {
  if (!token.pron) return null;
  return formatHppSyllable(
    token.pron,
    mode,
    dialectSlug,
    nlFuzzy,
    toneValues,
    token.sandhiToneValue,
  );
}

export function exportInlinePlain(
  tokens: AnnotatedChar[],
  mode: NotationMode,
  dialectSlug: string,
  nlFuzzy: boolean,
  toneValues?: Record<string, string>,
): string {
  return tokens
    .map((t) => {
      const p = formatTokenPron(t, mode, dialectSlug, nlFuzzy, toneValues);
      return p ? `${t.char}(${p})` : t.char;
    })
    .join("");
}

export function exportRubyInnerHtml(
  tokens: AnnotatedChar[],
  mode: NotationMode,
  dialectSlug: string,
  nlFuzzy: boolean,
  toneValues?: Record<string, string>,
): string {
  return tokens
    .map((t) => {
      if (t.char === "\n") return "<br />";
      const p = formatTokenPron(t, mode, dialectSlug, nlFuzzy, toneValues);
      if (!p) return escapeHtml(t.char);
      return `<ruby>${escapeHtml(t.char)}<rt>${escapeHtml(p)}</rt></ruby>`;
    })
    .join("");
}

export function exportStandaloneHtml(
  title: string,
  dialectName: string,
  tokens: AnnotatedChar[],
  mode: NotationMode,
  dialectSlug: string,
  nlFuzzy: boolean,
  toneValues?: Record<string, string>,
): string {
  const ruby = exportRubyInnerHtml(tokens, mode, dialectSlug, nlFuzzy, toneValues);
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)} — OpenHakka</title>
<style>
  body { font-family: "Songti TC", "Noto Serif TC", "MingLiU-ExtB", serif; max-width: 780px; margin: 48px auto; padding: 0 24px; line-height: 2.5; font-size: 22px; color: #1d2733; background: #fbf9f4; }
  h1 { font-size: 24px; margin: 0 0 4px; color: #1e3355; }
  .meta { font-family: system-ui, sans-serif; font-size: 13px; color: #5f6b75; margin-bottom: 32px; border-bottom: 1px solid #d8cfbf; padding-bottom: 12px; }
  ruby { ruby-align: center; margin: 0 2px; }
  rt { font-family: "SFMono-Regular", "Charis SIL", monospace; font-size: 11px; color: #1e3355; letter-spacing: 0.01em; }
  @media print { body { background: #fff; margin: 16mm auto; } }
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<div class="meta">OpenHakka Open Dictionary · ${escapeHtml(dialectName)} · ${escapeHtml(mode)}</div>
<article>${ruby}</article>
</body>
</html>`;
}

export interface SrtCue {
  index: string;
  timecode: string;
  lines: string[];
}

export function parseSrt(srt: string): SrtCue[] {
  const normalized = srt.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) return [];
  const blocks = normalized.split(/\n{2,}/);
  const cues: SrtCue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    if (lines.length < 2) continue;
    let tcIdx = 0;
    if (/^\d+$/.test(lines[0].trim()) && lines[1]?.includes("-->")) {
      tcIdx = 1;
    } else if (!lines[0].includes("-->")) {
      continue;
    }
    const index = tcIdx === 1 ? lines[0].trim() : String(cues.length + 1);
    const timecode = lines[tcIdx].trim();
    const textLines = lines.slice(tcIdx + 1);
    cues.push({ index, timecode, lines: textLines });
  }
  return cues;
}

export function exportAnnotatedSrt(
  cues: SrtCue[],
  annotateLine: (line: string) => AnnotatedChar[],
  mode: NotationMode,
  dialectSlug: string,
  nlFuzzy: boolean,
  toneValues?: Record<string, string>,
): string {
  return cues
    .map((cue) => {
      const rendered = cue.lines.map((ln) => {
        const toks = annotateLine(ln);
        const pronLine = toks
          .map((t) => formatTokenPron(t, mode, dialectSlug, nlFuzzy, toneValues) ?? "")
          .filter(Boolean)
          .join(" ");
        return pronLine ? `${pronLine}\n${ln}` : ln;
      });
      return `${cue.index}\n${cue.timecode}\n${rendered.join("\n")}`;
    })
    .join("\n\n") + "\n";
}

/**
 * Pure-browser EPUB 3 packager using `fflate` (uncompressed `mimetype` first per spec).
 */
export function buildEpub3Bytes(
  title: string,
  dialectName: string,
  tokens: AnnotatedChar[],
  mode: NotationMode,
  dialectSlug: string,
  nlFuzzy: boolean,
  toneValues?: Record<string, string>,
): Uint8Array {
  const safeTitle = escapeHtml(title || "客家話注音文稿");
  const safeDialect = escapeHtml(dialectName);
  const modified = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const bookId = `urn:uuid:hakkacl-${Date.now().toString(16)}`;

  // Convert lines into valid XHTML paragraphs with <ruby>
  const paragraphs: string[] = [];
  let buf: string[] = [];
  for (const t of tokens) {
    if (t.char === "\n") {
      if (buf.length) {
        paragraphs.push(`<p>${buf.join("")}</p>`);
        buf = [];
      }
      continue;
    }
    const p = formatTokenPron(t, mode, dialectSlug, nlFuzzy, toneValues);
    if (p) {
      buf.push(`<ruby>${escapeHtml(t.char)}<rt>${escapeHtml(p)}</rt></ruby>`);
    } else {
      buf.push(escapeHtml(t.char));
    }
  }
  if (buf.length) paragraphs.push(`<p>${buf.join("")}</p>`);

  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;

  const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">${bookId}</dc:identifier>
    <dc:title>${safeTitle}</dc:title>
    <dc:language>hak</dc:language>
    <dc:creator>OpenHakka Open Dictionary</dc:creator>
    <meta property="dcterms:modified">${modified}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="style" href="style.css" media-type="text/css"/>
    <item id="ch1" href="chapter.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
  </spine>
</package>`;

  const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-Hant">
<head><meta charset="utf-8"/><title>${safeTitle}</title></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>目錄</h1>
    <ol><li><a href="chapter.xhtml">${safeTitle}</a></li></ol>
  </nav>
</body>
</html>`;

  const styleCss = `body { font-family: serif; line-height: 2.3; margin: 1.5em; color: #1d2733; }
h1 { font-size: 1.3em; color: #1e3355; margin-bottom: 0.25em; }
.meta { font-family: sans-serif; font-size: 0.8em; color: #5f6b75; margin-bottom: 1.5em; }
p { margin: 0.6em 0; }
ruby { ruby-align: center; }
rt { font-size: 0.52em; color: #1e3355; font-family: monospace; }`;

  const chapterXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-Hant">
<head>
  <meta charset="utf-8"/>
  <title>${safeTitle}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
  <h1>${safeTitle}</h1>
  <p class="meta">OpenHakka · ${safeDialect} · ${escapeHtml(mode)}</p>
  ${paragraphs.join("\n  ")}
</body>
</html>`;

  // fflate zipSync stores `mimetype` first with level: 0 (STORE / uncompressed) per EPUB OCF spec
  return zipSync(
    {
      mimetype: [strToU8("application/epub+zip"), { level: 0 }],
      "META-INF/container.xml": [strToU8(containerXml), { level: 6 }],
      "OEBPS/content.opf": [strToU8(contentOpf), { level: 6 }],
      "OEBPS/nav.xhtml": [strToU8(navXhtml), { level: 6 }],
      "OEBPS/style.css": [strToU8(styleCss), { level: 6 }],
      "OEBPS/chapter.xhtml": [strToU8(chapterXhtml), { level: 6 }],
    },
    { level: 6 },
  );
}
