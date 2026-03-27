import { HOTKEYS } from "../lib/constants";
import { classForChange, formatClockLabel, formatPercent } from "../lib/format";
import type { IndexSnapshot, StealthMode } from "../lib/types";

type HeaderBarProps = {
  indexes: IndexSnapshot[];
  quoteSyncTime: string | null;
  insightSyncTime: string | null;
  mode: StealthMode;
  onModeChange: (mode: StealthMode) => void;
  onOpenSearch: () => void;
  onToggleSettings: () => void;
  onRefreshQuotes: () => void;
  onRefreshInsights: () => void;
  onHide: () => void;
  onQuit: () => void;
};

export function HeaderBar({
  indexes,
  quoteSyncTime,
  insightSyncTime,
  mode,
  onModeChange,
  onOpenSearch,
  onToggleSettings,
  onRefreshQuotes,
  onRefreshInsights,
  onHide,
  onQuit,
}: HeaderBarProps) {
  return (
    <header className="header">
      <div className="drag-handle" data-tauri-drag-region title="拖动窗口">
        <span className="drag-handle__dots" />
        <span className="drag-handle__label">拖移窗口</span>
      </div>

      <div className="header__top">
        <div className="brand">
          <span className="brand__dot" />
          <div>
            <strong>偷看盘</strong>
            <p>老板键 {HOTKEYS.toggleWindow}</p>
          </div>
        </div>

        <div className="header__actions">
          <button type="button" className="tool-btn" onClick={onOpenSearch}>
            加股
          </button>
          <button type="button" className="tool-btn" onClick={onRefreshQuotes}>
            刷价
          </button>
          <button type="button" className="tool-btn" onClick={onRefreshInsights}>
            刷情
          </button>
          <button type="button" className="tool-btn" onClick={onToggleSettings}>
            参数
          </button>
          <button type="button" className="tool-btn tool-btn--ghost" onClick={onHide}>
            隐窗
          </button>
          <button type="button" className="tool-btn tool-btn--danger" onClick={onQuit}>
            退出
          </button>
        </div>
      </div>

      <div className="mode-switches">
        {([
          ["focus", "盯盘"],
          ["ghost", "潜伏"],
          ["hidden", "隐身"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`mode-pill ${mode === value ? "mode-pill--active" : ""}`}
            onClick={() => onModeChange(value)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="sync-strip">
        <span>报价 {formatClockLabel(quoteSyncTime)}</span>
        <span>情报 {formatClockLabel(insightSyncTime)}</span>
      </div>

      <div className="index-grid">
        {indexes.map((index) => (
          <article key={index.secid} className="index-chip">
            <span className="index-chip__name">{index.name}</span>
            <strong className={`index-chip__price ${classForChange(index.changePercent)}`}>
              {index.price.toFixed(2)}
            </strong>
            <span className={`index-chip__change ${classForChange(index.changePercent)}`}>
              {formatPercent(index.changePercent)}
            </span>
          </article>
        ))}
      </div>
    </header>
  );
}
