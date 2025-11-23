import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowUp, ArrowDown } from "lucide-react";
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
  const [lastPrice, setLastPrice] = useState<number>(0);
  const [priceChange, setPriceChange] = useState<"up" | "down" | null>(null);
  const [fakeDepth, setFakeDepth] = useState<Order[]>([]);
  const [userOrders, setUserOrders] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!token?.id) return;
    loadOrders();
    generateFakeDepth();

    // Update every 3 seconds for smooth CEX feel
    const interval = setInterval(() => {
      loadOrders();
      generateFakeDepth();
    }, 3000);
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
  }, [token?.id]);
  const loadOrders = async () => {
    if (!token?.id) return;
    const {
      data
    } = await supabase.from("orders").select("*").eq("token_id", token.id).eq("status", "open").order("price", {
      ascending: false
    }).limit(200);
    if (data) {
      const mappedOrders = data.map(o => ({
        id: o.id,
        price: parseFloat(String(o.price || "0")),
        amount: parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || "0")),
        side: o.side as "buy" | "sell",
        user_id: o.user_id || ""
      }));
      setOrders(mappedOrders);
      
      // Track user's orders
      const userOrderIds = new Set(data.filter(o => o.user_id === userId).map(o => o.id));
      setUserOrders(userOrderIds);
    }
  };
  const generateFakeDepth = () => {
    if (!token?.current_price) return;
    const currentPrice = parseFloat(token.current_price);
    const fakeOrders: Order[] = [];

    // Generate 50-100 fake orders
    const numOrders = Math.floor(Math.random() * 50) + 50;
    for (let i = 0; i < numOrders; i++) {
      const side = i < numOrders / 2 ? "buy" : "sell";
      const priceSpread = Math.random() * 0.05 + 0.001; // 0.1% - 5%
      const price = side === "buy" ? currentPrice * (1 - priceSpread) : currentPrice * (1 + priceSpread);
      fakeOrders.push({
        id: `fake-${i}`,
        price: price,
        amount: Math.random() * 2 + 0.1,
        side,
        user_id: ""
      });
    }
    setFakeDepth(fakeOrders);
  };
  const handlePriceClick = (price: number) => {
    window.dispatchEvent(new CustomEvent("orderbook-price-click", {
      detail: price
    }));
  };

  // Combine real and fake orders - show only 10 each side for clean UI
  const allOrders = [...orders, ...fakeDepth];
  const sellOrders = allOrders.filter(o => o.side === "sell").sort((a, b) => a.price - b.price).slice(0, 10);
  const buyOrders = allOrders.filter(o => o.side === "buy").sort((a, b) => b.price - a.price).slice(0, 10);
  if (!token) {
    return <div className="h-full flex items-center justify-center text-muted-foreground p-4">
        Select a token
      </div>;
  }
  const currentPrice = parseFloat(token.current_price);
  const displayPrice = lastPrice || currentPrice;
  return <div className="h-full flex flex-col bg-card">
      

      <div className="flex-1 overflow-hidden flex flex-col">
        

        <div className="flex-1 overflow-y-auto">
          {/* Sell orders (red) - reversed to show highest at bottom */}
          {sellOrders.length > 0 && [...sellOrders].reverse().map((order, idx) => {
          const total = order.price * order.amount;
          const isUserOrder = userOrders.has(order.id);
          return <div key={`${order.id}-${idx}`} className="grid grid-cols-3 px-3 py-1 text-xs hover:bg-secondary/50 cursor-pointer transition-colors relative" onClick={() => handlePriceClick(order.price)}>
                {isUserOrder && <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-yellow-500" />}
                <span className="text-danger font-mono">{order.price < 1 ? order.price.toFixed(8) : order.price.toFixed(2)}</span>
                <span className="font-mono text-right">{order.amount.toFixed(8)}</span>
                <span className="font-mono text-right text-muted-foreground">{total.toFixed(2)}</span>
              </div>;
        })}

          {/* Current Price Display - Big and Prominent */}
          {token && <div className={`px-3 py-2 font-bold text-xl border-y border-border flex items-center justify-between my-1`}>
              <div className="flex items-center gap-2">
                <span className={priceChange === "up" ? "text-success" : priceChange === "down" ? "text-danger" : "text-foreground"}>
                  {displayPrice.toFixed(2)}
                </span>
                {priceChange === "up" && <ArrowUp className="w-4 h-4 text-success" />}
                {priceChange === "down" && <ArrowDown className="w-4 h-4 text-danger" />}
              </div>
              <span className="text-xs text-muted-foreground font-normal">
                {priceChange === "up" ? "+" : priceChange === "down" ? "-" : ""}
                {Math.abs(displayPrice - (lastPrice || currentPrice)).toFixed(2)} USD
              </span>
            </div>}

          {/* Buy orders (green) */}
          {buyOrders.length > 0 && buyOrders.map((order, idx) => {
          const total = order.price * order.amount;
          const isUserOrder = userOrders.has(order.id);
          return <div key={`${order.id}-${idx}`} className="grid grid-cols-3 px-3 py-1 text-xs hover:bg-secondary/50 cursor-pointer transition-colors relative" onClick={() => handlePriceClick(order.price)}>
                {isUserOrder && <div className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-yellow-500" />}
                <span className="text-success font-mono">{order.price < 1 ? order.price.toFixed(8) : order.price.toFixed(2)}</span>
                <span className="font-mono text-right">{order.amount.toFixed(8)}</span>
                <span className="font-mono text-right text-muted-foreground">{total.toFixed(2)}</span>
              </div>;
        })}
          
          {buyOrders.length === 0 && sellOrders.length === 0 && <div className="flex items-center justify-center h-full text-muted-foreground text-xs">
              Loading orderbook...
            </div>}
        </div>
      </div>
    </div>;
};