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
  const [zoom, setZoom] = useState(2); // Default zoom to show last 2-4 hours clearly
  const [pan, setPan] = useState(0);
  const [containerHeight, setContainerHeight] = useState(300);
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
        setCountdown("Launching...");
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

  // Fix mobile height issue - set fixed height based on container
  useEffect(() => {
    if (!containerRef.current) return;
    
    const updateHeight = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        // Fix: Use min height to prevent growing
        setContainerHeight(Math.min(rect.height, 400));
      }
    };
    
    updateHeight();
    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, []);

  useEffect(() => {
    if (!token?.id) return;

    setCandles([]);
    setPan(0);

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
    
    // Fixed dimensions to prevent growing
    const width = rect.width;
    const height = Math.min(rect.height, containerHeight - 50);
    
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, width, height);

    const visibleCandles = Math.floor(candles.length / zoom);
    const startIndex = Math.max(0, Math.min(candles.length - visibleCandles, Math.floor(pan)));
    const endIndex = Math.min(candles.length, startIndex + visibleCandles);
    const displayCandles = candles.slice(startIndex, endIndex);

    if (displayCandles.length === 0) return;

    const maxPrice = Math.max(...displayCandles.map(c => c.high_price));
    const minPrice = Math.min(...displayCandles.map(c => c.low_price));
    const priceRange = maxPrice - minPrice || 1;
    const padding = priceRange * 0.1;

    const candleWidth = Math.max(3, (width / displayCandles.length) - 2);
    const chartHeight = height - 30;

    // Draw grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = (chartHeight / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();

      const price = maxPrice + padding - ((priceRange + padding * 2) / 5) * i;
      ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
      ctx.font = "10px monospace";
      ctx.fillText(formatPrice(price), 5, y + 12);
    }

    // Draw candles (no extra glow)
    displayCandles.forEach((candle, i) => {
      const x = i * (candleWidth + 2);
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

    // Current price line (simple dashed line, NO background box)
    if (candles.length > 0) {
      const lastCandle = candles[candles.length - 1];
      const priceY = chartHeight - ((lastCandle.close_price - minPrice + padding) / (priceRange + padding * 2)) * chartHeight;

      ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, priceY);
      ctx.lineTo(width, priceY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Price text only (no background)
      const isUp = lastCandle.close_price >= lastCandle.open_price;
      ctx.fillStyle = isUp ? "hsl(142, 76%, 50%)" : "hsl(0, 84%, 65%)";
      ctx.font = "11px monospace";
      ctx.fillText(formatPrice(lastCandle.close_price), width - 75, priceY + 4);
    }
  }, [candles, zoom, pan, containerHeight]);

  // Mouse wheel zoom
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(prev => Math.max(0.5, Math.min(10, prev * delta)));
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
    setPan(prev => Math.max(0, prev - (dx * zoom) / 10));
  }, [zoom]);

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
      
      // Double tap detection
      const now = Date.now();
      if (now - lastTapTime.current < 300) {
        setZoom(2);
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
      setPan(prev => Math.max(0, prev - (dx * zoom) / 8));
    } else if (e.touches.length === 2) {
      const distance = getTouchDistance(e.touches);
      if (lastTouchDistance.current > 0) {
        const scale = distance / lastTouchDistance.current;
        setZoom(prev => Math.max(0.5, Math.min(10, prev * scale)));
      }
      lastTouchDistance.current = distance;
    }
  }, [zoom]);

  const handleTouchEnd = useCallback(() => {
    isDragging.current = false;
    lastTouchDistance.current = 0;
  }, []);

  // Zoom buttons
  const zoomIn = () => setZoom(prev => Math.min(10, prev * 1.3));
  const zoomOut = () => setZoom(prev => Math.max(0.5, prev / 1.3));
  const resetZoom = () => { setZoom(2); setPan(0); };

  if (!token) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        Select a token to start trading
      </div>
    );
  }

  return (
    <div ref={containerRef} className="h-full flex flex-col bg-card overflow-hidden" style={{ maxHeight: '400px' }}>
      {/* Launch Pool Countdown */}
      {token?.launch_pool_active && countdown && (
        <div className="bg-warning/20 border-b border-warning/50 px-4 py-2 text-center">
          <span className="text-warning font-bold text-lg">🚀 Launch Pool: {countdown}</span>
        </div>
      )}

      {/* Timeframe buttons */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-border shrink-0">
        <div className="flex gap-1 overflow-x-auto">
          {["1m", "5m", "15m", "1h", "4h", "1D"].map(tf => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-all ${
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
            className="p-1.5 rounded bg-secondary hover:bg-secondary/80 text-foreground"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            onClick={resetZoom}
            className="p-1.5 rounded bg-secondary hover:bg-secondary/80 text-foreground"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            onClick={zoomIn}
            className="p-1.5 rounded bg-secondary hover:bg-secondary/80 text-foreground"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chart canvas - fixed height */}
      <div className="flex-1 p-2 relative touch-none overflow-hidden" style={{ minHeight: '200px', maxHeight: '350px' }}>
        <canvas
          ref={canvasRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          style={{ touchAction: 'none', maxHeight: '100%' }}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        />
        
        {/* Mobile zoom buttons overlay */}
        <div className="absolute bottom-4 right-4 flex flex-col gap-2 md:hidden">
          <button
            onClick={zoomIn}
            className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-lg"
          >
            <Plus className="w-5 h-5" />
          </button>
          <button
            onClick={zoomOut}
            className="w-10 h-10 rounded-full bg-secondary text-foreground flex items-center justify-center shadow-lg border border-border"
          >
            <Minus className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};