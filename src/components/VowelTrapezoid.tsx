import { useState } from "react";
import { useI18n } from "../i18n/messages";

interface Props {
  onSelectChar: (ch: string) => void;
  onTrySample?: (hpp: string) => void;
}

interface VowelSpec {
  id: string;
  sym: string;
  shortIpa: string;
  fullIpa: string;
  /** Vertical height: 0 = Close, 1 = Open */
  h: number;
  /** Horizontal backness: 0 = Front, 0.5 = Central, 1 = Back */
  b: number;
  /** Side of the cardinal dot: left = unrounded, right = rounded (or central display) */
  side: "left" | "right";
  tier: "core" | "extended";
  badgeZhHant: string;
  badgeZhHans: string;
  badgeEn: string;
  articZhHant: string;
  articZhHans: string;
  articEn: string;
  noteZhHant: string;
  noteZhHans: string;
  noteEn: string;
  examples: Array<{ ch?: string; hpp: string }>;
  pillWidth: number;
}

// Canonical 2:1 IPA vowel trapezoid geometry inside viewBox="0 0 584 322"
const TOP_Y = 52;
const BOTTOM_Y = 286;
const HEIGHT = BOTTOM_Y - TOP_Y; // 234 (step 78)
const LEFT_TOP = 152;
const RIGHT_X = 480;
const LEFT_BOTTOM = 316;

function leftEdgeX(h: number): number {
  return LEFT_TOP + h * (LEFT_BOTTOM - LEFT_TOP);
}

function posX(h: number, b: number): number {
  const lx = leftEdgeX(h);
  return lx + b * (RIGHT_X - lx);
}

function posY(h: number): number {
  return TOP_Y + h * HEIGHT;
}

