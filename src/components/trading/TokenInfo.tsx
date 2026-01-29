import { useEffect, useRef, useState } from "react";
import { Info, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const TokenInfo = ({ 
  token: initialToken, 
  holding, 
  isOwner 
}: { 
  token: any; 
  holding?: any; 
  isOwner?: boolean;
}) => {
  const [token, setToken] = useState(initialToken);
  const [liquidity, setLiquidity] = useState(0);
  const [showOwnerPanel, setShowOwnerPanel] = useState(false);
  const [sellAmount, setSellAmount] = useState("");
  const [sellPrice, setSellPrice] = useState("");
  const [loading, setLoading] = useState(false);
  const liquidityCooldownRef = useRef<number>(0);

  useEffect(() => {
    setToken(initialToken);
  }, [initialToken]);

  const calculateLiquidity = async () => {
    if (!initialToken?.id) return;

    // Throttle: realtime events can be noisy; keep UX realtime but avoid repeated heavy fetches
    const now = Date.now();
    if (now - liquidityCooldownRef.current < 1500) return;
    liquidityCooldownRef.current = now;

    const { data: orders } = await supabase
      .from("orders")
      // IMPORTANT: don't fetch full rows (saves a lot of data)
      .select("price, amount, filled_amount")
      .eq("token_id", initialToken.id)
      .in("status", ["open", "partial"]);

    if (orders) {
      const totalLiq = orders.reduce((sum, order) => {
        const price = parseFloat(String(order.price || 0));
        const amount = parseFloat(String(order.amount || 0));
        const filled = parseFloat(String(order.filled_amount || 0));
        const remaining = amount - filled;
        return sum + (price * remaining);
      }, 0);
      setLiquidity(totalLiq);
    }
  };

  useEffect(() => {
    if (!initialToken?.id) return;
    calculateLiquidity();

    const channel = supabase
      .channel(`token-info-${initialToken.id}`)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "tokens",
        filter: `id=eq.${initialToken.id}`,
      }, (payload) => {
        setToken(payload.new);
      })
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "orders",
        filter: `token_id=eq.${initialToken.id}`,
      }, () => {
        calculateLiquidity();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [initialToken?.id]);

  const handleOwnerSell = async () => {
    if (!sellAmount || !sellPrice || !token) {
      toast.error("Enter amount and price");
      return;
    }

    const amount = parseFloat(sellAmount);
    const price = parseFloat(sellPrice);
    const currentHolding = holding ? parseFloat(holding.amount || 0) : 0;

    if (amount <= 0 || price <= 0) {
      toast.error("Invalid values");
      return;
    }

    if (amount > currentHolding) {
      toast.error(`Only ${currentHolding.toFixed(4)} tokens available`);
      return;
    }

    setLoading(true);

    try {
      const { error: orderError } = await supabase
        .from("orders")
        .insert({
          user_id: token.creator_id,
          token_id: token.id,
          side: "sell",
          order_type: "limit",
          amount: amount,
          price: price,
          status: "open",
        });

      if (orderError) throw orderError;

      toast.success(`Sell order placed for ${amount.toFixed(4)} ${token.symbol}`);
      setSellAmount("");
      setSellPrice("");
      setShowOwnerPanel(false);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  if (!token) return null;

  const formatNumber = (num: string | number | null | undefined) => {
    if (num === null || num === undefined) return "0.00";
    const value = typeof num === "string" ? parseFloat(num) : num;
    if (isNaN(value)) return "0.00";
    if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
    if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
    if (value >= 1e3) return `${(value / 1e3).toFixed(2)}K`;
    return value.toFixed(2);
  };

  const currentHolding = holding ? parseFloat(holding.amount || 0) : 0;

  return (
    <div className="flex items-center justify-between px-4 py-2 bg-card/50">
      {/* Token Stats - Inline */}
      <div className="flex items-center gap-6 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground">MCap:</span>
          <span className="font-medium tabular-nums">${formatNumber(token.market_cap)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Liq:</span>
          <span className="font-medium tabular-nums">${formatNumber(liquidity)}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground">Supply:</span>
          <span className="font-medium tabular-nums">{formatNumber(token.total_supply)}</span>
        </div>
      </div>
      
      {/* Action Buttons */}
      <div className="flex items-center gap-1">
        {isOwner && currentHolding > 0 && (
          <Popover open={showOwnerPanel} onOpenChange={setShowOwnerPanel}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="h-7 px-2 gap-1 text-xs text-primary hover:text-primary/80">
                <Lock className="h-3 w-3" />
                <span>Reserve</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64" align="end">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-sm">Owner Reserve</span>
                </div>
                <div className="text-sm">
                  <span className="text-muted-foreground">Holdings: </span>
                  <span className="font-semibold">{currentHolding.toFixed(4)} {token.symbol}</span>
                </div>
                <div className="space-y-2">
                  <Input type="number" placeholder="Amount" value={sellAmount} onChange={(e) => setSellAmount(e.target.value)} className="h-8 text-sm" />
                  <Input type="number" placeholder="Price (USDT)" value={sellPrice} onChange={(e) => setSellPrice(e.target.value)} className="h-8 text-sm" />
                  <Button onClick={handleOwnerSell} disabled={loading} size="sm" className="w-full">
                    {loading ? "Placing..." : "Sell Reserve"}
                  </Button>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        )}

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" className="h-7 px-2 gap-1 text-xs text-muted-foreground hover:text-foreground">
              <Info className="h-3 w-3" />
              <span>Info</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64" align="end">
            <div className="space-y-3">
              <h4 className="font-semibold text-sm">{token.name} ({token.symbol})</h4>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Market Cap:</span>
                  <span className="font-medium">${formatNumber(token.market_cap)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Liquidity:</span>
                  <span className="font-medium">${formatNumber(liquidity)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Supply:</span>
                  <span className="font-medium">{formatNumber(token.total_supply)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">24h Vol:</span>
                  <span className="font-medium">${formatNumber(token.volume_24h)}</span>
                </div>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
};