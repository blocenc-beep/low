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

// OPTIMIZED: 45 second polling, but initial load is immediate
const POLLING_INTERVAL = 45000;
const MIN_FETCH_INTERVAL = 3000;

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
  const lastFetchTimeRef = useRef<number>(0);
  const fetchInProgressRef = useRef<boolean>(false);
  const isPausedRef = useRef<boolean>(false);
  const tokenIdRef = useRef<string | null>(null);

  const updatePriceWithAnimation = useCallback((newPrice: number) => {
    if (newPrice <= 0) return;
    if (lastPriceRef.current > 0 && newPrice !== lastPriceRef.current) {
      setPriceChange(newPrice > lastPriceRef.current ? "up" : "down");
      setTimeout(() => setPriceChange(null), 1000);
    }
    setLastPrice(newPrice);
    lastPriceRef.current = newPrice;
  }, []);

  // Minimal fetch - only essential columns
  const fetchOrders = useCallback(async (force = false) => {
    const currentTokenId = tokenIdRef.current;
    if (!currentTokenId || isPausedRef.current) return;

    const now = Date.now();
    if (fetchInProgressRef.current) return;
    if (!force && now - lastFetchTimeRef.current < MIN_FETCH_INTERVAL) return;

    fetchInProgressRef.current = true;
    lastFetchTimeRef.current = now;

    try {
      // OPTIMIZED: Select only essential columns, limit to 50 orders total
      const { data, error } = await supabase
        .from("orders")
        .select("id, price, amount, filled_amount, side, user_id")
        .eq("token_id", currentTokenId)
        .in("status", ["open", "partial"])
        .order("price", { ascending: false })
        .limit(50);

      if (error) {
        console.error("OrderBook fetch error:", error);
        setIsLoading(false);
        fetchInProgressRef.current = false;
        return;
      }

      if (tokenIdRef.current === currentTokenId && data) {
        const mappedOrders = data.map(o => ({
          id: o.id,
          price: parseFloat(String(o.price || "0")),
          amount: parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || "0")),
          side: o.side as "buy" | "sell",
          user_id: o.user_id || "",
        })).filter(o => o.amount > 0.00000001);

        setOrders(mappedOrders);
        setIsLoading(false);
        
        const userOrderIds = new Set(data.filter(o => o.user_id === userId).map(o => o.id));
        setUserOrders(userOrderIds);
      }
    } catch (error) {
      console.error("OrderBook load error:", error);
      setIsLoading(false);
    } finally {
      fetchInProgressRef.current = false;
    }
  }, [userId]);

  // Visibility-based pause
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        isPausedRef.current = true;
      } else {
        isPausedRef.current = false;
        // Fetch on resume if it's been a while
        const now = Date.now();
        if (now - lastFetchTimeRef.current > POLLING_INTERVAL / 2) {
          fetchOrders(true);
        }
      }
    };
    
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchOrders]);

  // Main effect - polling with IMMEDIATE initial load
  useEffect(() => {
    if (!token?.id) {
      setOrders([]);
      setIsLoading(false);
      return;
    }
    
    tokenIdRef.current = token.id;
    setOrders([]);
    setIsLoading(true);
    lastFetchTimeRef.current = 0;
    fetchInProgressRef.current = false;
    
    // IMMEDIATE initial load
    fetchOrders(true);
    
    // Get price from token prop (no extra fetch)
    const currentPrice = parseFloat(String(token.current_price || token.market_price || 0));
    if (currentPrice > 0) {
      updatePriceWithAnimation(currentPrice);
    }

    // Polling - 45 seconds for low data usage
    const pollingInterval = setInterval(() => {
      if (!isPausedRef.current && !document.hidden) {
        fetchOrders(false);
      }
    }, POLLING_INTERVAL);

    return () => {
      clearInterval(pollingInterval);
      tokenIdRef.current = null;
    };
  }, [token?.id, fetchOrders, updatePriceWithAnimation]);

  // Update price from token prop changes (no extra fetch)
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

    const sellArray = Array.from(sellGroups.entries())
      .map(([price, data]) => ({ price, ...data }))
      .sort((a, b) => a.price - b.price)
      .slice(0, 5);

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
      {/* Buyer/Seller Ratio Bar */}
      <div className="px-3 py-2 border-b border-border">
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-success font-medium">B {buyerSellerRatio.buyPercent}%</span>
          <span className="text-danger font-medium">S {buyerSellerRatio.sellPercent}%</span>
        </div>
        <div className="h-1.5 rounded-full overflow-hidden flex bg-muted">
          <div className="bg-success transition-all duration-500" style={{ width: `${buyerSellerRatio.buyPercent}%` }} />
          <div className="bg-danger transition-all duration-500" style={{ width: `${buyerSellerRatio.sellPercent}%` }} />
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
          {/* Sell orders */}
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
            <div className={`px-3 py-2 font-bold text-sm border-y border-border flex items-center justify-between transition-all duration-300 ${
              priceChange === "up" ? "bg-success/20 shadow-[0_0_15px_rgba(34,197,94,0.5)]" :
              priceChange === "down" ? "bg-danger/20 shadow-[0_0_15px_rgba(239,68,68,0.5)]" : ""
            }`}>
              <div className="flex items-center gap-2">
                <span className={`text-base font-bold ${
                  priceChange === "up" ? "text-success" : priceChange === "down" ? "text-danger" : "text-foreground"
                }`}>
                  {formatPrice(displayPrice)}
                </span>
                {priceChange === "up" && <ArrowUp className="w-4 h-4 text-success animate-bounce" />}
                {priceChange === "down" && <ArrowDown className="w-4 h-4 text-danger animate-bounce" />}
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
