import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { 
  TrendingUp, Search, Wallet, PiggyBank, CalendarDays, Target, 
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

  // Debounced price change loader to prevent excessive DB calls
  const pendingPriceUpdates = useRef<Map<string, number>>(new Map());
  const priceUpdateTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const batchLoadPriceChanges = useCallback(() => {
    if (priceUpdateTimeoutRef.current) {
      clearTimeout(priceUpdateTimeoutRef.current);
    }
    
    priceUpdateTimeoutRef.current = setTimeout(async () => {
      const updates = new Map(pendingPriceUpdates.current);
      pendingPriceUpdates.current.clear();
      
      if (updates.size === 0) return;
      
      // Batch load price changes - only one query for all tokens
      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const tokenIds = Array.from(updates.keys());
      
      // Get oldest trade for each token in ONE query
      const { data: trades } = await supabase
        .from('trades')
        .select('token_id, price, created_at')
        .in('token_id', tokenIds)
        .gte('created_at', twentyFourHoursAgo)
        .order('created_at', { ascending: true });
      
      // Group by token and get oldest price
      const oldestPrices: Record<string, number> = {};
      trades?.forEach(t => {
        if (!oldestPrices[t.token_id as string]) {
          oldestPrices[t.token_id as string] = parseFloat(String(t.price));
        }
      });
      
      // Calculate changes
      const newChanges: Record<string, number> = {};
      updates.forEach((currentPrice, tokenId) => {
        const oldestPrice = oldestPrices[tokenId];
        if (oldestPrice && oldestPrice > 0) {
          newChanges[tokenId] = ((currentPrice - oldestPrice) / oldestPrice) * 100;
        } else {
          newChanges[tokenId] = 0;
        }
      });
      
      setPriceChanges(prev => ({ ...prev, ...newChanges }));
    }, 500); // Batch updates every 500ms
  }, []);

  useEffect(() => {
    loadTokens();
    loadUserStats();

    // Real-time token updates - directly update state for instant UI refresh
    const channel = supabase
      .channel("home-tokens-realtime")
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "tokens",
      }, (payload) => {
        // Instantly update the specific token in state
        setTokens(prev => prev.map(t => 
          t.id === payload.new.id ? { ...t, ...payload.new } : t
        ));
        // Queue price change calculation instead of immediate DB query
        const newPrice = parseFloat(payload.new.current_price || 0);
        if (newPrice > 0) {
          pendingPriceUpdates.current.set(payload.new.id, newPrice);
          batchLoadPriceChanges();
        }
      })
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "tokens",
      }, (payload) => {
        // Add new token to the list
        setTokens(prev => [payload.new, ...prev].slice(0, 10));
      })
      // REMOVED: Individual trade listener that caused excessive DB queries
      // Price changes are now calculated only when token price updates
      .subscribe();

    const bannerInterval = setInterval(() => {
      setActiveBanner(prev => (prev + 1) % 3);
    }, 4000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(bannerInterval);
      if (priceUpdateTimeoutRef.current) {
        clearTimeout(priceUpdateTimeoutRef.current);
      }
    };
  }, [batchLoadPriceChanges]);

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

  // Load 24h price change from trades
  const load24hPriceChange = async (tokenId: string, currentPrice: number) => {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: trades } = await supabase
      .from('trades')
      .select('price')
      .eq('token_id', tokenId)
      .gte('created_at', twentyFourHoursAgo)
      .order('created_at', { ascending: true })
      .limit(1);

    if (trades && trades.length > 0) {
      const oldestPrice = parseFloat(String(trades[0].price));
      const change = oldestPrice > 0 ? ((currentPrice - oldestPrice) / oldestPrice) * 100 : 0;
      setPriceChanges(prev => ({ ...prev, [tokenId]: change }));
    } else {
      setPriceChanges(prev => ({ ...prev, [tokenId]: 0 }));
    }
  };

  const loadTokens = async () => {
    const { data } = await supabase
      .from("tokens")
      .select("*")
      .order("volume_24h", { ascending: false })
      .limit(10);

    if (data) {
      setTokens(data);
      // Load 24h price changes for all tokens
      data.forEach(token => {
        load24hPriceChange(token.id, parseFloat(String(token.current_price || 0)));
      });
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
    { id: "daily", label: "Daily", icon: CalendarDays, color: "text-orange-400", bgColor: "bg-orange-400/20" },
    { id: "quests", label: "Quests", icon: Target, color: "text-purple-400", bgColor: "bg-purple-400/20" },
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
      <div className="pb-24">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3">
          <button 
            onClick={onDepositClick}
            className="w-9 h-9 rounded-full bg-card border border-border flex items-center justify-center"
          >
            <Wallet className="w-4 h-4 text-muted-foreground" />
          </button>
          
          <div className="flex-1 mx-3">
            <div className="flex items-center gap-2 bg-card border border-border rounded-lg px-3 py-2">
              <Search className="w-4 h-4 text-muted-foreground" />
              <input 
                type="text" 
                placeholder="Search tokens..."
                className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none flex-1"
              />
            </div>
          </div>
          
          <button className="bg-primary text-primary-foreground px-4 py-2 rounded-full text-xs font-semibold">
            Login
          </button>
        </div>

        {/* Balance Card */}
        <div className="mx-4 mt-2 bg-card border border-border rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs text-muted-foreground">Balance</span>
              <p className="text-2xl font-bold text-foreground">${formatNumber(userBalance)}</p>
            </div>
            <div className="flex gap-6">
              <div className="text-center">
                <span className="text-lg font-bold text-foreground">{holdingsCount}</span>
                <p className="text-[10px] text-muted-foreground">Holdings</p>
              </div>
              <div className="text-center">
                <span className="text-lg font-bold text-foreground">${formatNumber(totalProfit)}</span>
                <p className="text-[10px] text-muted-foreground">Profit</p>
              </div>
              <div className="text-center">
                <span className="text-lg font-bold text-foreground">{tradesCount}</span>
                <p className="text-[10px] text-muted-foreground">Trades</p>
              </div>
            </div>
          </div>
        </div>

        {/* Lottery Banner Carousel */}
        <div className="mx-4 mt-4">
          <div className="relative overflow-hidden rounded-xl">
            {banners.map((banner, index) => (
              <div 
                key={index}
                className={`${activeBanner === index ? "block" : "hidden"} bg-gradient-to-r from-emerald-900/50 via-emerald-800/30 to-card border border-emerald-700/30 p-4 relative min-h-[80px]`}
              >
                <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-30">
                  <Ticket className="w-16 h-16 text-emerald-400" />
                </div>
                <div className="relative z-10">
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="text-[10px] text-emerald-400 font-medium">▶ {banner.type}</span>
                  </div>
                  <h3 className="text-base font-bold text-foreground">{banner.title}</h3>
                  <p className="text-xs text-muted-foreground">
                    {banner.subtitle}<span className="text-primary font-semibold">{banner.reward}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
          {/* Dots */}
          <div className="flex justify-center gap-1.5 mt-2">
            {banners.map((_, index) => (
              <button
                key={index}
                onClick={() => setActiveBanner(index)}
                className={`w-1.5 h-1.5 rounded-full transition-all ${
                  activeBanner === index ? "bg-primary w-3" : "bg-muted-foreground/30"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Features Grid Row 1 */}
        <div className="px-4 mt-5 grid grid-cols-5 gap-2">
          {features1.map((feature) => {
            const Icon = feature.icon;
            return (
              <button
                key={feature.id}
                className="flex flex-col items-center gap-1.5 py-2"
              >
                <div className={`w-12 h-12 rounded-xl ${feature.bgColor} flex items-center justify-center`}>
                  <Icon className={`w-6 h-6 ${feature.color}`} />
                </div>
                <span className="text-[10px] text-muted-foreground font-medium">{feature.label}</span>
              </button>
            );
          })}
        </div>

        {/* Features Grid Row 2 */}
        <div className="px-4 mt-2 grid grid-cols-5 gap-2">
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
                className="flex flex-col items-center gap-1.5 py-2 relative"
              >
                <div className={`w-12 h-12 rounded-xl ${feature.bgColor} flex items-center justify-center`}>
                  <Icon className={`w-6 h-6 ${feature.color}`} />
                </div>
                <span className="text-[10px] text-muted-foreground font-medium">{feature.label}</span>
                {feature.badge && (
                  <span className="absolute top-0 right-1 text-[8px] bg-danger text-white px-1.5 py-0.5 rounded font-bold">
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
            <h3 className="text-base font-bold text-foreground">Markets</h3>
            <button 
              onClick={() => onTabChange("exchange")}
              className="text-xs text-primary"
            >
              See all &gt;
            </button>
          </div>

          {/* Filter Tabs */}
          <div className="flex gap-2 mb-4">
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
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                    activeFilter === filter.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-card border border-border text-muted-foreground"
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {filter.label}
                </button>
              );
            })}
          </div>

          {/* Horizontal Token Cards */}
          <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-3">
            {isLoading ? (
              [1, 2, 3].map(i => (
                <div key={i} className="min-w-[130px] bg-card rounded-xl p-3 animate-pulse border border-border">
                  <div className="h-4 bg-muted rounded w-12 mb-2" />
                  <div className="h-5 bg-muted rounded w-16 mb-1" />
                  <div className="h-3 bg-muted rounded w-10" />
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
                    className="min-w-[130px] bg-card rounded-xl p-3 border border-border hover:border-primary/50 transition-all"
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <div className={`w-7 h-7 rounded-full ${isPositive ? 'bg-success/20' : 'bg-danger/20'} flex items-center justify-center text-xs font-bold ${isPositive ? 'text-success' : 'text-danger'}`}>
                        {token.symbol.slice(0, 2)}
                      </div>
                      <span className="text-sm font-semibold text-foreground">{token.symbol}</span>
                    </div>
                    <div className="text-base font-bold text-foreground">
                      ${formatPrice(price)}
                    </div>
                    <div className={`text-xs flex items-center gap-0.5 ${isPositive ? "text-success" : "text-danger"}`}>
                      {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {isPositive ? "+" : ""}{change.toFixed(2)}%
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Token List */}
          <div className="mt-4">
            {/* Header */}
            <div className="flex items-center justify-between px-2 py-2 text-[10px] text-muted-foreground uppercase tracking-wider">
              <span className="flex-1">Pair</span>
              <span className="w-20 text-right">Price</span>
              <span className="w-16 text-right">24H</span>
            </div>

            {/* List */}
            <div className="space-y-1">
              {filteredTokens.map((token) => {
                const price = parseFloat(token.current_price || token.market_price || 0);
                const change = priceChanges[token.id] ?? parseFloat(token.price_change_24h || 0);
                const volume = parseFloat(token.volume_24h || 0);
                const isPositive = change >= 0;

                return (
                  <button
                    key={token.id}
                    onClick={() => handleTradeClick(token)}
                    className="w-full flex items-center justify-between py-3 px-2 rounded-xl hover:bg-secondary/30 transition-colors"
                  >
                    <div className="flex items-center gap-3 flex-1">
                      <div className={`w-8 h-8 rounded-full ${isPositive ? 'bg-success/20' : 'bg-danger/20'} flex items-center justify-center text-xs font-bold ${isPositive ? 'text-success' : 'text-danger'}`}>
                        {token.symbol.slice(0, 2)}
                      </div>
                      <div className="text-left">
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-semibold text-foreground">{token.symbol}</span>
                          <span className="text-[10px] text-muted-foreground">/USDT</span>
                        </div>
                        <div className="text-[10px] text-muted-foreground">${formatNumber(volume)} vol</div>
                      </div>
                    </div>
                    <div className="w-20 text-right">
                      <span className="text-sm font-semibold text-foreground">${formatPrice(price)}</span>
                    </div>
                    <div className="w-16 text-right">
                      <span className={`text-xs px-2 py-1 rounded ${
                        isPositive 
                          ? "bg-success/20 text-success" 
                          : "bg-danger/20 text-danger"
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
