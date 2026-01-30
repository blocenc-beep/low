import { useEffect, useState, useMemo, useRef, memo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowUp, ArrowDown, ArrowLeftRight } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { roundToTick, formatTickPrice, TICK_SIZE } from "@/lib/tickSize";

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

// Price filter: Only show orders within ±1% of current price
const PRICE_FILTER_PERCENT = 0.01;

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
  
  // Store previous orders to prevent flicker on empty response
  const prevOrdersRef = useRef<Order[]>([]);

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
      const {
        data,
        error
      } = await supabase.from("orders").select("id, price, amount, filled_amount, side, user_id").eq("token_id", currentTokenId).in("status", ["open", "partial"]).order("price", {
        ascending: false
      }).limit(100);
      if (error) {
        console.error("OrderBook fetch error:", error);
        isFetchingRef.current = false;
        return;
      }

      // Only update if still same token
      if (!mountedRef.current || tokenIdRef.current !== currentTokenId) {
        isFetchingRef.current = false;
        return;
      }
      
      if (data && data.length > 0) {
        const mappedOrders: Order[] = data.filter(o => o.side === 'buy' || o.side === 'sell').map(o => ({
          id: o.id,
          price: parseFloat(String(o.price || "0")),
          amount: parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || "0")),
          side: o.side as "buy" | "sell",
          user_id: o.user_id || ""
        })).filter(o => o.amount > 0.00000001);
        
        setOrders(mappedOrders);
        prevOrdersRef.current = mappedOrders;
        
        const userOrderIds = new Set(data.filter(o => o.user_id === userId).map(o => o.id));
        setUserOrders(userOrderIds);
      } else {
        // IMPORTANT: Don't clear orders on empty response - keep previous (prevents flicker)
        // Only clear if we've had multiple empty responses in a row (5+ seconds)
        // This handles the case where market maker is refreshing orders
        if (prevOrdersRef.current.length > 0) {
          // Keep showing previous orders during market maker refresh
          console.log("[OrderBook] Empty response - keeping previous orders to prevent flicker");
        }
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
    const channel = supabase.channel(`orderbook-${token.id}-${Date.now()}`).on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'orders',
      filter: `token_id=eq.${token.id}`
    }, () => {
      // Throttled fetch - first call executes, subsequent ignored within window
      fetchOrders();
    }).subscribe();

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

  // Group orders by tick size - limit to 7 per side, filter within ±1% of current price
  const groupedOrders = useMemo(() => {
    const currentPrice = parseFloat(String(token?.current_price || token?.market_price || lastPrice || 0));
    const minPrice = currentPrice > 0 ? currentPrice * (1 - PRICE_FILTER_PERCENT) : 0;
    const maxPrice = currentPrice > 0 ? currentPrice * (1 + PRICE_FILTER_PERCENT) : Infinity;
    
    const sellGroups = new Map<number, {
      amount: number;
      total: number;
      orders: Order[];
    }>();
    const buyGroups = new Map<number, {
      amount: number;
      total: number;
      orders: Order[];
    }>();
    
    orders.forEach(order => {
      // Filter: only include orders within ±1% of current price
      if (currentPrice > 0 && (order.price < minPrice || order.price > maxPrice)) {
        return; // Skip orders outside range
      }
      
      // Round to tick size for consistent grouping
      const tickedPrice = roundToTick(order.price);
      const map = order.side === "sell" ? sellGroups : buyGroups;
      if (!map.has(tickedPrice)) {
        map.set(tickedPrice, {
          amount: 0,
          total: 0,
          orders: []
        });
      }
      const group = map.get(tickedPrice)!;
      group.amount += order.amount;
      group.total += tickedPrice * order.amount;
      group.orders.push(order);
    });

    // Sell: sort ascending (lowest at bottom near price), take top 7
    const sellArray = Array.from(sellGroups.entries()).map(([price, data]) => ({
      price,
      ...data
    })).sort((a, b) => a.price - b.price).slice(0, 7);

    // Buy: sort descending (highest at top near price), take top 7
    const buyArray = Array.from(buyGroups.entries()).map(([price, data]) => ({
      price,
      ...data
    })).sort((a, b) => b.price - a.price).slice(0, 7);
    
    return {
      sellOrders: sellArray,
      buyOrders: buyArray
    };
  }, [orders, token?.current_price, token?.market_price, lastPrice]);

  // Calculate buyer/seller ratio
  const buyerSellerRatio = useMemo(() => {
    const totalBuy = groupedOrders.buyOrders.reduce((sum, o) => sum + o.total, 0);
    const totalSell = groupedOrders.sellOrders.reduce((sum, o) => sum + o.total, 0);
    const total = totalBuy + totalSell;
    if (total === 0) return {
      buyPercent: 50,
      sellPercent: 50
    };
    return {
      buyPercent: Math.round(totalBuy / total * 100),
      sellPercent: Math.round(totalSell / total * 100)
    };
  }, [groupedOrders]);
  const handlePriceClick = (price: number) => {
    window.dispatchEvent(new CustomEvent("orderbook-price-click", {
      detail: price
    }));
  };
  if (!token) {
    return <div className="h-full flex items-center justify-center text-muted-foreground p-4">
        Select a token
      </div>;
  }
  if (isLoading) {
    return <div className="h-full flex items-center justify-center text-muted-foreground p-4">
        <div className="animate-pulse">Loading...</div>
      </div>;
  }
  const currentPrice = parseFloat(String(token.current_price || token.market_price || 0));
  const displayPrice = lastPrice || currentPrice;
  const maxSellTotal = Math.max(...groupedOrders.sellOrders.map(o => o.total), 1);
  const maxBuyTotal = Math.max(...groupedOrders.buyOrders.map(o => o.total), 1);
  return <div className="h-full flex flex-col bg-card">
      {/* Buyer/Seller Ratio Bar */}
      <div className="px-3 py-2 border-b border-border">
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-success font-medium">B {buyerSellerRatio.buyPercent}%</span>
          <span className="text-danger font-medium">S {buyerSellerRatio.sellPercent}%</span>
        </div>
        <div className="h-1.5 rounded-full overflow-hidden flex">
          <div 
            className="bg-success transition-all duration-500" 
            style={{ width: `${buyerSellerRatio.buyPercent}%` }} 
          />
          <div 
            className="bg-danger transition-all duration-500" 
            style={{ width: `${buyerSellerRatio.sellPercent}%` }} 
          />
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
          const barWidth = order.total / maxSellTotal * 100;
          return <div key={`sell-${order.price}-${idx}`} className="grid grid-cols-2 px-3 py-2 text-sm hover:bg-secondary/50 cursor-pointer relative" onClick={() => handlePriceClick(order.price)}>
                <div className="absolute inset-y-0 right-0 bg-danger/10" style={{
              width: `${barWidth}%`
            }} />
                {hasUserOrder && <div className="absolute left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-yellow-500" />}
                <span className="text-danger font-mono relative z-10 font-medium tabular-nums">{formatTickPrice(order.price)}</span>
                <span className="font-mono text-right relative z-10 font-medium tabular-nums">
                  {showTotal ? `$${formatNumber(order.total, 2)}` : formatNumber(order.amount, 2)}
                </span>
              </div>;
        })}

          {/* No orders message */}
          {groupedOrders.sellOrders.length === 0 && groupedOrders.buyOrders.length === 0 && <div className="text-center text-muted-foreground text-sm py-4">
              No open orders
            </div>}

          {/* Current Price */}
          {token && displayPrice > 0 && <div className={`px-3 py-2 font-bold text-sm border-y border-border flex items-center justify-between transition-all duration-300 ${priceChange === "up" ? "bg-success/20 shadow-[0_0_15px_rgba(34,197,94,0.5)]" : priceChange === "down" ? "bg-danger/20 shadow-[0_0_15px_rgba(239,68,68,0.5)]" : ""}`}>
              <div className="flex items-center gap-2">
                <span className={`text-base font-bold tabular-nums ${priceChange === "up" ? "text-success" : priceChange === "down" ? "text-danger" : "text-foreground"}`}>
                  {formatTickPrice(displayPrice)}
                </span>
                {priceChange === "up" && <ArrowUp className="w-4 h-4 text-success animate-bounce" />}
                {priceChange === "down" && <ArrowDown className="w-4 h-4 text-danger animate-bounce" />}
              </div>
              <span className="text-xs text-muted-foreground font-normal tabular-nums">${formatNumber(roundToTick(displayPrice), 4)}</span>
            </div>}

          {/* Buy orders */}
          {groupedOrders.buyOrders.map((order, idx) => {
          const hasUserOrder = order.orders.some(o => userOrders.has(o.id));
          const barWidth = order.total / maxBuyTotal * 100;
          return <div key={`buy-${order.price}-${idx}`} className="grid grid-cols-2 px-3 py-2 text-sm hover:bg-secondary/50 cursor-pointer relative" onClick={() => handlePriceClick(order.price)}>
                <div className="absolute inset-y-0 right-0 bg-success/10" style={{
              width: `${barWidth}%`
            }} />
                {hasUserOrder && <div className="absolute left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-yellow-500" />}
                <span className="text-success font-mono relative z-10 font-medium tabular-nums">{formatTickPrice(order.price)}</span>
                <span className="font-mono text-right relative z-10 font-medium tabular-nums">
                  {showTotal ? `$${formatNumber(order.total, 2)}` : formatNumber(order.amount, 2)}
                </span>
              </div>;
        })}
        </div>
      </div>
    </div>;
};
export const OrderBook = memo(OrderBookComponent);