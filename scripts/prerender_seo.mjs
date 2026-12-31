import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const SEO_DATA_PATH = path.join(ROOT, "public", "data", "seo_top_entries.json");
const MANIFEST_PATH = path.join(ROOT, "public", "data", "manifest.json");
const BASE_URL = "https://openhakka.com";

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function replaceMeta(html, { title, description, canonical, bodyFallback }) {
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
    `<meta name="description" content="${escapeHtml(description)}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
  );
  out = out.replace(
    "</head>",
    `  <link rel="canonical" href="${escapeHtml(canonical)}" />\n  </head>`,
  );
  if (bodyFallback) {
    out = out.replace(
      '<div id="root"></div>',
      `<div id="root"><noscript>${bodyFallback}</noscript></div>`,
    );
  }
  return out;
}

function writeRoute(relPath, html) {
  const dir = path.join(DIST, relPath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html, "utf-8");
}

function main() {
  let baseHtml = fs.readFileSync(path.join(DIST, "index.html"), "utf-8");
  let cldfCount = 231;
  if (fs.existsSync(MANIFEST_PATH)) {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"));
    const w = manifest.counts?.words;
    const c = manifest.counts?.chars;
    const v = manifest.counts?.cldfVarieties;
    const sheCount = Array.isArray(manifest.cldfVarieties)
      ? manifest.cldfVarieties.filter((item) => item && item.isShe).length
      : 16;
    if (typeof v === "number" && v > 0) cldfCount = v;
    const hakkaCount = Math.max(0, cldfCount - sheCount);
    if (typeof w === "number" && typeof c === "number" && typeof v === "number") {
      const desc = `客家話開放詞典與文章／字幕注音排版工具：覆蓋標準惠陽等十一個核心精校腔與 ${v} 個 CLDF 比較方言點（${hakkaCount} 客家話＋${sheCount} 畬話），收錄 ${w.toLocaleString()} 詞條與 ${c.toLocaleString()} 漢字，支援繁簡英三語反查、音系模糊查音與 EPUB / SRT / PDF 純前端注音匯出。`;
      const ogDesc = `${w.toLocaleString()} 客家話詞條、${c.toLocaleString()} 漢字、${v} 個比較方言點（${hakkaCount} 客家話＋${sheCount} 畬話）、A/B/C 透明分級釋義與純前端文章／字幕注音排版。`;
      baseHtml = baseHtml.replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
        `<meta name="description" content="${escapeHtml(desc)}" />`,
      );
      baseHtml = baseHtml.replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
        `<meta property="og:description" content="${escapeHtml(ogDesc)}" />`,
      );
      fs.writeFileSync(path.join(DIST, "index.html"), baseHtml, "utf-8");
    }
  }
  const urls = [`${BASE_URL}/`, `${BASE_URL}/guide`, `${BASE_URL}/annotate`, `${BASE_URL}/review`, `${BASE_URL}/about`];

  // Static app routes + 404 SPA fallback for GitHub Pages
  writeRoute(
    "guide",
    replaceMeta(baseHtml, {
      title: "擴展客拼（H++）速查｜客家話開放詞典 OpenHakka",
      description: "擴展客拼（H++）聲母、韻母、入聲韻尾與兩岸各腔聲調調值速查表，內建 10 種記音即時換算。",
      canonical: `${BASE_URL}/guide`,
      bodyFallback: "<h1>擴展客拼（H++）速查</h1>",
    }),
  );
  writeRoute(
    "annotate",
    replaceMeta(baseHtml, {
      title: "文章與字幕注音排版｜客家話開放詞典 OpenHakka",
      description: "純前端客家話多方言 Viterbi 注音排版工具，支援點字改音、PDF 列印、HTML、雙層 .srt 字幕與 EPUB 3 匯出。",
      canonical: `${BASE_URL}/annotate`,
      bodyFallback: "<h1>客家話文章與字幕注音排版</h1>",
    }),
  );
  writeRoute(
    "review",
    replaceMeta(baseHtml, {
      title: "待補釋義詞條｜客家話開放詞典 OpenHakka",
      description: "按獨立田野點共見數排序的客家話核心空白詞彙審校佇列，開放社群貢獻原創 CC BY 4.0 釋義。",
      canonical: `${BASE_URL}/review`,
      bodyFallback: "<h1>泛客語核心空白詞審校佇列</h1>",
    }),
  );
  writeRoute(
    "about",
    replaceMeta(baseHtml, {
      title: "關於客家話開放詞典｜OpenHakka",
      description: "OpenHakka 客家話開放詞典的離線架構、核心方言涵蓋、A/B/C/U 釋義分級、資料來源與授權隔離說明。",
      canonical: `${BASE_URL}/about`,
      bodyFallback: "<h1>關於客家話開放詞典</h1>",
    }),
  );
  // Scoped 404 handlers so missing JSON shards or JS chunks return HTTP 404,
  // while omitting root 404.html preserves Cloudflare Pages automatic SPA 200 fallback.
  const notFoundHtml = `<!doctype html><meta charset="utf-8"><title>404 Not Found</title>Not Found`;
  for (const sub of ["data", "assets"]) {
    const dir = path.join(DIST, sub);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "404.html"), notFoundHtml, "utf-8");
  }

  let wordCount = 0;
  let charCount = 0;
  if (fs.existsSync(SEO_DATA_PATH)) {
    const seo = JSON.parse(fs.readFileSync(SEO_DATA_PATH, "utf-8"));
    for (const item of seo.words ?? []) {
      const enc = encodeURIComponent(item.w);
      const gloss = item.zh || item.en || "";
      const title = `${item.w} (${item.p}) — 客家話讀音與釋義｜OpenHakka 客家話開放詞典`;
      const desc = gloss
        ? `客家話「${item.w}」讀音 ${item.p}（標準惠陽腔）：${gloss}`
        : `查詢客家話「${item.w}」（${item.p}）跨 10+1 個核心方言點讀音與語料用例。`;
      const canonical = `${BASE_URL}/word/${enc}`;
      writeRoute(
        path.join("word", item.w.normalize("NFC")),
        replaceMeta(baseHtml, {
          title,
          description: desc,
          canonical,
          bodyFallback: `<article><h1>${escapeHtml(item.w)}</h1><p>${escapeHtml(item.p)}</p><p>${escapeHtml(gloss)}</p></article>`,
        }),
      );
      urls.push(canonical);
      wordCount += 1;
    }
    for (const item of seo.chars ?? []) {
      const enc = encodeURIComponent(item.c);
      const title = `${item.c} (${item.p}) — 客家話字音、中古音與 ${cldfCount} 點分佈｜OpenHakka`;
      const desc = `漢字「${item.c}」標準惠陽讀音 ${item.p}${item.mc ? `，《廣韻》${item.mc}` : ""}${item.en ? `；${item.en}` : ""}。`;
      const canonical = `${BASE_URL}/char/${enc}`;
      writeRoute(
        path.join("char", item.c.normalize("NFC")),
        replaceMeta(baseHtml, {
          title,
          description: desc,
          canonical,
          bodyFallback: `<article><h1>${escapeHtml(item.c)}</h1><p>${escapeHtml(item.p)} ${escapeHtml(item.mc)}</p></article>`,
        }),
      );
      urls.push(canonical);
      charCount += 1;
    }
  }

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${escapeHtml(u)}</loc></url>`).join("\n")}
</urlset>
`;
  fs.writeFileSync(path.join(DIST, "sitemap.xml"), sitemap, "utf-8");
  fs.writeFileSync(
    path.join(DIST, "robots.txt"),
    `User-agent: *\nAllow: /\nSitemap: ${BASE_URL}/sitemap.xml\n`,
    "utf-8",
  );
  console.log(`[seo] Prerendered ${wordCount} word pages, ${charCount} char pages, sitemap (${urls.length} URLs).`);
}

main();
