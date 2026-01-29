import { useEffect, useState, useMemo, useRef, memo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowUp, ArrowDown, ArrowLeftRight } from "lucide-react";
import { formatPrice, formatNumber } from "@/lib/formatNumber";

interface Order {
  id: number;
  price: number;
  amount: number;
  side: "buy" | "sell";
  user_id: string;
}

interface OrderBookProps {
  token: any;
  userId: string;
}

// THROTTLE (not debounce) - executes first, ignores rest within window
const THROTTLE_MS = 300;
const FALLBACK_POLL_INTERVAL = 60000;

const OrderBookComponent = ({
  token,
  userId
}: OrderBookProps) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [lastPrice, setLastPrice] = useState<number>(0);
  const [priceChange, setPriceChange] = useState<"up" | "down" | null>(null);
  const [userOrders, setUserOrders] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [showTotal, setShowTotal] = useState(false);
  
  const lastPriceRef = useRef<number>(0);
  const tokenIdRef = useRef<string | null>(null);
  const lastFetchTimeRef = useRef<number>(0);
  const isFetchingRef = useRef(false);
  const mountedRef = useRef(true);

  const updatePriceWithAnimation = useCallback((newPrice: number) => {
    if (newPrice <= 0) return;
    if (lastPriceRef.current > 0 && newPrice !== lastPriceRef.current) {
      setPriceChange(newPrice > lastPriceRef.current ? "up" : "down");
      setTimeout(() => setPriceChange(null), 1000);
    }
    setLastPrice(newPrice);
    lastPriceRef.current = newPrice;
  }, []);

  // Optimized fetch - minimal columns, proper typing
  const fetchOrders = useCallback(async (force = false) => {
    const currentTokenId = tokenIdRef.current;
    if (!currentTokenId || !mountedRef.current) return;
    
    // THROTTLE: Skip if fetched recently (unless forced)
    const now = Date.now();
    if (!force && isFetchingRef.current) return;
    if (!force && now - lastFetchTimeRef.current < THROTTLE_MS) return;
    
    isFetchingRef.current = true;
    lastFetchTimeRef.current = now;

    try {
      const { data, error } = await supabase
        .from("orders")
        .select("id, price, amount, filled_amount, side, user_id")
        .eq("token_id", currentTokenId)
        .in("status", ["open", "partial"])
        .order("price", { ascending: false })
        .limit(100);

      if (error) {
        console.error("OrderBook fetch error:", error);
        return;
      }

      // Only update if still same token
      if (!mountedRef.current || tokenIdRef.current !== currentTokenId) return;

      if (data && data.length > 0) {
        const mappedOrders: Order[] = data
          .filter(o => o.side === 'buy' || o.side === 'sell')
          .map(o => ({
            id: o.id,
            price: parseFloat(String(o.price || "0")),
            amount: parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || "0")),
            side: o.side as "buy" | "sell",
            user_id: o.user_id || "",
          }))
          .filter(o => o.amount > 0.00000001);

        setOrders(mappedOrders);
        
        const userOrderIds = new Set(data.filter(o => o.user_id === userId).map(o => o.id));
        setUserOrders(userOrderIds);
      } else {
        setOrders([]);
      }
      
      setIsLoading(false);
    } catch (error) {
      console.error("OrderBook load error:", error);
      setIsLoading(false);
    } finally {
      isFetchingRef.current = false;
    }
  }, [userId]);

  // Main effect - Token change handling
  useEffect(() => {
    mountedRef.current = true;
    
    if (!token?.id) {
      setOrders([]);
      setIsLoading(false);
      tokenIdRef.current = null;
      return;
    }
    
    // Clear old data BEFORE setting new token ID (prevents race conditions)
    setOrders([]);
    setIsLoading(true);
    tokenIdRef.current = token.id;
    lastFetchTimeRef.current = 0; // Reset throttle for new token
    
    // IMMEDIATE initial load (force = true bypasses throttle)
    fetchOrders(true);
    
    // Get price from token prop
    const currentPrice = parseFloat(String(token.current_price || token.market_price || 0));
    if (currentPrice > 0) {
      updatePriceWithAnimation(currentPrice);
    }

    // REALTIME subscription - uses throttled fetch
    const channel = supabase
      .channel(`orderbook-${token.id}-${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `token_id=eq.${token.id}`
        },
        () => {
          // Throttled fetch - first call executes, subsequent ignored within window
          fetchOrders();
        }
      )
      .subscribe();

    // Fallback polling (1 min) - only when tab visible
    const fallbackInterval = setInterval(() => {
      if (!document.hidden) {
        fetchOrders(true);
      }
    }, FALLBACK_POLL_INTERVAL);

    // Listen for trade-completed events for instant refresh
    const handleTradeCompleted = (e: CustomEvent) => {
      if (e.detail?.tokenId === token.id) {
        fetchOrders(true);
      }
    };
    window.addEventListener("trade-completed", handleTradeCompleted as EventListener);

    return () => {
      mountedRef.current = false;
      supabase.removeChannel(channel);
      clearInterval(fallbackInterval);
      window.removeEventListener("trade-completed", handleTradeCompleted as EventListener);
      tokenIdRef.current = null;
    };
  }, [token?.id, fetchOrders, updatePriceWithAnimation]);

  // Update price from token prop changes
  useEffect(() => {
    if (token?.current_price) {
      const newPrice = parseFloat(String(token.current_price));
      if (newPrice > 0) {
        updatePriceWithAnimation(newPrice);
      }
    }
  }, [token?.current_price, updatePriceWithAnimation]);

  // Group orders - limit to 5 per side
  const groupedOrders = useMemo(() => {
    const sellGroups = new Map<number, { amount: number; total: number; orders: Order[] }>();
    const buyGroups = new Map<number, { amount: number; total: number; orders: Order[] }>();

    orders.forEach(order => {
      const roundedPrice = Math.round(order.price * 100000000) / 100000000;
      const map = order.side === "sell" ? sellGroups : buyGroups;
      
      if (!map.has(roundedPrice)) {
        map.set(roundedPrice, { amount: 0, total: 0, orders: [] });
      }
      const group = map.get(roundedPrice)!;
      group.amount += order.amount;
      group.total += order.price * order.amount;
      group.orders.push(order);
    });

    // Sell: sort ascending (lowest at bottom near price), take top 5
    const sellArray = Array.from(sellGroups.entries())
      .map(([price, data]) => ({ price, ...data }))
      .sort((a, b) => a.price - b.price)
      .slice(0, 5);

    // Buy: sort descending (highest at top near price), take top 5
    const buyArray = Array.from(buyGroups.entries())
      .map(([price, data]) => ({ price, ...data }))
      .sort((a, b) => b.price - a.price)
      .slice(0, 5);

    return { sellOrders: sellArray, buyOrders: buyArray };
  }, [orders]);

  // Calculate buyer/seller ratio
  const buyerSellerRatio = useMemo(() => {
    const totalBuy = groupedOrders.buyOrders.reduce((sum, o) => sum + o.total, 0);
    const totalSell = groupedOrders.sellOrders.reduce((sum, o) => sum + o.total, 0);
    const total = totalBuy + totalSell;
    if (total === 0) return { buyPercent: 50, sellPercent: 50 };
    return {
      buyPercent: Math.round((totalBuy / total) * 100),
      sellPercent: Math.round((totalSell / total) * 100),
    };
  }, [groupedOrders]);

  const handlePriceClick = (price: number) => {
    window.dispatchEvent(new CustomEvent("orderbook-price-click", { detail: price }));
  };

  if (!token) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground p-4">
        Select a token
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground p-4">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  const currentPrice = parseFloat(String(token.current_price || token.market_price || 0));
  const displayPrice = lastPrice || currentPrice;
  const maxSellTotal = Math.max(...groupedOrders.sellOrders.map(o => o.total), 1);
  const maxBuyTotal = Math.max(...groupedOrders.buyOrders.map(o => o.total), 1);

  return (
    <div className="h-full flex flex-col bg-card">
      {/* Buyer/Seller Ratio - Ultra Premium Trading Battle */}
      <div className="px-3 py-3 border-b border-border/30 bg-gradient-to-b from-black/40 to-card/80">
        {/* Battle Header */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">Bulls</span>
          </div>
          <span className="text-[9px] text-muted-foreground/60 font-medium">⚔️ MARKET BATTLE</span>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-rose-400">Bears</span>
            <div className="w-2 h-2 rounded-full bg-rose-400 animate-pulse shadow-[0_0_8px_rgba(244,63,94,0.8)]" />
          </div>
        </div>
        
        {/* Main Battle Bar */}
        <div className="relative h-10 rounded-xl overflow-hidden bg-black/60 border border-white/10 shadow-inner">
          {/* Animated background particles */}
          <div className="absolute inset-0 opacity-30">
            <div className="absolute left-[20%] top-1/2 w-1 h-1 bg-emerald-400 rounded-full animate-ping" />
            <div className="absolute left-[40%] top-1/3 w-0.5 h-0.5 bg-emerald-300 rounded-full animate-pulse" />
            <div className="absolute right-[30%] top-2/3 w-1 h-1 bg-rose-400 rounded-full animate-ping" />
            <div className="absolute right-[15%] top-1/4 w-0.5 h-0.5 bg-rose-300 rounded-full animate-pulse" />
          </div>
          
          {/* Buy Side - Emerald Power */}
          <div 
            className="absolute left-0 top-0 h-full transition-all duration-700 ease-out"
            style={{ width: `${buyerSellerRatio.buyPercent}%` }}
          >
            <div className="h-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-green-400 relative overflow-hidden">
              {/* Shine effect */}
              <div className="absolute inset-0 bg-gradient-to-b from-white/30 via-transparent to-black/20" />
              {/* Moving glow */}
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-[shimmer_2s_infinite]" 
                   style={{ animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }} />
            </div>
            
            {/* Buy percentage badge */}
            <div className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <span className="text-lg font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)] tabular-nums">
                {buyerSellerRatio.buyPercent}%
              </span>
              <span className="text-[8px] font-bold text-white/70 uppercase">buy</span>
            </div>
          </div>
          
          {/* Sell Side - Rose Power */}
          <div 
            className="absolute right-0 top-0 h-full transition-all duration-700 ease-out"
            style={{ width: `${buyerSellerRatio.sellPercent}%` }}
          >
            <div className="h-full bg-gradient-to-l from-rose-600 via-rose-500 to-red-400 relative overflow-hidden">
              {/* Shine effect */}
              <div className="absolute inset-0 bg-gradient-to-b from-white/30 via-transparent to-black/20" />
              {/* Moving glow */}
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                   style={{ animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }} />
            </div>
            
            {/* Sell percentage badge */}
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <span className="text-[8px] font-bold text-white/70 uppercase">sell</span>
              <span className="text-lg font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)] tabular-nums">
                {buyerSellerRatio.sellPercent}%
              </span>
            </div>
          </div>
          
          {/* Epic Center Clash Line */}
          <div 
            className="absolute top-0 h-full w-1 transition-all duration-700 ease-out z-10"
            style={{ left: `calc(${buyerSellerRatio.buyPercent}% - 2px)` }}
          >
            <div className="h-full w-full bg-white shadow-[0_0_15px_rgba(255,255,255,0.9),0_0_30px_rgba(255,255,255,0.5)]" />
            {/* Clash sparks */}
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-3 h-3 bg-yellow-300 rounded-full blur-sm animate-ping opacity-60" />
            <div className="absolute top-3/4 left-1/2 -translate-x-1/2 w-2 h-2 bg-yellow-200 rounded-full blur-sm animate-pulse" />
          </div>
        </div>
        
        {/* Power Level Indicators */}
        <div className="flex items-center justify-between mt-2 px-1">
          <div className="flex items-center gap-1.5">
            {[...Array(5)].map((_, i) => (
              <div 
                key={i} 
                className={`h-1 w-3 rounded-full transition-all duration-300 ${
                  i < Math.ceil(buyerSellerRatio.buyPercent / 20) 
                    ? 'bg-emerald-400 shadow-[0_0_4px_rgba(52,211,153,0.6)]' 
                    : 'bg-muted/30'
                }`} 
              />
            ))}
          </div>
          <span className="text-[8px] text-muted-foreground/50 font-medium">POWER LEVEL</span>
          <div className="flex items-center gap-1.5">
            {[...Array(5)].map((_, i) => (
              <div 
                key={i} 
                className={`h-1 w-3 rounded-full transition-all duration-300 ${
                  i < Math.ceil(buyerSellerRatio.sellPercent / 20) 
                    ? 'bg-rose-400 shadow-[0_0_4px_rgba(244,63,94,0.6)]' 
                    : 'bg-muted/30'
                }`} 
              />
            ))}
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="px-3 py-1.5 border-b border-border">
        <div className="grid grid-cols-2 text-xs text-muted-foreground font-medium">
          <span>Price</span>
          <button onClick={() => setShowTotal(!showTotal)} className="text-right flex items-center justify-end gap-1">
            <span>{showTotal ? "Total" : "Amount"}</span>
            <ArrowLeftRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col">
        <div className="flex-1 overflow-y-auto">
          {/* Sell orders - reversed so lowest price is closest to current price */}
          {[...groupedOrders.sellOrders].reverse().map((order, idx) => {
            const hasUserOrder = order.orders.some(o => userOrders.has(o.id));
            const barWidth = (order.total / maxSellTotal) * 100;
            
            return (
              <div 
                key={`sell-${order.price}-${idx}`} 
                className="grid grid-cols-2 px-3 py-2 text-sm hover:bg-secondary/50 cursor-pointer relative"
                onClick={() => handlePriceClick(order.price)}
              >
                <div className="absolute inset-y-0 right-0 bg-danger/10" style={{ width: `${barWidth}%` }} />
                {hasUserOrder && <div className="absolute left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-yellow-500" />}
                <span className="text-danger font-mono relative z-10 font-medium">{formatPrice(order.price)}</span>
                <span className="font-mono text-right relative z-10 font-medium">
                  {showTotal ? `$${formatNumber(order.total, 2)}` : formatNumber(order.amount, 2)}
                </span>
              </div>
            );
          })}

          {/* No orders message */}
          {groupedOrders.sellOrders.length === 0 && groupedOrders.buyOrders.length === 0 && (
            <div className="text-center text-muted-foreground text-sm py-4">
              No open orders
            </div>
          )}

          {/* Current Price */}
          {token && displayPrice > 0 && (
            <div className={`px-3 py-2 font-bold text-sm border-y border-border flex items-center justify-between ${
              priceChange === "up" ? "bg-success/10" :
              priceChange === "down" ? "bg-danger/10" : ""
            }`}>
              <div className="flex items-center gap-1.5">
                <span className={`text-base font-bold ${
                  priceChange === "up" ? "text-success" : priceChange === "down" ? "text-danger" : "text-foreground"
                }`}>
                  {formatPrice(displayPrice)}
                </span>
                {priceChange === "up" && <ArrowUp className="w-3.5 h-3.5 text-success" />}
                {priceChange === "down" && <ArrowDown className="w-3.5 h-3.5 text-danger" />}
              </div>
              <span className="text-xs text-muted-foreground font-normal">${formatNumber(displayPrice, 4)}</span>
            </div>
          )}

          {/* Buy orders */}
          {groupedOrders.buyOrders.map((order, idx) => {
            const hasUserOrder = order.orders.some(o => userOrders.has(o.id));
            const barWidth = (order.total / maxBuyTotal) * 100;
            
            return (
              <div 
                key={`buy-${order.price}-${idx}`} 
                className="grid grid-cols-2 px-3 py-2 text-sm hover:bg-secondary/50 cursor-pointer relative"
                onClick={() => handlePriceClick(order.price)}
              >
                <div className="absolute inset-y-0 right-0 bg-success/10" style={{ width: `${barWidth}%` }} />
                {hasUserOrder && <div className="absolute left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-yellow-500" />}
                <span className="text-success font-mono relative z-10 font-medium">{formatPrice(order.price)}</span>
                <span className="font-mono text-right relative z-10 font-medium">
                  {showTotal ? `$${formatNumber(order.total, 2)}` : formatNumber(order.amount, 2)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const OrderBook = memo(OrderBookComponent);
