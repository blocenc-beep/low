import { useState, useCallback, useEffect, useRef } from "react";
import { 
  TrendingUp, 
  Minus, 
  ArrowRight, 
  Ruler,
  Type,
  Trash2,
  MousePointer,
  X,
  ChevronDown
} from "lucide-react";
import { IChartApi, ISeriesApi, Time, LineStyle, CreatePriceLineOptions } from "lightweight-charts";
import { saveChartDrawings, getChartDrawings, clearChartDrawings, ChartDrawing } from "@/lib/indexedDB";

export type DrawingTool = 'cursor' | 'trendline' | 'horizontal' | 'ray' | 'fib' | 'text';

interface Drawing {
  id: string;
  type: DrawingTool;
  points: { time: Time; price: number }[];
  color: string;
  lineStyle?: LineStyle;
  text?: string;
}

interface ChartDrawingToolsProps {
  chart: IChartApi | null;
  series: ISeriesApi<"Candlestick"> | null;
  onToolChange?: (tool: DrawingTool) => void;
  containerRef: React.RefObject<HTMLDivElement>;
  isVisible?: boolean;
  onClose?: () => void;
  tokenId?: string; // Token ID for persisting drawings
}

const TOOL_CONFIG: { id: DrawingTool; icon: React.ElementType; label: string; shortcut?: string }[] = [
  { id: 'cursor', icon: MousePointer, label: 'Cursor', shortcut: 'Esc' },
  { id: 'trendline', icon: TrendingUp, label: 'Trend Line', shortcut: 'T' },
  { id: 'horizontal', icon: Minus, label: 'Horizontal Line', shortcut: 'H' },
  { id: 'ray', icon: ArrowRight, label: 'Ray Line', shortcut: 'R' },
  { id: 'fib', icon: Ruler, label: 'Fibonacci', shortcut: 'F' },
  { id: 'text', icon: Type, label: 'Text', shortcut: 'X' },
];

const COLORS = [
  '#00C853', // Green
  '#FF1744', // Red
  '#2196F3', // Blue
  '#FF9800', // Orange
  '#9C27B0', // Purple
  '#FFEB3B', // Yellow
  '#FFFFFF', // White
];

const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

