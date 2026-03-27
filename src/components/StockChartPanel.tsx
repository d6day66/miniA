import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatAmountCompact, formatPercent } from "../lib/format";
import type { ChartPeriod, IntradaySeries, KlineBar } from "../lib/types";

const INLINE_CHART = {
  width: 360,
  height: 312,
  plotLeft: 46,
  plotRight: 14,
  priceTop: 20,
  priceHeight: 176,
  volumeTop: 214,
  volumeHeight: 56,
  labelY: 296,
};

const MODAL_CHART = {
  width: 960,
  height: 540,
  plotLeft: 60,
  plotRight: 22,
  priceTop: 28,
  priceHeight: 316,
  volumeTop: 368,
  volumeHeight: 104,
  labelY: 514,
};

type ChartMetrics = typeof INLINE_CHART;

type StockChartPanelProps = {
  period: ChartPeriod;
  dailyBars: KlineBar[];
  intradaySeries: IntradaySeries | null;
  loading: boolean;
  error: string | null;
  onPeriodChange: (period: ChartPeriod) => void;
  onRetry: () => void;
};

type ReadoutItem = {
  label: string;
  value: string;
};

function createMovingAverage(bars: KlineBar[], windowSize: number) {
  return bars.map((_, index) => {
    if (index + 1 < windowSize) {
      return null;
    }

    let total = 0;
    for (let cursor = index + 1 - windowSize; cursor <= index; cursor += 1) {
      total += bars[cursor].close;
    }
    return total / windowSize;
  });
}

function clampIndex(index: number, length: number) {
  return Math.min(Math.max(index, 0), Math.max(0, length - 1));
}

function chartX(index: number, length: number, metrics: ChartMetrics) {
  const plotWidth = metrics.width - metrics.plotLeft - metrics.plotRight;
  if (length <= 1) {
    return metrics.plotLeft + plotWidth / 2;
  }
  return metrics.plotLeft + (plotWidth * index) / (length - 1);
}

function formatDayLabel(value: string) {
  return value.slice(5).replace("-", "/");
}

function formatMinuteLabel(value: string) {
  return value.slice(11, 16);
}

function createReadout(label: string, value: string): ReadoutItem {
  return { label, value };
}

function buildReadoutItems(
  period: ChartPeriod,
  activeIndex: number | null,
  dailyBars: KlineBar[],
  intradaySeries: IntradaySeries | null,
  dailyMa5: Array<number | null>,
  dailyMa10: Array<number | null>,
  dailyMa20: Array<number | null>,
) {
  const activeDailyBar = period === "day" && activeIndex !== null ? dailyBars[activeIndex] : null;
  const activeIntradayPoint =
    period === "intraday" && intradaySeries && activeIndex !== null ? intradaySeries.points[activeIndex] : null;

  if (activeDailyBar && activeIndex !== null) {
    return [
      createReadout("日期", activeDailyBar.time),
      createReadout(
        "开高低收",
        `${activeDailyBar.open.toFixed(2)} / ${activeDailyBar.high.toFixed(2)} / ${activeDailyBar.low.toFixed(2)} / ${activeDailyBar.close.toFixed(2)}`,
      ),
      createReadout("涨跌幅", formatPercent(activeDailyBar.changePercent)),
      createReadout("成交量", formatAmountCompact(activeDailyBar.volume)),
      createReadout("成交额", formatAmountCompact(activeDailyBar.amount)),
      createReadout(
        "均线",
        `MA5 ${dailyMa5[activeIndex]?.toFixed(2) ?? "--"}  MA10 ${dailyMa10[activeIndex]?.toFixed(2) ?? "--"}  MA20 ${dailyMa20[activeIndex]?.toFixed(2) ?? "--"}`,
      ),
    ];
  }

  if (activeIntradayPoint && intradaySeries) {
    return [
      createReadout("时间", formatMinuteLabel(activeIntradayPoint.time)),
      createReadout("现价", activeIntradayPoint.price.toFixed(2)),
      createReadout("均价", activeIntradayPoint.avgPrice.toFixed(2)),
      createReadout(
        "涨跌幅",
        formatPercent(((activeIntradayPoint.price - intradaySeries.preClose) / intradaySeries.preClose) * 100),
      ),
      createReadout("成交量", formatAmountCompact(activeIntradayPoint.volume)),
      createReadout("成交额", formatAmountCompact(activeIntradayPoint.amount)),
    ];
  }

  return [] as ReadoutItem[];
}

