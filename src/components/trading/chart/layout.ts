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

// scrollOffset: 0 = latest candle positioned with rightPadSlots from right edge
// Max offset is calculated dynamically based on candle count and visible slots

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
const getAxisWidthPx = (isMobile: boolean) => (isMobile ? 38 : 50);

// TradingView-style layout:
// - Y-axis price labels on LEFT (narrow)
// - Candles fill the entire plot area
// - Right padding is VIRTUAL (built into scroll offset calculation, not a visible blank area)
export const getLayout = (
  rect: { width: number; height: number },
  zoom: number,
  isMobile: boolean
): ChartLayout => {
  const axisWidth = getAxisWidthPx(isMobile);
  const axisLeft = 0;
  
  // Plot area starts after the left axis and goes to the edge
  const plotLeft = axisWidth;
  const plotRight = rect.width;
  const plotWidth = Math.max(1, plotRight - plotLeft);

  const totalSlots = getVisibleCandleCount(zoom, isMobile);
  const step = plotWidth / totalSlots;

  // Right padding for analysis - allows scrolling until last candle is near left edge
  // This gives maximum analysis space on the right (like TradingView)
  const rightPadSlots = Math.floor(totalSlots * 0.75); // 75% of visible area can be future space
  
  // NO left padding - candles go all the way to the left edge when scrolling to oldest
  const leftPadSlots = 0;
  
  // All slots are available for candles - the entire plot area
  const candleSlots = totalSlots;

  // Candle plot area fills the entire plot (no blank columns)
  const candlePlotLeft = plotLeft;
  const candlePlotRight = plotRight;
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
