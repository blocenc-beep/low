import { useEffect, useRef, useState, useCallback, memo, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice } from "@/lib/formatNumber";
import { Maximize2 } from "lucide-react";
import { clamp, getLayout, getVisibleCandleCount } from "@/components/trading/chart/layout";

// Helper to calculate max scroll offset based on visible slots (accounts for virtual right padding)
const getMaxOffset = (candleCount: number, layout: { candleSlots: number; rightPadSlots: number }) => {
  const visibleSlots = layout.candleSlots - layout.rightPadSlots;
  return Math.max(0, candleCount - visibleSlots);
};

// Memoized Timeframe Selector to prevent blinking on chart updates
const TIMEFRAMES = ["1m", "5m", "15m", "1h", "4h", "1D"] as const;

const TimeframeSelector = memo(({ 
  timeframe, 
  isLoading, 
  onTimeframeChange,
  onResetZoom 
}: { 
  timeframe: string; 
  isLoading: boolean;
  onTimeframeChange: (tf: string) => void;
  onResetZoom: () => void;
}) => {
  return (
    <div className="flex items-center gap-0.5 px-1 py-0.5 border-b border-border bg-background shrink-0">
      {TIMEFRAMES.map(tf => (
        <button
          key={tf}
          onClick={() => onTimeframeChange(tf)}
          disabled={isLoading}
          className={`px-2 py-0.5 text-[10px] rounded font-medium transition-colors ${
            timeframe === tf
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
          } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {tf}
        </button>
      ))}
      <button
        onClick={onResetZoom}
        className="ml-auto px-1.5 py-0.5 text-[10px] rounded text-muted-foreground hover:text-foreground hover:bg-secondary/50"
        title="Reset zoom"
      >
        <Maximize2 className="w-3 h-3" />
      </button>
    </div>
  );
});
TimeframeSelector.displayName = 'TimeframeSelector';

interface Candle {
  timestamp: string;
  open_price: number;
  high_price: number;
  low_price: number;
  close_price: number;
  volume: number;
}

interface CandlePattern {
  index: number;
  type: 'hammer' | 'doji' | 'engulfing_bullish' | 'engulfing_bearish';
  label: string;
}

const CANDLES_PER_LOAD = 500;

// ============================================================
// TradingView-style Chart Navigation System
// ============================================================

export const TradingChart = memo(({
  token,
  showCountdown
}: {
  token: any;
  showCountdown?: boolean;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [timeframe, setTimeframe] = useState("1m");
  const [zoom, setZoom] = useState(1);
  const [candleCountdown, setCandleCountdown] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  const [patterns, setPatterns] = useState<CandlePattern[]>([]);
  const [currentPrice, setCurrentPrice] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [candleOffset, setCandleOffset] = useState(0);

  // Interaction refs
  const isDragging = useRef(false);
  const lastX = useRef(0);
  const lastY = useRef(0);
  const lastTouchDistance = useRef(0);
  const lastTapTime = useRef(0);
  const isPinching = useRef(false);
  const loadingRef = useRef(false);
  const timeframeRef = useRef(timeframe);
  const timeframeChangeTimeout = useRef<NodeJS.Timeout | null>(null);
  
  // Momentum scrolling
  const velocityX = useRef(0);
  const lastMoveTime = useRef(0);
  const animationFrame = useRef<number | null>(null);
  const tokenIdRef = useRef<string | null>(null);

  const zoomRef = useRef(zoom);
  const scrollOffsetRef = useRef(0);
  const drawRaf = useRef<number | null>(null);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const patternsByIndex = useMemo(() => {
    const map = new Map<number, CandlePattern>();
    for (const p of patterns) map.set(p.index, p);
    return map;
  }, [patterns]);

  // Keep tokenId ref updated
  useEffect(() => {
    tokenIdRef.current = token?.id || null;
  }, [token?.id]);

  // Detect mobile
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // ============================================================
  // UTC-SYNCHRONIZED Candle Countdown Timer
  // All users see the same timer regardless of their timezone
  // Timer is based on UTC floor timestamps matching the candle-generator
  // ============================================================
  useEffect(() => {
    const getTimeframeMs = (tf: string): number => {
      switch (tf) {
        case "1m": return 60 * 1000;           // 60,000 ms
        case "5m": return 5 * 60 * 1000;       // 300,000 ms
        case "15m": return 15 * 60 * 1000;     // 900,000 ms
        case "1h": return 60 * 60 * 1000;      // 3,600,000 ms
        case "4h": return 4 * 60 * 60 * 1000;  // 14,400,000 ms
        case "1D": return 24 * 60 * 60 * 1000; // 86,400,000 ms
        default: return 60 * 1000;
      }
    };

    const updateCountdown = () => {
      const now = Date.now(); // UTC timestamp in ms
      const tfMs = getTimeframeMs(timeframe);
      
      // Calculate the start of the CURRENT candle period (UTC floor)
      // This matches exactly how candle-generator calculates timestamps
      const currentCandleStart = Math.floor(now / tfMs) * tfMs;
      
      // Next candle starts at currentCandleStart + tfMs
      const nextCandleStart = currentCandleStart + tfMs;
      
      // Remaining time in milliseconds
      const msRemaining = Math.max(0, nextCandleStart - now);
      
      // Format based on timeframe
      if (timeframe === "1D") {
        // HH:MM:SS for daily
        const hours = Math.floor(msRemaining / 3600000);
        const mins = Math.floor((msRemaining % 3600000) / 60000);
        const secs = Math.floor((msRemaining % 60000) / 1000);
        setCandleCountdown(`${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
      } else if (timeframe === "4h" || timeframe === "1h") {
        // MM:SS for hourly timeframes
        const mins = Math.floor(msRemaining / 60000);
        const secs = Math.floor((msRemaining % 60000) / 1000);
        setCandleCountdown(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
      } else {
        // MM:SS for shorter timeframes
        const mins = Math.floor(msRemaining / 60000);
        const secs = Math.floor((msRemaining % 60000) / 1000);
        setCandleCountdown(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
      }
    };
    
    // Update every 200ms for smooth countdown (not too frequent, not too slow)
    updateCountdown();
    const interval = setInterval(updateCountdown, 200);
    return () => clearInterval(interval);
  }, [timeframe]);

  // NO POLLING - use token prop for price updates (zero extra network calls)
  useEffect(() => {
    if (!token?.current_price) return;
    const newPrice = parseFloat(String(token.current_price));
    setCurrentPrice(newPrice);
    setCandles(prev => {
      if (prev.length === 0) return prev;
      const updated = [...prev];
      const lastIdx = updated.length - 1;
      const last = { ...updated[lastIdx] };
      last.close_price = newPrice;
      last.high_price = Math.max(last.high_price, newPrice);
      last.low_price = Math.min(last.low_price, newPrice);
      updated[lastIdx] = last;
      return updated;
    });
  }, [token?.current_price]);

  // Detect candle patterns
  const detectPatterns = useCallback((candleData: Candle[]) => {
    const detected: CandlePattern[] = [];
    for (let i = 1; i < candleData.length; i++) {
      const curr = candleData[i];
      const prev = candleData[i - 1];
      const bodySize = Math.abs(curr.close_price - curr.open_price);
      const wickSize = curr.high_price - curr.low_price;
      const upperWick = curr.high_price - Math.max(curr.open_price, curr.close_price);
      const lowerWick = Math.min(curr.open_price, curr.close_price) - curr.low_price;
      if (wickSize > 0 && bodySize / wickSize < 0.1) {
        detected.push({ index: i, type: 'doji', label: 'Doji' });
      } else if (lowerWick > bodySize * 2 && upperWick < bodySize * 0.5) {
        detected.push({ index: i, type: 'hammer', label: 'Hammer' });
      } else if (prev.close_price < prev.open_price && curr.close_price > curr.open_price && curr.open_price < prev.close_price && curr.close_price > prev.open_price) {
        detected.push({ index: i, type: 'engulfing_bullish', label: 'Bullish Engulfing' });
      } else if (prev.close_price > prev.open_price && curr.close_price < curr.open_price && curr.open_price > prev.close_price && curr.close_price < prev.open_price) {
        detected.push({ index: i, type: 'engulfing_bearish', label: 'Bearish Engulfing' });
      }
    }
    setPatterns(detected);
  }, []);

  // Load candles with pagination - use ref for stable function
  const loadCandles = useCallback(async (offset = 0, append = false) => {
    const currentTokenId = tokenIdRef.current;
    if (!currentTokenId || loadingRef.current) return;
    
    loadingRef.current = true;
    setIsLoading(true);
    const currentTimeframe = timeframeRef.current;
    
    try {
      const { data, error } = await supabase
        .from("candles")
        .select("timestamp, open_price, high_price, low_price, close_price, volume")
        .eq("token_id", currentTokenId)
        .eq("timeframe", currentTimeframe)
        .order("timestamp", { ascending: false })
        .range(offset, offset + CANDLES_PER_LOAD - 1);

      if (error) {
        console.error("Candles fetch error:", error);
        loadingRef.current = false;
        setIsLoading(false);
        return;
      }

      // Only update if still same token and timeframe
      if (timeframeRef.current === currentTimeframe && tokenIdRef.current === currentTokenId && data) {
        const mappedCandles = data.map(c => ({
          timestamp: c.timestamp,
          open_price: parseFloat(String(c.open_price)),
          high_price: parseFloat(String(c.high_price)),
          low_price: parseFloat(String(c.low_price)),
          close_price: parseFloat(String(c.close_price)),
          volume: parseFloat(String(c.volume))
        })).reverse();

        if (append && offset > 0) {
          setCandles(prev => [...mappedCandles, ...prev]);
        } else {
          setCandles(mappedCandles);
          detectPatterns(mappedCandles);
          if (mappedCandles.length > 0) {
            setCurrentPrice(mappedCandles[mappedCandles.length - 1].close_price);
          }
        }
      }
    } catch (err) {
      console.error("Candles load error:", err);
    } finally {
      loadingRef.current = false;
      setIsLoading(false);
    }
  }, [detectPatterns]);

  // Handle timeframe change with debounce to prevent flicker
  const handleTimeframeChange = useCallback((newTimeframe: string) => {
    if (newTimeframe === timeframe || loadingRef.current) return;

    // Clear any pending timeout
    if (timeframeChangeTimeout.current) {
      clearTimeout(timeframeChangeTimeout.current);
    }

    // Debounce to prevent rapid changes
    timeframeChangeTimeout.current = setTimeout(() => {
      setCandles([]);
      scrollOffsetRef.current = 0;
      setZoom(1);
      setPatterns([]);
      setCandleOffset(0);
      timeframeRef.current = newTimeframe;
      setTimeframe(newTimeframe);
    }, 100);
  }, [timeframe]);

  // Load candles - with realtime signal from trades
  useEffect(() => {
    if (!token?.id) {
      setCandles([]);
      return;
    }
    
    timeframeRef.current = timeframe;
    setCandleOffset(0);
    
    // IMMEDIATE initial load
    loadCandles(0, false);
    
    // Listen for trade-completed events - refresh candles after short delay
    const handleTradeCompleted = (e: CustomEvent) => {
      if (e.detail?.tokenId === token.id && !loadingRef.current) {
        // Delay based on timeframe to allow server to generate candle
        const delay = timeframe === '1m' ? 2000 : timeframe === '5m' ? 3000 : 5000;
        setTimeout(() => {
          if (!document.hidden) {
            loadCandles(0, false);
          }
        }, delay);
      }
    };
    window.addEventListener("trade-completed", handleTradeCompleted as EventListener);
    
    // LOW DATA: Poll every 60-180 seconds based on timeframe
    const refreshInterval = timeframe === '1m' ? 60000 : timeframe === '5m' ? 90000 : 180000;
    const interval = setInterval(() => {
      if (!document.hidden) {
        loadCandles(0, false);
      }
    }, refreshInterval);
    
    return () => {
      window.removeEventListener("trade-completed", handleTradeCompleted as EventListener);
      clearInterval(interval);
      if (timeframeChangeTimeout.current) {
        clearTimeout(timeframeChangeTimeout.current);
      }
    };
  }, [token?.id, timeframe, loadCandles]);

  // Broadcast candle data to other components for client-side 24h stats calculation
  // This eliminates the need for separate DB subscriptions for high_24h, low_24h, price_change_24h
  useEffect(() => {
    if (candles.length > 0 && token?.id && currentPrice > 0) {
      window.dispatchEvent(new CustomEvent('candles-loaded', {
        detail: {
          tokenId: token.id,
          candles,
          currentPrice,
          timeframe
        }
      }));
    }
  }, [candles, currentPrice, token?.id, timeframe]);

  // Load more candles when scrolling left
  const loadMoreCandles = useCallback(() => {
    if (isLoading || !tokenIdRef.current) return;
    const newOffset = candleOffset + CANDLES_PER_LOAD;
    setCandleOffset(newOffset);
    loadCandles(newOffset, true);
  }, [candleOffset, isLoading, loadCandles]);

  const drawChart = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || candles.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;

    const nextW = Math.floor(width * dpr);
    const nextH = Math.floor(height * dpr);
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }

    // Always reset transform (prevents cumulative scale + keeps rendering crisp)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const layout = getLayout({ width, height }, zoomRef.current, isMobile);

    // Virtual right padding: latest candle is positioned `rightPadSlots` from right edge
    // This creates analysis space on the right without a visible blank column
    const visibleSlots = layout.candleSlots - layout.rightPadSlots;
    
    // Max offset: oldest candle at left edge
    const maxOffset = Math.max(0, candles.length - visibleSlots);
    const clampedOffset = clamp(scrollOffsetRef.current, 0, maxOffset);
    scrollOffsetRef.current = clampedOffset;

    // At offset 0: latest candle is `rightPadSlots` from right edge
    // The "rightmost visible slot" is at index (candleSlots - rightPadSlots - 1)
    const rightSlotIndex = layout.candleSlots - layout.rightPadSlots - 1;
    const rightCandleIndex = candles.length - 1 - clampedOffset;
    const leftCandleIndexFloat = rightCandleIndex - rightSlotIndex;
    
    const sliceStart = Math.max(0, Math.floor(leftCandleIndexFloat));
    const sliceEnd = Math.min(candles.length - 1, Math.ceil(rightCandleIndex) + layout.rightPadSlots);
    const windowCandles = candles.slice(sliceStart, sliceEnd + 1);

    if (windowCandles.length === 0) return;

    let maxPrice = -Infinity;
    let minPrice = Infinity;
    for (const c of windowCandles) {
      if (c.high_price > maxPrice) maxPrice = c.high_price;
      if (c.low_price < minPrice) minPrice = c.low_price;
    }
    const priceRange = maxPrice - minPrice || 1;
    const padding = priceRange * (isMobile ? 0.03 : 0.035);

    const step = layout.step;
    const candleGap = isMobile ? 0.6 : 1;
    const candleWidth = Math.max(0.8, step - candleGap);
    const lineMode = candleWidth < (isMobile ? 1.2 : 1.4);

    // Draw LEFT Y-axis price labels first (before clipping)
    ctx.fillStyle = "hsla(0, 0%, 100%, 0.55)";
    ctx.font = isMobile ? "8px monospace" : "10px monospace";
    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const y = (layout.chartHeight / 4) * i;
      const price = maxPrice + padding - ((priceRange + padding * 2) / 4) * i;
      ctx.fillText(formatPrice(price), layout.axisWidth - 4, y + 3);
    }

    // Separator line between left axis and candle plot
    ctx.strokeStyle = "hsla(0, 0%, 100%, 0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(layout.plotLeft - 0.5, 0);
    ctx.lineTo(layout.plotLeft - 0.5, layout.chartHeight);
    ctx.stroke();

    // Clip candle area only (left axis excluded, right free space excluded)
    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.candlePlotLeft, 0, layout.candlePlotRight - layout.candlePlotLeft, layout.chartHeight);
    ctx.clip();

    // Grid lines (inside candle area)
    ctx.strokeStyle = "hsla(0, 0%, 100%, 0.06)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = (layout.chartHeight / 4) * i;
      ctx.beginPath();
      ctx.moveTo(layout.candlePlotLeft, y);
      ctx.lineTo(layout.candlePlotRight, y);
      ctx.stroke();
    }

    // Draw candles (or line at extreme zoom-out)
    if (lineMode) {
      ctx.strokeStyle = "hsla(0, 0%, 100%, 0.85)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      let started = false;

      for (let i = 0; i < windowCandles.length; i++) {
        const candle = windowCandles[i];
        const candleIndex = sliceStart + i;
        const slotPos = candleIndex - leftCandleIndexFloat;

        if (slotPos < -1 || slotPos > layout.candleSlots + 1) continue;

        const xCenter = layout.candlePlotLeft + slotPos * step + step / 2;
        const y =
          layout.chartHeight -
          ((candle.close_price - minPrice + padding) / (priceRange + padding * 2)) *
            layout.chartHeight;

        if (!started) {
          ctx.moveTo(xCenter, y);
          started = true;
        } else {
          ctx.lineTo(xCenter, y);
        }
      }

      ctx.stroke();
    } else {
      for (let i = 0; i < windowCandles.length; i++) {
        const candle = windowCandles[i];
        const candleIndex = sliceStart + i;
        const slotPos = candleIndex - leftCandleIndexFloat;

        if (slotPos < -1 || slotPos > layout.candleSlots + 1) continue;

        const x = layout.candlePlotLeft + slotPos * step + (step - candleWidth) / 2;
        const openY =
          layout.chartHeight -
          ((candle.open_price - minPrice + padding) / (priceRange + padding * 2)) *
            layout.chartHeight;
        const closeY =
          layout.chartHeight -
          ((candle.close_price - minPrice + padding) / (priceRange + padding * 2)) *
            layout.chartHeight;
        const highY =
          layout.chartHeight -
          ((candle.high_price - minPrice + padding) / (priceRange + padding * 2)) *
            layout.chartHeight;
        const lowY =
          layout.chartHeight -
          ((candle.low_price - minPrice + padding) / (priceRange + padding * 2)) *
            layout.chartHeight;
        const isGreen = candle.close_price >= candle.open_price;
        ctx.fillStyle = isGreen ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 60%)";
        ctx.strokeStyle = isGreen ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 60%)";

        // Wick
        ctx.beginPath();
        ctx.moveTo(x + candleWidth / 2, highY);
        ctx.lineTo(x + candleWidth / 2, lowY);
        ctx.lineWidth = 1;
        ctx.stroke();

        // Body
        const bodyTop = Math.min(openY, closeY);
        const bodyHeight = Math.abs(closeY - openY) || 1;
        ctx.fillRect(x, bodyTop, candleWidth, bodyHeight);

        // Pattern markers
        if (!isMobile) {
          const pattern = patternsByIndex.get(candleIndex);
          if (pattern) {
            const markerY = highY - 15;
            ctx.beginPath();
            ctx.arc(x + candleWidth / 2, markerY, 4, 0, Math.PI * 2);
            ctx.fillStyle = pattern.type.includes('bullish') || pattern.type === 'hammer' ? 'hsl(142, 76%, 50%)' : pattern.type.includes('bearish') ? 'hsl(0, 84%, 60%)' : 'hsl(45, 90%, 50%)';
            ctx.fill();
            ctx.font = "bold 8px sans-serif";
            ctx.fillStyle = "rgba(255,255,255,0.8)";
            ctx.textAlign = "center";
            const shortLabel = pattern.type === 'doji' ? 'D' : pattern.type === 'hammer' ? 'H' : pattern.type === 'engulfing_bullish' ? '↑' : '↓';
            ctx.fillText(shortLabel, x + candleWidth / 2, markerY + 3);
            ctx.textAlign = "left";
          }
        }
      }
    }

    ctx.restore();

    // Current price line + RIGHT SIDE PRICE LABEL (in the free space)
    if (candles.length > 0) {
      const lastCandle = candles[candles.length - 1];
      const priceY =
        layout.chartHeight -
        ((lastCandle.close_price - minPrice + padding) / (priceRange + padding * 2)) *
          layout.chartHeight;
      
      // Dashed price line across candle area
      ctx.strokeStyle = "hsla(0, 0%, 100%, 0.30)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(layout.candlePlotLeft, priceY);
      ctx.lineTo(layout.plotRight, priceY);
      ctx.stroke();
      ctx.setLineDash([]);
      
      // Current price label on RIGHT side (in the free analysis space)
      const isUp = lastCandle.close_price >= lastCandle.open_price;
      const labelBgColor = isUp ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 60%)";
      const priceText = formatPrice(lastCandle.close_price);
      const labelWidth = isMobile ? 48 : 60;
      const labelHeight = isMobile ? 16 : 20;
      // Position label at the right edge of the chart
      const labelX = layout.plotRight - labelWidth - 4;
      const labelY = Math.max(
        5,
        Math.min(layout.chartHeight - labelHeight - 16, priceY - labelHeight / 2)
      );
      
      ctx.fillStyle = labelBgColor;
      ctx.beginPath();
      const r = 3;
      const anyCtx = ctx as any;
      if (typeof anyCtx.roundRect === "function") {
        anyCtx.roundRect(labelX, labelY, labelWidth, labelHeight, r);
      } else {
        const lx = labelX;
        const ly = labelY;
        const w = labelWidth;
        const h = labelHeight;
        ctx.moveTo(lx + r, ly);
        ctx.lineTo(lx + w - r, ly);
        ctx.quadraticCurveTo(lx + w, ly, lx + w, ly + r);
        ctx.lineTo(lx + w, ly + h - r);
        ctx.quadraticCurveTo(lx + w, ly + h, lx + w - r, ly + h);
        ctx.lineTo(lx + r, ly + h);
        ctx.quadraticCurveTo(lx, ly + h, lx, ly + h - r);
        ctx.lineTo(lx, ly + r);
        ctx.quadraticCurveTo(lx, ly, lx + r, ly);
        ctx.closePath();
      }
      ctx.fill();
      
      ctx.fillStyle = "hsla(0, 0%, 100%, 1)";
      ctx.font = isMobile ? "bold 9px monospace" : "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText(priceText, labelX + labelWidth / 2, labelY + (isMobile ? 11 : 14));
      
      // Countdown timer below price label
      ctx.fillStyle = "hsla(0, 0%, 100%, 0.7)";
      ctx.font = isMobile ? "7px monospace" : "9px monospace";
      ctx.fillText(candleCountdown, labelX + labelWidth / 2, labelY + labelHeight + (isMobile ? 8 : 10));
      ctx.textAlign = "left";
    }
  }, [candles, patternsByIndex, candleCountdown, isMobile]);

  const scheduleDraw = useCallback(() => {
    if (drawRaf.current) return;
    drawRaf.current = requestAnimationFrame(() => {
      drawRaf.current = null;
      drawChart();
    });
  }, [drawChart]);

  useEffect(() => {
    scheduleDraw();
  }, [candles, patternsByIndex, candleCountdown, isMobile, zoom, scheduleDraw]);

  useEffect(() => {
    return () => {
      if (drawRaf.current) cancelAnimationFrame(drawRaf.current);
    };
  }, []);

  // Momentum animation
  const animateMomentum = useCallback(() => {
    if (Math.abs(velocityX.current) < 0.1) {
      animationFrame.current = null;
      return;
    }
    
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    const layout = rect 
      ? getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile)
      : getLayout({ width: isMobile ? 360 : 1024, height: 240 }, zoomRef.current, isMobile);
    const maxOffset = getMaxOffset(candles.length, layout);

    scrollOffsetRef.current = clamp(scrollOffsetRef.current + velocityX.current, 0, maxOffset);
    scheduleDraw();
    
    // Friction
    velocityX.current *= 0.92;
    animationFrame.current = requestAnimationFrame(animateMomentum);
  }, [candles.length, isMobile, scheduleDraw]);

  const computeAnchoredOffset = useCallback((
    params: {
      clientX: number;
      newZoom: number;
      oldZoom: number;
      oldOffset: number;
    }
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return params.oldOffset;

    const rect = canvas.getBoundingClientRect();
    const x = params.clientX - rect.left;

    const oldLayout = getLayout({ width: rect.width, height: rect.height }, params.oldZoom, isMobile);
    const newLayout = getLayout({ width: rect.width, height: rect.height }, params.newZoom, isMobile);

    // If user zooms inside the right “free space”, anchor to the last candle slot.
    const isOnRightPad = x >= oldLayout.candlePlotRight;
    const isOnLeftAxis = x < oldLayout.candlePlotLeft;
    const oldAnchorSlot = isOnRightPad
      ? oldLayout.candleSlots - 1
      : isOnLeftAxis
        ? 0
        : clamp(Math.floor((x - oldLayout.candlePlotLeft) / oldLayout.step), 0, oldLayout.candleSlots - 1);
    const newAnchorSlot = isOnRightPad
      ? newLayout.candleSlots - 1
      : isOnLeftAxis
        ? 0
        : clamp(Math.floor((x - newLayout.candlePlotLeft) / newLayout.step), 0, newLayout.candleSlots - 1);

    const oldRightIndex = Math.max(0, (candles.length - 1) - params.oldOffset);
    const anchorIndex = oldRightIndex - (oldLayout.candleSlots - 1 - oldAnchorSlot);

    const newOffset = (candles.length - 1 - anchorIndex) - (newLayout.candleSlots - 1 - newAnchorSlot);
    return clamp(newOffset, 0, getMaxOffset(candles.length, newLayout));
  }, [candles.length, isMobile]);

  // Mouse wheel zoom (cursor-anchored, no auto-scroll/jump)
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();

    // Stop momentum when user zooms
    if (animationFrame.current) {
      cancelAnimationFrame(animationFrame.current);
      animationFrame.current = null;
    }
    velocityX.current = 0;

    const oldZoom = zoomRef.current;
    const oldOffset = scrollOffsetRef.current;

    // Trackpads can send huge deltas; damp it a bit
    const zoomFactor = e.deltaY > 0 ? 0.92 : 1.08;
    const newZoom = clamp(oldZoom * zoomFactor, 0.3, 5);

    const newOffset = computeAnchoredOffset({
      clientX: e.clientX,
      newZoom,
      oldZoom,
      oldOffset,
    });

    zoomRef.current = newZoom;
    scrollOffsetRef.current = newOffset;
    setZoom(newZoom);
    scheduleDraw();
  }, [computeAnchoredOffset, scheduleDraw]);

  // Mouse drag - TradingView style: content follows drag (RIGHT = older, LEFT = newer)
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    isDragging.current = true;
    lastX.current = e.clientX;
    lastMoveTime.current = Date.now();
    velocityX.current = 0;
    if (animationFrame.current) {
      cancelAnimationFrame(animationFrame.current);
      animationFrame.current = null;
    }
  }, []);
  
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging.current) return;
    
    const dx = e.clientX - lastX.current;
    const now = Date.now();
    const dt = now - lastMoveTime.current;

    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    const step = rect ? getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile).step : (isMobile ? 6 : 8);
    const offsetChange = dx / Math.max(1, step);

    if (dt > 0) {
      // velocity in "bars per frame" (roughly)
      velocityX.current = offsetChange * (16 / dt);
    }
    
    lastX.current = e.clientX;
    lastMoveTime.current = now;
    
    // Load more candles when approaching oldest loaded edge
    const layoutNow = rect
      ? getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile)
      : getLayout({ width: isMobile ? 360 : 1024, height: 240 }, zoomRef.current, isMobile);
    
    const maxOffset = getMaxOffset(candles.length, layoutNow);
    const nextOffset = clamp(scrollOffsetRef.current + offsetChange, 0, maxOffset);

    const candleSlots = layoutNow.candleSlots;
    const loadMoreThreshold = Math.max(0, candles.length - candleSlots - 8);
    if (nextOffset >= loadMoreThreshold && !isLoading) {
      loadMoreCandles();
    }

    scrollOffsetRef.current = nextOffset;
    scheduleDraw();
  }, [candles.length, isLoading, loadMoreCandles, isMobile, scheduleDraw]);
  
  const handleMouseUp = useCallback(() => {
    isDragging.current = false;
    // Start momentum scrolling
    if (Math.abs(velocityX.current) > 0.5) {
      animateMomentum();
    }
  }, [animateMomentum]);

  // Touch handlers
  const getTouchDistance = (touches: React.TouchList) => {
    if (touches.length < 2) return 0;
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };
  
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (animationFrame.current) {
      cancelAnimationFrame(animationFrame.current);
      animationFrame.current = null;
    }
    
    if (e.touches.length === 1) {
      isDragging.current = true;
      isPinching.current = false;
      lastX.current = e.touches[0].clientX;
      lastMoveTime.current = Date.now();
      velocityX.current = 0;
      
      // Double tap to reset
      const now = Date.now();
      if (now - lastTapTime.current < 300) {
        zoomRef.current = 1;
        scrollOffsetRef.current = 0;
        setZoom(1);
        scheduleDraw();
      }
      lastTapTime.current = now;
    } else if (e.touches.length === 2) {
      isDragging.current = false;
      isPinching.current = true;
      lastTouchDistance.current = getTouchDistance(e.touches);
    }
  }, [scheduleDraw]);
  
  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    
    if (e.touches.length === 1 && isDragging.current && !isPinching.current) {
      const dx = e.touches[0].clientX - lastX.current;
      const now = Date.now();
      const dt = now - lastMoveTime.current;

      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const step = rect ? getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile).step : 6;
      const offsetChange = dx / Math.max(1, step);

      if (dt > 0) {
        velocityX.current = offsetChange * (16 / dt);
      }
      
      lastX.current = e.touches[0].clientX;
      lastMoveTime.current = now;
      
      const layoutNow = rect
        ? getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile)
        : getLayout({ width: 360, height: 240 }, zoomRef.current, isMobile);
      
      const maxOffset = getMaxOffset(candles.length, layoutNow);
      const nextOffset = clamp(scrollOffsetRef.current + offsetChange, 0, maxOffset);

      const candleSlots = layoutNow.candleSlots;
      const loadMoreThreshold = Math.max(0, candles.length - candleSlots - 8);
      if (nextOffset >= loadMoreThreshold && !isLoading) {
        loadMoreCandles();
      }

      scrollOffsetRef.current = nextOffset;
      scheduleDraw();
    } else if (e.touches.length === 2 && isPinching.current) {
      const distance = getTouchDistance(e.touches);
      if (lastTouchDistance.current > 0) {
        const scale = distance / lastTouchDistance.current;

        // Pinch-zoom anchored to pinch midpoint
        const oldZoom = zoomRef.current;
        const oldOffset = scrollOffsetRef.current;
        const newZoom = clamp(oldZoom * scale, 0.3, 5);
        const midClientX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const newOffset = computeAnchoredOffset({
          clientX: midClientX,
          newZoom,
          oldZoom,
          oldOffset,
        });

        zoomRef.current = newZoom;
        scrollOffsetRef.current = newOffset;
        setZoom(newZoom);
        scheduleDraw();
      }
      lastTouchDistance.current = distance;
    }
  }, [candles.length, isLoading, loadMoreCandles, isMobile, computeAnchoredOffset, scheduleDraw]);
  
  const handleTouchEnd = useCallback(() => {
    isDragging.current = false;
    isPinching.current = false;
    lastTouchDistance.current = 0;
    
    // Start momentum
    if (Math.abs(velocityX.current) > 0.5) {
      animateMomentum();
    }
  }, [animateMomentum]);

  const resetZoom = useCallback(() => {
    zoomRef.current = 1;
    scrollOffsetRef.current = 0;
    setZoom(1);
    scheduleDraw();
  }, []);
  
  if (!token) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        Select a token to view chart
      </div>
    );
  }
  
  // Launch pool removed - no longer needed
  
  return (
    <div className="h-full flex flex-col min-h-0 overflow-hidden" ref={containerRef}>
      {/* Compact Timeframe Selector - memoized to prevent re-renders */}
      <TimeframeSelector 
        timeframe={timeframe} 
        isLoading={isLoading} 
        onTimeframeChange={handleTimeframeChange}
        onResetZoom={resetZoom}
      />

      {/* Chart - with proper flex sizing */}
      <div className="flex-1 min-h-0 relative">
        {isLoading && candles.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/50 z-10">
            <div className="text-muted-foreground text-sm">Loading...</div>
          </div>
        )}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full touch-none"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        />
      </div>
    </div>
  );
});

TradingChart.displayName = 'TradingChart';
