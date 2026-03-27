import { useEffect, useState } from "react";
import { GroupDialog, type GroupDialogState } from "./components/GroupDialog";
import { HeaderBar } from "./components/HeaderBar";
import { SearchDrawer } from "./components/SearchDrawer";
import { StockChartPanel } from "./components/StockChartPanel";
import { HOTKEYS } from "./lib/constants";
import {
  classForChange,
  formatAmountCompact,
  formatCurrency,
  formatPercent,
} from "./lib/format";
import {
  bootstrapDesktopShell,
  isTauriEnvironment,
  requestAppQuit,
  startWindowDrag,
  syncDesktopShell,
} from "./lib/tauri";
import type {
  AppSettings,
  ChartPeriod,
  DragonTigerItem,
  LimitUpItem,
  MarketSnapshot,
  QuoteSnapshot,
  ThemeInsight,
  WatchlistGroup,
  WatchlistItem,
  WatchlistSortMode,
} from "./lib/types";
import {
  getDailyKline,
  getInsightBundle,
  getIntradayTrend,
  getMarketOverview,
  getWatchlistQuotes,
} from "./services/eastmoney";
import { useAppStore } from "./store/useAppStore";

async function refreshQuotesNow() {
  const state = useAppStore.getState();
  const trackedSecids = [...new Set(state.watchlist.items.map((item) => item.secid))];

  state.actions.setQuotesLoading(true);
  state.actions.setQuoteError(null);

  try {
    const [quotes, indexes] = await Promise.all([
      getWatchlistQuotes(trackedSecids),
      getMarketOverview(),
    ]);

    state.actions.upsertQuotes(quotes);
    state.actions.setIndexes(indexes);
    state.actions.markQuoteSync();
  } catch (error) {
    state.actions.setQuoteError(error instanceof Error ? error.message : "报价刷新失败");
  } finally {
    state.actions.setQuotesLoading(false);
  }
}

async function refreshInsightsNow() {
  const state = useAppStore.getState();
  state.actions.setInsightsLoading(true);
  state.actions.setInsightError(null);

  try {
    const bundle = await getInsightBundle();
    state.actions.setInsights(bundle);
    state.actions.markInsightSync();
  } catch (error) {
    state.actions.setInsightError(error instanceof Error ? error.message : "情报刷新失败");
  } finally {
    state.actions.setInsightsLoading(false);
  }
}

function getSignalLabel(quote?: QuoteSnapshot) {
  if (!quote) {
    return null;
  }

  if (quote.changePercent >= 9.5) {
    return { label: "冲板", tone: "signal--hot" };
  }
  if (quote.speed >= 1) {
    return { label: "拉升", tone: "signal--lift" };
  }
  if (quote.turnover >= 5 && quote.amount >= 5_0000_0000) {
    return { label: "放量", tone: "signal--watch" };
  }
  return null;
}

function shouldStartWindowDrag(target: EventTarget | null) {
  const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  return !!element && !element.closest('button, input, select, textarea, a, [role="button"], [data-no-drag="true"]');
}

function sortWatchlistItems(
  items: WatchlistItem[],
  sortMode: WatchlistSortMode,
  quotes: Record<string, QuoteSnapshot>,
) {
  const copied = [...items];
  if (sortMode === "manual") {
    return copied.sort((left, right) => left.order - right.order);
  }
  if (sortMode === "change") {
    return copied.sort(
      (left, right) =>
        (quotes[right.secid]?.changePercent ?? -999) -
        (quotes[left.secid]?.changePercent ?? -999),
    );
  }
  return copied.sort(
    (left, right) => (quotes[right.secid]?.amount ?? 0) - (quotes[left.secid]?.amount ?? 0),
  );
}

function chartCacheKey(secid: string, period: ChartPeriod) {
  return `${secid}:${period}`;
}

