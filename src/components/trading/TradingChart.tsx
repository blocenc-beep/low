import { useEffect, useRef, useState, useCallback, memo, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice } from "@/lib/formatNumber";
import { Maximize2, Minimize2, Info, PenTool, TrendingUp, Minus, ArrowRight, Ruler, Type, MousePointer, Trash2, ChevronDown, X } from "lucide-react";
import { clamp, getLayout, getVisibleCandleCount } from "@/components/trading/chart/layout";
import { CubeLoader } from "@/components/ui/cube-loader";
import { CoinInfoPanel } from "./CoinInfoPanel";
import type { TokenListItem, TradeCompletedEventDetail } from "@/types/trading";
import { saveSetting, getSetting } from "@/lib/indexedDB";
import { useTradeMarkers } from "@/hooks/useTradeMarkers";

// Helper to calculate max scroll offset based on visible slots (accounts for virtual right padding)
// FIX: Always keep the latest candle visible - max scroll to RIGHT is 0 (latest candle can't go off screen)
// This ensures the newest candle is always visible no matter how much user scrolls right
const getMaxOffset = (candleCount: number, layout: { candleSlots: number; rightPadSlots: number }) => {
  // Only allow scrolling LEFT into history, not RIGHT past the latest candle
  // Use effective right pad (limited to 60% of slots) to match drawing logic
  const effectiveRightPad = Math.min(layout.rightPadSlots, Math.floor(layout.candleSlots * 0.6));
  const visibleSlots = Math.max(1, layout.candleSlots - effectiveRightPad);
  // Max offset = how far left we can scroll (into history)
  return Math.max(0, candleCount - visibleSlots);
};

// Memoized Timeframe Selector to prevent blinking on chart updates
const TIMEFRAMES = ["1m", "5m", "15m", "1h", "4h", "1D"] as const;

type ChartView = 'chart' | 'coinInfo';
type DrawingTool = 'cursor' | 'trendline' | 'horizontal' | 'ray' | 'fib' | 'text';

type CanvasDrawingPoint = {
  candleIndex: number;
  price: number;
};

type CanvasDrawing = {
  id: string;
  type: DrawingTool;
  color: string;
  points: CanvasDrawingPoint[];
  text?: string;
};

type DragMode = 'none' | 'move' | 'resize-start' | 'resize-end';

const DRAWING_TOOLS: { id: DrawingTool; icon: React.ElementType; label: string }[] = [
  { id: 'cursor', icon: MousePointer, label: 'Select' },
  { id: 'trendline', icon: TrendingUp, label: 'Trend Line' },
  { id: 'horizontal', icon: Minus, label: 'Horizontal' },
  { id: 'ray', icon: ArrowRight, label: 'Ray' },
  { id: 'fib', icon: Ruler, label: 'Fibonacci' },
  { id: 'text', icon: Type, label: 'Text' },
];

const DRAWING_COLORS = ['#10b981', '#ef4444', '#3b82f6', '#f59e0b', '#8b5cf6', '#ffffff'];

const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] as const;

