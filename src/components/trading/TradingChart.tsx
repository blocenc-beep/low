import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Candle {
  timestamp: string;
  open_price: number;
  high_price: number;
  low_price: number;
  close_price: number;
  volume: number;
}

export const TradingChart = ({ token }: { token: any }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [timeframe, setTimeframe] = useState("1m");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(0);
  const isDragging = useRef(false);
  const lastX = useRef(0);

  useEffect(() => {
    if (!token?.id) return;

    // Clear previous candles when token changes
    setCandles([]);
    setZoom(1);
    setPan(0);

    loadCandles();

    // Refresh candles based on timeframe for smooth updates - OPTIMIZED
    const refreshInterval = timeframe === '1m' ? 5000 : timeframe === '5m' ? 15000 : 60000;
    const interval = setInterval(() => {
      loadCandles();
    }, refreshInterval);

    const channel = supabase
      .channel(`realtime:${token.id}:${timeframe}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "candles",
        filter: `token_id=eq.${token.id}`,
      }, () => {
        loadCandles();
      })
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
      .limit(100);

    if (data && data.length > 0) {
      const newCandles = data.map(c => ({
        timestamp: c.timestamp,
        open_price: parseFloat(String(c.open_price)),
        high_price: parseFloat(String(c.high_price)),
        low_price: parseFloat(String(c.low_price)),
        close_price: parseFloat(String(c.close_price)),
        volume: parseFloat(String(c.volume)),
      }));
      setCandles(newCandles);
    }
  };

  useEffect(() => {
    if (!canvasRef.current || candles.length === 0) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    const visibleCandles = Math.floor(candles.length / zoom);
    const startIndex = Math.max(0, Math.min(candles.length - visibleCandles, Math.floor(pan)));
    const endIndex = Math.min(candles.length, startIndex + visibleCandles);
    const displayCandles = candles.slice(startIndex, endIndex);

    if (displayCandles.length === 0) return;

    const maxPrice = Math.max(...displayCandles.map(c => c.high_price));
    const minPrice = Math.min(...displayCandles.map(c => c.low_price));
    const priceRange = maxPrice - minPrice || 1;

    const candleWidth = Math.max(4, (width / displayCandles.length) - 2);
    const chartHeight = height - 40;

    // Draw price grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = (chartHeight / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();

      const price = maxPrice - (priceRange / 5) * i;
      ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
      ctx.font = "10px monospace";
      ctx.fillText(price.toFixed(2), 5, y + 12);
    }

    // Draw candles
    displayCandles.forEach((candle, i) => {
      const x = i * (candleWidth + 2);
      const openY = chartHeight - ((candle.open_price - minPrice) / priceRange) * chartHeight;
      const closeY = chartHeight - ((candle.close_price - minPrice) / priceRange) * chartHeight;
      const highY = chartHeight - ((candle.high_price - minPrice) / priceRange) * chartHeight;
      const lowY = chartHeight - ((candle.low_price - minPrice) / priceRange) * chartHeight;

      const isGreen = candle.close_price >= candle.open_price;
      ctx.fillStyle = isGreen ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 60%)";
      ctx.strokeStyle = isGreen ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 60%)";

      ctx.beginPath();
      ctx.moveTo(x + candleWidth / 2, highY);
      ctx.lineTo(x + candleWidth / 2, lowY);
      ctx.lineWidth = 1;
      ctx.stroke();

      const bodyTop = Math.min(openY, closeY);
      const bodyHeight = Math.abs(closeY - openY) || 1;
      ctx.fillRect(x, bodyTop, candleWidth, bodyHeight);
    });

    // Current price line
    if (candles.length > 0) {
      const lastCandle = candles[candles.length - 1];
      const priceY = chartHeight - ((lastCandle.close_price - minPrice) / priceRange) * chartHeight;

      ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(0, priceY);
      ctx.lineTo(width, priceY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "hsl(142, 76%, 36%)";
      ctx.fillRect(width - 80, priceY - 10, 75, 20);
      ctx.fillStyle = "#fff";
      ctx.font = "12px monospace";
      ctx.fillText(lastCandle.close_price.toFixed(2), width - 75, priceY + 4);
    }
  }, [candles, zoom, pan]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom((prev) => Math.max(0.5, Math.min(5, prev * delta)));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true;
    lastX.current = e.clientX;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current) return;
    const dx = e.clientX - lastX.current;
    lastX.current = e.clientX;
    setPan((prev) => Math.max(0, prev - (dx * zoom) / 10));
  };

  const handleMouseUp = () => {
    isDragging.current = false;
  };

  if (!token) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        Select a token to start trading
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-card">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border">
        <div className="flex gap-2">
          {["1m", "5m", "15m", "1h", "4h", "1D"].map(tf => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-3 py-1 text-xs rounded transition-colors ${
                timeframe === tf
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 p-2 relative">
        <canvas
          ref={canvasRef}
          width={1200}
          height={600}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        />
        
        {/* Mobile Zoom Controls */}
        <div className="absolute bottom-4 right-4 flex flex-col gap-2 lg:hidden">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setZoom((prev) => Math.min(5, prev * 1.2))}
            className="w-10 h-10 p-0"
          >
            <ZoomIn className="w-4 h-4" />
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setZoom((prev) => Math.max(0.5, prev * 0.8))}
            className="w-10 h-10 p-0"
          >
            <ZoomOut className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};
