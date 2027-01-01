import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Map as MapLibreMap, setWorkerUrl } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type {
  GeoJSONSource,
  MapMouseEvent,
  StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Compass, Minus, Plus, Type, X } from "lucide-react";
import type { CldfReading, CldfVarietyMeta, Locale, NotationMode } from "../types";
import type { MapColorMode } from "../engine/mapGrouping";
import {
  readingBucket,
  readingMatchesFilter,
  type DisplayReading,
  type ReadingFilter,
} from "../engine/readingFilters";
import { prefersReducedMotion, useAnnounce } from "../engine/a11y";
import { formatCldfReading, formatFormTone } from "../engine/phonology";
import { useI18n } from "../i18n/messages";
import { btnClass, iconBtnClass, underlineTabClass } from "./ui/controls";

const IPA_MODES = new Set<NotationMode>(["ipa", "ipa_narrow", "ipa_value", "ipa_chao"]);

function getMapLibreLocale(locale: Locale): Record<string, string> {
  if (locale === "en") {
    return {
      "Map.Title": "Dialect distribution map",
      "CooperativeGesturesHandler.WindowsHelpText": "Use Ctrl + scroll to zoom the map",
      "CooperativeGesturesHandler.MacHelpText": "Use ⌘ + scroll to zoom the map",
      "CooperativeGesturesHandler.MobileHelpText": "Use two fingers to move the map",
    };
  }
  if (locale === "zh-Hans") {
    return {
      "Map.Title": "方言分布地图",
      "CooperativeGesturesHandler.WindowsHelpText": "按住 Ctrl 并滚动以缩放地图",
      "CooperativeGesturesHandler.MacHelpText": "按住 ⌘ 并滚动以缩放地图",
      "CooperativeGesturesHandler.MobileHelpText": "请用双指移动或缩放地图",
    };
  }
  return {
    "Map.Title": "方言分佈地圖",
    "CooperativeGesturesHandler.WindowsHelpText": "按住 Ctrl 並滾動以縮放地圖",
    "CooperativeGesturesHandler.MacHelpText": "按住 ⌘ 並滾動以縮放地圖",
    "CooperativeGesturesHandler.MobileHelpText": "請用雙指移動或縮放地圖",
  };
}

if (typeof window !== "undefined") {
  setWorkerUrl(new URL(maplibreWorkerUrl, window.location.origin).href);
}

const PALETTE_LIGHT = [
  "#b83b28", // terracotta (5.09:1 on Paper)
  "#244c6e", // indigo (8.06:1)
  "#2a7b68", // malachite (4.55:1)
  "#9c6212", // ochre (4.51:1)
  "#6e4a8c", // plum (6.23:1)
  "#2d698c", // slate blue (5.36:1)
  "#8c5630", // umber (5.39:1)
  "#556673", // stone (5.32:1)
];

const PALETTE_DARK = [
  "#e36b56", // terracotta (4.84:1 on Inkstone)
  "#6da3dc", // indigo (5.90:1)
  "#5cb89f", // malachite (6.56:1)
  "#e0a44b", // ochre (7.14:1)
  "#b28be0", // plum (5.71:1)
  "#6cc0e0", // slate blue (7.64:1)
  "#cc9066", // umber (5.77:1)
  "#96a8b8", // stone (6.40:1)
];

const INITIAL_CENTER: [number, number] = [115.6, 24.4];
const INITIAL_ZOOM = 5.4;

interface RegionPreset {
  key: string;
  center: [number, number];
  zoom: number;
  zhHant: string;
  zhHans: string;
  en: string;
}

const REGION_PRESETS: RegionPreset[] = [
  { key: "all", center: [113.5, 22.8], zoom: 4.1, zhHant: "全圖", zhHans: "全图", en: "Overview" },
  { key: "homeland", center: [115.6, 24.7], zoom: 6.4, zhHant: "閩粵贛原鄉", zhHans: "闽粤赣原乡", en: "Homeland" },
  { key: "meihui", center: [115.5, 23.7], zoom: 7.4, zhHant: "梅惠核心", zhHans: "梅惠核心", en: "Meihui" },
  { key: "taiwan", center: [120.9, 23.9], zoom: 7.1, zhHant: "臺灣", zhHans: "台湾", en: "Taiwan" },
  { key: "islands", center: [111.5, 25.0], zoom: 4.5, zhHant: "方言島", zhHans: "方言岛", en: "Islands" },
  { key: "nanyang", center: [110.5, 11.5], zoom: 3.5, zhHant: "南洋華南", zhHans: "南洋华南", en: "Nanyang" },
];

const PROVINCE_LABELS: Array<{ id: string; zhHant: string; zhHans: string; lng: number; lat: number }> = [
  { id: "gd", zhHant: "廣東", zhHans: "广东", lng: 113.2, lat: 23.4 },
  { id: "fj", zhHant: "福建", zhHans: "福建", lng: 118.1, lat: 26.0 },
  { id: "jx", zhHant: "江西", zhHans: "江西", lng: 115.7, lat: 27.6 },
  { id: "gx", zhHant: "廣西", zhHans: "广西", lng: 108.9, lat: 23.8 },
  { id: "hn", zhHant: "湖南", zhHans: "湖南", lng: 111.7, lat: 27.5 },
  { id: "tw", zhHant: "臺灣", zhHans: "台湾", lng: 121.0, lat: 23.7 },
  { id: "hk", zhHant: "香港", zhHans: "香港", lng: 114.2, lat: 22.05 },
  { id: "sc", zhHant: "四川", zhHans: "四川", lng: 103.5, lat: 30.2 },
  { id: "hi", zhHant: "海南", zhHans: "海南", lng: 109.7, lat: 19.2 },
];

interface BasemapTheme {
  background: string;
  graticule: string;
  graticuleOpacity: number;
  worldFill: string;
  worldOutline: string;
  chinaFill: string;
  rivers: string;
  provinces: string;
  chinaOutline: string;
  tenDash: string;
  labelInk: string;
  pillBg: string;
  pillStroke: string;
}

const PAPER_THEME: BasemapTheme = {
  background: "#DDE6EC",
  graticule: "#C8D4DD",
  graticuleOpacity: 0.55,
  worldFill: "#EBE6DC",
  worldOutline: "#C4BDB1",
  chinaFill: "#F6F2EA",
  rivers: "#B3C9D7",
  provinces: "#CFC7B7",
  chinaOutline: "#A49B8C",
  tenDash: "#8B8172",
  labelInk: "rgba(92, 84, 73, 0.72)",
  pillBg: "rgba(255, 255, 255, 0.90)",
  pillStroke: "rgba(28, 27, 25, 0.16)",
};

