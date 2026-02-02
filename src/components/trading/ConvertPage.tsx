import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatNumber } from "@/lib/formatNumber";
import { ArrowLeft, RefreshCw, ArrowDown, ChevronDown, Info } from "lucide-react";
import { toast } from "sonner";

interface ConvertPageProps {
  userId: string;
  balance: number;
  onClose: () => void;
  onSuccess?: () => void;
}

interface Token {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
}

interface Holding {
  token_id: string;
  amount: number;
  tokens: Token;
}

const CONVERSION_FEE_PERCENT = 0.005; // 0.5% fee

export const ConvertPage = ({ userId, balance, onClose, onSuccess }: ConvertPageProps) => {
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [tokens, setTokens] = useState<Token[]>([]);
  const [fromType, setFromType] = useState<"usd" | "token">("usd");
  const [fromToken, setFromToken] = useState<Holding | null>(null);
  const [toToken, setToToken] = useState<Token | null>(null);
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [showFromPicker, setShowFromPicker] = useState(false);
  const [showToPicker, setShowToPicker] = useState(false);

  useEffect(() => {
    loadData();
  }, [userId]);

  const loadData = async () => {
    // Load user holdings
    const { data: holdingsData } = await supabase
      .from("holdings")
      .select("token_id, amount, tokens(*)")
      .eq("user_id", userId)
      .gt("amount", 0);
    
    if (holdingsData) {
      setHoldings(holdingsData as unknown as Holding[]);
    }

    // Load all tokens (active or listed)
    const { data: tokensData } = await supabase
      .from("tokens")
      .select("id, symbol, name, current_price")
      .in("status", ["active", "listed"])
      .gt("current_price", 0);
    
    if (tokensData) {
      setTokens(tokensData as Token[]);
      if (tokensData.length > 0 && !toToken) {
        setToToken(tokensData[0]);
      }
    }
  };

  const convertAmount = parseFloat(amount) || 0;
  const fee = convertAmount * CONVERSION_FEE_PERCENT;
  const amountAfterFee = convertAmount - fee;
  
  const outputAmount = fromType === "usd" && toToken
    ? amountAfterFee / parseFloat(String(toToken.current_price))
    : fromToken
      ? amountAfterFee * parseFloat(String(fromToken.tokens.current_price))
      : 0;

  const handleConvert = async () => {
    if (!convertAmount || convertAmount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    if (!toToken && fromType === "usd") {
      toast.error("Select a token to convert to");
      return;
    }

    setLoading(true);
    try {
      if (fromType === "usd") {
        // USD to Token conversion
        if (convertAmount > balance) {
          toast.error("Insufficient balance");
          setLoading(false);
          return;
        }

        const tokenPrice = parseFloat(String(toToken!.current_price));
        const tokenAmount = amountAfterFee / tokenPrice;

        // Deduct USD
        await supabase
          .from("profiles")
          .update({ balance: balance - convertAmount })
          .eq("id", userId);

        // Add tokens
        const { data: existingHolding } = await supabase
          .from("holdings")
          .select("*")
          .eq("user_id", userId)
          .eq("token_id", toToken!.id)
          .maybeSingle();

        if (existingHolding) {
          const currentAmount = parseFloat(String(existingHolding.amount));
          const currentBuyPrice = parseFloat(String(existingHolding.buy_price || 0));
          const newAmount = currentAmount + tokenAmount;
          const avgPrice = (currentAmount * currentBuyPrice + tokenAmount * tokenPrice) / newAmount;
          
          await supabase
            .from("holdings")
            .update({ 
              amount: newAmount,
              buy_price: avgPrice
            })
            .eq("id", existingHolding.id);
        } else {
          await supabase
            .from("holdings")
            .insert({
              user_id: userId,
              token_id: toToken!.id,
              amount: tokenAmount,
              buy_price: tokenPrice
            });
        }

        // Record trade
        await supabase
          .from("trades")
          .insert({
            token_id: toToken!.id,
            buyer_id: userId,
            seller_id: null,
            price: tokenPrice,
            amount: tokenAmount,
            total: convertAmount
          });

        toast.success(`Converted $${formatNumber(convertAmount, 2)} to ${formatNumber(tokenAmount, 4)} ${toToken!.symbol} (0.5% fee applied)`);
      } else {
        // Token to USD conversion
        if (!fromToken) {
          toast.error("Select a token to convert from");
          setLoading(false);
          return;
        }

        if (convertAmount > fromToken.amount) {
          toast.error("Insufficient token balance");
          setLoading(false);
          return;
        }

        const tokenPrice = parseFloat(String(fromToken.tokens.current_price));
        const grossUsdAmount = convertAmount * tokenPrice;
        const feeAmount = grossUsdAmount * CONVERSION_FEE_PERCENT;
        const netUsdAmount = grossUsdAmount - feeAmount;

        // Deduct tokens
        const newTokenAmount = fromToken.amount - convertAmount;
        if (newTokenAmount < 0.00000001) {
          await supabase
            .from("holdings")
            .delete()
            .eq("user_id", userId)
            .eq("token_id", fromToken.token_id);
        } else {
          await supabase
            .from("holdings")
            .update({ amount: newTokenAmount })
            .eq("user_id", userId)
            .eq("token_id", fromToken.token_id);
        }

        // Add USD
        await supabase
          .from("profiles")
          .update({ balance: balance + netUsdAmount })
          .eq("id", userId);

        // Record trade
        await supabase
          .from("trades")
          .insert({
            token_id: fromToken.token_id,
            buyer_id: null,
            seller_id: userId,
            price: tokenPrice,
            amount: convertAmount,
            total: grossUsdAmount
          });

        toast.success(`Converted ${formatNumber(convertAmount, 4)} ${fromToken.tokens.symbol} to $${formatNumber(netUsdAmount, 2)} (0.5% fee applied)`);
      }

      setAmount("");
      onClose();
      onSuccess?.();
    } catch (error) {
      toast.error("Conversion failed");
    }
    setLoading(false);
  };

  const handleMaxAmount = () => {
    if (fromType === "usd") {
      setAmount(String(Math.floor(balance * 100) / 100));
    } else if (fromToken) {
      setAmount(String(Math.floor(fromToken.amount * 10000) / 10000));
    }
  };

  return (
    <div className="fixed inset-0 bg-background z-50 flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b border-border">
        <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted/50">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <RefreshCw className="w-5 h-5 text-primary" />
          <h1 className="text-xl font-bold">Convert Assets</h1>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-5 pb-24">
          {/* From Section */}
          <div className="p-5 rounded-2xl bg-card border border-border">
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm text-muted-foreground">From</span>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  Balance: {fromType === "usd" 
                    ? `$${formatNumber(balance, 2)}` 
                    : fromToken 
                      ? `${formatNumber(fromToken.amount, 4)} ${fromToken.tokens.symbol}`
                      : "Select token"}
                </span>
                <button onClick={handleMaxAmount} className="text-xs text-primary font-medium">
                  MAX
                </button>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={() => setShowFromPicker(!showFromPicker)}
                className="flex items-center gap-2 px-4 py-3 rounded-xl bg-muted/50 border border-border shrink-0"
              >
                {fromType === "usd" ? (
                  <span className="font-semibold text-lg">USD</span>
                ) : fromToken ? (
                  <span className="font-semibold text-lg">{fromToken.tokens.symbol}</span>
                ) : (
                  <span className="text-muted-foreground">Select</span>
                )}
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              </button>

              <Input
                type="number"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="flex-1 text-2xl font-bold h-14 bg-transparent border-0 text-right focus-visible:ring-0 px-0"
              />
            </div>

            {/* From Picker */}
            {showFromPicker && (
              <div className="mt-4 border-t border-border pt-4 space-y-2">
                <button
                  onClick={() => { setFromType("usd"); setFromToken(null); setShowFromPicker(false); }}
                  className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-muted/50 transition-colors"
                >
                  <span className="font-medium">USD</span>
                  <span className="text-sm text-muted-foreground">${formatNumber(balance, 2)}</span>
                </button>
                {holdings.map((h) => (
                  <button
                    key={h.token_id}
                    onClick={() => { setFromType("token"); setFromToken(h); setShowFromPicker(false); }}
                    className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-muted/50 transition-colors"
                  >
                    <span className="font-medium">{h.tokens.symbol}</span>
                    <span className="text-sm text-muted-foreground">{formatNumber(h.amount, 4)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Arrow */}
          <div className="flex justify-center">
            <div className="p-3 rounded-full bg-card border border-border">
              <ArrowDown className="w-6 h-6 text-muted-foreground" />
            </div>
          </div>

          {/* To Section */}
          <div className="p-5 rounded-2xl bg-card border border-border">
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm text-muted-foreground">To</span>
              <span className="text-xs text-muted-foreground">
                Rate: {toToken && fromType === "usd" 
                  ? `$${formatNumber(parseFloat(String(toToken.current_price)), 4)}` 
                  : fromToken 
                    ? `$${formatNumber(parseFloat(String(fromToken.tokens.current_price)), 4)}`
                    : "-"}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={() => setShowToPicker(!showToPicker)}
                className="flex items-center gap-2 px-4 py-3 rounded-xl bg-muted/50 border border-border shrink-0"
              >
                {fromType === "token" ? (
                  <span className="font-semibold text-lg">USD</span>
                ) : toToken ? (
                  <span className="font-semibold text-lg">{toToken.symbol}</span>
                ) : (
                  <span className="text-muted-foreground">Select</span>
                )}
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              </button>

              <div className="flex-1 text-2xl font-bold text-right text-muted-foreground">
                {fromType === "usd"
                  ? formatNumber(outputAmount, 4)
                  : `$${formatNumber(outputAmount, 2)}`}
              </div>
            </div>

            {/* To Picker (only for USD to token) */}
            {showToPicker && fromType === "usd" && (
              <div className="mt-4 border-t border-border pt-4 space-y-2 max-h-48 overflow-y-auto">
                {tokens.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => { setToToken(t); setShowToPicker(false); }}
                    className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-muted/50 transition-colors"
                  >
                    <span className="font-medium">{t.symbol}</span>
                    <span className="text-sm text-muted-foreground">${formatNumber(parseFloat(String(t.current_price)), 4)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Fee Info */}
          {convertAmount > 0 && (
            <div className="flex items-center justify-between p-4 rounded-xl bg-muted/30 border border-border">
              <span className="text-sm text-muted-foreground flex items-center gap-2">
                <Info className="w-4 h-4" />
                Conversion Fee (0.5%)
              </span>
              <span className="text-sm font-medium text-danger">
                {fromType === "usd" 
                  ? `-$${formatNumber(fee, 2)}`
                  : `-${formatNumber(fee, 4)} ${fromToken?.tokens.symbol || ""}`
                }
              </span>
            </div>
          )}

          {/* Convert Button */}
          <Button
            onClick={handleConvert}
            disabled={loading || !amount || convertAmount <= 0}
            className="w-full h-14 text-base font-semibold"
          >
            {loading ? "Converting..." : "Convert"}
          </Button>
        </div>
      </ScrollArea>
    </div>
  );
};
