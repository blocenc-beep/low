import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { 
  TrendingUp, TrendingDown, ArrowRight, Wallet, CreditCard, Gift, Users, Bot, 
  Sparkles, ChevronRight, Zap, Trophy, Coins, BarChart3, Globe, Shield
} from "lucide-react";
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
  const [activeBanner, setActiveBanner] = useState(0);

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

    // Auto rotate banner
    const bannerInterval = setInterval(() => {
      setActiveBanner(prev => (prev + 1) % 3);
    }, 4000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(bannerInterval);
    };
  }, []);

  const loadTokens = async () => {
    const { data } = await supabase
      .from("tokens")
      .select("*")
      .order("volume_24h", { ascending: false })
      .limit(10);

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
  const topGainers = [...tokens].sort((a, b) => 
    parseFloat(b.price_change_24h || 0) - parseFloat(a.price_change_24h || 0)
  ).slice(0, 3);

  const banners = [
    { 
      title: "Trading Rodeo", 
      subtitle: "Trade & Win up to", 
      reward: "100,000 USDT", 
      gradient: "from-amber-500/30 via-orange-500/20 to-transparent",
      icon: Trophy
    },
    { 
      title: "Copy Trading", 
      subtitle: "Follow top traders", 
      reward: "0% Platform Fee", 
      gradient: "from-blue-500/30 via-indigo-500/20 to-transparent",
      icon: Users
    },
    { 
      title: "Launchpool", 
      subtitle: "Stake & Earn", 
      reward: "High APY", 
      gradient: "from-green-500/30 via-emerald-500/20 to-transparent",
      icon: Zap
    },
  ];

  const features = [
    { id: "earn", label: "Earn", icon: Gift, color: "text-yellow-500", bgColor: "bg-yellow-500/10", onClick: () => onTabChange("earn") },
    { id: "web3", label: "Web3", icon: Globe, color: "text-purple-500", bgColor: "bg-purple-500/10", onClick: () => {} },
    { id: "launchpad", label: "Launchpad", icon: Zap, color: "text-blue-500", bgColor: "bg-blue-500/10", onClick: () => {} },
    { id: "rewards", label: "Rewards", icon: Trophy, color: "text-orange-500", bgColor: "bg-orange-500/10", badge: "NEW", onClick: () => {} },
  ];

  const features2 = [
    { id: "invite", label: "Invite", icon: Users, color: "text-green-500", bgColor: "bg-green-500/10", onClick: () => {} },
    { id: "copy", label: "Copy Trade", icon: BarChart3, color: "text-cyan-500", bgColor: "bg-cyan-500/10", badge: "HOT", onClick: () => {} },
    { id: "bot", label: "Trading Bot", icon: Bot, color: "text-pink-500", bgColor: "bg-pink-500/10", onClick: () => {} },
    { id: "more", label: "More", icon: Sparkles, color: "text-muted-foreground", bgColor: "bg-muted/20", onClick: () => {} },
  ];

  return (
    <ScrollArea className="h-full">
      <div className="pb-20">
        {/* Hero Banner Carousel */}
        <div className="relative mx-3 mt-3">
          <div className="overflow-hidden rounded-2xl">
            {banners.map((banner, index) => {
              const Icon = banner.icon;
              return (
                <div 
                  key={index}
                  className={`${
                    activeBanner === index ? "block animate-fade-in" : "hidden"
                  } bg-gradient-to-r ${banner.gradient} border border-border/50 p-4 relative overflow-hidden min-h-[100px]`}
                >
                  <div className="absolute top-0 right-0 w-32 h-32 opacity-20">
                    <Icon className="w-full h-full" />
                  </div>
                  <div className="relative z-10">
                    <div className="flex items-center gap-2 mb-1">
                      <Icon className="w-4 h-4 text-primary" />
                      <span className="text-xs font-semibold text-primary">{banner.title}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{banner.subtitle}</p>
                    <p className="text-lg font-bold text-foreground mt-1">{banner.reward}</p>
                    <button 
                      onClick={() => onTabChange("exchange")}
                      className="mt-2 text-[10px] bg-primary/20 text-primary px-3 py-1 rounded-full font-medium border border-primary/30"
                    >
                      Join Now →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {/* Dots indicator */}
          <div className="flex justify-center gap-1.5 mt-2">
            {banners.map((_, index) => (
              <button
                key={index}
                onClick={() => setActiveBanner(index)}
                className={`w-1.5 h-1.5 rounded-full transition-all ${
                  activeBanner === index ? "bg-primary w-4" : "bg-muted-foreground/30"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="px-3 mt-4 grid grid-cols-2 gap-2">
          <button 
            onClick={onDepositClick}
            className="bg-card border border-border/50 rounded-xl p-3 flex items-center gap-3 hover:bg-secondary/50 transition-colors active:scale-[0.98]"
          >
            <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
              <Wallet className="w-5 h-5 text-primary" />
            </div>
            <div className="text-left">
              <span className="text-sm font-semibold text-foreground block">Deposit</span>
              <span className="text-[10px] text-muted-foreground">Add funds</span>
            </div>
          </button>
          
          <button 
            onClick={() => onTabChange("exchange")}
            className="bg-card border border-border/50 rounded-xl p-3 flex items-center gap-3 hover:bg-secondary/50 transition-colors active:scale-[0.98]"
          >
            <div className="w-10 h-10 rounded-full bg-success/20 flex items-center justify-center">
              <CreditCard className="w-5 h-5 text-success" />
            </div>
            <div className="text-left">
              <span className="text-sm font-semibold text-foreground block">Buy Crypto</span>
              <span className="text-[10px] text-muted-foreground">Quick buy</span>
            </div>
          </button>
        </div>

        {/* Features Grid Row 1 */}
        <div className="px-3 mt-4 grid grid-cols-4 gap-1">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <button
                key={feature.id}
                onClick={feature.onClick}
                className="flex flex-col items-center gap-1 py-2.5 hover:bg-secondary/30 rounded-xl transition-colors relative active:scale-[0.95]"
              >
                <div className={`w-11 h-11 rounded-xl ${feature.bgColor} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${feature.color}`} />
                </div>
                <span className="text-[10px] text-foreground font-medium">{feature.label}</span>
                {feature.badge && (
                  <span className="absolute top-0 right-2 text-[8px] bg-danger text-white px-1.5 py-0.5 rounded-full font-bold">
                    {feature.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Features Grid Row 2 */}
        <div className="px-3 mt-1 grid grid-cols-4 gap-1">
          {features2.map((feature) => {
            const Icon = feature.icon;
            return (
              <button
                key={feature.id}
                onClick={feature.onClick}
                className="flex flex-col items-center gap-1 py-2.5 hover:bg-secondary/30 rounded-xl transition-colors relative active:scale-[0.95]"
              >
                <div className={`w-11 h-11 rounded-xl ${feature.bgColor} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${feature.color}`} />
                </div>
                <span className="text-[10px] text-foreground font-medium">{feature.label}</span>
                {feature.badge && (
                  <span className="absolute top-0 right-2 text-[8px] bg-danger text-white px-1.5 py-0.5 rounded-full font-bold">
                    {feature.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Trending Pairs - Horizontal Scroll */}
        <div className="mt-5">
          <div className="flex items-center justify-between px-3 mb-2">
            <h3 className="text-sm font-bold text-foreground">Trending Pairs</h3>
            <button 
              onClick={() => onTabChange("exchange")}
              className="text-[10px] text-primary flex items-center gap-0.5"
            >
              See all <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          
          <div className="overflow-x-auto scrollbar-hide">
            <div className="flex gap-2 px-3 pb-2">
              {isLoading ? (
                [1, 2, 3].map(i => (
                  <div key={i} className="min-w-[120px] bg-card rounded-xl p-3 animate-pulse border border-border/50">
                    <div className="h-4 bg-muted rounded w-16 mb-2" />
                    <div className="h-5 bg-muted rounded w-20 mb-1" />
                    <div className="h-3 bg-muted rounded w-12" />
                  </div>
                ))
              ) : (
                trendingTokens.map((token) => {
                  const price = parseFloat(token.current_price || token.market_price || 0);
                  const change = parseFloat(token.price_change_24h || 0);
                  const isPositive = change >= 0;

                  return (
                    <button 
                      key={token.id}
                      onClick={() => handleTradeClick(token)}
                      className="min-w-[120px] bg-card rounded-xl p-3 border border-border/50 hover:border-primary/50 transition-all active:scale-[0.98]"
                    >
                      <div className="flex items-center gap-1 mb-1">
                        <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-[8px] font-bold text-primary">
                          {token.symbol.charAt(0)}
                        </div>
                        <span className="text-xs font-semibold text-foreground">{token.symbol}</span>
                        <span className="text-[8px] text-muted-foreground">/USDT</span>
                      </div>
                      <div className={`text-sm font-bold ${isPositive ? "text-success" : "text-danger"}`}>
                        {formatPrice(price)}
                      </div>
                      <div className={`text-[10px] inline-flex items-center gap-0.5 ${isPositive ? "text-success" : "text-danger"}`}>
                        {isPositive ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                        {isPositive ? "+" : ""}{change.toFixed(2)}%
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Top Gainers */}
        <div className="mt-4">
          <div className="flex items-center justify-between px-3 mb-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-success" />
              <h3 className="text-sm font-bold text-foreground">Top Gainers</h3>
            </div>
          </div>
          
          <div className="overflow-x-auto scrollbar-hide">
            <div className="flex gap-2 px-3 pb-2">
              {topGainers.map((token) => {
                const price = parseFloat(token.current_price || token.market_price || 0);
                const change = parseFloat(token.price_change_24h || 0);

                return (
                  <button 
                    key={token.id}
                    onClick={() => handleTradeClick(token)}
                    className="min-w-[120px] bg-success/5 rounded-xl p-3 border border-success/20 hover:border-success/50 transition-all active:scale-[0.98]"
                  >
                    <div className="flex items-center gap-1 mb-1">
                      <div className="w-5 h-5 rounded-full bg-success/20 flex items-center justify-center text-[8px] font-bold text-success">
                        {token.symbol.charAt(0)}
                      </div>
                      <span className="text-xs font-semibold text-foreground">{token.symbol}</span>
                    </div>
                    <div className="text-sm font-bold text-success">
                      +{change.toFixed(2)}%
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      ${formatPrice(price)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Promo Banner */}
        <div className="mx-3 mt-4 bg-gradient-to-r from-primary/10 to-transparent border border-primary/20 rounded-xl p-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
              <Shield className="w-5 h-5 text-primary" />
            </div>
            <div>
              <span className="text-xs font-semibold text-foreground block">Secure Trading</span>
              <span className="text-[10px] text-muted-foreground">100% funds protected</span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground" />
        </div>

        {/* All Markets */}
        <div className="px-3 mt-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-foreground">All Markets</h3>
            <button 
              onClick={() => onTabChange("exchange")}
              className="text-[10px] text-primary flex items-center gap-0.5"
            >
              See all <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          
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
                  className="w-full flex items-center justify-between py-3 px-2 rounded-xl hover:bg-secondary/30 transition-colors active:bg-secondary/50"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                      {token.symbol.charAt(0)}
                    </div>
                    <div className="text-left">
                      <div className="flex items-center gap-1">
                        <span className="text-sm font-semibold text-foreground">{token.symbol}</span>
                        <span className="text-[10px] text-muted-foreground">/USDT</span>
                      </div>
                      <div className="text-[10px] text-muted-foreground">Vol ${formatNumber(volume)}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-foreground">
                      ${formatPrice(price)}
                    </div>
                    <div className={`text-[10px] px-2 py-0.5 rounded-md inline-block font-medium ${
                      isPositive 
                        ? "bg-success/20 text-success" 
                        : "bg-danger/20 text-danger"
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
