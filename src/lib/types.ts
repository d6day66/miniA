export type StealthMode = "focus" | "ghost" | "hidden";
export type WatchlistSortMode = "manual" | "change" | "amount";
export type InsightTab = "themes" | "dragonTiger" | "limitUp";
export type ChartPeriod = "day" | "intraday";

export interface StockSearchItem {
  secid: string;
  symbol: string;
  name: string;
  marketName: string;
  marketCode: string;
  pinyin: string;
}

export interface WatchlistItem {
  id: string;
  secid: string;
  symbol: string;
  name: string;
  groupId: string;
  order: number;
  addedAt: string;
}

export interface WatchlistGroup {
  id: string;
  name: string;
  createdAt: string;
}

export interface QuoteSnapshot {
  secid: string;
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  change: number;
  amount: number;
  turnover: number;
  amplitude: number;
  speed: number;
  volume: number;
  high: number;
  low: number;
  open: number;
  preClose: number;
  sector: string;
  pe: number;
}

export interface KlineBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  amount: number;
  amplitude: number;
  changePercent: number;
  change: number;
  turnover: number;
}

export interface IntradayPoint {
  time: string;
  price: number;
  avgPrice: number;
  open: number;
  high: number;
  low: number;
  volume: number;
  amount: number;
}

export interface IntradaySeries {
  preClose: number;
  points: IntradayPoint[];
}

export interface IndexSnapshot {
  secid: string;
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
}

export interface LimitUpItem {
  secid: string;
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  amount: number;
  turnover: number;
  sector: string;
  boardCount: number;
  streakLabel: string;
  firstBoardTime: string;
  lastBoardTime: string;
  openBoardCount: number;
  sealedFund: number;
}

export interface DragonTigerItem {
  secid: string;
  symbol: string;
  name: string;
  tradeDate: string;
  closePrice: number;
  changePercent: number;
  netAmount: number;
  buyAmount: number;
  sellAmount: number;
  reason: string;
}

export interface ThemeInsight {
  name: string;
  boardCount: number;
  totalSealedFund: number;
  strengthScore: number;
  leaders: string[];
  note: string;
}

export interface MarketSnapshot {
  quotes: Record<string, QuoteSnapshot>;
  indexes: IndexSnapshot[];
  limitUps: LimitUpItem[];
  dragonTiger: DragonTigerItem[];
  themes: ThemeInsight[];
  dailySeries: Record<string, KlineBar[]>;
  intradaySeries: Record<string, IntradaySeries>;
  chartLoading: Record<string, boolean>;
  chartError: Record<string, string | null>;
  lastQuoteSync: string | null;
  lastInsightSync: string | null;
  quoteError: string | null;
  insightError: string | null;
  quotesLoading: boolean;
  insightsLoading: boolean;
}

export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AppSettings {
  opacity: number;
  alwaysOnTop: boolean;
  clickThrough: boolean;
  autoGhostOnBlur: boolean;
  compactRows: boolean;
  quoteRefreshSec: number;
  insightRefreshSec: number;
  windowBounds: WindowBounds | null;
}

export interface UiState {
  mode: StealthMode;
  searchOpen: boolean;
  settingsOpen: boolean;
  activeInsightTab: InsightTab;
  activeChartPeriod: ChartPeriod;
  expandedItemId: string | null;
}