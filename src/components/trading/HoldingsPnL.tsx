import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatNumber } from "@/lib/formatNumber";
import { TrendingUp, TrendingDown } from "lucide-react";
import type { TokenListItem, ProcessedHolding } from "@/types/trading";

interface HoldingsPnLProps {
  token: TokenListItem | null;
  userId: string;
  holding: ProcessedHolding | null;
}

export const HoldingsPnL = ({ token, userId, holding }: HoldingsPnLProps) => {
  const [currentPrice, setCurrentPrice] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    if (!token?.id) return;
    
    setCurrentPrice(Number(token.current_price || 0));
    
    const channel = supabase
      .channel(`pnl-price-${token.id}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "tokens",
        filter: `id=eq.${token.id}`,
      }, (payload) => {
        const newData = payload.new as { current_price?: number | null; market_price?: number | null };
        const newPrice = Number(newData.current_price || newData.market_price || 0);
        if (newPrice > 0) {
          setCurrentPrice(prev => {
            if (prev !== newPrice) {
              setIsAnimating(true);
              setTimeout(() => setIsAnimating(false), 500);
            }
            return newPrice;
          });
        }
      })
      .subscribe();

    const interval = setInterval(async () => {
      const { data } = await supabase
        .from("tokens")
        .select("current_price, market_price")
        .eq("id", token.id)
        .single();
      
      if (data) {
        const price = parseFloat(String(data.current_price || data.market_price || 0));
        if (price > 0) setCurrentPrice(price);
      }
    }, 10000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [token?.id]);

  if (!holding || !holding.amount || holding.amount <= 0) return null;

  const buyPrice = Number(holding.buy_price || 0);
  const amount = Number(holding.amount || 0);
  
  if (buyPrice <= 0 || currentPrice <= 0) {
    return <span className="text-xs">{formatNumber(amount, 4)} {token?.symbol}</span>;
  }

  const costBasis = buyPrice * amount;
  const currentValue = currentPrice * amount;
  const pnlUsd = currentValue - costBasis;
  const pnlPercent = ((currentPrice - buyPrice) / buyPrice) * 100;
  const isProfit = pnlUsd >= 0;

  return (
    <div className={`flex items-center gap-2 transition-all ${isAnimating ? 'scale-105' : ''}`}>
      <span className="text-sm font-medium">{formatNumber(amount, 4)} {token?.symbol}</span>
      <div className={`flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold ${
        isProfit ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'
      }`}>
        {isProfit ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
        <span>{isProfit ? '+' : ''}{pnlPercent.toFixed(2)}%</span>
        <span className="opacity-80">({isProfit ? '+' : ''}${Math.abs(pnlUsd).toFixed(2)})</span>
      </div>
    </div>
  );
};
