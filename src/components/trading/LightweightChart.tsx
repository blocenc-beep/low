import { useEffect, useRef, useState, useCallback, memo } from "react";
import { createChart, IChartApi, ISeriesApi, CandlestickData, Time, CandlestickSeries } from 'lightweight-charts';
import { supabase } from "@/integrations/supabase/client";
import { cacheCandles, getCachedCandles, getLatestCachedCandleTimestamp } from "@/lib/indexedDB";

interface LightweightChartProps {
  token: any;
}

const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1D'];

export const LightweightChart = memo(({ token }: LightweightChartProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const [timeframe, setTimeframe] = useState('1m');
  const [isLoading, setIsLoading] = useState(true);
  const [countdown, setCountdown] = useState('');
  const [currentPrice, setCurrentPrice] = useState(0);
  const isPausedRef = useRef(false);
  const lastDataRef = useRef<CandlestickData[]>([]);
  const currentTimeframeRef = useRef(timeframe);

  // Keep ref in sync
  useEffect(() => {
    currentTimeframeRef.current = timeframe;
  }, [timeframe]);

  // Countdown timer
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
      setCountdown(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [timeframe]);

  // Initialize chart
  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { color: 'transparent' },
        textColor: 'rgba(255, 255, 255, 0.6)',
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.05)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.05)' },
      },
      crosshair: {
        mode: 1,
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: 'hsl(142, 76%, 36%)',
      downColor: 'hsl(0, 84%, 60%)',
      borderUpColor: 'hsl(142, 76%, 36%)',
      borderDownColor: 'hsl(0, 84%, 60%)',
      wickUpColor: 'hsl(142, 76%, 36%)',
      wickDownColor: 'hsl(0, 84%, 60%)',
    });

    chartRef.current = chart;
    seriesRef.current = series;

    // Resize handler
    const handleResize = () => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    
    handleResize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  // Load candles - full refresh
  const loadCandles = useCallback(async () => {
    if (!token?.id || !seriesRef.current || isPausedRef.current) return;

    try {
      setIsLoading(true);

      // Fetch from server
      const { data } = await supabase
        .from('candles')
        .select('*')
        .eq('token_id', token.id)
        .eq('timeframe', currentTimeframeRef.current)
        .order('timestamp', { ascending: true })
        .limit(500);

      if (data && data.length > 0) {
        const chartData: CandlestickData[] = data.map(c => ({
          time: (new Date(c.timestamp).getTime() / 1000) as Time,
          open: parseFloat(String(c.open_price)),
          high: parseFloat(String(c.high_price)),
          low: parseFloat(String(c.low_price)),
          close: parseFloat(String(c.close_price)),
        }));
        
        seriesRef.current?.setData(chartData);
        lastDataRef.current = chartData;

        // Cache for offline
        const cacheData = data.map(c => ({
          timestamp: c.timestamp,
          open_price: parseFloat(String(c.open_price)),
          high_price: parseFloat(String(c.high_price)),
          low_price: parseFloat(String(c.low_price)),
          close_price: parseFloat(String(c.close_price)),
          volume: parseFloat(String(c.volume)),
        }));
        await cacheCandles(token.id, currentTimeframeRef.current, cacheData);
      }

      setIsLoading(false);
    } catch (error) {
      console.error('Chart load error:', error);
      setIsLoading(false);
    }
  }, [token?.id]);

  // Update or add candle from realtime
  const handleCandleUpdate = useCallback((payload: any) => {
    if (!seriesRef.current) return;
    
    const candle = payload.new;
    
    // Only process if matches current timeframe
    if (candle.timeframe !== currentTimeframeRef.current) return;
    
    const candleData: CandlestickData = {
      time: (new Date(candle.timestamp).getTime() / 1000) as Time,
      open: parseFloat(String(candle.open_price)),
      high: parseFloat(String(candle.high_price)),
      low: parseFloat(String(candle.low_price)),
      close: parseFloat(String(candle.close_price)),
    };
    
    // Update the series (handles both new and existing candles)
    seriesRef.current.update(candleData);
    
    // Update current price
    setCurrentPrice(candleData.close);
    
    // Update lastDataRef
    const existingIndex = lastDataRef.current.findIndex(c => c.time === candleData.time);
    if (existingIndex >= 0) {
      lastDataRef.current[existingIndex] = candleData;
    } else {
      lastDataRef.current.push(candleData);
    }
  }, []);

  // Update current candle with token's current_price
  const updateCurrentCandle = useCallback((newPrice: number) => {
    if (!seriesRef.current || lastDataRef.current.length === 0 || newPrice <= 0) return;

    setCurrentPrice(newPrice);
    
    const lastCandle = { ...lastDataRef.current[lastDataRef.current.length - 1] };
    lastCandle.close = newPrice;
    lastCandle.high = Math.max(lastCandle.high, newPrice);
    lastCandle.low = Math.min(lastCandle.low, newPrice);
    
    seriesRef.current.update(lastCandle);
  }, []);

  // Visibility pause
  useEffect(() => {
    const handlePause = () => { isPausedRef.current = true; };
    const handleResume = () => { 
      isPausedRef.current = false; 
      loadCandles();
    };
    
    window.addEventListener('pause-subscriptions', handlePause);
    window.addEventListener('resume-subscriptions', handleResume);
    
    return () => {
      window.removeEventListener('pause-subscriptions', handlePause);
      window.removeEventListener('resume-subscriptions', handleResume);
    };
  }, [loadCandles]);

  // Reload on timeframe change
  useEffect(() => {
    if (token?.id) {
      loadCandles();
    }
  }, [timeframe, loadCandles, token?.id]);

  // Initial load and realtime subscriptions
  useEffect(() => {
    if (!token?.id) return;

    loadCandles();

    // Subscribe to token price changes
    const tokenChannel = supabase
      .channel(`token-price:${token.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'tokens',
        filter: `id=eq.${token.id}`,
      }, (payload) => {
        const newPrice = parseFloat(String(payload.new.current_price));
        if (newPrice > 0) {
          updateCurrentCandle(newPrice);
        }
      })
      .subscribe();

    // Subscribe to ALL candle changes for this token (INSERT and UPDATE)
    const candleChannel = supabase
      .channel(`candles-realtime:${token.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'candles',
        filter: `token_id=eq.${token.id}`,
      }, handleCandleUpdate)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'candles',
        filter: `token_id=eq.${token.id}`,
      }, handleCandleUpdate)
      .subscribe();

    // Fallback polling every 15 seconds
    const interval = setInterval(() => {
      if (!isPausedRef.current) {
        loadCandles();
      }
    }, 15000);

    return () => {
      clearInterval(interval);
      supabase.removeChannel(tokenChannel);
      supabase.removeChannel(candleChannel);
    };
  }, [token?.id, loadCandles, updateCurrentCandle, handleCandleUpdate]);

  return (
    <div className="h-full flex flex-col">
      {/* Timeframe buttons */}
      <div className="flex items-center gap-1 p-1 border-b border-border/30">
        {TIMEFRAMES.map(tf => (
          <button
            key={tf}
            onClick={() => setTimeframe(tf)}
            className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
              timeframe === tf 
                ? 'bg-primary text-primary-foreground' 
                : 'text-muted-foreground hover:bg-accent/20'
            }`}
          >
            {tf}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          {currentPrice > 0 && (
            <span className="text-[10px] font-mono text-primary">
              ${currentPrice.toFixed(8)}
            </span>
          )}
          <span className="text-[10px] text-muted-foreground">
            {countdown}
          </span>
        </div>
        {isLoading && (
          <span className="text-[10px] text-muted-foreground animate-pulse">
            Loading...
          </span>
        )}
      </div>
      
      {/* Chart container */}
      <div ref={containerRef} className="flex-1 min-h-0" />
    </div>
  );
});

LightweightChart.displayName = 'LightweightChart';
