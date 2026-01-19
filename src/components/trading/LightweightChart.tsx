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

  // Load candles
  const loadCandles = useCallback(async (useDelta = false) => {
    if (!token?.id || !seriesRef.current || isPausedRef.current) return;

    try {
      setIsLoading(true);

      // Try cache first for instant display
      const cachedCandles = await getCachedCandles(token.id, timeframe, 500);
      
      if (cachedCandles.length > 0 && !useDelta) {
        const chartData: CandlestickData[] = cachedCandles.map(c => ({
          time: (new Date(c.timestamp).getTime() / 1000) as Time,
          open: c.open_price,
          high: c.high_price,
          low: c.low_price,
          close: c.close_price,
        }));
        seriesRef.current.setData(chartData);
        lastDataRef.current = chartData;
        setIsLoading(false);
      }

      // Fetch from server (delta if we have cache)
      const latestCached = await getLatestCachedCandleTimestamp(token.id, timeframe);
      
      let query = supabase
        .from('candles')
        .select('*')
        .eq('token_id', token.id)
        .eq('timeframe', timeframe)
        .order('timestamp', { ascending: true })
        .limit(500);

      if (useDelta && latestCached) {
        query = query.gt('timestamp', latestCached);
      }

      const { data } = await query;

      if (data && data.length > 0) {
        const newCandles = data.map(c => ({
          timestamp: c.timestamp,
          open_price: parseFloat(String(c.open_price)),
          high_price: parseFloat(String(c.high_price)),
          low_price: parseFloat(String(c.low_price)),
          close_price: parseFloat(String(c.close_price)),
          volume: parseFloat(String(c.volume)),
        }));

        // Cache new candles
        await cacheCandles(token.id, timeframe, newCandles);

        // Update chart
        if (useDelta && lastDataRef.current.length > 0) {
          // Append new candles
          newCandles.forEach(c => {
            const candleData: CandlestickData = {
              time: (new Date(c.timestamp).getTime() / 1000) as Time,
              open: c.open_price,
              high: c.high_price,
              low: c.low_price,
              close: c.close_price,
            };
            seriesRef.current?.update(candleData);
          });
        } else {
          // Full refresh
          const chartData: CandlestickData[] = newCandles.map(c => ({
            time: (new Date(c.timestamp).getTime() / 1000) as Time,
            open: c.open_price,
            high: c.high_price,
            low: c.low_price,
            close: c.close_price,
          }));
          seriesRef.current?.setData(chartData);
          lastDataRef.current = chartData;
        }
      }

      setIsLoading(false);
    } catch (error) {
      console.error('Chart load error:', error);
      setIsLoading(false);
    }
  }, [token?.id, timeframe]);

  // Update current candle with token's current_price (SINGLE SOURCE OF TRUTH)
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
      loadCandles(true);
    };
    
    window.addEventListener('pause-subscriptions', handlePause);
    window.addEventListener('resume-subscriptions', handleResume);
    
    return () => {
      window.removeEventListener('pause-subscriptions', handlePause);
      window.removeEventListener('resume-subscriptions', handleResume);
    };
  }, [loadCandles]);

  // Initial load and realtime subscriptions
  useEffect(() => {
    if (!token?.id) return;

    loadCandles(false);

    // Initial price fetch from token
    const fetchPrice = async () => {
      const { data } = await supabase
        .from('tokens')
        .select('current_price')
        .eq('id', token.id)
        .single();
      if (data) {
        updateCurrentCandle(parseFloat(String(data.current_price)));
      }
    };
    fetchPrice();

    // SINGLE COMBINED CHANNEL for all realtime updates
    const channel = supabase
      .channel(`chart:${token.id}:${timeframe}`)
      // Token price changes - SINGLE SOURCE OF TRUTH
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
      // ALSO listen to trades for instant price updates
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'trades',
        filter: `token_id=eq.${token.id}`,
      }, (payload) => {
        const tradePrice = parseFloat(String(payload.new.price));
        if (tradePrice > 0) {
          updateCurrentCandle(tradePrice);
        }
      })
      // Candle refresh on new candles
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'candles',
        filter: `token_id=eq.${token.id}`,
      }, () => loadCandles(true))
      .subscribe();

    // Fallback polling every 30 seconds for candle refresh
    const interval = setInterval(() => loadCandles(true), 30000);

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [token?.id, timeframe, loadCandles, updateCurrentCandle]);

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