function buildAxisTicks(min: number, max: number, count = 4) {
  return Array.from({ length: count }, (_, index) => {
    const ratio = count === 1 ? 0 : index / (count - 1);
    return max - (max - min) * ratio;
  });
}

function renderAxisGuides(
  values: number[],
  mapPriceY: (value: number) => number,
  metrics: ChartMetrics,
  formatter: (value: number) => string,
  side: "left" | "right" = "left",
) {
  return values.map((value, index) => {
    const y = mapPriceY(value);
    return (
      <g key={`${side}-${index}`}>
        <line x1={metrics.plotLeft} y1={y} x2={metrics.width - metrics.plotRight} y2={y} className="chart-grid" />
        <text
          x={side === "left" ? metrics.plotLeft - 6 : metrics.width - metrics.plotRight + 6}
          y={y + 3}
          textAnchor={side === "left" ? "end" : "start"}
          className="chart-axis-text"
        >
          {formatter(value)}
        </text>
      </g>
    );
  });
}

function renderDailyChart(
  bars: KlineBar[],
  activeIndex: number | null,
  dailyMa5: Array<number | null>,
  dailyMa10: Array<number | null>,
  dailyMa20: Array<number | null>,
  metrics: ChartMetrics,
) {
  const maValues = [...dailyMa5, ...dailyMa10, ...dailyMa20].filter((value): value is number => value !== null);
  const priceMin = Math.min(...bars.map((bar) => bar.low), ...(maValues.length ? maValues : [bars[0].low]));
  const priceMax = Math.max(...bars.map((bar) => bar.high), ...(maValues.length ? maValues : [bars[0].high]));
  const paddedMin = priceMin * 0.994;
  const paddedMax = priceMax * 1.006;
  const volumeMax = Math.max(...bars.map((bar) => bar.volume), 1);
  const priceRange = Math.max(paddedMax - paddedMin, 0.01);
  const candleWidth = Math.max(4, ((metrics.width - metrics.plotLeft - metrics.plotRight) / Math.max(bars.length, 1)) * 0.58);

  const mapPriceY = (value: number) => metrics.priceTop + ((paddedMax - value) / priceRange) * metrics.priceHeight;
  const mapVolumeY = (value: number) => metrics.volumeTop + metrics.volumeHeight - (value / volumeMax) * metrics.volumeHeight;
  const axisValues = buildAxisTicks(paddedMin, paddedMax, 4);

  return (
    <svg viewBox={`0 0 ${metrics.width} ${metrics.height}`} className="chart-panel__svg" aria-label="Daily K chart">
      {renderAxisGuides(axisValues, mapPriceY, metrics, (value) => value.toFixed(2), "left")}
      <line x1={metrics.plotLeft} y1={metrics.volumeTop + metrics.volumeHeight} x2={metrics.width - metrics.plotRight} y2={metrics.volumeTop + metrics.volumeHeight} className="chart-axis" />

      {bars.map((bar, index) => {
        const x = chartX(index, bars.length, metrics);
        const openY = mapPriceY(bar.open);
        const closeY = mapPriceY(bar.close);
        const highY = mapPriceY(bar.high);
        const lowY = mapPriceY(bar.low);
        const candleTop = Math.min(openY, closeY);
        const candleHeight = Math.max(1.5, Math.abs(closeY - openY));
        const volumeY = mapVolumeY(bar.volume);
        const toneClass = bar.close >= bar.open ? "chart-candle--up" : "chart-candle--down";

        return (
          <g key={bar.time}>
            <line x1={x} y1={highY} x2={x} y2={lowY} className={`chart-wick ${toneClass}`} />
            <rect
              x={x - candleWidth / 2}
              y={candleTop}
              width={candleWidth}
              height={candleHeight}
              rx="1.6"
              className={`chart-candle ${toneClass}`}
            />
            <rect
              x={x - candleWidth / 2}
              y={volumeY}
              width={candleWidth}
              height={Math.max(1, metrics.volumeTop + metrics.volumeHeight - volumeY)}
              rx="1.1"
              className={`chart-volume ${toneClass}`}
            />
          </g>
        );
      })}

      {[dailyMa5, dailyMa10, dailyMa20].map((series, seriesIndex) => {
        const points = series
          .map((value, index) => (value === null ? null : `${chartX(index, bars.length, metrics)},${mapPriceY(value)}`))
          .filter((value): value is string => !!value)
          .join(" ");
        if (!points) {
          return null;
        }
        return <polyline key={seriesIndex} points={points} className={`chart-ma chart-ma--${seriesIndex + 1}`} />;
      })}

      {activeIndex !== null ? (
        <line
          x1={chartX(activeIndex, bars.length, metrics)}
          y1={metrics.priceTop}
          x2={chartX(activeIndex, bars.length, metrics)}
          y2={metrics.volumeTop + metrics.volumeHeight}
          className="chart-crosshair"
        />
      ) : null}

      <text x={metrics.plotLeft} y={metrics.labelY} className="chart-label">{formatDayLabel(bars[0].time)}</text>
      <text x={metrics.width / 2} y={metrics.labelY} textAnchor="middle" className="chart-label">
        {formatDayLabel(bars[Math.floor(bars.length / 2)].time)}
      </text>
      <text x={metrics.width - metrics.plotRight} y={metrics.labelY} textAnchor="end" className="chart-label">
        {formatDayLabel(bars[bars.length - 1].time)}
      </text>
    </svg>
  );
}

