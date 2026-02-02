import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { RefreshCw, ArrowDown, ChevronDown, Info } from "lucide-react";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";

interface ConvertModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  balance: number;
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

export const ConvertModal = ({ open, setOpen, userId, balance, onSuccess }: ConvertModalProps) => {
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
    if (open && userId) {
      loadData();
    }
  }, [open, userId]);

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
      setOpen(false);
      onSuccess?.();
    } catch (error) {
      toast.error("Conversion failed");
    }
    setLoading(false);
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" className="h-[85vh] rounded-t-3xl px-6 pt-0 pb-6 bg-background border-border">
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-4">
          <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
        </div>

        <SheetHeader className="text-left mb-6">
          <SheetTitle className="flex items-center gap-2 text-xl">
            <RefreshCw className="w-5 h-5 text-primary" />
            Convert Assets
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-4">
          {/* From Section */}
          <div className="p-4 rounded-xl bg-card border border-border">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-muted-foreground">From</span>
              <span className="text-xs text-muted-foreground">
                Balance: {fromType === "usd" 
                  ? `$${formatNumber(balance, 2)}` 
                  : fromToken 
                    ? `${formatNumber(fromToken.amount, 4)} ${fromToken.tokens.symbol}`
                    : "Select token"}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowFromPicker(!showFromPicker)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/50 border border-border"
              >
                {fromType === "usd" ? (
                  <span className="font-semibold">USD</span>
                ) : fromToken ? (
                  <span className="font-semibold">{fromToken.tokens.symbol}</span>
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
                className="flex-1 text-xl font-bold h-12 bg-transparent border-0 text-right focus-visible:ring-0"
              />
            </div>

            {/* From Picker */}
            {showFromPicker && (
              <ScrollArea className="mt-3 max-h-32 border-t border-border pt-2">
                <button
                  onClick={() => { setFromType("usd"); setFromToken(null); setShowFromPicker(false); }}
                  className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-muted/50"
                >
                  <span className="font-medium">USD</span>
                  <span className="text-sm text-muted-foreground">${formatNumber(balance, 2)}</span>
                </button>
                {holdings.map((h) => (
                  <button
                    key={h.token_id}
                    onClick={() => { setFromType("token"); setFromToken(h); setShowFromPicker(false); }}
                    className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-muted/50"
                  >
                    <span className="font-medium">{h.tokens.symbol}</span>
                    <span className="text-sm text-muted-foreground">{formatNumber(h.amount, 4)}</span>
                  </button>
                ))}
              </ScrollArea>
            )}
          </div>

          {/* Arrow */}
          <div className="flex justify-center">
            <div className="p-2 rounded-full bg-card border border-border">
              <ArrowDown className="w-5 h-5 text-muted-foreground" />
            </div>
          </div>

          {/* To Section */}
          <div className="p-4 rounded-xl bg-card border border-border">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-muted-foreground">To</span>
              <span className="text-xs text-muted-foreground">
                Rate: {toToken && fromType === "usd" 
                  ? `$${formatNumber(parseFloat(String(toToken.current_price)), 4)}` 
                  : fromToken 
                    ? `$${formatNumber(parseFloat(String(fromToken.tokens.current_price)), 4)}`
                    : "-"}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowToPicker(!showToPicker)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/50 border border-border"
              >
                {fromType === "token" ? (
                  <span className="font-semibold">USD</span>
                ) : toToken ? (
                  <span className="font-semibold">{toToken.symbol}</span>
                ) : (
                  <span className="text-muted-foreground">Select</span>
                )}
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              </button>

              <div className="flex-1 text-xl font-bold text-right text-muted-foreground">
                {fromType === "usd"
                  ? formatNumber(outputAmount, 4)
                  : `$${formatNumber(outputAmount, 2)}`}
              </div>
            </div>

            {/* To Picker (only for USD to token) */}
            {showToPicker && fromType === "usd" && (
              <ScrollArea className="mt-3 max-h-32 border-t border-border pt-2">
                {tokens.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => { setToToken(t); setShowToPicker(false); }}
                    className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-muted/50"
                  >
                    <span className="font-medium">{t.symbol}</span>
                    <span className="text-sm text-muted-foreground">${formatNumber(parseFloat(String(t.current_price)), 4)}</span>
                  </button>
                ))}
              </ScrollArea>
            )}
          </div>

          {/* Fee Info */}
          {convertAmount > 0 && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30 border border-border">
              <span className="text-sm text-muted-foreground flex items-center gap-1">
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
            className="w-full h-12 text-base font-semibold mt-4"
          >
            {loading ? "Converting..." : "Convert"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
};
