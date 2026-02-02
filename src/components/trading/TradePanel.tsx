import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { 
  Loader2, AlertTriangle, Plus, Info, ChevronDown, ChevronUp,
  Percent, Wallet, TrendingUp, TrendingDown, Shield, Target, Settings2,
  Download, Upload
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { 
  validateLimitOrderPrice, 
  calculateSlippageControlledAmount,
  PRICE_SAFETY_CONFIG 
} from "@/lib/priceValidation";
import type { TokenListItem, ProcessedHolding, OrderbookPriceClickEventDetail } from "@/types/trading";
import { awardTradeXP, awardFirstTradeXP } from "@/hooks/useXPSystem";

interface TradePanelProps {
  token: TokenListItem | null;
  userId: string;
  balance: number;
  holding: ProcessedHolding | null;
  onDepositClick?: () => void;
  onWithdrawClick?: () => void;
  onLoanClick?: () => void;
}

export const TradePanel = ({ 
  token, 
  userId, 
  balance,
  holding,
  onDepositClick,
  onWithdrawClick,
  onLoanClick
}: TradePanelProps) => {
  const [orderType, setOrderType] = useState<"market" | "limit">("limit");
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
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [tpEnabled, setTpEnabled] = useState(false);
  const [slEnabled, setSlEnabled] = useState(false);
  const [takeProfit, setTakeProfit] = useState("");
  const [stopLoss, setStopLoss] = useState("");

  // Calculate values
  const currentPrice = token?.current_price ? parseFloat(String(token.current_price)) : 0;
  const holdingAmount = holding ? parseFloat(String(holding.amount)) : 0;
  const parsedAmount = parseFloat(amount || "0");
  const parsedPrice = orderType === "limit" ? parseFloat(price || "0") : currentPrice;
  
  // Total calculation
  const totalUsd = inputMode === "token" 
    ? parsedAmount * parsedPrice 
    : parsedAmount;
  const tokenQuantity = inputMode === "token" 
    ? parsedAmount 
    : parsedPrice > 0 ? parsedAmount / parsedPrice : 0;

  // Estimate fees (0.1% taker, 0.05% maker for display)
  const estimatedFee = totalUsd * 0.001;
  
  // TP/SL percentages
  const tpPercent = takeProfit && currentPrice > 0 ? ((parseFloat(takeProfit) - currentPrice) / currentPrice * 100) : 0;
  const slPercent = stopLoss && currentPrice > 0 ? ((parseFloat(stopLoss) - currentPrice) / currentPrice * 100) : 0;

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

  // Smart price formatting
  const formatPriceByRange = (priceValue: number): string => {
    if (priceValue > 1000) return priceValue.toFixed(2);
    else if (priceValue >= 1) return priceValue.toFixed(4);
    else if (priceValue >= 0.1) return priceValue.toFixed(6);
    else return priceValue.toFixed(8);
  };

  // Sync total input when not actively editing
  useEffect(() => {
    if (!isEditingTotal && totalUsd > 0) {
      setTotalInputValue(totalUsd.toFixed(2));
    } else if (!isEditingTotal && totalUsd === 0) {
      setTotalInputValue("");
    }
  }, [totalUsd, isEditingTotal]);

  // Handle total USD input
  const handleTotalChange = (value: string) => {
    if (!/^\d*\.?\d{0,2}$/.test(value) && value !== "") return;
    setTotalInputValue(value);
    
    const usdValue = parseFloat(value || "0");
    const tokenPrice = parsedPrice;
    
    if (tokenPrice > 0 && usdValue > 0) {
      const tokenAmt = usdValue / tokenPrice;
      setAmount(formatTokenAmount(tokenAmt));
    }
  };

  const formatTokenAmount = (amt: number): string => {
    if (amt >= 1000) return amt.toFixed(2);
    else if (amt >= 1) return amt.toFixed(4);
    else return amt.toFixed(6);
  };

  // Slider handler
  const handleSliderChange = (value: number[]) => {
    setSliderValue(value);
    const percent = value[0] / 100;
    
    if (side === "buy") {
      if (parsedPrice > 0 && balance > 0) {
        const availableUsd = balance * percent;
        const tokenAmt = availableUsd / parsedPrice;
        setAmount(formatTokenAmount(tokenAmt));
      }
    } else {
      const tokenAmt = holdingAmount * percent;
      setAmount(formatTokenAmount(tokenAmt));
    }
  };

  // Percentage quick buttons
  const handlePercentage = async (percent: number) => {
    setSliderValue([percent]);
    
    if (side === "buy") {
      const availableUsd = balance * (percent / 100);
      if (parsedPrice > 0) {
        const tokenAmt = availableUsd / parsedPrice;
        setAmount(formatTokenAmount(tokenAmt));
      }
    } else {
      // SELL - get fresh holding
      if (token?.id && userId) {
        const { data: freshHolding } = await supabase
          .from("holdings")
          .select("amount")
          .eq("user_id", userId)
          .eq("token_id", token.id)
          .single();
        
        const availableTokens = freshHolding ? parseFloat(String(freshHolding.amount)) : 0;
        const tokenAmt = availableTokens * (percent / 100);
        setAmount(formatTokenAmount(tokenAmt));
      } else {
        const tokenAmt = holdingAmount * (percent / 100);
        setAmount(formatTokenAmount(tokenAmt));
      }
    }
  };

  // Set price to market price
  const setMarketPrice = () => {
    if (currentPrice > 0) {
      setPrice(formatPriceByRange(currentPrice));
    }
  };

  // BBO (Best Bid/Offer) - simplified
  const setBBO = () => {
    if (currentPrice > 0) {
      const offset = side === "buy" ? -0.001 : 0.001;
      setPrice(formatPriceByRange(currentPrice * (1 + offset)));
    }
  };

  const handleTrade = async () => {
    const now = Date.now();
    if (now - lastOrderTime.current < 2000) {
      toast.warning("Please wait before placing another order");
      return;
    }
    
    if (!token || !userId) {
      toast.error("Please select a token first");
      return;
    }

    let tokenAmount = tokenQuantity;
    if (!tokenAmount || tokenAmount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (orderType === "limit" && (!price || parseFloat(price) <= 0)) {
      toast.error("Please enter a valid price");
      return;
    }

    // Price band validation for limit orders
    if (orderType === "limit") {
      const orderPrice = parseFloat(price);
      const marketPrice = currentPrice;
      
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
      if (orderType === "market") {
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
            .lte("price", currentPrice * (1 + PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE))
            .order("price", { ascending: true });
        } else {
          bookQuery = bookQuery
            .gte("price", currentPrice * (1 - PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE))
            .order("price", { ascending: false });
        }

        const { data: oppositeOrders, error: bookError } = await bookQuery;

        if (bookError) {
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
          requestedAmount, currentPrice, normalizedOpposite, side
        );

        const cappedAmount = Math.min(requestedAmount, slippagePlan.allowedAmount);

        if (!cappedAmount || cappedAmount <= 0) {
          toast.error("No liquidity available within 2% price range", {
            description: "Place a limit order to set your desired price",
          });
          setIsLoading(false);
          return;
        }

        const { data, error } = await supabase.rpc("atomic_match_order", {
          p_token_id: token.id,
          p_user_id: userId,
          p_side: side,
          p_price: currentPrice || 0,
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
        } | null;

        if (error || !result?.success) {
          const errorMsg = result?.error || error?.message || "Market order failed";
          
          if (errorMsg.includes("liquidity")) {
            toast.error("Insufficient liquidity within 2% price range", {
              description: `Available: ${(result?.available_liquidity || 0).toFixed(4)} tokens.`,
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
        const execPrice = Number(result.exec_price || currentPrice || 0);
        const priceImpact = Number(result.price_impact || 0);
        const remainingCancelled = Math.max(0, requestedAmount - matched);

        if (matched <= 0) {
          toast.error("No liquidity available within 2% price range");
          setIsLoading(false);
          return;
        }

        const impactText = priceImpact > 0.5 ? ` (${priceImpact.toFixed(2)}% impact)` : "";
        
        if (remainingCancelled > requestedAmount * 0.01) {
          toast.warning(
            `Partial fill: ${matched.toFixed(4)} of ${requestedAmount.toFixed(4)} ${token.symbol}`,
            { description: `Filled @ $${execPrice.toFixed(6)}${impactText}` }
          );
        } else {
          toast.success(
            side === "buy"
              ? `Bought ${matched.toFixed(4)} ${token.symbol} @ $${execPrice.toFixed(6)}${impactText}`
              : `Sold ${matched.toFixed(4)} ${token.symbol} @ $${execPrice.toFixed(6)}${impactText}`
          );
          
          const volumeUSD = matched * execPrice;
          awardTradeXP(userId, volumeUSD);
          awardFirstTradeXP(userId);
        }

        window.dispatchEvent(
          new CustomEvent("trade-completed", {
            detail: { userId, tokenId: token.id, price: execPrice, amount: matched },
          })
        );
        
        // Emit user-trade-completed for chart markers
        window.dispatchEvent(
          new CustomEvent("user-trade-completed", {
            detail: { 
              tokenId: token.id, 
              type: side, 
              price: execPrice, 
              amount: matched,
              timestamp: Date.now() / 1000
            },
          })
        );

        setAmount("");
        setSliderValue([0]);
        setTotalInputValue("");
      } else {
        // LIMIT ORDER
        const orderPrice = parseFloat(price);
        const total = orderPrice * tokenAmount;

        if (side === "buy" && total > balance) {
          toast.error("Insufficient balance");
          setIsLoading(false);
          return;
        }

        if (side === "sell") {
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
          const { data: freshHolding } = await supabase
            .from("holdings")
            .select("amount")
            .eq("user_id", userId)
            .eq("token_id", token.id)
            .single();
          
          const currentAmount = freshHolding ? parseFloat(String(freshHolding.amount)) : 0;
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
        awardFirstTradeXP(userId);
      }

      // Cleanup old trades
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
        <Wallet className="w-10 h-10 text-muted-foreground/50" />
        <p className="text-sm">Login to start trading</p>
        <Button 
          onClick={() => window.location.href = "/auth"} 
          className="bg-primary hover:bg-primary/90"
        >
          Login / Sign Up
        </Button>
      </div>
    );
  }

  const canSell = side === "sell" && holdingAmount === 0;

  return (
    <div className="h-full flex flex-col bg-card/50">
      {/* Buy/Sell Toggle - Premium Segmented Control */}
      <div className="p-3">
        <div className="flex bg-muted/40 rounded-xl p-1 border border-border/30">
          <button
            onClick={() => setSide("buy")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-sm font-bold rounded-lg transition-all duration-200 ${
              side === "buy" 
                ? "bg-success text-white shadow-lg shadow-success/20" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            Buy
          </button>
          <button
            onClick={() => setSide("sell")}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-sm font-bold rounded-lg transition-all duration-200 ${
              side === "sell" 
                ? "bg-danger text-white shadow-lg shadow-danger/20" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <TrendingDown className="w-4 h-4" />
            Sell
          </button>
        </div>
      </div>

      {/* Order Type Tabs */}
      <div className="px-3">
        <div className="flex items-center gap-1 bg-muted/30 rounded-lg p-1">
          {(["limit", "market"] as const).map((type) => (
            <button
              key={type}
              onClick={() => setOrderType(type)}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all capitalize ${
                orderType === type 
                  ? "bg-card text-foreground shadow-sm" 
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 px-3 py-3 space-y-3 overflow-auto">
        {/* Price Input - Limit Orders */}
        {orderType === "limit" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Price</span>
              <div className="flex items-center gap-1">
                <button 
                  onClick={setMarketPrice}
                  className="text-[10px] px-1.5 py-0.5 rounded bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  Market
                </button>
                <button 
                  onClick={setBBO}
                  className="text-[10px] px-1.5 py-0.5 rounded bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  BBO
                </button>
              </div>
            </div>
            <div className="relative">
              <Input
                type="number"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder={formatPriceByRange(currentPrice)}
                className="h-11 bg-muted/30 border-border/50 pr-14 text-sm font-medium focus:border-primary/50 focus:ring-1 focus:ring-primary/20"
                step="0.00000001"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                USDT
              </span>
            </div>
            {priceWarning && (
              <div className="flex items-center gap-1.5 text-[10px] text-amber-500">
                <AlertTriangle className="w-3 h-3" />
                <span>{priceWarning}</span>
              </div>
            )}
          </div>
        )}

        {/* Market Price Indicator */}
        {orderType === "market" && (
          <div className="flex items-center justify-between p-2.5 bg-muted/20 rounded-lg border border-border/30">
            <span className="text-xs text-muted-foreground">Market Price</span>
            <span className="text-sm font-bold text-foreground">
              ${formatPriceByRange(currentPrice)}
            </span>
          </div>
        )}

        {/* Amount Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Amount</span>
            <button
              onClick={() => setInputMode(inputMode === "token" ? "usd" : "token")}
              className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary hover:bg-primary/20 transition-colors font-medium"
            >
              {inputMode === "token" ? `Switch to USD` : `Switch to ${token?.symbol}`}
            </button>
          </div>
          <div className="relative">
            <Input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="h-11 bg-muted/30 border-border/50 pr-16 text-sm font-medium focus:border-primary/50 focus:ring-1 focus:ring-primary/20"
              step={inputMode === "token" ? "0.00000001" : "0.01"}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
              {inputMode === "token" ? token?.symbol : "USDT"}
            </span>
          </div>
        </div>

        {/* Percentage Quick Buttons */}
        <div className="grid grid-cols-4 gap-1.5">
          {[25, 50, 75, 100].map((pct) => (
            <button
              key={pct}
              onClick={() => handlePercentage(pct)}
              className={`py-1.5 text-xs font-semibold rounded-md border transition-all ${
                sliderValue[0] === pct
                  ? side === "buy" 
                    ? "bg-success/10 border-success/50 text-success" 
                    : "bg-danger/10 border-danger/50 text-danger"
                  : "bg-muted/30 border-border/30 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              }`}
            >
              {pct}%
            </button>
          ))}
        </div>

        {/* Slider */}
        <div className="py-1">
          <Slider
            value={sliderValue}
            onValueChange={handleSliderChange}
            max={100}
            step={1}
            className={`[&_[role=slider]]:w-4 [&_[role=slider]]:h-4 [&_[role=slider]]:border-2 ${
              side === "buy" 
                ? "[&_[role=slider]]:border-success [&_.bg-primary]:bg-success" 
                : "[&_[role=slider]]:border-danger [&_.bg-primary]:bg-danger"
            }`}
          />
        </div>

        {/* Total/Volume */}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Total</span>
          <div className="relative">
            <Input
              type="text"
              value={totalInputValue}
              onChange={(e) => handleTotalChange(e.target.value)}
              onFocus={() => setIsEditingTotal(true)}
              onBlur={() => setIsEditingTotal(false)}
              placeholder="0.00"
              className="h-11 bg-muted/30 border-border/50 pr-14 text-sm font-medium focus:border-primary/50 focus:ring-1 focus:ring-primary/20"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
              USDT
            </span>
          </div>
        </div>

        {/* Available Balance */}
        <div className="flex items-center justify-between p-2.5 bg-muted/20 rounded-lg border border-border/30">
          <div className="flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Available</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold">
              {side === "buy" 
                ? balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                : holdingAmount.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 8 })
              }
            </span>
            <span className="text-xs text-muted-foreground font-medium">
              {side === "buy" ? "USDT" : token?.symbol}
            </span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="ml-0.5 p-0.5 rounded hover:bg-success/10 text-success transition-colors">
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[120px]">
                <DropdownMenuItem onClick={onDepositClick} className="flex items-center gap-2 cursor-pointer">
                  <Download className="w-4 h-4 text-success" />
                  <span>Deposit</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onLoanClick} className="flex items-center gap-2 cursor-pointer">
                  <Wallet className="w-4 h-4 text-primary" />
                  <span>Loan</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Order Summary */}
        {parsedAmount > 0 && parsedPrice > 0 && (
          <div className="p-2.5 bg-muted/10 rounded-lg border border-border/20 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                {side === "buy" ? "You'll receive" : "You'll get"}
              </span>
              <span className="font-semibold">
                {side === "buy" 
                  ? `≈ ${tokenQuantity.toFixed(6)} ${token?.symbol}`
                  : `≈ ${totalUsd.toFixed(2)} USDT`
                }
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Est. Fee (0.1%)</span>
              <span className="text-muted-foreground">≈ ${estimatedFee.toFixed(4)}</span>
            </div>
          </div>
        )}

        {/* Advanced Settings (TP/SL) */}
        <div className="border-t border-border/20 pt-3">
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full flex items-center justify-between group"
          >
            <div className="flex items-center gap-1.5">
              <Settings2 className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-xs font-medium text-muted-foreground group-hover:text-foreground transition-colors">
                Advanced Settings
              </span>
              {(tpEnabled || slEnabled) && (
                <span className="w-1.5 h-1.5 rounded-full bg-primary" />
              )}
            </div>
            <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
          </button>
          
          {showAdvanced && (
            <div className="mt-3 space-y-3 animate-fade-in">
              {/* Take Profit */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-success" />
                    <span className="text-xs font-medium">Take Profit</span>
                  </div>
                  <Switch
                    checked={tpEnabled}
                    onCheckedChange={setTpEnabled}
                    className="data-[state=checked]:bg-success scale-75"
                  />
                </div>
                {tpEnabled && (
                  <div className="relative">
                    <Input
                      type="number"
                      value={takeProfit}
                      onChange={(e) => setTakeProfit(e.target.value)}
                      placeholder={(currentPrice * 1.1).toFixed(4)}
                      className="h-9 bg-muted/30 border-success/30 pr-16 text-xs font-medium focus:border-success/50"
                      step="0.0001"
                    />
                    <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold ${tpPercent >= 0 ? 'text-success' : 'text-danger'}`}>
                      {tpPercent >= 0 ? '+' : ''}{tpPercent.toFixed(1)}%
                    </span>
                  </div>
                )}
              </div>

              {/* Stop Loss */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-danger" />
                    <span className="text-xs font-medium">Stop Loss</span>
                  </div>
                  <Switch
                    checked={slEnabled}
                    onCheckedChange={setSlEnabled}
                    className="data-[state=checked]:bg-danger scale-75"
                  />
                </div>
                {slEnabled && (
                  <div className="relative">
                    <Input
                      type="number"
                      value={stopLoss}
                      onChange={(e) => setStopLoss(e.target.value)}
                      placeholder={(currentPrice * 0.95).toFixed(4)}
                      className="h-9 bg-muted/30 border-danger/30 pr-16 text-xs font-medium focus:border-danger/50"
                      step="0.0001"
                    />
                    <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold ${slPercent >= 0 ? 'text-success' : 'text-danger'}`}>
                      {slPercent >= 0 ? '+' : ''}{slPercent.toFixed(1)}%
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Action Button */}
      <div className="p-3 pt-0">
        <Button
          onClick={handleTrade}
          disabled={isLoading || canSell || !amount || (orderType === "limit" && !price)}
          className={`w-full h-12 text-sm font-bold rounded-xl transition-all shadow-lg ${
            side === "buy" 
              ? "bg-success hover:bg-success/90 shadow-success/20" 
              : "bg-danger hover:bg-danger/90 shadow-danger/20"
          } text-white disabled:opacity-50 disabled:shadow-none`}
        >
          {isLoading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : canSell ? (
            "No tokens to sell"
          ) : (
            <span className="flex items-center gap-2">
              {side === "buy" ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
              {`${side === "buy" ? "Buy" : "Sell"} ${token?.symbol}`}
            </span>
          )}
        </Button>
      </div>
    </div>
  );
};
