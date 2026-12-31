import type { DialectMeta, Locale } from "../types";

const DIALECT_NAME_HANS: Record<string, string> = {
  huiyang: "标准惠阳",
  "huiyang-1987": "惠阳 1987",
  "huiyang-danshui": "惠阳淡水",
  "hongkong-newterritories": "香港新界",
  "shenzhen-baoan": "深圳宝安",
  "huidong-daling": "惠东大岭",
  meixian: "梅县",
  "dabu-baihou": "大埔百侯",
  xingning: "兴宁",
  wuhua: "五华",
  changting: "长汀",
};

const DIALECT_NOTE_HANS: Record<string, string> = {
  huiyang: "广义惠阳／新惠通用基准（泥来分立 n/l、保留 ien/ied、遇三 u、流摄 eu）",
  "huiyang-1987": "周日健（1987）单音节表（泥来分立 n/l、遇三 u、三四等 ian）",
  "huiyang-danshui": "《惠阳县志》（2003）淡水镇塘边村（泥来合流 l、遇三 iu、三四等无 i）",
  "hongkong-newterritories": "香港本土语言保育协会（MIT）",
  "shenzhen-baoan": "《客家话大辞典》宝安腔网络版（流摄 iu、喉塞 'iu）",
  "huidong-daling": "《客家话通用词典》「惠」栏＋周日健 1994",
  meixian: "张维耿（2020）＋黄雪贞（1995）梅城标准音",
  "dabu-baihou": "何耿镛（2012）＋母语者基础词（广东梅州大埔百侯）",
  xingning: "饶秉才（2017）《兴宁客家话词典》",
  wuhua: "朱炳玉（2010）华城话",
  changting: "周存（2023）《长汀话词典》（五调无入声）",
};

const SHORT_TAGS_HANT: Record<string, string> = {
  huiyang: "惠陽",
  "huiyang-1987": "惠87",
  "huiyang-danshui": "淡水",
  "hongkong-newterritories": "香港",
  "shenzhen-baoan": "寶安",
  "huidong-daling": "大嶺",
  meixian: "梅縣",
  "dabu-baihou": "大埔",
  xingning: "興寧",
  wuhua: "五華",
  changting: "長汀",
};

const SHORT_TAGS_HANS: Record<string, string> = {
  huiyang: "惠阳",
  "huiyang-1987": "惠87",
  "huiyang-danshui": "淡水",
  "hongkong-newterritories": "香港",
  "shenzhen-baoan": "宝安",
  "huidong-daling": "大岭",
  meixian: "梅县",
  "dabu-baihou": "大埔",
  xingning: "兴宁",
  wuhua: "五华",
  changting: "长汀",
};

export function formatDialectName(
  dm: Pick<DialectMeta, "slug" | "name" | "nameEn">,
  locale: Locale,
): string {
  if (locale === "en") return dm.nameEn;
  if (locale === "zh-Hans") return DIALECT_NAME_HANS[dm.slug] ?? dm.name;
  return dm.name;
}

export function formatDialectNote(
  dm: Pick<DialectMeta, "slug" | "note" | "noteEn">,
  locale: Locale,
): string {
  if (locale === "en") return dm.noteEn;
  if (locale === "zh-Hans") return DIALECT_NOTE_HANS[dm.slug] ?? dm.note;
  return dm.note;
}

const SHORT_TAGS_EN: Record<string, string> = {
  huiyang: "HY",
  "huiyang-1987": "HY87",
  "huiyang-danshui": "DS",
  "hongkong-newterritories": "HK",
  "shenzhen-baoan": "BA",
  "huidong-daling": "HD",
  meixian: "MX",
  "dabu-baihou": "DB",
  xingning: "XN",
  wuhua: "WH",
  changting: "CT",
};

export function formatShortDialectTag(slug: string, fallbackName: string, locale: Locale): string {
  if (locale === "en") return SHORT_TAGS_EN[slug] ?? fallbackName.slice(0, 3);
  if (locale === "zh-Hans") return SHORT_TAGS_HANS[slug] ?? fallbackName.slice(0, 2);
  return SHORT_TAGS_HANT[slug] ?? fallbackName.slice(0, 2);
}
