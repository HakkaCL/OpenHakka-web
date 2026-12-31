import { useMemo, useState } from "react";
import type { Manifest, NotationMode } from "../types";
import { formatHppSequence, formatNotationLabel, NOTATION_LABELS } from "../engine/phonology";
import { VowelTrapezoid } from "../components/VowelTrapezoid";
import { formatDialectName } from "../i18n/dialectName";
import { useI18n } from "../i18n/messages";

interface Props {
  manifest: Manifest;
  activeDialect: string;
  setActiveDialect: (slug: string) => void;
  nlFuzzy: boolean;
  navigate: (path: string) => void;
}

const CONVERTER_PRESETS = ["bod7 mung5", "ngai2", "zon3 vug7 ka1", "shiu3 zhi3 gung1", "rhang2"];

const INITIAL_GROUPS: Array<{
  groupZh: string;
  groupHans: string;
  groupEn: string;
  items: Array<{ sym: string; ipa: string; ex?: string; note?: string; noteHans?: string; noteEn?: string }>;
}> = [
  {
    groupZh: "雙唇・唇齒",
    groupHans: "双唇・唇齿",
    groupEn: "Bilabial & Labiodental",
    items: [
      { sym: "b", ipa: "p", ex: "巴" },
      { sym: "p", ipa: "pʰ", ex: "怕" },
      { sym: "m", ipa: "m", ex: "媽" },
      { sym: "f", ipa: "f", ex: "花" },
      { sym: "v", ipa: "v", ex: "話" },
      { sym: "bb", ipa: "b", note: "詔安濁塞", noteHans: "诏安浊塞", noteEn: "Zhao'an" },
    ],
  },
  {
    groupZh: "舌尖",
    groupHans: "舌尖",
    groupEn: "Alveolar",
    items: [
      { sym: "d", ipa: "t", ex: "打" },
      { sym: "t", ipa: "tʰ", ex: "他" },
      { sym: "n", ipa: "n", ex: "你" },
      { sym: "l", ipa: "l", ex: "來" },
    ],
  },
  {
    groupZh: "舌根・喉",
    groupHans: "舌根・喉",
    groupEn: "Velar & Glottal",
    items: [
      { sym: "g", ipa: "k", ex: "家" },
      { sym: "k", ipa: "kʰ", ex: "客" },
      { sym: "ng", ipa: "ŋ", ex: "𠊎" },
      { sym: "h", ipa: "h", ex: "蝦" },
      { sym: "'", ipa: "ʔ", ex: "阿", note: "零／喉塞", noteHans: "零／喉塞", noteEn: "zero/glottal" },
    ],
  },
  {
    groupZh: "齒齦・捲舌・齦顎",
    groupHans: "齿龈・卷舌・龈腭",
    groupEn: "Sibilants & Affricates",
    items: [
      { sym: "z", ipa: "ts", ex: "祖" },
      { sym: "c", ipa: "tsʰ", ex: "菜" },
      { sym: "s", ipa: "s", ex: "細" },
      { sym: "zh", ipa: "tʃ", ex: "豬" },
      { sym: "ch", ipa: "tʃʰ", ex: "車" },
      { sym: "sh", ipa: "ʃ", ex: "手" },
      { sym: "rh", ipa: "ʒ", ex: "肉" },
      { sym: "j", ipa: "tɕ", ex: "雞" },
      { sym: "q", ipa: "tɕʰ", ex: "七" },
      { sym: "x", ipa: "ɕ", ex: "西" },
      { sym: "r", ipa: "ʝ", note: "南四縣", noteHans: "南四县", noteEn: "S. Sixian" },
    ],
  },
  {
    groupZh: "跨腔擴展",
    groupHans: "跨腔扩展",
    groupEn: "Extended",
    items: [
      { sym: "nj", ipa: "ȵ", note: "顎鼻音", noteHans: "腭鼻音", noteEn: "palatal nasal" },
      { sym: "sl", ipa: "ɬ", note: "清邊擦", noteHans: "清边擦", noteEn: "lateral fric." },
      { sym: "gh", ipa: "ɣ", note: "濁軟顎擦", noteHans: "浊软腭擦", noteEn: "velar fric." },
      { sym: "dd / gg / zz / jj / hh", ipa: "d ɡ z ʑ ɦ", note: "濁音系列", noteHans: "浊音系列", noteEn: "voiced series" },
      { sym: "th", ipa: "θ", note: "清齒間擦", noteHans: "清齿间擦", noteEn: "dental fric." },
    ],
  },
];