async function ensureChartData(secid: string, period: ChartPeriod, force = false) {
  const state = useAppStore.getState();
  const key = chartCacheKey(secid, period);
  const hasData =
    period === "day"
      ? (state.market.dailySeries[secid]?.length ?? 0) > 0
      : (state.market.intradaySeries[secid]?.points.length ?? 0) > 0;

  if ((!force && hasData) || state.market.chartLoading[key]) {
    return;
  }

  state.actions.setChartLoading(key, true);
  state.actions.setChartError(key, null);

  try {
    if (period === "day") {
      const bars = await getDailyKline(secid);
      state.actions.setDailySeries(secid, bars);
    } else {
      const series = await getIntradayTrend(secid);
      state.actions.setIntradaySeries(secid, series);
    }
  } catch (error) {
    state.actions.setChartError(
      key,
      error instanceof Error ? error.message : period === "day" ? "日K加载失败" : "分时加载失败",
    );
  } finally {
    state.actions.setChartLoading(key, false);
  }
}

type WatchlistPanelProps = {
  groups: WatchlistGroup[];
  activeGroupId: string;
  activeItems: WatchlistItem[];
  sortMode: WatchlistSortMode;
  market: MarketSnapshot;
  compactRows: boolean;
  expandedItemId: string | null;
  onSetActiveGroup: (groupId: string) => void;
  onCreateGroup: () => void;
  onRenameGroup: () => void;
  onDeleteGroup: () => void;
  onSetSortMode: (mode: WatchlistSortMode) => void;
  onToggleExpanded: (id: string | null) => void;
  onMoveItem: (id: string, direction: "up" | "down") => void;
  onRemoveItem: (id: string) => void;
  onOpenSearch: () => void;
};

