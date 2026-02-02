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

export const ChartDrawingTools = ({ chart, series, onToolChange, containerRef }: ChartDrawingToolsProps) => {
  const [activeTool, setActiveTool] = useState<DrawingTool>('cursor');
  const [selectedColor, setSelectedColor] = useState('#2196F3');
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentDrawing, setCurrentDrawing] = useState<Drawing | null>(null);
  const [showToolbar, setShowToolbar] = useState(false);
  
  // Refs for price lines created on chart
  const priceLinesRef = useRef<Map<string, ReturnType<typeof series["createPriceLine"]>[]>>(new Map());
  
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
      {/* Floating Toolbar Toggle */}
      <button
        onClick={() => setShowToolbar(!showToolbar)}
        className={`absolute right-2 top-2 z-30 w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
          showToolbar 
            ? 'bg-primary text-primary-foreground' 
            : 'bg-card/90 border border-border/50 text-muted-foreground hover:text-foreground hover:bg-accent/50'
        } backdrop-blur-sm shadow-sm`}
        title="Drawing Tools"
      >
        <TrendingUp className="w-4 h-4" />
      </button>
      
      {/* Drawing Toolbar */}
      {showToolbar && (
        <div className="absolute right-2 top-12 z-30 bg-card/95 backdrop-blur-md rounded-xl border border-border/50 shadow-xl p-2 space-y-1 animate-fade-in">
          {/* Tools */}
          <div className="space-y-0.5">
            {TOOL_CONFIG.map(({ id, icon: Icon, label, shortcut }) => (
              <button
                key={id}
                onClick={() => {
                  setActiveTool(id);
                  setIsDrawing(false);
                  setCurrentDrawing(null);
                }}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  activeTool === id
                    ? 'bg-primary/20 text-primary'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                }`}
                title={`${label}${shortcut ? ` (Alt+${shortcut})` : ''}`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="flex-1 text-left">{label}</span>
                {shortcut && (
                  <span className="text-[9px] text-muted-foreground bg-muted px-1 rounded">
                    {shortcut}
                  </span>
                )}
              </button>
            ))}
          </div>
          
          {/* Divider */}
          <div className="border-t border-border/30 my-1" />
          
          {/* Color Picker */}
          <div className="relative">
            <button
              onClick={() => setShowColorPicker(!showColorPicker)}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-all"
            >
              <div 
                className="w-3.5 h-3.5 rounded-full border border-white/20"
                style={{ backgroundColor: selectedColor }}
              />
              <span className="flex-1 text-left">Color</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${showColorPicker ? 'rotate-180' : ''}`} />
            </button>
            
            {showColorPicker && (
              <div className="mt-1 flex flex-wrap gap-1 p-1 bg-muted/30 rounded-lg">
                {COLORS.map(color => (
                  <button
                    key={color}
                    onClick={() => {
                      setSelectedColor(color);
                      setShowColorPicker(false);
                    }}
                    className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 ${
                      selectedColor === color ? 'border-white' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            )}
          </div>
          
          {/* Divider */}
          <div className="border-t border-border/30 my-1" />
          
          {/* Actions */}
          <div className="space-y-0.5">
            <button
              onClick={handleUndo}
              disabled={drawings.length === 0}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              title="Undo (Ctrl+Z)"
            >
              <span className="text-[10px]">↩</span>
              <span>Undo</span>
            </button>
            <button
              onClick={clearAllDrawings}
              disabled={drawings.length === 0}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-danger hover:bg-danger/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear All</span>
            </button>
          </div>
          
          {/* Drawing Count */}
          {drawings.length > 0 && (
            <div className="text-[10px] text-muted-foreground text-center pt-1">
              {drawings.length} drawing{drawings.length !== 1 ? 's' : ''}
            </div>
          )}
        </div>
      )}
      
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
