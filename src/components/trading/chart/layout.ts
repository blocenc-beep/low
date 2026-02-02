export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// Base visible candle count based on zoom level
// Enhanced zoom: allows zooming in much closer (min 10 candles) and out further (max 500)
// FIX: Clamp zoom factor to prevent extreme values that cause blank chart
export const getVisibleCandleCount = (zoom: number, isMobile: boolean) => {
  // Clamp zoom to reasonable range (0.2 = zoomed out max, 5 = zoomed in max)
  const clampedZoom = Math.max(0.2, Math.min(5, zoom));
  
  const baseVisibleCandles = isMobile ? 80 : 140;  // Increased for more candles by default
  const maxVisibleCandles = 500;
  // FIX: Increased minimum to ensure chart always has enough candles visible
  const minVisibleCandles = isMobile ? 15 : 20;
  
  return Math.max(
    minVisibleCandles,
    Math.min(maxVisibleCandles, Math.floor(baseVisibleCandles / clampedZoom))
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

  // Right padding for analysis - this is VIRTUAL padding (affects scroll limits, not visible area)
  // When at scroll offset 0 (latest), the last candle will be positioned this many slots from the right edge
  // INCREASED: More space on the right for better analysis view
  const rightPadSlots = isMobile ? Math.floor(totalSlots * 0.5) : Math.floor(totalSlots * 0.45);  // ~45-50% of visible area as right space
  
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
