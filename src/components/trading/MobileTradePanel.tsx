import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Loader2, Plus, Minus } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Slider } from "@/components/ui/slider";
import { useAtomicTrade } from "@/hooks/useAtomicTrade";
import type { TokenListItem, ProcessedHolding, OrderbookPriceClickEventDetail } from "@/types/trading";
import { LoginPromptBanner } from "./LoginPromptBanner";

interface MobileTradePanelProps {
  token: TokenListItem | null;
  userId: string;
  balance: number;
  holding: ProcessedHolding | null;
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
  const lastOrderTime = useRef<number>(0);
  
  // TP/SL specific states
  const [tpPrice, setTpPrice] = useState("");
  const [slPrice, setSlPrice] = useState("");
  const [activeTPSLInput, setActiveTPSLInput] = useState<'tp' | 'sl' | null>(null);

  // Local state for total USD input
  const [totalInputValue, setTotalInputValue] = useState<string>("");
  const [isEditingTotal, setIsEditingTotal] = useState(false);

  const { executeTrade, isLoading } = useAtomicTrade();

  // Set initial price from market
  useEffect(() => {
    if (token?.current_price && !price) {
      const tokenPrice = Number(token.current_price);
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

  // Listen for orderbook price clicks
  useEffect(() => {
    const handlePriceClick = (e: CustomEvent<OrderbookPriceClickEventDetail>) => {
      const clickedPrice = e.detail as unknown as number;
      const formatted = formatPriceByRange(clickedPrice);
      
      if (activeTPSLInput === 'tp' && orderType === 'tp_sl') {
        setTpPrice(formatted);
        setActiveTPSLInput(null);
      } else if (activeTPSLInput === 'sl' && orderType === 'tp_sl') {
        setSlPrice(formatted);
        setActiveTPSLInput(null);
      } else {
        setPrice(formatted);
        if (orderType === "market") {
          setOrderType("limit");
        }
      }
    };
    window.addEventListener("orderbook-price-click", handlePriceClick as EventListener);
    return () => window.removeEventListener("orderbook-price-click", handlePriceClick as EventListener);
  }, [orderType, activeTPSLInput]);

  // Calculate amount from slider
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

  // Calculate total USD
  const totalUsd = (() => {
    const tokenPrice = orderType === "market" ? Number(token?.current_price || 0) : parseFloat(price || "0");
    const tokenAmount = parseFloat(amount || "0");
    return tokenPrice * tokenAmount;
  })();

  // Check if exceeds balance
  const exceedsBalance = side === "buy" ? totalUsd > balance : parseFloat(amount || "0") > (holding?.amount || 0);

  // Check if limit price is risky
  const marketPrice = Number(token?.current_price || token?.market_price || 0);
  const limitPrice = parseFloat(price || "0");
  const priceDeviation = marketPrice > 0 && limitPrice > 0 
    ? ((limitPrice - marketPrice) / marketPrice) * 100 
    : 0;
  
  const isPriceRisky = orderType === "limit" && limitPrice > 0 && marketPrice > 0 && (
    (side === "buy" && priceDeviation > 5) ||
    (side === "sell" && priceDeviation < -5)
  );

  // Handle total USD input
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
  
  // Sync total input when not actively editing
  useEffect(() => {
    if (!isEditingTotal && totalUsd > 0) {
      setTotalInputValue(totalUsd.toFixed(2));
    } else if (!isEditingTotal && totalUsd === 0) {
      setTotalInputValue("");
    }
  }, [totalUsd, isEditingTotal]);

  // Adjust price with smart decimals
  const adjustPrice = (delta: number) => {
    const current = parseFloat(price || "0");
    const step = current * 0.001;
    let newPrice = current + (delta > 0 ? step : -step);
    newPrice = Math.max(0.00000001, newPrice);
    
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
    
    const effectiveOrderType = orderType === "tp_sl" ? "limit" : orderType;
    const orderPrice = effectiveOrderType === "market" 
      ? Number(token.current_price) 
      : parseFloat(price);

    if (effectiveOrderType === "limit" && (!price || orderPrice <= 0)) {
      toast.error("Please enter a valid price");
      return;
    }
    
    if (isPriceRisky) {
      toast.error(side === 'buy' ? "Price too high - reduce to within 5% of market" : "Price too low - increase to within 5% of market");
      return;
    }

    lastOrderTime.current = now;

    // Execute trade using atomic matching
    const result = await executeTrade({
      tokenId: token.id,
      userId,
      side,
      orderType: effectiveOrderType,
      price: orderPrice,
      amount: tokenAmount,
      tokenSymbol: token.symbol,
    });

    if (result.success) {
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
    return (
      <div className="h-full flex flex-col items-center justify-center p-4 gap-4">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">Login to start trading</p>
          <LoginPromptBanner variant="full" className="mx-0" />
        </div>
      </div>
    );
  }

  const canSell = side === "sell" && (!holding || holding.amount === 0);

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
            <div className="text-sm font-medium text-foreground mb-1.5 px-1">Limit Price (USDT)</div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const currentPrice = parseFloat(price) || parseFloat(String(token?.current_price || 0));
                  const step = currentPrice * 0.001;
                  const newPrice = Math.max(0.00000001, currentPrice - step);
                  setPrice(newPrice.toFixed(8).replace(/\.?0+$/, ''));
                }}
                className="w-10 h-12 flex items-center justify-center bg-secondary hover:bg-secondary/80 rounded-lg transition-colors shrink-0"
              >
                <Minus className="w-4 h-4" />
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
                className={`flex-1 h-12 text-center font-mono text-lg bg-secondary/50 border-0 rounded-lg ${isPriceRisky ? "text-danger border-danger" : ""}`} 
              />
              <button
                type="button"
                onClick={() => {
                  const currentPrice = parseFloat(price) || parseFloat(String(token?.current_price || 0));
                  const step = currentPrice * 0.001;
                  const newPrice = currentPrice + step;
                  setPrice(newPrice.toFixed(8).replace(/\.?0+$/, ''));
                }}
                className="w-10 h-12 flex items-center justify-center bg-secondary hover:bg-secondary/80 rounded-lg transition-colors shrink-0"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* TP & SL Side by Side */}
          <div className="grid grid-cols-2 gap-2">
            {/* Take Profit */}
            <div className="bg-secondary/30 rounded-lg p-2">
              <div className="text-[10px] font-medium text-success mb-1">Take Profit</div>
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
                placeholder="0.00"
                className={`w-full h-9 text-center font-mono text-sm bg-secondary/50 border-0 rounded text-success ${activeTPSLInput === 'tp' ? 'ring-2 ring-success' : ''}`}
              />
              <div className="flex gap-1 mt-1.5">
                {[2, 5, 10].map(pct => (
                  <button
                    key={pct}
                    onClick={() => {
                      const mp = Number(token?.current_price || 0);
                      const newTp = side === "buy" ? mp * (1 + pct/100) : mp * (1 - pct/100);
                      setTpPrice(newTp > 1000 ? newTp.toFixed(2) : newTp.toFixed(6));
                    }}
                    className="flex-1 py-1 text-[10px] bg-success/20 hover:bg-success/30 rounded text-success font-medium transition-colors"
                  >
                    {side === "buy" ? '+' : '-'}{pct}%
                  </button>
                ))}
              </div>
            </div>

            {/* Stop Loss */}
            <div className="bg-secondary/30 rounded-lg p-2">
              <div className="text-[10px] font-medium text-danger mb-1">Stop Loss</div>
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
                placeholder="0.00"
                className={`w-full h-9 text-center font-mono text-sm bg-secondary/50 border-0 rounded text-danger ${activeTPSLInput === 'sl' ? 'ring-2 ring-danger' : ''}`}
              />
              <div className="flex gap-1 mt-1.5">
                {[2, 5, 10].map(pct => (
                  <button
                    key={pct}
                    onClick={() => {
                      const mp = Number(token?.current_price || 0);
                      const newSl = side === "buy" ? mp * (1 - pct/100) : mp * (1 + pct/100);
                      setSlPrice(newSl > 1000 ? newSl.toFixed(2) : newSl.toFixed(6));
                    }}
                    className="flex-1 py-1 text-[10px] bg-danger/20 hover:bg-danger/30 rounded text-danger font-medium transition-colors"
                  >
                    {side === "buy" ? '-' : '+'}{pct}%
                  </button>
                ))}
              </div>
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
            value={totalInputValue} 
            onChange={e => handleTotalChange(e.target.value)} 
            onFocus={() => setIsEditingTotal(true)}
            onBlur={() => setIsEditingTotal(false)}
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
      {!userId ? (
        <Button 
          onClick={() => window.location.href = '/auth'} 
          className="w-full h-12 text-base font-semibold rounded-full bg-primary hover:bg-primary/90"
        >
          Login to Trade
        </Button>
      ) : (
        <Button onClick={handleTrade} disabled={canSell || isLoading} className={`w-full h-12 text-base font-semibold rounded-full ${side === "buy" ? "bg-[#00B4D8] hover:bg-[#00B4D8]/90" : "bg-danger hover:bg-danger/90"}`}>
          {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : canSell ? "No tokens to sell" : `${side === "buy" ? "BUY" : "SELL"} ${token.symbol}`}
        </Button>
      )}
    </div>
  </div>;
};
