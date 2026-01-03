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
  const [zoom, setZoom] = useState(0.8); // Better default zoom for mobile
  const [pan, setPan] = useState(0);
  const [candleCountdown, setCandleCountdown] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  const [patterns, setPatterns] = useState<CandlePattern[]>([]);
  const [currentPrice, setCurrentPrice] = useState(0);
  const [isScrolledAway, setIsScrolledAway] = useState(false);

  // Touch handling refs
  const isDragging = useRef(false);
  const lastX = useRef(0);
  const lastTouchDistance = useRef(0);
  const lastTapTime = useRef(0);
  const isPinching = useRef(false);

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

  // Per-second live update for current candle (every 5 seconds)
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

    // Update every 5 seconds as requested
    const interval = setInterval(updateCurrentCandle, 5000);
    updateCurrentCandle();

    return () => clearInterval(interval);
  }, [token?.id]);

  // Load candles and set up realtime
  useEffect(() => {
    if (!token?.id) return;
    setCandles([]);
    setPan(0);
    setZoom(1);
    loadCandles();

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
      }, loadCandles)
      .subscribe();

    const refreshInterval = timeframe === '1m' ? 10000 : timeframe === '5m' ? 30000 : 60000;
    const interval = setInterval(loadCandles, refreshInterval);

    return () => {
      clearInterval(interval);
      supabase.removeChannel(tradesChannel);
      supabase.removeChannel(candleChannel);
    };
  }, [token?.id, timeframe]);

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

  const loadCandles = async () => {
    if (!token?.id) return;
    const { data } = await supabase
      .from("candles")
      .select("*")
      .eq("token_id", token.id)
      .eq("timeframe", timeframe)
      .order("timestamp", { ascending: true })
      .limit(500);
      
    if (data && data.length > 0) {
      const mappedCandles = data.map(c => ({
        timestamp: c.timestamp,
        open_price: parseFloat(String(c.open_price)),
        high_price: parseFloat(String(c.high_price)),
        low_price: parseFloat(String(c.low_price)),
        close_price: parseFloat(String(c.close_price)),
        volume: parseFloat(String(c.volume))
      }));
      setCandles(mappedCandles);
      detectPatterns(mappedCandles);
      
      if (mappedCandles.length > 0) {
        setCurrentPrice(mappedCandles[mappedCandles.length - 1].close_price);
      }
    }
  };

  // Track if scrolled away from current candle
  useEffect(() => {
    setIsScrolledAway(pan < -5);
  }, [pan]);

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

    // NO black background on right - chart uses full width, just leave space for price label overlay
    const rightMargin = isMobile ? 52 : 75;
    const chartWidth = width - rightMargin;
    
    // Allow up to 200 candles on max zoom out
    const baseVisibleCandles = isMobile ? 35 : 30;
    const maxVisibleCandles = 200;
    const minVisibleCandles = isMobile ? 8 : 5;
    const visibleCandles = Math.max(minVisibleCandles, Math.min(maxVisibleCandles, Math.floor(baseVisibleCandles / zoom)));
    
    // Better default view - ensure current candle + price label visible with offset
    const defaultOffset = isMobile ? 3 : 2; // Leave space so candles don't get hidden behind price label
    const startIndex = Math.max(0, Math.min(candles.length - visibleCandles, candles.length - visibleCandles - defaultOffset + Math.floor(pan)));
    const endIndex = Math.min(candles.length, startIndex + visibleCandles);
    const displayCandles = candles.slice(startIndex, endIndex);
    if (displayCandles.length === 0) return;
    
    const maxPrice = Math.max(...displayCandles.map(c => c.high_price));
    const minPrice = Math.min(...displayCandles.map(c => c.low_price));
    const priceRange = maxPrice - minPrice || 1;
    const padding = priceRange * 0.1;
    
    // Better candle sizing for mobile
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
      // Price labels on left (smaller for mobile)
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

      // Pattern markers (skip on mobile for cleaner view)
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
      
      // Dashed price line across chart
      ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, priceY);
      ctx.lineTo(chartWidth, priceY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Live price label on RIGHT Y-axis (smaller and compact for mobile)
      const isUp = lastCandle.close_price >= lastCandle.open_price;
      const labelBgColor = isUp ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 60%)";
      const priceText = formatPrice(lastCandle.close_price);
      
      // Smaller label for mobile
      const labelWidth = isMobile ? 50 : 70;
      const labelHeight = isMobile ? 18 : 24;
      const labelX = chartWidth + 2;
      const labelY = Math.max(5, Math.min(chartHeight - labelHeight - 20, priceY - labelHeight / 2));
      
      // Price label background
      ctx.fillStyle = labelBgColor;
      ctx.beginPath();
      ctx.roundRect(labelX, labelY, labelWidth, labelHeight, 3);
      ctx.fill();
      
      // Price text
      ctx.fillStyle = "#ffffff";
      ctx.font = isMobile ? "bold 9px monospace" : "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillText(priceText, labelX + labelWidth / 2, labelY + (isMobile ? 12 : 15));
      
      // Countdown timer below price label
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.font = isMobile ? "8px monospace" : "10px monospace";
      ctx.fillText(candleCountdown, labelX + labelWidth / 2, labelY + labelHeight + (isMobile ? 9 : 12));
      ctx.textAlign = "left";
    }
  }, [candles, zoom, pan, patterns, currentPrice, candleCountdown, isMobile]);

  // Mouse wheel zoom - anchor to right
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(prev => Math.max(0.25, Math.min(6, prev * delta)));
  }, []);

  // Mouse drag for smooth left-scroll history
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    isDragging.current = true;
    lastX.current = e.clientX;
  }, []);
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging.current) return;
    const dx = e.clientX - lastX.current;
    lastX.current = e.clientX;
    // FIXED: Natural scroll direction - drag right = go right (see newer candles)
    setPan(prev => Math.max(-(candles.length - 5), Math.min(10, prev + dx / 15)));
  }, [candles.length]);
  const handleMouseUp = useCallback(() => {
    isDragging.current = false;
  }, []);

  // Touch handlers - Bybit-style (no auto-scroll, manual only)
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
      // Double tap to reset
      const now = Date.now();
      if (now - lastTapTime.current < 300) {
        // Double tap reset - use better default zoom showing candles clearly
        setZoom(0.7);
        setPan(3); // Slight offset so price label doesn't hide current candle
      }
      lastTapTime.current = now;
    } else if (e.touches.length === 2) {
      // Pinch zoom - stop dragging, start pinching
      isDragging.current = false;
      isPinching.current = true;
      lastTouchDistance.current = getTouchDistance(e.touches);
    }
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    if (e.touches.length === 1 && isDragging.current && !isPinching.current) {
      // FIXED: Natural scroll direction - swipe left = see older candles, swipe right = see newer
      const dx = e.touches[0].clientX - lastX.current;
      lastX.current = e.touches[0].clientX;
      // Allow slight positive pan to ensure current candle visible
      setPan(prev => Math.max(-(candles.length - 5), Math.min(10, prev + dx / 10)));
    } else if (e.touches.length === 2 && isPinching.current) {
      // Pinch zoom - anchored to right, allow more zoom out for 200 candles
      const distance = getTouchDistance(e.touches);
      if (lastTouchDistance.current > 0) {
        const scale = distance / lastTouchDistance.current;
        setZoom(prev => Math.max(0.15, Math.min(4, prev * scale)));
      }
      lastTouchDistance.current = distance;
    }
  }, [candles.length]);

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
        Select a token to start trading
      </div>
    );
  }

  const isLaunchPool = token?.launch_pool_active && token?.status === 'launch_pool';

  return (
    <div ref={containerRef} className="h-full flex flex-col bg-card overflow-hidden">
      {/* Timeframe buttons */}
      <div className="flex items-center justify-between px-3 py-1 border-b border-border shrink-0">
        <div className="flex gap-1 overflow-x-auto">
          {["1m", "5m", "15m", "1h", "4h", "1D"].map(tf => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-2 py-1 text-xs font-medium rounded transition-all ${
                timeframe === tf 
                  ? "bg-primary text-primary-foreground" 
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
        
        <div className="flex items-center gap-2">
          {/* Show current price + countdown inline for mobile */}
          <div className="text-xs font-mono text-muted-foreground">
            {candleCountdown}
          </div>
          {!isMobile && (
            <button onClick={resetZoom} className="p-1 rounded bg-secondary hover:bg-secondary/80 text-foreground">
              <Maximize2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Chart canvas with snap-to-current button */}
      <div className="flex-1 p-1 relative touch-none min-h-0">
        {isLaunchPool && !candles.length ? (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground">
            <div className="text-center">
              <div className="text-3xl font-bold text-amber-400 mb-1">
                ${formatPrice(parseFloat(token.market_price || token.current_price || 0))}
              </div>
              <div className="text-xs">Trading starts after launch pool ends</div>
            </div>
          </div>
        ) : (
          <>
            <canvas
              ref={canvasRef}
              className="w-full h-full cursor-grab active:cursor-grabbing"
              style={{ touchAction: 'none' }}
              onWheel={handleWheel}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            />
            
            {/* Snap to current candle button - shows when scrolled away */}
            {isMobile && isScrolledAway && (
              <button
                onClick={snapToCurrentCandle}
                className="absolute right-1 bottom-1 bg-primary/90 hover:bg-primary text-primary-foreground px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 shadow-lg animate-pulse"
              >
                <Navigation className="w-3 h-3" />
                <span>Now</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