const VOWEL_SPECS: VowelSpec[] = [
  {
    id: "i",
    sym: "i",
    shortIpa: "i",
    fullIpa: "i",
    h: 0,
    b: 0,
    side: "left",
    tier: "core",
    badgeZhHant: "基本元音",
    badgeZhHans: "基本元音",
    badgeEn: "Core vowel",
    articZhHant: "前閉不圓唇",
    articZhHans: "前闭不圆唇",
    articEn: "Close front unrounded",
    noteZhHant: "基本高元音，兼作齊齒介音（如 ia、iu、in）。",
    noteZhHans: "基本高元音，兼作齐齿介音（如 ia、iu、in）。",
    noteEn: "Basic high front vowel; also serves as palatal medial (ia, iu, in).",
    examples: [{ ch: "一", hpp: "id7" }],
    pillWidth: 50,
  },
  {
    id: "y",
    sym: "y",
    shortIpa: "y",
    fullIpa: "y / ʉ",
    h: 0,
    b: 0,
    side: "right",
    tier: "extended",
    badgeZhHant: "跨腔擴展",
    badgeZhHans: "跨腔扩展",
    badgeEn: "Extended",
    articZhHant: "前閉圓唇",
    articZhHans: "前闭圆唇",
    articEn: "Close front rounded",
    noteZhHant: "專用於撮口前圓唇元音，兼作韻腹與介音（不作齊齒起頭輔音）。",
    noteZhHans: "专用于撮口前圆唇元音，兼作韵腹与介音（不作齐齿起头辅音）。",
    noteEn: "Reserved strictly for close front rounded vowel and medial (never palatal glide y-).",
    examples: [{ hpp: "jy1" }, { hpp: "zhye3" }, { hpp: "jyn1" }],
    pillWidth: 52,
  },
  {
    id: "ii",
    sym: "ii",
    shortIpa: "ɿ/ɨ",
    fullIpa: "ɿ / ʅ / ɨ",
    h: 0,
    b: 0.5,
    side: "left",
    tier: "core",
    badgeZhHant: "基本元音",
    badgeZhHans: "基本元音",
    badgeEn: "Core vowel",
    articZhHant: "舌尖／央高不圓唇",
    articZhHans: "舌尖／央高不圆唇",
    articEn: "Apical / close central unrounded",
    noteZhHant: "舌尖／央高元音；梅縣、四縣 z/c/s 後閉音節作 iim/iin/iib/iid（音近 [ə]）。",
    noteZhHans: "舌尖／央高元音；梅县、四县 z/c/s 后闭音节作 iim/iin/iib/iid（音近 [ə]）。",
    noteEn: "Apical / close central vowel; in Meixian & Sixian closed syllables after z/c/s realizes near [ə].",
    examples: [{ ch: "四", hpp: "sii5" }, { ch: "針", hpp: "ziim1" }],
    pillWidth: 74,
  },
  {
    id: "u",
    sym: "u",
    shortIpa: "u",
    fullIpa: "u",
    h: 0,
    b: 1,
    side: "right",
    tier: "core",
    badgeZhHant: "基本元音",
    badgeZhHans: "基本元音",
    badgeEn: "Core vowel",
    articZhHant: "後閉圓唇",
    articZhHans: "后闭圆唇",
    articEn: "Close back rounded",
    noteZhHant: "基本高後圓唇元音，兼作合口介音（如 ua、ui、ung）。",
    noteZhHans: "基本高后圆唇元音，兼作合口介音（如 ua、ui、ung）。",
    noteEn: "Basic close back rounded vowel; also serves as labial medial (ua, ui, ung).",
    examples: [{ ch: "烏", hpp: "vu1" }],
    pillWidth: 52,
  },
  {
    id: "e",
    sym: "e",
    shortIpa: "e",
    fullIpa: "e / ɛ",
    h: 1 / 3,
    b: 0,
    side: "left",
    tier: "core",
    badgeZhHant: "基本元音",
    badgeZhHans: "基本元音",
    badgeEn: "Core vowel",
    articZhHant: "前半閉不圓唇",
    articZhHans: "前半闭不圆唇",
    articEn: "Close-mid front unrounded",
    noteZhHant: "基本前中元音；不區分 [e]／[ɛ] 之方言點統一記 e。",
    noteZhHans: "基本前中元音；不区分 [e]／[ɛ] 之方言点统一记 e。",
    noteEn: "Basic mid front vowel; varieties without an [e]/[ɛ] contrast write e.",
    examples: [{ ch: "細", hpp: "se5" }],
    pillWidth: 52,
  },
  {
    id: "o",
    sym: "o",
    shortIpa: "o",
    fullIpa: "o / ɔ",
    h: 1 / 3,
    b: 1,
    side: "right",
    tier: "core",
    badgeZhHant: "基本元音",
    badgeZhHans: "基本元音",
    badgeEn: "Core vowel",
    articZhHant: "後半閉圓唇",
    articZhHans: "后半闭圆唇",
    articEn: "Close-mid back rounded",
    noteZhHant: "基本後中圓唇元音；不區分 [o]／[ɔ] 之方言點統一記 o。",
    noteZhHans: "基本后中圆唇元音；不区分 [o]／[ɔ] 之方言点统一记 o。",
    noteEn: "Basic mid back rounded vowel; varieties without an [o]/[ɔ] contrast write o.",
    examples: [{ ch: "哥", hpp: "go1" }],
    pillWidth: 52,
  },
  {
    id: "er",
    sym: "er",
    shortIpa: "ə",
    fullIpa: "ə / ɤ / ʌ",
    h: 0.5,
    b: 0.5,
    side: "right",
    tier: "core",
    badgeZhHant: "方言音位",
    badgeZhHans: "方言音位",
    badgeEn: "Dialect vowel",
    articZhHant: "央中元音",
    articZhHans: "央中元音",
    articEn: "Mid central vowel",
    noteZhHant: "見於臺灣海陸、饒平及大埔百侯等方言點。",
    noteZhHans: "见于台湾海陆、饶平及大埔百侯等方言点。",
    noteEn: "Used in Taiwan Hailu, Raoping, and Dabu Baihou varieties.",
    examples: [{ hpp: "er3" }, { hpp: "ker5" }],
    pillWidth: 62,
  },
  {
    id: "ee",
    sym: "ee",
    shortIpa: "ɛ",
    fullIpa: "ɛ / æ",
    h: 2 / 3,
    b: 0,
    side: "left",
    tier: "core",
    badgeZhHant: "方言音位",
    badgeZhHans: "方言音位",
    badgeEn: "Dialect vowel",
    articZhHant: "前半開不圓唇",
    articZhHans: "前半开不圆唇",
    articEn: "Open-mid front unrounded",
    noteZhHant: "詔安腔用以表示 [ɛ]（與 e [e] 對立）；大埔百侯字表沿用 ee 表 [æ]。",
    noteZhHans: "诏安腔用以表示 [ɛ]（与 e [e] 对立）；大埔百侯字表沿用 ee 表 [æ]。",
    noteEn: "Represents [ɛ] contrasting with e [e] in Zhao'an; Dabu Baihou uses ee for [æ].",
    examples: [{ hpp: "ee1" }, { hpp: "bee5" }],
    pillWidth: 60,
  },
  {
    id: "oe",
    sym: "oe",
    shortIpa: "œ/ø",
    fullIpa: "ø / œ / ɵ",
    h: 2 / 3,
    b: 0,
    side: "right",
    tier: "extended",
    badgeZhHant: "跨腔擴展",
    badgeZhHans: "跨腔扩展",
    badgeEn: "Extended",
    articZhHant: "前圓唇中元音",
    articZhHans: "前圆唇中元音",
    articEn: "Front rounded mid",
    noteZhHant: "見於仁化、連城、上杭等具有前圓唇中元音的客家方言點。",
    noteZhHans: "见于仁化、连城、上杭等具有前圆唇中元音的客家方言点。",
    noteEn: "For Hakka varieties with front rounded mid vowels (e.g. Renhua, Liancheng, Shanghang).",
    examples: [{ hpp: "loe2" }, { hpp: "goe1" }],
    pillWidth: 74,
  },
  {
    id: "oo",
    sym: "oo",
    shortIpa: "ɔ",
    fullIpa: "ɔ",
    h: 2 / 3,
    b: 1,
    side: "right",
    tier: "core",
    badgeZhHant: "方言音位",
    badgeZhHans: "方言音位",
    badgeEn: "Dialect vowel",
    articZhHant: "後半開圓唇",
    articZhHans: "后半开圆唇",
    articEn: "Open-mid back rounded",
    noteZhHant: "用於與 o [o] 構成音位對立的方言點（如長汀、詔安）。",
    noteZhHans: "用于与 o [o] 构成音位对立的方言点（如长汀、诏安）。",
    noteEn: "Used where [ɔ] contrasts phonemically with o [o] (e.g. Changting, Zhao'an).",
    examples: [{ hpp: "oo1" }, { hpp: "goo5" }],
    pillWidth: 62,
  },
  {
    id: "ae",
    sym: "ae",
    shortIpa: "æ",
    fullIpa: "æ",
    h: 5 / 6,
    b: 0,
    side: "left",
    tier: "extended",
    badgeZhHant: "跨腔擴展",
    badgeZhHans: "跨腔扩展",
    badgeEn: "Extended",
    articZhHant: "前次開不圓唇",
    articZhHans: "前次开不圆唇",
    articEn: "Near-open front unrounded",
    noteZhHant: "跨方言擴展記音符號；部分閩粵贛邊區或外圍客語存在 [æ] 與 [a]／[ɛ] 對立時啟用。",
    noteZhHans: "跨方言扩展记音符号；部分闽粤赣边区或外围客语存在 [æ] 与 [a]／[ɛ] 对立时启用。",
    noteEn: "Extended pan-Hakka symbol enabled for varieties contrasting [æ] with [a] or [ɛ].",
    examples: [{ hpp: "baen1" }, { hpp: "dae3" }],
    pillWidth: 64,
  },
  {
    id: "a",
    sym: "a",
    shortIpa: "a",
    fullIpa: "a",
    h: 1,
    b: 0,
    side: "left",
    tier: "core",
    badgeZhHant: "基本元音",
    badgeZhHans: "基本元音",
    badgeEn: "Core vowel",
    articZhHant: "前開不圓唇",
    articZhHans: "前开不圆唇",
    articEn: "Open front unrounded",
    noteZhHant: "基本低元音，各客語方言普遍分佈（如 fa1、ngai2）。",
    noteZhHans: "基本低元音，各客语方言普遍分布（如 fa1、ngai2）。",
    noteEn: "Universal low vowel across Hakka varieties (e.g. fa1, ngai2).",
    examples: [{ ch: "花", hpp: "fa1" }, { ch: "𠊎", hpp: "ngai2" }],
    pillWidth: 50,
  },
];

