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
import { awardTradeXP, awardFirstTradeXP } from "@/hooks/useXPSystem";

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
        // IMPORTANT: Enforce "partial fill + cancel" when requested size exceeds
        // available liquidity inside the 2% safety band, to prevent large candles.
        const requestedAmount = tokenAmount;

        let bookQuery = supabase
          .from("orders")
          .select("price, amount, filled_amount")
          .eq("token_id", token.id)
          .eq("side", side === "buy" ? "sell" : "buy")
          .in("status", ["open", "partial"])
          .neq("user_id", userId)
          .limit(200);

        if (side === "buy") {
          bookQuery = bookQuery
            .lte(
              "price",
              currentMarketPrice * (1 + PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE)
            )
            .order("price", { ascending: true });
        } else {
          bookQuery = bookQuery
            .gte(
              "price",
              currentMarketPrice * (1 - PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE)
            )
            .order("price", { ascending: false });
        }

        const { data: oppositeOrders, error: bookError } = await bookQuery;

        if (bookError) {
          console.error("[Market Order] orderbook fetch failed:", bookError);
          toast.error("Could not load orderbook liquidity. Try again.");
          setIsLoading(false);
          return;
        }

        const normalizedOpposite = (oppositeOrders || [])
          .map((o) => ({
            price: parseFloat(String(o.price || 0)),
            amount: parseFloat(String(o.amount || 0)),
            filled_amount: parseFloat(String(o.filled_amount || 0)),
          }))
          .filter((o) => o.price > 0 && o.amount > 0);

        const slippagePlan = calculateSlippageControlledAmount(
          requestedAmount,
          currentMarketPrice,
          normalizedOpposite,
          side
        );

        const cappedAmount = Math.min(requestedAmount, slippagePlan.allowedAmount);

        if (!cappedAmount || cappedAmount <= 0) {
          toast.error("No liquidity available within 2% price range", {
            description: "Place a limit order to set your desired price",
          });
          setIsLoading(false);
          return;
        }

        // ANTI-MANIPULATION: All market orders go through atomic matching with 2% max impact
        const { data, error } = await supabase.rpc("atomic_match_order", {
          p_token_id: token.id,
          p_user_id: userId,
          p_side: side,
          p_price: currentMarketPrice || 0,
          // Only attempt what can be filled inside the 2% band.
          // The remainder of the user's requestedAmount is treated as cancelled.
          p_amount: cappedAmount,
          p_order_type: "market",
        });

        const result = data as {
          success: boolean;
          error?: string;
          matched_amount?: number;
          exec_price?: number;
          price_impact?: number;
          available_liquidity?: number;
          max_allowed_impact?: number;
        } | null;

        if (error || !result?.success) {
          const errorMsg = result?.error || error?.message || "Market order failed";
          
          // Show specific error messages for anti-manipulation controls
          if (errorMsg.includes("liquidity")) {
            toast.error("Insufficient liquidity within 2% price range", {
              description: `Available: ${(result?.available_liquidity || 0).toFixed(4)} tokens. Use limit order instead.`,
              duration: 5000,
            });
          } else if (errorMsg.includes("2%") || errorMsg.includes("price range")) {
            toast.error("Order would exceed 2% price impact limit", {
              description: "Place a smaller order or use limit order",
              duration: 5000,
            });
          } else if (errorMsg.includes("balance")) {
            toast.error("Insufficient balance");
          } else if (errorMsg.includes("holdings")) {
            toast.error("Insufficient token holdings");
          } else {
            toast.error(errorMsg);
          }
          setIsLoading(false);
          return;
        }

        const matched = Number(result.matched_amount || 0);
        const execPrice = Number(result.exec_price || currentMarketPrice || 0);
        const priceImpact = Number(result.price_impact || 0);
        const remainingCancelled = Math.max(0, requestedAmount - matched);

        if (matched <= 0) {
          toast.error("No liquidity available within 2% price range", {
            description: "Place a limit order to set your desired price"
          });
          setIsLoading(false);
          return;
        }

        // Show success with price impact info
        const impactText = priceImpact > 0.5 ? ` (${priceImpact.toFixed(2)}% impact)` : "";
        
        if (remainingCancelled > requestedAmount * 0.01) {
          toast.warning(
            `Partial fill: ${matched.toFixed(4)} of ${requestedAmount.toFixed(4)} ${token.symbol}`,
            {
              description: `Filled within 2% price limit @ $${execPrice.toFixed(6)}${impactText}. Remaining cancelled.`,
            duration: 5000,
            }
          );
        } else {
          toast.success(
            side === "buy"
              ? `Bought ${matched.toFixed(4)} ${token.symbol} @ $${execPrice.toFixed(6)}${impactText}`
              : `Sold ${matched.toFixed(4)} ${token.symbol} @ $${execPrice.toFixed(6)}${impactText}`
          );
          
          // Award XP for trading
          const volumeUSD = matched * execPrice;
          awardTradeXP(userId, volumeUSD);
          awardFirstTradeXP(userId);
        }

        window.dispatchEvent(
          new CustomEvent("trade-completed", {
            detail: { userId, tokenId: token.id, price: execPrice, amount: matched },
          })
        );

        setIsLoading(false);
        setAmount("");
        setSliderValue([0]);
        setTotalInputValue("");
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
        
        // Award XP for placing limit order (small amount)
        awardFirstTradeXP(userId);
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
    <div className="h-full flex flex-col bg-gradient-to-b from-card/80 to-background">
      {/* Buy/Sell Toggle - Premium Glass Design */}
      <div className="flex p-2 gap-2 bg-secondary/30 backdrop-blur-sm">
        <button
          onClick={() => setSide("buy")}
          className={`flex-1 py-3 text-base font-bold rounded-xl transition-all duration-300 ${
            side === "buy" 
              ? "bg-gradient-to-r from-success to-success/80 text-white shadow-lg shadow-success/30 scale-[1.02]" 
              : "bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary/70"
          }`}
        >
          Buy
        </button>
        <button
          onClick={() => setSide("sell")}
          className={`flex-1 py-3 text-base font-bold rounded-xl transition-all duration-300 ${
            side === "sell" 
              ? "bg-gradient-to-r from-danger to-danger/80 text-white shadow-lg shadow-danger/30 scale-[1.02]" 
              : "bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary/70"
          }`}
        >
          Sell
        </button>
      </div>

      <div className="flex-1 p-4 space-y-4 overflow-auto">
        {/* Order Type Toggle - Pill Style */}
        <div className="flex gap-1.5 p-1.5 bg-secondary/40 rounded-xl backdrop-blur-sm border border-border/30">
          <button
            onClick={() => setOrderType("market")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all duration-200 ${
              orderType === "market" 
                ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" 
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
            }`}
          >
            Market
          </button>
          <button
            onClick={() => setOrderType("limit")}
            className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all duration-200 ${
              orderType === "limit" 
                ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" 
                : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
            }`}
          >
            Limit
          </button>
        </div>

        {/* Price Input for Limit Orders - Enhanced */}
        {orderType === "limit" && (
          <div className="space-y-2 p-3 bg-secondary/20 rounded-xl border border-border/30">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-foreground flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                Price
              </label>
              <span className="text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">USD</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => adjustPrice(-1)}
                className="h-10 w-10 flex items-center justify-center bg-secondary hover:bg-secondary/80 rounded-xl transition-all hover:scale-105 active:scale-95 border border-border/50"
              >
                <Minus className="w-4 h-4" />
              </button>
              <div className="relative flex-1">
                <Input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0.00"
                  className={`bg-card/80 backdrop-blur-sm border-border/50 h-10 text-base font-mono font-bold text-center focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl transition-all ${priceWarning ? 'border-danger/50 text-danger ring-danger/20' : ''}`}
                  step="0.00000001"
                />
              </div>
              <button
                onClick={() => adjustPrice(1)}
                className="h-10 w-10 flex items-center justify-center bg-secondary hover:bg-secondary/80 rounded-xl transition-all hover:scale-105 active:scale-95 border border-border/50"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            {priceWarning && (
              <div className="flex items-center gap-1.5 text-xs text-danger bg-danger/10 px-3 py-1.5 rounded-lg border border-danger/20">
                <AlertTriangle className="w-3.5 h-3.5" />
                {priceWarning}
              </div>
            )}
          </div>
        )}

        {/* Amount Input - Enhanced */}
        <div className="space-y-2 p-3 bg-secondary/20 rounded-xl border border-border/30">
          <div className="flex items-center justify-between">
            <label className="text-sm font-bold text-foreground flex items-center gap-1.5">
              <div className={`w-1.5 h-1.5 rounded-full ${side === 'buy' ? 'bg-success' : 'bg-danger'}`} />
              Amount
            </label>
            <button
              onClick={() => setInputMode(inputMode === "token" ? "usd" : "token")}
              className="text-xs text-primary hover:text-primary/80 transition-all font-bold bg-primary/10 px-2 py-1 rounded-lg hover:bg-primary/20"
            >
              ↔ {inputMode === "token" ? "USD" : token?.symbol}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => adjustAmount(-1)}
              className="h-10 w-10 flex items-center justify-center bg-secondary hover:bg-secondary/80 rounded-xl transition-all hover:scale-105 active:scale-95 border border-border/50"
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="relative flex-1">
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="bg-card/80 backdrop-blur-sm border-border/50 h-10 text-base font-mono font-bold text-center focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl pr-14 transition-all"
                step={inputMode === "token" ? "0.00000001" : "0.01"}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-bold bg-secondary/80 px-1.5 py-0.5 rounded">
                {inputMode === "token" ? token?.symbol : "USD"}
              </span>
            </div>
            <button
              onClick={() => adjustAmount(1)}
              className="h-10 w-10 flex items-center justify-center bg-secondary hover:bg-secondary/80 rounded-xl transition-all hover:scale-105 active:scale-95 border border-border/50"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="text-sm text-center py-1.5 bg-secondary/30 rounded-lg">
            <span className="text-muted-foreground">≈ </span>
            <span className={`font-bold font-mono ${side === 'buy' ? 'text-success' : 'text-danger'}`}>${totalUsd.toFixed(2)}</span>
            <span className="text-muted-foreground"> USD</span>
          </div>
        </div>

        {/* Total USD Input - Enhanced */}
        <div className="space-y-2 p-3 bg-secondary/20 rounded-xl border border-border/30">
          <div className="flex items-center justify-between">
            <label className="text-sm font-bold text-foreground flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-primary" />
              Total
            </label>
            <span className="text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">USD</span>
          </div>
          <Input
            type="text"
            value={totalInputValue}
            onChange={(e) => handleTotalChange(e.target.value)}
            onFocus={() => setIsEditingTotal(true)}
            onBlur={() => setIsEditingTotal(false)}
            placeholder="0.00"
            className="bg-card/80 backdrop-blur-sm border-border/50 h-10 text-base font-mono font-bold text-center focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl transition-all"
          />
        </div>

        {/* Slider - Enhanced */}
        <div className="space-y-2 p-3 bg-secondary/20 rounded-xl border border-border/30">
          <Slider
            value={sliderValue}
            onValueChange={handleSliderChange}
            max={100}
            step={1}
            showValue
            className={`${side === 'buy' ? '[&_[role=slider]]:border-success [&_.bg-primary]:bg-success [&_[role=slider]]:shadow-success/30' : '[&_[role=slider]]:border-danger [&_.bg-primary]:bg-danger [&_[role=slider]]:shadow-danger/30'} [&_[role=slider]]:shadow-lg`}
          />
          <div className="flex justify-between text-xs text-muted-foreground font-semibold px-1">
            <span>0%</span>
            <span className={`${side === 'buy' ? 'text-success' : 'text-danger'} font-bold`}>{sliderValue[0]}%</span>
            <span>100%</span>
          </div>

          {/* Quick Percentage Buttons - Enhanced */}
          <div className="grid grid-cols-4 gap-2 pt-1">
            {[25, 50, 75, 100].map((percent) => (
              <button
                key={percent}
                onClick={() => {
                  setSliderValue([percent]);
                  handleSliderChange([percent]);
                }}
                className={`py-2 text-sm font-bold rounded-xl transition-all duration-200 ${
                  sliderValue[0] === percent 
                    ? side === 'buy' 
                      ? 'bg-gradient-to-r from-success/30 to-success/20 text-success border border-success/30 shadow-sm' 
                      : 'bg-gradient-to-r from-danger/30 to-danger/20 text-danger border border-danger/30 shadow-sm'
                    : 'bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary/80 border border-transparent'
                }`}
              >
                {percent}%
              </button>
            ))}
          </div>
        </div>

        {/* TP/SL Section - Enhanced */}
        <div className="bg-gradient-to-br from-secondary/40 to-secondary/20 rounded-xl border border-border/30 overflow-hidden backdrop-blur-sm">
          <button
            onClick={() => setShowTpSl(!showTpSl)}
            className="w-full flex items-center justify-between p-3 hover:bg-secondary/40 transition-all"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <Target className="w-4 h-4 text-primary" />
              </div>
              <span className="text-sm font-bold">TP/SL</span>
              {(tpEnabled || slEnabled) && (
                <span className="text-[10px] bg-gradient-to-r from-success/20 to-primary/20 text-primary px-2 py-0.5 rounded-full font-bold border border-primary/20">
                  ● Active
                </span>
              )}
            </div>
            <div className={`w-6 h-6 rounded-lg bg-secondary/50 flex items-center justify-center transition-transform duration-200 ${showTpSl ? 'rotate-180' : ''}`}>
              <ChevronDown className="w-4 h-4" />
            </div>
          </button>
          
          {showTpSl && (
            <div className="p-3 pt-0 space-y-3 border-t border-border/30">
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

        {/* Available Balance - Enhanced */}
        <div className={`flex items-center justify-between py-3 px-4 rounded-xl border ${
          side === 'buy' 
            ? 'bg-gradient-to-r from-success/5 to-success/10 border-success/20' 
            : 'bg-gradient-to-r from-danger/5 to-danger/10 border-danger/20'
        }`}>
          <span className="text-sm text-muted-foreground font-bold flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${side === 'buy' ? 'bg-success animate-pulse' : 'bg-danger animate-pulse'}`} />
            Available
          </span>
          <span className="text-lg font-bold font-mono">
            {side === "buy" ? (
              <span className="text-success">${balance.toFixed(2)}</span>
            ) : (
              <span className="text-danger">{holding ? parseFloat(String(holding.amount)).toFixed(4) : "0"} {token?.symbol}</span>
            )}
          </span>
        </div>
      </div>

      {/* Action Button - Premium Style */}
      <div className="p-4 pt-2 bg-gradient-to-t from-background to-transparent">
        {!userId ? (
          <Button
            onClick={() => window.location.href = '/auth'}
            className="w-full h-12 text-base font-bold transition-all duration-300 rounded-xl bg-gradient-to-r from-primary via-primary to-primary/90 hover:from-primary/90 hover:to-primary shadow-lg shadow-primary/30 hover:shadow-xl hover:shadow-primary/40 hover:scale-[1.02] text-white active:scale-[0.98]"
          >
            Login to Trade
          </Button>
        ) : (
          <Button
            onClick={handleTrade}
            disabled={isLoading || canSell || !amount}
            className={`w-full h-12 text-base font-bold transition-all duration-300 rounded-xl ${
              side === "buy" 
                ? "bg-gradient-to-r from-success via-success to-success/90 hover:from-success/90 hover:to-success shadow-lg shadow-success/30 hover:shadow-xl hover:shadow-success/40 hover:scale-[1.02]" 
                : "bg-gradient-to-r from-danger via-danger to-danger/90 hover:from-danger/90 hover:to-danger shadow-lg shadow-danger/30 hover:shadow-xl hover:shadow-danger/40 hover:scale-[1.02]"
            } text-white disabled:opacity-50 disabled:shadow-none disabled:scale-100 active:scale-[0.98]`}
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : canSell ? (
              "No tokens to sell"
            ) : (
              `${side === "buy" ? "Buy" : "Sell"} ${token?.symbol}`
            )}
          </Button>
        )}
        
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
