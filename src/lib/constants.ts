import type {
  AppSettings,
  MarketSnapshot,
  WatchlistGroup,
  WatchlistItem,
} from "./types";

const now = () => new Date().toISOString();

export const DEFAULT_GROUPS: WatchlistGroup[] = [
  { id: "core", name: "核心池", createdAt: now() },
  { id: "observe", name: "观察池", createdAt: now() },
];

export const DEFAULT_ITEMS: WatchlistItem[] = [
  {
    id: "core-600519",
    secid: "1.600519",
    symbol: "600519",
    name: "贵州茅台",
    groupId: "core",
    order: 0,
    addedAt: now(),
  },
  {
    id: "core-000001",
    secid: "0.000001",
    symbol: "000001",
    name: "平安银行",
    groupId: "core",
    order: 1,
    addedAt: now(),
  },
  {
    id: "core-300750",
    secid: "0.300750",
    symbol: "300750",
    name: "宁德时代",
    groupId: "core",
    order: 2,
    addedAt: now(),
  },
  {
    id: "observe-601318",
    secid: "1.601318",
    symbol: "601318",
    name: "中国平安",
    groupId: "observe",
    order: 0,
    addedAt: now(),
  },
  {
    id: "observe-002594",
    secid: "0.002594",
    symbol: "002594",
    name: "比亚迪",
    groupId: "observe",
    order: 1,
    addedAt: now(),
  },
  {
    id: "observe-600036",
    secid: "1.600036",
    symbol: "600036",
    name: "招商银行",
    groupId: "observe",
    order: 2,
    addedAt: now(),
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  opacity: 0.78,
  alwaysOnTop: true,
  clickThrough: false,
  autoGhostOnBlur: true,
  compactRows: false,
  quoteRefreshSec: 5,
  insightRefreshSec: 60,
  windowBounds: null,
};

export const EMPTY_MARKET_SNAPSHOT: MarketSnapshot = {
  quotes: {},
  indexes: [],
  limitUps: [],
  dragonTiger: [],
  themes: [],
  dailySeries: {},
  intradaySeries: {},
  chartLoading: {},
  chartError: {},
  lastQuoteSync: null,
  lastInsightSync: null,
  quoteError: null,
  insightError: null,
  quotesLoading: false,
  insightsLoading: false,
};

export const INDEX_SECIDS = ["1.000001", "0.399001", "0.399006"];

export const HOTKEYS = {
  toggleWindow: "Alt+Shift+Z",
  toggleClickThrough: "Alt+Shift+X",
};