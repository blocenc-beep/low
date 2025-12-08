import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice } from "@/lib/formatNumber";
import { Plus, Minus, Maximize2 } from "lucide-react";

interface Candle {
  timestamp: string;
  open_price: number;
  high_price: number;
  low_price: number;
  close_price: number;
  volume: number;
}

export const TradingChart = ({ token, showCountdown }: { token: any; showCountdown?: boolean }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [timeframe, setTimeframe] = useState("1m");
  const [zoom, setZoom] = useState(1); // 1 = show 10-20 candles default
  const [pan, setPan] = useState(0);
  const [countdown, setCountdown] = useState("");
  
  // Touch handling refs
  const isDragging = useRef(false);
  const lastX = useRef(0);
  const lastTouchDistance = useRef(0);
  const lastTapTime = useRef(0);

  // Countdown timer for launch pool
  useEffect(() => {
    if (!token?.launch_pool_active || !token?.launch_pool_end_time) {
      setCountdown("");
      return;
    }

    const updateCountdown = () => {
      const endTime = new Date(token.launch_pool_end_time).getTime();
      const now = Date.now();
      const diff = endTime - now;

      if (diff <= 0) {
        setCountdown("");
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const secs = Math.floor((diff % (1000 * 60)) / 1000);
      setCountdown(`${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [token?.launch_pool_active, token?.launch_pool_end_time]);

  useEffect(() => {
    if (!token?.id) return;

    setCandles([]);
    setPan(0);
    setZoom(1); // Reset zoom for new token

    loadCandles();

    const refreshInterval = timeframe === '1m' ? 5000 : timeframe === '5m' ? 15000 : 60000;
    const interval = setInterval(loadCandles, refreshInterval);

    const channel = supabase
      .channel(`realtime:${token.id}:${timeframe}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "candles",
        filter: `token_id=eq.${token.id}`,
      }, loadCandles)
      .subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [token?.id, timeframe]);

  const loadCandles = async () => {
    if (!token?.id) return;

    const { data } = await supabase
      .from("candles")
      .select("*")
      .eq("token_id", token.id)
      .eq("timeframe", timeframe)
      .order("timestamp", { ascending: true })
      .limit(200);

    if (data && data.length > 0) {
      setCandles(data.map(c => ({
        timestamp: c.timestamp,
        open_price: parseFloat(String(c.open_price)),
        high_price: parseFloat(String(c.high_price)),
        low_price: parseFloat(String(c.low_price)),
        close_price: parseFloat(String(c.close_price)),
        volume: parseFloat(String(c.volume)),
      })));
    }
  };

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

    // Default zoom shows 10-20 candles clearly
    const baseVisibleCandles = 15;
    const visibleCandles = Math.max(5, Math.floor(baseVisibleCandles / zoom));
    const startIndex = Math.max(0, Math.min(candles.length - visibleCandles, candles.length - visibleCandles + Math.floor(pan)));
    const endIndex = Math.min(candles.length, startIndex + visibleCandles);
    const displayCandles = candles.slice(startIndex, endIndex);

    if (displayCandles.length === 0) return;

    const maxPrice = Math.max(...displayCandles.map(c => c.high_price));
    const minPrice = Math.min(...displayCandles.map(c => c.low_price));
    const priceRange = maxPrice - minPrice || 1;
    const padding = priceRange * 0.1;

    const candleWidth = Math.max(6, (width - 60) / displayCandles.length - 4);
    const chartHeight = height - 30;

    // Draw grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = (chartHeight / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();

      const price = maxPrice + padding - ((priceRange + padding * 2) / 4) * i;
      ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
      ctx.font = "9px monospace";
      ctx.fillText(formatPrice(price), 5, y + 10);
    }

    // Draw candles (no effects)
    displayCandles.forEach((candle, i) => {
      const x = 40 + i * (candleWidth + 4);
      const openY = chartHeight - ((candle.open_price - minPrice + padding) / (priceRange + padding * 2)) * chartHeight;
      const closeY = chartHeight - ((candle.close_price - minPrice + padding) / (priceRange + padding * 2)) * chartHeight;
      const highY = chartHeight - ((candle.high_price - minPrice + padding) / (priceRange + padding * 2)) * chartHeight;
      const lowY = chartHeight - ((candle.low_price - minPrice + padding) / (priceRange + padding * 2)) * chartHeight;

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
    });

    // Current price line (simple dashed line, NO background)
    if (candles.length > 0) {
      const lastCandle = candles[candles.length - 1];
      const priceY = chartHeight - ((lastCandle.close_price - minPrice + padding) / (priceRange + padding * 2)) * chartHeight;

      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(0, priceY);
      ctx.lineTo(width, priceY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Price text only (no background box)
      const isUp = lastCandle.close_price >= lastCandle.open_price;
      ctx.fillStyle = isUp ? "hsl(142, 76%, 50%)" : "hsl(0, 84%, 65%)";
      ctx.font = "bold 10px monospace";
      ctx.fillText(formatPrice(lastCandle.close_price), width - 65, priceY - 3);
    }
  }, [candles, zoom, pan]);

  // Mouse wheel zoom
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(prev => Math.max(0.3, Math.min(5, prev * delta)));
  }, []);

  // Mouse drag
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    isDragging.current = true;
    lastX.current = e.clientX;
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging.current) return;
    const dx = e.clientX - lastX.current;
    lastX.current = e.clientX;
    setPan(prev => prev - (dx / 20));
  }, []);

  const handleMouseUp = useCallback(() => {
    isDragging.current = false;
  }, []);

  // Touch handlers for mobile
  const getTouchDistance = (touches: React.TouchList) => {
    if (touches.length < 2) return 0;
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      isDragging.current = true;
      lastX.current = e.touches[0].clientX;
      
      // Double tap detection - reset zoom
      const now = Date.now();
      if (now - lastTapTime.current < 300) {
        setZoom(1);
        setPan(0);
      }
      lastTapTime.current = now;
    } else if (e.touches.length === 2) {
      isDragging.current = false;
      lastTouchDistance.current = getTouchDistance(e.touches);
    }
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    
    if (e.touches.length === 1 && isDragging.current) {
      const dx = e.touches[0].clientX - lastX.current;
      lastX.current = e.touches[0].clientX;
      setPan(prev => prev - (dx / 15));
    } else if (e.touches.length === 2) {
      const distance = getTouchDistance(e.touches);
      if (lastTouchDistance.current > 0) {
        const scale = distance / lastTouchDistance.current;
        setZoom(prev => Math.max(0.3, Math.min(5, prev * scale)));
      }
      lastTouchDistance.current = distance;
    }
  }, []);

  const handleTouchEnd = useCallback(() => {
    isDragging.current = false;
    lastTouchDistance.current = 0;
  }, []);

  // Zoom buttons
  const zoomIn = () => setZoom(prev => Math.min(5, prev * 1.3));
  const zoomOut = () => setZoom(prev => Math.max(0.3, prev / 1.3));
  const resetZoom = () => { setZoom(1); setPan(0); };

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
      {/* Launch Pool - Show price and countdown */}
      {isLaunchPool && countdown && (
        <div className="bg-gradient-to-r from-amber-500/20 to-orange-500/20 border-b border-amber-500/30 px-4 py-3 text-center">
          <div className="text-2xl font-bold text-amber-400 mb-1">
            ${formatPrice(parseFloat(token.market_price || token.current_price || 0))}
          </div>
          <div className="text-sm text-amber-300">
            🚀 Launch Pool: <span className="font-mono">{countdown}</span>
          </div>
        </div>
      )}

      {/* Timeframe buttons */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border shrink-0">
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
        
        {/* Zoom controls */}
        <div className="flex items-center gap-1">
          <button
            onClick={zoomOut}
            className="p-1 rounded bg-secondary hover:bg-secondary/80 text-foreground"
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            onClick={resetZoom}
            className="p-1 rounded bg-secondary hover:bg-secondary/80 text-foreground"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
          <button
            onClick={zoomIn}
            className="p-1 rounded bg-secondary hover:bg-secondary/80 text-foreground"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Chart canvas - FIXED HEIGHT for mobile */}
      <div className="flex-1 p-2 relative touch-none" style={{ height: '250px', minHeight: '200px', maxHeight: '300px' }}>
        {isLaunchPool && !candles.length ? (
          // During launch pool with no candles, show waiting state
          <div className="w-full h-full flex items-center justify-center text-muted-foreground">
            <div className="text-center">
              <div className="text-4xl font-bold text-amber-400 mb-2">
                ${formatPrice(parseFloat(token.market_price || token.current_price || 0))}
              </div>
              <div className="text-sm">Trading starts after launch pool ends</div>
            </div>
          </div>
        ) : (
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
        )}
        
        {/* Mobile zoom buttons */}
        <div className="absolute bottom-2 right-2 flex flex-col gap-1 md:hidden">
          <button
            onClick={zoomIn}
            className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-lg text-sm"
          >
            +
          </button>
          <button
            onClick={zoomOut}
            className="w-8 h-8 rounded-full bg-secondary text-foreground flex items-center justify-center shadow-lg border border-border text-sm"
          >
            -
          </button>
        </div>
      </div>
    </div>
  );
};