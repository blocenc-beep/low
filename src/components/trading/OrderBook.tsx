import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
interface Order {
  id: string;
  price: number;
  amount: number;
  side: "buy" | "sell";
  user_id: string;
}
export const OrderBook = ({
  token,
  userId
}: {
  token: any;
  userId: string;
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [recentTrades, setRecentTrades] = useState<any[]>([]);
  useEffect(() => {
    if (!token?.id) return;
    loadOrders();
    loadRecentTrades();
    const ordersChannel = supabase.channel(`orders-${token.id}`).on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "orders",
      filter: `token_id=eq.${token.id}`
    }, () => {
      loadOrders();
    }).subscribe();
    const tradesChannel = supabase.channel(`trades-${token.id}`).on("postgres_changes", {
      event: "INSERT",
      schema: "public",
      table: "trades",
      filter: `token_id=eq.${token.id}`
    }, () => {
      loadRecentTrades();
    }).subscribe();
    return () => {
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(tradesChannel);
    };
  }, [token?.id]);
  const loadOrders = async () => {
    if (!token?.id) return;
    const {
      data
    } = await supabase.from("orders").select("*").eq("token_id", token.id).eq("status", "open").order("price", {
      ascending: false
    }).limit(50);
    if (data) {
      setOrders(data.map(o => ({
        id: o.id,
        price: parseFloat(String(o.price || "0")),
        amount: parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || "0")),
        side: o.side as "buy" | "sell",
        user_id: o.user_id || ""
      })));
    }
  };
  const loadRecentTrades = async () => {
    if (!token?.id) return;
    const {
      data
    } = await supabase.from("trades").select("*").eq("token_id", token.id).order("created_at", {
      ascending: false
    }).limit(15);
    if (data) {
      setRecentTrades(data);
    }
  };
  const handlePriceClick = (price: number) => {
    // Dispatch custom event to set price in TradePanel
    window.dispatchEvent(new CustomEvent("orderbook-price-click", {
      detail: price
    }));
  };
  const sellOrders = orders.filter(o => o.side === "sell").sort((a, b) => a.price - b.price);
  const buyOrders = orders.filter(o => o.side === "buy").sort((a, b) => b.price - a.price);
  if (!token) {
    return <div className="h-full flex items-center justify-center text-muted-foreground p-4">
        Select a token
      </div>;
  }
  return <div className="h-full flex flex-col">
      <div className="px-3 py-2 border-b border-border">
        <h3 className="text-sm font-semibold">Order Book</h3>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col">
        <div className="flex justify-between text-xs text-muted-foreground border-b border-border px-3 py-2">
          <span>Price (USDT)</span>
          <span>Amount</span>
        </div>

        <div className="flex-1 overflow-y-auto">
          {sellOrders.length > 0 && sellOrders.map(order => <div key={order.id} className="flex justify-between px-3 py-1 text-xs hover:bg-secondary/50 cursor-pointer transition-colors" onClick={() => handlePriceClick(order.price)}>
              <div className="flex items-center gap-2">
                <span className="text-danger">{order.price.toFixed(2)}</span>
                {order.user_id === userId && <span className="text-yellow-500 text-lg">●</span>}
              </div>
              <span>{order.amount.toFixed(8)}</span>
            </div>)}

          {token && <div className="px-3 py-2 font-semibold text-sm border-y border-border bg-secondary/30">
              {parseFloat(token.current_price).toFixed(2)}
            </div>}

          {buyOrders.length > 0 && buyOrders.map(order => <div key={order.id} className="flex justify-between px-3 py-1 text-xs hover:bg-secondary/50 cursor-pointer transition-colors" onClick={() => handlePriceClick(order.price)}>
              <div className="flex items-center gap-2">
                <span className="text-success">{order.price.toFixed(2)}</span>
                {order.user_id === userId && <span className="text-yellow-500 text-lg">●</span>}
              </div>
              <span>{order.amount.toFixed(8)}</span>
            </div>)}
          
          {buyOrders.length === 0 && sellOrders.length === 0 && (
            <div className="flex items-center justify-center h-full text-muted-foreground text-xs">
              No open orders
            </div>
          )}
        </div>
      </div>
    </div>;
};