function renderIntradayChart(
  intradaySeries: IntradaySeries,
  activeIndex: number | null,
  metrics: ChartMetrics,
) {
  const points = intradaySeries.points;
  const preClose = intradaySeries.preClose || points[0].price;
  const minValue = Math.min(...points.map((point) => Math.min(point.low, point.avgPrice, point.price)), preClose);
  const maxValue = Math.max(...points.map((point) => Math.max(point.high, point.avgPrice, point.price)), preClose);
  const centerSpan = Math.max(Math.abs(maxValue - preClose), Math.abs(preClose - minValue), preClose * 0.0025);
  const paddedMin = preClose - centerSpan * 1.08;
  const paddedMax = preClose + centerSpan * 1.08;
  const volumeMax = Math.max(...points.map((point) => point.volume), 1);
  const priceRange = Math.max(paddedMax - paddedMin, 0.01);

  const mapPriceY = (value: number) => metrics.priceTop + ((paddedMax - value) / priceRange) * metrics.priceHeight;
  const mapVolumeY = (value: number) => metrics.volumeTop + metrics.volumeHeight - (value / volumeMax) * metrics.volumeHeight;
  const pricePoints = points.map((point, index) => `${chartX(index, points.length, metrics)},${mapPriceY(point.price)}`).join(" ");
  const avgPoints = points.map((point, index) => `${chartX(index, points.length, metrics)},${mapPriceY(point.avgPrice)}`).join(" ");
  const axisValues = buildAxisTicks(paddedMin, paddedMax, 4);

  return (
    <svg viewBox={`0 0 ${metrics.width} ${metrics.height}`} className="chart-panel__svg" aria-label="Intraday chart">
      {renderAxisGuides(axisValues, mapPriceY, metrics, (value) => value.toFixed(2), "left")}
      {renderAxisGuides(axisValues, mapPriceY, metrics, (value) => formatPercent(((value - preClose) / preClose) * 100), "right")}
      <line x1={metrics.plotLeft} y1={mapPriceY(preClose)} x2={metrics.width - metrics.plotRight} y2={mapPriceY(preClose)} className="chart-reference" />
      <polyline points={avgPoints} className="chart-line chart-line--avg" />
      <polyline points={pricePoints} className="chart-line chart-line--price" />

      {points.map((point, index) => {
        const previousPrice = index === 0 ? preClose : points[index - 1].price;
        const toneClass = point.price >= previousPrice ? "chart-volume--up" : "chart-volume--down";
        const x = chartX(index, points.length, metrics);
        const width = Math.max(2, ((metrics.width - metrics.plotLeft - metrics.plotRight) / Math.max(points.length, 1)) * 0.64);
        const volumeY = mapVolumeY(point.volume);

        return (
          <rect
            key={point.time}
            x={x - width / 2}
            y={volumeY}
            width={width}
            height={Math.max(1, metrics.volumeTop + metrics.volumeHeight - volumeY)}
            rx="1"
            className={`chart-volume ${toneClass}`}
          />
        );
      })}

      {activeIndex !== null ? (
        <line
          x1={chartX(activeIndex, points.length, metrics)}
          y1={metrics.priceTop}
          x2={chartX(activeIndex, points.length, metrics)}
          y2={metrics.volumeTop + metrics.volumeHeight}
          className="chart-crosshair"
        />
      ) : null}

      <text x={metrics.plotLeft} y={metrics.labelY} className="chart-label">09:30</text>
      <text x={metrics.width / 2} y={metrics.labelY} textAnchor="middle" className="chart-label">11:30 / 13:00</text>
      <text x={metrics.width - metrics.plotRight} y={metrics.labelY} textAnchor="end" className="chart-label">15:00</text>
    </svg>
  );
}