// Drawing Tools Panel Component
const DrawingToolsPanel = ({ 
  isOpen, 
  onClose,
  activeTool,
  onToolChange,
  selectedColor,
  onColorChange,
  onClearAll,
  onDeleteSelected,
  drawingCount,
  hasSelection
}: { 
  isOpen: boolean;
  onClose: () => void;
  activeTool: DrawingTool;
  onToolChange: (tool: DrawingTool) => void;
  selectedColor: string;
  onColorChange: (color: string) => void;
  onClearAll: () => void;
  onDeleteSelected: () => void;
  drawingCount: number;
  hasSelection: boolean;
}) => {
  const [showColors, setShowColors] = useState(false);
  
  if (!isOpen) return null;
  
  const handleToolClick = (id: DrawingTool) => {
    console.log('[DrawingTools] Tool clicked:', id);
    onToolChange(id);
  };
  
  const handleColorClick = (color: string) => {
    console.log('[DrawingTools] Color clicked:', color);
    onColorChange(color);
    setShowColors(false);
  };
  
  const handleClearClick = () => {
    console.log('[DrawingTools] Clear clicked');
    onClearAll();
  };
  
  return (
    <div 
      className="absolute right-2 top-10 z-50 bg-card backdrop-blur-md rounded-xl border border-border shadow-xl p-2 w-36"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-border/50">
        <span className="text-[10px] font-semibold text-foreground">Drawing Tools</span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="w-5 h-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
      
      {/* Tools Grid */}
      <div className="grid grid-cols-3 gap-1 mb-2">
        {DRAWING_TOOLS.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              handleToolClick(id);
            }}
            className={`flex flex-col items-center gap-0.5 p-1.5 rounded-lg text-[9px] font-medium transition-all ${
              activeTool === id
                ? 'bg-primary/20 text-primary ring-1 ring-primary/30'
                : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
            }`}
            title={label}
          >
            <Icon className="w-3.5 h-3.5" />
            <span className="truncate w-full text-center">{label.split(' ')[0]}</span>
          </button>
        ))}
      </div>
      
      {/* Color Picker */}
      <div className="space-y-1.5">
        <button
          onClick={(e) => {
            e.stopPropagation();
            setShowColors(!showColors);
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[10px] font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-all"
        >
          <div 
            className="w-3.5 h-3.5 rounded-full border border-white/20 shadow-sm"
            style={{ backgroundColor: selectedColor }}
          />
          <span className="flex-1 text-left">Line Color</span>
          <ChevronDown className={`w-3 h-3 transition-transform ${showColors ? 'rotate-180' : ''}`} />
        </button>
        
        {showColors && (
          <div className="flex gap-1 p-1.5 bg-muted/30 rounded-lg">
            {DRAWING_COLORS.map(color => (
              <button
                key={color}
                onClick={(e) => {
                  e.stopPropagation();
                  handleColorClick(color);
                }}
                className={`w-5 h-5 rounded-full transition-transform hover:scale-110 ${
                  selectedColor === color ? 'ring-2 ring-white ring-offset-1 ring-offset-card' : ''
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        )}
      </div>
      
      {/* Actions */}
      <div className="mt-2 pt-2 border-t border-border/50 space-y-1">
        {hasSelection && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDeleteSelected();
            }}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[10px] font-medium text-yellow-500 hover:bg-yellow-500/10 transition-all"
          >
            <Trash2 className="w-3 h-3" />
            <span>Delete Selected</span>
          </button>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleClearClick();
          }}
          disabled={drawingCount === 0}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[10px] font-medium text-destructive hover:bg-destructive/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Trash2 className="w-3 h-3" />
          <span>Clear All ({drawingCount})</span>
        </button>
      </div>
      
      {/* Hint */}
      <p className="text-[8px] text-muted-foreground/60 text-center mt-2">
        Click & drag on chart to draw
      </p>
    </div>
  );
};

const TimeframeSelector = memo(({ 
  timeframe, 
  isLoading, 
  onTimeframeChange,
  onResetZoom,
  isFullscreen,
  onToggleFullscreen,
  activeView,
  onViewChange,
  showDrawingTools,
  onToggleDrawingTools,
  isMobile
}: { 
  timeframe: string; 
  isLoading: boolean;
  onTimeframeChange: (tf: string) => void;
  onResetZoom: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  activeView: ChartView;
  onViewChange: (view: ChartView) => void;
  showDrawingTools: boolean;
  onToggleDrawingTools: () => void;
  isMobile: boolean;
}) => {
  const lastClickTime = useRef(0);
  
  const handleFullscreenButtonClick = () => {
    if (isMobile) {
      // Mobile: Single tap for fullscreen toggle (more reliable on touch devices)
      onToggleFullscreen();
    } else {
      // Desktop: Double-click for fullscreen, single-click for reset
      const now = Date.now();
      const timeDiff = now - lastClickTime.current;
      
      if (timeDiff < 300) {
        onToggleFullscreen();
        lastClickTime.current = 0;
      } else {
        lastClickTime.current = now;
        setTimeout(() => {
          if (lastClickTime.current === now) {
            onResetZoom();
          }
        }, 300);
      }
    }
  };
  
  return (
    <div className="flex items-center gap-0.5 px-1 py-0.5 border-b border-border bg-background shrink-0">
      {/* View Toggle - Mobile: just info icon, Desktop: full tabs */}
      {isMobile ? (
        <button
          onClick={() => onViewChange(activeView === 'chart' ? 'coinInfo' : 'chart')}
          className={`p-1 rounded transition-colors mr-1 ${
            activeView === 'coinInfo'
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
          }`}
          title={activeView === 'chart' ? 'Show Coin Info' : 'Show Chart'}
        >
          <Info className="w-3.5 h-3.5" />
        </button>
      ) : (
        <div className="flex items-center gap-0.5 mr-2 pr-2 border-r border-border">
          <button
            onClick={() => onViewChange('chart')}
            className={`px-2 py-0.5 text-[10px] rounded font-medium transition-colors ${
              activeView === 'chart'
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
            }`}
          >
            Chart
          </button>
          <button
            onClick={() => onViewChange('coinInfo')}
            className={`px-2 py-0.5 text-[10px] rounded font-medium transition-colors flex items-center gap-1 ${
              activeView === 'coinInfo'
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
            }`}
          >
            <Info className="w-2.5 h-2.5" />
            Coin Info
          </button>
        </div>
      )}
      
      {/* Timeframes */}
      {activeView === 'chart' && (
        <>
          {TIMEFRAMES.map(tf => (
            <button
              key={tf}
              onClick={() => onTimeframeChange(tf)}
              disabled={isLoading}
              className={`px-2 py-0.5 text-[10px] rounded font-medium transition-colors ${
                timeframe === tf
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
              } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {tf}
            </button>
          ))}
        </>
      )}
      
      {/* Right Side Controls */}
      <div className="ml-auto flex items-center gap-0.5">
        {/* Drawing Tools Button */}
        {activeView === 'chart' && (
          <button
            onClick={onToggleDrawingTools}
            className={`px-1.5 py-0.5 text-[10px] rounded transition-colors flex items-center gap-1 ${
              showDrawingTools 
                ? 'bg-primary text-primary-foreground' 
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
            }`}
            title="Drawing Tools"
          >
            <PenTool className="w-3 h-3" />
          </button>
        )}
        
        {/* Fullscreen Button */}
        <button
          onClick={handleFullscreenButtonClick}
          className={`px-1.5 py-0.5 text-[10px] rounded transition-colors ${
            isFullscreen 
              ? 'bg-primary text-primary-foreground' 
              : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
          }`}
          title={isMobile ? "Toggle Fullscreen" : "Click: Reset view | Double-click: Fullscreen"}
        >
          {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
        </button>
      </div>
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

export const TradingChart = memo(({
  token,
  showCountdown,
  userId
}: {
  token: TokenListItem | null;
  showCountdown?: boolean;
  userId?: string;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [timeframe, setTimeframe] = useState("1m");
  const [zoom, setZoom] = useState(1);
  const [candleCountdown, setCandleCountdown] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  const [patterns, setPatterns] = useState<CandlePattern[]>([]);
  const [currentPrice, setCurrentPrice] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [candleOffset, setCandleOffset] = useState(0);
  const [isTokenChanging, setIsTokenChanging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeView, setActiveView] = useState<ChartView>('chart');
  const [showDrawingTools, setShowDrawingTools] = useState(false);
  const [drawingTool, setDrawingTool] = useState<DrawingTool>('cursor');
  const [drawingColor, setDrawingColor] = useState('#3b82f6');
  const [drawings, setDrawings] = useState<CanvasDrawing[]>([]);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [dragMode, setDragMode] = useState<DragMode>('none');
  const dragStartRef = useRef<{ candleIndex: number; price: number; originalPoints: CanvasDrawingPoint[] } | null>(null);
  const prevTokenIdRef = useRef<string | null>(null);
  
  // Trade markers hook for Buy/Sell indicators
  const { markers: tradeMarkers } = useTradeMarkers(token?.id, userId);
  
  // Crosshair state - dual crosshair measurement system
  const [crosshair, setCrosshair] = useState<{ x: number; y: number } | null>(null);
  const crosshairRef = useRef<{ x: number; y: number } | null>(null);
  
  // Locked crosshair for measurement tool
  const [lockedCrosshair, setLockedCrosshair] = useState<{
    x: number;
    y: number;
    price: number;
    candleIndex: number;
  } | null>(null);
  const [secondCrosshair, setSecondCrosshair] = useState<{
    x: number;
    y: number;
    price: number;
    candleIndex: number;
  } | null>(null);
  const [measurementMode, setMeasurementMode] = useState(false);

  // Y-axis drag state for price scale adjustment - use ref for smooth dragging
  const [priceScaleMultiplier, setPriceScaleMultiplier] = useState(1);
  const priceScaleMultiplierRef = useRef(1);
  const isYAxisDragging = useRef(false);
  const yAxisDragStartY = useRef(0);
  const yAxisDragStartMultiplier = useRef(1);
  const yAxisDragRaf = useRef<number | null>(null);

  // Interaction refs
  const isDragging = useRef(false);
  const isDrawingRef = useRef(false);
  const draftDrawingRef = useRef<CanvasDrawing | null>(null);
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
  
  // Touch tap detection for measurement tool
  const touchStartPos = useRef<{ x: number; y: number; time: number } | null>(null);
  const hasMoved = useRef(false);

  const zoomRef = useRef(zoom);
  const scrollOffsetRef = useRef(0);
  const drawRaf = useRef<number | null>(null);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // Sync priceScaleMultiplier state to ref
  useEffect(() => {
    priceScaleMultiplierRef.current = priceScaleMultiplier;
  }, [priceScaleMultiplier]);

  const patternsByIndex = useMemo(() => {
    const map = new Map<number, CandlePattern>();
    for (const p of patterns) map.set(p.index, p);
    return map;
  }, [patterns]);

  // Keep tokenId ref updated
  useEffect(() => {
    tokenIdRef.current = token?.id || null;
  }, [token?.id]);
  
  // Load drawings from IndexedDB when token changes
  const drawingsLoadedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!token?.id) return;
    
    // Don't reload if we already loaded for this token
    if (drawingsLoadedRef.current === token.id) return;
    
    const loadDrawings = async () => {
      try {
        const saved = await getSetting<CanvasDrawing[]>(`drawings-${token.id}`, []);
        if (saved && saved.length > 0) {
          setDrawings(saved);
        } else {
          setDrawings([]);
        }
        drawingsLoadedRef.current = token.id;
      } catch (error) {
        console.error('Failed to load drawings:', error);
        setDrawings([]);
        drawingsLoadedRef.current = token.id;
      }
    };
    
    loadDrawings();
  }, [token?.id]);
  
  // Save drawings to IndexedDB whenever they change
  useEffect(() => {
    if (!token?.id || drawingsLoadedRef.current !== token.id) return;
    
    const saveDrawings = async () => {
      try {
        await saveSetting(`drawings-${token.id}`, drawings);
      } catch (error) {
        console.error('Failed to save drawings:', error);
      }
    };
    
    saveDrawings();
  }, [drawings, token?.id]);

  // Detect mobile
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Toggle fullscreen mode
  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    
    if (!isFullscreen) {
      // Enter fullscreen
      const elem = containerRef.current;
      
      // Try multiple fullscreen methods for maximum compatibility
      const requestFS = elem.requestFullscreen || 
                        (elem as any).webkitRequestFullscreen || 
                        (elem as any).mozRequestFullScreen ||
                        (elem as any).msRequestFullscreen;
      
      if (requestFS) {
        requestFS.call(elem).then(() => {
          setIsFullscreen(true);
          // Try to lock to landscape on mobile
          if (isMobile && screen.orientation && 'lock' in screen.orientation) {
            (screen.orientation as any).lock('landscape').catch(() => {});
          }
        }).catch((err: Error) => {
          console.log('Fullscreen failed:', err.message);
          // Fallback: Use CSS-based fullscreen for unsupported browsers
          if (containerRef.current) {
            containerRef.current.style.position = 'fixed';
            containerRef.current.style.top = '0';
            containerRef.current.style.left = '0';
            containerRef.current.style.width = '100vw';
            containerRef.current.style.height = '100vh';
            containerRef.current.style.zIndex = '9999';
            containerRef.current.style.backgroundColor = 'hsl(var(--background))';
            setIsFullscreen(true);
          }
        });
      } else {
        // No native fullscreen support - use CSS fallback
        containerRef.current.style.position = 'fixed';
        containerRef.current.style.top = '0';
        containerRef.current.style.left = '0';
        containerRef.current.style.width = '100vw';
        containerRef.current.style.height = '100vh';
        containerRef.current.style.zIndex = '9999';
        containerRef.current.style.backgroundColor = 'hsl(var(--background))';
        setIsFullscreen(true);
      }
    } else {
      // Exit fullscreen
      const exitFS = document.exitFullscreen || 
                     (document as any).webkitExitFullscreen || 
                     (document as any).mozCancelFullScreen ||
                     (document as any).msExitFullscreen;
      
      if (exitFS && (document.fullscreenElement || (document as any).webkitFullscreenElement)) {
        exitFS.call(document).catch(() => {});
      }
      
      // Always reset CSS in case we used fallback
      if (containerRef.current) {
        containerRef.current.style.position = '';
        containerRef.current.style.top = '';
        containerRef.current.style.left = '';
        containerRef.current.style.width = '';
        containerRef.current.style.height = '';
        containerRef.current.style.zIndex = '';
        containerRef.current.style.backgroundColor = '';
      }
      
      // Unlock orientation
      if (screen.orientation && 'unlock' in screen.orientation) {
        (screen.orientation as any).unlock();
      }
      setIsFullscreen(false);
    }
  }, [isFullscreen, isMobile]);

  // Listen for fullscreen changes (e.g., user presses ESC)
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isNowFullscreen = !!document.fullscreenElement || !!(document as any).webkitFullscreenElement;
      setIsFullscreen(isNowFullscreen);
    };
    
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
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
          // Clear token changing state after successful load
          setIsTokenChanging(false);
        }
      }
    } catch (err) {
      console.error("Candles load error:", err);
    } finally {
      loadingRef.current = false;
      setIsLoading(false);
    }
  }, [detectPatterns]);

  // Handle timeframe change - instant switch, no debounce for faster UX
  const handleTimeframeChange = useCallback((newTimeframe: string) => {
    if (newTimeframe === timeframe || loadingRef.current) return;

    // Clear any pending timeout
    if (timeframeChangeTimeout.current) {
      clearTimeout(timeframeChangeTimeout.current);
    }

    // Instant switch - no debounce delay
    // Don't clear candles immediately - let new ones replace to avoid flash
    scrollOffsetRef.current = 0;
    setZoom(1);
    setPriceScaleMultiplier(1); // Reset price scale on timeframe change
    priceScaleMultiplierRef.current = 1;
    setPatterns([]);
    setCandleOffset(0);
    timeframeRef.current = newTimeframe;
    setTimeframe(newTimeframe);
    
    // Clear candles only after state is set to trigger immediate fetch
    setCandles([]);
  }, [timeframe]);

  // Load candles - with realtime signal from trades
  useEffect(() => {
    if (!token?.id) {
      setCandles([]);
      setIsTokenChanging(false);
      return;
    }
    
    // Detect token change and show loading overlay
    const tokenChanged = prevTokenIdRef.current !== null && prevTokenIdRef.current !== token.id;
    if (tokenChanged) {
      setIsTokenChanging(true);
      setCandles([]); // Clear immediately to prevent showing old data
      setPriceScaleMultiplier(1); // Reset price scale on token change
      priceScaleMultiplierRef.current = 1;
    }
    prevTokenIdRef.current = token.id;
    
    timeframeRef.current = timeframe;
    setCandleOffset(0);
    
    // IMMEDIATE initial load
    loadCandles(0, false);
    
    // Listen for trade-completed events - refresh candles after short delay
    const handleTradeCompleted = (e: CustomEvent<TradeCompletedEventDetail>) => {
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

  // Broadcast candle data to other components for client-side 24h stats calculation
  // This eliminates the need for separate DB subscriptions for high_24h, low_24h, price_change_24h
  useEffect(() => {
    if (candles.length > 0 && token?.id && currentPrice > 0) {
      window.dispatchEvent(new CustomEvent('candles-loaded', {
        detail: {
          tokenId: token.id,
          candles,
          currentPrice,
          timeframe
        }
      }));
    }
  }, [candles, currentPrice, token?.id, timeframe]);

  // Load more candles when scrolling left
  const loadMoreCandles = useCallback(() => {
    if (isLoading || !tokenIdRef.current) return;
    const newOffset = candleOffset + CANDLES_PER_LOAD;
    setCandleOffset(newOffset);
    loadCandles(newOffset, true);
  }, [candleOffset, isLoading, loadCandles]);

  const drawChart = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || candles.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;

    const nextW = Math.floor(width * dpr);
    const nextH = Math.floor(height * dpr);
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }

    // Always reset transform (prevents cumulative scale + keeps rendering crisp)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const layout = getLayout({ width, height }, zoomRef.current, isMobile);

    // Virtual right padding: latest candle is positioned `rightPadSlots` from right edge
    // This creates analysis space on the right without a visible blank column
    // FIX: Limit effective right pad to prevent latest candle going off-screen when zoomed in
    const effectiveRightPadSlots = Math.min(layout.rightPadSlots, Math.floor(layout.candleSlots * 0.6));
    const visibleSlots = Math.max(1, layout.candleSlots - effectiveRightPadSlots);
    
    // Max offset: how far LEFT we can scroll into history
    // Min offset is 0: latest candle stays visible (can't scroll right past it)
    const maxOffset = Math.max(0, candles.length - visibleSlots);
    // CRITICAL FIX: Ensure offset never goes negative (would push latest candle off right side)
    const clampedOffset = clamp(scrollOffsetRef.current, 0, maxOffset);
    scrollOffsetRef.current = clampedOffset;

    // At offset 0: latest candle is `effectiveRightPadSlots` from right edge
    // The "rightmost visible slot" is at index (candleSlots - effectiveRightPadSlots - 1)
    const rightSlotIndex = Math.max(0, layout.candleSlots - effectiveRightPadSlots - 1);
    const rightCandleIndex = candles.length - 1 - clampedOffset;
    const leftCandleIndexFloat = rightCandleIndex - rightSlotIndex;
    
    // FIX: Ensure slice indices are valid to prevent empty windowCandles at high zoom
    const sliceStart = Math.max(0, Math.floor(leftCandleIndexFloat));
    const sliceEnd = Math.min(candles.length - 1, Math.max(sliceStart, Math.ceil(rightCandleIndex) + effectiveRightPadSlots));
    const windowCandles = candles.slice(sliceStart, sliceEnd + 1);

    // FIX: If still empty (edge case), show at least last few candles
    if (windowCandles.length === 0) {
      // Fallback: show last N candles based on zoom level
      const fallbackCount = Math.max(5, Math.min(20, layout.candleSlots));
      const fallbackStart = Math.max(0, candles.length - fallbackCount);
      const fallbackCandles = candles.slice(fallbackStart);
      if (fallbackCandles.length === 0) return;
      // Draw fallback candles at the visible area
      // (rest of drawing will use windowCandles, so we just return for now)
      return;
    }

    let maxPrice = -Infinity;
    let minPrice = Infinity;
    for (const c of windowCandles) {
      if (c.high_price > maxPrice) maxPrice = c.high_price;
      if (c.low_price < minPrice) minPrice = c.low_price;
    }
    const rawPriceRange = maxPrice - minPrice || 1;
    
    // Apply price scale multiplier from Y-axis drag
    // Use ref for smooth dragging, state for persistence
    // multiplier > 1 = zoomed in (less price range), < 1 = zoomed out (more price range)
    const priceRange = rawPriceRange / priceScaleMultiplierRef.current;
    const midPrice = (maxPrice + minPrice) / 2;
    // Recalculate max/min based on scaled range
    const scaledMaxPrice = midPrice + priceRange / 2;
    const scaledMinPrice = midPrice - priceRange / 2;
    const padding = priceRange * (isMobile ? 0.03 : 0.035);

    const step = layout.step;
    const candleGap = isMobile ? 0.6 : 1;
    const candleWidth = Math.max(0.8, step - candleGap);
    const lineMode = candleWidth < (isMobile ? 1.2 : 1.4);

    // Draw LEFT Y-axis price labels first (before clipping)
    // Highlight Y-axis area when dragging
    if (isYAxisDragging.current) {
      ctx.fillStyle = "hsla(0, 0%, 100%, 0.03)";
      ctx.fillRect(0, 0, layout.axisWidth, layout.chartHeight);
    }
    
    ctx.fillStyle = "hsla(0, 0%, 100%, 0.55)";
    ctx.font = isMobile ? "8px monospace" : "10px monospace";
    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const y = (layout.chartHeight / 4) * i;
      const price = scaledMaxPrice + padding - ((priceRange + padding * 2) / 4) * i;
      ctx.fillText(formatPrice(price), layout.axisWidth - 4, y + 3);
    }

    // Separator line between left axis and candle plot
    ctx.strokeStyle = "hsla(0, 0%, 100%, 0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(layout.plotLeft - 0.5, 0);
    ctx.lineTo(layout.plotLeft - 0.5, layout.chartHeight);
    ctx.stroke();

    // Clip candle area only (left axis excluded, right free space excluded)
    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.candlePlotLeft, 0, layout.candlePlotRight - layout.candlePlotLeft, layout.chartHeight);
    ctx.clip();

    // Grid lines (inside candle area)
    ctx.strokeStyle = "hsla(0, 0%, 100%, 0.06)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = (layout.chartHeight / 4) * i;
      ctx.beginPath();
      ctx.moveTo(layout.candlePlotLeft, y);
      ctx.lineTo(layout.candlePlotRight, y);
      ctx.stroke();
    }

    // Draw candles (or line at extreme zoom-out)
    if (lineMode) {
      ctx.strokeStyle = "hsla(0, 0%, 100%, 0.85)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      let started = false;

      for (let i = 0; i < windowCandles.length; i++) {
        const candle = windowCandles[i];
        const candleIndex = sliceStart + i;
        const slotPos = candleIndex - leftCandleIndexFloat;

        if (slotPos < -1 || slotPos > layout.candleSlots + 1) continue;

        const xCenter = layout.candlePlotLeft + slotPos * step + step / 2;
        const y =
          layout.chartHeight -
          ((candle.close_price - scaledMinPrice + padding) / (priceRange + padding * 2)) *
            layout.chartHeight;

        if (!started) {
          ctx.moveTo(xCenter, y);
          started = true;
        } else {
          ctx.lineTo(xCenter, y);
        }
      }

      ctx.stroke();
    } else {
      for (let i = 0; i < windowCandles.length; i++) {
        const candle = windowCandles[i];
        const candleIndex = sliceStart + i;
        const slotPos = candleIndex - leftCandleIndexFloat;

        if (slotPos < -1 || slotPos > layout.candleSlots + 1) continue;

        const x = layout.candlePlotLeft + slotPos * step + (step - candleWidth) / 2;
        const openY =
          layout.chartHeight -
          ((candle.open_price - scaledMinPrice + padding) / (priceRange + padding * 2)) *
            layout.chartHeight;
        const closeY =
          layout.chartHeight -
          ((candle.close_price - scaledMinPrice + padding) / (priceRange + padding * 2)) *
            layout.chartHeight;
        const highY =
          layout.chartHeight -
          ((candle.high_price - scaledMinPrice + padding) / (priceRange + padding * 2)) *
            layout.chartHeight;
        const lowY =
          layout.chartHeight -
          ((candle.low_price - scaledMinPrice + padding) / (priceRange + padding * 2)) *
            layout.chartHeight;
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
          const pattern = patternsByIndex.get(candleIndex);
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
    }
    
    // ------------------------------------------------------------
    // Trade Markers (Buy/Sell indicators - Binance style)
    // ------------------------------------------------------------
    if (tradeMarkers.length > 0 && windowCandles.length > 0) {
      const firstVisibleTime = new Date(windowCandles[0].timestamp).getTime() / 1000;
      const lastVisibleTime = new Date(windowCandles[windowCandles.length - 1].timestamp).getTime() / 1000;
      const timeStep = windowCandles.length > 1 
        ? (lastVisibleTime - firstVisibleTime) / (windowCandles.length - 1) 
        : 60;
      
      for (const marker of tradeMarkers) {
        // Find which candle this marker belongs to
        const markerTime = marker.time;
        
        // Skip if outside visible range
        if (markerTime < firstVisibleTime - timeStep || markerTime > lastVisibleTime + timeStep) continue;
        
        // Find the closest candle index
        let closestCandleIdx = -1;
        let closestDiff = Infinity;
        
        for (let i = 0; i < windowCandles.length; i++) {
          const candleTime = new Date(windowCandles[i].timestamp).getTime() / 1000;
          const diff = Math.abs(candleTime - markerTime);
          if (diff < closestDiff) {
            closestDiff = diff;
            closestCandleIdx = i;
          }
        }
        
        if (closestCandleIdx < 0) continue;
        
        const candle = windowCandles[closestCandleIdx];
        const candleIndex = sliceStart + closestCandleIdx;
        const slotPos = candleIndex - leftCandleIndexFloat;
        
        if (slotPos < -1 || slotPos > layout.candleSlots + 1) continue;
        
        const x = layout.candlePlotLeft + slotPos * step + (step - candleWidth) / 2;
        
        const isBuy = marker.position === 'belowBar';
        const highY = layout.chartHeight - ((candle.high_price - scaledMinPrice + padding) / (priceRange + padding * 2)) * layout.chartHeight;
        const lowY = layout.chartHeight - ((candle.low_price - scaledMinPrice + padding) / (priceRange + padding * 2)) * layout.chartHeight;
        
        // Position: Buy below candle, Sell above candle
        const markerY = isBuy ? lowY + 15 : highY - 15;
        const markerColor = isBuy ? '#00C853' : '#FF1744';
        const markerText = isBuy ? 'B' : 'S';
        
        // Draw circle marker
        ctx.beginPath();
        ctx.arc(x + candleWidth / 2, markerY, 7, 0, Math.PI * 2);
        ctx.fillStyle = markerColor;
        ctx.fill();
        
        // Draw text label
        ctx.font = "bold 9px sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(markerText, x + candleWidth / 2, markerY);
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
      }
    }

    ctx.restore();

    // ------------------------------------------------------------
    // Canvas drawings (trendline/horizontal/ray/fib/text)
    // ------------------------------------------------------------
    const priceToY = (price: number) =>
      layout.chartHeight - ((price - scaledMinPrice + padding) / (priceRange + padding * 2)) * layout.chartHeight;

    const candleIndexToX = (idx: number) => {
      const slotPos = idx - leftCandleIndexFloat;
      return layout.candlePlotLeft + slotPos * step + step / 2;
    };

    const drawSingle = (d: CanvasDrawing, isDraft: boolean, isSelected: boolean = false) => {
      if (d.points.length === 0) return;

      ctx.save();
      ctx.globalAlpha = isDraft ? 0.7 : 1;
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeStyle = d.color;
      ctx.fillStyle = d.color;

      const p1 = d.points[0];
      const p2 = d.points[1];

      // Draw selection glow if selected
      if (isSelected && !isDraft) {
        ctx.shadowColor = d.color;
        ctx.shadowBlur = 8;
      }

      if (d.type === 'horizontal') {
        const y = priceToY(p1.price);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(layout.candlePlotLeft, y);
        ctx.lineTo(layout.plotRight, y);
        ctx.stroke();
        
        // Draw handles if selected
        if (isSelected && !isDraft) {
          ctx.shadowBlur = 0;
          // Left handle
          ctx.beginPath();
          ctx.arc(layout.candlePlotLeft + 20, y, 6, 0, Math.PI * 2);
          ctx.fillStyle = 'white';
          ctx.fill();
          ctx.strokeStyle = d.color;
          ctx.lineWidth = 2;
          ctx.stroke();
          // Right handle
          ctx.beginPath();
          ctx.arc(layout.plotRight - 20, y, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        
        ctx.restore();
        return;
      }

      if (d.type === 'fib' && p2) {
        const startPrice = p1.price;
        const endPrice = p2.price;
        const diff = endPrice - startPrice;

        ctx.font = isMobile ? '8px monospace' : '10px monospace';
        ctx.textAlign = 'right';

        for (let i = 0; i < FIB_LEVELS.length; i++) {
          const level = FIB_LEVELS[i];
          const lvlPrice = startPrice + diff * level;
          const y = priceToY(lvlPrice);

          ctx.setLineDash(level === 0.5 ? [] : [4, 4]);
          ctx.beginPath();
          ctx.moveTo(layout.candlePlotLeft, y);
          ctx.lineTo(layout.plotRight, y);
          ctx.stroke();

          // Label in right analysis space
          ctx.setLineDash([]);
          ctx.fillStyle = 'hsla(0, 0%, 100%, 0.75)';
          ctx.fillText(`${Math.round(level * 100)}%`, layout.plotRight - 6, y - 2);
          ctx.fillStyle = d.color;
        }

        // Draw handles if selected
        if (isSelected && !isDraft) {
          ctx.shadowBlur = 0;
          const x1 = candleIndexToX(p1.candleIndex);
          const y1 = priceToY(p1.price);
          const x2 = candleIndexToX(p2.candleIndex);
          const y2 = priceToY(p2.price);
          
          // Start handle
          ctx.beginPath();
          ctx.arc(x1, y1, 6, 0, Math.PI * 2);
          ctx.fillStyle = 'white';
          ctx.fill();
          ctx.strokeStyle = d.color;
          ctx.lineWidth = 2;
          ctx.stroke();
          
          // End handle
          ctx.beginPath();
          ctx.arc(x2, y2, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.textAlign = 'left';
        ctx.restore();
        return;
      }

      if (d.type === 'text') {
        const x = candleIndexToX(p1.candleIndex);
        const y = priceToY(p1.price);
        
        if (isSelected && !isDraft) {
          ctx.shadowBlur = 0;
          // Selection box around text
          const textWidth = ctx.measureText(d.text || 'Text').width + 12;
          ctx.strokeStyle = d.color;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(x + 2, y - 18, textWidth, 20);
          ctx.setLineDash([]);
        }
        
        ctx.font = isMobile ? '10px sans-serif' : '12px sans-serif';
        ctx.fillStyle = 'hsla(0, 0%, 100%, 0.95)';
        ctx.fillText(d.text || 'Text', x + 6, y - 6);
        ctx.restore();
        return;
      }

      if (!p2) {
        // Only one point so far (draft)
        const x = candleIndexToX(p1.candleIndex);
        const y = priceToY(p1.price);
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      const x1 = candleIndexToX(p1.candleIndex);
      const y1 = priceToY(p1.price);
      const x2 = candleIndexToX(p2.candleIndex);
      const y2 = priceToY(p2.price);

      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);

      if (d.type === 'ray') {
        // Extend to the right edge
        const xEnd = layout.plotRight;
        if (Math.abs(x2 - x1) < 0.0001) {
          ctx.lineTo(xEnd, y2);
        } else {
          const t = (xEnd - x1) / (x2 - x1);
          const yEnd = y1 + (y2 - y1) * t;
          ctx.lineTo(xEnd, yEnd);
        }
      } else {
        // trendline
        ctx.lineTo(x2, y2);
      }

      ctx.stroke();
      
      // Draw handles if selected (for trendline and ray)
      if (isSelected && !isDraft) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'white';
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 2;
        
        // Start handle (circle)
        ctx.beginPath();
        ctx.arc(x1, y1, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        
        // End handle (circle)
        ctx.beginPath();
        ctx.arc(x2, y2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      
      ctx.restore();
    };

    for (const d of drawings) drawSingle(d, false, d.id === selectedDrawingId);
    if (draftDrawingRef.current) drawSingle(draftDrawingRef.current, true, false);

    // Current price line + RIGHT SIDE PRICE LABEL (in the free space)
    if (candles.length > 0) {
      const lastCandle = candles[candles.length - 1];
      const priceY =
        layout.chartHeight -
        ((lastCandle.close_price - minPrice + padding) / (priceRange + padding * 2)) *
          layout.chartHeight;
      
      // Dashed price line across candle area
      ctx.strokeStyle = "hsla(0, 0%, 100%, 0.30)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(layout.candlePlotLeft, priceY);
      ctx.lineTo(layout.plotRight, priceY);
      ctx.stroke();
      ctx.setLineDash([]);
      
      // Current price label on RIGHT side (in the free analysis space)
      const isUp = lastCandle.close_price >= lastCandle.open_price;
      const labelBgColor = isUp ? "hsl(142, 76%, 36%)" : "hsl(0, 84%, 60%)";
      const priceText = formatPrice(lastCandle.close_price);
      const labelWidth = isMobile ? 48 : 60;
      const labelHeight = isMobile ? 16 : 20;
      // Position label at the right edge of the chart
      const labelX = layout.plotRight - labelWidth - 4;
      const labelY = Math.max(
        5,
        Math.min(layout.chartHeight - labelHeight - 16, priceY - labelHeight / 2)
      );
      
      ctx.fillStyle = labelBgColor;
      ctx.beginPath();
      const r = 3;
      const anyCtx = ctx as any;
      if (typeof anyCtx.roundRect === "function") {
        anyCtx.roundRect(labelX, labelY, labelWidth, labelHeight, r);
      } else {
        const lx = labelX;
        const ly = labelY;
        const w = labelWidth;
        const h = labelHeight;
        ctx.moveTo(lx + r, ly);
        ctx.lineTo(lx + w - r, ly);
        ctx.quadraticCurveTo(lx + w, ly, lx + w, ly + r);
        ctx.lineTo(lx + w, ly + h - r);
        ctx.quadraticCurveTo(lx + w, ly + h, lx + w - r, ly + h);
        ctx.lineTo(lx + r, ly + h);
        ctx.quadraticCurveTo(lx, ly + h, lx, ly + h - r);
        ctx.lineTo(lx, ly + r);
        ctx.quadraticCurveTo(lx, ly, lx + r, ly);
        ctx.closePath();
      }
      ctx.fill();
      
      ctx.fillStyle = "hsla(0, 0%, 100%, 1)";
      ctx.font = isMobile ? "bold 9px monospace" : "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText(priceText, labelX + labelWidth / 2, labelY + (isMobile ? 11 : 14));
      
      // Countdown timer below price label
      ctx.fillStyle = "hsla(0, 0%, 100%, 0.7)";
      ctx.font = isMobile ? "7px monospace" : "9px monospace";
      ctx.fillText(candleCountdown, labelX + labelWidth / 2, labelY + labelHeight + (isMobile ? 8 : 10));
      ctx.textAlign = "left";
    }

    // Draw crosshair if active and not dragging
    const ch = crosshairRef.current;
    const crosshairStep = layout.step;
    
    // Helper function to calculate price from Y position
    const getPriceFromY = (yPos: number) => maxPrice + padding - (yPos / layout.chartHeight) * (priceRange + padding * 2);
    
    // Helper function to calculate candle index from X position
    const getCandleIndexFromX = (xPos: number) => {
      const slotPos = (xPos - layout.candlePlotLeft) / crosshairStep;
      return Math.floor(leftCandleIndexFloat + slotPos);
    };
    
    // Draw locked crosshair (first measurement point)
    if (lockedCrosshair && !isDragging.current) {
      const { x: lx, y: ly, price: lPrice, candleIndex: lCandleIdx } = lockedCrosshair;
      
      // Recalculate Y position based on price (accounts for zoom/scroll)
      const adjustedLY = layout.chartHeight - ((lPrice - minPrice + padding) / (priceRange + padding * 2)) * layout.chartHeight;
      
      // Recalculate X position based on candle index (accounts for scroll)
      const slotPosL = lCandleIdx - leftCandleIndexFloat;
      const adjustedLX = layout.candlePlotLeft + slotPosL * crosshairStep + crosshairStep / 2;
      
      if (adjustedLX >= layout.candlePlotLeft - 50 && adjustedLX <= layout.plotRight + 50) {
        // Locked crosshair lines - solid purple
        ctx.strokeStyle = "hsla(270, 80%, 60%, 0.7)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([]);
        
        // Horizontal line
        ctx.beginPath();
        ctx.moveTo(layout.candlePlotLeft, adjustedLY);
        ctx.lineTo(layout.plotRight, adjustedLY);
        ctx.stroke();
        
        // Vertical line
        ctx.beginPath();
        ctx.moveTo(adjustedLX, 0);
        ctx.lineTo(adjustedLX, layout.chartHeight);
        ctx.stroke();
        
        // Locked point marker (circle)
        ctx.beginPath();
        ctx.arc(adjustedLX, adjustedLY, 6, 0, Math.PI * 2);
        ctx.fillStyle = "hsla(270, 80%, 60%, 0.9)";
        ctx.fill();
        ctx.strokeStyle = "hsla(0, 0%, 100%, 0.9)";
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // Price label for locked crosshair
        const lockedLabelHeight = isMobile ? 14 : 18;
        const lockedLabelY = Math.max(2, Math.min(layout.chartHeight - lockedLabelHeight - 2, adjustedLY - lockedLabelHeight / 2));
        const lockedLabelWidth = isMobile ? 52 : 65;
        const lockedLabelX = layout.plotRight - lockedLabelWidth - 4;
        
        ctx.fillStyle = "hsla(270, 60%, 40%, 0.95)";
        ctx.beginPath();
        if (typeof (ctx as CanvasRenderingContext2D & { roundRect?: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect === "function") {
          (ctx as CanvasRenderingContext2D & { roundRect: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect(lockedLabelX, lockedLabelY, lockedLabelWidth, lockedLabelHeight, 3);
        } else {
          ctx.rect(lockedLabelX, lockedLabelY, lockedLabelWidth, lockedLabelHeight);
        }
        ctx.fill();
        
        ctx.fillStyle = "hsla(0, 0%, 100%, 0.95)";
        ctx.font = isMobile ? "bold 8px monospace" : "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.fillText(formatPrice(lPrice), lockedLabelX + lockedLabelWidth / 2, lockedLabelY + (isMobile ? 10 : 13));
        
        // Draw measurement data if second crosshair exists
        if (secondCrosshair) {
          const { price: sPrice, candleIndex: sCandleIdx } = secondCrosshair;
          
          // Recalculate second crosshair positions
          const adjustedSY = layout.chartHeight - ((sPrice - minPrice + padding) / (priceRange + padding * 2)) * layout.chartHeight;
          const slotPosS = sCandleIdx - leftCandleIndexFloat;
          const adjustedSX = layout.candlePlotLeft + slotPosS * crosshairStep + crosshairStep / 2;
          
          // Second crosshair lines - dashed cyan
          ctx.strokeStyle = "hsla(180, 80%, 50%, 0.7)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          
          // Horizontal line
          ctx.beginPath();
          ctx.moveTo(layout.candlePlotLeft, adjustedSY);
          ctx.lineTo(layout.plotRight, adjustedSY);
          ctx.stroke();
          
          // Vertical line
          ctx.beginPath();
          ctx.moveTo(adjustedSX, 0);
          ctx.lineTo(adjustedSX, layout.chartHeight);
          ctx.stroke();
          ctx.setLineDash([]);
          
          // Second point marker
          ctx.beginPath();
          ctx.arc(adjustedSX, adjustedSY, 6, 0, Math.PI * 2);
          ctx.fillStyle = "hsla(180, 80%, 50%, 0.9)";
          ctx.fill();
          ctx.strokeStyle = "hsla(0, 0%, 100%, 0.9)";
          ctx.lineWidth = 2;
          ctx.stroke();
          
          // Draw connecting line between two points
          ctx.strokeStyle = "hsla(0, 0%, 100%, 0.4)";
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.moveTo(adjustedLX, adjustedLY);
          ctx.lineTo(adjustedSX, adjustedSY);
          ctx.stroke();
          ctx.setLineDash([]);
          
          // Calculate measurement data
          const priceDiff = sPrice - lPrice;
          const percentChange = ((sPrice - lPrice) / lPrice) * 100;
          const candleCount = Math.abs(sCandleIdx - lCandleIdx);
          const isUp = priceDiff >= 0;
          
          // Measurement info box (between the two points)
          const boxX = Math.min(adjustedLX, adjustedSX) + Math.abs(adjustedSX - adjustedLX) / 2;
          const boxY = Math.min(adjustedLY, adjustedSY) + Math.abs(adjustedSY - adjustedLY) / 2;
          const boxWidth = isMobile ? 80 : 100;
          const boxHeight = isMobile ? 42 : 52;
          
          // Box background
          ctx.fillStyle = "hsla(0, 0%, 8%, 0.95)";
          ctx.beginPath();
          if (typeof (ctx as CanvasRenderingContext2D & { roundRect?: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect === "function") {
            (ctx as CanvasRenderingContext2D & { roundRect: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect(boxX - boxWidth / 2, boxY - boxHeight / 2, boxWidth, boxHeight, 6);
          } else {
            ctx.rect(boxX - boxWidth / 2, boxY - boxHeight / 2, boxWidth, boxHeight);
          }
          ctx.fill();
          
          // Border
          ctx.strokeStyle = isUp ? "hsla(142, 76%, 50%, 0.6)" : "hsla(0, 84%, 60%, 0.6)";
          ctx.lineWidth = 2;
          ctx.stroke();
          
          // Percentage change (large)
          ctx.fillStyle = isUp ? "hsl(142, 76%, 50%)" : "hsl(0, 84%, 60%)";
          ctx.font = isMobile ? "bold 12px sans-serif" : "bold 14px sans-serif";
          ctx.textAlign = "center";
          const percentText = `${isUp ? "+" : ""}${percentChange.toFixed(2)}%`;
          ctx.fillText(percentText, boxX, boxY - (isMobile ? 6 : 8));
          
          // Candle count
          ctx.fillStyle = "hsla(0, 0%, 80%, 1)";
          ctx.font = isMobile ? "9px sans-serif" : "11px sans-serif";
          ctx.fillText(`${candleCount} candles`, boxX, boxY + (isMobile ? 6 : 8));
          
          // Price difference
          ctx.fillStyle = "hsla(0, 0%, 60%, 1)";
          ctx.font = isMobile ? "8px monospace" : "9px monospace";
          const priceDiffText = `${isUp ? "+" : ""}${formatPrice(priceDiff)}`;
          ctx.fillText(priceDiffText, boxX, boxY + (isMobile ? 16 : 20));
          
          // Minus button to remove second crosshair (small circle)
          const minusBtnX = boxX + boxWidth / 2 - 8;
          const minusBtnY = boxY - boxHeight / 2 - 8;
          const minusBtnR = isMobile ? 8 : 10;
          
          ctx.beginPath();
          ctx.arc(minusBtnX, minusBtnY, minusBtnR, 0, Math.PI * 2);
          ctx.fillStyle = "hsla(0, 70%, 50%, 0.9)";
          ctx.fill();
          ctx.strokeStyle = "hsla(0, 0%, 100%, 0.8)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          
          // Minus symbol
          ctx.strokeStyle = "hsla(0, 0%, 100%, 1)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(minusBtnX - 4, minusBtnY);
          ctx.lineTo(minusBtnX + 4, minusBtnY);
          ctx.stroke();
        } else if (measurementMode) {
          // Show plus button when measurement mode is active but no second crosshair yet
          const plusBtnX = adjustedLX + 15;
          const plusBtnY = adjustedLY - 15;
          const plusBtnR = isMobile ? 10 : 12;
          
          ctx.beginPath();
          ctx.arc(plusBtnX, plusBtnY, plusBtnR, 0, Math.PI * 2);
          ctx.fillStyle = "hsla(142, 70%, 45%, 0.9)";
          ctx.fill();
          ctx.strokeStyle = "hsla(0, 0%, 100%, 0.8)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          
          // Plus symbol
          ctx.strokeStyle = "hsla(0, 0%, 100%, 1)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(plusBtnX - 5, plusBtnY);
          ctx.lineTo(plusBtnX + 5, plusBtnY);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(plusBtnX, plusBtnY - 5);
          ctx.lineTo(plusBtnX, plusBtnY + 5);
          ctx.stroke();
          
          // Hint text
          ctx.fillStyle = "hsla(0, 0%, 100%, 0.7)";
          ctx.font = isMobile ? "8px sans-serif" : "10px sans-serif";
          ctx.textAlign = "left";
          ctx.fillText("Click + or tap to add 2nd point", plusBtnX + plusBtnR + 5, plusBtnY + 3);
        }
      }
    }
    
    // Draw regular crosshair if not locked and not dragging
    if (ch && !isDragging.current && !lockedCrosshair) {
      const { x, y } = ch;
      
      // Only draw if cursor is within chart area
      if (x >= layout.candlePlotLeft && x <= layout.plotRight && y >= 0 && y <= layout.chartHeight) {
        // Crosshair lines - dashed style
        ctx.strokeStyle = "hsla(0, 0%, 100%, 0.35)";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        
        // Horizontal line
        ctx.beginPath();
        ctx.moveTo(layout.candlePlotLeft, y);
        ctx.lineTo(layout.plotRight, y);
        ctx.stroke();
        
        // Vertical line
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, layout.chartHeight);
        ctx.stroke();
        
        ctx.setLineDash([]);
        
        // Price label on left axis
        const crosshairPrice = getPriceFromY(y);
        const priceLabelHeight = isMobile ? 14 : 18;
        const priceLabelY = Math.max(2, Math.min(layout.chartHeight - priceLabelHeight - 2, y - priceLabelHeight / 2));
        
        ctx.fillStyle = "hsla(0, 0%, 30%, 0.9)";
        ctx.fillRect(0, priceLabelY, layout.axisWidth - 2, priceLabelHeight);
        ctx.fillStyle = "hsla(0, 0%, 100%, 0.95)";
        ctx.font = isMobile ? "bold 8px monospace" : "bold 9px monospace";
        ctx.textAlign = "right";
        ctx.fillText(formatPrice(crosshairPrice), layout.axisWidth - 5, priceLabelY + (isMobile ? 10 : 13));
        ctx.textAlign = "left";
        
        // Find which candle the cursor is on and show OHLC
        const candleIndex = getCandleIndexFromX(x);
        
        if (candleIndex >= 0 && candleIndex < candles.length) {
          const hoveredCandle = candles[candleIndex];
          
          // OHLC tooltip box at top-left of chart area
          const tooltipX = layout.candlePlotLeft + 8;
          const tooltipY = 8;
          const lineHeight = isMobile ? 11 : 14;
          
          ctx.fillStyle = "hsla(0, 0%, 10%, 0.85)";
          ctx.beginPath();
          const tooltipW = isMobile ? 130 : 160;
          const tooltipH = lineHeight * 4 + 10;
          if (typeof (ctx as CanvasRenderingContext2D & { roundRect?: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect === "function") {
            (ctx as CanvasRenderingContext2D & { roundRect: (x: number, y: number, w: number, h: number, r: number) => void }).roundRect(tooltipX, tooltipY, tooltipW, tooltipH, 4);
          } else {
            ctx.rect(tooltipX, tooltipY, tooltipW, tooltipH);
          }
          ctx.fill();
          
          ctx.font = isMobile ? "9px monospace" : "10px monospace";
          
          const isUp = hoveredCandle.close_price >= hoveredCandle.open_price;
          
          // O
          ctx.fillStyle = "hsla(0, 0%, 60%, 1)";
          ctx.fillText("O", tooltipX + 6, tooltipY + lineHeight);
          ctx.fillStyle = isUp ? "hsl(142, 76%, 50%)" : "hsl(0, 84%, 60%)";
          ctx.fillText(formatPrice(hoveredCandle.open_price), tooltipX + 22, tooltipY + lineHeight);
          
          // H
          ctx.fillStyle = "hsla(0, 0%, 60%, 1)";
          ctx.fillText("H", tooltipX + 6, tooltipY + lineHeight * 2);
          ctx.fillStyle = "hsl(142, 76%, 50%)";
          ctx.fillText(formatPrice(hoveredCandle.high_price), tooltipX + 22, tooltipY + lineHeight * 2);
          
          // L
          ctx.fillStyle = "hsla(0, 0%, 60%, 1)";
          ctx.fillText("L", tooltipX + 6, tooltipY + lineHeight * 3);
          ctx.fillStyle = "hsl(0, 84%, 60%)";
          ctx.fillText(formatPrice(hoveredCandle.low_price), tooltipX + 22, tooltipY + lineHeight * 3);
          
          // C
          ctx.fillStyle = "hsla(0, 0%, 60%, 1)";
          ctx.fillText("C", tooltipX + 6, tooltipY + lineHeight * 4);
          ctx.fillStyle = isUp ? "hsl(142, 76%, 50%)" : "hsl(0, 84%, 60%)";
          ctx.fillText(formatPrice(hoveredCandle.close_price), tooltipX + 22, tooltipY + lineHeight * 4);
        }
      }
    }
  }, [candles, patternsByIndex, candleCountdown, isMobile, lockedCrosshair, secondCrosshair, measurementMode, drawings, selectedDrawingId]);

  // Hit detection for drawings
  const hitTestDrawing = useCallback((
    clientX: number,
    clientY: number
  ): { drawingId: string | null; mode: DragMode } => {
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    if (!rect || candles.length === 0) return { drawingId: null, mode: 'none' };

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const layout = getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile);
    
    // Calculate visible window parameters
    const effectiveRightPadSlots = Math.min(layout.rightPadSlots, Math.floor(layout.candleSlots * 0.6));
    const visibleSlots = Math.max(1, layout.candleSlots - effectiveRightPadSlots);
    const maxOffset = Math.max(0, candles.length - visibleSlots);
    const clampedOffset = clamp(scrollOffsetRef.current, 0, maxOffset);
    const rightSlotIndex = Math.max(0, layout.candleSlots - effectiveRightPadSlots - 1);
    const rightCandleIndex = candles.length - 1 - clampedOffset;
    const leftCandleIndexFloat = rightCandleIndex - rightSlotIndex;

    const sliceStart = Math.max(0, Math.floor(leftCandleIndexFloat));
    const sliceEnd = Math.min(candles.length - 1, Math.max(sliceStart, Math.ceil(rightCandleIndex) + effectiveRightPadSlots));
    const windowCandles = candles.slice(sliceStart, sliceEnd + 1);
    if (windowCandles.length === 0) return { drawingId: null, mode: 'none' };

    let maxPrice = -Infinity;
    let minPrice = Infinity;
    for (const c of windowCandles) {
      if (c.high_price > maxPrice) maxPrice = c.high_price;
      if (c.low_price < minPrice) minPrice = c.low_price;
    }
    const priceRange = maxPrice - minPrice || 1;
    const padding = priceRange * (isMobile ? 0.03 : 0.035);

    const priceToY = (price: number) =>
      layout.chartHeight - ((price - minPrice + padding) / (priceRange + padding * 2)) * layout.chartHeight;

    const candleIndexToX = (idx: number) => {
      const slotPos = idx - leftCandleIndexFloat;
      return layout.candlePlotLeft + slotPos * layout.step + layout.step / 2;
    };

    const handleRadius = 10; // Hit area for handles
    const lineThreshold = 8; // Hit area for lines

    // Check drawings in reverse order (top-most first)
    for (let i = drawings.length - 1; i >= 0; i--) {
      const d = drawings[i];
      if (d.points.length === 0) continue;

      const p1 = d.points[0];
      const p2 = d.points[1];
      
      if (d.type === 'horizontal') {
        const lineY = priceToY(p1.price);
        if (Math.abs(y - lineY) < lineThreshold && x >= layout.candlePlotLeft && x <= layout.plotRight) {
          return { drawingId: d.id, mode: 'move' };
        }
        continue;
      }
      
      if (d.type === 'text') {
        const tx = candleIndexToX(p1.candleIndex);
        const ty = priceToY(p1.price);
        if (x >= tx && x <= tx + 80 && y >= ty - 20 && y <= ty + 5) {
          return { drawingId: d.id, mode: 'move' };
        }
        continue;
      }
      
      if (!p2) continue;

      const x1 = candleIndexToX(p1.candleIndex);
      const y1 = priceToY(p1.price);
      const x2 = candleIndexToX(p2.candleIndex);
      const y2 = priceToY(p2.price);

      // Check start handle
      const distStart = Math.sqrt((x - x1) ** 2 + (y - y1) ** 2);
      if (distStart < handleRadius) {
        return { drawingId: d.id, mode: 'resize-start' };
      }

      // Check end handle
      const distEnd = Math.sqrt((x - x2) ** 2 + (y - y2) ** 2);
      if (distEnd < handleRadius) {
        return { drawingId: d.id, mode: 'resize-end' };
      }

      // Check line hit (point-to-line distance)
      const lineLen = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
      if (lineLen > 0) {
        const t = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / (lineLen * lineLen)));
        const projX = x1 + t * (x2 - x1);
        const projY = y1 + t * (y2 - y1);
        const distToLine = Math.sqrt((x - projX) ** 2 + (y - projY) ** 2);
        
        if (distToLine < lineThreshold) {
          return { drawingId: d.id, mode: 'move' };
        }
      }
    }

    return { drawingId: null, mode: 'none' };
  }, [candles, drawings, isMobile]);

  const scheduleDraw = useCallback(() => {
    if (drawRaf.current) return;
    drawRaf.current = requestAnimationFrame(() => {
      drawRaf.current = null;
      drawChart();
    });
  }, [drawChart]);

  useEffect(() => {
    scheduleDraw();
  }, [candles, patternsByIndex, candleCountdown, isMobile, zoom, drawings, scheduleDraw]);

  useEffect(() => {
    return () => {
      if (drawRaf.current) cancelAnimationFrame(drawRaf.current);
      if (yAxisDragRaf.current) cancelAnimationFrame(yAxisDragRaf.current);
    };
  }, []);

  // Momentum animation
  const animateMomentum = useCallback(() => {
    if (Math.abs(velocityX.current) < 0.1) {
      animationFrame.current = null;
      return;
    }
    
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    const layout = rect 
      ? getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile)
      : getLayout({ width: isMobile ? 360 : 1024, height: 240 }, zoomRef.current, isMobile);
    const maxOffset = getMaxOffset(candles.length, layout);

    scrollOffsetRef.current = clamp(scrollOffsetRef.current + velocityX.current, 0, maxOffset);
    scheduleDraw();
    
    // Friction
    velocityX.current *= 0.92;
    animationFrame.current = requestAnimationFrame(animateMomentum);
  }, [candles.length, isMobile, scheduleDraw]);

  const computeAnchoredOffset = useCallback((
    params: {
      clientX: number;
      newZoom: number;
      oldZoom: number;
      oldOffset: number;
    }
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return params.oldOffset;

    const rect = canvas.getBoundingClientRect();
    const x = params.clientX - rect.left;

    const oldLayout = getLayout({ width: rect.width, height: rect.height }, params.oldZoom, isMobile);
    const newLayout = getLayout({ width: rect.width, height: rect.height }, params.newZoom, isMobile);

    // If user zooms inside the right “free space”, anchor to the last candle slot.
    const isOnRightPad = x >= oldLayout.candlePlotRight;
    const isOnLeftAxis = x < oldLayout.candlePlotLeft;
    const oldAnchorSlot = isOnRightPad
      ? oldLayout.candleSlots - 1
      : isOnLeftAxis
        ? 0
        : clamp(Math.floor((x - oldLayout.candlePlotLeft) / oldLayout.step), 0, oldLayout.candleSlots - 1);
    const newAnchorSlot = isOnRightPad
      ? newLayout.candleSlots - 1
      : isOnLeftAxis
        ? 0
        : clamp(Math.floor((x - newLayout.candlePlotLeft) / newLayout.step), 0, newLayout.candleSlots - 1);

    // Clamp old offset first to ensure valid anchor calculation
    const oldMaxOffset = getMaxOffset(candles.length, oldLayout);
    const clampedOldOffset = clamp(params.oldOffset, 0, oldMaxOffset);
    
    const oldRightIndex = Math.max(0, (candles.length - 1) - clampedOldOffset);
    const anchorIndex = oldRightIndex - (oldLayout.candleSlots - 1 - oldAnchorSlot);

    const newMaxOffset = getMaxOffset(candles.length, newLayout);
    let newOffset = (candles.length - 1 - anchorIndex) - (newLayout.candleSlots - 1 - newAnchorSlot);
    
    // CRITICAL: Ensure we never go negative (would push latest candle off-screen right)
    newOffset = clamp(newOffset, 0, newMaxOffset);
    
    // Extra safety: if zooming out and we're near the latest candles, keep them visible
    if (params.newZoom < params.oldZoom && clampedOldOffset < 5) {
      newOffset = Math.min(newOffset, 3);
    }
    
    return newOffset;
  }, [candles.length, isMobile]);

  // Mouse wheel zoom (cursor-anchored, no auto-scroll/jump)
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();

    // Stop momentum when user zooms
    if (animationFrame.current) {
      cancelAnimationFrame(animationFrame.current);
      animationFrame.current = null;
    }
    velocityX.current = 0;

    const oldZoom = zoomRef.current;
    const oldOffset = scrollOffsetRef.current;

    // Trackpads can send huge deltas; damp it a bit
    const zoomFactor = e.deltaY > 0 ? 0.92 : 1.08;
    const newZoom = clamp(oldZoom * zoomFactor, 0.3, 5);

    const newOffset = computeAnchoredOffset({
      clientX: e.clientX,
      newZoom,
      oldZoom,
      oldOffset,
    });

    zoomRef.current = newZoom;
    scrollOffsetRef.current = newOffset;
    setZoom(newZoom);
    scheduleDraw();
  }, [computeAnchoredOffset, scheduleDraw]);

  // Mouse drag - TradingView style: content follows drag (RIGHT = older, LEFT = newer)
  const getInteractionPoint = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    if (!rect || candles.length === 0) return null;

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const layout = getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile);

    const effectiveRightPadSlots = Math.min(layout.rightPadSlots, Math.floor(layout.candleSlots * 0.6));
    const visibleSlots = Math.max(1, layout.candleSlots - effectiveRightPadSlots);
    const maxOffset = Math.max(0, candles.length - visibleSlots);
    const clampedOffset = clamp(scrollOffsetRef.current, 0, maxOffset);

    const rightSlotIndex = Math.max(0, layout.candleSlots - effectiveRightPadSlots - 1);
    const rightCandleIndex = candles.length - 1 - clampedOffset;
    const leftCandleIndexFloat = rightCandleIndex - rightSlotIndex;

    const sliceStart = Math.max(0, Math.floor(leftCandleIndexFloat));
    const sliceEnd = Math.min(
      candles.length - 1,
      Math.max(sliceStart, Math.ceil(rightCandleIndex) + effectiveRightPadSlots)
    );
    const windowCandles = candles.slice(sliceStart, sliceEnd + 1);
    if (windowCandles.length === 0) return null;

    let maxPrice = -Infinity;
    let minPrice = Infinity;
    for (const c of windowCandles) {
      if (c.high_price > maxPrice) maxPrice = c.high_price;
      if (c.low_price < minPrice) minPrice = c.low_price;
    }
    const rawPriceRange = maxPrice - minPrice || 1;
    // Apply price scale multiplier for consistency with chart rendering (use ref for smooth dragging)
    const priceRange = rawPriceRange / priceScaleMultiplierRef.current;
    const midPrice = (maxPrice + minPrice) / 2;
    const scaledMaxPrice = midPrice + priceRange / 2;
    const scaledMinPrice = midPrice - priceRange / 2;
    const padding = priceRange * (isMobile ? 0.03 : 0.035);

    const price = scaledMaxPrice + padding - (y / layout.chartHeight) * (priceRange + padding * 2);
    const slotPos = (x - layout.candlePlotLeft) / layout.step;
    const candleIndex = Math.floor(leftCandleIndexFloat + slotPos);

    return { x, y, price, candleIndex, layout };
  }, [candles, isMobile]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    
    // Check if click is on Y-axis area (left side)
    if (rect) {
      const x = e.clientX - rect.left;
      const layout = getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile);
      
      if (x < layout.axisWidth) {
        // Y-axis drag to adjust price scale
        e.preventDefault();
        isYAxisDragging.current = true;
        yAxisDragStartY.current = e.clientY;
        yAxisDragStartMultiplier.current = priceScaleMultiplierRef.current;
        scheduleDraw();
        return;
      }
    }
    
    // Check for drawing hit first when in cursor mode
    if (drawingTool === 'cursor') {
      const hit = hitTestDrawing(e.clientX, e.clientY);
      
      if (hit.drawingId) {
        e.preventDefault();
        setSelectedDrawingId(hit.drawingId);
        setDragMode(hit.mode);
        
        const p = getInteractionPoint(e.clientX, e.clientY);
        if (p) {
          const drawing = drawings.find(d => d.id === hit.drawingId);
          if (drawing) {
            dragStartRef.current = {
              candleIndex: p.candleIndex,
              price: p.price,
              originalPoints: drawing.points.map(pt => ({ ...pt })),
            };
          }
        }
        
        isDragging.current = true;
        scheduleDraw();
        return;
      }
      
      // Deselect if clicking empty area
      if (selectedDrawingId) {
        setSelectedDrawingId(null);
        setDragMode('none');
        scheduleDraw();
      }
    }
    
    if (drawingTool !== 'cursor') {
      e.preventDefault();

      const p = getInteractionPoint(e.clientX, e.clientY);
      if (!p) return;

      // Only handle drawing inside chart area
      if (p.x < p.layout.candlePlotLeft || p.x > p.layout.plotRight || p.y < 0 || p.y > p.layout.chartHeight) return;

      if (drawingTool === 'horizontal') {
        const id = `drawing-${Date.now()}`;
        setDrawings(prev => ([
          ...prev,
          {
            id,
            type: 'horizontal',
            color: drawingColor,
            points: [{ candleIndex: p.candleIndex, price: p.price }],
          },
        ]));
        setDrawingTool('cursor');
        scheduleDraw();
        return;
      }

      if (drawingTool === 'text') {
        const text = window.prompt('Text:', 'Note');
        if (!text) return;
        const id = `drawing-${Date.now()}`;
        setDrawings(prev => ([
          ...prev,
          {
            id,
            type: 'text',
            color: drawingColor,
            text,
            points: [{ candleIndex: p.candleIndex, price: p.price }],
          },
        ]));
        setDrawingTool('cursor');
        scheduleDraw();
        return;
      }

      isDrawingRef.current = true;
      const id = `drawing-${Date.now()}`;
      draftDrawingRef.current = {
        id,
        type: drawingTool,
        color: drawingColor,
        points: [
          { candleIndex: p.candleIndex, price: p.price },
          { candleIndex: p.candleIndex, price: p.price },
        ],
      };
      scheduleDraw();
      return;
    }

    // Pan/drag
    isDragging.current = true;
    lastX.current = e.clientX;
    lastMoveTime.current = Date.now();
    velocityX.current = 0;
    if (animationFrame.current) {
      cancelAnimationFrame(animationFrame.current);
      animationFrame.current = null;
    }
  }, [drawingTool, drawingColor, getInteractionPoint, scheduleDraw, hitTestDrawing, selectedDrawingId, drawings, isMobile]);
  
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    
    // Handle Y-axis drag for price scale adjustment - SMOOTH: use ref, not state
    if (isYAxisDragging.current && rect) {
      e.preventDefault();
      const dy = e.clientY - yAxisDragStartY.current;
      // Drag up = zoom in (multiplier increases), drag down = zoom out
      // Reduced sensitivity for smoother feel
      const sensitivity = 0.004;
      const newMultiplier = clamp(yAxisDragStartMultiplier.current * (1 - dy * sensitivity), 0.2, 5);
      
      // Update ref immediately for smooth rendering (no re-render)
      priceScaleMultiplierRef.current = newMultiplier;
      
      // Use RAF for smooth drawing instead of immediate scheduleDraw
      if (!yAxisDragRaf.current) {
        yAxisDragRaf.current = requestAnimationFrame(() => {
          yAxisDragRaf.current = null;
          drawChart();
        });
      }
      return;
    }
    
    // Always update crosshair position
    if (rect) {
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      crosshairRef.current = { x, y };
      
      // Update cursor style based on position
      const layout = getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile);
      if (x < layout.axisWidth && canvas) {
        canvas.style.cursor = 'ns-resize';
      } else if (drawingTool !== 'cursor' && canvas) {
        canvas.style.cursor = 'crosshair';
      } else if (canvas) {
        canvas.style.cursor = 'default';
      }
      
      if (!isDragging.current && !isYAxisDragging.current) {
        scheduleDraw();
      }
    }
    
    if (isDrawingRef.current) {
      const p = getInteractionPoint(e.clientX, e.clientY);
      if (!p || !draftDrawingRef.current) return;
      if (p.x < p.layout.candlePlotLeft || p.x > p.layout.plotRight || p.y < 0 || p.y > p.layout.chartHeight) return;
      draftDrawingRef.current = {
        ...draftDrawingRef.current,
        points: [draftDrawingRef.current.points[0], { candleIndex: p.candleIndex, price: p.price }],
      };
      scheduleDraw();
      return;
    }
    
    // Handle drawing drag/resize
    if (isDragging.current && selectedDrawingId && dragMode !== 'none' && dragStartRef.current) {
      const p = getInteractionPoint(e.clientX, e.clientY);
      if (!p) return;
      
      const deltaCandleIndex = p.candleIndex - dragStartRef.current.candleIndex;
      const deltaPrice = p.price - dragStartRef.current.price;
      const originalPoints = dragStartRef.current.originalPoints;
      
      setDrawings(prev => prev.map(d => {
        if (d.id !== selectedDrawingId) return d;
        
        if (dragMode === 'move') {
          // Move all points
          return {
            ...d,
            points: originalPoints.map(pt => ({
              candleIndex: pt.candleIndex + deltaCandleIndex,
              price: pt.price + deltaPrice,
            })),
          };
        } else if (dragMode === 'resize-start' && originalPoints.length >= 2) {
          // Only move first point
          return {
            ...d,
            points: [
              { candleIndex: originalPoints[0].candleIndex + deltaCandleIndex, price: originalPoints[0].price + deltaPrice },
              originalPoints[1],
            ],
          };
        } else if (dragMode === 'resize-end' && originalPoints.length >= 2) {
          // Only move second point
          return {
            ...d,
            points: [
              originalPoints[0],
              { candleIndex: originalPoints[1].candleIndex + deltaCandleIndex, price: originalPoints[1].price + deltaPrice },
            ],
          };
        }
        return d;
      }));
      
      scheduleDraw();
      return;
    }

    if (!isDragging.current) return;
    
    // Hide crosshair while dragging
    crosshairRef.current = null;
    
    const dx = e.clientX - lastX.current;
    const now = Date.now();
    const dt = now - lastMoveTime.current;

    const step = rect ? getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile).step : (isMobile ? 6 : 8);
    const offsetChange = dx / Math.max(1, step);

    if (dt > 0) {
      // velocity in "bars per frame" (roughly)
      velocityX.current = offsetChange * (16 / dt);
    }
    
    lastX.current = e.clientX;
    lastMoveTime.current = now;
    
    // Load more candles when approaching oldest loaded edge
    const layoutNow = rect
      ? getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile)
      : getLayout({ width: isMobile ? 360 : 1024, height: 240 }, zoomRef.current, isMobile);
    
    const maxOffset = getMaxOffset(candles.length, layoutNow);
    const nextOffset = clamp(scrollOffsetRef.current + offsetChange, 0, maxOffset);

    const candleSlots = layoutNow.candleSlots;
    const loadMoreThreshold = Math.max(0, candles.length - candleSlots - 8);
    if (nextOffset >= loadMoreThreshold && !isLoading) {
      loadMoreCandles();
    }

    scrollOffsetRef.current = nextOffset;
    scheduleDraw();
  }, [candles.length, getInteractionPoint, isLoading, loadMoreCandles, isMobile, scheduleDraw, selectedDrawingId, dragMode]);
  
  // Mouse leave - hide crosshair
  const handleMouseLeave = useCallback(() => {
    crosshairRef.current = null;
    
    // Stop Y-axis drag - sync ref to state
    if (isYAxisDragging.current) {
      isYAxisDragging.current = false;
      if (yAxisDragRaf.current) {
        cancelAnimationFrame(yAxisDragRaf.current);
        yAxisDragRaf.current = null;
      }
      setPriceScaleMultiplier(priceScaleMultiplierRef.current);
      scheduleDraw();
      return;
    }
    
    if (isDrawingRef.current) {
      isDrawingRef.current = false;
      draftDrawingRef.current = null;
      scheduleDraw();
      return;
    }
    if (!isDragging.current) {
      scheduleDraw();
    }
    isDragging.current = false;
    setDragMode('none');
    dragStartRef.current = null;
    // Start momentum scrolling
    if (Math.abs(velocityX.current) > 0.5 && !selectedDrawingId) {
      animateMomentum();
    }
  }, [animateMomentum, scheduleDraw, selectedDrawingId]);
  
  const handleMouseUp = useCallback(() => {
    // Stop Y-axis drag - sync ref to state on release
    if (isYAxisDragging.current) {
      isYAxisDragging.current = false;
      // Cancel any pending RAF
      if (yAxisDragRaf.current) {
        cancelAnimationFrame(yAxisDragRaf.current);
        yAxisDragRaf.current = null;
      }
      // Sync ref value to state on release
      setPriceScaleMultiplier(priceScaleMultiplierRef.current);
      scheduleDraw();
      return;
    }
    
    if (isDrawingRef.current && draftDrawingRef.current) {
      const completed = draftDrawingRef.current;
      isDrawingRef.current = false;
      draftDrawingRef.current = null;

      // Ignore zero-length drawings
      if (completed.points.length >= 2) {
        setDrawings(prev => [...prev, completed]);
      }
      setDrawingTool('cursor');
      scheduleDraw();
      return;
    }

    // Stop drawing drag
    if (selectedDrawingId && dragMode !== 'none') {
      setDragMode('none');
      dragStartRef.current = null;
      isDragging.current = false;
      scheduleDraw();
      return;
    }

    isDragging.current = false;
    // Start momentum scrolling
    if (Math.abs(velocityX.current) > 0.5) {
      animateMomentum();
    }
  }, [animateMomentum, scheduleDraw, selectedDrawingId, dragMode]);

  // Click handler for measurement tool
  // Click handler disabled - no locked crosshair on click
  const handleChartClick = useCallback((_e: React.MouseEvent) => {
    // Do nothing on click - cursor stays default, no crosshair lock
  }, []);

  // Clear measurement/selection on escape key, delete selected drawing
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLockedCrosshair(null);
        setSecondCrosshair(null);
        setMeasurementMode(false);
        setSelectedDrawingId(null);
        setDragMode('none');
        scheduleDraw();
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawingId) {
        setDrawings(prev => prev.filter(d => d.id !== selectedDrawingId));
        setSelectedDrawingId(null);
        setDragMode('none');
        scheduleDraw();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [scheduleDraw, selectedDrawingId]);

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
      const touchX = e.touches[0].clientX;
      const touchY = e.touches[0].clientY;
      
      // Check for drawing hit first when in cursor mode
      if (drawingTool === 'cursor') {
        const hit = hitTestDrawing(touchX, touchY);
        
        if (hit.drawingId) {
          e.preventDefault();
          setSelectedDrawingId(hit.drawingId);
          setDragMode(hit.mode);
          
          const p = getInteractionPoint(touchX, touchY);
          if (p) {
            const drawing = drawings.find(d => d.id === hit.drawingId);
            if (drawing) {
              dragStartRef.current = {
                candleIndex: p.candleIndex,
                price: p.price,
                originalPoints: drawing.points.map(pt => ({ ...pt })),
              };
            }
          }
          
          isDragging.current = true;
          scheduleDraw();
          return;
        }
        
        // Deselect if tapping empty area
        if (selectedDrawingId) {
          setSelectedDrawingId(null);
          setDragMode('none');
        }
      }
      
      // Handle drawing tools on mobile
      if (drawingTool !== 'cursor') {
        e.preventDefault();
        const p = getInteractionPoint(touchX, touchY);
        if (p && p.x >= p.layout.candlePlotLeft && p.x <= p.layout.plotRight && p.y >= 0 && p.y <= p.layout.chartHeight) {
          if (drawingTool === 'horizontal') {
            const id = `drawing-${Date.now()}`;
            setDrawings(prev => ([
              ...prev,
              {
                id,
                type: 'horizontal',
                color: drawingColor,
                points: [{ candleIndex: p.candleIndex, price: p.price }],
              },
            ]));
            setDrawingTool('cursor');
            scheduleDraw();
            return;
          }

          if (drawingTool === 'text') {
            const text = window.prompt('Text:', 'Note');
            if (text) {
              const id = `drawing-${Date.now()}`;
              setDrawings(prev => ([
                ...prev,
                {
                  id,
                  type: 'text',
                  color: drawingColor,
                  text,
                  points: [{ candleIndex: p.candleIndex, price: p.price }],
                },
              ]));
            }
            setDrawingTool('cursor');
            scheduleDraw();
            return;
          }

          // Start multi-point drawing (trendline, ray, fib)
          isDrawingRef.current = true;
          const id = `drawing-${Date.now()}`;
          draftDrawingRef.current = {
            id,
            type: drawingTool,
            color: drawingColor,
            points: [
              { candleIndex: p.candleIndex, price: p.price },
              { candleIndex: p.candleIndex, price: p.price },
            ],
          };
          scheduleDraw();
          return;
        }
      }
      
      isDragging.current = true;
      isPinching.current = false;
      lastX.current = touchX;
      lastY.current = touchY;
      lastMoveTime.current = Date.now();
      velocityX.current = 0;
      hasMoved.current = false;
      
      // Store touch start position for double-tap detection only
      touchStartPos.current = {
        x: touchX,
        y: touchY,
        time: Date.now()
      };
      
      // Double tap to reset zoom only
      const now = Date.now();
      if (now - lastTapTime.current < 300) {
        zoomRef.current = 1;
        scrollOffsetRef.current = 0;
        setZoom(1);
        scheduleDraw();
      }
      lastTapTime.current = now;
    } else if (e.touches.length === 2) {
      isDragging.current = false;
      isPinching.current = true;
      lastTouchDistance.current = getTouchDistance(e.touches);
      touchStartPos.current = null;
    }
  }, [scheduleDraw, drawingTool, drawingColor, getInteractionPoint, hitTestDrawing, selectedDrawingId, drawings]);
  
  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    e.preventDefault();
    
    // Handle drawing move on mobile
    if (isDrawingRef.current && e.touches.length === 1) {
      const p = getInteractionPoint(e.touches[0].clientX, e.touches[0].clientY);
      if (p && draftDrawingRef.current) {
        if (p.x >= p.layout.candlePlotLeft && p.x <= p.layout.plotRight && p.y >= 0 && p.y <= p.layout.chartHeight) {
          draftDrawingRef.current = {
            ...draftDrawingRef.current,
            points: [draftDrawingRef.current.points[0], { candleIndex: p.candleIndex, price: p.price }],
          };
          scheduleDraw();
        }
      }
      return;
    }
    
    // Handle drawing drag/resize on mobile
    if (isDragging.current && selectedDrawingId && dragMode !== 'none' && dragStartRef.current && e.touches.length === 1) {
      const p = getInteractionPoint(e.touches[0].clientX, e.touches[0].clientY);
      if (!p) return;
      
      const deltaCandleIndex = p.candleIndex - dragStartRef.current.candleIndex;
      const deltaPrice = p.price - dragStartRef.current.price;
      const originalPoints = dragStartRef.current.originalPoints;
      
      setDrawings(prev => prev.map(d => {
        if (d.id !== selectedDrawingId) return d;
        
        if (dragMode === 'move') {
          return {
            ...d,
            points: originalPoints.map(pt => ({
              candleIndex: pt.candleIndex + deltaCandleIndex,
              price: pt.price + deltaPrice,
            })),
          };
        } else if (dragMode === 'resize-start' && originalPoints.length >= 2) {
          return {
            ...d,
            points: [
              { candleIndex: originalPoints[0].candleIndex + deltaCandleIndex, price: originalPoints[0].price + deltaPrice },
              originalPoints[1],
            ],
          };
        } else if (dragMode === 'resize-end' && originalPoints.length >= 2) {
          return {
            ...d,
            points: [
              originalPoints[0],
              { candleIndex: originalPoints[1].candleIndex + deltaCandleIndex, price: originalPoints[1].price + deltaPrice },
            ],
          };
        }
        return d;
      }));
      
      scheduleDraw();
      return;
    }
    
    // Mark that we've moved (not a tap)
    if (touchStartPos.current) {
      const dx = e.touches[0].clientX - touchStartPos.current.x;
      const dy = e.touches[0].clientY - touchStartPos.current.y;
      if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
        hasMoved.current = true;
      }
    }
    
    if (e.touches.length === 1 && isDragging.current && !isPinching.current) {
      const dx = e.touches[0].clientX - lastX.current;
      const now = Date.now();
      const dt = now - lastMoveTime.current;

      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const step = rect ? getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile).step : 6;
      const offsetChange = dx / Math.max(1, step);

      if (dt > 0) {
        velocityX.current = offsetChange * (16 / dt);
      }
      
      lastX.current = e.touches[0].clientX;
      lastMoveTime.current = now;
      
      const layoutNow = rect
        ? getLayout({ width: rect.width, height: rect.height }, zoomRef.current, isMobile)
        : getLayout({ width: 360, height: 240 }, zoomRef.current, isMobile);
      
      const maxOffset = getMaxOffset(candles.length, layoutNow);
      const nextOffset = clamp(scrollOffsetRef.current + offsetChange, 0, maxOffset);

      const candleSlots = layoutNow.candleSlots;
      const loadMoreThreshold = Math.max(0, candles.length - candleSlots - 8);
      if (nextOffset >= loadMoreThreshold && !isLoading) {
        loadMoreCandles();
      }

      scrollOffsetRef.current = nextOffset;
      scheduleDraw();
    } else if (e.touches.length === 2 && isPinching.current) {
      const distance = getTouchDistance(e.touches);
      if (lastTouchDistance.current > 0) {
        const scale = distance / lastTouchDistance.current;

        // Pinch-zoom anchored to pinch midpoint
        const oldZoom = zoomRef.current;
        const oldOffset = scrollOffsetRef.current;
        const newZoom = clamp(oldZoom * scale, 0.3, 5);
        const midClientX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const newOffset = computeAnchoredOffset({
          clientX: midClientX,
          newZoom,
          oldZoom,
          oldOffset,
        });

        zoomRef.current = newZoom;
        scrollOffsetRef.current = newOffset;
        setZoom(newZoom);
        scheduleDraw();
      }
      lastTouchDistance.current = distance;
    }
  }, [candles.length, isLoading, loadMoreCandles, isMobile, computeAnchoredOffset, getInteractionPoint, scheduleDraw, selectedDrawingId, dragMode]);
  
  const handleTouchEnd = useCallback((_e: React.TouchEvent) => {
    // Handle drawing end on mobile
    if (isDrawingRef.current && draftDrawingRef.current) {
      const completed = draftDrawingRef.current;
      isDrawingRef.current = false;
      draftDrawingRef.current = null;

      // Save the drawing if it has two points
      if (completed.points.length >= 2) {
        setDrawings(prev => [...prev, completed]);
      }
      setDrawingTool('cursor');
      scheduleDraw();
      
      touchStartPos.current = null;
      hasMoved.current = false;
      return;
    }
    
    // Stop drawing drag on mobile
    if (selectedDrawingId && dragMode !== 'none') {
      setDragMode('none');
      dragStartRef.current = null;
      isDragging.current = false;
      scheduleDraw();
      touchStartPos.current = null;
      hasMoved.current = false;
      return;
    }
    
    isDragging.current = false;
    isPinching.current = false;
    lastTouchDistance.current = 0;
    
    // No crosshair/measurement on tap - just reset touch tracking
    touchStartPos.current = null;
    hasMoved.current = false;
    
    // Start momentum if we were dragging
    if (Math.abs(velocityX.current) > 0.5 && !selectedDrawingId) {
      animateMomentum();
    }
  }, [animateMomentum, scheduleDraw, selectedDrawingId, dragMode]);

  const resetZoom = useCallback(() => {
    zoomRef.current = 1;
    scrollOffsetRef.current = 0;
    setZoom(1);
    setPriceScaleMultiplier(1);
    priceScaleMultiplierRef.current = 1;
    scheduleDraw();
  }, [scheduleDraw]);
  
  if (!token) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        Select a token to view chart
      </div>
    );
  }
  
  // Launch pool removed - no longer needed
  
  return (
    <div className={`h-full flex flex-col min-h-0 overflow-hidden ${isFullscreen ? 'bg-background' : ''}`} ref={containerRef}>
      {/* Compact Timeframe Selector - memoized to prevent re-renders */}
      <TimeframeSelector 
        timeframe={timeframe} 
        isLoading={isLoading} 
        onTimeframeChange={handleTimeframeChange}
        onResetZoom={resetZoom}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        activeView={activeView}
        onViewChange={setActiveView}
        showDrawingTools={showDrawingTools}
        onToggleDrawingTools={() => setShowDrawingTools(!showDrawingTools)}
        isMobile={isMobile}
      />

      {activeView === 'coinInfo' ? (
        <CoinInfoPanel token={token} />
      ) : (
        <div className="flex-1 min-h-0 relative">
          {/* Drawing Tools Panel */}
          <DrawingToolsPanel
            isOpen={showDrawingTools}
            onClose={() => setShowDrawingTools(false)}
            activeTool={drawingTool}
            onToolChange={(tool) => {
              // Cancel any in-progress drawing when switching tools
              isDrawingRef.current = false;
              draftDrawingRef.current = null;
              setSelectedDrawingId(null);
              setDragMode('none');
              setDrawingTool(tool);
              scheduleDraw();
            }}
            selectedColor={drawingColor}
            onColorChange={setDrawingColor}
            onClearAll={() => {
              isDrawingRef.current = false;
              draftDrawingRef.current = null;
              setDrawings([]);
              setSelectedDrawingId(null);
              setDragMode('none');
              scheduleDraw();
            }}
            onDeleteSelected={() => {
              if (selectedDrawingId) {
                setDrawings(prev => prev.filter(d => d.id !== selectedDrawingId));
                setSelectedDrawingId(null);
                setDragMode('none');
                scheduleDraw();
              }
            }}
            drawingCount={drawings.length}
            hasSelection={!!selectedDrawingId}
          />
          
          {/* Minimal loading indicator */}
          {isLoading && !isTokenChanging && candles.length > 0 && (
            <div className="absolute top-2 right-2 z-10">
              <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          )}
          {/* Full CubeLoader */}
          {(candles.length === 0 || isTokenChanging) && isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm z-10">
              <CubeLoader size={40} />
            </div>
          )}
          
          {/* Drawing Mode Indicator */}
          {drawingTool !== 'cursor' && (
            <div className="absolute left-1/2 -translate-x-1/2 top-10 z-20 bg-primary/90 text-primary-foreground px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 shadow-lg animate-in fade-in">
              <PenTool className="w-3 h-3" />
              <span>{DRAWING_TOOLS.find(t => t.id === drawingTool)?.label} mode</span>
              <button
                onClick={() => setDrawingTool('cursor')}
                className="hover:bg-white/20 rounded p-0.5 transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full touch-none"
            style={{ cursor: drawingTool !== 'cursor' ? 'crosshair' : 'default' }}
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseLeave}
            onClick={handleChartClick}
            onDoubleClick={resetZoom}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          />
        </div>
      )}
    </div>
  );
});

TradingChart.displayName = 'TradingChart';