const INKSTONE_THEME: BasemapTheme = {
  background: "#13181F",
  graticule: "#232D38",
  graticuleOpacity: 0.65,
  worldFill: "#1E1C19",
  worldOutline: "#332F2A",
  chinaFill: "#26231F",
  rivers: "#283D4E",
  provinces: "#403A33",
  chinaOutline: "#5C5449",
  tenDash: "#6E655A",
  labelInk: "rgba(184, 176, 164, 0.68)",
  pillBg: "rgba(30, 28, 26, 0.90)",
  pillStroke: "rgba(242, 236, 225, 0.22)",
};

function geoAssetUrl(file: string): string {
  if (typeof window === "undefined") return `/geo/${file}`;
  try {
    return new URL(`/geo/${file}`, window.location.origin).toString();
  } catch {
    return `/geo/${file}`;
  }
}

function buildAtlasStyle(dark: boolean): StyleSpecification {
  const th = dark ? INKSTONE_THEME : PAPER_THEME;
  return {
    version: 8,
    name: dark ? "OpenHakka Inkstone Atlas" : "OpenHakka Paper Atlas",
    sources: {
      graticule: { type: "geojson", data: geoAssetUrl("graticule.geojson") },
      land: { type: "geojson", data: geoAssetUrl("land.geojson") },
      "china-provinces": { type: "geojson", data: geoAssetUrl("china_provinces.geojson") },
      "china-outline": { type: "geojson", data: geoAssetUrl("china_outline.geojson") },
      "china-ten-dash": { type: "geojson", data: geoAssetUrl("china_ten_dash.geojson") },
      rivers: { type: "geojson", data: geoAssetUrl("rivers.geojson") },
    },
    layers: [
      { id: "base-bg", type: "background", paint: { "background-color": th.background } },
      {
        id: "base-graticule",
        type: "line",
        source: "graticule",
        paint: { "line-color": th.graticule, "line-width": 0.6, "line-opacity": th.graticuleOpacity },
      },
      {
        id: "base-world-land",
        type: "fill",
        source: "land",
        paint: { "fill-color": th.worldFill, "fill-outline-color": th.worldOutline },
      },
      {
        id: "base-china-fill",
        type: "fill",
        source: "china-provinces",
        paint: { "fill-color": th.chinaFill },
      },
      {
        id: "base-rivers",
        type: "line",
        source: "rivers",
        paint: { "line-color": th.rivers, "line-width": 0.8, "line-opacity": 0.85 },
      },
      {
        id: "base-provinces",
        type: "line",
        source: "china-provinces",
        paint: { "line-color": th.provinces, "line-width": 0.75 },
      },
      {
        id: "base-china-outline",
        type: "line",
        source: "china-outline",
        paint: { "line-color": th.chinaOutline, "line-width": 1.05 },
      },
      {
        id: "base-ten-dash",
        type: "line",
        source: "china-ten-dash",
        paint: { "line-color": th.tenDash, "line-width": 1.15 },
      },
    ],
  };
}

function applyBasemapTheme(map: MapLibreMap, dark: boolean) {
  const th = dark ? INKSTONE_THEME : PAPER_THEME;
  if (map.getLayer("base-bg")) {
    map.setPaintProperty("base-bg", "background-color", th.background);
  }
  if (map.getLayer("base-graticule")) {
    map.setPaintProperty("base-graticule", "line-color", th.graticule);
    map.setPaintProperty("base-graticule", "line-opacity", th.graticuleOpacity);
  }
  if (map.getLayer("base-world-land")) {
    map.setPaintProperty("base-world-land", "fill-color", th.worldFill);
    map.setPaintProperty("base-world-land", "fill-outline-color", th.worldOutline);
  }
  if (map.getLayer("base-china-fill")) {
    map.setPaintProperty("base-china-fill", "fill-color", th.chinaFill);
  }
  if (map.getLayer("base-rivers")) {
    map.setPaintProperty("base-rivers", "line-color", th.rivers);
  }
  if (map.getLayer("base-provinces")) {
    map.setPaintProperty("base-provinces", "line-color", th.provinces);
  }
  if (map.getLayer("base-china-outline")) {
    map.setPaintProperty("base-china-outline", "line-color", th.chinaOutline);
  }
  if (map.getLayer("base-ten-dash")) {
    map.setPaintProperty("base-ten-dash", "line-color", th.tenDash);
  }
}