export const ChartDrawingTools = ({ chart, series, onToolChange, containerRef, isVisible = true, onClose, tokenId }: ChartDrawingToolsProps) => {
  const [activeTool, setActiveTool] = useState<DrawingTool>('cursor');
  const [selectedColor, setSelectedColor] = useState('#2196F3');
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentDrawing, setCurrentDrawing] = useState<Drawing | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  
  // Refs for price lines created on chart
  const priceLinesRef = useRef<Map<string, ReturnType<typeof series["createPriceLine"]>[]>>(new Map());
  
  // Load saved drawings from IndexedDB when token changes
  useEffect(() => {
    if (!tokenId || !series) return;
    
    const loadDrawings = async () => {
      try {
        const savedDrawings = await getChartDrawings(tokenId);
        if (savedDrawings.length > 0) {
          // Convert saved drawings to our Drawing type and recreate on chart
          const loadedDrawings: Drawing[] = savedDrawings.map(d => ({
            id: d.id,
            type: d.type as DrawingTool,
            points: d.points.map(p => ({ time: p.time as Time, price: p.price })),
            color: d.color,
            lineStyle: d.lineStyle,
            text: d.text,
          }));
          
          // Recreate price lines on chart
          loadedDrawings.forEach(drawing => {
            if (drawing.type === 'horizontal' && drawing.points[0]) {
              addHorizontalLine(drawing.points[0].price, drawing.color, drawing.id);
            } else if (drawing.type === 'fib' && drawing.points.length >= 2) {
              addFibonacciLevels(
                drawing.points[0].price,
                drawing.points[1].price,
                drawing.color,
                drawing.id
              );
            }
          });
          
          setDrawings(loadedDrawings);
        }
        setIsLoaded(true);
      } catch (error) {
        console.error('Failed to load saved drawings:', error);
        setIsLoaded(true);
      }
    };
    
    loadDrawings();
  }, [tokenId, series]);
  
  // Save drawings to IndexedDB whenever they change
  useEffect(() => {
    if (!tokenId || !isLoaded) return;
    
    const saveDrawingsToStorage = async () => {
      try {
        const drawingsToSave: ChartDrawing[] = drawings.map(d => ({
          id: d.id,
          type: d.type,
          points: d.points.map(p => ({ time: p.time as number | string, price: p.price })),
          color: d.color,
          lineStyle: d.lineStyle,
          text: d.text,
        }));
        await saveChartDrawings(tokenId, drawingsToSave);
      } catch (error) {
        console.error('Failed to save drawings:', error);
      }
    };
    
    saveDrawingsToStorage();
  }, [drawings, tokenId, isLoaded]);
  
  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      
      switch (e.key.toLowerCase()) {
        case 'escape':
          setActiveTool('cursor');
          setIsDrawing(false);
          setCurrentDrawing(null);
          break;
        case 't':
          if (e.altKey) {
            e.preventDefault();
            setActiveTool('trendline');
          }
          break;
        case 'h':
          if (e.altKey) {
            e.preventDefault();
            setActiveTool('horizontal');
          }
          break;
        case 'r':
          if (e.altKey) {
            e.preventDefault();
            setActiveTool('ray');
          }
          break;
        case 'f':
          if (e.altKey) {
            e.preventDefault();
            setActiveTool('fib');
          }
          break;
        case 'z':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handleUndo();
          }
          break;
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawings]);
  
  // Notify parent of tool changes
  useEffect(() => {
    onToolChange?.(activeTool);
  }, [activeTool, onToolChange]);
  
  // Clear all drawings when chart changes
  useEffect(() => {
    return () => {
      clearAllDrawings();
    };
  }, [chart, series]);
  
  const handleUndo = useCallback(() => {
    if (drawings.length === 0) return;
    
    const lastDrawing = drawings[drawings.length - 1];
    removeDrawingFromChart(lastDrawing.id);
    setDrawings(prev => prev.slice(0, -1));
  }, [drawings]);
  
  const removeDrawingFromChart = (drawingId: string) => {
    const lines = priceLinesRef.current.get(drawingId);
    if (lines && series) {
      lines.forEach(line => {
        try {
          series.removePriceLine(line);
        } catch {
          // Line may already be removed
        }
      });
    }
    priceLinesRef.current.delete(drawingId);
  };
  
  const clearAllDrawings = () => {
    drawings.forEach(d => removeDrawingFromChart(d.id));
    setDrawings([]);
    priceLinesRef.current.clear();
  };
  
  // Add horizontal price line to chart
  const addHorizontalLine = useCallback((price: number, color: string, drawingId: string) => {
    if (!series) return;
    
    const options: CreatePriceLineOptions = {
      price,
      color,
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: '',
    };
    
    const line = series.createPriceLine(options);
    const existing = priceLinesRef.current.get(drawingId) || [];
    priceLinesRef.current.set(drawingId, [...existing, line]);
  }, [series]);
  
  // Add fibonacci levels
  const addFibonacciLevels = useCallback((startPrice: number, endPrice: number, color: string, drawingId: string) => {
    if (!series) return;
    
    const diff = endPrice - startPrice;
    const lines: ReturnType<typeof series.createPriceLine>[] = [];
    
    FIB_LEVELS.forEach((level, idx) => {
      const price = startPrice + diff * level;
      const levelColor = idx === 0 || idx === FIB_LEVELS.length - 1 ? color : `${color}80`;
      
      const options: CreatePriceLineOptions = {
        price,
        color: levelColor,
        lineWidth: 1,
        lineStyle: idx === 3 ? LineStyle.Solid : LineStyle.Dashed,
        axisLabelVisible: true,
        title: `${(level * 100).toFixed(1)}%`,
      };
      
      const line = series.createPriceLine(options);
      lines.push(line);
    });
    
    priceLinesRef.current.set(drawingId, lines);
  }, [series]);
  
  // Handle click on chart to place drawing points
  const handleChartClick = useCallback((price: number, time: Time) => {
    if (activeTool === 'cursor') return;
    
    if (activeTool === 'horizontal') {
      // Single click for horizontal line
      const drawingId = `drawing-${Date.now()}`;
      const newDrawing: Drawing = {
        id: drawingId,
        type: 'horizontal',
        points: [{ time, price }],
        color: selectedColor,
      };
      
      addHorizontalLine(price, selectedColor, drawingId);
      setDrawings(prev => [...prev, newDrawing]);
      setActiveTool('cursor');
      return;
    }
    
    if (!isDrawing) {
      // First point
      const drawingId = `drawing-${Date.now()}`;
      setCurrentDrawing({
        id: drawingId,
        type: activeTool,
        points: [{ time, price }],
        color: selectedColor,
      });
      setIsDrawing(true);
    } else if (currentDrawing) {
      // Second point - complete drawing
      const completedDrawing: Drawing = {
        ...currentDrawing,
        points: [...currentDrawing.points, { time, price }],
      };
      
      if (completedDrawing.type === 'fib') {
        addFibonacciLevels(
          completedDrawing.points[0].price,
          completedDrawing.points[1].price,
          completedDrawing.color,
          completedDrawing.id
        );
      }
      
      setDrawings(prev => [...prev, completedDrawing]);
      setCurrentDrawing(null);
      setIsDrawing(false);
      setActiveTool('cursor');
    }
  }, [activeTool, isDrawing, currentDrawing, selectedColor, addHorizontalLine, addFibonacciLevels]);
  
  // Subscribe to chart clicks
  useEffect(() => {
    if (!chart || !series) return;
    
    const handleClick = (param: any) => {
      if (!param.point || !param.time) return;
      
      const price = series.coordinateToPrice(param.point.y);
      if (price !== null) {
        handleChartClick(price, param.time);
      }
    };
    
    chart.subscribeClick(handleClick);
    return () => chart.unsubscribeClick(handleClick);
  }, [chart, series, handleChartClick]);
  
  // Update cursor based on active tool
  useEffect(() => {
    if (!containerRef.current) return;
    
    containerRef.current.style.cursor = activeTool === 'cursor' ? 'default' : 'crosshair';
  }, [activeTool, containerRef]);
  
  return (
    <>
      {/* Drawing Toolbar - Positioned at top right, compact on mobile */}
      <div className="absolute right-1 top-1 z-30 bg-card/95 backdrop-blur-md rounded-lg border border-border/50 shadow-xl p-1.5 space-y-0.5 animate-fade-in max-w-[140px] sm:max-w-none sm:right-2 sm:top-2 sm:p-2 sm:space-y-1 sm:rounded-xl">
        {/* Close Button */}
        <div className="flex items-center justify-between mb-0.5 sm:mb-1">
          <span className="text-[8px] sm:text-[10px] font-medium text-muted-foreground px-0.5 sm:px-1">Drawing Tools</span>
          {onClose && (
            <button
              onClick={onClose}
              className="w-4 h-4 sm:w-5 sm:h-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
            >
              <X className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
            </button>
          )}
        </div>
        
        {/* Tools - Grid layout on mobile for compact view */}
        <div className="grid grid-cols-3 gap-0.5 sm:grid-cols-1 sm:space-y-0.5">
          {TOOL_CONFIG.map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              onClick={() => {
                setActiveTool(id);
                setIsDrawing(false);
                setCurrentDrawing(null);
              }}
              className={`flex items-center justify-center sm:justify-start gap-1 sm:gap-2 p-1 sm:px-2 sm:py-1.5 rounded sm:rounded-lg text-[9px] sm:text-xs font-medium transition-all ${
                activeTool === id
                  ? 'bg-primary/20 text-primary'
                  : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
              }`}
              title={label}
            >
              <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline flex-1 text-left">{label}</span>
            </button>
          ))}
        </div>
        
        {/* Divider */}
        <div className="border-t border-border/30 my-0.5 sm:my-1" />
        
        {/* Color Picker - Compact on mobile */}
        <div className="relative">
          <button
            onClick={() => setShowColorPicker(!showColorPicker)}
            className="w-full flex items-center gap-1 sm:gap-2 px-1 py-1 sm:px-2 sm:py-1.5 rounded sm:rounded-lg text-[9px] sm:text-xs font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-all"
          >
            <div 
              className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full border border-white/20"
              style={{ backgroundColor: selectedColor }}
            />
            <span className="flex-1 text-left text-[9px] sm:text-xs">Color</span>
            <ChevronDown className={`w-2.5 h-2.5 sm:w-3 sm:h-3 transition-transform ${showColorPicker ? 'rotate-180' : ''}`} />
          </button>
          
          {showColorPicker && (
            <div className="mt-0.5 sm:mt-1 flex flex-wrap gap-0.5 sm:gap-1 p-0.5 sm:p-1 bg-muted/30 rounded sm:rounded-lg">
              {COLORS.map(color => (
                <button
                  key={color}
                  onClick={() => {
                    setSelectedColor(color);
                    setShowColorPicker(false);
                  }}
                  className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full border-2 transition-transform hover:scale-110 ${
                    selectedColor === color ? 'border-white' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          )}
        </div>
        
        {/* Divider */}
        <div className="border-t border-border/30 my-0.5 sm:my-1" />
        
        {/* Actions - Compact on mobile */}
        <div className="flex gap-0.5 sm:block sm:space-y-0.5">
          <button
            onClick={clearAllDrawings}
            disabled={drawings.length === 0}
            className="flex-1 sm:w-full flex items-center justify-center sm:justify-start gap-1 sm:gap-2 p-1 sm:px-2 sm:py-1.5 rounded sm:rounded-lg text-[9px] sm:text-xs font-medium text-destructive hover:bg-destructive/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">Clear All</span>
          </button>
        </div>
        
        {/* Drawing Count - Only on desktop or if drawings exist */}
        {drawings.length > 0 && (
          <div className="text-[8px] sm:text-[10px] text-muted-foreground text-center pt-0.5 sm:pt-1">
            ({drawings.length})
          </div>
        )}
      </div>
      
      {/* Active Drawing Indicator */}
      {isDrawing && currentDrawing && (
        <div className="absolute left-1/2 -translate-x-1/2 top-12 z-30 bg-primary/90 text-primary-foreground px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 shadow-lg animate-fade-in">
          <span>Click to set {currentDrawing.type === 'fib' ? 'second' : 'end'} point</span>
          <button
            onClick={() => {
              setIsDrawing(false);
              setCurrentDrawing(null);
              setActiveTool('cursor');
            }}
            className="hover:bg-white/20 rounded p-0.5 transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </>
  );
};
