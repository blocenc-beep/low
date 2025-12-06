import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { X } from "lucide-react";

export const TradePanel = ({ 
  token, 
  userId, 
  balance,
  holding 
}: { 
  token: any; 
  userId: string; 
  balance: number;
  holding: any;
}) => {
  const [orderType, setOrderType] = useState<"market" | "limit">("market");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [price, setPrice] = useState("");
  const [amount, setAmount] = useState("");
  const [inputMode, setInputMode] = useState<"token" | "usd">("token");

  // Listen for orderbook price clicks
  useEffect(() => {
    const handlePriceClick = (e: any) => {
      setPrice(e.detail.toFixed(12).replace(/\.?0+$/, ''));
      if (orderType === "market") {
        setOrderType("limit");
      }
    };

    window.addEventListener("orderbook-price-click", handlePriceClick);
    return () => window.removeEventListener("orderbook-price-click", handlePriceClick);
  }, [orderType]);

  const handlePercentage = (percent: number) => {
    const fee = 0.001;
    const effectivePercent = percent * (1 - fee);
    
    if (side === "buy") {
      const availableUsd = balance * (effectivePercent / 100);
      const tokenPrice = orderType === "market" ? parseFloat(token?.current_price || "0") : parseFloat(price || "0");
      if (tokenPrice > 0) {
        if (inputMode === "token") {
          setAmount((availableUsd / tokenPrice).toFixed(8));
        } else {
          setAmount(availableUsd.toFixed(2));
        }
      }
    } else {
      const availableTokens = holding ? holding.amount : 0;
      const tokenAmount = availableTokens * (effectivePercent / 100);
      if (inputMode === "token") {
        setAmount(tokenAmount.toFixed(8));
      } else {
        const tokenPrice = orderType === "market" ? parseFloat(token?.current_price || "0") : parseFloat(price || "0");
        setAmount((tokenAmount * tokenPrice).toFixed(2));
      }
    }
  };

  const clearPrice = () => {
    setPrice("");
  };

  const handleTrade = async () => {
    if (!token || !userId) {
      toast.error("Please select a token first");
      return;
    }

    let tokenAmount = 0;
    if (inputMode === "token") {
      tokenAmount = parseFloat(amount);
    } else {
      const tokenPrice = orderType === "market" ? parseFloat(token.current_price) : parseFloat(price);
      tokenAmount = parseFloat(amount) / tokenPrice;
    }

    if (!tokenAmount || tokenAmount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (orderType === "limit" && (!price || parseFloat(price) <= 0)) {
      toast.error("Please enter a valid price");
      return;
    }

    const orderPrice = orderType === "market" ? parseFloat(token.current_price) : parseFloat(price);
    
    // Calculate fee (0.1%)
    const fee = 0.001;
    const tokenAmountAfterFee = tokenAmount * (1 - fee);
    const total = orderPrice * tokenAmount;

    if (side === "buy" && total > balance) {
      toast.error("Insufficient balance");
      return;
    }

    if (side === "sell") {
      const currentHolding = holding ? holding.amount : 0;
      if (tokenAmount > currentHolding) {
        toast.error("Insufficient tokens");
        return;
      }
    }

    // Check available supply for buys
    if (side === "buy") {
      const { data: sellOrders } = await supabase
        .from("orders")
        .select("amount, filled_amount")
        .eq("token_id", token.id)
        .eq("side", "sell")
        .eq("status", "open");

      const availableSupply = sellOrders?.reduce((sum, o) => 
        sum + parseFloat(String(o.amount)) - parseFloat(String(o.filled_amount || 0)), 0) || 0;
      
      // Also check circulating supply
      const circulatingSupply = parseFloat(String(token.circulating_supply || 0));
      
      if (orderType === "market" && tokenAmount > availableSupply && availableSupply > 0) {
        toast.error(`Only ${availableSupply.toFixed(8)} tokens available`);
        return;
      }
    }

    // For limit orders, deduct balance/tokens immediately
    if (orderType === "limit") {
      if (side === "buy") {
        await supabase.from("profiles").update({ balance: balance - total }).eq("id", userId);
      } else {
        const currentAmount = holding ? holding.amount : 0;
        const newAmount = currentAmount - tokenAmount;
        if (newAmount > 0.00000001) {
          await supabase.from("holdings").upsert({
            user_id: userId,
            token_id: token.id,
            amount: newAmount,
            buy_price: holding?.buy_price || orderPrice,
          }, {
            onConflict: 'user_id,token_id'
          });
        } else {
          await supabase.from("holdings").delete().eq("user_id", userId).eq("token_id", token.id);
        }
      }
    }

    const { error } = await supabase.from("orders").insert({
      user_id: userId,
      token_id: token.id,
      order_type: orderType,
      side,
      price: orderType === "limit" ? orderPrice : null,
      amount: tokenAmount,
      status: orderType === "market" ? "filled" : "open",
    });

    if (error) {
      toast.error("Failed to place order");
      return;
    }

    if (orderType === "market") {
      // Match against existing orders for real price movement
      const { data: matchOrders } = await supabase
        .from("orders")
        .select("*")
        .eq("token_id", token.id)
        .eq("side", side === "buy" ? "sell" : "buy")
        .eq("status", "open")
        .order("price", { ascending: side === "buy" })
        .limit(10);

      let remainingAmount = tokenAmount;
      let avgPrice = orderPrice;
      let totalCost = 0;
      let matchedAmount = 0;

      if (matchOrders && matchOrders.length > 0) {
        for (const order of matchOrders) {
          if (remainingAmount <= 0) break;
          
          const orderRemaining = parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0));
          const matchAmount = Math.min(remainingAmount, orderRemaining);
          const matchPrice = parseFloat(String(order.price));
          
          totalCost += matchPrice * matchAmount;
          matchedAmount += matchAmount;
          remainingAmount -= matchAmount;
          
          // Update the matched order
          const newFilled = parseFloat(String(order.filled_amount || 0)) + matchAmount;
          await supabase.from("orders").update({
            filled_amount: newFilled,
            status: newFilled >= parseFloat(String(order.amount)) ? "filled" : "partial"
          }).eq("id", order.id);

          // Update the other user's balance/holdings
          if (order.user_id) {
            if (side === "buy") {
              // We're buying, seller gets USD
              const { data: seller } = await supabase.from("profiles").select("balance").eq("id", order.user_id).single();
              if (seller) {
                await supabase.from("profiles").update({ 
                  balance: parseFloat(String(seller.balance)) + (matchPrice * matchAmount) 
                }).eq("id", order.user_id);
              }
            } else {
              // We're selling, buyer gets tokens
              const { data: buyerHolding } = await supabase.from("holdings")
                .select("*").eq("user_id", order.user_id).eq("token_id", token.id).single();
              
              const currentAmount = buyerHolding ? parseFloat(String(buyerHolding.amount)) : 0;
              await supabase.from("holdings").upsert({
                user_id: order.user_id,
                token_id: token.id,
                amount: currentAmount + matchAmount,
                buy_price: matchPrice,
              }, { onConflict: 'user_id,token_id' });
            }
          }
        }
        
        if (matchedAmount > 0) {
          avgPrice = totalCost / matchedAmount;
        }
      }

      // Update our balance
      const newBalance = side === "buy" ? balance - (avgPrice * tokenAmountAfterFee) : balance + (avgPrice * tokenAmount);
      await supabase.from("profiles").update({ balance: newBalance }).eq("id", userId);

      // Update holdings with fee
      const currentAmount = holding ? holding.amount : 0;
      const newAmount = side === "buy" ? currentAmount + tokenAmountAfterFee : currentAmount - tokenAmount;

      if (newAmount > 0.00000001) {
        const buyPrice = side === "buy" ? avgPrice : (holding ? holding.buy_price || avgPrice : avgPrice);
        await supabase.from("holdings").upsert({
          user_id: userId,
          token_id: token.id,
          amount: newAmount,
          buy_price: buyPrice,
        }, {
          onConflict: 'user_id,token_id'
        });
      } else {
        await supabase.from("holdings").delete().eq("user_id", userId).eq("token_id", token.id);
      }

      // Record trade
      await supabase.from("trades").insert({
        token_id: token.id,
        buyer_id: side === "buy" ? userId : null,
        seller_id: side === "sell" ? userId : null,
        price: avgPrice,
        amount: tokenAmountAfterFee,
        total: avgPrice * tokenAmountAfterFee,
      });

      // Update token current price and market cap - INSTANT PUMP/DUMP
      const { data: tokenData } = await supabase.from("tokens").select("total_supply, volume_24h").eq("id", token.id).single();
      const marketCap = tokenData ? avgPrice * parseFloat(String(tokenData.total_supply)) : 0;
      
      await supabase.from("tokens").update({
        current_price: avgPrice,
        market_cap: marketCap,
        volume_24h: parseFloat(String(tokenData?.volume_24h || 0)) + total,
      }).eq("id", token.id);

      toast.success(`${side === "buy" ? "Bought" : "Sold"} ${tokenAmountAfterFee.toFixed(8)} ${token.symbol} @ $${avgPrice.toFixed(8)}`);
    } else {
      toast.success("Limit order placed");
    }

    // Clear amount but keep price (Binance style)
    setAmount("");
    // Price stays for limit orders
  };

  if (!token) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        Select a token to start trading
      </div>
    );
  }

  const canSell = side === "sell" && (!holding || holding.amount === 0);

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
            <div className="relative">
              <Input
                type="text"
                placeholder="0.000000000000"
                value={price}
                onChange={(e) => {
                  // Allow up to 12 decimal places
                  const val = e.target.value;
                  if (/^\d*\.?\d{0,12}$/.test(val) || val === "") {
                    setPrice(val);
                  }
                }}
                className="h-9 pr-8"
              />
              {price && (
                <button
                  onClick={clearPrice}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-danger transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="text-xs text-muted-foreground">Amount</label>
            <div className="flex gap-1">
              <button
                onClick={() => setInputMode("token")}
                className={`text-xs px-2 py-0.5 rounded ${
                  inputMode === "token" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                Token
              </button>
              <button
                onClick={() => setInputMode("usd")}
                className={`text-xs px-2 py-0.5 rounded ${
                  inputMode === "usd" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                }`}
              >
                USD
              </button>
            </div>
          </div>
          <Input
            type="text"
            placeholder="0.00000000"
            value={amount}
            onChange={(e) => {
              const val = e.target.value;
              if (/^\d*\.?\d{0,8}$/.test(val) || val === "") {
                setAmount(val);
              }
            }}
            className="h-9"
          />
          <div className="flex gap-2 mt-2">
            <button onClick={() => handlePercentage(1)} className="text-xs px-2 py-1 rounded bg-secondary hover:bg-secondary/80">
              1%
            </button>
            <button onClick={() => handlePercentage(25)} className="text-xs px-2 py-1 rounded bg-secondary hover:bg-secondary/80">
              25%
            </button>
            <button onClick={() => handlePercentage(50)} className="text-xs px-2 py-1 rounded bg-secondary hover:bg-secondary/80">
              50%
            </button>
            <button onClick={() => handlePercentage(100)} className="text-xs px-2 py-1 rounded bg-secondary hover:bg-secondary/80">
              100%
            </button>
          </div>
        </div>

        <div className="text-xs text-muted-foreground">
          Total: {inputMode === "token" && amount && token.current_price
            ? (parseFloat(amount) * parseFloat(token.current_price)).toFixed(8)
            : price && amount && inputMode === "token"
            ? (parseFloat(price) * parseFloat(amount)).toFixed(8)
            : inputMode === "usd" && amount
            ? parseFloat(amount).toFixed(8)
            : "0.00000000"}{" "}
          USDT
        </div>

        <Button
          onClick={handleTrade}
          disabled={canSell}
          className={`w-full ${
            side === "buy" ? "bg-success hover:bg-success/90" : "bg-danger hover:bg-danger/90"
          }`}
        >
          {canSell ? "No tokens to sell" : `${side === "buy" ? "Buy" : "Sell"} ${token.symbol}`}
        </Button>
      </div>
    </div>
  );
};