function renderWatermarkImage(text: string, color: string) {
  const ratio = 2;
  const fontSize = 11 * ratio;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.font = `500 ${fontSize}px "Noto Sans TC Variable", "Noto Sans TC", "PingFang TC", sans-serif`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const w = tw + 12 * ratio;
  const h = fontSize + 8 * ratio;
  canvas.width = w;
  canvas.height = h;
  ctx.font = `500 ${fontSize}px "Noto Sans TC Variable", "Noto Sans TC", "PingFang TC", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2);
  const img = ctx.getImageData(0, 0, w, h);
  return { width: w, height: h, data: new Uint8Array(img.data.buffer) };
}

interface LabelPart {
  text: string;
  active: boolean;
}

function renderReadingSprite(parts: LabelPart[], dark: boolean) {
  const ratio = 2;
  const fontSize = 11.5 * ratio;
  const padX = 4 * ratio;
  const padY = 3 * ratio;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const font = `600 ${fontSize}px "HakkaAtlas IPA", "Charis SIL", "JetBrains Mono Variable", "JetBrains Mono", "Noto Sans TC Variable", "Noto Sans TC", sans-serif`;
  ctx.font = font;
  const tokens: LabelPart[] = [];
  parts.forEach((part, index) => {
    if (index > 0) tokens.push({ text: "/", active: false });
    tokens.push(part);
  });
  const widths = tokens.map((token) => Math.ceil(ctx.measureText(token.text).width));
  const tw = widths.reduce((sum, width) => sum + width, 0);
  if (!tw) return null;
  const w = Math.max(14 * ratio, tw + padX * 2);
  const h = Math.ceil(fontSize + padY * 2);
  canvas.width = w;
  canvas.height = h;

  ctx.font = font;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  ctx.lineWidth = 3.8 * ratio;
  let x = (w - tw) / 2;
  tokens.forEach((token, index) => {
    ctx.strokeStyle = token.active
      ? dark
        ? "rgba(24, 22, 20, 0.92)"
        : "rgba(248, 245, 238, 0.96)"
      : dark
        ? "rgba(24, 22, 20, 0.3)"
        : "rgba(248, 245, 238, 0.4)";
    ctx.fillStyle = token.active
      ? dark
        ? "#f2ece1"
        : "#242a30"
      : dark
        ? "rgba(242, 236, 225, 0.36)"
        : "rgba(36, 42, 48, 0.36)";
    ctx.strokeText(token.text, x, h / 2 + 0.5);
    ctx.fillText(token.text, x, h / 2 + 0.5);
    x += widths[index];
  });
  const img = ctx.getImageData(0, 0, w, h);
  return { width: w, height: h, data: new Uint8Array(img.data.buffer) };
}

interface PointDatum {
  lidx: number;
  v: CldfVarietyMeta;
  allReadings: DisplayReading[];
  buckets: string[];
  primaryBucket: string;
  color: string;
  isCore: boolean;
}

interface Props {
  varieties: CldfVarietyMeta[];
  readings: CldfReading[];
  dark: boolean;
  notation: NotationMode;
  setNotation?: (mode: NotationMode) => void;
  nlFuzzy: boolean;
  colorMode?: MapColorMode;
  onColorModeChange?: (mode: MapColorMode) => void;
  activeBucket?: string | null;
  onActiveBucketChange?: (bucket: string | null) => void;
  onSelectVariety?: (name: string) => void;
  focusRequest?: { lidx: number; seq: number } | null;
  mcFilter?: string | null;
  mcKeys?: ReadonlyMap<string, string>;
  onClearMcFilter?: () => void;
}

export function DialectMicroMap({
  varieties,
  readings,
  dark,
  notation,
  nlFuzzy,
  colorMode: controlledColorMode,
  onColorModeChange,
  activeBucket: controlledActiveBucket,
  onActiveBucketChange,
  onSelectVariety,
  focusRequest,
  mcFilter,
  mcKeys,
  onClearMcFilter,
}: Props) {
  const { locale, t: msgs } = useI18n();
  const announce = useAnnounce();
  const containerRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const mobileInspectorRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [internalColorMode, setInternalColorMode] = useState<MapColorMode>("reading");
  const [internalActiveBucket, setInternalActiveBucket] = useState<string | null>(null);
  const colorMode = controlledColorMode ?? internalColorMode;
  const activeBucket =
    controlledActiveBucket !== undefined ? controlledActiveBucket : internalActiveBucket;
  const setColorMode = (mode: MapColorMode) => {
    if (onColorModeChange) onColorModeChange(mode);
    else setInternalColorMode(mode);
    if (onActiveBucketChange) onActiveBucketChange(null);
    else setInternalActiveBucket(null);
  };
  const setActiveBucket = (next: string | null | ((cur: string | null) => string | null)) => {
    const val = typeof next === "function" ? next(activeBucket) : next;
    if (onActiveBucketChange) onActiveBucketChange(val);
    else setInternalActiveBucket(val);
  };
  const [activePreset, setActivePreset] = useState<string>("homeland");
  const [hoverInfo, setHoverInfo] = useState<{
    lidx: number;
    x: number;
    y: number;
    cw: number;
    ch: number;
  } | null>(null);
  const [pinnedLidx, setPinnedLidx] = useState<number | null>(null);
  const skipMobileInspectorScrollRef = useRef(false);
  const pinnedLidxRef = useRef<number | null>(null);
  pinnedLidxRef.current = pinnedLidx;

  const t = (zhHant: string, zhHans: string, en: string) =>
    locale === "en" ? en : locale === "zh-Hans" ? zhHans : zhHant;
  const varietyIndexById = useMemo(
    () => new Map(varieties.map((variety, index) => [variety.id, index])),
    [varieties],
  );
  const readingFilter: ReadingFilter = {
    mc: mcFilter ?? null,
    bucket: activeBucket,
    colorMode,
    locale,
  };

  const { points, legend, pointsByLidx, totalUniqueVarieties, totalDedupedReadings } = useMemo(() => {
    const byLang = new Map<number, CldfReading[]>();
    const seenIds = new Map<number, Set<string>>();
    let dedupedTotal = 0;
    for (const reading of readings) {
      const lidx = varietyIndexById.get(reading.varietyId);
      if (lidx === undefined) continue;
      let set = seenIds.get(lidx);
      if (!set) {
        set = new Set();
        seenIds.set(lidx, set);
      }
      if (set.has(reading.id)) continue;
      set.add(reading.id);
      dedupedTotal += 1;
      let arr = byLang.get(lidx);
      if (!arr) {
        arr = [];
        byLang.set(lidx, arr);
      }
      arr.push(reading);
    }

    const mcOrder = (mc: string) => {
      const key = mc ? mcKeys?.get(mc) : undefined;
      return key ? key.charCodeAt(0) : 999;
    };
    const orderedByLang = new Map<number, DisplayReading[]>();
    for (const [lidx, list] of byLang.entries()) {
      const v = varieties[lidx];
      if (!v) continue;
      const orderedList = [...list].sort((a, b) => mcOrder(a.mc) - mcOrder(b.mc));
      orderedByLang.set(
        lidx,
        orderedList.map((item) => ({
          ...item,
          display: formatCldfReading(item.value, item.form, v, notation, nlFuzzy),
        })),
      );
    }

    const bucketCounts = new Map<string, number>();
    const bucketsByLang = new Map<number, string[]>();
    for (const [lidx, list] of orderedByLang.entries()) {
      const uniqueBuckets: string[] = [];
      for (const item of list) {
        const b = readingBucket(item, colorMode, locale);
        if (!uniqueBuckets.includes(b)) uniqueBuckets.push(b);
      }
      bucketsByLang.set(lidx, uniqueBuckets);
      for (const b of uniqueBuckets) {
        bucketCounts.set(b, (bucketCounts.get(b) ?? 0) + 1);
      }
    }

    const activePalette = dark ? PALETTE_DARK : PALETTE_LIGHT;
    const topBuckets = [...bucketCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, activePalette.length)
      .map(([k]) => k);
    const colorOf = new Map<string, string>();
    topBuckets.forEach((b, i) => colorOf.set(b, activePalette[i]));
    const neutralColor = dark ? "#96a8b8" : "#556673";

    const pts: PointDatum[] = [];
    const lookup = new Map<number, PointDatum>();
    for (const [lidx, list] of orderedByLang.entries()) {
      const v = varieties[lidx];
      if (!v || v.lat == null || v.lng == null) continue;
      const buckets = bucketsByLang.get(lidx) ?? ["∅"];
      const primaryBucket = buckets[0];
      const datum: PointDatum = {
        lidx,
        v,
        allReadings: list,
        buckets,
        primaryBucket,
        color:
          colorMode === "reading"
            ? neutralColor
            : colorOf.get(primaryBucket) ?? neutralColor,
        isCore: v.tier === "standard" || v.tier === "core",
      };
      pts.push(datum);
      lookup.set(lidx, datum);
    }

    return {
      points: pts,
      pointsByLidx: lookup,
      totalUniqueVarieties: byLang.size,
      totalDedupedReadings: dedupedTotal,
      legend: topBuckets.map((b) => ({
        label: b,
        count: bucketCounts.get(b) ?? 0,
        color: colorOf.get(b) ?? (dark ? "#96a8b8" : "#556673"),
      })),
    };
  }, [
    varieties,
    readings,
    varietyIndexById,
    colorMode,
    locale,
    notation,
    nlFuzzy,
    dark,
    mcKeys,
  ]);

  const pinned = pinnedLidx != null ? (pointsByLidx.get(pinnedLidx) ?? null) : null;
  const hoverDatum = hoverInfo != null ? (pointsByLidx.get(hoverInfo.lidx) ?? null) : null;
  const readingFilterActive = Boolean(mcFilter) || activeBucket !== null;
  const matching = useMemo(() => {
    let matchedPoints = 0;
    let matchedReadings = 0;
    for (const point of points) {
      const count = point.allReadings.filter((reading) =>
        readingMatchesFilter(reading, readingFilter),
      ).length;
      if (count > 0) matchedPoints += 1;
      matchedReadings += count;
    }
    return { matchedPoints, matchedReadings };
  }, [points, mcFilter, activeBucket, colorMode, locale]);
  const activeFilterLabel = [
    mcFilter ? `${mcKeys?.get(mcFilter) ?? ""} ${mcFilter}`.trim() : "",
    activeBucket ?? "",
  ]
    .filter(Boolean)
    .join(" · ");

  useEffect(() => {
    if (!readingFilterActive) return;
    announce(
      t(
        `已篩選 ${activeFilterLabel}：命中 ${matching.matchedPoints} 個點、${matching.matchedReadings} 條讀音。`,
        `已筛选 ${activeFilterLabel}：命中 ${matching.matchedPoints} 个点、${matching.matchedReadings} 条读音。`,
        `Filtered by ${activeFilterLabel}: ${matching.matchedPoints} points and ${matching.matchedReadings} readings match.`,
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    readingFilterActive,
    activeFilterLabel,
    matching.matchedPoints,
    matching.matchedReadings,
    announce,
    locale,
  ]);

  useEffect(() => {
    if (!pinned) return;
    const readingList = pinned.allReadings.map((reading) => reading.display).join(" / ");
    announce(`${pinned.v.name}${pinned.v.loc ? ` (${pinned.v.loc})` : ""}: ${readingList}`);
    const shouldScroll = !skipMobileInspectorScrollRef.current;
    skipMobileInspectorScrollRef.current = false;
    if (shouldScroll && typeof window !== "undefined" && window.innerWidth < 640) {
      mobileInspectorRef.current?.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "nearest",
      });
    }
  }, [pinned, announce]);

  // Dismiss pinned inspector card on Escape (when no modal/dialog is open above it)
  useEffect(() => {
    if (pinnedLidx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[role="dialog"]')) return;
      setPinnedLidx(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pinnedLidx]);

  // Clear pinned/filter when char forms change
  useEffect(() => {
    setPinnedLidx(null);
    setHoverInfo(null);
    setInternalActiveBucket(null);
  }, [readings]);

  useEffect(() => {
    setInternalActiveBucket(null);
  }, [colorMode]);

  // Respond to table-row focus requests from CharDetailPage
  useEffect(() => {
    if (!focusRequest) return;
    const datum = pointsByLidx.get(focusRequest.lidx);
    if (!datum) return;
    if (pinnedLidxRef.current !== datum.lidx) {
      // The map owns this scroll so the tall readings section is never
      // "centered" with the map itself pushed above the viewport.
      skipMobileInspectorScrollRef.current = true;
      setPinnedLidx(datum.lidx);
    }
    const map = mapRef.current;
    if (map) {
      map.flyTo({
        center: [datum.v.lng!, datum.v.lat!],
        zoom: Math.max(map.getZoom(), 7.2),
        duration: prefersReducedMotion() ? 0 : 600,
      });
    }
    window.requestAnimationFrame(() => {
      rootRef.current?.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
    });
  }, [focusRequest, pointsByLidx]);

  const pointsByLidxRef = useRef(pointsByLidx);
  pointsByLidxRef.current = pointsByLidx;

  const syncOverlays = useCallback(
    (map: MapLibreMap) => {
      if (!map.isStyleLoaded()) return;
      applyBasemapTheme(map, dark);
      const theme = dark ? INKSTONE_THEME : PAPER_THEME;

      // 1. Register province watermark sprites & source
      const wmFeatures = PROVINCE_LABELS.map((p) => {
        const imgId = `wm-${p.id}-${dark ? "d" : "l"}-${locale}`;
        if (!map.hasImage(imgId)) {
          const text = locale === "zh-Hans" ? p.zhHans : p.zhHant;
          const img = renderWatermarkImage(text, theme.labelInk);
          if (img) map.addImage(imgId, img, { pixelRatio: 2 });
        }
        return {
          type: "Feature" as const,
          geometry: { type: "Point" as const, coordinates: [p.lng, p.lat] },
          properties: { icon: imgId },
        };
      });

      const wmData = { type: "FeatureCollection" as const, features: wmFeatures };
      const wmSrc = map.getSource("province-watermarks") as GeoJSONSource | undefined;
      if (wmSrc) {
        wmSrc.setData(wmData);
      } else {
        map.addSource("province-watermarks", { type: "geojson", data: wmData });
        map.addLayer({
          id: "province-watermarks-layer",
          type: "symbol",
          source: "province-watermarks",
          layout: {
            "icon-image": ["get", "icon"],
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
          },
        });
      }

      // 2. Register label sprites. A label can contain several reading
      // categories; only categories matching every active filter stay bright.
      const labelInfos = new Map<
        number,
        { parts: LabelPart[]; imageId: string; matchesFilter: boolean }
      >();
      for (const pt of points) {
        const activeBuckets = new Set<string>();
        for (const reading of pt.allReadings) {
          if (!readingMatchesFilter(reading, readingFilter)) continue;
          activeBuckets.add(readingBucket(reading, colorMode, locale));
        }
        const parts = pt.buckets.map((text) => ({
          text,
          active: activeBuckets.has(text),
        }));
        const imageId = parts.length
          ? `lbl-${dark ? "d" : "l"}-${parts
              .map((part) => `${part.active ? "a" : "i"}:${part.text}`)
              .join("|")}`
          : "";
        labelInfos.set(pt.lidx, {
          parts,
          imageId,
          matchesFilter: activeBuckets.size > 0,
        });
      }
      if (showLabels) {
        for (const info of labelInfos.values()) {
          if (!info.matchesFilter || !info.imageId) continue;
          if (!map.hasImage(info.imageId)) {
            const img = renderReadingSprite(info.parts, dark);
            if (img) map.addImage(info.imageId, img, { pixelRatio: 2 });
          }
        }
      }

      // 3. Dialect points GeoJSON source
      const legendColorMap = new Map(legend.map((item) => [item.label, item.color]));
      const features = points.map((pt) => {
        const labelInfo = labelInfos.get(pt.lidx);
        const matchesFilter = labelInfo?.matchesFilter ?? false;
        const isPinned = pinnedLidx === pt.lidx;
        const displayColor =
          colorMode === "reading"
            ? readingFilterActive && matchesFilter
              ? dark
                ? "#e36b56"
                : "#b83b28"
              : pt.color
            : activeBucket !== null && matchesFilter
              ? legendColorMap.get(activeBucket) ?? pt.color
              : pt.color;
        return {
          type: "Feature" as const,
          geometry: { type: "Point" as const, coordinates: [pt.v.lng!, pt.v.lat!] },
          properties: {
            lidx: pt.lidx,
            color: displayColor,
            radius: isPinned ? 8 : pt.isCore ? 5.8 : 4.1,
            opacity: isPinned ? 1 : matchesFilter ? (pt.isCore ? 0.95 : 0.78) : 0.14,
            strokeColor: isPinned
              ? dark
                ? "#f2ece1"
                : "#1c1b19"
              : pt.allReadings.length > 1
                ? dark
                  ? "#f2ece1"
                  : "#1c1b19"
                : pt.isCore
                  ? "#ffffff"
                  : dark
                    ? "#1e1c19"
                    : "#f6f2ea",
            strokeWidth: isPinned ? 2.4 : pt.isCore || pt.allReadings.length > 1 ? 1.45 : 0.7,
            labelIcon:
              showLabels && matchesFilter ? labelInfo?.imageId ?? "" : "",
            labelVisible: showLabels && matchesFilter ? 1 : 0,
            sortKey: isPinned ? 3 : pt.isCore ? 2 : matchesFilter ? 1 : 0,
          },
        };
      });

      const ptData = { type: "FeatureCollection" as const, features };
      const ptSrc = map.getSource("dialect-points") as GeoJSONSource | undefined;
      if (ptSrc) {
        ptSrc.setData(ptData);
      } else {
        map.addSource("dialect-points", { type: "geojson", data: ptData });
        map.addLayer({
          id: "dialect-points-circle",
          type: "circle",
          source: "dialect-points",
          layout: { "circle-sort-key": ["get", "sortKey"] },
          paint: {
            "circle-radius": ["get", "radius"],
            "circle-color": ["get", "color"],
            "circle-opacity": ["get", "opacity"],
            "circle-stroke-color": ["get", "strokeColor"],
            "circle-stroke-width": ["get", "strokeWidth"],
            "circle-stroke-opacity": ["get", "opacity"],
          },
        });
        map.addLayer({
          id: "dialect-points-labels",
          type: "symbol",
          source: "dialect-points",
          filter: ["==", ["get", "labelVisible"], 1],
          layout: {
            "icon-image": ["get", "labelIcon"],
            "icon-anchor": "top",
            "icon-offset": [0, 4],
            "icon-size": [
              "interpolate",
              ["linear"],
              ["zoom"],
              3.5,
              0.78,
              5.4,
              0.92,
              7.5,
              1.0,
              10.5,
              1.1,
            ],
            "icon-allow-overlap": false,
            "icon-ignore-placement": false,
            "icon-padding": 2,
            "symbol-sort-key": ["-", 1000, ["get", "sortKey"]],
          },
        });
      }

      if (map.getLayer("dialect-points-labels")) {
        map.setLayoutProperty(
          "dialect-points-labels",
          "visibility",
          showLabels ? "visible" : "none",
        );
      }
    },
    [
      points,
      legend,
      dark,
      locale,
      showLabels,
      activeBucket,
      pinnedLidx,
      mcFilter,
      colorMode,
    ],
  );

  const syncRef = useRef(syncOverlays);
  syncRef.current = syncOverlays;

  // Initialize MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: containerRef.current,
        style: buildAtlasStyle(dark),
        center: INITIAL_CENTER,
        zoom: INITIAL_ZOOM,
        minZoom: 3.0,
        maxZoom: 11.5,
        attributionControl: false,
        cooperativeGestures: true,
        locale: getMapLibreLocale(locale),
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      });
    } catch {
      setWebglError(true);
      return;
    }

    mapRef.current = map;

    const queryInteractive = (point: { x: number; y: number }) => {
      const layers = ["dialect-points-circle", "dialect-points-labels"].filter((id) =>
        Boolean(map.getLayer(id)),
      );
      if (layers.length === 0) return null;
      const hits = map.queryRenderedFeatures([point.x, point.y], { layers });
      const lidx = hits[0]?.properties?.lidx as number | undefined;
      if (lidx == null) return null;
      const num = Number(lidx);
      return pointsByLidxRef.current.has(num) ? num : null;
    };

    const handleMove = (e: MapMouseEvent) => {
      const num = queryInteractive(e.point);
      const canvas = map.getCanvas();
      if (num == null) {
        canvas.style.cursor = "";
        setHoverInfo(null);
        return;
      }
      canvas.style.cursor = "pointer";
      setHoverInfo({
        lidx: num,
        x: e.point.x,
        y: e.point.y,
        cw: canvas.clientWidth,
        ch: canvas.clientHeight,
      });
    };

    const handleCanvasLeave = () => {
      map.getCanvas().style.cursor = "";
      setHoverInfo(null);
    };

    const handleClick = (e: MapMouseEvent) => {
      const num = queryInteractive(e.point);
      if (num != null) {
        skipMobileInspectorScrollRef.current = false;
        setPinnedLidx(num);
      }
    };

    map.on("mousemove", handleMove);
    map.on("click", handleClick);
    map.getCanvas().addEventListener("mouseleave", handleCanvasLeave);

    map.on("load", () => {
      syncRef.current(map);
      setMapReady(true);
    });

    map.on("style.load", () => {
      syncRef.current(map);
    });

    return () => {
      map.off("mousemove", handleMove);
      map.off("click", handleClick);
      map.getCanvas().removeEventListener("mouseleave", handleCanvasLeave);
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep MapLibre cooperative-gesture overlay strings & canvas aria-label synced on live locale switch
  useEffect(() => {
    const strings = getMapLibreLocale(locale);
    const root = containerRef.current;
    if (root) {
      const desktopEl = root.querySelector(".maplibregl-desktop-message");
      if (desktopEl) {
        const isMac = typeof navigator !== "undefined" && navigator.userAgent.includes("Mac");
        desktopEl.textContent = isMac
          ? strings["CooperativeGesturesHandler.MacHelpText"]
          : strings["CooperativeGesturesHandler.WindowsHelpText"];
      }
      const mobileEl = root.querySelector(".maplibregl-mobile-message");
      if (mobileEl) {
        mobileEl.textContent = strings["CooperativeGesturesHandler.MobileHelpText"];
      }
    }
    mapRef.current?.getCanvas()?.setAttribute("aria-label", strings["Map.Title"]);
  }, [locale]);

  // Keep GeoJSON data, basemap theme & labels synced
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    syncOverlays(map);
  }, [mapReady, syncOverlays]);

  const flyToPreset = (preset: RegionPreset) => {
    setActivePreset(preset.key);
    mapRef.current?.flyTo({
      center: preset.center,
      zoom: preset.zoom,
      duration: prefersReducedMotion() ? 0 : 650,
    });
  };

  if (webglError) {
    return (
      <div className="rounded-lg border border-paper-border bg-paper px-4 py-8 text-center text-xs text-ink-muted">
        {t(
          "當前瀏覽器環境不支援 WebGL 地圖渲染，請參閱下方方言點列表。",
          "当前浏览器环境不支持 WebGL 地图渲染，请参阅下方方言点列表。",
          "WebGL map rendering is unavailable in this browser; see the full dialect list below.",
        )}
      </div>
    );
  }

  return (
    <div ref={rootRef} className="scroll-mt-24 space-y-3">
      {/* Feature-grouping switcher (Zero-Box underline tabs) */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-paper-border">
        <div className="inline-flex items-stretch gap-5">
          {(
            [
              ["reading", t("按讀音", "按读音", "Reading")],
              ["initial", t("按聲母", "按声母", "Initial")],
              ["coda", t("按韻尾", "按韵尾", "Coda")],
              ["tone", t("按聲調", "按声调", "Tone")],
            ] as const
          ).map(([modeKey, label]) => {
            const active = colorMode === modeKey;
            return (
              <button
                key={modeKey}
                type="button"
                aria-pressed={active}
                onClick={() => setColorMode(modeKey)}
                className={underlineTabClass(active, "sm")}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 pb-2">
          {mcFilter && (
            <button
              type="button"
              onClick={() => onClearMcFilter?.()}
              disabled={!onClearMcFilter}
              aria-label={t(
                `清除《廣韻》音韻地位篩選：${mcFilter}`,
                `清除《广韵》音韵地位筛选：${mcFilter}`,
                `Clear Guangyun position filter: ${mcFilter}`,
              )}
              className="inline-flex h-6 items-center gap-1 rounded bg-seal-soft px-2 text-[11px] font-medium leading-none text-seal transition-opacity hover:opacity-80 disabled:opacity-60"
            >
              {mcKeys?.get(mcFilter) && (
                <span className="font-mono">{mcKeys.get(mcFilter)}</span>
              )}
              <span className="font-serif">{mcFilter}</span> ×
            </button>
          )}
          <span className="font-mono text-[11px] text-ink-muted">
            {readingFilterActive
              ? t(
                  `命中 ${matching.matchedPoints}/${points.length} 點 · ${matching.matchedReadings}/${totalDedupedReadings} 讀`,
                  `命中 ${matching.matchedPoints}/${points.length} 点 · ${matching.matchedReadings}/${totalDedupedReadings} 读`,
                  `${matching.matchedPoints}/${points.length} pts · ${matching.matchedReadings}/${totalDedupedReadings} readings match`,
                )
              : points.length === totalUniqueVarieties
                ? t(
                    `${points.length} 點 · ${totalDedupedReadings} 讀`,
                    `${points.length} 点 · ${totalDedupedReadings} 读`,
                    `${points.length} pts · ${totalDedupedReadings} readings`,
                  )
                : t(
                    `${points.length} 定位點 / 共 ${totalUniqueVarieties} 點 · ${totalDedupedReadings} 讀`,
                    `${points.length} 定位点 / 共 ${totalUniqueVarieties} 点 · ${totalDedupedReadings} 读`,
                    `${points.length} mapped / ${totalUniqueVarieties} pts · ${totalDedupedReadings} readings`,
                  )}
          </span>
        </div>
      </div>

      {/* Proportional stacked reflex distribution bar (synced with legend & table) */}
      {colorMode !== "reading" && legend.length > 0 && (() => {
        const legendTotal = legend.reduce((sum, item) => sum + item.count, 0) || 1;
        return (
          <div className="flex w-full items-center gap-[2px]">
            {legend.map((item) => {
              const pct = (item.count / legendTotal) * 100;
              const active = activeBucket === item.label;
              const dimmed = activeBucket !== null && !active;
              return (
                <button
                  key={item.label}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${item.label}: ${item.count} (${pct.toFixed(1)}%)`}
                  onClick={() => setActiveBucket((cur) => (cur === item.label ? null : item.label))}
                  title={`${item.label} · ${item.count} (${pct.toFixed(1)}%)`}
                  style={{ width: `${pct}%` }}
                  className="group flex min-h-[32px] min-w-[16px] sm:min-h-[24px] sm:min-w-[10px] items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-seal/60"
                >
                  <span
                    style={{ backgroundColor: item.color }}
                    className={`block h-2 w-full rounded-sm transition-opacity ${dimmed ? "opacity-25 group-hover:opacity-70" : "opacity-100"}`}
                  />
                </button>
              );
            })}
          </div>
        );
      })()}

      <p className="sr-only">
        {t(
          "提示：地圖散點僅支援指標點擊，鍵盤與讀屏使用者可直接於下方方言列表按 Enter 定位並檢視讀音。",
          "提示：地图散点仅支持指针点击，键盘与读屏用户可直接在下方方言列表按 Enter 定位并检视读音。",
          "Tip: map dots are pointer-interactive; keyboard and screen-reader users can select any variety in the table below to inspect readings.",
        )}
      </p>

      <div className="dialect-map-stage relative isolate z-0 h-[380px] overflow-hidden rounded-lg border border-paper-border bg-paper sm:h-[440px]">
        <div ref={containerRef} className="h-full w-full" />

        {/* Subtle Top-left Hint when nothing pinned */}
        {!pinned && (
          <div className="pointer-events-none absolute left-3 top-3 max-w-[calc(100%-24px)] truncate rounded-md border border-paper-border/80 bg-paper-elevated/90 px-2.5 py-1 text-[11px] text-ink-muted backdrop-blur-sm">
            <span className="sm:hidden">
              {t("點擊圓點看詳情", "点击圆点看详情", "Tap dot for details")}
            </span>
            <span className="hidden sm:inline">
              {t("點擊圓點看詳情 · 深邊圈含多讀", "点击圆点看详情 · 深边圈含多读", "Click dot for details · Dark ring = multi-reading")}
            </span>
          </div>
        )}

        {/* Lightweight Hover Tooltip tracking cursor with edge flipping */}
        {hoverInfo && hoverDatum && pinnedLidx !== hoverInfo.lidx && (() => {
          const flipX = hoverInfo.x > hoverInfo.cw - 260;
          const flipY = hoverInfo.y < 96;
          const showRawRef = !IPA_MODES.has(notation);
          const posStyle = {
            ...(flipX
              ? { right: Math.max(10, hoverInfo.cw - hoverInfo.x + 14) }
              : { left: Math.max(10, hoverInfo.x + 14) }),
            ...(flipY
              ? { top: Math.max(10, hoverInfo.y + 16) }
              : { bottom: Math.max(10, hoverInfo.ch - hoverInfo.y + 12) }),
          };
          return (
            <div
              className="pointer-events-none absolute z-10 w-max max-w-[260px] rounded-md border border-paper-borderStrong bg-paper-elevated/95 px-2.5 py-1.5 text-xs shadow-card backdrop-blur-sm"
              style={posStyle}
            >
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-ink">{hoverDatum.v.name}</span>
                {hoverDatum.allReadings.length > 1 && (
                  <span className="rounded bg-paper-warm px-1.5 py-0.5 text-[11px] leading-none text-ink-muted">
                    {t(`${hoverDatum.allReadings.length} 讀`, `${hoverDatum.allReadings.length} 读`, `${hoverDatum.allReadings.length}x`)}
                  </span>
                )}
              </div>
              <div className="font-ipa text-[13px] font-medium text-seal">
                {hoverDatum.allReadings.map((form, index) => {
                  const inactive =
                    (Boolean(mcFilter) || activeBucket !== null) &&
                    !readingMatchesFilter(form, readingFilter);
                  return (
                    <span
                      key={`${form.value}-${form.form}-${form.mc}-${index}`}
                      className={inactive ? "opacity-35" : ""}
                    >
                      {index > 0 && " · "}
                      {form.display}
                    </span>
                  );
                })}
              </div>
              {showRawRef && (
                <div className="font-ipa text-[11px] text-ink-muted">
                  /{hoverDatum.allReadings.map((f) => f.value || f.form).join(" · ")}/
                </div>
              )}
            </div>
          );
        })()}

        {/* Click-to-pin Inspector Card (floating on desktop; rendered below map on mobile) */}
        {pinned && (
          <div className="hidden sm:block absolute right-3 top-3 z-20 w-[240px] rounded-lg border border-paper-borderStrong bg-paper-elevated/95 p-3.5 text-xs shadow-card backdrop-blur-sm space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-serif text-[15px] font-semibold text-ink">
                    {pinned.v.name}
                  </span>
                  {pinned.allReadings.length > 1 && (
                    <span className="rounded bg-paper-warm px-1.5 py-0.5 text-[11px] leading-none text-ink-secondary">
                      {t(`${pinned.allReadings.length} 讀`, `${pinned.allReadings.length} 读`, `${pinned.allReadings.length} readings`)}
                    </span>
                  )}
                  {pinned.v.isHist && (
                    <span className="rounded bg-ochre-soft px-1.5 py-0.5 text-[11px] leading-none text-ochre">
                      {t("歷史", "历史", "Hist.")}
                    </span>
                  )}
                  {pinned.v.isShe && (
                    <span className="rounded bg-malachite-soft px-1.5 py-0.5 text-[11px] leading-none text-malachite">
                      {t("畬", "畲", "She")}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-ink-muted truncate">
                  {pinned.v.loc || pinned.v.subgroup}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPinnedLidx(null)}
                aria-label={msgs.closeInspectorAria}
                className={iconBtnClass("sm")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-1.5 border-t border-paper-border/70 pt-2">
              {pinned.allReadings.map((f, idx) => {
                const rawRef = !IPA_MODES.has(notation) ? f.value || f.form : f.form;
                const showRef = Boolean(rawRef) && rawRef !== f.display;
                const mcKey = f.mc ? mcKeys?.get(f.mc) : undefined;
                const tone = formatFormTone(
                  f.toneClass,
                  f.toneContour,
                  pinned.v.toneValues ?? {},
                  locale,
                );
                const provenance = [f.source, f.license].filter(Boolean).join(" · ");
                const dimmed =
                  (mcFilter !== null && mcFilter !== undefined) ||
                  activeBucket !== null;
                const inactive = dimmed && !readingMatchesFilter(f, readingFilter);
                return (
                  <div
                    key={`${f.value}-${f.form}-${f.mc}-${idx}`}
                    title={provenance || undefined}
                    className={`space-y-0.5 ${inactive ? "opacity-35" : ""}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-ipa text-[15px] font-semibold text-seal">
                        {f.display}
                      </span>
                      {showRef && (
                        <span className="font-ipa text-[11px] text-ink-muted">/{rawRef}/</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[10px] text-ink-muted">
                      {f.mc ? (
                        <span>
                          {mcKey && <span className="font-mono text-seal">{mcKey}</span>}{" "}
                          <span className="font-serif">{f.mc}</span>
                        </span>
                      ) : (
                        <span>{t("未對齊", "未对齐", "Unaligned")}</span>
                      )}
                      {tone && <span>{tone}</span>}
                      {dimmed && (
                        <span className="sr-only">
                          {inactive
                            ? t("不符合目前篩選", "不符合当前筛选", "does not match current filter")
                            : t("符合目前篩選", "符合当前筛选", "matches current filter")}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
              {pinned.v.year && (
                <div className="font-mono text-[11px] text-ink-muted">{pinned.v.year}</div>
              )}
            </div>

            {onSelectVariety && (
              <button
                type="button"
                onClick={() => onSelectVariety(pinned.v.name)}
                className={`${btnClass("sealSoft", "sm")} w-full text-[11px]`}
              >
                {t("篩選下方列表", "筛选下方列表", "Filter list below")}
              </button>
            )}
          </div>
        )}

        {/* Bottom-left Camera Preset Bar (single unified frosted bar matching zoom stack) */}
        <div className="absolute bottom-3 left-3 right-14 z-10 flex items-center overflow-x-auto [mask-image:linear-gradient(to_right,black_90%,transparent)] sm:overflow-visible sm:[mask-image:none]">
          <div className="inline-flex h-9 sm:h-8 shrink-0 items-stretch divide-x divide-paper-border/80 overflow-hidden rounded-md border border-paper-borderStrong/80 bg-paper-elevated/95 shadow-sheet backdrop-blur-sm">
            {REGION_PRESETS.map((p) => {
              const active = activePreset === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => flyToPreset(p)}
                  className={`inline-flex items-center px-2.5 text-[11px] leading-none whitespace-nowrap transition-colors ${
                    active
                      ? "bg-seal-soft font-medium text-seal"
                      : "text-ink-secondary hover:bg-paper-warm hover:text-ink"
                  }`}
                >
                  {locale === "en" ? p.en : locale === "zh-Hans" ? p.zhHans : p.zhHant}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom-right Vertical Control Stack (+, -, Reset, T labels) */}
        <div className="absolute bottom-3 right-3 z-10 flex flex-col overflow-hidden rounded-md border border-paper-borderStrong/80 bg-paper-elevated/95 shadow-sheet backdrop-blur-sm">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: prefersReducedMotion() ? 0 : 250 })}
            aria-label={msgs.zoomInAria}
            className="flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center border-b border-paper-border text-ink hover:bg-paper-warm transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: prefersReducedMotion() ? 0 : 250 })}
            aria-label={msgs.zoomOutAria}
            className="flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center border-b border-paper-border text-ink hover:bg-paper-warm transition-colors"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePreset("homeland");
              mapRef.current?.flyTo({
                center: INITIAL_CENTER,
                zoom: INITIAL_ZOOM,
                duration: prefersReducedMotion() ? 0 : 550,
              });
            }}
            aria-label={msgs.resetViewAria}
            title={msgs.resetViewAria}
            className="flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center border-b border-paper-border text-ink hover:bg-paper-warm transition-colors"
          >
            <Compass className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            aria-label={msgs.toggleLabelsAria}
            aria-pressed={showLabels}
            title={msgs.toggleLabelsAria}
            className={`flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center transition-colors ${
              showLabels
                ? "bg-seal-soft text-seal"
                : "text-ink-secondary hover:bg-paper-warm hover:text-ink"
            }`}
          >
            <Type className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mobile full-width pinned inspector sheet directly below map */}
      {pinned && (
        <div
          ref={mobileInspectorRef}
          className="sm:hidden rounded-lg border border-paper-borderStrong bg-paper-elevated p-3.5 text-xs shadow-sheet space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-serif text-[15px] font-semibold text-ink">
                  {pinned.v.name}
                </span>
                {pinned.allReadings.length > 1 && (
                  <span className="rounded bg-paper-warm px-1.5 py-0.5 text-[11px] leading-none text-ink-secondary">
                    {t(`${pinned.allReadings.length} 讀`, `${pinned.allReadings.length} 读`, `${pinned.allReadings.length} readings`)}
                  </span>
                )}
                {pinned.v.isHist && (
                  <span className="rounded bg-ochre-soft px-1.5 py-0.5 text-[11px] leading-none text-ochre">
                    {t("歷史", "历史", "Hist.")}
                  </span>
                )}
                {pinned.v.isShe && (
                  <span className="rounded bg-malachite-soft px-1.5 py-0.5 text-[11px] leading-none text-malachite">
                    {t("畬", "畲", "She")}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-ink-muted">
                {pinned.v.loc || pinned.v.subgroup}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPinnedLidx(null)}
              aria-label={msgs.closeInspectorAria}
              className={iconBtnClass("md")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-1.5 border-t border-paper-border/70 pt-2">
            {pinned.allReadings.map((f, idx) => {
              const rawRef = !IPA_MODES.has(notation) ? f.value || f.form : f.form;
              const showRef = Boolean(rawRef) && rawRef !== f.display;
              const mcKey = f.mc ? mcKeys?.get(f.mc) : undefined;
              const tone = formatFormTone(
                f.toneClass,
                f.toneContour,
                pinned.v.toneValues ?? {},
                locale,
              );
              const provenance = [f.source, f.license].filter(Boolean).join(" · ");
              const dimmed =
                (mcFilter !== null && mcFilter !== undefined) ||
                activeBucket !== null;
              const inactive = dimmed && !readingMatchesFilter(f, readingFilter);
              return (
                <div
                  key={`m-${f.value}-${f.form}-${f.mc}-${idx}`}
                  title={provenance || undefined}
                  className={`space-y-0.5 ${inactive ? "opacity-35" : ""}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-ipa text-[15px] font-semibold text-seal">{f.display}</span>
                    {showRef && (
                      <span className="font-ipa text-[11px] text-ink-muted">/{rawRef}/</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[10px] text-ink-muted">
                    {f.mc ? (
                      <span>
                        {mcKey && <span className="font-mono text-seal">{mcKey}</span>}{" "}
                        <span className="font-serif">{f.mc}</span>
                      </span>
                    ) : (
                      <span>{t("未對齊", "未对齐", "Unaligned")}</span>
                    )}
                    {tone && <span>{tone}</span>}
                    {dimmed && (
                      <span className="sr-only">
                        {inactive
                          ? t("不符合目前篩選", "不符合当前筛选", "does not match current filter")
                          : t("符合目前篩選", "符合当前筛选", "matches current filter")}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            {pinned.v.year && (
              <div className="font-mono text-[11px] text-ink-muted">{pinned.v.year}</div>
            )}
          </div>
          {onSelectVariety && (
            <button
              type="button"
              onClick={() => onSelectVariety(pinned.v.name)}
              className={`${btnClass("sealSoft", "lg")} w-full`}
            >
              {t("篩選下方列表", "筛选下方列表", "Filter list below")}
            </button>
          )}
        </div>
      )}

      {/* Interactive Consonant-Group Filter Legend + Attribution */}
      <div className="space-y-1.5">
        {colorMode === "reading" ? (
          <p className="text-[11px] text-ink-muted">
            {t(
              "按讀音：標籤顯示完整讀音；套用《廣韻》音韻地位篩選後，命中讀音保持明亮。",
              "按读音：标签显示完整读音；应用《广韵》音韵地位筛选后，命中读音保持明亮。",
              "Reading mode: labels show complete readings; after a Guangyun-position filter, matching readings stay bright.",
            )}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
            {legend.map((item) => {
              const active = activeBucket === item.label;
              const dimmed = activeBucket !== null && !active;
              return (
                <button
                  key={item.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveBucket((cur) => (cur === item.label ? null : item.label))}
                  className={`inline-flex h-7 items-center gap-1.5 rounded px-1.5 text-xs leading-none transition-colors ${
                    active
                      ? "bg-seal-soft font-medium text-ink ring-1 ring-inset ring-seal/35"
                      : dimmed
                        ? "opacity-40 hover:opacity-80"
                        : "text-ink-secondary hover:bg-paper-warm/70 hover:text-ink"
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="font-ipa">{item.label}</span>
                  <span className="text-[11px] text-ink-muted">({item.count})</span>
                </button>
              );
            })}
          </div>
        )}
        {colorMode !== "reading" && points.some((p) => p.allReadings.length > 1) && (
          <p className="text-[11px] text-ink-muted">
            {t(
              "註：多讀方言點會分別計入各對應類別，因此圖例計數合計可能高於點位總數。",
              "注：多读方言点会分别计入各对应类别，因此图例计数合计可能高于点位总数。",
              "Note: multi-reading points count toward each matching bucket, so legend totals can exceed point count.",
            )}
          </p>
        )}
        <div className="text-right font-mono text-[11px] text-ink-muted">
          {t("邊界參考：DataV.GeoAtlas · Natural Earth", "边界参考：DataV.GeoAtlas · Natural Earth", "Basemap: DataV.GeoAtlas · Natural Earth")}
        </div>
      </div>
    </div>
  );
}
