import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { X, Loader2 } from "lucide-react";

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
  const [isLoading, setIsLoading] = useState(false);
  const lastOrderTime = useRef<number>(0);

  // Listen for orderbook price clicks
  useEffect(() => {
    const handlePriceClick = (e: any) => {
      setPrice(e.detail.toFixed(8));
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

  const handleTrade = async () => {
    // Prevent double-click (2 second cooldown)
    const now = Date.now();
    if (now - lastOrderTime.current < 2000) {
      toast.warning("Please wait before placing another order");
      return;
    }
    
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

    setIsLoading(true);
    lastOrderTime.current = now;

    try {
      const fee = 0.001;

      if (orderType === "market") {
        // MARKET ORDER - EAT FROM ORDERBOOK
        if (side === "buy") {
          // Get lowest sell orders
          const { data: sellOrders } = await supabase
            .from("orders")
            .select("*")
            .eq("token_id", token.id)
            .eq("side", "sell")
            .eq("status", "open")
            .order("price", { ascending: true })
            .limit(50);

          if (!sellOrders || sellOrders.length === 0) {
            toast.error("No sell orders available");
            setIsLoading(false);
            return;
          }

          let remainingAmount = tokenAmount;
          let totalCost = 0;
          let lastFilledPrice = 0;
          const tradesCreated: any[] = [];

          for (const order of sellOrders) {
            if (remainingAmount <= 0) break;

            const orderPrice = parseFloat(String(order.price));
            const availableAmount = parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0));
            const fillAmount = Math.min(remainingAmount, availableAmount);
            const fillCost = fillAmount * orderPrice;

            if (totalCost + fillCost > balance) {
              const affordableAmount = (balance - totalCost) / orderPrice;
              if (affordableAmount > 0.00000001) {
                remainingAmount = affordableAmount;
              } else {
                break;
              }
            }

            const actualFill = Math.min(remainingAmount, availableAmount);
            const actualCost = actualFill * orderPrice;

            // Update seller's order
            const newFilledAmount = parseFloat(String(order.filled_amount || 0)) + actualFill;
            const newStatus = newFilledAmount >= parseFloat(String(order.amount)) ? "filled" : "partial";
            
            await supabase.from("orders").update({
              filled_amount: newFilledAmount,
              status: newStatus,
            }).eq("id", order.id);

            // Transfer money to seller (user or bot)
            const sellerId = order.user_id;
            const isSellerBot = order.is_bot;

            if (isSellerBot) {
              // Update bot balance
              const { data: botData } = await supabase.from("users").select("balance").eq("id", sellerId).single();
              if (botData) {
                await supabase.from("users").update({ 
                  balance: parseFloat(String(botData.balance)) + actualCost 
                }).eq("id", sellerId);
              }
            } else {
              // Update real user profile
              const { data: sellerProfile } = await supabase.from("profiles").select("balance").eq("id", sellerId).single();
              if (sellerProfile) {
                await supabase.from("profiles").update({ 
                  balance: parseFloat(String(sellerProfile.balance)) + actualCost 
                }).eq("id", sellerId);
              }
            }

            // Update seller's holdings (reduce tokens)
            const { data: sellerHolding } = await supabase
              .from("holdings")
              .select("*")
              .eq("user_id", sellerId)
              .eq("token_id", token.id)
              .single();

            if (sellerHolding) {
              const newHoldingAmount = parseFloat(String(sellerHolding.amount)) - actualFill;
              if (newHoldingAmount > 0.00000001) {
                await supabase.from("holdings").update({ amount: newHoldingAmount })
                  .eq("user_id", sellerId).eq("token_id", token.id);
              } else {
                await supabase.from("holdings").delete()
                  .eq("user_id", sellerId).eq("token_id", token.id);
              }
            }

            // Record trade
            tradesCreated.push({
              token_id: token.id,
              buyer_id: userId,
              seller_id: sellerId,
              price: orderPrice,
              amount: actualFill,
              total: actualCost,
            });

            totalCost += actualCost;
            remainingAmount -= actualFill;
            lastFilledPrice = orderPrice;
          }

          if (tradesCreated.length === 0) {
            toast.error("Could not fill any orders");
            setIsLoading(false);
            return;
          }

          // Deduct buyer's balance
          await supabase.from("profiles").update({ 
            balance: balance - totalCost 
          }).eq("id", userId);

          // Add tokens to buyer with fee
          const tokensReceived = (tokenAmount - remainingAmount) * (1 - fee);
          const currentHolding = holding ? holding.amount : 0;
          const avgBuyPrice = holding?.buy_price 
            ? ((currentHolding * holding.buy_price) + (tokensReceived * lastFilledPrice)) / (currentHolding + tokensReceived)
            : lastFilledPrice;

          await supabase.from("holdings").upsert({
            user_id: userId,
            token_id: token.id,
            amount: currentHolding + tokensReceived,
            buy_price: avgBuyPrice,
          }, { onConflict: "user_id,token_id" });

          // Insert all trades
          await supabase.from("trades").insert(tradesCreated);

          // Update token price
          const totalSupply = parseFloat(String(token.total_supply));
          await supabase.from("tokens").update({
            current_price: lastFilledPrice,
            market_cap: lastFilledPrice * totalSupply,
            volume_24h: parseFloat(String(token.volume_24h || 0)) + totalCost,
          }).eq("id", token.id);

          toast.success(`Bought ${tokensReceived.toFixed(4)} ${token.symbol} @ $${lastFilledPrice.toFixed(8)}`);

        } else {
          // MARKET SELL - eat from buy orders
          const { data: buyOrders } = await supabase
            .from("orders")
            .select("*")
            .eq("token_id", token.id)
            .eq("side", "buy")
            .eq("status", "open")
            .order("price", { ascending: false })
            .limit(50);

          if (!buyOrders || buyOrders.length === 0) {
            toast.error("No buy orders available");
            setIsLoading(false);
            return;
          }

          const currentHolding = holding ? holding.amount : 0;
          if (tokenAmount > currentHolding) {
            toast.error("Insufficient tokens");
            setIsLoading(false);
            return;
          }

          let remainingAmount = tokenAmount;
          let totalReceived = 0;
          let lastFilledPrice = 0;
          const tradesCreated: any[] = [];

          for (const order of buyOrders) {
            if (remainingAmount <= 0) break;

            const orderPrice = parseFloat(String(order.price));
            const availableAmount = parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0));
            const fillAmount = Math.min(remainingAmount, availableAmount);
            const fillValue = fillAmount * orderPrice;

            // Update buyer's order
            const newFilledAmount = parseFloat(String(order.filled_amount || 0)) + fillAmount;
            const newStatus = newFilledAmount >= parseFloat(String(order.amount)) ? "filled" : "partial";
            
            await supabase.from("orders").update({
              filled_amount: newFilledAmount,
              status: newStatus,
            }).eq("id", order.id);

            // Transfer tokens to buyer
            const buyerId = order.user_id;
            const isBuyerBot = order.is_bot;

            if (isBuyerBot) {
              // Update bot balance (deduct)
              const { data: botData } = await supabase.from("users").select("balance").eq("id", buyerId).single();
              if (botData) {
                await supabase.from("users").update({ 
                  balance: Math.max(0, parseFloat(String(botData.balance)) - fillValue)
                }).eq("id", buyerId);
              }
            } else {
              // Real user - balance was already deducted when they placed limit order
            }

            // Add tokens to buyer
            const { data: buyerHolding } = await supabase
              .from("holdings")
              .select("*")
              .eq("user_id", buyerId)
              .eq("token_id", token.id)
              .single();

            const buyerCurrentAmount = buyerHolding ? parseFloat(String(buyerHolding.amount)) : 0;
            await supabase.from("holdings").upsert({
              user_id: buyerId,
              token_id: token.id,
              amount: buyerCurrentAmount + fillAmount,
              buy_price: orderPrice,
            }, { onConflict: "user_id,token_id" });

            // Record trade
            tradesCreated.push({
              token_id: token.id,
              buyer_id: buyerId,
              seller_id: userId,
              price: orderPrice,
              amount: fillAmount,
              total: fillValue,
            });

            totalReceived += fillValue;
            remainingAmount -= fillAmount;
            lastFilledPrice = orderPrice;
          }

          if (tradesCreated.length === 0) {
            toast.error("Could not fill any orders");
            setIsLoading(false);
            return;
          }

          // Add USD to seller (with fee)
          const netReceived = totalReceived * (1 - fee);
          await supabase.from("profiles").update({ 
            balance: balance + netReceived 
          }).eq("id", userId);

          // Remove tokens from seller
          const newHoldingAmount = currentHolding - (tokenAmount - remainingAmount);
          if (newHoldingAmount > 0.00000001) {
            await supabase.from("holdings").update({ amount: newHoldingAmount })
              .eq("user_id", userId).eq("token_id", token.id);
          } else {
            await supabase.from("holdings").delete()
              .eq("user_id", userId).eq("token_id", token.id);
          }

          // Insert all trades
          await supabase.from("trades").insert(tradesCreated);

          // Update token price
          const totalSupply = parseFloat(String(token.total_supply));
          await supabase.from("tokens").update({
            current_price: lastFilledPrice,
            market_cap: lastFilledPrice * totalSupply,
            volume_24h: parseFloat(String(token.volume_24h || 0)) + totalReceived,
          }).eq("id", token.id);

          toast.success(`Sold ${(tokenAmount - remainingAmount).toFixed(4)} ${token.symbol} @ $${lastFilledPrice.toFixed(8)}`);
        }

      } else {
        // LIMIT ORDER - place in orderbook
        const orderPrice = parseFloat(price);
        const total = orderPrice * tokenAmount;

        if (side === "buy" && total > balance) {
          toast.error("Insufficient balance");
          setIsLoading(false);
          return;
        }

        if (side === "sell") {
          const currentHolding = holding ? holding.amount : 0;
          if (tokenAmount > currentHolding) {
            toast.error("Insufficient tokens");
            setIsLoading(false);
            return;
          }
        }

        // Deduct immediately for limit orders
        if (side === "buy") {
          await supabase.from("profiles").update({ balance: balance - total }).eq("id", userId);
        } else {
          const currentAmount = holding ? holding.amount : 0;
          const newAmount = currentAmount - tokenAmount;
          if (newAmount > 0.00000001) {
            await supabase.from("holdings").update({ amount: newAmount })
              .eq("user_id", userId).eq("token_id", token.id);
          } else {
            await supabase.from("holdings").delete()
              .eq("user_id", userId).eq("token_id", token.id);
          }
        }

        await supabase.from("orders").insert({
          user_id: userId,
          token_id: token.id,
          order_type: "limit",
          side,
          price: orderPrice,
          amount: tokenAmount,
          status: "open",
          is_bot: false,
        });

        toast.success(`Limit ${side} order placed @ $${orderPrice.toFixed(8)}`);
      }

      // Cleanup old trades (keep last 500 per token)
      const { data: oldTrades } = await supabase
        .from("trades")
        .select("id, buyer_id, seller_id")
        .eq("token_id", token.id)
        .order("created_at", { ascending: false });

      if (oldTrades && oldTrades.length > 500) {
        // Keep user's own trades + last 500
        const tradesToDelete = oldTrades.slice(500).filter(t => t.buyer_id !== userId && t.seller_id !== userId);
        if (tradesToDelete.length > 0) {
          await supabase.from("trades").delete().in("id", tradesToDelete.map(t => t.id));
        }
      }

    } catch (error) {
      console.error("Trade error:", error);
      toast.error("Trade failed. Please try again.");
    } finally {
      setIsLoading(false);
      setAmount("");
    }
  };

  const clearPrice = () => {
    setPrice("");
  };

  if (!token) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        Select a token to start trading
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-muted-foreground p-4 gap-3">
        <p>Login to start trading</p>
        <Button 
          onClick={() => window.location.href = "/auth"} 
          className="bg-primary hover:bg-primary/90"
        >
          Login / Sign Up
        </Button>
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
            <label className="text-xs text-muted-foreground mb-1 block">Price (up to 12 decimals)</label>
            <div className="relative">
              <Input
                type="text"
                inputMode="decimal"
                placeholder="0.000000000000"
                value={price}
                onChange={(e) => {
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
            type="number"
            placeholder="0.00000000"
            step="0.00000001"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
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
          disabled={canSell || isLoading}
          className={`w-full ${
            side === "buy" ? "bg-success hover:bg-success/90" : "bg-danger hover:bg-danger/90"
          }`}
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : canSell ? (
            "No tokens to sell"
          ) : (
            `${side === "buy" ? "Buy" : "Sell"} ${token.symbol}`
          )}
        </Button>
      </div>
    </div>
  );
};