export function StockChartPanel({
  period,
  dailyBars,
  intradaySeries,
  loading,
  error,
  onPeriodChange,
  onRetry,
}: StockChartPanelProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setHoverIndex(null);
  }, [period, dailyBars, intradaySeries]);

  useEffect(() => {
    if (!expanded) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [expanded]);

  const pointsLength = period === "day" ? dailyBars.length : (intradaySeries?.points.length ?? 0);
  const hasData = pointsLength > 0;
  const activeIndex = hoverIndex ?? (hasData ? pointsLength - 1 : null);
  const dailyMa5 = createMovingAverage(dailyBars, 5);
  const dailyMa10 = createMovingAverage(dailyBars, 10);
  const dailyMa20 = createMovingAverage(dailyBars, 20);
  const readoutItems = buildReadoutItems(period, activeIndex, dailyBars, intradaySeries, dailyMa5, dailyMa10, dailyMa20);

  const updateHover = (clientX: number, currentTarget: HTMLDivElement, length: number) => {
    const rect = currentTarget.getBoundingClientRect();
    const offsetX = clientX - rect.left;
    const ratio = rect.width <= 0 ? 0 : offsetX / rect.width;
    const nextIndex = clampIndex(Math.round(ratio * (length - 1)), length);
    setHoverIndex((current) => (current === nextIndex ? current : nextIndex));
  };

  const clearHover = () => setHoverIndex(null);

  const renderSurface = (metrics: ChartMetrics, expandedSurface = false) => {
    if (!hasData) {
      return null;
    }

    const className = `chart-panel__surface${expandedSurface ? " chart-panel__surface--expanded" : ""}`;

    return (
      <div
        className={className}
        onPointerMove={(event) => updateHover(event.clientX, event.currentTarget, pointsLength)}
        onPointerLeave={clearHover}
        onDoubleClick={() => {
          if (!expandedSurface) {
            setExpanded(true);
          }
        }}
      >
        {period === "day" && dailyBars.length > 0 ? renderDailyChart(dailyBars, activeIndex, dailyMa5, dailyMa10, dailyMa20, metrics) : null}
        {period === "intraday" && intradaySeries?.points.length ? renderIntradayChart(intradaySeries, activeIndex, metrics) : null}
      </div>
    );
  };

  return (
    <>
      <section className="chart-panel" data-no-drag="true">
        <div className="chart-panel__head">
          <div>
            <strong>走势看板</strong>
            <p>{period === "day" ? "日K + MA + 成交量" : "分时 + 均价 + 成交量"}</p>
          </div>
          <div className="chart-panel__controls">
            <div className="chart-panel__periods">
              <button
                type="button"
                className={`chart-panel__period ${period === "day" ? "chart-panel__period--active" : ""}`}
                onClick={() => onPeriodChange("day")}
              >
                日K
              </button>
              <button
                type="button"
                className={`chart-panel__period ${period === "intraday" ? "chart-panel__period--active" : ""}`}
                onClick={() => onPeriodChange("intraday")}
              >
                分时
              </button>
            </div>
            {loading ? <span className="chart-panel__badge">更新中</span> : null}
            {hasData ? (
              <button type="button" className="chart-panel__zoom" onClick={() => setExpanded(true)}>
                放大查看
              </button>
            ) : null}
          </div>
        </div>

        {readoutItems.length > 0 ? (
          <div className="chart-panel__readout">
            {readoutItems.map((item) => (
              <div key={item.label} className="chart-panel__readout-item chart-panel__readout-item--fixed">
                <span className="chart-panel__readout-label">{item.label}</span>
                <strong className="chart-panel__readout-value">{item.value}</strong>
              </div>
            ))}
          </div>
        ) : null}

        {error && !hasData ? (
          <div className="chart-panel__status chart-panel__status--error">
            <span>{error}</span>
            <button type="button" className="mini-btn" onClick={onRetry}>
              重试
            </button>
          </div>
        ) : null}

        {!loading && !error && !hasData ? (
          <div className="chart-panel__status">
            <span>{period === "day" ? "暂无日K数据" : "暂无分时数据"}</span>
            <button type="button" className="mini-btn" onClick={onRetry}>
              重试
            </button>
          </div>
        ) : null}

        {!expanded ? renderSurface(INLINE_CHART) : null}

        {period === "day" && dailyBars.length > 0 ? (
          <div className="chart-panel__legend">
            <span className="chart-legend chart-legend--1">MA5</span>
            <span className="chart-legend chart-legend--2">MA10</span>
            <span className="chart-legend chart-legend--3">MA20</span>
          </div>
        ) : null}
      </section>

      {expanded && typeof document !== "undefined"
        ? createPortal(
            <div className="chart-modal-backdrop" data-no-drag="true" onClick={() => setExpanded(false)}>
              <div className="chart-modal" onClick={(event) => event.stopPropagation()}>
                <div className="chart-modal__head">
                  <div>
                    <strong>独立图表</strong>
                    <p>{period === "day" ? "日K + MA + 成交量" : "分时 + 均价 + 成交量"}</p>
                  </div>
                  <div className="chart-modal__actions">
                    <div className="chart-panel__periods">
                      <button
                        type="button"
                        className={`chart-panel__period ${period === "day" ? "chart-panel__period--active" : ""}`}
                        onClick={() => onPeriodChange("day")}
                      >
                        日K
                      </button>
                      <button
                        type="button"
                        className={`chart-panel__period ${period === "intraday" ? "chart-panel__period--active" : ""}`}
                        onClick={() => onPeriodChange("intraday")}
                      >
                        分时
                      </button>
                    </div>
                    <button type="button" className="chart-panel__zoom chart-panel__zoom--close" onClick={() => setExpanded(false)}>
                      收起
                    </button>
                  </div>
                </div>

                {readoutItems.length > 0 ? (
                  <div className="chart-panel__readout chart-panel__readout--modal">
                    {readoutItems.map((item) => (
                      <div key={item.label} className="chart-panel__readout-item chart-panel__readout-item--fixed">
                        <span className="chart-panel__readout-label">{item.label}</span>
                        <strong className="chart-panel__readout-value">{item.value}</strong>
                      </div>
                    ))}
                  </div>
                ) : null}

                {error && !hasData ? (
                  <div className="chart-panel__status chart-panel__status--error chart-panel__status--modal">
                    <span>{error}</span>
                    <button type="button" className="mini-btn" onClick={onRetry}>
                      重试
                    </button>
                  </div>
                ) : null}

                {!loading && !error && !hasData ? (
                  <div className="chart-panel__status chart-panel__status--modal">
                    <span>{period === "day" ? "暂无日K数据" : "暂无分时数据"}</span>
                    <button type="button" className="mini-btn" onClick={onRetry}>
                      重试
                    </button>
                  </div>
                ) : null}

                <div className="chart-modal__body">{renderSurface(MODAL_CHART, true)}</div>

                {period === "day" && dailyBars.length > 0 ? (
                  <div className="chart-panel__legend chart-panel__legend--modal">
                    <span className="chart-legend chart-legend--1">MA5</span>
                    <span className="chart-legend chart-legend--2">MA10</span>
                    <span className="chart-legend chart-legend--3">MA20</span>
                  </div>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
