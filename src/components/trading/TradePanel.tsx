import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export const TradePanel = ({ token, userId, balance }: { token: any; userId: string; balance: number }) => {
  const [orderType, setOrderType] = useState<"market" | "limit">("market");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [price, setPrice] = useState("");
  const [amount, setAmount] = useState("");

  const handleTrade = async () => {
    if (!token || !userId) {
      toast.error("Please select a token first");
      return;
    }

    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (orderType === "limit" && (!price || parseFloat(price) <= 0)) {
      toast.error("Please enter a valid price");
      return;
    }

    const orderPrice = orderType === "market" ? parseFloat(token.current_price) : parseFloat(price);
    const total = orderPrice * parseFloat(amount);

    if (side === "buy" && total > balance) {
      toast.error("Insufficient balance");
      return;
    }

    const { error } = await supabase.from("orders").insert({
      user_id: userId,
      token_id: token.id,
      order_type: orderType,
      side,
      price: orderType === "limit" ? orderPrice : null,
      amount: parseFloat(amount),
      status: orderType === "market" ? "filled" : "open",
    });

    if (error) {
      toast.error("Failed to place order");
      return;
    }

    if (orderType === "market") {
      const newBalance = side === "buy" ? balance - total : balance + total;
      await supabase.from("users").update({ balance: newBalance }).eq("id", userId);

      await supabase.from("trades").insert({
        token_id: token.id,
        buyer_id: side === "buy" ? userId : null,
        seller_id: side === "sell" ? userId : null,
        price: orderPrice,
        amount: parseFloat(amount),
        total,
      });

      const newSupply = side === "buy"
        ? parseFloat(token.circulating_supply) - parseFloat(amount)
        : parseFloat(token.circulating_supply) + parseFloat(amount);
      
      const newMarketCap = side === "buy"
        ? parseFloat(token.market_cap) + total
        : parseFloat(token.market_cap) - total;

      await supabase.from("tokens").update({
        circulating_supply: newSupply,
        market_cap: newMarketCap,
      }).eq("id", token.id);

      toast.success(`${side === "buy" ? "Bought" : "Sold"} ${amount} ${token.symbol}`);
    } else {
      toast.success("Limit order placed");
    }

    setAmount("");
    setPrice("");
  };

  if (!token) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        Select a token to start trading
      </div>
    );
  }

  return (
    <div className="h-full p-4">
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setSide("buy")}
          className={`flex-1 py-2 rounded text-sm font-medium transition-colors ${
            side === "buy" ? "bg-success text-white" : "bg-secondary text-muted-foreground"
          }`}
        >
          Buy
        </button>
        <button
          onClick={() => setSide("sell")}
          className={`flex-1 py-2 rounded text-sm font-medium transition-colors ${
            side === "sell" ? "bg-danger text-white" : "bg-secondary text-muted-foreground"
          }`}
        >
          Sell
        </button>
      </div>

      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setOrderType("market")}
          className={`flex-1 py-1.5 rounded text-xs transition-colors ${
            orderType === "market" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
          }`}
        >
          Market
        </button>
        <button
          onClick={() => setOrderType("limit")}
          className={`flex-1 py-1.5 rounded text-xs transition-colors ${
            orderType === "limit" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
          }`}
        >
          Limit
        </button>
      </div>

      <div className="space-y-3">
        {orderType === "limit" && (
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Price</label>
            <Input
              type="number"
              placeholder="0.00"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="h-9"
            />
          </div>
        )}

        <div>
          <label className="text-xs text-muted-foreground mb-1 block">Amount</label>
          <Input
            type="number"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-9"
          />
        </div>

        <div className="text-xs text-muted-foreground">
          Total: {orderType === "market" && amount && token.current_price
            ? (parseFloat(amount) * parseFloat(token.current_price)).toFixed(2)
            : price && amount
            ? (parseFloat(price) * parseFloat(amount)).toFixed(2)
            : "0.00"}{" "}
          USDT
        </div>

        <Button
          onClick={handleTrade}
          className={`w-full ${
            side === "buy" ? "bg-success hover:bg-success/90" : "bg-danger hover:bg-danger/90"
          }`}
        >
          {side === "buy" ? "Buy" : "Sell"} {token.symbol}
        </Button>
      </div>
    </div>
  );
};
