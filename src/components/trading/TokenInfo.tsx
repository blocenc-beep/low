import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";

export const TokenInfo = ({ token: initialToken }: { token: any }) => {
  const [token, setToken] = useState(initialToken);
  const [liquidity, setLiquidity] = useState(0);

  useEffect(() => {
    setToken(initialToken);
  }, [initialToken]);

  const calculateLiquidity = async () => {
    if (!initialToken?.id) return;

    const { data: orders } = await supabase
      .from("orders")
      .select("*")
      .eq("token_id", initialToken.id)
      .eq("status", "open");

    if (orders) {
      // Liquidity = Total USD value of all open limit orders (bids + asks)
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

  if (!token) return null;

  const formatNumber = (num: string | number) => {
    const value = typeof num === "string" ? parseFloat(num) : num;
    if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
    if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
    if (value >= 1e3) return `${(value / 1e3).toFixed(2)}K`;
    return value.toFixed(2);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-2 right-2 h-8 w-8 rounded-full bg-secondary/50 hover:bg-secondary"
        >
          <Info className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72" align="end">
        <div className="space-y-3">
          <div>
            <h4 className="font-semibold mb-2">{token.name} ({token.symbol})</h4>
          </div>
          
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Market Cap:</span>
              <span className="font-medium">${formatNumber(token.market_cap)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Liquidity:</span>
              <span className="font-medium">${formatNumber(liquidity)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Supply:</span>
              <span className="font-medium">{formatNumber(token.total_supply)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Circulating:</span>
              <span className="font-medium">{formatNumber(token.circulating_supply)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">24h Volume:</span>
              <span className="font-medium">${formatNumber(token.volume_24h)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">24h Change:</span>
              <span className={parseFloat(token.price_change_24h) >= 0 ? "text-success font-medium" : "text-danger font-medium"}>
                {parseFloat(token.price_change_24h).toFixed(2)}%
              </span>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};
