import { useEffect, useRef, useState, useCallback, memo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice } from "@/lib/formatNumber";
import { Maximize2 } from "lucide-react";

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

// Base visible candle count based on zoom level
const getVisibleCandleCount = (zoom: number, isMobile: boolean) => {
  // This is the TOTAL slot count (candles + small future padding)
  // Higher number = denser / less blank gaps.
  const baseVisibleCandles = isMobile ? 44 : 72;
  const maxVisibleCandles = 260;
  const minVisibleCandles = isMobile ? 16 : 22;
  return Math.max(
    minVisibleCandles,
    Math.min(maxVisibleCandles, Math.floor(baseVisibleCandles / zoom))
  );
};

// Right padding - empty "future" space for analysis
// Keep this small to avoid "blank blank" areas.
const getRightPaddingBars = (isMobile: boolean) => (isMobile ? 4 : 6);

// Scroll offset works like TradingView:
// offset = 0 => latest candle at right edge (with future padding)
// offset > 0 => viewing older history (scrolled left)
const getMaxOffset = (candleCount: number, _zoom: number, _isMobile: boolean) => {
  // IMPORTANT: keep max scroll independent of zoom.
  // This prevents "zoom out করলে auto left/right scroll" feeling.
  // User can always scroll until the very first loaded candle.
  return Math.max(0, candleCount - 1);
};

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
  // scrollOffset: 0 = latest candles visible, positive = viewing older history
  const [scrollOffset, setScrollOffset] = useState(0);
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

  // Candle countdown timer
  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date();
      let secondsRemaining = 0;
      switch (timeframe) {
        case "1m":
          secondsRemaining = 60 - now.getSeconds();
          break;
        case "5m":
          secondsRemaining = (5 - now.getMinutes() % 5) * 60 - now.getSeconds();
          break;
        case "15m":
          secondsRemaining = (15 - now.getMinutes() % 15) * 60 - now.getSeconds();
          break;
        case "1h":
          secondsRemaining = (60 - now.getMinutes()) * 60 - now.getSeconds();
          break;
        case "4h":
          secondsRemaining = ((4 - now.getHours() % 4) * 60 - now.getMinutes()) * 60 - now.getSeconds();
          break;
        case "1D":
          secondsRemaining = ((24 - now.getHours()) * 60 - now.getMinutes()) * 60 - now.getSeconds();
          break;
      }
      const mins = Math.floor(secondsRemaining / 60);
      const secs = secondsRemaining % 60;
      setCandleCountdown(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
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
      setScrollOffset(0);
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

  // Load more candles when scrolling left
  const loadMoreCandles = useCallback(() => {
    if (isLoading || !tokenIdRef.current) return;
    const newOffset = candleOffset + CANDLES_PER_LOAD;
    setCandleOffset(newOffset);
    loadCandles(newOffset, true);
  }, [candleOffset, isLoading, loadCandles]);

  // Draw chart
  useEffect(() => {
    if (!canvasRef.current || candles.length === 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    
    const rightMargin = isMobile ? 55 : 80;
    const chartWidth = width - rightMargin;

    const totalSlots = getVisibleCandleCount(zoom, isMobile);
    const padSlots = getRightPaddingBars(isMobile);
    const candleSlots = Math.max(1, totalSlots - padSlots);

    // TradingView-style viewport calculation:
    // scrollOffset=0 => latest candle is right-aligned (with small future padding)
    // scrollOffset>0 => user scrolled left to older history
    const maxOffset = getMaxOffset(candles.length, zoom, isMobile);
    const clampedOffset = Math.max(0, Math.min(maxOffset, scrollOffset));

    const rightCandleIndex = Math.max(0, candles.length - 1 - Math.round(clampedOffset));
    const leftCandleIndex = Math.max(0, rightCandleIndex - candleSlots + 1);
    const windowCandles = candles.slice(leftCandleIndex, rightCandleIndex + 1);

    if (windowCandles.length === 0) return;
    
    const maxPrice = Math.max(...windowCandles.map(c => c.high_price));
    const minPrice = Math.min(...windowCandles.map(c => c.low_price));
    const priceRange = maxPrice - minPrice || 1;
    // Keep padding small so candles don't look like they have a "blank layer" above
    const padding = priceRange * 0.04;
    // Smaller gap = less "blank blank" feeling between candles
    const candleGap = isMobile ? 1 : 2;
    // Compute width by TOTAL slots (candles + future padding)
    const candleWidth = Math.max(
      isMobile ? 4 : 6,
      (chartWidth - 20) / totalSlots - candleGap
    );
    const chartHeight = height - 30;

    // Draw grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = chartHeight / 4 * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(chartWidth, y);
      ctx.stroke();
      const price = maxPrice + padding - (priceRange + padding * 2) / 4 * i;
      ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
      ctx.font = isMobile ? "8px monospace" : "9px monospace";
      ctx.fillText(formatPrice(price), 2, y + 10);
    }

    // Draw candles:
    // Slots [0..candleSlots-1] are for candles, [candleSlots..totalSlots-1] are future space.
    const candlesInWindow = windowCandles.length;
    const candleStartSlot = Math.max(0, candleSlots - candlesInWindow);

    for (let i = 0; i < candlesInWindow; i++) {
      const candle = windowCandles[i];

      const slotIndex = candleStartSlot + i;
      const x = 15 + slotIndex * (candleWidth + candleGap);
      const openY = chartHeight - (candle.open_price - minPrice + padding) / (priceRange + padding * 2) * chartHeight;
      const closeY = chartHeight - (candle.close_price - minPrice + padding) / (priceRange + padding * 2) * chartHeight;
      const highY = chartHeight - (candle.high_price - minPrice + padding) / (priceRange + padding * 2) * chartHeight;
      const lowY = chartHeight - (candle.low_price - minPrice + padding) / (priceRange + padding * 2) * chartHeight;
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
        const actualCandleIndex = leftCandleIndex + i;
        const pattern = patterns.find(p => p.index === actualCandleIndex);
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

    // Current price line + RIGHT Y-AXIS PRICE LABEL
    if (candles.length > 0) {
      const lastCandle = candles[candles.length - 1];
      const priceY = chartHeight - (lastCandle.close_price - minPrice + padding) / (priceRange + padding * 2) * chartHeight;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, priceY);
      ctx.lineTo(chartWidth, priceY);
      ctx.stroke();
      ctx.setLineDash([]);
      const isUp = lastCandle.close_price >= lastCandle.open_price;
      const labelBgColor = isUp ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 60%)";
      const priceText = formatPrice(lastCandle.close_price);
      const labelWidth = isMobile ? 50 : 70;
      const labelHeight = isMobile ? 18 : 24;
      const labelX = chartWidth + 2;
      const labelY = Math.max(5, Math.min(chartHeight - labelHeight - 20, priceY - labelHeight / 2));
       ctx.fillStyle = labelBgColor;
       ctx.beginPath();
       // Mobile blank-screen fix: some browsers don't support CanvasRenderingContext2D.roundRect
       const r = 3;
       const anyCtx = ctx as any;
       if (typeof anyCtx.roundRect === "function") {
         anyCtx.roundRect(labelX, labelY, labelWidth, labelHeight, r);
       } else {
         const x = labelX;
         const y = labelY;
         const w = labelWidth;
         const h = labelHeight;
         ctx.moveTo(x + r, y);
         ctx.lineTo(x + w - r, y);
         ctx.quadraticCurveTo(x + w, y, x + w, y + r);
         ctx.lineTo(x + w, y + h - r);
         ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
         ctx.lineTo(x + r, y + h);
         ctx.quadraticCurveTo(x, y + h, x, y + h - r);
         ctx.lineTo(x, y + r);
         ctx.quadraticCurveTo(x, y, x + r, y);
         ctx.closePath();
       }
       ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = isMobile ? "bold 9px monospace" : "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillText(priceText, labelX + labelWidth / 2, labelY + (isMobile ? 12 : 15));
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.font = isMobile ? "8px monospace" : "10px monospace";
      ctx.fillText(candleCountdown, labelX + labelWidth / 2, labelY + labelHeight + (isMobile ? 9 : 12));
      ctx.textAlign = "left";
    }
  }, [candles, zoom, scrollOffset, patterns, currentPrice, candleCountdown, isMobile]);

  // Clamp scrollOffset when zoom/candle count changes (prevents zoom-out auto scroll)
  useEffect(() => {
    const maxOffset = getMaxOffset(candles.length, zoom, isMobile);
    setScrollOffset(prev => Math.min(prev, maxOffset));
  }, [candles.length, zoom, isMobile]);

  // Momentum animation
  const animateMomentum = useCallback(() => {
    if (Math.abs(velocityX.current) < 0.1) {
      animationFrame.current = null;
      return;
    }
    
    const maxOffset = getMaxOffset(candles.length, zoom, isMobile);
    
    setScrollOffset(prev => {
      const newOffset = prev + velocityX.current;
      return Math.max(0, Math.min(maxOffset, newOffset));
    });
    
    // Friction
    velocityX.current *= 0.92;
    animationFrame.current = requestAnimationFrame(animateMomentum);
  }, [candles.length, zoom, isMobile]);

  // Mouse wheel zoom (centered zoom)
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.92 : 1.08;
    setZoom(prev => Math.max(0.3, Math.min(5, prev * delta)));
  }, []);

  // Mouse drag - TradingView style: drag LEFT = see older, drag RIGHT = see newer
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
    
    if (dt > 0) {
      velocityX.current = -dx / (isMobile ? 4 : 8); // Track velocity for momentum
    }
    
    lastX.current = e.clientX;
    lastMoveTime.current = now;
    
    const maxOffset = getMaxOffset(candles.length, zoom, isMobile);
    
    // TradingView behavior: drag LEFT (negative dx) = increase offset (older candles)
    // drag RIGHT (positive dx) = decrease offset (newer candles)
    const sensitivity = isMobile ? 4 : 8;
    const offsetChange = -dx / sensitivity;
    
    setScrollOffset(prev => {
      const newOffset = prev + offsetChange;
      
      // Load more candles when approaching oldest loaded edge
      const totalSlots = getVisibleCandleCount(zoom, isMobile);
      const padSlots = getRightPaddingBars(isMobile);
      const candleSlots = Math.max(1, totalSlots - padSlots);
      const loadMoreThreshold = Math.max(0, candles.length - candleSlots - 8);
      if (newOffset >= loadMoreThreshold && !isLoading) {
        loadMoreCandles();
      }
      
      return Math.max(0, Math.min(maxOffset, newOffset));
    });
  }, [candles.length, isLoading, loadMoreCandles, zoom, isMobile]);
  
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
        setZoom(1);
        setScrollOffset(0);
      }
      lastTapTime.current = now;
    } else if (e.touches.length === 2) {
      isDragging.current = false;
      isPinching.current = true;
      lastTouchDistance.current = getTouchDistance(e.touches);
    }
  }, []);
  
  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    
    if (e.touches.length === 1 && isDragging.current && !isPinching.current) {
      const dx = e.touches[0].clientX - lastX.current;
      const now = Date.now();
      const dt = now - lastMoveTime.current;
      
      if (dt > 0) {
        velocityX.current = -dx / 4;
      }
      
      lastX.current = e.touches[0].clientX;
      lastMoveTime.current = now;
      
      const maxOffset = getMaxOffset(candles.length, zoom, isMobile);
      
      // Same as mouse - drag LEFT = older, drag RIGHT = newer
      const sensitivity = 4;
      const offsetChange = -dx / sensitivity;
      
      setScrollOffset(prev => {
        const newOffset = prev + offsetChange;
        
        const totalSlots = getVisibleCandleCount(zoom, isMobile);
        const padSlots = getRightPaddingBars(isMobile);
        const candleSlots = Math.max(1, totalSlots - padSlots);
        const loadMoreThreshold = Math.max(0, candles.length - candleSlots - 8);
        if (newOffset >= loadMoreThreshold && !isLoading) {
          loadMoreCandles();
        }
        
        return Math.max(0, Math.min(maxOffset, newOffset));
      });
    } else if (e.touches.length === 2 && isPinching.current) {
      const distance = getTouchDistance(e.touches);
      if (lastTouchDistance.current > 0) {
        const scale = distance / lastTouchDistance.current;
        setZoom(prev => Math.max(0.3, Math.min(5, prev * scale)));
      }
      lastTouchDistance.current = distance;
    }
  }, [candles.length, isLoading, loadMoreCandles, zoom, isMobile]);
  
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
    setZoom(1);
    setScrollOffset(0);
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
