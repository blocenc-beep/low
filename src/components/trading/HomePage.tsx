import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { 
  TrendingUp, Search, Wallet, PiggyBank, DollarSign, Coins, 
  Building2, Pickaxe, Gift, Ticket, Users, Rocket, LayoutGrid,
  Flame, TrendingDown, Sparkles
} from "lucide-react";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";

interface HomePageProps {
  onSelectToken: (token: any) => void;
  onTabChange: (tab: string) => void;
  onDepositClick: () => void;
  onRewardsClick?: () => void;
}

export const HomePage = ({ onSelectToken, onTabChange, onDepositClick, onRewardsClick }: HomePageProps) => {
  const [tokens, setTokens] = useState<any[]>([]);
  const [priceChanges, setPriceChanges] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState("hot");
  const [userBalance, setUserBalance] = useState(0);
  const [holdingsCount, setHoldingsCount] = useState(0);
  const [tradesCount, setTradesCount] = useState(0);
  const [totalProfit, setTotalProfit] = useState(0);
  const [activeBanner, setActiveBanner] = useState(0);


  useEffect(() => {
    loadTokens();
    loadUserStats();

    // Poll every 3 minutes - ultra low data usage
    const pollInterval = setInterval(() => {
      loadTokens();
    }, 180000); // 3 minutes

    const bannerInterval = setInterval(() => {
      setActiveBanner(prev => (prev + 1) % 3);
    }, 4000);

    return () => {
      clearInterval(pollInterval);
      clearInterval(bannerInterval);
    };
  }, []);

  const loadUserStats = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", user.id)
        .single();
      
      if (profile) {
        setUserBalance(profile.balance || 0);
      }

      const { data: holdings } = await supabase
        .from("holdings")
        .select("id")
        .eq("user_id", user.id);
      
      setHoldingsCount(holdings?.length || 0);

      const { count: trades } = await supabase
        .from("trades")
        .select("id", { count: "exact", head: true })
        .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`);
      
      setTradesCount(trades || 0);
    }
  };

  // OPTIMIZED: Load tokens with price_change_24h from DB (no extra trades queries)
  const loadTokens = async () => {
    const { data } = await supabase
      .from("tokens")
      .select("id, symbol, name, current_price, market_price, price_change_24h, volume_24h, market_cap, created_at")
      .order("volume_24h", { ascending: false })
      .limit(10);

    if (data) {
      setTokens(data);
      // Use price_change_24h from tokens table directly - NO extra queries
      const changes: Record<string, number> = {};
      data.forEach(token => {
        changes[token.id] = parseFloat(String(token.price_change_24h || 0));
      });
      setPriceChanges(changes);
    }
    setIsLoading(false);
  };

  const handleTradeClick = (token: any) => {
    onSelectToken(token);
    onTabChange("exchange");
  };

  const getFilteredTokens = () => {
    if (activeFilter === "gainers") {
      return [...tokens].sort((a, b) => {
        const changeA = priceChanges[a.id] ?? parseFloat(a.price_change_24h || 0);
        const changeB = priceChanges[b.id] ?? parseFloat(b.price_change_24h || 0);
        return changeB - changeA;
      });
    }
    if (activeFilter === "new") {
      return [...tokens].sort((a, b) => 
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
    }
    return tokens;
  };

  const features1 = [
    { id: "savings", label: "Savings", icon: PiggyBank, color: "text-yellow-400", bgColor: "bg-yellow-400/20" },
    { id: "rain", label: "$RAIN", icon: DollarSign, color: "text-emerald-400", bgColor: "bg-emerald-400/20" },
    { id: "coinflip", label: "Coin Flip", icon: Coins, color: "text-amber-400", bgColor: "bg-amber-400/20" },
    { id: "bank", label: "Bank", icon: Building2, color: "text-amber-500", bgColor: "bg-amber-500/20" },
    { id: "mining", label: "Mining", icon: Pickaxe, color: "text-pink-400", bgColor: "bg-pink-400/20" },
  ];

  const features2 = [
    { id: "rewards", label: "Rewards", icon: Gift, color: "text-yellow-400", bgColor: "bg-yellow-400/20" },
    { id: "lottery", label: "Lottery", icon: Ticket, color: "text-purple-400", bgColor: "bg-purple-400/20" },
    { id: "invite", label: "Invite", icon: Users, color: "text-purple-400", bgColor: "bg-purple-400/20" },
    { id: "launchpad", label: "Launchpad", icon: Rocket, color: "text-red-400", bgColor: "bg-red-400/20", badge: "NEW" },
    { id: "more", label: "More", icon: LayoutGrid, color: "text-muted-foreground", bgColor: "bg-muted/30" },
  ];

  const banners = [
    { title: "Lottery", subtitle: "Buy tickets & win the jackpot", reward: "$10,000+", type: "Lucky Draw" },
    { title: "Staking", subtitle: "Earn passive income", reward: "Up to 25% APY", type: "Earn" },
    { title: "Trading", subtitle: "Zero fees this week", reward: "0% Fee", type: "Promo" },
  ];

  const filteredTokens = getFilteredTokens();

  return (
    <ScrollArea className="h-full bg-background">
      <div className="pb-24 animate-fade-in">
        {/* Header - Premium Glass Effect */}
        <div className="sticky top-0 z-20 bg-background/90 backdrop-blur-sm border-b border-border/30">
          <div className="flex items-center justify-between px-4 py-3">
            <button 
              onClick={onDepositClick}
              className="w-9 h-9 rounded-full bg-secondary/50 hover:bg-secondary flex items-center justify-center transition-colors"
            >
              <Wallet className="w-4 h-4 text-muted-foreground" />
            </button>
            
            <div className="flex-1 mx-3">
              <div className="flex items-center gap-2 bg-secondary/50 rounded-xl px-3 py-2.5">
                <Search className="w-4 h-4 text-muted-foreground" />
                <input 
                  type="text" 
                  placeholder="Search tokens..."
                  className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 outline-none flex-1"
                />
              </div>
            </div>
            
            <button className="bg-primary text-primary-foreground px-4 py-2 rounded-xl text-xs font-semibold hover:brightness-110 transition-all">
              Login
            </button>
          </div>
        </div>

        {/* Balance Card - Premium Gradient */}
        <div className="mx-4 mt-4 card-premium p-4 relative overflow-hidden">
          {/* Subtle gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5 pointer-events-none" />
          
          <div className="relative flex items-center justify-between">
            <div>
              <span className="text-xs text-muted-foreground font-medium">Total Balance</span>
              <p className="text-2xl font-bold text-foreground tracking-tight">${formatNumber(userBalance)}</p>
            </div>
            <div className="flex gap-5">
              <div className="text-center">
                <span className="text-lg font-bold text-foreground">{holdingsCount}</span>
                <p className="text-[10px] text-muted-foreground">Holdings</p>
              </div>
              <div className="text-center">
                <span className={`text-lg font-bold ${totalProfit >= 0 ? 'text-success' : 'text-danger'}`}>
                  {totalProfit >= 0 ? '+' : ''}${formatNumber(totalProfit)}
                </span>
                <p className="text-[10px] text-muted-foreground">P&L</p>
              </div>
              <div className="text-center">
                <span className="text-lg font-bold text-foreground">{tradesCount}</span>
                <p className="text-[10px] text-muted-foreground">Trades</p>
              </div>
            </div>
          </div>
        </div>

        {/* Promo Banner Carousel - Premium */}
        <div className="mx-4 mt-4">
          <div className="relative overflow-hidden rounded-2xl">
            {banners.map((banner, index) => (
              <div 
                key={index}
                className={`${activeBanner === index ? "block animate-fade-in" : "hidden"} relative min-h-[88px] p-4`}
                style={{
                  background: 'linear-gradient(135deg, hsl(var(--primary) / 0.15) 0%, hsl(var(--card)) 50%, hsl(var(--accent) / 0.1) 100%)'
                }}
              >
                {/* Decorative icon */}
                <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-20">
                  <Ticket className="w-14 h-14 text-primary" />
                </div>
                
                <div className="relative z-10">
                  <div className="inline-flex items-center gap-1.5 mb-1.5 px-2 py-0.5 bg-primary/20 rounded-full">
                    <span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse-soft" />
                    <span className="text-[10px] text-primary font-semibold uppercase tracking-wide">{banner.type}</span>
                  </div>
                  <h3 className="text-base font-bold text-foreground">{banner.title}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {banner.subtitle} <span className="text-primary font-semibold">{banner.reward}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
          
          {/* Dots - Minimal */}
          <div className="flex justify-center gap-1.5 mt-3">
            {banners.map((_, index) => (
              <button
                key={index}
                onClick={() => setActiveBanner(index)}
                className={`h-1 rounded-full transition-all duration-200 ${
                  activeBanner === index ? "bg-primary w-4" : "bg-muted-foreground/20 w-1"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Features Grid Row 1 - Premium Icons */}
        <div className="px-4 mt-5 grid grid-cols-5 gap-1">
          {features1.map((feature) => {
            const Icon = feature.icon;
            return (
              <button
                key={feature.id}
                onClick={() => {
                  if (feature.id === "rain" || feature.id === "coinflip") {
                    onTabChange("earn");
                  }
                }}
                className="flex flex-col items-center gap-1.5 py-2 active:scale-95 transition-transform"
              >
                <div className={`w-11 h-11 rounded-2xl ${feature.bgColor} flex items-center justify-center shadow-sm`}>
                  <Icon className={`w-5 h-5 ${feature.color}`} strokeWidth={1.8} />
                </div>
                <span className="text-[10px] text-muted-foreground font-medium">{feature.label}</span>
              </button>
            );
          })}
        </div>

        {/* Features Grid Row 2 */}
        <div className="px-4 mt-1 grid grid-cols-5 gap-1">
          {features2.map((feature) => {
            const Icon = feature.icon;
            return (
              <button
                key={feature.id}
                onClick={() => {
                  if (feature.id === "rewards" && onRewardsClick) {
                    onRewardsClick();
                  } else if (feature.id === "lottery") {
                    onTabChange("earn");
                  }
                }}
                className="flex flex-col items-center gap-1.5 py-2 relative active:scale-95 transition-transform"
              >
                <div className={`w-11 h-11 rounded-2xl ${feature.bgColor} flex items-center justify-center shadow-sm`}>
                  <Icon className={`w-5 h-5 ${feature.color}`} strokeWidth={1.8} />
                </div>
                <span className="text-[10px] text-muted-foreground font-medium">{feature.label}</span>
                {feature.badge && (
                  <span className="absolute top-0.5 right-0.5 text-[7px] bg-danger text-white px-1.5 py-0.5 rounded-md font-bold shadow-sm">
                    {feature.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Markets Section */}
        <div className="mt-6 px-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-foreground tracking-tight">Markets</h3>
            <button 
              onClick={() => onTabChange("exchange")}
              className="text-xs text-primary font-medium hover:text-primary/80 transition-colors"
            >
              See all →
            </button>
          </div>

          {/* Filter Tabs - Pill Style */}
          <div className="flex gap-1.5 mb-4">
            {[
              { id: "hot", label: "Hot", icon: Flame },
              { id: "gainers", label: "Gainers", icon: TrendingUp },
              { id: "new", label: "New", icon: Sparkles },
            ].map((filter) => {
              const Icon = filter.icon;
              return (
                <button
                  key={filter.id}
                  onClick={() => setActiveFilter(filter.id)}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${
                    activeFilter === filter.id
                      ? "bg-primary text-primary-foreground shadow-glow-sm"
                      : "bg-secondary/50 text-muted-foreground hover:bg-secondary"
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {filter.label}
                </button>
              );
            })}
          </div>

          {/* Horizontal Token Cards - Premium */}
          <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-3 -mx-1 px-1">
            {isLoading ? (
              [1, 2, 3].map(i => (
                <div key={i} className="min-w-[125px] card-premium p-3 animate-pulse">
                  <div className="h-4 bg-muted/50 rounded w-12 mb-2" />
                  <div className="h-5 bg-muted/50 rounded w-16 mb-1" />
                  <div className="h-3 bg-muted/50 rounded w-10" />
                </div>
              ))
            ) : (
              filteredTokens.slice(0, 4).map((token) => {
                const price = parseFloat(token.current_price || token.market_price || 0);
                const change = priceChanges[token.id] ?? parseFloat(token.price_change_24h || 0);
                const isPositive = change >= 0;

                return (
                  <button 
                    key={token.id}
                    onClick={() => handleTradeClick(token)}
                    className="min-w-[125px] card-premium p-3 hover:border-primary/30 active:scale-[0.98] transition-all"
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <div className={`w-7 h-7 rounded-lg ${isPositive ? 'bg-success/15' : 'bg-danger/15'} flex items-center justify-center text-[10px] font-bold ${isPositive ? 'text-success' : 'text-danger'}`}>
                        {token.symbol.slice(0, 2)}
                      </div>
                      <span className="text-sm font-semibold text-foreground">{token.symbol}</span>
                    </div>
                    <div className="text-base font-bold text-foreground tabular-nums">
                      ${formatPrice(price)}
                    </div>
                    <div className={`text-xs flex items-center gap-0.5 mt-0.5 ${isPositive ? "text-success" : "text-danger"}`}>
                      {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      <span className="tabular-nums">{isPositive ? "+" : ""}{change.toFixed(2)}%</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Token List - Clean & Minimal */}
          <div className="mt-4">
            {/* Header */}
            <div className="flex items-center justify-between px-2 py-2 text-[9px] text-muted-foreground/70 uppercase tracking-widest font-medium">
              <span className="flex-1">Pair</span>
              <span className="w-20 text-right">Price</span>
              <span className="w-16 text-right">24H</span>
            </div>

            {/* List */}
            <div className="space-y-0.5">
              {filteredTokens.map((token) => {
                const price = parseFloat(token.current_price || token.market_price || 0);
                const change = priceChanges[token.id] ?? parseFloat(token.price_change_24h || 0);
                const volume = parseFloat(token.volume_24h || 0);
                const isPositive = change >= 0;

                return (
                  <button
                    key={token.id}
                    onClick={() => handleTradeClick(token)}
                    className="w-full flex items-center justify-between py-3 px-2 rounded-xl hover:bg-secondary/40 active:bg-secondary/60 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 flex-1">
                      <div className={`w-8 h-8 rounded-lg ${isPositive ? 'bg-success/10' : 'bg-danger/10'} flex items-center justify-center text-[10px] font-bold ${isPositive ? 'text-success' : 'text-danger'}`}>
                        {token.symbol.slice(0, 2)}
                      </div>
                      <div className="text-left">
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-semibold text-foreground">{token.symbol}</span>
                          <span className="text-[9px] text-muted-foreground/60">/USDT</span>
                        </div>
                        <div className="text-[10px] text-muted-foreground/70 tabular-nums">${formatNumber(volume)} vol</div>
                      </div>
                    </div>
                    <div className="w-20 text-right">
                      <span className="text-sm font-semibold text-foreground tabular-nums">${formatPrice(price)}</span>
                    </div>
                    <div className="w-16 text-right">
                      <span className={`text-[11px] px-2 py-1 rounded-lg font-medium tabular-nums ${
                        isPositive 
                          ? "bg-success/15 text-success" 
                          : "bg-danger/15 text-danger"
                      }`}>
                        {isPositive ? "+" : ""}{change.toFixed(2)}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </ScrollArea>
  );
};
