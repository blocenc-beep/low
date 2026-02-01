import { useEffect, useState, useMemo, useRef, memo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowUp, ArrowDown, ArrowLeftRight } from "lucide-react";
import { formatPrice, formatNumber } from "@/lib/formatNumber";
import type { TokenListItem, OrderBookOrder, GroupedOrder, TradeCompletedEventDetail } from "@/types/trading";

interface OrderBookProps {
  token: TokenListItem | null;
  userId: string;
}

// Throttle helper - batches updates to reduce re-renders
const createThrottledUpdater = <T,>(delay: number) => {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let pendingUpdates: Array<(prev: T) => T> = [];
  
  return (setState: React.Dispatch<React.SetStateAction<T>>, updater: (prev: T) => T) => {
    pendingUpdates.push(updater);
    
    if (!timeoutId) {
      timeoutId = setTimeout(() => {
        setState(prev => {
          let result = prev;
          for (const update of pendingUpdates) {
            result = update(result);
          }
          return result;
        });
        pendingUpdates = [];
        timeoutId = null;
      }, delay);
    }
  };
};

// OPTIMISTIC UPDATE: Local state management without refetch
const OrderBookComponent = ({
  token,
  userId
}: OrderBookProps) => {
  const [orders, setOrders] = useState<OrderBookOrder[]>([]);
  const [lastPrice, setLastPrice] = useState<number>(0);
  const [priceChange, setPriceChange] = useState<"up" | "down" | null>(null);
  const [userOrders, setUserOrders] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [showTotal, setShowTotal] = useState(false);
  const lastPriceRef = useRef<number>(0);
  const tokenIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  
  // Throttle realtime updates - batch every 150ms to reduce renders
  const throttledOrderUpdate = useRef(createThrottledUpdater<OrderBookOrder[]>(150)).current;

  const updatePriceWithAnimation = useCallback((newPrice: number) => {
    if (newPrice <= 0) return;
    if (lastPriceRef.current > 0 && newPrice !== lastPriceRef.current) {
      setPriceChange(newPrice > lastPriceRef.current ? "up" : "down");
      setTimeout(() => setPriceChange(null), 1000);
    }
    setLastPrice(newPrice);
    lastPriceRef.current = newPrice;
  }, []);

  // Initial load only - no throttle needed
  const fetchOrders = useCallback(async () => {
    const currentTokenId = tokenIdRef.current;
    if (!currentTokenId || !mountedRef.current) return;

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

      if (!mountedRef.current || tokenIdRef.current !== currentTokenId) return;
      
      if (data && data.length > 0) {
        const mappedOrders: OrderBookOrder[] = data
          .filter(o => o.side === 'buy' || o.side === 'sell')
          .map(o => ({
            id: o.id,
            price: parseFloat(String(o.price || "0")),
            amount: parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || "0")),
            side: o.side as "buy" | "sell",
            user_id: o.user_id || ""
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
    }
  }, [userId]);

  // OPTIMISTIC UPDATE: Handle realtime changes locally with throttling
  const handleOrderChange = useCallback((payload: any) => {
    if (!mountedRef.current) return;
    
    const { eventType, new: newRecord, old: oldRecord } = payload;
    
    // Use throttled update to batch multiple rapid changes
    throttledOrderUpdate(setOrders, (prevOrders) => {
      let updatedOrders = [...prevOrders];
      
      if (eventType === 'INSERT' && newRecord) {
        if (newRecord.status === 'open' || newRecord.status === 'partial') {
          const remaining = parseFloat(String(newRecord.amount)) - parseFloat(String(newRecord.filled_amount || 0));
          if (remaining > 0.00000001 && (newRecord.side === 'buy' || newRecord.side === 'sell')) {
            const newOrder: OrderBookOrder = {
              id: newRecord.id,
              price: parseFloat(String(newRecord.price || 0)),
              amount: remaining,
              side: newRecord.side as "buy" | "sell",
              user_id: newRecord.user_id || ""
            };
            
            const exists = updatedOrders.some(o => o.id === newOrder.id);
            if (!exists) {
              updatedOrders.push(newOrder);
            }
            
            if (newRecord.user_id === userId) {
              setUserOrders(prev => new Set([...prev, newRecord.id]));
            }
          }
        }
      } else if (eventType === 'UPDATE' && newRecord) {
        const orderId = newRecord.id;
        const newStatus = newRecord.status;
        const remaining = parseFloat(String(newRecord.amount)) - parseFloat(String(newRecord.filled_amount || 0));
        
        if (newStatus === 'filled' || newStatus === 'cancelled' || remaining <= 0.00000001) {
          updatedOrders = updatedOrders.filter(o => o.id !== orderId);
          setUserOrders(prev => {
            const newSet = new Set(prev);
            newSet.delete(orderId);
            return newSet;
          });
        } else {
          const orderIndex = updatedOrders.findIndex(o => o.id === orderId);
          if (orderIndex !== -1) {
            updatedOrders[orderIndex] = {
              ...updatedOrders[orderIndex],
              amount: remaining
            };
          } else if (newRecord.side === 'buy' || newRecord.side === 'sell') {
            updatedOrders.push({
              id: orderId,
              price: parseFloat(String(newRecord.price || 0)),
              amount: remaining,
              side: newRecord.side as "buy" | "sell",
              user_id: newRecord.user_id || ""
            });
          }
        }
      } else if (eventType === 'DELETE' && oldRecord) {
        updatedOrders = updatedOrders.filter(o => o.id !== oldRecord.id);
        setUserOrders(prev => {
          const newSet = new Set(prev);
          newSet.delete(oldRecord.id);
          return newSet;
        });
      }
      
      return updatedOrders;
    });
  }, [userId, throttledOrderUpdate]);

  // Main effect - Token change handling
  useEffect(() => {
    mountedRef.current = true;
    if (!token?.id) {
      setOrders([]);
      setIsLoading(false);
      tokenIdRef.current = null;
      return;
    }

    // Clear old data BEFORE setting new token ID
    setOrders([]);
    setIsLoading(true);
    tokenIdRef.current = token.id;

    // Initial load
    fetchOrders();

    // Get price from token prop
    const currentPrice = parseFloat(String(token.current_price || token.market_price || 0));
    if (currentPrice > 0) {
      updatePriceWithAnimation(currentPrice);
    }

    // REALTIME subscription - OPTIMISTIC UPDATES with throttling
    const channel = supabase
      .channel(`orderbook-optimistic-${token.id}-${Date.now()}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'orders',
        filter: `token_id=eq.${token.id}`
      }, (payload) => {
        handleOrderChange(payload);
      })
      .subscribe();

    // Listen for trade-completed events to update price
    const handleTradeCompleted = (e: CustomEvent<TradeCompletedEventDetail>) => {
      if (e.detail?.tokenId === token.id) {
        if (e.detail.price && e.detail.price > 0) {
          updatePriceWithAnimation(e.detail.price);
        }
      }
    };
    window.addEventListener("trade-completed", handleTradeCompleted as EventListener);

    return () => {
      mountedRef.current = false;
      supabase.removeChannel(channel);
      window.removeEventListener("trade-completed", handleTradeCompleted as EventListener);
      tokenIdRef.current = null;
    };
  }, [token?.id, fetchOrders, handleOrderChange, updatePriceWithAnimation]);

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
    const sellGroups = new Map<number, GroupedOrder>();
    const buyGroups = new Map<number, GroupedOrder>();
    
    orders.forEach(order => {
      const roundedPrice = Math.round(order.price * 100000000) / 100000000;
      const map = order.side === "sell" ? sellGroups : buyGroups;
      if (!map.has(roundedPrice)) {
        map.set(roundedPrice, {
          price: roundedPrice,
          amount: 0,
          total: 0,
          orders: []
        });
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
      buyPercent: Math.round(totalBuy / total * 100),
      sellPercent: Math.round(totalSell / total * 100)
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
        <div className="h-1.5 rounded-full overflow-hidden flex">
          <div 
            className="bg-success transition-all duration-300" 
            style={{ width: `${buyerSellerRatio.buyPercent}%` }} 
          />
          <div 
            className="bg-danger transition-all duration-300" 
            style={{ width: `${buyerSellerRatio.sellPercent}%` }} 
          />
        </div>
      </div>

      {/* Header */}
      <div className="px-3 py-1.5 border-b border-border">
        <div className="grid grid-cols-2 text-xs text-muted-foreground font-medium">
          <span>Price</span>
          <button 
            onClick={() => setShowTotal(!showTotal)} 
            className="text-right flex items-center justify-end gap-1"
          >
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
            return (
              <div 
                key={`sell-${order.price}-${idx}`} 
                className="grid grid-cols-2 px-3 py-2 text-sm hover:bg-secondary/50 cursor-pointer relative transition-all duration-150" 
                onClick={() => handlePriceClick(order.price)}
              >
                <div 
                  className="absolute inset-y-0 right-0 bg-danger/10 transition-all duration-150" 
                  style={{ width: `${barWidth}%` }} 
                />
                {hasUserOrder && (
                  <div className="absolute left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-yellow-500" />
                )}
                <span className="text-danger font-mono relative z-10 font-medium">
                  {formatPrice(order.price)}
                </span>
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
              priceChange === "up" 
                ? "bg-success/20 shadow-[0_0_15px_rgba(34,197,94,0.5)]" 
                : priceChange === "down" 
                  ? "bg-danger/20 shadow-[0_0_15px_rgba(239,68,68,0.5)]" 
                  : ""
            }`}>
              <div className="flex items-center gap-2">
                <span className={`text-base font-bold ${
                  priceChange === "up" 
                    ? "text-success" 
                    : priceChange === "down" 
                      ? "text-danger" 
                      : "text-foreground"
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

          {/* Buy orders */}
          {groupedOrders.buyOrders.map((order, idx) => {
            const hasUserOrder = order.orders.some(o => userOrders.has(o.id));
            const barWidth = order.total / maxBuyTotal * 100;
            return (
              <div 
                key={`buy-${order.price}-${idx}`} 
                className="grid grid-cols-2 px-3 py-2 text-sm hover:bg-secondary/50 cursor-pointer relative transition-all duration-150" 
                onClick={() => handlePriceClick(order.price)}
              >
                <div 
                  className="absolute inset-y-0 right-0 bg-success/10 transition-all duration-150" 
                  style={{ width: `${barWidth}%` }} 
                />
                {hasUserOrder && (
                  <div className="absolute left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-yellow-500" />
                )}
                <span className="text-success font-mono relative z-10 font-medium">
                  {formatPrice(order.price)}
                </span>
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
