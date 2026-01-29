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
  // Left Y-axis area
  axisLeft: number;
  axisWidth: number;
  // Candle plot area
  plotLeft: number;
  plotRight: number;
  plotWidth: number;
  // Slots
  totalSlots: number;
  leftPadSlots: number;  // free space on left (for scrolling into history)
  rightPadSlots: number; // free space on right (for analysis)
  candleSlots: number;
  candlePlotLeft: number;
  candlePlotRight: number;
  step: number; // px per slot
};

// Narrower left axis for more chart space
const getAxisWidthPx = (isMobile: boolean) => (isMobile ? 42 : 56);

// TradingView-style layout:
// - Y-axis price labels on LEFT (narrow)
// - Candles in the middle
// - Free space on RIGHT for analysis
export const getLayout = (
  rect: { width: number; height: number },
  zoom: number,
  isMobile: boolean
): ChartLayout => {
  const axisWidth = getAxisWidthPx(isMobile);
  const axisLeft = 0;
  
  // Plot area starts after the left axis
  const plotLeft = axisWidth;
  const plotRight = rect.width;
  const plotWidth = Math.max(1, plotRight - plotLeft);

  const totalSlots = getVisibleCandleCount(zoom, isMobile);
  const step = plotWidth / totalSlots;

  // Right padding for analysis (like TradingView "future space")
  const targetRightPadPx = isMobile ? 40 : 60;
  const minRightPadSlots = isMobile ? 3 : 4;
  const maxRightPadSlots = Math.max(minRightPadSlots, Math.floor(totalSlots * 0.2));
  const rightPadSlots = clamp(Math.round(targetRightPadPx / Math.max(1e-6, step)), minRightPadSlots, maxRightPadSlots);
  
  // NO left padding - candles go all the way to the edge when scrolling to oldest
  const leftPadSlots = 0;
  
  const candleSlots = Math.max(1, totalSlots - rightPadSlots - leftPadSlots);

  const candlePlotLeft = plotLeft + leftPadSlots * step;
  const candlePlotRight = plotLeft + (leftPadSlots + candleSlots) * step;
  const chartHeight = rect.height - (isMobile ? 24 : 28);

  return {
    width: rect.width,
    height: rect.height,
    chartHeight,
    axisLeft,
    axisWidth,
    plotLeft,
    plotRight,
    plotWidth,
    totalSlots,
    leftPadSlots,
    rightPadSlots,
    candleSlots,
    candlePlotLeft,
    candlePlotRight,
    step,
  };
};
