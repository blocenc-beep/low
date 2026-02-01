import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { X, Loader2, AlertTriangle } from "lucide-react";
import { 
  validateLimitOrderPrice, 
  PRICE_SAFETY_CONFIG 
} from "@/lib/priceValidation";
import { useAtomicTrade } from "@/hooks/useAtomicTrade";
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
  const [priceWarning, setPriceWarning] = useState<string | null>(null);
  const lastOrderTime = useRef<number>(0);
  
  const { executeTrade, isLoading } = useAtomicTrade();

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

  // Handle percentage buttons
  const handlePercentage = async (percent: number) => {
    if (side === "buy") {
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
      // SELL - get FRESH holding from database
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

    const orderPrice = orderType === "market" 
      ? parseFloat(String(token.current_price)) 
      : parseFloat(price);

    if (orderType === "limit" && (!price || orderPrice <= 0)) {
      toast.error("Please enter a valid price");
      return;
    }

    // Price band validation for limit orders
    if (orderType === "limit") {
      const marketPrice = parseFloat(String(token.current_price));
      
      if (marketPrice > 0) {
        const validation = validateLimitOrderPrice(orderPrice, marketPrice, side);
        
        if (!validation.isValid) {
          toast.error(validation.error || "Order price too far from market price");
          return;
        }
      }
    }

    lastOrderTime.current = now;

    // Execute trade using atomic matching
    const result = await executeTrade({
      tokenId: token.id,
      userId,
      side,
      orderType,
      price: orderPrice,
      amount: tokenAmount,
      tokenSymbol: token.symbol,
    });

    if (result.success) {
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

      {orderType === "limit" && (
        <div className="mb-4">
          <label className="text-xs text-muted-foreground mb-1 block">Price (USD)</label>
          <div className="relative">
            <Input
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0.00000000"
              className={`bg-secondary border-border pr-8 ${priceWarning ? 'border-danger text-danger' : ''}`}
              step="0.00000001"
            />
            {price && (
              <button
                onClick={clearPrice}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mb-4">
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs text-muted-foreground">Amount</label>
          <button
            onClick={() => setInputMode(inputMode === "token" ? "usd" : "token")}
            className="text-xs text-primary hover:underline"
          >
            {inputMode === "token" ? "Switch to USD" : "Switch to Token"}
          </button>
        </div>
        <Input
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={inputMode === "token" ? "0.00000000" : "0.00"}
          className="bg-secondary border-border"
          step={inputMode === "token" ? "0.00000001" : "0.01"}
        />
        <div className="text-xs text-muted-foreground mt-1">
          {inputMode === "token" ? (
            <>
              ≈ ${((parseFloat(amount) || 0) * parseFloat(String(token?.current_price || 0))).toFixed(2)} USD
            </>
          ) : (
            <>
              ≈ {((parseFloat(amount) || 0) / parseFloat(String(token?.current_price || 1))).toFixed(8)} {token?.symbol}
            </>
          )}
        </div>
      </div>

      <div className="flex gap-2 mb-4">
        {[1, 25, 50, 100].map((percent) => (
          <button
            key={percent}
            onClick={() => handlePercentage(percent)}
            className="flex-1 py-1 text-xs bg-secondary rounded hover:bg-secondary/80 transition-colors"
          >
            {percent}%
          </button>
        ))}
      </div>

      <div className="text-xs text-muted-foreground mb-4">
        {side === "buy" ? (
          <span>Available: ${balance.toFixed(2)}</span>
        ) : (
          <span>Available: {holding ? parseFloat(String(holding.amount)).toFixed(8) : "0.00000000"} {token?.symbol}</span>
        )}
      </div>

      <Button
        onClick={handleTrade}
        disabled={isLoading || canSell || !amount}
        className={`w-full ${
          side === "buy" ? "bg-success hover:bg-success/90" : "bg-danger hover:bg-danger/90"
        } text-white font-medium`}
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
  );
};
