import { useEffect, useState, useMemo, useRef, memo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowUp, ArrowDown } from "lucide-react";
import { formatPrice, formatNumber } from "@/lib/formatNumber";

interface Order {
  id: string;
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

const OrderBookComponent = ({
  token,
  userId
}: {
  token: any;
  userId: string;
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [lastPrice, setLastPrice] = useState<number>(0);
  const [priceChange, setPriceChange] = useState<"up" | "down" | null>(null);
  const [userOrders, setUserOrders] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const lastPriceRef = useRef<number>(0);
  const priceGlowRef = useRef<HTMLDivElement>(null);

  // Real-time price subscription
  useEffect(() => {
    if (!token?.id) return;
    
    loadOrders();
    loadLastPrice();

    // Refresh every 1000ms (optimized from 500ms)
    const interval = setInterval(() => {
      loadOrders();
      loadLastPrice();
    }, 5000);

    const ordersChannel = supabase.channel(`orders-${token.id}`).on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "orders",
      filter: `token_id=eq.${token.id}`
    }, loadOrders).subscribe();

    const tradesChannel = supabase.channel(`trades-live-${token.id}`).on("postgres_changes", {
      event: "INSERT",
      schema: "public",
      table: "trades",
      filter: `token_id=eq.${token.id}`
    }, payload => {
      const newPrice = parseFloat(String(payload.new.price));
      updatePriceWithAnimation(newPrice);
      loadOrders();
    }).subscribe();

    // Token price changes
    const tokenChannel = supabase.channel(`token-price-${token.id}`).on("postgres_changes", {
      event: "UPDATE",
      schema: "public",
      table: "tokens",
      filter: `id=eq.${token.id}`
    }, payload => {
      const newPrice = parseFloat(String(payload.new.current_price || payload.new.market_price || 0));
      if (newPrice > 0) {
        updatePriceWithAnimation(newPrice);
      }
    }).subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(tradesChannel);
      supabase.removeChannel(tokenChannel);
    };
  }, [token?.id]);

  const updatePriceWithAnimation = (newPrice: number) => {
    if (lastPriceRef.current > 0 && newPrice !== lastPriceRef.current) {
      setPriceChange(newPrice > lastPriceRef.current ? "up" : "down");
      setTimeout(() => setPriceChange(null), 1500);
    }
    setLastPrice(newPrice);
    lastPriceRef.current = newPrice;
  };

  const loadLastPrice = async () => {
    if (!token?.id) return;
    
    // Get latest trade price
    const { data: latestTrade } = await supabase
      .from("trades")
      .select("price")
      .eq("token_id", token.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    if (latestTrade) {
      const tradePrice = parseFloat(String(latestTrade.price));
      if (tradePrice > 0 && tradePrice !== lastPriceRef.current) {
        updatePriceWithAnimation(tradePrice);
      }
    }
  };

  const loadOrders = async () => {
    if (!token?.id) return;

    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("token_id", token.id)
      .eq("status", "open")
      .order("price", { ascending: false })
      .limit(200);

    if (data) {
      const mappedOrders = data.map(o => ({
        id: o.id,
        price: parseFloat(String(o.price || "0")),
        amount: parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || "0")),
        side: o.side as "buy" | "sell",
        user_id: o.user_id || "",
        is_bot: o.is_bot || false,
      })).filter(o => o.amount > 0);

      setOrders(mappedOrders);
      setIsLoading(false);
      
      const userOrderIds = new Set(data.filter(o => o.user_id === userId).map(o => o.id));
      setUserOrders(userOrderIds);
    }
  };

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
      .slice(0, 10);

    const buyArray = Array.from(buyGroups.entries())
      .map(([price, data]) => ({ price, ...data }))
      .sort((a, b) => b.price - a.price)
      .slice(0, 10);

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

      {/* Header */}
      <div className="px-3 py-1.5 border-b border-border">
        <div className="grid grid-cols-3 text-xs text-muted-foreground font-medium">
          <span>Price</span>
          <span className="text-right">Amount</span>
          <span className="text-right">Total</span>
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
                className="grid grid-cols-3 px-3 py-0.5 text-xs hover:bg-secondary/50 cursor-pointer transition-colors relative"
                onClick={() => handlePriceClick(order.price)}
              >
                <div 
                  className="absolute inset-y-0 right-0 bg-danger/10"
                  style={{ width: `${barWidth}%` }}
                />
                
                {hasUserOrder && (
                  <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-yellow-500" />
                )}
                <span className="text-danger font-mono relative z-10">{formatPrice(order.price)}</span>
                <span className="font-mono text-right relative z-10">{formatNumber(order.amount, 2)}</span>
                <span className="font-mono text-right text-muted-foreground relative z-10">${formatNumber(order.total, 2)}</span>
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
                className="grid grid-cols-3 px-3 py-0.5 text-xs hover:bg-secondary/50 cursor-pointer transition-colors relative"
                onClick={() => handlePriceClick(order.price)}
              >
                <div 
                  className="absolute inset-y-0 right-0 bg-success/10"
                  style={{ width: `${barWidth}%` }}
                />
                
                {hasUserOrder && (
                  <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-yellow-500" />
                )}
                <span className="text-success font-mono relative z-10">{formatPrice(order.price)}</span>
                <span className="font-mono text-right relative z-10">{formatNumber(order.amount, 2)}</span>
                <span className="font-mono text-right text-muted-foreground relative z-10">${formatNumber(order.total, 2)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const OrderBook = memo(OrderBookComponent);
