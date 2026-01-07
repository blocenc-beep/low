import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice } from "@/lib/formatNumber";
import { Maximize2, Navigation } from "lucide-react";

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

export const TradingChart = ({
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
  const [zoom, setZoom] = useState(0.8);
  const [pan, setPan] = useState(0);
  const [candleCountdown, setCandleCountdown] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  const [patterns, setPatterns] = useState<CandlePattern[]>([]);
  const [currentPrice, setCurrentPrice] = useState(0);
  const [isScrolledAway, setIsScrolledAway] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [candleOffset, setCandleOffset] = useState(0);

  // Touch handling refs
  const isDragging = useRef(false);
  const lastX = useRef(0);
  const lastTouchDistance = useRef(0);
  const lastTapTime = useRef(0);
  const isPinching = useRef(false);
  const loadingRef = useRef(false);
  const timeframeRef = useRef(timeframe);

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
          secondsRemaining = (5 - (now.getMinutes() % 5)) * 60 - now.getSeconds();
          break;
        case "15m":
          secondsRemaining = (15 - (now.getMinutes() % 15)) * 60 - now.getSeconds();
          break;
        case "1h":
          secondsRemaining = (60 - now.getMinutes()) * 60 - now.getSeconds();
          break;
        case "4h":
          secondsRemaining = ((4 - (now.getHours() % 4)) * 60 - now.getMinutes()) * 60 - now.getSeconds();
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

  // Live price update every 5 seconds
  useEffect(() => {
    if (!token?.id) return;

    const updateCurrentCandle = async () => {
      const { data: latestToken } = await supabase
        .from("tokens")
        .select("current_price")
        .eq("id", token.id)
        .single();

      if (latestToken) {
        const newPrice = parseFloat(String(latestToken.current_price));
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
      }
    };

    const interval = setInterval(updateCurrentCandle, 5000);
    updateCurrentCandle();

    return () => clearInterval(interval);
  }, [token?.id]);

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
      }
      else if (lowerWick > bodySize * 2 && upperWick < bodySize * 0.5) {
        detected.push({ index: i, type: 'hammer', label: 'Hammer' });
      }
      else if (prev.close_price < prev.open_price &&
        curr.close_price > curr.open_price &&
        curr.open_price < prev.close_price && curr.close_price > prev.open_price) {
        detected.push({ index: i, type: 'engulfing_bullish', label: 'Bullish Engulfing' });
      }
      else if (prev.close_price > prev.open_price &&
        curr.close_price < curr.open_price &&
        curr.open_price > prev.close_price && curr.close_price < prev.open_price) {
        detected.push({ index: i, type: 'engulfing_bearish', label: 'Bearish Engulfing' });
      }
    }
    setPatterns(detected);
  }, []);

  // Load candles with pagination
  const loadCandles = useCallback(async (offset = 0, append = false) => {
    if (!token?.id || loadingRef.current) return;
    
    loadingRef.current = true;
    setIsLoading(true);
    
    const currentTimeframe = timeframeRef.current;
    
    const { data } = await supabase
      .from("candles")
      .select("*")
      .eq("token_id", token.id)
      .eq("timeframe", currentTimeframe)
      .order("timestamp", { ascending: false })
      .range(offset, offset + CANDLES_PER_LOAD - 1);
    
    // Only update if timeframe hasn't changed during fetch
    if (timeframeRef.current === currentTimeframe && data) {
      const mappedCandles = data.map(c => ({
        timestamp: c.timestamp,
        open_price: parseFloat(String(c.open_price)),
        high_price: parseFloat(String(c.high_price)),
        low_price: parseFloat(String(c.low_price)),
        close_price: parseFloat(String(c.close_price)),
        volume: parseFloat(String(c.volume))
      })).reverse(); // Reverse to oldest-first order
      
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
    
    loadingRef.current = false;
    setIsLoading(false);
  }, [token?.id, detectPatterns]);

  // Handle timeframe change with debounce
  const handleTimeframeChange = useCallback((newTimeframe: string) => {
    if (newTimeframe === timeframe || loadingRef.current) return;
    
    // Reset state immediately
    setCandles([]);
    setPan(0);
    setZoom(1);
    setPatterns([]);
    setCandleOffset(0);
    
    timeframeRef.current = newTimeframe;
    setTimeframe(newTimeframe);
  }, [timeframe]);

  // Load candles and set up realtime
  useEffect(() => {
    if (!token?.id) return;
    
    timeframeRef.current = timeframe;
    setCandleOffset(0);
    loadCandles(0, false);

    const tradesChannel = supabase
      .channel(`trades:${token.id}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "trades",
        filter: `token_id=eq.${token.id}`
      }, (payload) => {
        const tradePrice = parseFloat(String(payload.new.price));
        setCurrentPrice(tradePrice);
        
        setCandles(prev => {
          if (prev.length === 0) return prev;
          const updated = [...prev];
          const lastIdx = updated.length - 1;
          const last = { ...updated[lastIdx] };
          
          last.close_price = tradePrice;
          last.high_price = Math.max(last.high_price, tradePrice);
          last.low_price = Math.min(last.low_price, tradePrice);
          
          updated[lastIdx] = last;
          return updated;
        });
      })
      .subscribe();

    const candleChannel = supabase
      .channel(`candles:${token.id}:${timeframe}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "candles",
        filter: `token_id=eq.${token.id}`
      }, () => loadCandles(0, false))
      .subscribe();

    const refreshInterval = timeframe === '1m' ? 10000 : timeframe === '5m' ? 30000 : 60000;
    const interval = setInterval(() => loadCandles(0, false), refreshInterval);

    return () => {
      clearInterval(interval);
      supabase.removeChannel(tradesChannel);
      supabase.removeChannel(candleChannel);
    };
  }, [token?.id, timeframe, loadCandles]);

  // Track if scrolled away from current candle
  useEffect(() => {
    setIsScrolledAway(pan < -5);
  }, [pan]);

  // Load more candles when scrolling left
  const loadMoreCandles = useCallback(() => {
    if (isLoading || !token?.id) return;
    const newOffset = candleOffset + CANDLES_PER_LOAD;
    setCandleOffset(newOffset);
    loadCandles(newOffset, true);
  }, [candleOffset, isLoading, token?.id, loadCandles]);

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
    
    const baseVisibleCandles = isMobile ? 40 : 30;
    const maxVisibleCandles = 120;
    const minVisibleCandles = isMobile ? 8 : 5;
    const visibleCandles = Math.max(minVisibleCandles, Math.min(maxVisibleCandles, Math.floor(baseVisibleCandles / zoom)));
    
    const startIndex = Math.max(0, Math.min(candles.length - visibleCandles, candles.length - visibleCandles + Math.floor(pan)));
    const endIndex = Math.min(candles.length, startIndex + visibleCandles);
    const displayCandles = candles.slice(startIndex, endIndex);
    if (displayCandles.length === 0) return;
    
    const maxPrice = Math.max(...displayCandles.map(c => c.high_price));
    const minPrice = Math.min(...displayCandles.map(c => c.low_price));
    const priceRange = maxPrice - minPrice || 1;
    const padding = priceRange * 0.1;
    
    const candleGap = isMobile ? 2 : 4;
    const candleWidth = Math.max(isMobile ? 4 : 6, (chartWidth - 20) / displayCandles.length - candleGap);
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

    // Draw candles
    displayCandles.forEach((candle, i) => {
      const x = 15 + i * (candleWidth + candleGap);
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
        const realIndex = startIndex + i;
        const pattern = patterns.find(p => p.index === realIndex);
        if (pattern) {
          const markerY = highY - 15;
          ctx.beginPath();
          ctx.arc(x + candleWidth / 2, markerY, 4, 0, Math.PI * 2);
          ctx.fillStyle = pattern.type.includes('bullish') || pattern.type === 'hammer' 
            ? 'hsl(142, 76%, 50%)' 
            : pattern.type.includes('bearish') ? 'hsl(0, 84%, 60%)' : 'hsl(45, 90%, 50%)';
          ctx.fill();
          ctx.font = "bold 8px sans-serif";
          ctx.fillStyle = "rgba(255,255,255,0.8)";
          ctx.textAlign = "center";
          const shortLabel = pattern.type === 'doji' ? 'D' : pattern.type === 'hammer' ? 'H' 
            : pattern.type === 'engulfing_bullish' ? '↑' : '↓';
          ctx.fillText(shortLabel, x + candleWidth / 2, markerY + 3);
          ctx.textAlign = "left";
        }
      }
    });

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
      ctx.roundRect(labelX, labelY, labelWidth, labelHeight, 3);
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
  }, [candles, zoom, pan, patterns, currentPrice, candleCountdown, isMobile]);

  // Mouse wheel zoom
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(prev => Math.max(0.25, Math.min(6, prev * delta)));
  }, []);

  // Mouse drag - FIXED DIRECTION (drag right = go back in time)
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    isDragging.current = true;
    lastX.current = e.clientX;
  }, []);
  
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging.current) return;
    const dx = e.clientX - lastX.current;
    lastX.current = e.clientX;
    // Fixed: positive dx (drag right) = negative pan (go back in time)
    setPan(prev => {
      const newPan = Math.max(-(candles.length - 5), Math.min(0, prev + dx / 15));
      // Load more candles when scrolled to left edge
      if (newPan <= -(candles.length - 20) && !isLoading) {
        loadMoreCandles();
      }
      return newPan;
    });
  }, [candles.length, isLoading, loadMoreCandles]);
  
  const handleMouseUp = useCallback(() => {
    isDragging.current = false;
  }, []);

  // Touch handlers - FIXED DIRECTION
  const getTouchDistance = (touches: React.TouchList) => {
    if (touches.length < 2) return 0;
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      isDragging.current = true;
      isPinching.current = false;
      lastX.current = e.touches[0].clientX;
      const now = Date.now();
      if (now - lastTapTime.current < 300) {
        setZoom(0.8);
        setPan(0);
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
      lastX.current = e.touches[0].clientX;
      // Fixed: swipe right = go back in time (natural scroll direction)
      setPan(prev => {
        const newPan = Math.max(-(candles.length - 5), Math.min(0, prev + dx / 8));
        if (newPan <= -(candles.length - 20) && !isLoading) {
          loadMoreCandles();
        }
        return newPan;
      });
    } else if (e.touches.length === 2 && isPinching.current) {
      const distance = getTouchDistance(e.touches);
      if (lastTouchDistance.current > 0) {
        const scale = distance / lastTouchDistance.current;
        setZoom(prev => Math.max(0.2, Math.min(4, prev * scale)));
      }
      lastTouchDistance.current = distance;
    }
  }, [candles.length, isLoading, loadMoreCandles]);

  const handleTouchEnd = useCallback(() => {
    isDragging.current = false;
    isPinching.current = false;
    lastTouchDistance.current = 0;
  }, []);

  // Snap back to current candle
  const snapToCurrentCandle = useCallback(() => {
    setPan(0);
  }, []);

  const resetZoom = () => {
    setZoom(0.8);
    setPan(0);
  };

  if (!token) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        Select a token to view chart
      </div>
    );
  }

  if (token.status === 'launch_pool' && token.launch_pool_active) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        <div className="text-center">
          <div className="text-4xl mb-4">🚀</div>
          <div className="text-lg font-semibold text-primary">Launch Pool Active</div>
          <div className="text-sm text-muted-foreground">Chart will be available after trading begins</div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col" ref={containerRef}>
      {/* Timeframe Selector - Fixed Visibility */}
      <div className="flex gap-1.5 p-2 border-b border-border overflow-x-auto bg-background/95 backdrop-blur-sm shrink-0">
        {["1m", "5m", "15m", "1h", "4h", "1D"].map((tf) => (
          <button
            key={tf}
            onClick={() => handleTimeframeChange(tf)}
            disabled={isLoading}
            className={`px-3 py-1.5 text-xs rounded-md font-medium transition-all whitespace-nowrap shadow-sm ${
              timeframe === tf
                ? "bg-primary text-primary-foreground shadow-md"
                : "bg-secondary/80 text-foreground hover:bg-secondary border border-border/50"
            } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {tf}
          </button>
        ))}
        <button
          onClick={resetZoom}
          className="ml-auto px-2.5 py-1.5 text-xs rounded-md bg-secondary/80 text-foreground hover:bg-secondary border border-border/50 shadow-sm"
          title="Reset zoom"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Chart */}
      <div className="flex-1 relative">
        {isLoading && candles.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/50">
            <div className="text-muted-foreground">Loading...</div>
          </div>
        )}
        <canvas
          ref={canvasRef}
          className="w-full h-full touch-none"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        />
        
        {/* Snap to Now button on mobile */}
        {isMobile && isScrolledAway && (
          <button
            onClick={snapToCurrentCandle}
            className="absolute bottom-4 right-4 bg-primary text-primary-foreground px-3 py-2 rounded-lg shadow-lg flex items-center gap-2 text-sm font-medium"
          >
            <Navigation className="w-4 h-4" />
            Snap to Now
          </button>
        )}
      </div>
    </div>
  );
};
