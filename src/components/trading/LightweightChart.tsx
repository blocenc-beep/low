import { useEffect, useRef, useState, useCallback, memo } from "react";
import { createChart, IChartApi, ISeriesApi, CandlestickData, Time, CandlestickSeries, MouseEventParams, createSeriesMarkers } from 'lightweight-charts';
import { supabase } from "@/integrations/supabase/client";
import { cacheCandles, getCachedCandles } from "@/lib/indexedDB";
import { debounce } from "@/lib/debounce";
import { CubeLoader } from "@/components/ui/cube-loader";
import { Plus, Minus, RotateCcw, Pencil } from "lucide-react";
import type { TokenListItem, TokenRealtimePayload, CandleRealtimePayload } from "@/types/trading";
import { ChartDrawingTools, DrawingTool } from "./chart/ChartDrawingTools";
import { useTradeMarkers } from "@/hooks/useTradeMarkers";

const POLLING_INTERVAL_CONNECTED = 30000; // 30s when realtime connected
const POLLING_INTERVAL_DISCONNECTED = 10000; // 10s fallback

interface LightweightChartProps {
  token: TokenListItem | null;
  userId?: string;
}

const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1D'];

// Get seconds per timeframe
const getTimeframeSeconds = (tf: string): number => {
  switch (tf) {
    case '1m': return 60;
    case '5m': return 300;
    case '15m': return 900;
    case '1h': return 3600;
    case '4h': return 14400;
    case '1D': return 86400;
    default: return 60;
  }
};

// Round timestamp to timeframe boundary (UTC-based to match server)
// All users see same candle boundaries regardless of timezone
const getRoundedTimestamp = (tf: string, now: Date): number => {
  const tfMs = getTimeframeSeconds(tf) * 1000;
  // Use UTC timestamp for consistent boundaries across all users
  const utcMs = now.getTime();
  return Math.floor(utcMs / tfMs) * tfMs;
};

// Get UTC-aligned countdown for candle close
const getTimeUntilNextCandle = (tf: string): number => {
  const tfMs = getTimeframeSeconds(tf) * 1000;
  const now = Date.now();
  const currentCandleStart = Math.floor(now / tfMs) * tfMs;
  const nextCandleStart = currentCandleStart + tfMs;
  return Math.floor((nextCandleStart - now) / 1000);
};

