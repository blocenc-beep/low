import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TrendingUp, TrendingDown, ArrowRight, Wallet, CreditCard, Gift, Users, Bot, Sparkles, ChevronRight } from "lucide-react";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";

interface HomePageProps {
  onSelectToken: (token: any) => void;
  onTabChange: (tab: string) => void;
  onDepositClick: () => void;
}

export const HomePage = ({ onSelectToken, onTabChange, onDepositClick }: HomePageProps) => {
  const [tokens, setTokens] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadTokens();

    const channel = supabase
      .channel("home-tokens")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "tokens",
      }, () => {
        loadTokens();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const loadTokens = async () => {
    const { data } = await supabase
      .from("tokens")
      .select("*")
      .order("volume_24h", { ascending: false })
      .limit(6);

    if (data) {
      setTokens(data);
    }
    setIsLoading(false);
  };

  const handleTradeClick = (token: any) => {
    onSelectToken(token);
    onTabChange("exchange");
  };

  const trendingTokens = tokens.slice(0, 3);

  const features = [
    { id: "earn", label: "Earn", icon: Gift, color: "text-primary", onClick: () => onTabChange("earn") },
    { id: "rewards", label: "Rewards", icon: Sparkles, color: "text-yellow-500", onClick: () => {} },
    { id: "invite", label: "Invite", icon: Users, color: "text-blue-500", onClick: () => {} },
    { id: "bot", label: "Bot", icon: Bot, color: "text-orange-500", badge: "HOT", onClick: () => {} },
  ];

  return (
    <ScrollArea className="h-full">
      <div className="pb-20">
        {/* Banner */}
        <div className="mx-3 mt-3 rounded-xl bg-gradient-to-r from-primary/20 via-primary/10 to-transparent border border-primary/30 p-4 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-primary/20 rounded-full blur-2xl" />
          <h2 className="text-lg font-bold text-foreground">Trading Arena</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Trade & earn rewards up to <span className="text-primary font-semibold">100,000 USDT</span>
          </p>
          <button 
            onClick={() => onTabChange("exchange")}
            className="mt-3 text-xs bg-primary text-primary-foreground px-3 py-1.5 rounded-lg font-medium"
          >
            Start Trading
          </button>
        </div>

        {/* Featured Section */}
        <div className="px-3 mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground">Featured</span>
            <button className="text-xs text-primary flex items-center gap-0.5">
              See all <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Trending Pairs */}
        <div className="px-3 mt-2">
          <h3 className="text-sm font-bold text-foreground mb-3">Trending Pairs</h3>
          
          {isLoading ? (
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map(i => (
                <div key={i} className="bg-card rounded-lg p-3 animate-pulse">
                  <div className="h-4 bg-muted rounded w-16 mb-2" />
                  <div className="h-5 bg-muted rounded w-20 mb-1" />
                  <div className="h-3 bg-muted rounded w-12" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {trendingTokens.map((token) => {
                const price = parseFloat(token.current_price || token.market_price || 0);
                const change = parseFloat(token.price_change_24h || 0);
                const isPositive = change >= 0;

                return (
                  <div 
                    key={token.id}
                    className="bg-card rounded-lg p-3 border border-border/50"
                  >
                    <div className="text-xs text-muted-foreground mb-1">
                      <span className="font-semibold text-foreground">{token.symbol}</span>/USDT
                    </div>
                    <div className={`text-sm font-bold ${isPositive ? "text-[hsl(142,76%,36%)]" : "text-[hsl(0,84%,60%)]"}`}>
                      {formatPrice(price)}
                    </div>
                    <div className={`text-[10px] mb-2 ${isPositive ? "text-[hsl(142,76%,36%)]" : "text-[hsl(0,84%,60%)]"}`}>
                      {isPositive ? "+" : ""}{change.toFixed(2)}%
                    </div>
                    <button 
                      onClick={() => handleTradeClick(token)}
                      className="text-[10px] text-foreground flex items-center gap-0.5 hover:text-primary transition-colors"
                    >
                      Trade <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Promo Banner */}
        <div className="mx-3 mt-4 bg-card rounded-lg p-3 border border-border/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-yellow-500" />
            <span className="text-xs text-muted-foreground">Join Trading Contest & Win...</span>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </div>

        {/* Action Buttons */}
        <div className="px-3 mt-4 grid grid-cols-2 gap-2">
          <button 
            onClick={onDepositClick}
            className="bg-card border border-border rounded-lg p-3 flex items-center justify-between hover:bg-secondary/50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                <Wallet className="w-4 h-4 text-primary" />
              </div>
              <span className="text-sm font-medium text-foreground">Deposit</span>
            </div>
            <ArrowRight className="w-4 h-4 text-muted-foreground" />
          </button>
          
          <button 
            onClick={() => onTabChange("exchange")}
            className="bg-card border border-border rounded-lg p-3 flex items-center justify-between hover:bg-secondary/50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                <CreditCard className="w-4 h-4 text-blue-500" />
              </div>
              <span className="text-sm font-medium text-foreground">Buy Crypto</span>
            </div>
            <ArrowRight className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        {/* Features Grid */}
        <div className="px-3 mt-4 grid grid-cols-4 gap-2">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <button
                key={feature.id}
                onClick={feature.onClick}
                className="flex flex-col items-center gap-1.5 py-3 hover:bg-secondary/50 rounded-lg transition-colors relative"
              >
                <div className={`w-10 h-10 rounded-xl bg-card border border-border flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${feature.color}`} />
                </div>
                <span className="text-[10px] text-muted-foreground font-medium">{feature.label}</span>
                {feature.badge && (
                  <span className="absolute top-1 right-1 text-[8px] bg-[hsl(0,84%,60%)] text-white px-1 rounded">
                    {feature.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* All Tokens List */}
        <div className="px-3 mt-6">
          <h3 className="text-sm font-bold text-foreground mb-3">All Markets</h3>
          <div className="space-y-1">
            {tokens.map((token) => {
              const price = parseFloat(token.current_price || token.market_price || 0);
              const change = parseFloat(token.price_change_24h || 0);
              const volume = parseFloat(token.volume_24h || 0);
              const isPositive = change >= 0;

              return (
                <button
                  key={token.id}
                  onClick={() => handleTradeClick(token)}
                  className="w-full flex items-center justify-between py-2.5 px-2 rounded-lg hover:bg-secondary/50 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                      {token.symbol.charAt(0)}
                    </div>
                    <div className="text-left">
                      <div className="text-sm font-semibold text-foreground">{token.symbol}/USDT</div>
                      <div className="text-[10px] text-muted-foreground">Vol: {formatNumber(volume)}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`text-sm font-semibold ${isPositive ? "text-[hsl(142,76%,36%)]" : "text-[hsl(0,84%,60%)]"}`}>
                      {formatPrice(price)}
                    </div>
                    <div className={`text-[10px] px-1.5 py-0.5 rounded inline-block ${
                      isPositive 
                        ? "bg-[hsl(142,76%,36%)] text-white" 
                        : "bg-[hsl(0,84%,60%)] text-white"
                    }`}>
                      {isPositive ? "+" : ""}{change.toFixed(2)}%
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </ScrollArea>
  );
};
