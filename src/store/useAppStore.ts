import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  DEFAULT_GROUPS,
  DEFAULT_ITEMS,
  DEFAULT_SETTINGS,
  EMPTY_MARKET_SNAPSHOT,
} from "../lib/constants";
import { clampOpacity } from "../lib/format";
import type {
  AppSettings,
  ChartPeriod,
  DragonTigerItem,
  IndexSnapshot,
  InsightTab,
  IntradaySeries,
  KlineBar,
  LimitUpItem,
  MarketSnapshot,
  QuoteSnapshot,
  StealthMode,
  ThemeInsight,
  UiState,
  WatchlistGroup,
  WatchlistItem,
  WatchlistSortMode,
  WindowBounds,
} from "../lib/types";

type PersistedShape = {
  watchlist: {
    groups: WatchlistGroup[];
    items: WatchlistItem[];
    activeGroupId: string;
    sortMode: WatchlistSortMode;
  };
  settings: AppSettings;
  ui: Pick<UiState, "activeInsightTab">;
};

type AppState = {
  watchlist: {
    groups: WatchlistGroup[];
    items: WatchlistItem[];
    activeGroupId: string;
    sortMode: WatchlistSortMode;
  };
  settings: AppSettings;
  ui: UiState;
  market: MarketSnapshot;
  actions: {
    addGroup: (name: string) => void;
    renameGroup: (groupId: string, name: string) => void;
    removeGroup: (groupId: string) => void;
    setActiveGroup: (groupId: string) => void;
    setSortMode: (sortMode: WatchlistSortMode) => void;
    addItemToActiveGroup: (item: {
      secid: string;
      symbol: string;
      name: string;
    }) => boolean;
    removeItem: (id: string) => void;
    moveItem: (id: string, direction: "up" | "down") => void;
    setExpandedItemId: (id: string | null) => void;
    setMode: (mode: StealthMode) => void;
    setSearchOpen: (open: boolean) => void;
    setSettingsOpen: (open: boolean) => void;
    setInsightTab: (tab: InsightTab) => void;
    setChartPeriod: (period: ChartPeriod) => void;
    setOpacity: (opacity: number) => void;
    setAlwaysOnTop: (value: boolean) => void;
    setClickThrough: (value: boolean) => void;
    setAutoGhostOnBlur: (value: boolean) => void;
    setCompactRows: (value: boolean) => void;
    setQuoteRefreshSec: (value: number) => void;
    setInsightRefreshSec: (value: number) => void;
    rememberWindowBounds: (bounds: WindowBounds) => void;
    setQuotesLoading: (value: boolean) => void;
    setInsightsLoading: (value: boolean) => void;
    setQuoteError: (message: string | null) => void;
    setInsightError: (message: string | null) => void;
    setChartLoading: (key: string, value: boolean) => void;
    setChartError: (key: string, message: string | null) => void;
    upsertQuotes: (quotes: QuoteSnapshot[]) => void;
    setIndexes: (indexes: IndexSnapshot[]) => void;
    setInsights: (payload: {
      limitUps: LimitUpItem[];
      dragonTiger: DragonTigerItem[];
      themes: ThemeInsight[];
    }) => void;
    setDailySeries: (secid: string, bars: KlineBar[]) => void;
    setIntradaySeries: (secid: string, series: IntradaySeries) => void;
    markQuoteSync: () => void;
    markInsightSync: () => void;
  };
};

function createInitialUi(): UiState {
  return {
    mode: "focus",
    searchOpen: false,
    settingsOpen: false,
    activeInsightTab: "themes",
    activeChartPeriod: "day",
    expandedItemId: null,
  };
}

