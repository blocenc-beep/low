import { useEffect, useState, useMemo } from "react";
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

export const OrderBook = ({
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

  useEffect(() => {
    if (!token?.id) return;
    loadOrders();

    // Refresh every 1 second for real-time feel
    const interval = setInterval(loadOrders, 1000);

    const ordersChannel = supabase.channel(`orders-${token.id}`).on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "orders",
      filter: `token_id=eq.${token.id}`
    }, loadOrders).subscribe();

    const tradesChannel = supabase.channel(`trades-${token.id}`).on("postgres_changes", {
      event: "INSERT",
      schema: "public",
      table: "trades",
      filter: `token_id=eq.${token.id}`
    }, payload => {
      const newPrice = parseFloat(String(payload.new.price));
      if (lastPrice > 0) {
        setPriceChange(newPrice > lastPrice ? "up" : "down");
        setTimeout(() => setPriceChange(null), 2000);
      }
      setLastPrice(newPrice);
    }).subscribe();

    return () => {
      clearInterval(interval);
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(tradesChannel);
    };
  }, [token?.id, lastPrice]);

  const loadOrders = async () => {
    if (!token?.id) return;

    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("token_id", token.id)
      .eq("status", "open")
      .order("price", { ascending: false })
      .limit(500);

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
      
      const userOrderIds = new Set(data.filter(o => o.user_id === userId).map(o => o.id));
      setUserOrders(userOrderIds);
    }
  };

  // Group orders by price level (like Binance)
  const groupedOrders = useMemo(() => {
    const sellGroups = new Map<number, { amount: number; total: number; orders: Order[] }>();
    const buyGroups = new Map<number, { amount: number; total: number; orders: Order[] }>();

    orders.forEach(order => {
      // Round price to 6 decimal places for grouping
      const roundedPrice = Math.round(order.price * 1000000) / 1000000;
      const map = order.side === "sell" ? sellGroups : buyGroups;
      
      if (!map.has(roundedPrice)) {
        map.set(roundedPrice, { amount: 0, total: 0, orders: [] });
      }
      const group = map.get(roundedPrice)!;
      group.amount += order.amount;
      group.total += order.price * order.amount;
      group.orders.push(order);
    });

    // Convert to sorted arrays
    const sellArray = Array.from(sellGroups.entries())
      .map(([price, data]) => ({ price, ...data }))
      .sort((a, b) => a.price - b.price)
      .slice(0, 15);

    const buyArray = Array.from(buyGroups.entries())
      .map(([price, data]) => ({ price, ...data }))
      .sort((a, b) => b.price - a.price)
      .slice(0, 15);

    return { sellOrders: sellArray, buyOrders: buyArray };
  }, [orders]);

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

  const currentPrice = parseFloat(token.current_price);
  const displayPrice = lastPrice || currentPrice;

  // Calculate max totals for bar visualization
  const maxSellTotal = Math.max(...groupedOrders.sellOrders.map(o => o.total), 1);
  const maxBuyTotal = Math.max(...groupedOrders.buyOrders.map(o => o.total), 1);

  return (
    <div className="h-full flex flex-col bg-card">
      {/* Header */}
      <div className="px-3 py-2 border-b border-border">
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
                className="grid grid-cols-3 px-3 py-1 text-xs hover:bg-secondary/50 cursor-pointer transition-colors relative"
                onClick={() => handlePriceClick(order.price)}
              >
                {/* Background bar */}
                <div 
                  className="absolute inset-y-0 right-0 bg-danger/10"
                  style={{ width: `${barWidth}%` }}
                />
                
                {hasUserOrder && (
                  <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-yellow-500" />
                )}
                <span className="text-danger font-mono relative z-10">{formatPrice(order.price)}</span>
                <span className="font-mono text-right relative z-10">{formatNumber(order.amount, 4)}</span>
                <span className="font-mono text-right text-muted-foreground relative z-10">${formatNumber(order.total, 2)}</span>
              </div>
            );
          })}

          {/* Current Price Display */}
          {token && (
            <div className="px-3 py-2 font-bold text-lg border-y border-border flex items-center justify-between my-1">
              <div className="flex items-center gap-2">
                <span className={priceChange === "up" ? "text-success" : priceChange === "down" ? "text-danger" : "text-foreground"}>
                  {formatPrice(displayPrice)}
                </span>
                {priceChange === "up" && <ArrowUp className="w-4 h-4 text-success animate-bounce" />}
                {priceChange === "down" && <ArrowDown className="w-4 h-4 text-danger animate-bounce" />}
              </div>
              <span className="text-xs text-muted-foreground font-normal">
                ${formatNumber(displayPrice, 2)}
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
                className="grid grid-cols-3 px-3 py-1 text-xs hover:bg-secondary/50 cursor-pointer transition-colors relative"
                onClick={() => handlePriceClick(order.price)}
              >
                {/* Background bar */}
                <div 
                  className="absolute inset-y-0 right-0 bg-success/10"
                  style={{ width: `${barWidth}%` }}
                />
                
                {hasUserOrder && (
                  <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-yellow-500" />
                )}
                <span className="text-success font-mono relative z-10">{formatPrice(order.price)}</span>
                <span className="font-mono text-right relative z-10">{formatNumber(order.amount, 4)}</span>
                <span className="font-mono text-right text-muted-foreground relative z-10">${formatNumber(order.total, 2)}</span>
              </div>
            );
          })}
          
          {/* Show loading state only briefly, then show empty orderbook */}
          {groupedOrders.buyOrders.length === 0 && groupedOrders.sellOrders.length === 0 && (
            <div className="flex items-center justify-center h-20 text-muted-foreground text-xs">
              <div className="text-center">
                <div className="animate-pulse">Loading orders...</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};