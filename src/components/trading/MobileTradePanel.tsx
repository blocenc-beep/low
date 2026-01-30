import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { X, Loader2, Plus, Minus, Info } from "lucide-react";
import { formatPrice, formatNumber } from "@/lib/formatNumber";
import { Slider } from "@/components/ui/slider";

interface MobileTradePanelProps {
  token: any;
  userId: string;
  balance: number;
  holding: any;
  onOpenOrders?: () => void;
}
export const MobileTradePanel = ({
  token,
  userId,
  balance,
  holding,
  onOpenOrders
}: MobileTradePanelProps) => {
  const [orderType, setOrderType] = useState<"market" | "limit" | "tp_sl">("limit");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [price, setPrice] = useState("");
  const [amount, setAmount] = useState("");
  const [sliderValue, setSliderValue] = useState([0]);
  const [isLoading, setIsLoading] = useState(false);
  const lastOrderTime = useRef<number>(0);
  
  // TP/SL specific states
  const [tpPrice, setTpPrice] = useState("");
  const [slPrice, setSlPrice] = useState("");
  const [tpEnabled, setTpEnabled] = useState(false);
  const [slEnabled, setSlEnabled] = useState(false);
  
  // Track which TP/SL input is active for OrderBook price click
  const [activeTPSLInput, setActiveTPSLInput] = useState<'tp' | 'sl' | null>(null);

  // Set initial price from market
  useEffect(() => {
    if (token?.current_price && !price) {
      const tokenPrice = parseFloat(token.current_price);
      // Smart decimal formatting based on price range
      if (tokenPrice > 1000) setPrice(tokenPrice.toFixed(2));
      else if (tokenPrice >= 1) setPrice(tokenPrice.toFixed(4));
      else if (tokenPrice >= 0.1) setPrice(tokenPrice.toFixed(6));
      else setPrice(tokenPrice.toFixed(8));
    }
  }, [token?.current_price]);

  // Helper function for smart price formatting
  const formatPriceByRange = (priceValue: number): string => {
    if (priceValue > 1000) return priceValue.toFixed(2);
    else if (priceValue >= 1) return priceValue.toFixed(4);
    else if (priceValue >= 0.1) return priceValue.toFixed(6);
    else return priceValue.toFixed(8);
  };

  // Listen for orderbook price clicks - routes to TP/SL if active
  useEffect(() => {
    const handlePriceClick = (e: any) => {
      const clickedPrice = e.detail;
      const formatted = formatPriceByRange(clickedPrice);
      
      // Check if TP or SL input is active
      if (activeTPSLInput === 'tp' && orderType === 'tp_sl') {
        setTpPrice(formatted);
        setTpEnabled(true); // Auto-enable when price is set
        setActiveTPSLInput(null); // Clear active state
      } else if (activeTPSLInput === 'sl' && orderType === 'tp_sl') {
        setSlPrice(formatted);
        setSlEnabled(true); // Auto-enable when price is set
        setActiveTPSLInput(null); // Clear active state
      } else {
        // Default behavior - set main price
        setPrice(formatted);
        if (orderType === "market") {
          setOrderType("limit");
        }
      }
    };
    window.addEventListener("orderbook-price-click", handlePriceClick);
    return () => window.removeEventListener("orderbook-price-click", handlePriceClick);
  }, [orderType, activeTPSLInput]);

  // Calculate amount from slider - use local holding prop (no DB calls!)
  const handleSliderChange = (value: number[]) => {
    setSliderValue(value);
    const percent = value[0] / 100;
    
    if (side === "buy") {
      const tokenPrice = orderType === "market" ? parseFloat(token?.current_price || "0") : parseFloat(price || "0");
      if (tokenPrice > 0 && balance > 0) {
        const availableUsd = balance * percent;
        const tokenAmount = availableUsd / tokenPrice;
        // Smart formatting: fewer decimals for larger amounts
        if (tokenAmount >= 1000) setAmount(tokenAmount.toFixed(2));
        else if (tokenAmount >= 1) setAmount(tokenAmount.toFixed(4));
        else setAmount(tokenAmount.toFixed(6));
      }
    } else {
      // SELL: Use local holding prop - already synced via realtime
      const availableTokens = holding?.amount || 0;
      const tokenAmount = availableTokens * percent;
      if (tokenAmount >= 1000) setAmount(tokenAmount.toFixed(2));
      else if (tokenAmount >= 1) setAmount(tokenAmount.toFixed(4));
      else setAmount(tokenAmount.toFixed(6));
    }
  };

  // Calculate total USD
  const totalUsd = (() => {
    const tokenPrice = orderType === "market" ? parseFloat(token?.current_price || "0") : parseFloat(price || "0");
    const tokenAmount = parseFloat(amount || "0");
    return tokenPrice * tokenAmount;
  })();

  // Check if exceeds balance
  const exceedsBalance = side === "buy" ? totalUsd > balance : parseFloat(amount || "0") > (holding?.amount || 0);

  // Check if limit price is risky - block order if exceeds 5% threshold
  // Use current_price (last traded) as primary, market_price as fallback
  // BUY: block if price > market * 1.05 (overpaying 5%+)
  // SELL: block if price < market * 0.95 (underselling 5%+)
  const marketPrice = parseFloat(token?.current_price || token?.market_price || "0");
  const limitPrice = parseFloat(price || "0");
  
  // Calculate exact deviation percentage for accuracy
  const priceDeviation = marketPrice > 0 && limitPrice > 0 
    ? ((limitPrice - marketPrice) / marketPrice) * 100 
    : 0;
  
  const isPriceRisky = orderType === "limit" && limitPrice > 0 && marketPrice > 0 && (
    (side === "buy" && priceDeviation > 5) ||   // Buying >5% above market
    (side === "sell" && priceDeviation < -5)    // Selling >5% below market
  );

  // Handle total USD input - reverse calculate amount from USD
  const handleTotalChange = (value: string) => {
    const usdValue = parseFloat(value || "0");
    const tokenPrice = orderType === "market" ? parseFloat(token?.current_price || "0") : parseFloat(price || "0");
    
    if (tokenPrice > 0) {
      const tokenAmount = usdValue / tokenPrice;
      if (tokenAmount >= 1000) setAmount(tokenAmount.toFixed(2));
      else if (tokenAmount >= 1) setAmount(tokenAmount.toFixed(4));
      else setAmount(tokenAmount.toFixed(6));
    }
  };

  // Adjust price with smart decimals
  // No hard limits - user can set any price, but will see warning if risky
  const adjustPrice = (delta: number) => {
    const current = parseFloat(price || "0");
    const step = current * 0.001; // 0.1% step
    let newPrice = current + (delta > 0 ? step : -step);
    
    newPrice = Math.max(0.00000001, newPrice);
    
    // Smart formatting
    if (newPrice > 1000) setPrice(newPrice.toFixed(2));
    else if (newPrice >= 1) setPrice(newPrice.toFixed(4));
    else if (newPrice >= 0.1) setPrice(newPrice.toFixed(6));
    else setPrice(newPrice.toFixed(8));
  };

  // Adjust amount with smart decimals
  const adjustAmount = (delta: number) => {
    const current = parseFloat(amount || "0");
    const step = current * 0.1 || 1;
    const newAmount = Math.max(0, current + (delta > 0 ? step : -step));
    // Smart formatting
    if (newAmount >= 1000) setAmount(newAmount.toFixed(2));
    else if (newAmount >= 1) setAmount(newAmount.toFixed(4));
    else setAmount(newAmount.toFixed(6));
  };
  const handleTrade = async () => {
    const now = Date.now();
    if (now - lastOrderTime.current < 2000) {
      toast.warning("Please wait before placing another order");
      return;
    }
    if (!token || !userId) {
      toast.error("Please login to trade");
      return;
    }
    const tokenAmount = parseFloat(amount);
    if (!tokenAmount || tokenAmount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    if (orderType === "limit" && (!price || parseFloat(price) <= 0)) {
      toast.error("Please enter a valid price");
      return;
    }
    // Block trade if price is risky (5%+ above for buy, 5%+ below for sell)
    if (isPriceRisky) {
      toast.error(side === 'buy' ? "Price too high - reduce to within 5% of market" : "Price too low - increase to within 5% of market");
      return;
    }
    setIsLoading(true);
    lastOrderTime.current = now;
    try {
      const fee = 0; // No trading fee
      const orderPrice = orderType === "market" ? parseFloat(token.current_price) : parseFloat(price);
      if (orderType === "market") {
        // MARKET ORDER - Sweep the orderbook with price-time priority
        if (side === "buy") {
          const {
            data: sellOrders
          } = await supabase.from("orders").select("*").eq("token_id", token.id).eq("side", "sell").eq("status", "open").order("price", {
            ascending: true
          }).order("created_at", {
            ascending: true
          }).limit(100);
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
            const oPrice = parseFloat(String(order.price));
            const availableAmount = parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0));
            const fillAmount = Math.min(remainingAmount, availableAmount);
            const fillCost = fillAmount * oPrice;

            // Check if buyer can afford
            if (totalCost + fillCost > balance) {
              const affordableAmount = (balance - totalCost) / oPrice;
              if (affordableAmount > 0.00000001) {
                remainingAmount = affordableAmount;
              } else break;
            }
            const actualFill = Math.min(remainingAmount, availableAmount);
            const actualCost = actualFill * oPrice;

            // Update order
            const newFilledAmount = parseFloat(String(order.filled_amount || 0)) + actualFill;
            await supabase.from("orders").update({
              filled_amount: newFilledAmount,
              status: newFilledAmount >= parseFloat(String(order.amount)) ? "filled" : "partial"
            }).eq("id", order.id);

            // Transfer money to seller
            if (order.is_bot) {
              const {
                data: botData
              } = await supabase.from("users").select("balance").eq("id", order.user_id).single();
              if (botData) {
                await supabase.from("users").update({
                  balance: parseFloat(String(botData.balance)) + actualCost
                }).eq("id", order.user_id);
              }
            } else {
              const {
                data: sellerProfile
              } = await supabase.from("profiles").select("balance").eq("id", order.user_id).single();
              if (sellerProfile) {
                await supabase.from("profiles").update({
                  balance: parseFloat(String(sellerProfile.balance)) + actualCost
                }).eq("id", order.user_id);
              }
            }
            tradesCreated.push({
              token_id: token.id,
              buyer_id: userId,
              seller_id: order.user_id,
              price: oPrice,
              amount: actualFill,
              total: actualCost
            });
            totalCost += actualCost;
            remainingAmount -= actualFill;
            lastFilledPrice = oPrice;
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
          const currentHolding = holding?.amount || 0;
          const avgBuyPrice = holding?.buy_price ? (currentHolding * holding.buy_price + tokensReceived * lastFilledPrice) / (currentHolding + tokensReceived) : lastFilledPrice;
          await supabase.from("holdings").upsert({
            user_id: userId,
            token_id: token.id,
            amount: currentHolding + tokensReceived,
            buy_price: avgBuyPrice
          }, {
            onConflict: "user_id,token_id"
          });
          await supabase.from("trades").insert(tradesCreated);

          // Update token price
          await supabase.from("tokens").update({
            current_price: lastFilledPrice,
            market_cap: lastFilledPrice * parseFloat(String(token.total_supply)),
            volume_24h: parseFloat(String(token.volume_24h || 0)) + totalCost
          }).eq("id", token.id);
          toast.success(`Bought ${tokensReceived.toFixed(4)} ${token.symbol} @ avg $${(totalCost / (tokenAmount - remainingAmount)).toFixed(8)}`);
        } else {
          // MARKET SELL
          // CRITICAL FIX: Get FRESH holding from database, not from stale props
          const {
            data: freshHolding
          } = await supabase.from("holdings").select("amount").eq("user_id", userId).eq("token_id", token.id).single();
          const actualHolding = freshHolding ? parseFloat(String(freshHolding.amount)) : 0;
          if (actualHolding <= 0) {
            toast.error("No tokens to sell");
            setIsLoading(false);
            return;
          }

          // Cap tokenAmount at actual holding (fixes 100% sell bug)
          const actualTokenAmount = Math.min(tokenAmount, actualHolding);
          const {
            data: buyOrders
          } = await supabase.from("orders").select("*").eq("token_id", token.id).eq("side", "buy").eq("status", "open").order("price", {
            ascending: false
          }).order("created_at", {
            ascending: true
          }).limit(100);
          if (!buyOrders || buyOrders.length === 0) {
            toast.error("No buy orders available");
            setIsLoading(false);
            return;
          }
          let remainingAmount = actualTokenAmount; // FIXED: Use capped amount, not original tokenAmount
          let totalReceived = 0;
          let lastFilledPrice = 0;
          const tradesCreated: any[] = [];
          for (const order of buyOrders) {
            if (remainingAmount <= 0) break;
            const oPrice = parseFloat(String(order.price));
            const availableAmount = parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0));
            const fillAmount = Math.min(remainingAmount, availableAmount);
            const fillValue = fillAmount * oPrice;
            const newFilledAmount = parseFloat(String(order.filled_amount || 0)) + fillAmount;
            await supabase.from("orders").update({
              filled_amount: newFilledAmount,
              status: newFilledAmount >= parseFloat(String(order.amount)) ? "filled" : "partial"
            }).eq("id", order.id);

            // Add tokens to buyer
            const {
              data: buyerHolding
            } = await supabase.from("holdings").select("*").eq("user_id", order.user_id).eq("token_id", token.id).single();
            const buyerCurrentAmount = buyerHolding ? parseFloat(String(buyerHolding.amount)) : 0;
            await supabase.from("holdings").upsert({
              user_id: order.user_id,
              token_id: token.id,
              amount: buyerCurrentAmount + fillAmount,
              buy_price: oPrice
            }, {
              onConflict: "user_id,token_id"
            });
            tradesCreated.push({
              token_id: token.id,
              buyer_id: order.user_id,
              seller_id: userId,
              price: oPrice,
              amount: fillAmount,
              total: fillValue
            });
            totalReceived += fillValue;
            remainingAmount -= fillAmount;
            lastFilledPrice = oPrice;
          }
          if (tradesCreated.length === 0) {
            toast.error("Could not fill any orders");
            setIsLoading(false);
            return;
          }

          // FIXED ORDER: First remove tokens from seller, THEN add USD
          const soldAmount = actualTokenAmount - remainingAmount;
          const newHoldingAmount = actualHolding - soldAmount;
          if (newHoldingAmount > 0.00000001) {
            await supabase.from("holdings").update({
              amount: newHoldingAmount
            }).eq("user_id", userId).eq("token_id", token.id);
          } else {
            // IMPORTANT: holdings table has no DELETE policy for users.
            // So when selling 100%, we set amount=0 instead of deleting the row.
            await supabase.from("holdings").update({
              amount: 0
            }).eq("user_id", userId).eq("token_id", token.id);
          }

          // Now add USD to seller (no fee)
          await supabase.from("profiles").update({
            balance: balance + totalReceived
          }).eq("id", userId);
          await supabase.from("trades").insert(tradesCreated);
          await supabase.from("tokens").update({
            current_price: lastFilledPrice,
            market_cap: lastFilledPrice * parseFloat(String(token.total_supply)),
            volume_24h: parseFloat(String(token.volume_24h || 0)) + totalReceived
          }).eq("id", token.id);
          toast.success(`Sold ${soldAmount.toFixed(4)} ${token.symbol} @ avg $${(totalReceived / soldAmount).toFixed(8)}`);
        }
      } else {
        // LIMIT ORDER
        const total = orderPrice * tokenAmount;
        if (side === "buy" && total > balance) {
          toast.error("Insufficient balance");
          setIsLoading(false);
          return;
        }
        if (side === "sell") {
          // CRITICAL FIX: Get fresh holding for limit sell
          const {
            data: freshHolding
          } = await supabase.from("holdings").select("amount").eq("user_id", userId).eq("token_id", token.id).single();
          const currentHolding = freshHolding ? parseFloat(String(freshHolding.amount)) : 0;
          if (tokenAmount > currentHolding) {
            toast.error("Insufficient tokens");
            setIsLoading(false);
            return;
          }
        }

        // Deduct immediately
        if (side === "buy") {
          await supabase.from("profiles").update({
            balance: balance - total
          }).eq("id", userId);
        } else {
          // Get FRESH holding from database to prevent stale data issues
          const {
            data: freshHolding
          } = await supabase.from("holdings").select("amount").eq("user_id", userId).eq("token_id", token.id).single();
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
            await supabase.from("holdings").update({
              amount: newAmount
            }).eq("user_id", userId).eq("token_id", token.id);
          } else {
            // IMPORTANT: holdings table has no DELETE policy for users.
            // So when selling 100%, we set amount=0 instead of deleting the row.
            await supabase.from("holdings").update({
              amount: 0
            }).eq("user_id", userId).eq("token_id", token.id);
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
          is_bot: false
        });
        toast.success(`Limit ${side} order placed @ $${orderPrice.toFixed(8)}`);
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
      setSliderValue([0]);
    }
  };
  if (!token) {
    return <div className="h-full flex items-center justify-center text-muted-foreground p-4">
        Select a token to start trading
      </div>;
  }
  if (!userId) {
    return <div className="h-full flex flex-col items-center justify-center text-muted-foreground p-4 gap-3">
        <p>Login to start trading</p>
        <Button onClick={() => window.location.href = "/auth"} className="bg-primary hover:bg-primary/90">
          Login / Sign Up
        </Button>
      </div>;
  }
  const canSell = side === "sell" && (!holding || holding.amount === 0);
  const minBtc = 0.000001;
  const maxBtc = 1000000;
  return <div className="flex flex-col h-full bg-card">
      {/* Buy/Sell Tabs */}
      <div className="flex border-b border-border">
        <button onClick={() => setSide("buy")} className={`flex-1 py-3 text-sm font-semibold transition-colors ${side === "buy" ? "text-foreground bg-success/20 border-b-2 border-success" : "text-muted-foreground hover:text-foreground"}`}>
          Buy
        </button>
        <button onClick={() => setSide("sell")} className={`flex-1 py-3 text-sm font-semibold transition-colors ${side === "sell" ? "text-foreground bg-danger/20 border-b-2 border-danger" : "text-muted-foreground hover:text-foreground"}`}>
          Sell
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Order Type Selector */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setOrderType("limit")}
            className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors ${
              orderType === "limit"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary/50 text-muted-foreground hover:bg-secondary"
            }`}
          >
            Limit
          </button>
          <button
            onClick={() => setOrderType("market")}
            className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors ${
              orderType === "market"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary/50 text-muted-foreground hover:bg-secondary"
            }`}
          >
            Market
          </button>
          <button
            onClick={() => setOrderType("tp_sl")}
            className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors ${
              orderType === "tp_sl"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary/50 text-muted-foreground hover:bg-secondary"
            }`}
          >
            TP/SL
          </button>
        </div>

        {/* Price Input (Limit only) */}
        {orderType === "limit" && <div className="bg-secondary/30 rounded-lg p-3 py-0 px-0">
            <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
              <span>Price (USDT)</span>
            </div>
            <div className="flex items-center gap-2">
              {/* Minus button - always enabled */}
              <button 
                onClick={() => adjustPrice(-1)} 
                className="w-8 h-8 flex items-center justify-center rounded transition-all bg-secondary hover:bg-secondary/80 text-foreground"
              >
                <Minus className="w-4 h-4" />
              </button>
              <Input type="text" inputMode="decimal" value={price} onChange={e => {
            const val = e.target.value;
            if (/^\d*\.?\d{0,12}$/.test(val) || val === "") {
              setPrice(val);
            }
          }} className={`flex-1 h-10 text-center font-mono text-lg bg-transparent border-0 px-0 ${isPriceRisky ? "text-danger border-danger" : ""}`} />
              {/* Plus button - always enabled */}
              <button 
                onClick={() => adjustPrice(1)} 
                className="w-8 h-8 flex items-center justify-center rounded transition-all bg-secondary hover:bg-secondary/80 text-foreground"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>}

        {/* TP/SL Configuration Panel */}
        {orderType === "tp_sl" && (
          <div className="space-y-2">
            {/* Limit Price Input */}
            <div className="bg-secondary/30 rounded-lg p-2">
              <div className="text-xs text-muted-foreground mb-1 px-1">Limit Price (USDT)</div>
              <div className="flex items-center gap-1">
                <button 
                  onClick={() => adjustPrice(-1)} 
                  className="w-7 h-7 flex items-center justify-center rounded transition-all bg-secondary hover:bg-secondary/80 text-foreground"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <Input 
                  type="text" 
                  inputMode="decimal" 
                  value={price} 
                  onChange={e => {
                    const val = e.target.value;
                    if (/^\d*\.?\d{0,12}$/.test(val) || val === "") {
                      setPrice(val);
                    }
                  }} 
                  className={`flex-1 h-8 text-center font-mono text-sm bg-transparent border-0 px-0 ${isPriceRisky ? "text-danger border-danger" : ""}`} 
                />
                <button 
                  onClick={() => adjustPrice(1)} 
                  className="w-7 h-7 flex items-center justify-center rounded transition-all bg-secondary hover:bg-secondary/80 text-foreground"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* TP & SL Side by Side */}
            <div className="grid grid-cols-2 gap-2">
              {/* Take Profit */}
              <div className="bg-secondary/30 rounded-lg p-2">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-success"></div>
                    <span className="text-[10px] text-muted-foreground">TP</span>
                  </div>
                  <button
                    onClick={() => setTpEnabled(!tpEnabled)}
                    className={`w-7 h-4 rounded-full transition-colors flex items-center ${tpEnabled ? 'bg-success' : 'bg-muted'}`}
                  >
                    <div className={`w-2.5 h-2.5 rounded-full bg-white shadow-sm transition-transform ${tpEnabled ? 'translate-x-[14px]' : 'translate-x-0.5'}`}></div>
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button 
                    onClick={() => {
                      const val = parseFloat(tpPrice || "0");
                      const step = val > 1000 ? 1 : val > 1 ? 0.01 : 0.0001;
                      setTpPrice(Math.max(0, val - step).toFixed(val > 1000 ? 2 : 6));
                    }}
                    disabled={!tpEnabled}
                    className="w-6 h-6 flex items-center justify-center rounded transition-all bg-secondary hover:bg-secondary/80 text-foreground disabled:opacity-40"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <Input 
                    type="text" 
                    inputMode="decimal"
                    value={tpPrice}
                    onChange={e => {
                      const val = e.target.value;
                      if (/^\d*\.?\d{0,8}$/.test(val) || val === "") setTpPrice(val);
                    }}
                    onFocus={() => setActiveTPSLInput('tp')}
                    onClick={() => setActiveTPSLInput('tp')}
                    disabled={!tpEnabled}
                    placeholder="0.00"
                    className={`flex-1 h-7 text-center font-mono text-xs bg-transparent border-0 px-0 disabled:opacity-40 ${tpEnabled ? 'text-success' : ''} ${activeTPSLInput === 'tp' ? 'ring-1 ring-success rounded' : ''}`}
                  />
                  <button 
                    onClick={() => {
                      const val = parseFloat(tpPrice || "0");
                      const step = val > 1000 ? 1 : val > 1 ? 0.01 : 0.0001;
                      setTpPrice((val + step).toFixed(val > 1000 ? 2 : 6));
                    }}
                    disabled={!tpEnabled}
                    className="w-6 h-6 flex items-center justify-center rounded transition-all bg-secondary hover:bg-secondary/80 text-foreground disabled:opacity-40"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                {tpEnabled && (
                  <div className="flex gap-0.5 mt-1">
                    {[2, 5, 10].map(pct => (
                      <button
                        key={pct}
                        onClick={() => {
                          const mp = parseFloat(token?.current_price || "0");
                          const newTp = side === "buy" ? mp * (1 + pct/100) : mp * (1 - pct/100);
                          setTpPrice(newTp > 1000 ? newTp.toFixed(2) : newTp.toFixed(6));
                        }}
                        className="flex-1 py-1 text-[10px] bg-success/15 hover:bg-success/25 rounded text-success font-medium transition-colors"
                      >
                        {side === "buy" ? '+' : '-'}{pct}%
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Stop Loss */}
              <div className="bg-secondary/30 rounded-lg p-2">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-danger"></div>
                    <span className="text-[10px] text-muted-foreground">SL</span>
                  </div>
                  <button
                    onClick={() => setSlEnabled(!slEnabled)}
                    className={`w-7 h-4 rounded-full transition-colors flex items-center ${slEnabled ? 'bg-danger' : 'bg-muted'}`}
                  >
                    <div className={`w-2.5 h-2.5 rounded-full bg-white shadow-sm transition-transform ${slEnabled ? 'translate-x-[14px]' : 'translate-x-0.5'}`}></div>
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button 
                    onClick={() => {
                      const val = parseFloat(slPrice || "0");
                      const step = val > 1000 ? 1 : val > 1 ? 0.01 : 0.0001;
                      setSlPrice(Math.max(0, val - step).toFixed(val > 1000 ? 2 : 6));
                    }}
                    disabled={!slEnabled}
                    className="w-6 h-6 flex items-center justify-center rounded transition-all bg-secondary hover:bg-secondary/80 text-foreground disabled:opacity-40"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <Input 
                    type="text" 
                    inputMode="decimal"
                    value={slPrice}
                    onChange={e => {
                      const val = e.target.value;
                      if (/^\d*\.?\d{0,8}$/.test(val) || val === "") setSlPrice(val);
                    }}
                    onFocus={() => setActiveTPSLInput('sl')}
                    onClick={() => setActiveTPSLInput('sl')}
                    disabled={!slEnabled}
                    placeholder="0.00"
                    className={`flex-1 h-7 text-center font-mono text-xs bg-transparent border-0 px-0 disabled:opacity-40 ${slEnabled ? 'text-danger' : ''} ${activeTPSLInput === 'sl' ? 'ring-1 ring-danger rounded' : ''}`}
                  />
                  <button 
                    onClick={() => {
                      const val = parseFloat(slPrice || "0");
                      const step = val > 1000 ? 1 : val > 1 ? 0.01 : 0.0001;
                      setSlPrice((val + step).toFixed(val > 1000 ? 2 : 6));
                    }}
                    disabled={!slEnabled}
                    className="w-6 h-6 flex items-center justify-center rounded transition-all bg-secondary hover:bg-secondary/80 text-foreground disabled:opacity-40"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                {slEnabled && (
                  <div className="flex gap-0.5 mt-1">
                    {[2, 5, 10].map(pct => (
                      <button
                        key={pct}
                        onClick={() => {
                          const mp = parseFloat(token?.current_price || "0");
                          const newSl = side === "buy" ? mp * (1 - pct/100) : mp * (1 + pct/100);
                          setSlPrice(newSl > 1000 ? newSl.toFixed(2) : newSl.toFixed(6));
                        }}
                        className="flex-1 py-1 text-[10px] bg-danger/15 hover:bg-danger/25 rounded text-danger font-medium transition-colors"
                      >
                        {side === "buy" ? '-' : '+'}{pct}%
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Amount Input */}
        <div className="bg-secondary/30 rounded-lg p-3 py-0 px-0">
          <div className="text-xs text-muted-foreground mb-1">Amount ({token.symbol})</div>
          <div className="flex items-center gap-2">
            <button onClick={() => adjustAmount(-1)} className="w-8 h-8 flex items-center justify-center bg-secondary rounded hover:bg-secondary/80">
              <Minus className="w-4 h-4" />
            </button>
            <Input type="text" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" className="flex-1 h-10 text-center font-mono text-lg bg-transparent border-0 mx-0 py-0 px-0" />
            <button onClick={() => adjustAmount(1)} className="w-8 h-8 flex items-center justify-center bg-secondary rounded hover:bg-secondary/80">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          
        </div>

        {/* Percentage Slider */}
        <div className="space-y-2">
          <Slider value={sliderValue} onValueChange={handleSliderChange} max={100} step={1} showValue className="w-full" />
          <div className="flex justify-between">
            {[1, 25, 50, 75, 100].map(percent => <button key={percent} onClick={() => handleSliderChange([percent])} className={`px-2 py-1 text-xs rounded ${sliderValue[0] === percent ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {percent}%
              </button>)}
          </div>
        </div>

        {/* Total */}
        <div className="bg-secondary/30 p-3 rounded-md px-0 py-0">
          <div className="text-xs text-muted-foreground mb-1">Total (USDT)</div>
          <div className="flex items-center justify-center">
            <span className="text-muted-foreground mr-1">$</span>
            <Input 
              type="text" 
              inputMode="decimal" 
              value={totalUsd > 0 ? totalUsd.toFixed(2) : ""} 
              onChange={e => handleTotalChange(e.target.value)} 
              placeholder="0.00" 
              className={`flex-1 h-10 text-center font-mono text-lg bg-transparent border-0 px-0 ${exceedsBalance ? "text-danger" : ""}`} 
            />
          </div>
        </div>

        {/* Balance Info */}
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Balance</span>
          <div className="flex items-center gap-1">
            <span className="font-medium">
              {side === "buy" ? `${formatNumber(balance, 2)} USDT` : `${formatNumber(holding?.amount || 0, 4)} ${token.symbol}`}
            </span>
            <span className="text-success text-lg">+</span>
          </div>
        </div>

        {/* Trade Button */}
        <Button onClick={handleTrade} disabled={canSell || isLoading} className={`w-full h-12 text-base font-semibold rounded-full ${side === "buy" ? "bg-[#00B4D8] hover:bg-[#00B4D8]/90" : "bg-danger hover:bg-danger/90"}`}>
          {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : canSell ? "No tokens to sell" : `${side === "buy" ? "BUY" : "SELL"} ${token.symbol}`}
        </Button>
      </div>
    </div>;
};