export const LightweightChart = memo(({ token, userId }: LightweightChartProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const [timeframe, setTimeframe] = useState('1m');
  const [isLoading, setIsLoading] = useState(true);
  const [isTimeframeChanging, setIsTimeframeChanging] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [currentPrice, setCurrentPrice] = useState(0);
  const [isCrosshairLocked, setIsCrosshairLocked] = useState(false);
  const [hoverOHLC, setHoverOHLC] = useState<{ o: number; h: number; l: number; c: number } | null>(null);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [activeDrawingTool, setActiveDrawingTool] = useState<DrawingTool>('cursor');
  const [showDrawingTools, setShowDrawingTools] = useState(false);
  const isPausedRef = useRef(false);
  const candlesRef = useRef<CandlestickData[]>([]);
  const currentTimeframeRef = useRef(timeframe);
  const realtimeConnectedRef = useRef(false);
  const markersAppliedRef = useRef(false);

  // Trade markers hook
  const { markers: tradeMarkers } = useTradeMarkers(token?.id, userId);

  // Keep ref in sync
  useEffect(() => {
    currentTimeframeRef.current = timeframe;
  }, [timeframe]);

  // Countdown timer - uses UTC-based calculation for all users
  useEffect(() => {
    const updateCountdown = () => {
      setCountdown(getTimeUntilNextCandle(timeframe));
    };
    
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    
    return () => clearInterval(interval);
  }, [timeframe]);

  // Format countdown display
  const formatCountdown = (seconds: number): string => {
    if (seconds >= 3600) {
      const hrs = Math.floor(seconds / 3600);
      const mins = Math.floor((seconds % 3600) / 60);
      const secs = seconds % 60;
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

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
        vertLine: {
          color: 'rgba(255, 255, 255, 0.4)',
          labelBackgroundColor: 'rgba(255, 255, 255, 0.2)',
          labelVisible: true,
        },
        horzLine: {
          color: 'rgba(255, 255, 255, 0.4)',
          labelBackgroundColor: 'rgba(255, 255, 255, 0.2)',
          labelVisible: true,
        },
      },
      leftPriceScale: {
        visible: false,
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
      timeScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 12, // Allow some empty space to the right for latest data visibility
        fixRightEdge: false,
        fixLeftEdge: false,
        minBarSpacing: 3, // Minimum spacing between candles
        barSpacing: 8, // Default spacing between candles for better visibility
        shiftVisibleRangeOnNewBar: true, // Auto-scroll to new bars
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#00C853',
      downColor: '#FF1744',
      borderUpColor: '#00C853',
      borderDownColor: '#FF1744',
      wickUpColor: '#00C853',
      wickDownColor: '#FF1744',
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

    // Click handler to lock/unlock crosshair - use container click
    const handleChartClick = (e: MouseEvent) => {
      // Only trigger if clicking on chart area (not on controls)
      if (e.target === containerRef.current || containerRef.current?.contains(e.target as Node)) {
        setIsCrosshairLocked(prev => {
          const newLocked = !prev;
          if (newLocked) {
            // Lock crosshair - set mode to Normal (stays in place)
            chart.applyOptions({
              crosshair: { mode: 0 }
            });
          } else {
            // Unlock - back to Magnet mode (follows cursor)
            chart.applyOptions({
              crosshair: { mode: 1 }
            });
          }
          return newLocked;
        });
      }
    };

    containerRef.current?.addEventListener('click', handleChartClick);

    // Crosshair move handler to show OHLC
    const handleCrosshairMove = (param: MouseEventParams) => {
      if (!param.time || !param.seriesData) {
        setHoverOHLC(null);
        return;
      }
      const data = param.seriesData.get(series) as { open: number; high: number; low: number; close: number } | undefined;
      if (data) {
        setHoverOHLC({
          o: data.open,
          h: data.high,
          l: data.low,
          c: data.close
        });
      }
    };

    chart.subscribeCrosshairMove(handleCrosshairMove);

    // Prevent over-scrolling to the right (blank area beyond latest candle)
    const handleVisibleTimeRangeChange = () => {
      const timeScale = chart.timeScale();
      const logicalRange = timeScale.getVisibleLogicalRange();
      
      if (logicalRange && candlesRef.current.length > 0) {
        const maxBarIndex = candlesRef.current.length - 1;
        const visibleBars = logicalRange.to - logicalRange.from;
        
        // Allow max 20% of visible bars or 20 bars as right offset (whichever is smaller)
        const maxAllowedRightOffset = Math.min(visibleBars * 0.25, 20);
        
        // Calculate how far right the view has scrolled past the last candle
        const rightOverflow = logicalRange.from - maxBarIndex;
        
        // If scrolled too far right (past the data), snap back
        if (rightOverflow > 2) {
          const newFrom = maxBarIndex - visibleBars + maxAllowedRightOffset;
          const newTo = newFrom + visibleBars;
          timeScale.setVisibleLogicalRange({
            from: Math.max(0, newFrom),
            to: newTo,
          });
        }
      }
    };

    chart.timeScale().subscribeVisibleLogicalRangeChange(handleVisibleTimeRangeChange);

    const container = containerRef.current;
    return () => {
      window.removeEventListener('resize', handleResize);
      container?.removeEventListener('click', handleChartClick);
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(handleVisibleTimeRangeChange);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  // Load candles from database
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
        candlesRef.current = chartData;

        // Set current price from latest candle
        if (chartData.length > 0) {
          setCurrentPrice(chartData[chartData.length - 1].close);
        }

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
      setIsInitialLoad(false); // After first successful load, mark as not initial
    } catch (error) {
      console.error('Chart load error:', error);
      setIsLoading(false);
    }
  }, [token?.id]);

  // Update live candle with new price (OHLC update logic)
  const updateLiveCandle = useCallback((newPrice: number) => {
    if (!seriesRef.current || candlesRef.current.length === 0 || newPrice <= 0) return;

    setCurrentPrice(newPrice);

    // Get the current candle's expected timestamp
    const now = new Date();
    const currentCandleTime = getRoundedTimestamp(currentTimeframeRef.current, now) / 1000;
    
    const lastCandle = candlesRef.current[candlesRef.current.length - 1];
    
    // If we're still in the same candle period, update it
    if (lastCandle.time === currentCandleTime) {
      const updatedCandle: CandlestickData = {
        time: lastCandle.time,
        open: lastCandle.open,
        high: Math.max(lastCandle.high, newPrice),
        low: Math.min(lastCandle.low, newPrice),
        close: newPrice,
      };
      
      candlesRef.current[candlesRef.current.length - 1] = updatedCandle;
      seriesRef.current.update(updatedCandle);
    } else if (currentCandleTime > (lastCandle.time as number)) {
      // New candle period started - create new candle with previous close as open
      const newCandle: CandlestickData = {
        time: currentCandleTime as Time,
        open: lastCandle.close, // Continuity: previous close = new open
        high: Math.max(lastCandle.close, newPrice),
        low: Math.min(lastCandle.close, newPrice),
        close: newPrice,
      };
      
      candlesRef.current.push(newCandle);
      seriesRef.current.update(newCandle);
    }
  }, []);

  // Handle new candle from realtime (INSERT event)
  const handleNewCandle = useCallback((payload: CandleRealtimePayload) => {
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
    
    // Check if this candle already exists
    const existingIndex = candlesRef.current.findIndex(c => c.time === candleData.time);
    
    if (existingIndex >= 0) {
      // Update existing
      candlesRef.current[existingIndex] = candleData;
    } else {
      // Add new candle
      candlesRef.current.push(candleData);
      // Sort by time
      candlesRef.current.sort((a, b) => (a.time as number) - (b.time as number));
    }
    
    seriesRef.current.update(candleData);
    setCurrentPrice(candleData.close);
  }, []);

  // Handle candle update from realtime (UPDATE event)
  const handleCandleUpdate = useCallback((payload: CandleRealtimePayload) => {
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
    
    // Update in local array
    const existingIndex = candlesRef.current.findIndex(c => c.time === candleData.time);
    if (existingIndex >= 0) {
      candlesRef.current[existingIndex] = candleData;
    }
    
    seriesRef.current.update(candleData);
    setCurrentPrice(candleData.close);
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

  // Apply trade markers to chart when markers or series change
  useEffect(() => {
    if (!seriesRef.current || tradeMarkers.length === 0) return;
    
    try {
      // Convert to lightweight-charts marker format with proper Time type
      const chartMarkers = tradeMarkers.map(m => ({
        time: m.time as Time,
        position: m.position,
        color: m.color,
        shape: m.shape,
        text: m.text,
        size: m.size,
      }));
      
      createSeriesMarkers(seriesRef.current, chartMarkers);
      markersAppliedRef.current = true;
    } catch (err) {
      console.error('Failed to apply trade markers:', err);
    }
  }, [tradeMarkers]);

  // Reload on timeframe change - keep old candles visible for smooth transition
  const handleTimeframeChange = useCallback((newTf: string) => {
    if (newTf === timeframe) return;
    setIsTimeframeChanging(true);
    // Don't clear candlesRef.current - keep old chart visible until new data arrives
    setTimeframe(newTf);
  }, [timeframe]);

  useEffect(() => {
    if (token?.id && isTimeframeChanging) {
      loadCandles().then(() => {
        setIsTimeframeChanging(false);
      });
    }
  }, [timeframe, loadCandles, token?.id, isTimeframeChanging]);

  // Initial load and realtime subscriptions - CONSOLIDATED into single channel
  useEffect(() => {
    if (!token?.id) return;

    loadCandles();
    realtimeConnectedRef.current = false;

    // Debounced candle load for batching multiple events
    const debouncedLoadCandles = debounce(() => {
      if (!isPausedRef.current) {
        loadCandles();
      }
    }, 300);

    // SINGLE consolidated channel for all chart-related events
    const channelName = `chart-unified-${token.id}-${Date.now()}`;
    const channel = supabase
      .channel(channelName)
      // Token price updates (for live candle)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'tokens',
        filter: `id=eq.${token.id}`,
      }, (payload: TokenRealtimePayload) => {
        const newPrice = parseFloat(String(payload.new.current_price));
        if (newPrice > 0) {
          updateLiveCandle(newPrice);
        }
      })
      // Candle inserts
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'candles',
        filter: `token_id=eq.${token.id}`,
      }, handleNewCandle)
      // Candle updates
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'candles',
        filter: `token_id=eq.${token.id}`,
      }, handleCandleUpdate)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          realtimeConnectedRef.current = true;
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          realtimeConnectedRef.current = false;
        }
      });

    // Adaptive polling - more frequent when realtime is disconnected
    let pollIntervalId: NodeJS.Timeout;
    const startPolling = () => {
      pollIntervalId = setInterval(() => {
        if (!isPausedRef.current) {
          loadCandles();
        }
      }, realtimeConnectedRef.current ? POLLING_INTERVAL_CONNECTED : POLLING_INTERVAL_DISCONNECTED);
    };
    startPolling();

    // Restart polling when connection state changes (every 5s check)
    const connectionCheckId = setInterval(() => {
      clearInterval(pollIntervalId);
      startPolling();
    }, 5000);

    return () => {
      clearInterval(pollIntervalId);
      clearInterval(connectionCheckId);
      channel.unsubscribe();
    };
  }, [token?.id, loadCandles, updateLiveCandle, handleNewCandle, handleCandleUpdate]);

  return (
    <div className="h-full flex flex-col relative">
      {/* Timeframe buttons */}
      <div className="flex items-center gap-1 p-1 border-b border-border/30">
        {TIMEFRAMES.map(tf => (
          <button
            key={tf}
            onClick={() => handleTimeframeChange(tf)}
            disabled={isTimeframeChanging}
            className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
              timeframe === tf 
                ? 'bg-primary text-primary-foreground' 
                : 'text-muted-foreground hover:bg-accent/20'
            } ${isTimeframeChanging ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {tf}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1.5">
          {/* Compact OHLC on hover */}
          {hoverOHLC && (
            <div className="hidden sm:flex items-center gap-1 text-[9px] font-mono tabular-nums">
              <span className="text-muted-foreground">O</span>
              <span className="text-foreground">{hoverOHLC.o.toFixed(6)}</span>
              <span className="text-muted-foreground">H</span>
              <span className="text-emerald-400">{hoverOHLC.h.toFixed(6)}</span>
              <span className="text-muted-foreground">L</span>
              <span className="text-red-400">{hoverOHLC.l.toFixed(6)}</span>
              <span className="text-muted-foreground">C</span>
              <span className={hoverOHLC.c >= hoverOHLC.o ? 'text-emerald-400' : 'text-red-400'}>{hoverOHLC.c.toFixed(6)}</span>
            </div>
          )}
          {isCrosshairLocked && (
            <span className="text-[8px] px-1 py-0.5 bg-amber-500/20 text-amber-400 rounded">🔒</span>
          )}
          <span className="text-[9px] text-muted-foreground font-mono tabular-nums">
            ⏱{formatCountdown(countdown)}
          </span>
          
          {/* Drawing Tools Toggle Button */}
          <button
            onClick={() => setShowDrawingTools(!showDrawingTools)}
            className={`w-6 h-6 rounded flex items-center justify-center transition-all ${
              showDrawingTools || activeDrawingTool !== 'cursor'
                ? 'bg-primary text-primary-foreground' 
                : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
            }`}
            title="Drawing Tools"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      
      {/* Chart container */}
      <div className="flex-1 min-h-0 relative">
        <div ref={containerRef} className="w-full h-full" />
        
        {/* Drawing Tools - Controlled visibility */}
        {showDrawingTools && (
          <ChartDrawingTools
            chart={chartRef.current}
            series={seriesRef.current}
            onToolChange={setActiveDrawingTool}
            containerRef={containerRef}
            isVisible={showDrawingTools}
            onClose={() => setShowDrawingTools(false)}
          />
        )}
        
        {/* Zoom Controls - Left Side */}
        <div className="absolute left-2 top-1/2 -translate-y-1/2 flex flex-col gap-1 z-20">
          <button
            onClick={() => {
              const timeScale = chartRef.current?.timeScale();
              if (timeScale) {
                const currentSpacing = timeScale.options().barSpacing;
                timeScale.applyOptions({ barSpacing: Math.min(currentSpacing + 2, 24) });
              }
            }}
            className="w-7 h-7 rounded-lg bg-card/90 border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors shadow-sm backdrop-blur-sm"
            title="Zoom In"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              const timeScale = chartRef.current?.timeScale();
              if (timeScale) {
                const currentSpacing = timeScale.options().barSpacing;
                timeScale.applyOptions({ barSpacing: Math.max(currentSpacing - 2, 3) });
              }
            }}
            className="w-7 h-7 rounded-lg bg-card/90 border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors shadow-sm backdrop-blur-sm"
            title="Zoom Out"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              const timeScale = chartRef.current?.timeScale();
              if (timeScale) {
                timeScale.applyOptions({ barSpacing: 8 });
                timeScale.fitContent();
              }
            }}
            className="w-7 h-7 rounded-lg bg-card/90 border border-border/50 flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors shadow-sm backdrop-blur-sm"
            title="Reset View"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Cube Loader Overlay - only on initial load, no dark background */}
      {isLoading && isInitialLoad && (
        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
          <CubeLoader size={50} />
        </div>
      )}
    </div>
  );
});

LightweightChart.displayName = 'LightweightChart';
