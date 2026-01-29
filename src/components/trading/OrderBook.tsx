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
      {/* Buyer/Seller Ratio Bar - Premium Neon Trading Style */}
      <div className="px-3 py-3 border-b border-border/50 bg-gradient-to-b from-background/80 to-card/60 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          {/* Buy Side Label */}
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <div className="w-1.5 h-4 rounded-full bg-success/80" />
              <div className="absolute inset-0 w-1.5 h-4 rounded-full bg-success animate-pulse opacity-50" />
            </div>
            <span className="text-[11px] font-bold text-success tabular-nums tracking-tight">
              {buyerSellerRatio.buyPercent}%
            </span>
          </div>
          
          {/* Progress Bar - Unique Split Design */}
          <div className="flex-1 relative">
            {/* Background track */}
            <div className="h-2 rounded-full bg-muted/30 overflow-hidden relative">
              {/* Animated gradient overlay */}
              <div className="absolute inset-0 bg-gradient-to-r from-success/5 via-transparent to-danger/5" />
              
              {/* Buy bar - grows from left */}
              <div 
                className="absolute left-0 top-0 h-full rounded-l-full bg-gradient-to-r from-success via-success/90 to-success/70 transition-all duration-500 ease-out"
                style={{ width: `${buyerSellerRatio.buyPercent}%` }}
              >
                <div className="absolute inset-0 bg-gradient-to-b from-white/20 to-transparent rounded-l-full" />
              </div>
              
              {/* Sell bar - grows from right */}
              <div 
                className="absolute right-0 top-0 h-full rounded-r-full bg-gradient-to-l from-danger via-danger/90 to-danger/70 transition-all duration-500 ease-out"
                style={{ width: `${buyerSellerRatio.sellPercent}%` }}
              >
                <div className="absolute inset-0 bg-gradient-to-b from-white/20 to-transparent rounded-r-full" />
              </div>
              
              {/* Center divider glow */}
              <div 
                className="absolute top-0 h-full w-0.5 bg-background shadow-[0_0_8px_rgba(255,255,255,0.3)] transition-all duration-500"
                style={{ left: `calc(${buyerSellerRatio.buyPercent}% - 1px)` }}
              />
            </div>
            
            {/* Volume indicators */}
            <div className="flex justify-between mt-1">
              <span className="text-[9px] text-success/60 font-medium">BUYERS</span>
              <span className="text-[9px] text-danger/60 font-medium">SELLERS</span>
            </div>
          </div>
          
          {/* Sell Side Label */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-danger tabular-nums tracking-tight">
              {buyerSellerRatio.sellPercent}%
            </span>
            <div className="relative">
              <div className="w-1.5 h-4 rounded-full bg-danger/80" />
              <div className="absolute inset-0 w-1.5 h-4 rounded-full bg-danger animate-pulse opacity-50" />
            </div>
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
