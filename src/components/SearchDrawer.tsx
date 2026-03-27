import { useEffect, useState } from "react";
import type { StockSearchItem } from "../lib/types";
import { searchStocks } from "../services/eastmoney";

type SearchDrawerProps = {
  open: boolean;
  onClose: () => void;
  onAdd: (item: StockSearchItem) => boolean;
};

export function SearchDrawer({ open, onClose, onAdd }: SearchDrawerProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StockSearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const trimmedQuery = query.trim();
  const hasTypedEnough = trimmedQuery.length >= 2;

  useEffect(() => {
    if (open) {
      return;
    }

    setQuery("");
    setResults([]);
    setLoading(false);
    setError("");
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      return;
    }

    if (!hasTypedEnough) {
      setResults([]);
      setError("");
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");

      try {
        const response = await searchStocks(trimmedQuery);
        setResults(response);
      } catch (searchError) {
        setError(searchError instanceof Error ? searchError.message : "搜索失败");
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [hasTypedEnough, open, trimmedQuery]);

  if (!open) {
    return null;
  }

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(event) => event.stopPropagation()}>
        <div className="drawer__head">
          <div>
            <strong>添加自选</strong>
            <p>按代码、名称或拼音快速加入当前分组</p>
          </div>
          <button type="button" className="tool-btn tool-btn--ghost" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="drawer__searchbar">
          <input
            className="drawer__input"
            autoFocus
            placeholder="输入代码 / 名称 / 拼音"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query ? (
            <button
              type="button"
              className="drawer__clear"
              onClick={() => {
                setQuery("");
                setResults([]);
                setError("");
              }}
            >
              清空
            </button>
          ) : null}
        </div>

        <div className="drawer__toolbar">
          <span className="drawer__helper">支持 A 股代码、简称、拼音</span>
          <span className={`status-badge ${loading ? "status-badge--live" : ""}`}>
            {loading ? "搜索中..." : hasTypedEnough ? `${results.length} 条结果` : "至少输入 2 个字符"}
          </span>
        </div>

        {error ? <p className="inline-error">{error}</p> : null}

        {!hasTypedEnough && !error ? (
          <div className="drawer__empty">
            <strong>先输入关键词</strong>
            <p>例如 600519 / 茅台 / mtd</p>
          </div>
        ) : null}

        <div className="search-results">
          {results.map((item) => (
            <button
              key={item.secid}
              type="button"
              className="search-result"
              onClick={() => {
                const added = onAdd(item);
                if (added) {
                  setQuery("");
                  setResults([]);
                  onClose();
                } else {
                  setError("当前分组已存在该股票");
                }
              }}
            >
              <div className="search-result__main">
                <div className="search-result__title">
                  <strong>{item.name}</strong>
                  <span className="search-result__symbol">{item.symbol}</span>
                </div>
                <div className="search-result__meta">
                  <span className="search-result__tag">{item.marketName}</span>
                  {item.pinyin ? <span className="search-result__hint">{item.pinyin.toUpperCase()}</span> : null}
                </div>
              </div>
              <span className="search-result__action">加入自选</span>
            </button>
          ))}

          {!loading && hasTypedEnough && results.length === 0 && !error ? (
            <div className="drawer__empty drawer__empty--results">
              <strong>没有搜到匹配结果</strong>
              <p>换个代码、简称或拼音再试一次</p>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
