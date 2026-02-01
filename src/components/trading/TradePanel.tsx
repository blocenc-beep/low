import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { X, Loader2, AlertTriangle } from "lucide-react";
import { 
  validateLimitOrderPrice, 
  calculateSlippageControlledAmount,
  checkPriceImpact,
  PRICE_SAFETY_CONFIG 
} from "@/lib/priceValidation";
import type { TokenListItem, ProcessedHolding } from "@/types/trading";

interface TradePanelProps {
  token: TokenListItem | null;
  userId: string;
  balance: number;
  holding: ProcessedHolding | null;
}

export const TradePanel = ({ 
  token, 
  userId, 
  balance,
  holding 
}: TradePanelProps) => {
  const [orderType, setOrderType] = useState<"market" | "limit">("market");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [price, setPrice] = useState("");
  const [amount, setAmount] = useState("");
  const [inputMode, setInputMode] = useState<"token" | "usd">("token");
  const [isLoading, setIsLoading] = useState(false);
  const [priceWarning, setPriceWarning] = useState<string | null>(null);
  const lastOrderTime = useRef<number>(0);

  // Validate limit order price in real-time
  useEffect(() => {
    if (orderType === "limit" && price && token?.current_price) {
      const orderPrice = parseFloat(price);
      const marketPrice = parseFloat(String(token.current_price));
      
      if (orderPrice > 0 && marketPrice > 0) {
        const validation = validateLimitOrderPrice(orderPrice, marketPrice, side);
        if (validation.warning) {
          setPriceWarning(validation.warning);
        } else {
          setPriceWarning(null);
        }
      }
    } else {
      setPriceWarning(null);
    }
  }, [price, token?.current_price, orderType, side]);

  // Listen for orderbook price clicks
  useEffect(() => {
    const handlePriceClick = (e: CustomEvent<number>) => {
      setPrice(e.detail.toFixed(8));
      if (orderType === "market") {
        setOrderType("limit");
      }
    };

    window.addEventListener("orderbook-price-click", handlePriceClick as EventListener);
    return () => window.removeEventListener("orderbook-price-click", handlePriceClick as EventListener);
  }, [orderType]);

  // FIXED: Use fresh holding from database for percentage calculation
  const handlePercentage = async (percent: number) => {
    if (side === "buy") {
      // Use FULL balance percentage - no fee reduction here
      const availableUsd = balance * (percent / 100);
      const tokenPrice = orderType === "market" 
        ? parseFloat(String(token?.current_price || 0)) 
        : parseFloat(price || "0");
      
      if (tokenPrice > 0) {
        if (inputMode === "token") {
          setAmount((availableUsd / tokenPrice).toFixed(8));
        } else {
          setAmount(availableUsd.toFixed(2));
        }
      }
    } else {
      // SELL - get FRESH holding from database to prevent stale data
      if (token?.id && userId) {
        const { data: freshHolding } = await supabase
          .from("holdings")
          .select("amount")
          .eq("user_id", userId)
          .eq("token_id", token.id)
          .single();
        
        const availableTokens = freshHolding ? parseFloat(String(freshHolding.amount)) : 0;
        const tokenAmount = availableTokens * (percent / 100);
        
        if (inputMode === "token") {
          setAmount(tokenAmount.toFixed(8));
        } else {
          const tokenPrice = orderType === "market" 
            ? parseFloat(String(token?.current_price || 0)) 
            : parseFloat(price || "0");
          setAmount((tokenAmount * tokenPrice).toFixed(2));
        }
      } else {
        // Fallback to prop if no token/userId
        const availableTokens = holding ? parseFloat(String(holding.amount)) : 0;
        const tokenAmount = availableTokens * (percent / 100);
        
        if (inputMode === "token") {
          setAmount(tokenAmount.toFixed(8));
        } else {
          const tokenPrice = orderType === "market" 
            ? parseFloat(String(token?.current_price || 0)) 
            : parseFloat(price || "0");
          setAmount((tokenAmount * tokenPrice).toFixed(2));
        }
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
      const tokenPrice = orderType === "market" ? parseFloat(String(token.current_price)) : parseFloat(price);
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

    // ===== FLASH CRASH PREVENTION: Price Band Validation =====
    if (orderType === "limit") {
      const orderPrice = parseFloat(price);
      const marketPrice = parseFloat(String(token.current_price));
      
      if (marketPrice > 0) {
        const validation = validateLimitOrderPrice(orderPrice, marketPrice, side);
        
        if (!validation.isValid) {
          toast.error(validation.error || "Order price too far from market price");
          return;
        }
      }
    }

    setIsLoading(true);
    lastOrderTime.current = now;

    try {
      const fee = 0; // No trading fee
      const currentMarketPrice = parseFloat(String(token.current_price));

      if (orderType === "market") {
        // Prefer atomic backend matching (1 request) to avoid partial client-side updates
        // that can lead to "fake" price moves without actually updating the orderbook.
        const useLegacyMarketFlow = (window as any).__legacy_market_flow === true;
        if (!useLegacyMarketFlow) {
          const { data, error } = await supabase.rpc("atomic_match_order", {
            p_token_id: token.id,
            p_user_id: userId,
            p_side: side,
            // used as baseline for slippage guard inside the RPC
            p_price: currentMarketPrice || 0,
            p_amount: tokenAmount,
            p_order_type: "market",
          });

          const result = data as any;
          if (error || !result?.success) {
            toast.error(result?.error || "Market order failed");
            return;
          }

          const matched = Number(result.matched_amount || 0);
          const execPrice = Number(result.exec_price || currentMarketPrice || 0);
          if (matched <= 0 || execPrice <= 0) {
            toast.error("No liquidity to fill at market");
            return;
          }

          toast.success(
            side === "buy"
              ? `Bought ${matched.toFixed(4)} ${token.symbol} @ $${execPrice.toFixed(8)}`
              : `Sold ${matched.toFixed(4)} ${token.symbol} @ $${execPrice.toFixed(8)}`
          );

          window.dispatchEvent(
            new CustomEvent("trade-completed", {
              detail: { userId, tokenId: token.id, price: execPrice, amount: matched },
            })
          );

          return;
        }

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

          // ===== SLIPPAGE CONTROL: Calculate max fillable amount within 5% slippage =====
          const parsedOrders = sellOrders.map(o => ({
            price: parseFloat(String(o.price)),
            amount: parseFloat(String(o.amount)),
            filled_amount: parseFloat(String(o.filled_amount || 0)),
          }));
          
          const slippageResult = calculateSlippageControlledAmount(
            tokenAmount, 
            currentMarketPrice, 
            parsedOrders, 
            'buy'
          );

          // Check if order would cause flash crash
          const impactCheck = checkPriceImpact(tokenAmount, currentMarketPrice, parsedOrders, 'buy');
          
          if (impactCheck.wouldCauseFlash && slippageResult.allowedAmount < tokenAmount * 0.1) {
            toast.error(`Order would cause ${(impactCheck.priceImpact * 100).toFixed(1)}% price impact. Reduce order size.`);
            setIsLoading(false);
            return;
          }

          // Use slippage-controlled amount if partial fill needed
          let effectiveAmount = tokenAmount;
          if (slippageResult.partialFill && slippageResult.allowedAmount > 0) {
            effectiveAmount = slippageResult.allowedAmount;
            toast.warning(`Partial fill: ${effectiveAmount.toFixed(6)} tokens within ${PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE * 100}% slippage limit`);
          }

          let remainingAmount = effectiveAmount;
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
              const { data: botData } = await supabase.from("users").select("balance").eq("id", sellerId).single();
              if (botData) {
                await supabase.from("users").update({ 
                  balance: parseFloat(String(botData.balance)) + actualCost 
                }).eq("id", sellerId);
              }
            } else {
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

          // Add tokens to buyer (no fee)
          const tokensReceived = tokenAmount - remainingAmount;
          const currentHolding = holding ? parseFloat(String(holding.amount)) : 0;
          const avgBuyPrice = holding?.buy_price 
            ? ((currentHolding * parseFloat(String(holding.buy_price))) + (tokensReceived * lastFilledPrice)) / (currentHolding + tokensReceived)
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
          // CRITICAL FIX: Get FRESH holding from database, not from stale props
          const { data: freshHolding } = await supabase
            .from("holdings")
            .select("amount")
            .eq("user_id", userId)
            .eq("token_id", token.id)
            .single();

          const actualHolding = freshHolding ? parseFloat(String(freshHolding.amount)) : 0;
          
          if (actualHolding <= 0) {
            toast.error("No tokens to sell");
            setIsLoading(false);
            return;
          }

          // Cap tokenAmount at actual holding (fixes 100% sell bug)
          const actualTokenAmount = Math.min(tokenAmount, actualHolding);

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

          // ===== SLIPPAGE CONTROL: Calculate max fillable amount within 5% slippage =====
          const parsedBuyOrders = buyOrders.map(o => ({
            price: parseFloat(String(o.price)),
            amount: parseFloat(String(o.amount)),
            filled_amount: parseFloat(String(o.filled_amount || 0)),
          }));
          
          const sellSlippageResult = calculateSlippageControlledAmount(
            actualTokenAmount, 
            currentMarketPrice, 
            parsedBuyOrders, 
            'sell'
          );

          // Check if order would cause flash crash
          const sellImpactCheck = checkPriceImpact(actualTokenAmount, currentMarketPrice, parsedBuyOrders, 'sell');
          
          if (sellImpactCheck.wouldCauseFlash && sellSlippageResult.allowedAmount < actualTokenAmount * 0.1) {
            toast.error(`Order would cause ${(sellImpactCheck.priceImpact * 100).toFixed(1)}% price drop. Reduce order size.`);
            setIsLoading(false);
            return;
          }

          // Use slippage-controlled amount if partial fill needed
          let effectiveSellAmount = actualTokenAmount;
          if (sellSlippageResult.partialFill && sellSlippageResult.allowedAmount > 0) {
            effectiveSellAmount = sellSlippageResult.allowedAmount;
            toast.warning(`Partial fill: ${effectiveSellAmount.toFixed(6)} tokens within ${PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE * 100}% slippage limit`);
          }

          let remainingAmount = effectiveSellAmount;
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
              const { data: botData } = await supabase.from("users").select("balance").eq("id", buyerId).single();
              if (botData) {
                await supabase.from("users").update({ 
                  balance: Math.max(0, parseFloat(String(botData.balance)) - fillValue)
                }).eq("id", buyerId);
              }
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

          // FIXED: First remove tokens from seller, THEN add USD
          const soldAmount = actualTokenAmount - remainingAmount;
          const newHoldingAmount = actualHolding - soldAmount;
          
          if (newHoldingAmount > 0.00000001) {
            await supabase.from("holdings").update({ amount: newHoldingAmount })
              .eq("user_id", userId).eq("token_id", token.id);
          } else {
            // IMPORTANT: holdings table has no DELETE policy for users.
            // So when selling 100%, we set amount=0 instead of deleting the row.
            await supabase.from("holdings").update({ amount: 0 })
              .eq("user_id", userId).eq("token_id", token.id);
          }

          // Now add USD to seller (no fee)
          await supabase.from("profiles").update({ 
            balance: balance + totalReceived 
          }).eq("id", userId);

          // Insert all trades
          await supabase.from("trades").insert(tradesCreated);

          // Update token price
          const totalSupply = parseFloat(String(token.total_supply));
          await supabase.from("tokens").update({
            current_price: lastFilledPrice,
            market_cap: lastFilledPrice * totalSupply,
            volume_24h: parseFloat(String(token.volume_24h || 0)) + totalReceived,
          }).eq("id", token.id);

          toast.success(`Sold ${soldAmount.toFixed(4)} ${token.symbol} @ $${lastFilledPrice.toFixed(8)}`);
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
          // CRITICAL FIX: Get fresh holding for limit sell
          const { data: freshHolding } = await supabase
            .from("holdings")
            .select("amount")
            .eq("user_id", userId)
            .eq("token_id", token.id)
            .single();
          
          const currentHolding = freshHolding ? parseFloat(String(freshHolding.amount)) : 0;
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
          // Get FRESH holding from database to prevent stale data issues
          const { data: freshHolding } = await supabase
            .from("holdings")
            .select("amount")
            .eq("user_id", userId)
            .eq("token_id", token.id)
            .single();
          
          const currentAmount = freshHolding ? parseFloat(String(freshHolding.amount)) : 0;
          
          // Validate amount doesn't exceed actual holdings
          const actualSellAmount = Math.min(tokenAmount, currentAmount);
          if (actualSellAmount <= 0) {
            toast.error("No tokens to sell");
            setIsLoading(false);
            return;
          }
          
          const newAmount = currentAmount - actualSellAmount;
          if (newAmount > 0.00000001) {
            await supabase.from("holdings").update({ amount: newAmount })
              .eq("user_id", userId).eq("token_id", token.id);
          } else {
            // IMPORTANT: holdings table has no DELETE policy for users.
            // So when selling 100%, we set amount=0 instead of deleting the row.
            await supabase.from("holdings").update({ amount: 0 })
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
        const tradesToDelete = oldTrades.slice(500).filter(t => t.buyer_id !== userId && t.seller_id !== userId);
        if (tradesToDelete.length > 0) {
          await supabase.from("trades").delete().in("id", tradesToDelete.map(t => t.id));
        }
      }

      // Dispatch trade-completed event for instant UI refresh
      window.dispatchEvent(new CustomEvent("trade-completed", { 
        detail: { userId, tokenId: token.id } 
      }));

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

  const canSell = side === "sell" && (!holding || parseFloat(String(holding?.amount || 0)) === 0);

  return (
    <div className="h-full flex flex-col">
      {/* Buy/Sell Toggle - More prominent */}
      <div className="flex border-b border-border">
        <button
          onClick={() => setSide("buy")}
          className={`flex-1 py-3 text-sm font-semibold transition-all relative ${
            side === "buy" 
              ? "text-success" 
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Buy
          {side === "buy" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-success" />
          )}
        </button>
        <button
          onClick={() => setSide("sell")}
          className={`flex-1 py-3 text-sm font-semibold transition-all relative ${
            side === "sell" 
              ? "text-danger" 
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Sell
          {side === "sell" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-danger" />
          )}
        </button>
      </div>

      <div className="flex-1 p-4 space-y-4">
        {/* Order Type Toggle - Pill style */}
        <div className="flex gap-1 p-1 bg-secondary/50 rounded-lg">
          <button
            onClick={() => setOrderType("market")}
            className={`flex-1 py-2 rounded-md text-xs font-medium transition-all ${
              orderType === "market" 
                ? "bg-card text-foreground shadow-sm" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Market
          </button>
          <button
            onClick={() => setOrderType("limit")}
            className={`flex-1 py-2 rounded-md text-xs font-medium transition-all ${
              orderType === "limit" 
                ? "bg-card text-foreground shadow-sm" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Limit
          </button>
        </div>

        {/* Price Input for Limit Orders */}
        {orderType === "limit" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">Price</label>
              <span className="text-[10px] text-muted-foreground">USD</span>
            </div>
            <div className="relative">
              <Input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                className={`bg-card/50 border-border/50 h-10 text-sm font-mono pr-8 focus:border-primary/50 ${priceWarning ? 'border-danger/50 text-danger' : ''}`}
                step="0.00000001"
              />
              {price && (
                <button
                  onClick={clearPrice}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Amount Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted-foreground">Amount</label>
            <button
              onClick={() => setInputMode(inputMode === "token" ? "usd" : "token")}
              className="text-[10px] text-primary hover:text-primary/80 transition-colors font-medium"
            >
              {inputMode === "token" ? `→ USD` : `→ ${token?.symbol}`}
            </button>
          </div>
          <div className="relative">
            <Input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={inputMode === "token" ? "0.00" : "0.00"}
              className="bg-card/50 border-border/50 h-10 text-sm font-mono pr-16 focus:border-primary/50"
              step={inputMode === "token" ? "0.00000001" : "0.01"}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium">
              {inputMode === "token" ? token?.symbol : "USD"}
            </span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            {inputMode === "token" ? (
              <>≈ ${((parseFloat(amount) || 0) * parseFloat(String(token?.current_price || 0))).toFixed(2)} USD</>
            ) : (
              <>≈ {((parseFloat(amount) || 0) / parseFloat(String(token?.current_price || 1))).toFixed(6)} {token?.symbol}</>
            )}
          </div>
        </div>

        {/* Percentage Buttons - Better visual */}
        <div className="grid grid-cols-4 gap-1.5">
          {[10, 25, 50, 100].map((percent) => (
            <button
              key={percent}
              onClick={() => handlePercentage(percent)}
              className="py-1.5 text-[11px] font-medium bg-secondary/80 hover:bg-secondary rounded-md transition-colors text-muted-foreground hover:text-foreground"
            >
              {percent}%
            </button>
          ))}
        </div>

        {/* Available Balance - Cleaner */}
        <div className="flex items-center justify-between py-2 px-3 bg-secondary/30 rounded-lg">
          <span className="text-[11px] text-muted-foreground">Available</span>
          <span className="text-xs font-medium font-mono">
            {side === "buy" ? (
              <>${balance.toFixed(2)}</>
            ) : (
              <>{holding ? parseFloat(String(holding.amount)).toFixed(4) : "0"} {token?.symbol}</>
            )}
          </span>
        </div>
      </div>

      {/* Action Button - Full width at bottom */}
      <div className="p-4 pt-0">
        <Button
          onClick={handleTrade}
          disabled={isLoading || canSell || !amount}
          className={`w-full h-11 text-sm font-semibold transition-all ${
            side === "buy" 
              ? "bg-success hover:bg-success/90 shadow-success/20 shadow-lg" 
              : "bg-danger hover:bg-danger/90 shadow-danger/20 shadow-lg"
          } text-white disabled:opacity-50 disabled:shadow-none`}
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : canSell ? (
            "No tokens to sell"
          ) : (
            `${side === "buy" ? "Buy" : "Sell"} ${token?.symbol}`
          )}
        </Button>
      </div>
    </div>
  );
};
