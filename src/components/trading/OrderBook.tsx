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
  is_bot: boolean;
}

interface OrderBookProps {
  token: any;
  userId: string;
}

const THROTTLE_MS = 200; // Faster updates for better responsiveness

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
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const lastPriceRef = useRef<number>(0);
  const priceGlowRef = useRef<HTMLDivElement>(null);
  const lastUpdateRef = useRef<number>(0);
  const pendingUpdateRef = useRef<boolean>(false);
  const isPausedRef = useRef<boolean>(false);
  const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const updatePriceWithAnimation = useCallback((newPrice: number) => {
    if (newPrice <= 0) return;
    if (lastPriceRef.current > 0 && newPrice !== lastPriceRef.current) {
      setPriceChange(newPrice > lastPriceRef.current ? "up" : "down");
      setTimeout(() => setPriceChange(null), 1000);
    }
    setLastPrice(newPrice);
    lastPriceRef.current = newPrice;
  }, []);

  const loadOrders = useCallback(async () => {
    if (!token?.id || isPausedRef.current) return;

    // Throttle updates
    const now = Date.now();
    if (now - lastUpdateRef.current < THROTTLE_MS) {
      if (!pendingUpdateRef.current) {
        pendingUpdateRef.current = true;
        setTimeout(() => {
          pendingUpdateRef.current = false;
          loadOrders();
        }, THROTTLE_MS);
      }
      return;
    }
    lastUpdateRef.current = now;

    try {
      const { data } = await supabase
        .from("orders")
        .select("id, price, amount, filled_amount, side, user_id, is_bot")
        .eq("token_id", token.id)
        .in("status", ["open", "partial"])
        .order("price", { ascending: false })
        .limit(100);

      if (data) {
        const mappedOrders = data.map(o => ({
          id: o.id,
          price: parseFloat(String(o.price || "0")),
          amount: parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || "0")),
          side: o.side as "buy" | "sell",
          user_id: o.user_id || "",
          is_bot: o.is_bot || false,
        })).filter(o => o.amount > 0.00000001);

        setOrders(mappedOrders);
        setIsLoading(false);
        
        const userOrderIds = new Set(data.filter(o => o.user_id === userId).map(o => o.id));
        setUserOrders(userOrderIds);
      }
    } catch (error) {
      console.error("OrderBook load error:", error);
    }
  }, [token?.id, userId]);

  // Visibility-based pause
  useEffect(() => {
    const handlePause = () => { isPausedRef.current = true; };
    const handleResume = () => { 
      isPausedRef.current = false; 
      loadOrders();
    };
    
    window.addEventListener('pause-subscriptions', handlePause);
    window.addEventListener('resume-subscriptions', handleResume);
    
    return () => {
      window.removeEventListener('pause-subscriptions', handlePause);
      window.removeEventListener('resume-subscriptions', handleResume);
    };
  }, [loadOrders]);

  // Main subscription effect
  useEffect(() => {
    if (!token?.id) return;
    
    // Reset state when token changes
    setOrders([]);
    setIsLoading(true);
    setConnectionStatus('connecting');
    lastUpdateRef.current = 0;
    
    // Clear any pending retry
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
    
    // Initial load
    loadOrders();
    
    // Fetch initial price from token
    const fetchPrice = async () => {
      const { data } = await supabase
        .from("tokens")
        .select("current_price")
        .eq("id", token.id)
        .single();
      if (data?.current_price) {
        updatePriceWithAnimation(parseFloat(String(data.current_price)));
      }
    };
    fetchPrice();

    // Create channel with unique name and proper config
    const channelName = `orderbook-${token.id}-${Date.now()}`;
    const channel = supabase
      .channel(channelName, {
        config: {
          broadcast: { self: false },
        }
      })
      // Listen to token price changes
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "tokens",
        filter: `id=eq.${token.id}`
      }, (payload) => {
        console.log('[OrderBook] Token price update:', payload.new);
        const newPrice = parseFloat(String(payload.new.current_price || 0));
        if (newPrice > 0) {
          updatePriceWithAnimation(newPrice);
        }
      })
      // Listen to trades for price updates
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "trades",
        filter: `token_id=eq.${token.id}`
      }, (payload) => {
        console.log('[OrderBook] Trade update:', payload.new);
        const tradePrice = parseFloat(String((payload as any).new?.price || 0));
        if (tradePrice > 0) {
          updatePriceWithAnimation(tradePrice);
        }
        // Also refresh orders on new trade
        loadOrders();
      })
      // Listen to order INSERT
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "orders",
        filter: `token_id=eq.${token.id}`
      }, (payload) => {
        console.log('[OrderBook] Order INSERT:', payload.new);
        loadOrders();
      })
      // Listen to order UPDATE
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "orders",
        filter: `token_id=eq.${token.id}`
      }, (payload) => {
        console.log('[OrderBook] Order UPDATE:', payload.new);
        loadOrders();
      })
      // Listen to order DELETE
      .on("postgres_changes", {
        event: "DELETE",
        schema: "public",
        table: "orders",
        filter: `token_id=eq.${token.id}`
      }, (payload) => {
        console.log('[OrderBook] Order DELETE:', payload.old);
        loadOrders();
      })
      .subscribe((status, err) => {
        console.log('[OrderBook] Subscription status:', status, err);
        
        if (status === 'SUBSCRIBED') {
          setConnectionStatus('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setConnectionStatus('disconnected');
          // Auto-retry after 3 seconds
          retryTimeoutRef.current = setTimeout(() => {
            console.log('[OrderBook] Retrying subscription...');
            channel.subscribe();
          }, 3000);
        } else if (status === 'CLOSED') {
          setConnectionStatus('disconnected');
        }
      });

    // Faster fallback polling every 3 seconds
    const interval = setInterval(() => {
      if (!isPausedRef.current) {
        loadOrders();
      }
    }, 3000);

    return () => {
      clearInterval(interval);
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
      }
      channel.unsubscribe();
    };
  }, [token?.id, loadOrders, updatePriceWithAnimation]);

  // Group orders by price level - limit to 10 rows each side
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
      .slice(0, 5); // Only 5 sell rows for better visibility

    const buyArray = Array.from(buyGroups.entries())
      .map(([price, data]) => ({ price, ...data }))
      .sort((a, b) => b.price - a.price)
      .slice(0, 5); // Only 5 buy rows for better visibility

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
    window.dispatchEvent(new CustomEvent("orderbook-price-click", {
      detail: price
    }));
  };

  const toggleAmountTotal = () => {
    setShowTotal(!showTotal);
  };

  if (!token) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground p-4">
        Select a token
      </div>
    );
  }

  if (isLoading && orders.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground p-4">
        <div className="animate-pulse">Loading orderbook...</div>
      </div>
    );
  }

  const currentPrice = parseFloat(token.current_price || token.market_price || 0);
  const displayPrice = lastPrice || currentPrice;
  const maxSellTotal = Math.max(...groupedOrders.sellOrders.map(o => o.total), 1);
  const maxBuyTotal = Math.max(...groupedOrders.buyOrders.map(o => o.total), 1);

  return (
    <div className="h-full flex flex-col bg-card">
      {/* Buyer/Seller Ratio Bar */}
      <div className="px-3 py-2 border-b border-border">
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-success font-medium">Buyers {buyerSellerRatio.buyPercent}%</span>
          <span className="text-danger font-medium">Sellers {buyerSellerRatio.sellPercent}%</span>
        </div>
        <div className="h-1.5 rounded-full overflow-hidden flex bg-muted">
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

      {/* Header with Toggle */}
      <div className="px-3 py-1.5 border-b border-border">
        <div className="grid grid-cols-2 text-xs text-muted-foreground font-medium">
          <span>Price</span>
          <button 
            onClick={toggleAmountTotal}
            className="text-right flex items-center justify-end gap-1"
          >
            <span className="text-muted-foreground">
              {showTotal ? "Total" : "Amount"}
            </span>
            <ArrowLeftRight className="w-3 h-3 text-muted-foreground" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col">
        <div className="flex-1 overflow-y-auto">
          {/* Sell orders (red) */}
          {[...groupedOrders.sellOrders].reverse().map((order, idx) => {
            const hasUserOrder = order.orders.some(o => userOrders.has(o.id));
            const barWidth = (order.total / maxSellTotal) * 100;
            
            return (
              <div 
                key={`sell-${order.price}-${idx}`} 
                className="grid grid-cols-2 px-3 py-2 text-sm hover:bg-secondary/50 cursor-pointer transition-colors relative active:bg-secondary/70"
                onClick={() => handlePriceClick(order.price)}
              >
                <div 
                  className="absolute inset-y-0 right-0 bg-danger/10"
                  style={{ width: `${barWidth}%` }}
                />
                
                {hasUserOrder && (
                  <div className="absolute left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-yellow-500" />
                )}
                <span className="text-danger font-mono relative z-10 font-medium">{formatPrice(order.price)}</span>
                <span className="font-mono text-right relative z-10 font-medium">
                  {showTotal ? `$${formatNumber(order.total, 2)}` : formatNumber(order.amount, 2)}
                </span>
              </div>
            );
          })}

          {/* Current Price Display with GLOW animation */}
          {token && (
            <div 
              ref={priceGlowRef}
              className={`px-3 py-2 font-bold text-sm border-y border-border flex items-center justify-between transition-all duration-300 ${
                priceChange === "up" ? "bg-success/20 shadow-[0_0_15px_rgba(34,197,94,0.5)]" :
                priceChange === "down" ? "bg-danger/20 shadow-[0_0_15px_rgba(239,68,68,0.5)]" :
                ""
              }`}
            >
              <div className="flex items-center gap-2">
                <span className={`text-base font-bold transition-colors ${
                  priceChange === "up" ? "text-success" : 
                  priceChange === "down" ? "text-danger" : 
                  "text-foreground"
                }`}>
                  {formatPrice(displayPrice)}
                </span>
                {priceChange === "up" && <ArrowUp className="w-4 h-4 text-success animate-bounce" />}
                {priceChange === "down" && <ArrowDown className="w-4 h-4 text-danger animate-bounce" />}
              </div>
              <span className="text-xs text-muted-foreground font-normal">
                ${formatNumber(displayPrice, 4)}
              </span>
            </div>
          )}

          {/* Buy orders (green) */}
          {groupedOrders.buyOrders.map((order, idx) => {
            const hasUserOrder = order.orders.some(o => userOrders.has(o.id));
            const barWidth = (order.total / maxBuyTotal) * 100;
            
            return (
              <div 
                key={`buy-${order.price}-${idx}`} 
                className="grid grid-cols-2 px-3 py-2 text-sm hover:bg-secondary/50 cursor-pointer transition-colors relative active:bg-secondary/70"
                onClick={() => handlePriceClick(order.price)}
              >
                <div 
                  className="absolute inset-y-0 right-0 bg-success/10"
                  style={{ width: `${barWidth}%` }}
                />
                
                {hasUserOrder && (
                  <div className="absolute left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-yellow-500" />
                )}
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
