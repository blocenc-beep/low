import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ArrowLeft, Rocket, Clock, Users, TrendingUp, Coins, Loader2 } from "lucide-react";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { toast } from "@/hooks/use-toast";

interface PreMarketToken {
  id: string;
  name: string;
  symbol: string;
  logo_url: string | null;
  premarket_price: number;
  premarket_amount: number;
  premarket_sold: number;
  premarket_end_date: string | null;
  creator_id: string;
  current_price: number | null;
}

interface PreMarketPageProps {
  onBack: () => void;
  userId?: string;
}

export const PreMarketPage = ({ onBack, userId }: PreMarketPageProps) => {
  const [tokens, setTokens] = useState<PreMarketToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [buyAmounts, setBuyAmounts] = useState<Record<string, string>>({});
  const [buyingToken, setBuyingToken] = useState<string | null>(null);
  const [userBalance, setUserBalance] = useState(0);

  const loadPreMarketTokens = useCallback(async () => {
    setLoading(true);
    try {
      // Get tokens with status = 'premarket'
      const { data, error } = await supabase
        .from("tokens")
        .select("id, name, symbol, logo_url, premarket_price, premarket_amount, premarket_sold, premarket_end_date, creator_id, current_price")
        .eq("status", "premarket")
        .not("premarket_price", "is", null)
        .not("premarket_amount", "is", null);

      if (error) throw error;
      
      setTokens((data || []).map(t => ({
        ...t,
        premarket_price: parseFloat(String(t.premarket_price || 0)),
        premarket_amount: parseFloat(String(t.premarket_amount || 0)),
        premarket_sold: parseFloat(String(t.premarket_sold || 0)),
        current_price: t.current_price ? parseFloat(String(t.current_price)) : null,
      })));
    } catch (error) {
      console.error("Failed to load pre-market tokens:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUserBalance = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase
      .from("profiles")
      .select("balance")
      .eq("id", userId)
      .single();
    if (data) setUserBalance(parseFloat(String(data.balance || 0)));
  }, [userId]);

  useEffect(() => {
    loadPreMarketTokens();
    loadUserBalance();
  }, [loadPreMarketTokens, loadUserBalance]);

  const handleBuy = async (token: PreMarketToken) => {
    if (!userId) {
      toast({ title: "Please login first", variant: "destructive" });
      return;
    }

    const amount = parseFloat(buyAmounts[token.id] || "0");
    if (!amount || amount <= 0) {
      toast({ title: "Enter a valid amount", variant: "destructive" });
      return;
    }

    const available = token.premarket_amount - token.premarket_sold;
    if (amount > available) {
      toast({ title: `Only ${formatNumber(available)} tokens available`, variant: "destructive" });
      return;
    }

    const totalCost = amount * token.premarket_price;
    if (totalCost > userBalance) {
      toast({ title: "Insufficient balance", variant: "destructive" });
      return;
    }

    setBuyingToken(token.id);
    try {
      const { data, error } = await supabase.functions.invoke("premarket-buy", {
        body: { token_id: token.id, amount }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ 
        title: "Purchase successful!", 
        description: `Bought ${formatNumber(amount)} ${token.symbol} for $${formatNumber(totalCost)}` 
      });
      setBuyAmounts(prev => ({ ...prev, [token.id]: "" }));
      loadPreMarketTokens();
      loadUserBalance();
    } catch (error) {
      const appError = error as { message?: string };
      toast({ title: appError.message || "Purchase failed", variant: "destructive" });
    } finally {
      setBuyingToken(null);
    }
  };

  const getTimeRemaining = (endDate: string | null) => {
    if (!endDate) return "No deadline";
    const end = new Date(endDate);
    const now = new Date();
    const diff = end.getTime() - now.getTime();
    if (diff <= 0) return "Ended";
    
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    
    if (days > 0) return `${days}d ${hours}h left`;
    return `${hours}h left`;
  };

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Header */}
      <header className="border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={onBack} className="p-1.5 hover:bg-muted rounded-lg transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <Rocket className="w-5 h-5 text-primary" />
          <h1 className="text-lg font-bold">Pre-Market</h1>
        </div>
        <div className="ml-auto text-sm text-muted-foreground">
          Balance: <span className="text-foreground font-medium">${formatNumber(userBalance)}</span>
        </div>
      </header>

      <ScrollArea className="flex-1 px-4 py-4">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : tokens.length === 0 ? (
          <div className="text-center py-12">
            <Rocket className="w-12 h-12 mx-auto text-muted-foreground/50 mb-3" />
            <p className="text-muted-foreground">No pre-market tokens available</p>
            <p className="text-xs text-muted-foreground/70 mt-1">
              Token owners can list tokens for pre-market sale
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {tokens.map((token) => {
              const available = token.premarket_amount - token.premarket_sold;
              const progress = (token.premarket_sold / token.premarket_amount) * 100;
              const buyAmount = parseFloat(buyAmounts[token.id] || "0");
              const totalCost = buyAmount * token.premarket_price;

              return (
                <Card key={token.id} className="border-border/50">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center border border-primary/20">
                          {token.logo_url ? (
                            <img src={token.logo_url} alt={token.symbol} className="w-8 h-8 rounded-full" />
                          ) : (
                            <Coins className="w-5 h-5 text-primary" />
                          )}
                        </div>
                        <div>
                          <CardTitle className="text-base">{token.name}</CardTitle>
                          <p className="text-xs text-muted-foreground">{token.symbol}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-primary">${formatPrice(token.premarket_price)}</p>
                        <p className="text-xs text-muted-foreground">per token</p>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Progress */}
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-muted-foreground">Sold: {formatNumber(token.premarket_sold)}</span>
                        <span className="text-muted-foreground">Total: {formatNumber(token.premarket_amount)}</span>
                      </div>
                      <Progress value={progress} className="h-2" />
                      <div className="flex justify-between text-xs mt-1">
                        <span className="text-success">{progress.toFixed(1)}% complete</span>
                        <span className="flex items-center gap-1 text-muted-foreground">
                          <Clock className="w-3 h-3" />
                          {getTimeRemaining(token.premarket_end_date)}
                        </span>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="bg-muted/30 rounded-lg p-2">
                        <p className="text-xs text-muted-foreground">Available</p>
                        <p className="font-semibold text-sm">{formatNumber(available)}</p>
                      </div>
                      <div className="bg-muted/30 rounded-lg p-2">
                        <p className="text-xs text-muted-foreground">Raised</p>
                        <p className="font-semibold text-sm text-success">${formatNumber(token.premarket_sold * token.premarket_price)}</p>
                      </div>
                      <div className="bg-muted/30 rounded-lg p-2">
                        <p className="text-xs text-muted-foreground">Target</p>
                        <p className="font-semibold text-sm">${formatNumber(token.premarket_amount * token.premarket_price)}</p>
                      </div>
                    </div>

                    {/* Buy Section */}
                    {userId && available > 0 && (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <Input
                            type="number"
                            placeholder="Amount to buy"
                            value={buyAmounts[token.id] || ""}
                            onChange={(e) => setBuyAmounts(prev => ({ ...prev, [token.id]: e.target.value }))}
                            className="flex-1"
                          />
                          <Button
                            onClick={() => setBuyAmounts(prev => ({ ...prev, [token.id]: String(Math.min(available, userBalance / token.premarket_price)) }))}
                            variant="outline"
                            size="sm"
                            className="text-xs"
                          >
                            Max
                          </Button>
                        </div>
                        {buyAmount > 0 && (
                          <p className="text-xs text-muted-foreground text-center">
                            Total: <span className="text-foreground font-medium">${formatNumber(totalCost)}</span>
                          </p>
                        )}
                        <Button
                          onClick={() => handleBuy(token)}
                          disabled={buyingToken === token.id || !buyAmount || buyAmount > available || totalCost > userBalance}
                          className="w-full"
                        >
                          {buyingToken === token.id ? (
                            <Loader2 className="w-4 h-4 animate-spin mr-2" />
                          ) : (
                            <TrendingUp className="w-4 h-4 mr-2" />
                          )}
                          Buy {token.symbol}
                        </Button>
                      </div>
                    )}

                    {!userId && (
                      <p className="text-center text-sm text-muted-foreground">
                        Login to participate in pre-market
                      </p>
                    )}

                    {userId && available <= 0 && (
                      <p className="text-center text-sm text-success font-medium">
                        ✓ Sold Out
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
};