function WatchlistPanel({
  groups,
  activeGroupId,
  activeItems,
  sortMode,
  market,
  compactRows,
  expandedItemId,
  onSetActiveGroup,
  onCreateGroup,
  onRenameGroup,
  onDeleteGroup,
  onSetSortMode,
  onToggleExpanded,
  onMoveItem,
  onRemoveItem,
  onOpenSearch,
}: WatchlistPanelProps) {
  const activeGroup = groups.find((group) => group.id === activeGroupId) ?? groups[0];
  const chartPeriod = useAppStore((state) => state.ui.activeChartPeriod);
  const chartActions = useAppStore((state) => state.actions);
  const upCount = activeItems.filter((item) => (market.quotes[item.secid]?.changePercent ?? 0) > 0).length;
  const downCount = activeItems.filter((item) => (market.quotes[item.secid]?.changePercent ?? 0) < 0).length;
  const signalCount = activeItems.filter((item) => getSignalLabel(market.quotes[item.secid])).length;

  return (
    <section className="panel panel--watchlist">
      <div className="section-head">
        <div>
          <strong>{activeGroup?.name ?? "自选"}</strong>
          <p>
            {activeItems.length} 只 | 上涨 {upCount} | 下跌 {downCount} | 异动 {signalCount}
          </p>
        </div>
        <button type="button" className="tool-btn tool-btn--ghost" onClick={onOpenSearch}>
          加股
        </button>
      </div>

      <div className="group-strip">
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            className={`group-pill ${group.id === activeGroupId ? "group-pill--active" : ""}`}
            onClick={() => onSetActiveGroup(group.id)}
          >
            {group.name}
          </button>
        ))}
        <button type="button" className="group-pill group-pill--ghost" onClick={onCreateGroup}>
          + 分组
        </button>
      </div>

      <div className="watch-toolbar">
        <div className="segmented">
          {([
            ["manual", "自选"],
            ["change", "涨幅"],
            ["amount", "成交额"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`segmented__item ${sortMode === value ? "segmented__item--active" : ""}`}
              onClick={() => onSetSortMode(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="watch-toolbar__actions">
          <button type="button" className="mini-btn" onClick={onRenameGroup}>
            改名
          </button>
          <button
            type="button"
            className="mini-btn mini-btn--danger"
            onClick={onDeleteGroup}
            disabled={groups.length === 1}
          >
            删组
          </button>
        </div>
      </div>

      {market.quoteError ? <p className="inline-error">{market.quoteError}</p> : null}

      <div className={`watchlist ${compactRows ? "watchlist--compact" : ""}`}>
        {activeItems.map((item) => {
          const quote = market.quotes[item.secid];
          const signal = getSignalLabel(quote);
          const isExpanded = expandedItemId === item.id;

          return (
            <article key={item.id} className={`ticker-card ${isExpanded ? "ticker-card--open" : ""}`}>
              <div
                className="ticker-card__line"
                data-no-drag="true"
                onClick={() => onToggleExpanded(isExpanded ? null : item.id)}
              >
                <div className="ticker-card__left">
                  <strong>{quote?.name ?? item.name}</strong>
                  <span>
                    {item.symbol}
                    {quote?.sector ? ` / ${quote.sector}` : " / --"}
                  </span>
                </div>

                <div className="ticker-card__mid">
                  {signal ? <span className={`signal ${signal.tone}`}>{signal.label}</span> : null}
                </div>

                <div className="ticker-card__right">
                  <strong className={`ticker-card__price ${classForChange(quote?.changePercent ?? 0)}`}>
                    {quote ? quote.price.toFixed(2) : "--"}
                  </strong>
                  <span className={`ticker-card__change ${classForChange(quote?.changePercent ?? 0)}`}>
                    {quote ? formatPercent(quote.changePercent) : "--"}
                  </span>
                </div>
              </div>

              {isExpanded ? (
                <div className="ticker-card__extra">
                  <div className="detail-grid detail-grid--headline">
                    <div>
                      <span>成交额</span>
                      <strong>{quote ? formatAmountCompact(quote.amount) : "--"}</strong>
                    </div>
                    <div>
                      <span>换手</span>
                      <strong>{quote ? `${quote.turnover.toFixed(2)}%` : "--"}</strong>
                    </div>
                    <div>
                      <span>振幅</span>
                      <strong>{quote ? `${quote.amplitude.toFixed(2)}%` : "--"}</strong>
                    </div>
                    <div>
                      <span>速度</span>
                      <strong>{quote ? `${quote.speed.toFixed(2)}%` : "--"}</strong>
                    </div>
                  </div>

                  <div className="detail-grid detail-grid--secondary">
                    <div>
                      <span>开 / 昨</span>
                      <strong>{quote ? `${quote.open.toFixed(2)} / ${quote.preClose.toFixed(2)}` : "--"}</strong>
                    </div>
                    <div>
                      <span>高 / 低</span>
                      <strong>{quote ? `${quote.high.toFixed(2)} / ${quote.low.toFixed(2)}` : "--"}</strong>
                    </div>
                  </div>

                  <StockChartPanel
                    period={chartPeriod}
                    dailyBars={market.dailySeries[item.secid] ?? []}
                    intradaySeries={market.intradaySeries[item.secid] ?? null}
                    loading={market.chartLoading[chartCacheKey(item.secid, chartPeriod)] ?? false}
                    error={market.chartError[chartCacheKey(item.secid, chartPeriod)] ?? null}
                    onPeriodChange={(period) => {
                      chartActions.setChartPeriod(period);
                      void ensureChartData(item.secid, period);
                    }}
                    onRetry={() => {
                      void ensureChartData(item.secid, chartPeriod, true);
                    }}
                  />

                  <div className="row-actions">
                    <button type="button" className="mini-btn" onClick={() => onMoveItem(item.id, "up")}>上移</button>
                    <button type="button" className="mini-btn" onClick={() => onMoveItem(item.id, "down")}>下移</button>
                    <button type="button" className="mini-btn mini-btn--danger" onClick={() => onRemoveItem(item.id)}>删除</button>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}

        {!market.quotesLoading && activeItems.length === 0 ? (
          <p className="empty-line">当前分组还没有股票，先加一只自选。</p>
        ) : null}
      </div>
    </section>
  );
}

type InsightsPanelProps = {
  market: MarketSnapshot;
  activeTab: "themes" | "dragonTiger" | "limitUp";
  onChangeTab: (tab: "themes" | "dragonTiger" | "limitUp") => void;
};

function InsightsPanel({ market, activeTab, onChangeTab }: InsightsPanelProps) {
  return (
    <section className="panel panel--insights">
      <div className="section-head">
        <div>
          <strong>轻情报</strong>
          <p>主线挖掘、龙虎榜、涨停聚焦收束到一屏</p>
        </div>
      </div>

      <div className="segmented segmented--full">
        {([
          ["themes", "主线"],
          ["dragonTiger", "龙虎"],
          ["limitUp", "涨停"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`segmented__item ${activeTab === value ? "segmented__item--active" : ""}`}
            onClick={() => onChangeTab(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {market.insightError ? <p className="inline-error">{market.insightError}</p> : null}
      {market.insightsLoading ? <p className="status-line">情报刷新中...</p> : null}

      <div className="insight-list">
        {activeTab === "themes"
          ? market.themes.map((theme: ThemeInsight) => (
              <article key={theme.name} className="insight-card">
                <div>
                  <strong>{theme.name}</strong>
                  <p>{theme.note}</p>
                </div>
                <div className="insight-meta">
                  <span>{theme.boardCount} 只涨停</span>
                  <span>{formatCurrency(theme.totalSealedFund)}</span>
                </div>
              </article>
            ))
          : null}

        {activeTab === "dragonTiger"
          ? market.dragonTiger.map((item: DragonTigerItem) => (
              <article key={`${item.symbol}-${item.tradeDate}`} className="insight-card">
                <div>
                  <strong>
                    {item.name} <span>{item.symbol}</span>
                  </strong>
                  <p>{item.reason}</p>
                </div>
                <div className="insight-meta">
                  <span className={classForChange(item.changePercent)}>{formatPercent(item.changePercent)}</span>
                  <span>{formatCurrency(item.netAmount)}</span>
                </div>
              </article>
            ))
          : null}

        {activeTab === "limitUp"
          ? market.limitUps.map((item: LimitUpItem) => (
              <article key={item.secid} className="insight-card">
                <div>
                  <strong>
                    {item.name} <span>{item.symbol}</span>
                  </strong>
                  <p>
                    {item.sector} / {item.streakLabel} / 首封 {item.firstBoardTime}
                  </p>
                </div>
                <div className="insight-meta">
                  <span className={classForChange(item.changePercent)}>{formatPercent(item.changePercent)}</span>
                  <span>{formatCurrency(item.sealedFund)}</span>
                </div>
              </article>
            ))
          : null}

        {!market.insightsLoading &&
        ((activeTab === "themes" && market.themes.length === 0) ||
          (activeTab === "dragonTiger" && market.dragonTiger.length === 0) ||
          (activeTab === "limitUp" && market.limitUps.length === 0)) ? (
          <p className="empty-line">当前标签暂无可展示数据</p>
        ) : null}
      </div>
    </section>
  );
}

type SettingsPanelProps = {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onOpacityChange: (value: number) => void;
  onAlwaysOnTopChange: (value: boolean) => void;
  onClickThroughChange: (value: boolean) => void;
  onAutoGhostChange: (value: boolean) => void;
  onCompactRowsChange: (value: boolean) => void;
  onQuoteRefreshChange: (value: number) => void;
  onInsightRefreshChange: (value: number) => void;
};

function SettingsPanel({
  open,
  settings,
  onClose,
  onOpacityChange,
  onAlwaysOnTopChange,
  onClickThroughChange,
  onAutoGhostChange,
  onCompactRowsChange,
  onQuoteRefreshChange,
  onInsightRefreshChange,
}: SettingsPanelProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="settings-sheet">
      <div className="settings-sheet__head">
        <strong>隐蔽参数</strong>
        <button type="button" className="tool-btn tool-btn--ghost" onClick={onClose}>
          收起
        </button>
      </div>

      <label className="field">
        <span>窗口透明度 {Math.round(settings.opacity * 100)}%</span>
        <input
          type="range"
          min="0.08"
          max="0.96"
          step="0.01"
          value={settings.opacity}
          onChange={(event) => onOpacityChange(Number(event.target.value))}
        />
      </label>

      <div className="toggle-grid">
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.alwaysOnTop}
            onChange={(event) => onAlwaysOnTopChange(event.target.checked)}
          />
          <span>始终置顶</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.autoGhostOnBlur}
            onChange={(event) => onAutoGhostChange(event.target.checked)}
          />
          <span>失焦潜伏</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.clickThrough}
            onChange={(event) => onClickThroughChange(event.target.checked)}
          />
          <span>鼠标穿透</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.compactRows}
            onChange={(event) => onCompactRowsChange(event.target.checked)}
          />
          <span>紧凑行高</span>
        </label>
      </div>

      <div className="select-grid">
        <label className="field field--select">
          <span>报价轮询</span>
          <select
            value={settings.quoteRefreshSec}
            onChange={(event) => onQuoteRefreshChange(Number(event.target.value))}
          >
            {[3, 5, 10, 15].map((value) => (
              <option key={value} value={value}>{value} 秒</option>
            ))}
          </select>
        </label>
        <label className="field field--select">
          <span>情报轮询</span>
          <select
            value={settings.insightRefreshSec}
            onChange={(event) => onInsightRefreshChange(Number(event.target.value))}
          >
            {[30, 60, 120, 180].map((value) => (
              <option key={value} value={value}>{value} 秒</option>
            ))}
          </select>
        </label>
      </div>

      <p className="hint-line">
        鼠标穿透仅在潜伏模式生效，恢复交互可按 {HOTKEYS.toggleClickThrough}。
      </p>
    </div>
  );
}

export default function App() {
  const watchlist = useAppStore((state) => state.watchlist);
  const settings = useAppStore((state) => state.settings);
  const ui = useAppStore((state) => state.ui);
  const market = useAppStore((state) => state.market);
  const actions = useAppStore((state) => state.actions);
  const [groupDialog, setGroupDialog] = useState<GroupDialogState | null>(null);

  const activeGroup = watchlist.groups.find((group) => group.id === watchlist.activeGroupId) ?? watchlist.groups[0];
  const activeItems = sortWatchlistItems(
    watchlist.items.filter((item) => item.groupId === activeGroup?.id),
    watchlist.sortMode,
    market.quotes,
  );
  const trackedSignature = watchlist.items
    .map((item) => `${item.groupId}:${item.secid}:${item.order}`)
    .join("|");
  const shellOpacity =
    ui.mode === "hidden" ? 0 : ui.mode === "ghost" ? Math.max(0.08, settings.opacity * 0.42) : settings.opacity;
  const expandedItem = watchlist.items.find((item) => item.id === ui.expandedItemId) ?? null;
  const expandedSecid = expandedItem?.secid ?? null;

  const submitGroupDialog = () => {
    if (!groupDialog) {
      return;
    }

    if (groupDialog.mode === "create") {
      const trimmed = groupDialog.name.trim();
      if (!trimmed) {
        return;
      }
      actions.addGroup(trimmed);
      setGroupDialog(null);
      return;
    }

    if (groupDialog.mode === "rename") {
      const trimmed = groupDialog.name.trim();
      if (!trimmed) {
        return;
      }
      actions.renameGroup(groupDialog.groupId, trimmed);
      setGroupDialog(null);
      return;
    }

    actions.removeGroup(groupDialog.groupId);
    setGroupDialog(null);
  };

  useEffect(() => {
    void bootstrapDesktopShell();
  }, []);

  useEffect(() => {
    if (!expandedSecid) {
      return;
    }

    void ensureChartData(expandedSecid, ui.activeChartPeriod);
  }, [expandedSecid, ui.activeChartPeriod]);

  useEffect(() => {
    void refreshQuotesNow();
    const timer = window.setInterval(() => {
      void refreshQuotesNow();
    }, settings.quoteRefreshSec * 1000);

    return () => window.clearInterval(timer);
  }, [trackedSignature, settings.quoteRefreshSec]);

  useEffect(() => {
    void refreshInsightsNow();
    const timer = window.setInterval(() => {
      void refreshInsightsNow();
    }, settings.insightRefreshSec * 1000);

    return () => window.clearInterval(timer);
  }, [settings.insightRefreshSec]);

  useEffect(() => {
    if (settings.clickThrough && (ui.mode !== "ghost" || ui.settingsOpen || ui.searchOpen || !!groupDialog)) {
      actions.setClickThrough(false);
    }
  }, [actions, groupDialog, settings.clickThrough, ui.mode, ui.searchOpen, ui.settingsOpen]);

  useEffect(() => {
    void syncDesktopShell();
  }, [
    ui.mode,
    ui.searchOpen,
    ui.settingsOpen,
    settings.opacity,
    settings.alwaysOnTop,
    settings.clickThrough,
    settings.autoGhostOnBlur,
    settings.compactRows,
  ]);

  if (ui.mode === "hidden") {
    return (
      <main className={`hidden-shell ${isTauriEnvironment() ? "hidden-shell--tauri" : ""}`}>
        {!isTauriEnvironment() ? (
          <button type="button" className="wake-btn" onClick={() => actions.setMode("focus")}>
            回到盯盘
          </button>
        ) : null}
      </main>
    );
  }

  return (
    <main
      className={`app app--${ui.mode} ${settings.compactRows ? "app--compact" : ""}`}
      style={{ ["--shell-opacity" as string]: String(shellOpacity) }}
    >
      <div
        className="shell"
        onMouseDownCapture={(event) => {
          if (event.button !== 0 || !shouldStartWindowDrag(event.target)) {
            return;
          }

          void startWindowDrag();
        }}
      >
        <HeaderBar
          indexes={market.indexes}
          quoteSyncTime={market.lastQuoteSync}
          insightSyncTime={market.lastInsightSync}
          mode={ui.mode}
          onModeChange={(mode) => actions.setMode(mode)}
          onOpenSearch={() => actions.setSearchOpen(true)}
          onToggleSettings={() => actions.setSettingsOpen(!ui.settingsOpen)}
          onRefreshQuotes={() => void refreshQuotesNow()}
          onRefreshInsights={() => void refreshInsightsNow()}
          onHide={() => {
            actions.setSearchOpen(false);
            actions.setSettingsOpen(false);
            actions.setExpandedItemId(null);
            actions.setMode("hidden");
            void syncDesktopShell();
          }}
          onQuit={() => {
            void requestAppQuit();
          }}
        />

        <WatchlistPanel
          groups={watchlist.groups}
          activeGroupId={watchlist.activeGroupId}
          activeItems={activeItems}
          sortMode={watchlist.sortMode}
          market={market}
          compactRows={settings.compactRows}
          expandedItemId={ui.expandedItemId}
          onSetActiveGroup={actions.setActiveGroup}
          onCreateGroup={() => {
            actions.setClickThrough(false);
            setGroupDialog({ mode: "create", name: "" });
          }}
          onRenameGroup={() => {
            if (!activeGroup) {
              return;
            }

            actions.setClickThrough(false);
            setGroupDialog({
              mode: "rename",
              groupId: activeGroup.id,
              name: activeGroup.name,
              originalName: activeGroup.name,
            });
          }}
          onDeleteGroup={() => {
            if (!activeGroup || watchlist.groups.length === 1) {
              return;
            }

            actions.setClickThrough(false);
            setGroupDialog({
              mode: "delete",
              groupId: activeGroup.id,
              name: activeGroup.name,
            });
          }}
          onSetSortMode={actions.setSortMode}
          onToggleExpanded={actions.setExpandedItemId}
          onMoveItem={actions.moveItem}
          onRemoveItem={actions.removeItem}
          onOpenSearch={() => actions.setSearchOpen(true)}
        />

        <InsightsPanel
          market={market}
          activeTab={ui.activeInsightTab}
          onChangeTab={actions.setInsightTab}
        />

        <footer className="footer-hint" data-no-drag="true">
          <div className="footer-hint__keys">
            <span>显隐 {HOTKEYS.toggleWindow}</span>
            <span>穿透 {HOTKEYS.toggleClickThrough}</span>
          </div>
          <span>托盘右键更多</span>
        </footer>
      </div>

      <SettingsPanel
        open={ui.settingsOpen}
        settings={settings}
        onClose={() => actions.setSettingsOpen(false)}
        onOpacityChange={actions.setOpacity}
        onAlwaysOnTopChange={actions.setAlwaysOnTop}
        onClickThroughChange={actions.setClickThrough}
        onAutoGhostChange={actions.setAutoGhostOnBlur}
        onCompactRowsChange={actions.setCompactRows}
        onQuoteRefreshChange={actions.setQuoteRefreshSec}
        onInsightRefreshChange={actions.setInsightRefreshSec}
      />

      <SearchDrawer
        open={ui.searchOpen}
        onClose={() => actions.setSearchOpen(false)}
        onAdd={(item) => {
          const added = actions.addItemToActiveGroup(item);
          if (added) {
            void refreshQuotesNow();
          }
          return added;
        }}
      />

      <GroupDialog
        state={groupDialog}
        onClose={() => setGroupDialog(null)}
        onSubmit={submitGroupDialog}
        onNameChange={(value) =>
          setGroupDialog((current) =>
            current && current.mode !== "delete"
              ? {
                  ...current,
                  name: value,
                }
              : current,
          )
        }
      />
    </main>
  );
}