const SYLLABIC_AND_NASAL: Array<{
  sym: string;
  ipa: string;
  ex?: string;
  hpp?: string;
  note?: string;
  noteHans?: string;
  noteEn?: string;
  extended?: boolean;
}> = [
  { sym: "m", ipa: "m̩", ex: "唔", hpp: "m2", note: "成音節", noteHans: "成音节", noteEn: "syllabic" },
  { sym: "n", ipa: "n̩", ex: "你", hpp: "n2", note: "成音節", noteHans: "成音节", noteEn: "syllabic" },
  { sym: "ng", ipa: "ŋ̍", ex: "五", hpp: "ng3", note: "成音節", noteHans: "成音节", noteEn: "syllabic" },
  { sym: "v", ipa: "v̩", ex: "侮", hpp: "v3", note: "大埔百侯·擴展", noteHans: "大埔百侯·扩展", noteEn: "Dabu · ext.", extended: true },
  { sym: "-nn", ipa: "◌̃", hpp: "tiann1", note: "鼻化標記（塞尾後作 -dnn / -nnh）", noteHans: "鼻化标记（塞尾后作 -dnn / -nnh）", noteEn: "nasalized (-dnn / -nnh)" },
];

const CODA_PAIRS = [
  {
    placeZh: "雙唇",
    placeEn: "Bilabial",
    nasal: "-m",
    nasalIpa: "m",
    nasalEx: "心",
    nasalPy: "sim1",
    stop: "-b",
    stopIpa: "p̚",
    stopEx: "十",
    stopPy: "siib8",
  },
  {
    placeZh: "舌尖",
    placeEn: "Alveolar",
    nasal: "-n",
    nasalIpa: "n",
    nasalEx: "新",
    nasalPy: "sin1",
    stop: "-d",
    stopIpa: "t̚",
    stopEx: "日",
    stopPy: "ngid7",
  },
  {
    placeZh: "舌根",
    placeEn: "Velar",
    nasal: "-ng",
    nasalIpa: "ŋ",
    nasalEx: "生",
    nasalPy: "sang1",
    stop: "-g",
    stopIpa: "k̚",
    stopEx: "六",
    stopPy: "liug7",
  },
];

const TONE_COLS = ["1", "2", "3", "5", "6", "7", "8"] as const;
const TONE_NAMES_ZH: Record<(typeof TONE_COLS)[number], string> = {
  "1": "陰平",
  "2": "陽平",
  "3": "上聲",
  "5": "陰去",
  "6": "陽去",
  "7": "陰入",
  "8": "陽入",
};
const TONE_NAMES_HANS: Record<(typeof TONE_COLS)[number], string> = {
  "1": "阴平",
  "2": "阳平",
  "3": "上声",
  "5": "阴去",
  "6": "阳去",
  "7": "阴入",
  "8": "阳入",
};
const TONE_NAMES_EN: Record<(typeof TONE_COLS)[number], string> = {
  "1": "1 Yin Ping",
  "2": "2 Yang Ping",
  "3": "3 Shang",
  "5": "5 Yin Qu",
  "6": "6 Yang Qu",
  "7": "7 Yin Ru",
  "8": "8 Yang Ru",
};

