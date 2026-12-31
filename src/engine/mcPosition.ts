/**
 * Parse a Guangyun 音韻地位 string into the six display components.
 * Mirrors the mapping tables used by Hakka-CLDF's alignment pipeline.
 */
const QINGZHUO: Record<string, string> = {
  幫: "全清", 端: "全清", 知: "全清", 精: "全清", 莊: "全清", 章: "全清",
  見: "全清", 影: "全清", 心: "全清", 生: "全清", 書: "全清", 曉: "全清",
  滂: "次清", 透: "次清", 徹: "次清", 清: "次清", 初: "次清", 昌: "次清", 溪: "次清",
  並: "全濁", 定: "全濁", 澄: "全濁", 從: "全濁", 邪: "全濁", 崇: "全濁",
  俟: "全濁", 常: "全濁", 船: "全濁", 羣: "全濁", 匣: "全濁",
  明: "次濁", 泥: "次濁", 孃: "次濁", 來: "次濁", 日: "次濁", 疑: "次濁",
  云: "次濁", 以: "次濁",
};

const SHE_RHYMES: Record<string, string> = {
  通: "東冬鍾屋沃燭董腫送宋用",
  江: "江講絳覺",
  止: "支脂之微紙旨止尾寘至志未",
  遇: "魚虞模語麌姥御遇暮",
  蟹: "齊祭泰佳皆夬灰咍廢薺駭賄海霽卦怪代隊",
  臻: "真諄臻文殷欣魂痕軫準吻隱混很震稕問焮慁恨質術櫛物迄沒",
  山: "寒桓刪山先仙元旱緩潸產銑獮阮翰換諫襉霰線願曷末黠鎋屑薛月",
  效: "豪肴宵蕭皓巧小篠號效笑嘯",
  果: "歌戈哿果箇過",
  假: "麻馬禡",
  宕: "陽唐養蕩漾宕藥鐸",
  梗: "庚耕清青梗耿靜迥映諍勁徑陌麥昔錫",
  曾: "蒸登拯等證嶝職德",
  流: "尤侯幽有厚黝宥候幼",
  深: "侵寢沁緝",
  咸: "覃談鹽添咸銜嚴凡感敢琰忝豏檻儼范勘闞豔㮇陷鑑釅梵合盍葉怗洽狎業乏",
};

const YUN_TO_SHE = new Map<string, string>();
for (const [she, rhymes] of Object.entries(SHE_RHYMES)) {
  for (const rhyme of rhymes) YUN_TO_SHE.set(rhyme, she);
}

const POSITION_RE =
  /^([幫滂並明端透定泥知徹澄孃精清從心邪莊初崇生俟章昌常書船日見溪羣疑影曉匣云以來])([開合])?([一二三四])([ABC])?(.+)([平上去入])$/;

/** [initial, voicing, she, division, kaihe, tone] */
export type McParts = [string, string, string, string, string, string];

export function parseMcPosition(position: string): McParts | null {
  const match = POSITION_RE.exec(position.trim());
  if (!match) return null;
  const [, initial, kaihe = "", division, , rhyme, tone] = match;
  return [
    initial,
    QINGZHUO[initial] ?? "",
    YUN_TO_SHE.get(rhyme[0] ?? "") ?? "",
    division,
    kaihe,
    tone,
  ];
}

const TONE_ORDER: Record<string, number> = {
  平: 0,
  上: 1,
  去: 2,
  入: 3,
};

/**
 * Give every Guangyun position in a character a stable, lect-independent
 * order. Positions in the same tone retain their source order.
 */
export function sortMcEntries<T extends { position: string }>(entries: T[]): T[] {
  return entries
    .map((entry, index) => ({ entry, index, tone: TONE_ORDER[entry.position.slice(-1)] ?? 9 }))
    .sort((a, b) => a.tone - b.tone || a.index - b.index)
    .map(({ entry }) => entry);
}

export function sortReadingsByMc<T extends { mc: string }>(readings: T[]): T[] {
  return sortMcEntries(readings.map((reading) => ({ reading, position: reading.mc }))).map(
    ({ reading }) => reading,
  );
}
