import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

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

  useEffect(() => {
    if (!token?.id) return;

    loadCandles();

    const channel = supabase
      .channel(`candles-${token.id}`)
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

    if (data) {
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

  useEffect(() => {
    if (!canvasRef.current || candles.length === 0) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    const maxPrice = Math.max(...candles.map(c => c.high_price));
    const minPrice = Math.min(...candles.map(c => c.low_price));
    const priceRange = maxPrice - minPrice;

    const candleWidth = Math.max(4, (width / candles.length) - 2);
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
    candles.forEach((candle, i) => {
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
  }, [candles]);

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
      <div className="flex-1 p-2">
        <canvas
          ref={canvasRef}
          width={1200}
          height={600}
          className="w-full h-full"
        />
      </div>
    </div>
  );
};