// Deduplicated cardinal loci for drawing one clean dot per position
const CARDINAL_DOTS = [
  { key: "i-y", h: 0, b: 0, dotTier: "core" as const, members: ["i", "y"] },
  { key: "ii", h: 0, b: 0.5, dotTier: "core" as const, members: ["ii"] },
  { key: "u", h: 0, b: 1, dotTier: "core" as const, members: ["u"] },
  { key: "e", h: 1 / 3, b: 0, dotTier: "core" as const, members: ["e"] },
  { key: "o", h: 1 / 3, b: 1, dotTier: "core" as const, members: ["o"] },
  { key: "er", h: 0.5, b: 0.5, dotTier: "core" as const, members: ["er"] },
  { key: "ee-oe", h: 2 / 3, b: 0, dotTier: "core" as const, members: ["ee", "oe"] },
  { key: "oo", h: 2 / 3, b: 1, dotTier: "core" as const, members: ["oo"] },
  { key: "ae", h: 5 / 6, b: 0, dotTier: "extended" as const, members: ["ae"] },
  { key: "a", h: 1, b: 0, dotTier: "core" as const, members: ["a"] },
];

export function VowelTrapezoid({ onSelectChar, onTrySample }: Props) {
  const { locale } = useI18n();
  const [selectedId, setSelectedId] = useState<string>("a");
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const activeVowel = VOWEL_SPECS.find((v) => v.id === selectedId) ?? VOWEL_SPECS[0];

  const t = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;

  const trapPoints = `${posX(0, 0)},${posY(0)} ${posX(0, 1)},${posY(0)} ${posX(1, 1)},${posY(1)} ${posX(1, 0)},${posY(1)}`;

  return (
    <figure className="rounded-xl border border-paper-border bg-paper/45 overflow-hidden">
      {/* Compact Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b border-paper-border/80 px-4 py-2.5 text-[11px] text-ink-muted">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: "var(--accent-seal)" }}
            />
            {t("基本／常用元音", "基本／常用元音", "Core / dialect vowels")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full border-[1.5px] bg-paper-elevated"
              style={{ borderColor: "var(--accent-indigo-ink)" }}
            />
            {t("跨腔擴展（y / ae / oe）", "跨腔扩展（y / ae / oe）", "Extended (y / ae / oe)")}
          </span>
        </div>
        <span>{t("圓點左不圓唇 · 右圓唇", "圆点左不圆唇 · 右圆唇", "Left: unrounded · Right: rounded")}</span>
      </div>

      {/* Interactive IPA Vowel Trapezoid SVG */}
      <div className="overflow-x-auto px-2 py-4 sm:px-6 sm:py-5">
        <svg
          viewBox="0 0 584 322"
          className="mx-auto block h-auto w-full min-w-[460px] max-w-[660px] select-none"
          role="group"
          aria-label={t(
            "國際音標元音舌位圖（擴展客拼 H++）",
            "国际音标元音舌位图（扩展客拼 H++）",
            "IPA Vowel Trapezoid for Hakka Pinyin Plus (H++)",
          )}
        >
          {/* Backness axis labels */}
          <g fill="var(--text-muted)" fontSize="12" fontWeight="500">
            <text x={posX(0, 0)} y={24} textAnchor="middle">
              {t("前", "前", "Front")}
            </text>
            <text x={posX(0, 0.5)} y={24} textAnchor="middle">
              {t("央", "央", "Central")}
            </text>
            <text x={posX(0, 1)} y={24} textAnchor="middle">
              {t("後", "后", "Back")}
            </text>
          </g>

          {/* Height axis labels */}
          <g fill="var(--text-muted)" fontSize="12" fontWeight="500">
            <text x={12} y={posY(0) + 4} textAnchor="start">
              {t("閉", "闭", "Close")}
            </text>
            <text x={12} y={posY(1 / 3) + 4} textAnchor="start">
              {t("半閉", "半闭", "Close-mid")}
            </text>
            <text x={12} y={posY(2 / 3) + 4} textAnchor="start">
              {t("半開", "半开", "Open-mid")}
            </text>
            <text x={12} y={posY(1) + 4} textAnchor="start">
              {t("開", "开", "Open")}
            </text>
          </g>

          {/* Subtle trapezoid fill + canonical gridlines */}
          <polygon
            points={trapPoints}
            fill="var(--bg-elevated)"
            fillOpacity="0.65"
            stroke="var(--border-strong)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <line
            x1={posX(1 / 3, 0)}
            y1={posY(1 / 3)}
            x2={posX(1 / 3, 1)}
            y2={posY(1 / 3)}
            stroke="var(--border-line)"
            strokeWidth="1"
          />
          <line
            x1={posX(2 / 3, 0)}
            y1={posY(2 / 3)}
            x2={posX(2 / 3, 1)}
            y2={posY(2 / 3)}
            stroke="var(--border-line)"
            strokeWidth="1"
          />
          <line
            x1={posX(0, 0.5)}
            y1={posY(0)}
            x2={posX(1, 0.5)}
            y2={posY(1)}
            stroke="var(--border-line)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Cardinal locus dots */}
          {CARDINAL_DOTS.map((dot) => {
            const cx = posX(dot.h, dot.b);
            const cy = posY(dot.h);
            const isSelected = dot.members.includes(selectedId);
            const activeMember = dot.members.includes(selectedId) ? activeVowel : null;
            const accent =
              activeMember?.tier === "extended" || dot.dotTier === "extended"
                ? "var(--accent-indigo-ink)"
                : "var(--accent-seal)";

            return (
              <g key={dot.key}>
                {isSelected && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={9}
                    fill={accent}
                    fillOpacity="0.16"
                    className="transition-all duration-150"
                  />
                )}
                {dot.dotTier === "extended" ? (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={4}
                    fill={isSelected ? "var(--accent-indigo-ink)" : "var(--bg-elevated)"}
                    stroke="var(--accent-indigo-ink)"
                    strokeWidth="2"
                    className="transition-all duration-150"
                  />
                ) : (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 4.4 : 3.6}
                    fill={isSelected ? accent : "var(--accent-seal)"}
                    className="transition-all duration-150"
                  />
                )}
              </g>
            );
          })}

          {/* Interactive vowel labels */}
          {VOWEL_SPECS.map((v) => {
            const cx = posX(v.h, v.b);
            const cy = posY(v.h);
            const isActive = v.id === selectedId;
            const isFocused = v.id === focusedId;
            const isExtended = v.tier === "extended";
            const accent = isExtended ? "var(--accent-indigo-ink)" : "var(--accent-seal)";
            const pillBg = isExtended ? "var(--accent-indigo-soft)" : "var(--accent-seal-soft)";
            const labelX = v.side === "left" ? cx - 12 : cx + 12;
            const textAnchor = v.side === "left" ? "end" : "start";
            const rectX = v.side === "left" ? labelX - v.pillWidth + 6 : labelX - 6;
            const rectY = cy - 13;

            return (
              <g
                key={v.id}
                role="button"
                tabIndex={0}
                aria-label={`${v.sym} [${v.fullIpa}] — ${t(v.articZhHant, v.articZhHans, v.articEn)}`}
                aria-pressed={isActive}
                onClick={() => setSelectedId(v.id)}
                onMouseEnter={() => setSelectedId(v.id)}
                onFocus={() => {
                  setSelectedId(v.id);
                  setFocusedId(v.id);
                }}
                onBlur={() => setFocusedId((cur) => (cur === v.id ? null : cur))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(v.id);
                  }
                }}
                className="cursor-pointer outline-none"
              >
                <rect
                  x={rectX}
                  y={rectY}
                  width={v.pillWidth}
                  height={26}
                  rx={6}
                  fill={isActive ? pillBg : "transparent"}
                  stroke={isFocused || isActive ? accent : "transparent"}
                  strokeOpacity={isFocused ? 1 : isActive ? 0.55 : 0}
                  strokeWidth={isFocused ? "2" : "1"}
                  className="transition-colors duration-150"
                />
                <text
                  x={labelX}
                  y={cy + 5}
                  textAnchor={textAnchor}
                  fontSize="14.5"
                >
                  <tspan
                    fill={accent}
                    fontFamily="'JetBrains Mono', ui-monospace, monospace"
                    fontWeight="700"
                  >
                    {v.sym}
                  </tspan>
                  <tspan
                    fill={isActive ? "var(--text-ink)" : "var(--text-muted)"}
                    fontFamily="'HakkaAtlas IPA', serif"
                    fontSize="12.5"
                    dx="3.5"
                  >
                    [{v.shortIpa}]
                  </tspan>
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Vowel Detail Bar (fixed-flow, zero layout jump) */}
      <div className="border-t border-paper-border bg-paper-elevated px-4 py-3.5 sm:px-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="font-mono text-lg font-bold leading-none"
                style={{
                  color:
                    activeVowel.tier === "extended"
                      ? "var(--accent-indigo-ink)"
                      : "var(--accent-seal)",
                }}
              >
                {activeVowel.sym}
              </span>
              <span className="font-ipa text-[15px] text-ink">[{activeVowel.fullIpa}]</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  activeVowel.tier === "extended"
                    ? "bg-indigoHakka-soft text-indigoHakka-ink"
                    : "bg-seal-soft text-seal"
                }`}
              >
                {t(activeVowel.badgeZhHant, activeVowel.badgeZhHans, activeVowel.badgeEn)}
              </span>
              <span className="text-xs text-ink-muted">
                {t(activeVowel.articZhHant, activeVowel.articZhHans, activeVowel.articEn)}
              </span>
            </div>
            <p className="text-[13px] leading-relaxed text-ink-secondary">
              {t(activeVowel.noteZhHant, activeVowel.noteZhHans, activeVowel.noteEn)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 pt-0.5 sm:pt-0">
            {activeVowel.examples.map((ex) =>
              ex.ch ? (
                <button
                  key={`${activeVowel.id}-${ex.ch}`}
                  type="button"
                  onClick={() => onSelectChar(ex.ch!)}
                  className="inline-flex items-baseline gap-1.5 rounded-full border border-paper-border bg-paper px-2.5 py-1 text-xs transition-colors hover:border-seal/50 hover:text-seal"
                >
                  <span className="font-serif text-[14px] text-ink">{ex.ch}</span>
                  <span className="font-mono text-ink-muted">{ex.hpp}</span>
                </button>
              ) : (
                <button
                  key={`${activeVowel.id}-${ex.hpp}`}
                  type="button"
                  onClick={() => onTrySample?.(ex.hpp)}
                  title={t("點擊放入上方即時換算", "点击放入上方实时换算", "Try in converter above")}
                  className="rounded-full border border-paper-border bg-paper px-2.5 py-1 font-mono text-xs text-ink-secondary transition-colors hover:border-seal/50 hover:text-seal"
                >
                  {ex.hpp}
                </button>
              ),
            )}
          </div>
        </div>
      </div>
    </figure>
  );
}
