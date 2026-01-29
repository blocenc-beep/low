export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// Base visible candle count based on zoom level
export const getVisibleCandleCount = (zoom: number, isMobile: boolean) => {
  const baseVisibleCandles = isMobile ? 60 : 100;
  const maxVisibleCandles = 300;
  const minVisibleCandles = isMobile ? 20 : 30;
  return Math.max(
    minVisibleCandles,
    Math.min(maxVisibleCandles, Math.floor(baseVisibleCandles / zoom))
  );
};

// scrollOffset: 0 = latest candle aligned to the right (with future padding), positive = older history
export const getMaxOffset = (candleCount: number) => Math.max(0, candleCount - 1);

export type ChartLayout = {
  width: number;
  height: number;
  chartHeight: number;
  plotLeft: number;
  plotRight: number;
  plotWidth: number;
  totalSlots: number;
  padSlots: number;
  candleSlots: number;
  candlePlotRight: number;
  step: number; // px per slot
};

const getTargetAxisWidthPx = (isMobile: boolean) => (isMobile ? 64 : 92);

// Keep the “right free space” roughly constant in pixels (like TradingView),
// so price labels can live there without creating a separate overlay layer.
export const getLayout = (
  rect: { width: number; height: number },
  zoom: number,
  isMobile: boolean
): ChartLayout => {
  const plotLeft = 10;
  const plotRight = rect.width;
  const plotWidth = Math.max(1, plotRight - plotLeft);

  const totalSlots = getVisibleCandleCount(zoom, isMobile);
  const step = plotWidth / totalSlots;

  const targetAxisPx = getTargetAxisWidthPx(isMobile);
  const minPadSlots = isMobile ? 8 : 6;
  const maxPadSlots = Math.max(minPadSlots, Math.floor(totalSlots * 0.35));
  const padSlots = clamp(Math.round(targetAxisPx / Math.max(1e-6, step)), minPadSlots, maxPadSlots);
  const candleSlots = Math.max(1, totalSlots - padSlots);

  const candlePlotRight = plotLeft + candleSlots * step;
  const chartHeight = rect.height - (isMobile ? 24 : 28);

  return {
    width: rect.width,
    height: rect.height,
    chartHeight,
    plotLeft,
    plotRight,
    plotWidth,
    totalSlots,
    padSlots,
    candleSlots,
    candlePlotRight,
    step,
  };
};
