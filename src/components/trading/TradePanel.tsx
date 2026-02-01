import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { X, Loader2, AlertTriangle, Plus, Minus, Info, Target, Shield, ChevronDown, ChevronUp } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { 
  validateLimitOrderPrice, 
  calculateSlippageControlledAmount,
  checkPriceImpact,
  PRICE_SAFETY_CONFIG 
} from "@/lib/priceValidation";
import type { TokenListItem, ProcessedHolding, OrderbookPriceClickEventDetail } from "@/types/trading";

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
  const [sliderValue, setSliderValue] = useState([0]);
  const [totalInputValue, setTotalInputValue] = useState<string>("");
  const [isEditingTotal, setIsEditingTotal] = useState(false);
  const lastOrderTime = useRef<number>(0);
  
  // TP/SL States
  const [showTpSl, setShowTpSl] = useState(false);
  const [tpEnabled, setTpEnabled] = useState(false);
  const [slEnabled, setSlEnabled] = useState(false);
  const [takeProfit, setTakeProfit] = useState("");
  const [stopLoss, setStopLoss] = useState("");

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
    const handlePriceClick = (e: CustomEvent<OrderbookPriceClickEventDetail>) => {
      const clickedPrice = e.detail as unknown as number;
      const formatted = formatPriceByRange(clickedPrice);
      setPrice(formatted);
      if (orderType === "market") {
        setOrderType("limit");
      }
    };

    window.addEventListener("orderbook-price-click", handlePriceClick as EventListener);
    return () => window.removeEventListener("orderbook-price-click", handlePriceClick as EventListener);
  }, [orderType]);

  // Helper function for smart price formatting
  const formatPriceByRange = (priceValue: number): string => {
    if (priceValue > 1000) return priceValue.toFixed(2);
    else if (priceValue >= 1) return priceValue.toFixed(4);
    else if (priceValue >= 0.1) return priceValue.toFixed(6);
    else return priceValue.toFixed(8);
  };

  // Calculate total USD
  const totalUsd = (() => {
    const tokenPrice = orderType === "market" ? Number(token?.current_price || 0) : parseFloat(price || "0");
    const tokenAmount = parseFloat(amount || "0");
    return tokenPrice * tokenAmount;
  })();

  // Sync total input when not actively editing
  useEffect(() => {
    if (!isEditingTotal && totalUsd > 0) {
      setTotalInputValue(totalUsd.toFixed(2));
    } else if (!isEditingTotal && totalUsd === 0) {
      setTotalInputValue("");
    }
  }, [totalUsd, isEditingTotal]);

  // Handle total USD input - reverse calculate amount from USD
  const handleTotalChange = (value: string) => {
    if (!/^\d*\.?\d{0,2}$/.test(value) && value !== "") return;
    
    setTotalInputValue(value);
    
    const usdValue = parseFloat(value || "0");
    const tokenPrice = orderType === "market" ? Number(token?.current_price || 0) : parseFloat(price || "0");
    
    if (tokenPrice > 0 && usdValue > 0) {
      const tokenAmount = usdValue / tokenPrice;
      if (tokenAmount >= 1000) setAmount(tokenAmount.toFixed(2));
      else if (tokenAmount >= 1) setAmount(tokenAmount.toFixed(4));
      else setAmount(tokenAmount.toFixed(6));
    }
  };

  // Slider handler
  const handleSliderChange = (value: number[]) => {
    setSliderValue(value);
    const percent = value[0] / 100;
    
    if (side === "buy") {
      const tokenPrice = orderType === "market" ? Number(token?.current_price || 0) : parseFloat(price || "0");
      if (tokenPrice > 0 && balance > 0) {
        const availableUsd = balance * percent;
        const tokenAmount = availableUsd / tokenPrice;
        if (tokenAmount >= 1000) setAmount(tokenAmount.toFixed(2));
        else if (tokenAmount >= 1) setAmount(tokenAmount.toFixed(4));
        else setAmount(tokenAmount.toFixed(6));
      }
    } else {
      const availableTokens = holding?.amount || 0;
      const tokenAmount = availableTokens * percent;
      if (tokenAmount >= 1000) setAmount(tokenAmount.toFixed(2));
      else if (tokenAmount >= 1) setAmount(tokenAmount.toFixed(4));
      else setAmount(tokenAmount.toFixed(6));
    }
  };

  // Adjust price with +/- buttons
  const adjustPrice = (delta: number) => {
    const current = parseFloat(price || "0");
    const step = current * 0.001 || 0.0001; // 0.1% step
    let newPrice = current + (delta > 0 ? step : -step);
    newPrice = Math.max(0.00000001, newPrice);
    setPrice(formatPriceByRange(newPrice));
  };

  // Adjust amount with +/- buttons
  const adjustAmount = (delta: number) => {
    const current = parseFloat(amount || "0");
    const step = current * 0.1 || 1;
    const newAmount = Math.max(0, current + (delta > 0 ? step : -step));
    if (newAmount >= 1000) setAmount(newAmount.toFixed(2));
    else if (newAmount >= 1) setAmount(newAmount.toFixed(4));
    else setAmount(newAmount.toFixed(6));
  };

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
            // Show specific error messages for pump/dump prevention
            const errorMsg = result?.error || "Market order failed";
            if (errorMsg.includes("Insufficient") && errorMsg.includes("liquidity")) {
              toast.error("Not enough liquidity in orderbook. Place a limit order instead.", {
                description: `Available: ${result?.available_liquidity?.toFixed(4) || 0} tokens`
              });
            } else if (errorMsg.includes("could not be filled")) {
              toast.error("Market order requires existing limit orders to match.", {
                description: "Place a limit order or wait for more liquidity."
              });
            } else {
              toast.error(errorMsg);
            }
            setIsLoading(false);
            return;
          }

          const matched = Number(result.matched_amount || 0);
          const execPrice = Number(result.exec_price || currentMarketPrice || 0);
          if (matched <= 0 || execPrice <= 0) {
            toast.error("No liquidity to fill at market. Use limit order.");
            setIsLoading(false);
            return;
          }

          // Show partial fill warning if applicable
          if (matched < tokenAmount * 0.99) {
            toast.warning(`Partial fill: ${matched.toFixed(4)} of ${tokenAmount.toFixed(4)} ${token.symbol}`, {
              description: `Filled within 5% slippage limit @ $${execPrice.toFixed(6)}`
            });
          } else {
            toast.success(
              side === "buy"
                ? `Bought ${matched.toFixed(4)} ${token.symbol} @ $${execPrice.toFixed(6)}`
                : `Sold ${matched.toFixed(4)} ${token.symbol} @ $${execPrice.toFixed(6)}`
            );
          }

          window.dispatchEvent(
            new CustomEvent("trade-completed", {
              detail: { userId, tokenId: token.id, price: execPrice, amount: matched },
            })
          );

          setIsLoading(false);
          setAmount("");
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

  // Calculate TP/SL percentages for display
  const currentPrice = token?.current_price ? parseFloat(String(token.current_price)) : 0;
  const tpPercent = takeProfit && currentPrice > 0 ? ((parseFloat(takeProfit) - currentPrice) / currentPrice * 100) : 0;
  const slPercent = stopLoss && currentPrice > 0 ? ((parseFloat(stopLoss) - currentPrice) / currentPrice * 100) : 0;

  return (
    <div className="h-full flex flex-col">
      {/* Buy/Sell Toggle */}
      <div className="flex border-b border-border">
        <button
          onClick={() => setSide("buy")}
          className={`flex-1 py-2.5 text-base font-bold transition-all relative ${
            side === "buy" 
              ? "text-success bg-success/5" 
              : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
          }`}
        >
          Buy
          {side === "buy" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-success" />
          )}
        </button>
        <button
          onClick={() => setSide("sell")}
          className={`flex-1 py-2.5 text-base font-bold transition-all relative ${
            side === "sell" 
              ? "text-danger bg-danger/5" 
              : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
          }`}
        >
          Sell
          {side === "sell" && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-danger" />
          )}
        </button>
      </div>

      <div className="flex-1 p-3 space-y-3 overflow-auto">
        {/* Order Type Toggle */}
        <div className="flex gap-1 p-1 bg-secondary/50 rounded-lg">
          <button
            onClick={() => setOrderType("market")}
            className={`flex-1 py-2 rounded-md text-sm font-bold transition-all ${
              orderType === "market" 
                ? "bg-card text-foreground shadow-sm" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Market
          </button>
          <button
            onClick={() => setOrderType("limit")}
            className={`flex-1 py-2 rounded-md text-sm font-bold transition-all ${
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
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-foreground">Price</label>
              <span className="text-xs font-medium text-muted-foreground">USD</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => adjustPrice(-1)}
                className="h-9 w-9 flex items-center justify-center bg-secondary hover:bg-secondary/80 rounded-lg transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
              <div className="relative flex-1">
                <Input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0.00"
                  className={`bg-card border-border h-9 text-sm font-mono font-bold text-center focus:border-primary rounded-lg ${priceWarning ? 'border-danger/50 text-danger' : ''}`}
                  step="0.00000001"
                />
              </div>
              <button
                onClick={() => adjustPrice(1)}
                className="h-9 w-9 flex items-center justify-center bg-secondary hover:bg-secondary/80 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            {priceWarning && (
              <div className="flex items-center gap-1 text-xs text-danger bg-danger/10 px-2 py-1 rounded">
                <AlertTriangle className="w-3 h-3" />
                {priceWarning}
              </div>
            )}
          </div>
        )}

        {/* Amount Input */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-sm font-bold text-foreground">Amount</label>
            <button
              onClick={() => setInputMode(inputMode === "token" ? "usd" : "token")}
              className="text-xs text-primary hover:text-primary/80 transition-colors font-bold"
            >
              → {inputMode === "token" ? "USD" : token?.symbol}
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => adjustAmount(-1)}
              className="h-9 w-9 flex items-center justify-center bg-secondary hover:bg-secondary/80 rounded-lg transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="relative flex-1">
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="bg-card border-border h-9 text-sm font-mono font-bold text-center focus:border-primary rounded-lg pr-12"
                step={inputMode === "token" ? "0.00000001" : "0.01"}
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground font-bold">
                {inputMode === "token" ? token?.symbol : "USD"}
              </span>
            </div>
            <button
              onClick={() => adjustAmount(1)}
              className="h-9 w-9 flex items-center justify-center bg-secondary hover:bg-secondary/80 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="text-sm text-muted-foreground text-center">
            ≈ <span className="text-foreground font-bold">${totalUsd.toFixed(2)}</span> USD
          </div>
        </div>

        {/* Total USD Input */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-sm font-bold text-foreground">Total</label>
            <span className="text-xs font-medium text-muted-foreground">USD</span>
          </div>
          <Input
            type="text"
            value={totalInputValue}
            onChange={(e) => handleTotalChange(e.target.value)}
            onFocus={() => setIsEditingTotal(true)}
            onBlur={() => setIsEditingTotal(false)}
            placeholder="0.00"
            className="bg-card border-border h-9 text-sm font-mono font-bold text-center focus:border-primary rounded-lg"
          />
        </div>

        {/* Slider */}
        <div className="space-y-1.5 py-1">
          <Slider
            value={sliderValue}
            onValueChange={handleSliderChange}
            max={100}
            step={1}
            showValue
            className={`${side === 'buy' ? '[&_[role=slider]]:border-success [&_.bg-primary]:bg-success' : '[&_[role=slider]]:border-danger [&_.bg-primary]:bg-danger'}`}
          />
          <div className="flex justify-between text-xs text-muted-foreground font-medium">
            <span>0%</span>
            <span>100%</span>
          </div>
        </div>

        {/* Quick Percentage Buttons */}
        <div className="grid grid-cols-4 gap-1.5">
          {[25, 50, 75, 100].map((percent) => (
            <button
              key={percent}
              onClick={() => {
                setSliderValue([percent]);
                handleSliderChange([percent]);
              }}
              className={`py-1.5 text-sm font-bold rounded-lg transition-all ${
                sliderValue[0] === percent 
                  ? side === 'buy' ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'
                  : 'bg-secondary/60 text-muted-foreground hover:text-foreground hover:bg-secondary'
              }`}
            >
              {percent}%
            </button>
          ))}
        </div>

        {/* TP/SL Section */}
        <div className="bg-secondary/30 rounded-lg border border-border/50 overflow-hidden">
          <button
            onClick={() => setShowTpSl(!showTpSl)}
            className="w-full flex items-center justify-between p-2.5 hover:bg-secondary/50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-primary" />
              <span className="text-sm font-bold">TP/SL</span>
              {(tpEnabled || slEnabled) && (
                <span className="text-[10px] bg-primary/20 text-primary px-1.5 py-0.5 rounded-full font-bold">
                  Active
                </span>
              )}
            </div>
            {showTpSl ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          
          {showTpSl && (
            <div className="p-2.5 pt-0 space-y-2.5 border-t border-border/30">
              {/* Take Profit */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-success" />
                    <span className="text-sm font-bold text-foreground">Take Profit</span>
                  </div>
                  <Switch
                    checked={tpEnabled}
                    onCheckedChange={setTpEnabled}
                    className="data-[state=checked]:bg-success scale-75"
                  />
                </div>
                {tpEnabled && (
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Input
                        type="number"
                        value={takeProfit}
                        onChange={(e) => setTakeProfit(e.target.value)}
                        placeholder={side === 'buy' ? (currentPrice * 1.1).toFixed(4) : (currentPrice * 0.9).toFixed(4)}
                        className="bg-card border-border h-8 text-sm font-mono font-bold pr-10 rounded"
                        step="0.0001"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground font-medium">USD</span>
                    </div>
                    <div className={`flex items-center justify-center min-w-[50px] px-1.5 text-xs font-bold rounded ${tpPercent >= 0 ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'}`}>
                      {tpPercent >= 0 ? '+' : ''}{tpPercent.toFixed(1)}%
                    </div>
                  </div>
                )}
              </div>

              {/* Stop Loss */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-danger" />
                    <span className="text-sm font-bold text-foreground">Stop Loss</span>
                  </div>
                  <Switch
                    checked={slEnabled}
                    onCheckedChange={setSlEnabled}
                    className="data-[state=checked]:bg-danger scale-75"
                  />
                </div>
                {slEnabled && (
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Input
                        type="number"
                        value={stopLoss}
                        onChange={(e) => setStopLoss(e.target.value)}
                        placeholder={side === 'buy' ? (currentPrice * 0.95).toFixed(4) : (currentPrice * 1.05).toFixed(4)}
                        className="bg-card border-border h-8 text-sm font-mono font-bold pr-10 rounded"
                        step="0.0001"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground font-medium">USD</span>
                    </div>
                    <div className={`flex items-center justify-center min-w-[50px] px-1.5 text-xs font-bold rounded ${slPercent >= 0 ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'}`}>
                      {slPercent >= 0 ? '+' : ''}{slPercent.toFixed(1)}%
                    </div>
                  </div>
                )}
              </div>
              
              {/* Quick TP/SL Buttons */}
              {(tpEnabled || slEnabled) && (
                <div className="flex gap-1.5 pt-0.5">
                  {tpEnabled && (
                    <div className="flex-1 grid grid-cols-3 gap-1">
                      {[5, 10, 20].map(p => (
                        <button
                          key={p}
                          onClick={() => setTakeProfit((currentPrice * (side === 'buy' ? (1 + p/100) : (1 - p/100))).toFixed(6))}
                          className="py-1 text-xs font-bold bg-success/10 text-success rounded hover:bg-success/20"
                        >
                          +{p}%
                        </button>
                      ))}
                    </div>
                  )}
                  {slEnabled && (
                    <div className="flex-1 grid grid-cols-3 gap-1">
                      {[2, 5, 10].map(p => (
                        <button
                          key={p}
                          onClick={() => setStopLoss((currentPrice * (side === 'buy' ? (1 - p/100) : (1 + p/100))).toFixed(6))}
                          className="py-1 text-xs font-bold bg-danger/10 text-danger rounded hover:bg-danger/20"
                        >
                          -{p}%
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Available Balance */}
        <div className="flex items-center justify-between py-2.5 px-3 bg-secondary/40 rounded-lg border border-border/30">
          <span className="text-sm text-muted-foreground font-bold">Available</span>
          <span className="text-base font-bold font-mono">
            {side === "buy" ? (
              <span className="text-success">${balance.toFixed(2)}</span>
            ) : (
              <span className="text-danger">{holding ? parseFloat(String(holding.amount)).toFixed(4) : "0"} {token?.symbol}</span>
            )}
          </span>
        </div>
      </div>

      {/* Action Button */}
      <div className="p-3 pt-1">
        <Button
          onClick={handleTrade}
          disabled={isLoading || canSell || !amount}
          className={`w-full h-11 text-base font-bold transition-all rounded-lg ${
            side === "buy" 
              ? "bg-success hover:bg-success/90 shadow-success/25 shadow-lg" 
              : "bg-danger hover:bg-danger/90 shadow-danger/25 shadow-lg"
          } text-white disabled:opacity-50 disabled:shadow-none`}
        >
          {isLoading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : canSell ? (
            "No tokens to sell"
          ) : (
            `${side === "buy" ? "Buy" : "Sell"} ${token?.symbol}`
          )}
        </Button>
        
        {/* TP/SL Summary under button */}
        {(tpEnabled || slEnabled) && (
          <div className="flex items-center justify-center gap-3 mt-2 text-sm font-bold">
            {tpEnabled && takeProfit && (
              <span className="flex items-center gap-1 text-success">
                <Target className="w-3.5 h-3.5" />
                TP: ${parseFloat(takeProfit).toFixed(4)}
              </span>
            )}
            {slEnabled && stopLoss && (
              <span className="flex items-center gap-1 text-danger">
                <Shield className="w-3.5 h-3.5" />
                SL: ${parseFloat(stopLoss).toFixed(4)}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
