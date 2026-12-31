/**
 * Non-destructive orthographic variant lookup helpers.
 * NEVER rewrites headwords — only generates alternate spellings for gloss/reference matching.
 */

const ORTHO_VARIANT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["竈", "灶"],
  ["鉢", "缽"],
  ["着", "著"],
  ["裏", "裡"],
  ["牀", "床"],
  ["綫", "線"],
  ["羣", "群"],
  ["麪", "麵"],
  ["麺", "麵"],
  ["峯", "峰"],
  ["衞", "衛"],
  ["爲", "為"],
  ["啓", "啟"],
  ["枱", "檯"],
  ["菓", "果"],
  ["菸", "煙"],
  ["脚", "腳"],
  ["鷄", "雞"],
  ["濶", "闊"],
  ["邨", "村"],
  ["衆", "眾"],
  ["眞", "真"],
  ["値", "值"],
  ["敎", "教"],
  ["册", "冊"],
  ["强", "強"],
  ["説", "說"],
  ["户", "戶"],
  ["温", "溫"],
  ["黄", "黃"],
  ["内", "內"],
  ["污", "汙"],
  ["滙", "匯"],
  ["効", "效"],
  ["敍", "敘"],
  ["喫", "吃"],
  ["豔", "艷"],
  ["糭", "粽"],
  ["糉", "粽"],
  ["晒", "曬"],
  ["両", "兩"],
];

const HAKKA_VARIANT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["唔", "毋"],
  ["冇", "無"],
  ["佢", "渠"],
  ["𠊎", "厓"],
  ["𠊎", "涯"],
];

const ALL_PAIRS = [...ORTHO_VARIANT_PAIRS, ...HAKKA_VARIANT_PAIRS];
const LR_MAP = new Map<string, string>();
const RL_MAP = new Map<string, string>();
const ADJ_MAP = new Map<string, string[]>();

for (const [a, b] of ALL_PAIRS) {
  if (!LR_MAP.has(a)) LR_MAP.set(a, b);
  if (!RL_MAP.has(b)) RL_MAP.set(b, a);
  const al = ADJ_MAP.get(a) ?? [];
  if (!al.includes(b)) al.push(b);
  ADJ_MAP.set(a, al);
  const bl = ADJ_MAP.get(b) ?? [];
  if (!bl.includes(a)) bl.push(a);
  ADJ_MAP.set(b, bl);
}

/** Generate non-destructive orthographic variants for looking up Hakka-specific reference entries. */
export function generateHakkaVariants(word: string, limit = 8): string[] {
  const chars = Array.from(word);
  if (chars.length === 0) return [];
  const seen = new Set<string>([word]);
  const out: string[] = [];

  const fullLr = chars.map((ch) => LR_MAP.get(ch) ?? ch).join("");
  const fullRl = chars.map((ch) => RL_MAP.get(ch) ?? ch).join("");
  for (const cand of [fullLr, fullRl]) {
    if (!seen.has(cand)) {
      seen.add(cand);
      out.push(cand);
      if (out.length >= limit) return out;
    }
  }

  for (let i = 0; i < chars.length; i++) {
    const alts = ADJ_MAP.get(chars[i]);
    if (!alts) continue;
    for (const alt of alts) {
      const next = chars.slice();
      next[i] = alt;
      const cand = next.join("");
      if (!seen.has(cand)) {
        seen.add(cand);
        out.push(cand);
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}
