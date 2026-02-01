import { useEffect, useState, useMemo, useRef, memo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowUp, ArrowDown, ArrowLeftRight } from "lucide-react";
import { formatPrice, formatNumber } from "@/lib/formatNumber";
import type { TokenListItem, TradeCompletedEventDetail } from "@/types/trading";

interface OrderBookProps {
  token: TokenListItem | null;
  userId: string;
}

interface GroupedOrder {
  price: number;
  amount: number;
  total: number;
}

interface OrderbookSnapshot {
  buyOrders: GroupedOrder[];
  sellOrders: GroupedOrder[];
  lastPrice: number;
  buyPercent: number;
  sellPercent: number;
  timestamp: number;
}

// Polling intervals
const ACTIVE_POLL_INTERVAL = 3000; // 3 seconds when tab is visible
const BACKGROUND_POLL_INTERVAL = 15000; // 15 seconds when tab is hidden

const OrderBookComponent = ({
  token,
  userId
}: OrderBookProps) => {
  const [buyOrders, setBuyOrders] = useState<GroupedOrder[]>([]);
  const [sellOrders, setSellOrders] = useState<GroupedOrder[]>([]);
  const [buyPercent, setBuyPercent] = useState(50);
  const [sellPercent, setSellPercent] = useState(50);
  const [lastPrice, setLastPrice] = useState<number>(0);
  const [priceChange, setPriceChange] = useState<"up" | "down" | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showTotal, setShowTotal] = useState(false);
  
  const lastPriceRef = useRef<number>(0);
  const tokenIdRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isVisibleRef = useRef(!document.hidden);

  const updatePriceWithAnimation = useCallback((newPrice: number) => {
    if (newPrice <= 0) return;
    if (lastPriceRef.current > 0 && newPrice !== lastPriceRef.current) {
      setPriceChange(newPrice > lastPriceRef.current ? "up" : "down");
      setTimeout(() => setPriceChange(null), 1000);
    }
    setLastPrice(newPrice);
    lastPriceRef.current = newPrice;
  }, []);

  // Fetch orderbook from edge function
  const fetchOrderbook = useCallback(async () => {
    const currentTokenId = tokenIdRef.current;
    if (!currentTokenId || !mountedRef.current) return;

    try {
      const { data, error } = await supabase.functions.invoke<OrderbookSnapshot>(
        "orderbook-snapshot",
        { body: null, method: "GET" as any, headers: {} }
      );

      // Use fetch directly for GET with query params
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/orderbook-snapshot?tokenId=${currentTokenId}`,
        {
          method: "GET",
          headers: {
            "apikey": import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.ok) {
        console.error("[OrderBook] Fetch error:", response.status);
        return;
      }

      const snapshot: OrderbookSnapshot = await response.json();

      if (!mountedRef.current || tokenIdRef.current !== currentTokenId) return;

      setBuyOrders(snapshot.buyOrders || []);
      setSellOrders(snapshot.sellOrders || []);
      setBuyPercent(snapshot.buyPercent || 50);
      setSellPercent(snapshot.sellPercent || 50);
      
      if (snapshot.lastPrice > 0) {
        updatePriceWithAnimation(snapshot.lastPrice);
      }
      
      setIsLoading(false);
    } catch (error) {
      console.error("[OrderBook] Fetch error:", error);
      setIsLoading(false);
    }
  }, [updatePriceWithAnimation]);

  // Setup polling with visibility awareness
  const startPolling = useCallback((interval: number) => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
    }
    
    pollIntervalRef.current = setInterval(() => {
      if (mountedRef.current && tokenIdRef.current) {
        fetchOrderbook();
      }
    }, interval);
  }, [fetchOrderbook]);

  // Visibility change handler
  useEffect(() => {
    const handleVisibilityChange = () => {
      isVisibleRef.current = !document.hidden;
      
      if (!document.hidden) {
        // Tab became visible - fetch immediately and poll faster
        fetchOrderbook();
        startPolling(ACTIVE_POLL_INTERVAL);
      } else {
        // Tab hidden - slow down polling
        startPolling(BACKGROUND_POLL_INTERVAL);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchOrderbook, startPolling]);

  // Main effect - Token change handling
  useEffect(() => {
    mountedRef.current = true;
    
    if (!token?.id) {
      setBuyOrders([]);
      setSellOrders([]);
      setIsLoading(false);
      tokenIdRef.current = null;
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      return;
    }

    // Clear old data BEFORE setting new token ID
    setBuyOrders([]);
    setSellOrders([]);
    setIsLoading(true);
    tokenIdRef.current = token.id;

    // Initial fetch
    fetchOrderbook();

    // Get price from token prop
    const currentPrice = parseFloat(String(token.current_price || token.market_price || 0));
    if (currentPrice > 0) {
      updatePriceWithAnimation(currentPrice);
    }

    // Start polling based on visibility
    const interval = document.hidden ? BACKGROUND_POLL_INTERVAL : ACTIVE_POLL_INTERVAL;
    startPolling(interval);

    // Listen for trade-completed events to update price
    const handleTradeCompleted = (e: CustomEvent<TradeCompletedEventDetail>) => {
      if (e.detail?.tokenId === token.id) {
        if (e.detail.price && e.detail.price > 0) {
          updatePriceWithAnimation(e.detail.price);
        }
        // Fetch immediately on trade completion
        fetchOrderbook();
      }
    };
    window.addEventListener("trade-completed", handleTradeCompleted as EventListener);

    return () => {
      mountedRef.current = false;
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      window.removeEventListener("trade-completed", handleTradeCompleted as EventListener);
      tokenIdRef.current = null;
    };
  }, [token?.id, fetchOrderbook, startPolling, updatePriceWithAnimation]);

  // Update price from token prop changes
  useEffect(() => {
    if (token?.current_price) {
      const newPrice = parseFloat(String(token.current_price));
      if (newPrice > 0) {
        updatePriceWithAnimation(newPrice);
      }
    }
  }, [token?.current_price, updatePriceWithAnimation]);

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
  const maxSellTotal = Math.max(...sellOrders.map(o => o.total), 1);
  const maxBuyTotal = Math.max(...buyOrders.map(o => o.total), 1);

  return (
    <div className="h-full flex flex-col bg-card">
      {/* Buyer/Seller Ratio Bar */}
      <div className="px-3 py-2 border-b border-border">
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-success font-medium">B {buyPercent}%</span>
          <span className="text-danger font-medium">S {sellPercent}%</span>
        </div>
        <div className="h-1.5 rounded-full overflow-hidden flex">
          <div 
            className="bg-success transition-all duration-300" 
            style={{ width: `${buyPercent}%` }} 
          />
          <div 
            className="bg-danger transition-all duration-300" 
            style={{ width: `${sellPercent}%` }} 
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
          {[...sellOrders].reverse().map((order, idx) => {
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
          {sellOrders.length === 0 && buyOrders.length === 0 && (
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
          {buyOrders.map((order, idx) => {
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