const TAIWAN_TONE_ROWS: Array<{ name: string; nameHans: string; nameEn: string; tv: Record<string, string> }> = [
  { name: "臺灣四縣", nameHans: "台湾四县", nameEn: "TW Sixian", tv: { "1": "24", "2": "11", "3": "31", "5": "55", "7": "2", "8": "5" } },
  { name: "臺灣海陸", nameHans: "台湾海陆", nameEn: "TW Hailu", tv: { "1": "53", "2": "55", "3": "24", "5": "11", "6": "33", "7": "5", "8": "2" } },
  { name: "臺灣大埔", nameHans: "台湾大埔", nameEn: "TW Dabu", tv: { "1": "33", "2": "113", "3": "31", "5": "53", "7": "21", "8": "54" } },
  { name: "臺灣饒平", nameHans: "台湾饶平", nameEn: "TW Raoping", tv: { "1": "11", "2": "55", "3": "53", "5": "24", "7": "2", "8": "5" } },
  { name: "臺灣詔安", nameHans: "台湾诏安", nameEn: "TW Zhao'an", tv: { "1": "11", "2": "53", "3": "31", "5": "55", "7": "24", "8": "43" } },
  { name: "臺灣南四縣", nameHans: "台湾南四县", nameEn: "TW S. Sixian", tv: { "1": "24", "2": "11", "3": "31", "5": "55", "7": "2", "8": "5" } },
];