function nextOrder(items: WatchlistItem[], groupId: string) {
  const current = items
    .filter((item) => item.groupId === groupId)
    .map((item) => item.order);
  return current.length === 0 ? 0 : Math.max(...current) + 1;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      watchlist: {
        groups: DEFAULT_GROUPS,
        items: DEFAULT_ITEMS,
        activeGroupId: DEFAULT_GROUPS[0].id,
        sortMode: "manual",
      },
      settings: DEFAULT_SETTINGS,
      ui: createInitialUi(),
      market: EMPTY_MARKET_SNAPSHOT,
      actions: {
        addGroup: (name) =>
          set((state) => {
            const trimmed = name.trim();
            if (!trimmed) {
              return state;
            }

            const safeBase = trimmed
              .toLowerCase()
              .replace(/\s+/g, "-")
              .replace(/[^a-z0-9-\u4e00-\u9fa5]/g, "")
              .slice(0, 24);
            const id = `${safeBase || "group"}-${Date.now()}`;

            return {
              watchlist: {
                ...state.watchlist,
                groups: [
                  ...state.watchlist.groups,
                  { id, name: trimmed, createdAt: new Date().toISOString() },
                ],
                activeGroupId: id,
              },
            };
          }),
        renameGroup: (groupId, name) =>
          set((state) => ({
            watchlist: {
              ...state.watchlist,
              groups: state.watchlist.groups.map((group) =>
                group.id === groupId ? { ...group, name: name.trim() || group.name } : group,
              ),
            },
          })),
        removeGroup: (groupId) =>
          set((state) => {
            if (state.watchlist.groups.length === 1) {
              return state;
            }

            const fallbackGroupId =
              state.watchlist.groups.find((group) => group.id !== groupId)?.id ??
              state.watchlist.activeGroupId;

            return {
              watchlist: {
                ...state.watchlist,
                groups: state.watchlist.groups.filter((group) => group.id !== groupId),
                items: state.watchlist.items.filter((item) => item.groupId !== groupId),
                activeGroupId:
                  state.watchlist.activeGroupId === groupId
                    ? fallbackGroupId
                    : state.watchlist.activeGroupId,
              },
            };
          }),
        setActiveGroup: (groupId) =>
          set((state) => ({
            watchlist: { ...state.watchlist, activeGroupId: groupId },
          })),
        setSortMode: (sortMode) =>
          set((state) => ({
            watchlist: { ...state.watchlist, sortMode },
          })),
        addItemToActiveGroup: (item) => {
          const state = get();
          const exists = state.watchlist.items.some(
            (entry) =>
              entry.groupId === state.watchlist.activeGroupId && entry.secid === item.secid,
          );

          if (exists) {
            return false;
          }

          set((current) => ({
            watchlist: {
              ...current.watchlist,
              items: [
                ...current.watchlist.items,
                {
                  id: `${current.watchlist.activeGroupId}-${item.symbol}`,
                  secid: item.secid,
                  symbol: item.symbol,
                  name: item.name,
                  groupId: current.watchlist.activeGroupId,
                  order: nextOrder(current.watchlist.items, current.watchlist.activeGroupId),
                  addedAt: new Date().toISOString(),
                },
              ],
            },
          }));

          return true;
        },
        removeItem: (id) =>
          set((state) => ({
            watchlist: {
              ...state.watchlist,
              items: state.watchlist.items.filter((item) => item.id !== id),
            },
            ui: {
              ...state.ui,
              expandedItemId: state.ui.expandedItemId === id ? null : state.ui.expandedItemId,
            },
          })),
        moveItem: (id, direction) =>
          set((state) => {
            const currentItem = state.watchlist.items.find((item) => item.id === id);
            if (!currentItem) {
              return state;
            }

            const groupItems = state.watchlist.items
              .filter((item) => item.groupId === currentItem.groupId)
              .sort((left, right) => left.order - right.order);
            const currentIndex = groupItems.findIndex((item) => item.id === id);
            const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;

            if (currentIndex < 0 || targetIndex < 0 || targetIndex >= groupItems.length) {
              return state;
            }

            const reordered = [...groupItems];
            [reordered[currentIndex], reordered[targetIndex]] = [
              reordered[targetIndex],
              reordered[currentIndex],
            ];

            const orderMap = new Map(reordered.map((item, index) => [item.id, index]));
            return {
              watchlist: {
                ...state.watchlist,
                items: state.watchlist.items.map((item) =>
                  orderMap.has(item.id) ? { ...item, order: orderMap.get(item.id)! } : item,
                ),
              },
            };
          }),
        setExpandedItemId: (id) =>
          set((state) => ({
            ui: {
              ...state.ui,
              expandedItemId: id,
              activeChartPeriod: id ? "day" : state.ui.activeChartPeriod,
            },
          })),
        setMode: (mode) =>
          set((state) => ({
            ui: { ...state.ui, mode },
          })),
        setSearchOpen: (open) =>
          set((state) => ({
            ui: { ...state.ui, searchOpen: open },
            settings: {
              ...state.settings,
              clickThrough: open ? false : state.settings.clickThrough,
            },
          })),
        setSettingsOpen: (open) =>
          set((state) => ({
            ui: { ...state.ui, settingsOpen: open },
            settings: {
              ...state.settings,
              clickThrough: open ? false : state.settings.clickThrough,
            },
          })),
        setInsightTab: (tab) =>
          set((state) => ({
            ui: { ...state.ui, activeInsightTab: tab },
          })),
        setChartPeriod: (period) =>
          set((state) => ({
            ui: { ...state.ui, activeChartPeriod: period },
          })),
        setOpacity: (opacity) =>
          set((state) => ({
            settings: { ...state.settings, opacity: clampOpacity(opacity) },
          })),
        setAlwaysOnTop: (value) =>
          set((state) => ({
            settings: { ...state.settings, alwaysOnTop: value },
          })),
        setClickThrough: (value) =>
          set((state) => ({
            settings: { ...state.settings, clickThrough: value },
          })),
        setAutoGhostOnBlur: (value) =>
          set((state) => ({
            settings: { ...state.settings, autoGhostOnBlur: value },
          })),
        setCompactRows: (value) =>
          set((state) => ({
            settings: { ...state.settings, compactRows: value },
          })),
        setQuoteRefreshSec: (value) =>
          set((state) => ({
            settings: { ...state.settings, quoteRefreshSec: value },
          })),
        setInsightRefreshSec: (value) =>
          set((state) => ({
            settings: { ...state.settings, insightRefreshSec: value },
          })),
        rememberWindowBounds: (bounds) =>
          set((state) => ({
            settings: { ...state.settings, windowBounds: bounds },
          })),
        setQuotesLoading: (value) =>
          set((state) => ({
            market: { ...state.market, quotesLoading: value },
          })),
        setInsightsLoading: (value) =>
          set((state) => ({
            market: { ...state.market, insightsLoading: value },
          })),
        setQuoteError: (message) =>
          set((state) => ({
            market: { ...state.market, quoteError: message },
          })),
        setInsightError: (message) =>
          set((state) => ({
            market: { ...state.market, insightError: message },
          })),
        setChartLoading: (key, value) =>
          set((state) => ({
            market: {
              ...state.market,
              chartLoading: {
                ...state.market.chartLoading,
                [key]: value,
              },
            },
          })),
        setChartError: (key, message) =>
          set((state) => ({
            market: {
              ...state.market,
              chartError: {
                ...state.market.chartError,
                [key]: message,
              },
            },
          })),
        upsertQuotes: (quotes) =>
          set((state) => ({
            market: {
              ...state.market,
              quotes: quotes.reduce<Record<string, QuoteSnapshot>>((accumulator, quote) => {
                accumulator[quote.secid] = quote;
                return accumulator;
              }, { ...state.market.quotes }),
            },
          })),
        setIndexes: (indexes) =>
          set((state) => ({
            market: { ...state.market, indexes },
          })),
        setInsights: (payload) =>
          set((state) => ({
            market: {
              ...state.market,
              limitUps: payload.limitUps,
              dragonTiger: payload.dragonTiger,
              themes: payload.themes,
            },
          })),
        setDailySeries: (secid, bars) =>
          set((state) => ({
            market: {
              ...state.market,
              dailySeries: {
                ...state.market.dailySeries,
                [secid]: bars,
              },
            },
          })),
        setIntradaySeries: (secid, series) =>
          set((state) => ({
            market: {
              ...state.market,
              intradaySeries: {
                ...state.market.intradaySeries,
                [secid]: series,
              },
            },
          })),
        markQuoteSync: () =>
          set((state) => ({
            market: {
              ...state.market,
              lastQuoteSync: new Date().toISOString(),
            },
          })),
        markInsightSync: () =>
          set((state) => ({
            market: {
              ...state.market,
              lastInsightSync: new Date().toISOString(),
            },
          })),
      },
    }),
    {
      name: "stealth-ticker-store",
      storage: createJSONStorage(() => localStorage),
      partialize: (state): PersistedShape => ({
        watchlist: state.watchlist,
        settings: {
          ...state.settings,
          clickThrough: false,
        },
        ui: { activeInsightTab: state.ui.activeInsightTab },
      }),
      merge: (persistedState, currentState) => {
        const typedState = persistedState as PersistedShape | undefined;
        if (!typedState) {
          return currentState;
        }

        return {
          ...currentState,
          watchlist: typedState.watchlist ?? currentState.watchlist,
          settings: {
            ...currentState.settings,
            ...(typedState.settings ?? currentState.settings),
            clickThrough: false,
          },
          ui: {
            ...currentState.ui,
            activeInsightTab: typedState.ui?.activeInsightTab ?? currentState.ui.activeInsightTab,
          },
        };
      },
    },
  ),
);