export function PhonologyGuidePage(props: Props) {
  const { locale, t } = useI18n();
  const [sampleInput, setSampleInput] = useState("bod7 mung5");

  const activeMeta = props.manifest.dialects.find((d) => d.slug === props.activeDialect);

  const converted = useMemo(() => {
    return (Object.keys(NOTATION_LABELS) as NotationMode[]).map((mode) => ({
      mode,
      label: formatNotationLabel(mode, locale),
      output: formatHppSequence(sampleInput, mode, props.activeDialect, {
        nlFuzzy: props.nlFuzzy,
        toneValues: activeMeta?.toneValues,
      }),
    }));
  }, [sampleInput, props.activeDialect, props.nlFuzzy, activeMeta?.toneValues, locale]);

  const maxOutputLen = useMemo(
    () => converted.reduce((max, item) => Math.max(max, item.output.length), 0),
    [converted],
  );
  const isLongOutput = maxOutputLen > 20;

  const charLink = (ch: string) => (
    <button
      type="button"
      onClick={() => props.navigate(`/char/${encodeURIComponent(ch)}`)}
      className="font-serif text-[15px] text-ink underline decoration-paper-borderStrong underline-offset-4 transition-colors hover:text-seal hover:decoration-seal"
    >
      {ch}
    </button>
  );

  return (
    <div className="min-h-[calc(100vh-120px)] bg-paper-elevated animate-rise">
      <div className="mx-auto max-w-[960px] space-y-12 px-4 py-8 sm:px-6 sm:py-10">
        {/* Header & Concise Intro */}
        <header className="space-y-3 border-b border-paper-border pb-6">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-[38px]">
            {locale === "en"
              ? "Hakka Pinyin Plus (H++)"
              : locale === "zh-Hans"
                ? "扩展客拼（H++）"
                : "擴展客拼（H++）"}
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-ink-secondary">
            {locale === "en"
              ? "A pan-dialect Hakka romanization extending the Taiwan Hakka Romanization System—fully compatible with it while covering segments unique to other Hakka varieties. Written in plain ASCII letters and traditional tone-class digits (1–8) for effortless typing, direct cross-dialect comparison, and accurate dialect-aware conversion to IPA and traditional notations."
              : locale === "zh-Hans"
                ? "以台湾客语拼音为基础扩展而成的跨腔调拼音方案，完全兼容台湾客语拼音方案，并补足各地客语特有的音段。仅用标准英文字母与数字即可直接输入；以传统调类（1–8）标调，便于跨腔对照，并可依腔调准确换算为国际音标（IPA）与多种传统记音。"
                : "以臺灣客語拼音為基礎擴展而成的跨腔調拼音方案，完全兼容臺灣客語拼音方案，並補足各地客語特有的音段。僅用標準英文字母與數字即可直接輸入；以傳統調類（1–8）標調，便於跨腔對照，並可依腔調準確換算為國際音標（IPA）與多種傳統記音。"}
          </p>
        </header>

        {/* Live Converter */}
        <section className="space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
              {locale === "en" ? "Live Converter" : locale === "zh-Hans" ? "实时换算" : "即時換算"}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {CONVERTER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSampleInput(preset)}
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors ${
                      sampleInput === preset
                        ? "border-seal/45 bg-seal-soft text-seal"
                        : "border-paper-border bg-paper text-ink-secondary hover:border-paper-borderStrong hover:text-ink"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <select
                value={props.activeDialect}
                onChange={(e) => props.setActiveDialect(e.target.value)}
                aria-label={t.referenceDialectAria}
                className="rounded-full border border-paper-border bg-paper px-2.5 py-0.5 text-ink-secondary focus:border-seal focus:outline-none"
              >
                {props.manifest.dialects.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {formatDialectName(d, locale)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <input
            type="text"
            value={sampleInput}
            onChange={(e) => setSampleInput(e.target.value)}
            placeholder="bod7 mung5"
            aria-label={t.hppInputAria}
            className="w-full rounded-xl border border-paper-control bg-paper px-3.5 py-2.5 font-mono text-base text-ink focus:border-seal/70 focus:outline-none focus:ring-4 focus:ring-seal/10 sm:px-4 sm:py-3"
          />

          <div
            className={
              isLongOutput
                ? "grid grid-cols-1 border-t border-paper-border sm:grid-cols-2 lg:grid-cols-3"
                : "grid grid-cols-2 gap-x-4 border-t border-paper-border sm:grid-cols-3 sm:gap-x-0"
            }
          >
            {converted.map((item, idx) => {
              const spanFullOnMobile =
                !isLongOutput && converted.length % 2 === 1 && idx === converted.length - 1;
              return (
                <div
                  key={item.mode}
                  className={`min-w-0 border-b border-paper-border py-2 sm:py-3 sm:pr-4 space-y-0.5 ${
                    spanFullOnMobile ? "col-span-2 sm:col-span-1" : ""
                  }`}
                >
                  <div className="text-[11px] text-ink-muted">{item.label}</div>
                  <div className="font-ipa text-[15px] leading-snug text-seal [overflow-wrap:anywhere] sm:text-[16px]">
                    {item.output || "—"}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 1. Initials */}
        <section className="space-y-4">
          <h2 className="border-b border-paper-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
            {locale === "en" ? "1. Initials" : locale === "zh-Hans" ? "一、声母" : "一、聲母"}
          </h2>
          <div className="divide-y divide-paper-border/70">
            {INITIAL_GROUPS.map((grp) => (
              <div key={grp.groupZh} className="grid gap-3 py-4 sm:grid-cols-[150px_1fr]">
                <div className="text-xs font-medium text-ink-secondary pt-0.5">
                  {locale === "en" ? grp.groupEn : locale === "zh-Hans" ? grp.groupHans : grp.groupZh}
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-2.5">
                  {grp.items.map((it) => (
                    <div key={it.sym} className="inline-flex items-baseline gap-1.5 text-sm">
                      <span className="font-mono font-semibold text-seal">{it.sym}</span>
                      <span className="font-ipa text-xs text-ink-muted">[{it.ipa}]</span>
                      {it.ex && charLink(it.ex)}
                      {(it.note || it.noteEn) && (
                        <span className="text-[11px] text-ink-muted">
                          {locale === "en" ? it.noteEn : locale === "zh-Hans" ? (it.noteHans ?? it.note) : it.note}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 2. Finals & Codas */}
        <section className="space-y-6">
          <h2 className="border-b border-paper-border pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
            {locale === "en" ? "2. Vowels & Codas" : locale === "zh-Hans" ? "二、元音与韵尾" : "二、元音與韻尾"}
          </h2>

          <VowelTrapezoid
            onSelectChar={(ch) => props.navigate(`/char/${encodeURIComponent(ch)}`)}
            onTrySample={(hpp) => setSampleInput(hpp)}
          />

          <div className="space-y-2.5 border-t border-paper-border/70 pt-4">
            <div className="text-[11px] font-medium text-ink-muted">
              {locale === "en"
                ? "Syllabic consonants & nasalization"
                : locale === "zh-Hans"
                  ? "成音节辅音与鼻化标记"
                  : "成音節輔音與鼻化標記"}
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2.5">
              {SYLLABIC_AND_NASAL.map((v) => (
                <div key={v.sym} className="inline-flex items-baseline gap-1.5 text-sm">
                  <span
                    className={`font-mono font-semibold ${
                      v.extended ? "text-indigoHakka-ink" : "text-seal"
                    }`}
                  >
                    {v.sym}
                  </span>
                  <span className="font-ipa text-xs text-ink-muted">[{v.ipa}]</span>
                  {v.ex && charLink(v.ex)}
                  {v.hpp && (
                    <span className="font-mono text-xs text-ink-muted">{v.hpp}</span>
                  )}
                  {(v.note || v.noteEn) && (
                    <span className="text-[11px] text-ink-muted">
                      {locale === "en" ? v.noteEn : locale === "zh-Hans" ? (v.noteHans ?? v.note) : v.note}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-paper-border text-[11px] text-ink-muted">
                  <th className="py-2 pr-4 font-medium">{locale === "en" ? "Place" : "部位"}</th>
                  <th className="py-2 pr-4 font-medium">
                    {locale === "en" ? "Nasal coda" : locale === "zh-Hans" ? "阳声韵尾（鼻音）" : "陽聲韻尾（鼻音）"}
                  </th>
                  <th className="py-2 font-medium">
                    {locale === "en" ? "Checked coda" : locale === "zh-Hans" ? "入声韵尾（塞音）" : "入聲韻尾（塞音）"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-border/70">
                {CODA_PAIRS.map((row) => (
                  <tr key={row.nasal}>
                    <td className="py-2.5 pr-4 text-xs text-ink-secondary whitespace-nowrap">
                      {locale === "en" ? row.placeEn : row.placeZh}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span className="font-mono font-semibold text-seal">{row.nasal}</span>{" "}
                      <span className="font-ipa text-xs text-ink-muted">[{row.nasalIpa}]</span>{" "}
                      {charLink(row.nasalEx)}{" "}
                      <span className="font-mono text-xs text-ink-muted">{row.nasalPy}</span>
                    </td>
                    <td className="py-2.5 whitespace-nowrap">
                      <span className="font-mono font-semibold text-seal">{row.stop}</span>{" "}
                      <span className="font-ipa text-xs text-ink-muted">[{row.stopIpa}]</span>{" "}
                      {charLink(row.stopEx)}{" "}
                      <span className="font-mono text-xs text-ink-muted">{row.stopPy}</span>
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="py-2.5 pr-4 text-xs text-ink-secondary whitespace-nowrap">
                    {locale === "en" ? "Glottal" : "喉塞"}
                  </td>
                  <td className="py-2.5 pr-4 text-xs text-ink-muted">—</td>
                  <td className="py-2.5 whitespace-nowrap">
                    <span className="font-mono font-semibold text-indigoHakka-ink">-h</span>{" "}
                    <span className="font-ipa text-xs text-ink-muted">[ʔ]</span>{" "}
                    <span className="font-mono text-xs text-ink-muted">ih7</span>{" "}
                    <span className="text-[11px] text-ink-muted">
                      {locale === "en"
                        ? "Shanghang · ext."
                        : locale === "zh-Hans"
                          ? "上杭·扩展"
                          : "上杭·擴展"}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. Tones & Cross-Dialect Pitch Matrix */}
        <section className="space-y-4">
          <div className="space-y-2 border-b border-paper-border pb-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
              {locale === "en" ? "3. Tones & Pitch Values" : locale === "zh-Hans" ? "三、声调与各腔调值对照" : "三、聲調與各腔調值對照"}
            </h2>
            <p className="text-sm leading-relaxed text-ink-secondary">
              {locale === "en"
                ? "Tone digits follow Middle Chinese categories: 1 Yin Ping · 2 Yang Ping · 3 Shang · 5 Yin Qu · 6 Yang Qu · 7 Yin Ru · 8 Yang Ru. Most Hakka varieties merge Shang tones, so digit 4 is reserved/omitted; sandhi is marked with *."
                : locale === "zh-Hans"
                  ? "按中古四声分阴阳编号：1 阴平 · 2 阳平 · 3 上声 · 5 阴去 · 6 阳去 · 7 阴入 · 8 阳入。多数客语上声不分阴阳故省去 4；海陆、长汀等分阴阳去者使用 5 / 6；连读变调以 * 标注。"
                  : "按中古四聲分陰陽編號：1 陰平 · 2 陽平 · 3 上聲 · 5 陰去 · 6 陽去 · 7 陰入 · 8 陽入。多數客語上聲不分陰陽故省去 4；海陸、長汀等分陰陽去者使用 5 / 6；連讀變調以 * 標注。"}
            </p>
          </div>

          <div className="overflow-x-auto rounded-lg border border-paper-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-paper-border bg-paper/70 text-ink-muted">
                  <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">
                    {locale === "en" ? "Dialect" : "方言腔"}
                  </th>
                  {TONE_COLS.map((tc) => (
                    <th key={tc} className="px-2.5 py-2.5 text-center font-mono font-medium whitespace-nowrap">
                      {locale === "en"
                        ? TONE_NAMES_EN[tc]
                        : `${tc} ${locale === "zh-Hans" ? TONE_NAMES_HANS[tc] : TONE_NAMES_ZH[tc]}`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-border/60">
                {props.manifest.dialects.map((dm) => {
                  const active = dm.slug === props.activeDialect;
                  const allEmpty = TONE_COLS.every((tc) => !dm.toneValues[tc]);
                  return (
                    <tr
                      key={dm.slug}
                      onClick={() => props.setActiveDialect(dm.slug)}
                      className={`cursor-pointer transition-colors ${
                        active ? "bg-seal-soft/50" : "hover:bg-paper/60"
                      }`}
                    >
                      <td className="px-3.5 py-2 whitespace-nowrap">
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={(e) => {
                            e.stopPropagation();
                            props.setActiveDialect(dm.slug);
                          }}
                          className="rounded text-left font-medium text-ink hover:text-seal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/60"
                        >
                          {formatDialectName(dm, locale)}
                        </button>
                      </td>
                      {allEmpty ? (
                        <td
                          colSpan={TONE_COLS.length}
                          className="px-2.5 py-2 text-center text-xs text-ink-muted"
                        >
                          {locale === "en"
                            ? "Pitch values pending (converter uses default reference)"
                            : locale === "zh-Hans"
                              ? "调值待补（换算暂采默认调值）"
                              : "調值待補（換算暫採預設調值）"}
                        </td>
                      ) : (
                        TONE_COLS.map((tc) => (
                          <td
                            key={tc}
                            className={`px-2.5 py-2 text-center font-mono whitespace-nowrap ${
                              dm.toneValues[tc] ? "text-seal" : "text-ink-muted"
                            }`}
                          >
                            {dm.toneValues[tc] ?? "—"}
                          </td>
                        ))
                      )}
                    </tr>
                  );
                })}
                {TAIWAN_TONE_ROWS.map((row) => (
                  <tr key={row.name} className="bg-paper/30">
                    <td className="px-3.5 py-2 font-medium text-ink-secondary whitespace-nowrap">
                      {locale === "en" ? row.nameEn : locale === "zh-Hans" ? row.nameHans : row.name}
                    </td>
                    {TONE_COLS.map((tc) => (
                      <td
                        key={tc}
                        className={`px-2.5 py-2 text-center font-mono whitespace-nowrap ${
                          row.tv[tc] ? "text-ink" : "text-ink-muted"
                        }`}
                      >
                        {row.tv[tc] ?? "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 pt-2">
            <h3 className="text-[11px] font-medium text-ink-muted">
              {locale === "en"
                ? "Tone sandhi (*), neutral tone (0) & non-traditional tones (01)"
                : locale === "zh-Hans"
                  ? "连读变调（*）、轻声（0）与超调（01）"
                  : "連讀變調（*）、輕聲（0）與超調（01）"}
            </h3>
            <div className="divide-y divide-paper-border/70 border-y border-paper-border">
              <div className="grid gap-1.5 py-3 sm:grid-cols-[150px_1fr] sm:items-baseline">
                <div className="font-mono text-xs font-semibold text-seal">A*B</div>
                <p className="text-[13px] leading-relaxed text-ink-secondary">
                  {locale === "en" ? (
                    <>
                      Sandhi shifting citation tone A to an existing tone class B in the same dialect.{" "}
                      <span className="text-ink-muted">TW Sixian</span>{" "}
                      山歌 <span className="font-mono text-xs text-ink-muted">san1*2 go1</span> ·{" "}
                      <span className="text-ink-muted">TW Hailu</span>{" "}
                      好食飯 <span className="font-mono text-xs text-ink-muted">hau3*6 siid8*7 fan5</span>
                    </>
                  ) : locale === "zh-Hans" ? (
                    <>
                      由本调 A 连读变为本腔既有调类 B。台湾四县：山歌{" "}
                      <span className="font-mono text-xs text-ink-muted">san1*2 go1</span> · 海陆：好食饭{" "}
                      <span className="font-mono text-xs text-ink-muted">hau3*6 siid8*7 fan5</span>
                    </>
                  ) : (
                    <>
                      由本調 A 連讀變為本腔既有調類 B。臺灣四縣：山歌{" "}
                      <span className="font-mono text-xs text-ink-muted">san1*2 go1</span> · 海陸：好食飯{" "}
                      <span className="font-mono text-xs text-ink-muted">hau3*6 siid8*7 fan5</span>
                    </>
                  )}
                </p>
              </div>
              <div className="grid gap-1.5 py-3 sm:grid-cols-[150px_1fr] sm:items-baseline">
                <div className="font-mono text-xs font-semibold text-seal">A*</div>
                <p className="text-[13px] leading-relaxed text-ink-secondary">
                  {locale === "en" ? (
                    <>
                      Regular sandhi whose surface pitch has no matching citation tone class in that dialect, so the target digit is omitted.{" "}
                      <span className="text-ink-muted">Meixian</span>{" "}
                      <span className="font-mono text-xs text-seal">1*</span> (44→35){" "}
                      斷掌 <span className="font-mono text-xs text-ink-muted">ton1* zong3</span>、砂紙{" "}
                      <span className="font-mono text-xs text-ink-muted">sa1* zii3</span> ·{" "}
                      <span className="font-mono text-xs text-seal">5*</span> (52→55){" "}
                      夏至 <span className="font-mono text-xs text-ink-muted">ha5* zii5</span>
                    </>
                  ) : locale === "zh-Hans" ? (
                    <>
                      发生常规连读变调、而变后调值在本腔单字调中无对应调类时省略后码。梅县阴平{" "}
                      <span className="font-mono text-xs text-seal">1*</span>（44→35）：断掌{" "}
                      <span className="font-mono text-xs text-ink-muted">ton1* zong3</span>、砂纸{" "}
                      <span className="font-mono text-xs text-ink-muted">sa1* zii3</span> · 去声{" "}
                      <span className="font-mono text-xs text-seal">5*</span>（52→55）：夏至{" "}
                      <span className="font-mono text-xs text-ink-muted">ha5* zii5</span>
                    </>
                  ) : (
                    <>
                      發生常規連讀變調、而變後調值在本腔單字調中無對應調類時省略後碼。梅縣陰平{" "}
                      <span className="font-mono text-xs text-seal">1*</span>（44→35）：斷掌{" "}
                      <span className="font-mono text-xs text-ink-muted">ton1* zong3</span>、砂紙{" "}
                      <span className="font-mono text-xs text-ink-muted">sa1* zii3</span> · 去聲{" "}
                      <span className="font-mono text-xs text-seal">5*</span>（52→55）：夏至{" "}
                      <span className="font-mono text-xs text-ink-muted">ha5* zii5</span>
                    </>
                  )}
                </p>
              </div>
              <div className="grid gap-1.5 py-3 sm:grid-cols-[150px_1fr] sm:items-baseline">
                <div className="font-mono text-xs font-semibold text-seal">0</div>
                <p className="text-[13px] leading-relaxed text-ink-secondary">
                  {locale === "en" ? (
                    <>
                      Neutral tone, e.g. Meixian diminutive suffixes{" "}
                      <span className="font-mono text-xs text-ink-muted">e0</span>、
                      <span className="font-mono text-xs text-ink-muted">ve0</span>.
                    </>
                  ) : locale === "zh-Hans" ? (
                    <>
                      单独 <span className="font-mono text-xs text-seal">0</span> 表示轻声，如梅县小称词尾{" "}
                      <span className="font-mono text-xs text-ink-muted">e0</span>、
                      <span className="font-mono text-xs text-ink-muted">ve0</span>。
                    </>
                  ) : (
                    <>
                      單獨 <span className="font-mono text-xs text-seal">0</span> 表示輕聲，如梅縣小稱詞尾{" "}
                      <span className="font-mono text-xs text-ink-muted">e0</span>、
                      <span className="font-mono text-xs text-ink-muted">ve0</span>。
                    </>
                  )}
                </p>
              </div>
              <div className="grid gap-1.5 py-3 sm:grid-cols-[150px_1fr] sm:items-baseline">
                <div className="font-mono text-xs font-semibold text-seal">01 / 02…</div>
                <p className="text-[13px] leading-relaxed text-ink-secondary">
                  {locale === "en" ? (
                    <>
                      Leading-<span className="font-mono text-xs text-seal">0</span> two-digit codes mark non-traditional diminutive or extra tones (unambiguous with 1–5 pitch values), e.g. TW Dabu extra-high level{" "}
                      <span className="font-mono text-xs text-seal">01</span> (35){" "}
                      柳樹 <span className="font-mono text-xs text-ink-muted">liu01 shu5</span>.
                    </>
                  ) : locale === "zh-Hans" ? (
                    <>
                      前导 <span className="font-mono text-xs text-seal">0</span> 双码表示不归入传统四声八调的独立调类（与五度调值 1–5 无歧义），如台湾大埔腔超阴平{" "}
                      <span className="font-mono text-xs text-seal">01</span>（35）：柳树{" "}
                      <span className="font-mono text-xs text-ink-muted">liu01 shu5</span>。
                    </>
                  ) : (
                    <>
                      前導 <span className="font-mono text-xs text-seal">0</span> 雙碼表示不歸入傳統四聲八調的獨立調類（與五度調值 1–5 無歧義），如臺灣大埔腔超陰平{" "}
                      <span className="font-mono text-xs text-seal">01</span>（35）：柳樹{" "}
                      <span className="font-mono text-xs text-ink-muted">liu01 shu5</span>。
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
