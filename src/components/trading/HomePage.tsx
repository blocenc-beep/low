import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { 
  TrendingUp, Search, PiggyBank, DollarSign, Coins, 
  Building2, Pickaxe, Gift, Ticket, Users, Rocket, LayoutGrid,
  Flame, TrendingDown, Sparkles, Zap, Shield, Heart, Star,
  Trophy, Target, Gamepad2, Crown, Gem, Lock, Clock, Percent,
  CreditCard, BadgeDollarSign, Banknote, HandCoins, CircleDollarSign,
  Bitcoin, X, User, Bell, Eye, ArrowLeftRight
} from "lucide-react";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ProfileSettingsSheet } from "./ProfileSettingsSheet";
import { ReferralCard } from "./ReferralCard";
import type { TokenListItem } from "@/types/trading";

interface HomePageProps {
  onSelectToken: (token: TokenListItem | null) => void;
  onTabChange: (tab: string) => void;
  onDepositClick: () => void;
  onRewardsClick?: () => void;
  onEarnSectionNavigate?: (section: string) => void;
  onWalletClick?: () => void;
  onBankingClick?: (section: "savings" | "credit") => void;
  onLogout?: () => void;
  onMiningClick?: () => void;
  onLaunchpadClick?: () => void;
}

export const HomePage = ({ onSelectToken, onTabChange, onDepositClick, onRewardsClick, onEarnSectionNavigate, onWalletClick, onBankingClick, onLogout, onMiningClick, onLaunchpadClick }: HomePageProps) => {
  const navigate = useNavigate();
  const [tokens, setTokens] = useState<TokenListItem[]>([]);
  const [priceChanges, setPriceChanges] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState("hot");
  const [userBalance, setUserBalance] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [holdingsCount, setHoldingsCount] = useState(0);
  const [tradesCount, setTradesCount] = useState(0);
  const [totalProfit, setTotalProfit] = useState(0);
  const [activeBanner, setActiveBanner] = useState(0);
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showInviteSheet, setShowInviteSheet] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [hasNewTokens, setHasNewTokens] = useState(false);
  const [featureClicks, setFeatureClicks] = useState<Record<string, number>>(() => {
    const saved = localStorage.getItem('feature_clicks');
    return saved ? JSON.parse(saved) : {};
  });

  // Get the hottest feature (most clicked)
  const getHottestFeature = () => {
    const allFeatureIds = ["savings", "rain", "coinflip", "bank", "mining", "rewards", "lottery", "invite", "launchpad"];
    let maxClicks = 0;
    let hottestId = "lottery"; // default
    allFeatureIds.forEach(id => {
      if ((featureClicks[id] || 0) > maxClicks) {
        maxClicks = featureClicks[id];
        hottestId = id;
      }
    });
    return hottestId;
  };

  const trackFeatureClick = (featureId: string) => {
    setFeatureClicks(prev => {
      const updated = { ...prev, [featureId]: (prev[featureId] || 0) + 1 };
      localStorage.setItem('feature_clicks', JSON.stringify(updated));
      return updated;
    });
  };

  // More features list - Coming Soon items
  const moreFeatures = [
    { id: "staking", label: "Staking", icon: Lock, color: "text-blue-400", bgColor: "bg-blue-400/20", desc: "Earn passive income" },
    { id: "nft", label: "NFT Market", icon: Gem, color: "text-purple-400", bgColor: "bg-purple-400/20", desc: "Buy & sell NFTs" },
    { id: "futures", label: "Futures", icon: Target, color: "text-orange-400", bgColor: "bg-orange-400/20", desc: "Leverage trading" },
    { id: "options", label: "Options", icon: Zap, color: "text-yellow-400", bgColor: "bg-yellow-400/20", desc: "Call & Put options" },
    { id: "p2p", label: "P2P Trading", icon: Users, color: "text-green-400", bgColor: "bg-green-400/20", desc: "Trade with peers" },
    { id: "lending", label: "Lending", icon: HandCoins, color: "text-cyan-400", bgColor: "bg-cyan-400/20", desc: "Lend & borrow" },
    { id: "insurance", label: "Insurance", icon: Shield, color: "text-indigo-400", bgColor: "bg-indigo-400/20", desc: "Protect your assets" },
    { id: "card", label: "Crypto Card", icon: CreditCard, color: "text-pink-400", bgColor: "bg-pink-400/20", desc: "Spend anywhere" },
    { id: "airdrop", label: "Airdrops", icon: Gift, color: "text-rose-400", bgColor: "bg-rose-400/20", desc: "Free token drops" },
    { id: "vip", label: "VIP Club", icon: Crown, color: "text-amber-400", bgColor: "bg-amber-400/20", desc: "Exclusive rewards" },
    { id: "prediction", label: "Predictions", icon: Target, color: "text-violet-400", bgColor: "bg-violet-400/20", desc: "Predict & win" },
    { id: "casino", label: "Mini Games", icon: Gamepad2, color: "text-red-400", bgColor: "bg-red-400/20", desc: "Play & earn" },
    { id: "jackpot", label: "Jackpot", icon: Trophy, color: "text-yellow-500", bgColor: "bg-yellow-500/20", desc: "Win big prizes" },
    { id: "referral", label: "Referrals", icon: Users, color: "text-teal-400", bgColor: "bg-teal-400/20", desc: "Invite & earn" },
    { id: "cashback", label: "Cashback", icon: Percent, color: "text-lime-400", bgColor: "bg-lime-400/20", desc: "Get rewards back" },
    { id: "flash", label: "Flash Loans", icon: Zap, color: "text-orange-500", bgColor: "bg-orange-500/20", desc: "Instant liquidity" },
    { id: "dao", label: "DAO", icon: Users, color: "text-sky-400", bgColor: "bg-sky-400/20", desc: "Governance voting" },
    { id: "copy", label: "Copy Trade", icon: TrendingUp, color: "text-emerald-400", bgColor: "bg-emerald-400/20", desc: "Follow top traders" },
    { id: "bot", label: "Trading Bot", icon: Sparkles, color: "text-fuchsia-400", bgColor: "bg-fuchsia-400/20", desc: "Automated trading" },
    { id: "charity", label: "Charity", icon: Heart, color: "text-pink-500", bgColor: "bg-pink-500/20", desc: "Donate & help" },
  ];

  // Realtime subscription for token updates - ultra low data (signal-based)
  useEffect(() => {
    loadTokens();
    loadUserStats();

    // Realtime: subscribe to tokens table changes as lightweight signal
    let refetchTimeout: NodeJS.Timeout | null = null;
    const channel = supabase
      .channel('homepage-tokens')
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'tokens',
      }, (payload) => {
        // Throttled update: debounce 500ms to batch rapid changes
        if (refetchTimeout) clearTimeout(refetchTimeout);
        refetchTimeout = setTimeout(() => {
          // Direct state update from payload - NO refetch needed!
          setTokens(prev => prev.map(t => 
            t.id === payload.new.id ? { ...t, ...payload.new } : t
          ));
          setPriceChanges(prev => ({
            ...prev,
            [payload.new.id]: parseFloat(String(payload.new.price_change_24h || 0))
          }));
        }, 500);
      })
      .subscribe();

    // Fallback poll every 2 minutes (120s) when tab is visible
    const pollInterval = setInterval(() => {
      if (!document.hidden) loadTokens();
    }, 120000);

    return () => {
      channel.unsubscribe();
      if (refetchTimeout) clearTimeout(refetchTimeout);
      clearInterval(pollInterval);
    };
  }, []);

  const loadUserStats = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      setUserId(user.id);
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
      
      // Check for new tokens (created within last 24 hours)
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const newTokensExist = data.some(token => 
        token.created_at && new Date(token.created_at) > oneDayAgo
      );
      setHasNewTokens(newTokensExist);
    }
    setIsLoading(false);
  };

  const handleTradeClick = (token: TokenListItem) => {
    onSelectToken(token);
    onTabChange("exchange");
  };

  const getFilteredTokens = () => {
    let result = tokens;
    
    // Apply search filter first
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter(token => 
        token.name?.toLowerCase().includes(query) || 
        token.symbol?.toLowerCase().includes(query)
      );
    }
    
    // Then apply sorting
    if (activeFilter === "gainers") {
      return [...result].sort((a, b) => {
        const changeA = priceChanges[a.id] ?? parseFloat(String(a.price_change_24h || 0));
        const changeB = priceChanges[b.id] ?? parseFloat(String(b.price_change_24h || 0));
        return changeB - changeA;
      });
    }
    if (activeFilter === "new") {
      return [...result].sort((a, b) => 
        new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
      );
    }
    return result;
  };

  const hottestFeature = getHottestFeature();

  // Row 1: Primary functional features (5 items) - Premium glass design
  const features1 = [
    { id: "lottery", label: "Jackpot", icon: Trophy, color: "text-yellow-400", bgColor: "bg-gradient-to-br from-yellow-500/30 via-amber-500/20 to-orange-500/15 border border-yellow-500/30 shadow-lg shadow-yellow-500/10", badge: "🔥", badgeColor: "bg-gradient-to-r from-orange-500 to-red-500" },
    { id: "rain", label: "Watch & Earn", icon: Eye, color: "text-emerald-400", bgColor: "bg-gradient-to-br from-emerald-500/30 via-green-500/20 to-teal-500/15 border border-emerald-500/30 shadow-lg shadow-emerald-500/10", badge: "FREE", badgeColor: "bg-gradient-to-r from-emerald-500 to-green-600" },
    { id: "coinflip", label: "Coin Flip", icon: Coins, color: "text-amber-400", bgColor: "bg-gradient-to-br from-amber-500/30 via-yellow-500/20 to-orange-500/15 border border-amber-500/30 shadow-lg shadow-amber-500/10", badge: "2x", badgeColor: "bg-gradient-to-r from-amber-500 to-orange-500" },
    { id: "savings", label: "Vault", icon: Lock, color: "text-sky-400", bgColor: "bg-gradient-to-br from-sky-500/30 via-blue-500/20 to-cyan-500/15 border border-sky-500/30 shadow-lg shadow-sky-500/10", badge: "8%", badgeColor: "bg-gradient-to-r from-sky-500 to-blue-600" },
    { id: "bank", label: "Credit", icon: CreditCard, color: "text-violet-400", bgColor: "bg-gradient-to-br from-violet-500/30 via-purple-500/20 to-indigo-500/15 border border-violet-500/30 shadow-lg shadow-violet-500/10", badge: "NEW", badgeColor: "bg-gradient-to-r from-violet-500 to-purple-600" },
  ];

  // Row 2: Secondary features (5 items)
  const features2 = [
    { id: "mining", label: "Mining", icon: Pickaxe, color: "text-orange-400", bgColor: "bg-gradient-to-br from-orange-500/30 via-amber-500/20 to-yellow-500/15 border border-orange-500/30 shadow-lg shadow-orange-500/10", badge: "⛏️", badgeColor: "bg-gradient-to-r from-orange-500 to-amber-600" },
    { id: "rewards", label: "Rewards", icon: Gift, color: "text-pink-400", bgColor: "bg-gradient-to-br from-pink-500/30 via-rose-500/20 to-red-500/15 border border-pink-500/30 shadow-lg shadow-pink-500/10", badge: "🎁", badgeColor: "bg-gradient-to-r from-pink-500 to-rose-600" },
    { id: "invite", label: "Referral", icon: Users, color: "text-indigo-400", bgColor: "bg-gradient-to-br from-indigo-500/30 via-blue-500/20 to-purple-500/15 border border-indigo-500/30 shadow-lg shadow-indigo-500/10", badge: "$10", badgeColor: "bg-gradient-to-r from-indigo-500 to-blue-600" },
    { id: "launchpad", label: "Launch", icon: Rocket, color: "text-cyan-400", bgColor: "bg-gradient-to-br from-cyan-500/30 via-teal-500/20 to-blue-500/15 border border-cyan-500/30 shadow-lg shadow-cyan-500/10", badge: "🚀", badgeColor: "bg-gradient-to-r from-cyan-500 to-teal-600" },
    { id: "more", label: "More", icon: LayoutGrid, color: "text-slate-400", bgColor: "bg-gradient-to-br from-slate-500/25 via-gray-500/15 to-zinc-500/10 border border-slate-500/20", badge: "20+", badgeColor: "bg-gradient-to-r from-slate-500 to-gray-600" },
  ];
  
  // Row 3: Additional features (NEW ROW!)
  const features3 = [
    { id: "staking", label: "Staking", icon: TrendingUp, color: "text-teal-400", bgColor: "bg-gradient-to-br from-teal-500/30 via-emerald-500/20 to-green-500/15 border border-teal-500/30 shadow-lg shadow-teal-500/10", badge: "APY", badgeColor: "bg-gradient-to-r from-teal-500 to-emerald-600" },
    { id: "prediction", label: "Predict", icon: Target, color: "text-purple-400", bgColor: "bg-gradient-to-br from-purple-500/30 via-violet-500/20 to-indigo-500/15 border border-purple-500/30 shadow-lg shadow-purple-500/10", badge: "WIN", badgeColor: "bg-gradient-to-r from-purple-500 to-violet-600" },
    { id: "airdrop", label: "Airdrop", icon: Sparkles, color: "text-rose-400", bgColor: "bg-gradient-to-br from-rose-500/30 via-pink-500/20 to-red-500/15 border border-rose-500/30 shadow-lg shadow-rose-500/10", badge: "🪂", badgeColor: "bg-gradient-to-r from-rose-500 to-pink-600" },
    { id: "nft", label: "NFTs", icon: Gem, color: "text-fuchsia-400", bgColor: "bg-gradient-to-br from-fuchsia-500/30 via-pink-500/20 to-purple-500/15 border border-fuchsia-500/30 shadow-lg shadow-fuchsia-500/10", badge: "ART", badgeColor: "bg-gradient-to-r from-fuchsia-500 to-pink-600" },
    { id: "p2p", label: "P2P", icon: ArrowLeftRight, color: "text-lime-400", bgColor: "bg-gradient-to-br from-lime-500/30 via-green-500/20 to-emerald-500/15 border border-lime-500/30 shadow-lg shadow-lime-500/10", badge: "FAST", badgeColor: "bg-gradient-to-r from-lime-500 to-green-600" },
  ];

  // Banner auto-rotation - SLOWER speed (6 seconds)
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveBanner((prev) => (prev + 1) % 6);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  const banners = [
    { 
      id: "lottery",
      title: "Win Big Jackpot", 
      subtitle: "Try your luck today", 
      badge: "LIVE",
      gradient: "from-indigo-500/70 to-purple-600/60",
      icon: Ticket,
      accent: "text-indigo-100/70"
    },
    { 
      id: "rain",
      title: "Watch & Earn", 
      subtitle: "Free $8 rewards", 
      badge: "FREE",
      gradient: "from-teal-500/70 to-emerald-600/60",
      icon: DollarSign,
      accent: "text-teal-100/70"
    },
    { 
      id: "coinflip",
      title: "Coin Flip", 
      subtitle: "50/50 double up", 
      badge: "HOT",
      gradient: "from-amber-400/65 to-orange-500/55",
      icon: Coins,
      accent: "text-amber-100/70"
    },
    { 
      id: "savings",
      title: "Savings Vault", 
      subtitle: "Earn up to 8% APY", 
      badge: "SAFE",
      gradient: "from-sky-500/70 to-cyan-600/60",
      icon: PiggyBank,
      accent: "text-sky-100/70"
    },
    { 
      id: "bank",
      title: "Credit Line", 
      subtitle: "Instant loans 75% LTV", 
      badge: "NEW",
      gradient: "from-blue-500/70 to-slate-600/60",
      icon: Building2,
      accent: "text-blue-100/70"
    },
    { 
      id: "mining",
      title: "Cloud Mining", 
      subtitle: "Passive crypto income", 
      badge: "SOON",
      gradient: "from-slate-500/60 to-zinc-600/50",
      icon: Pickaxe,
      accent: "text-slate-200/60"
    },
  ];

  const filteredTokens = getFilteredTokens();

  return (
    <>
    <ScrollArea className="h-full w-full bg-background">
      <div className="pb-24 w-full max-w-full overflow-x-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3">
          <button 
            onClick={() => setShowProfileModal(true)}
            className="group relative w-10 h-10 rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 flex items-center justify-center hover:bg-card hover:border-border hover:shadow-lg hover:shadow-black/10 transition-all duration-200"
          >
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary/30 to-primary/50 border border-primary/40 flex items-center justify-center group-hover:scale-105 transition-transform">
              <User className="w-3.5 h-3.5 text-primary" />
            </div>
          </button>
          
          <div className="flex-1 mx-3">
            <div className="flex items-center gap-2 bg-card/80 backdrop-blur-sm border border-border/60 rounded-lg px-3 py-2 shadow-inner">
              <Search className="w-4 h-4 text-muted-foreground" />
              <input 
                type="text" 
                placeholder="Search tokens..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none flex-1"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery("")}
                  className="p-0.5 rounded-full hover:bg-muted/50 transition-colors"
                >
                  <X className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
              )}
            </div>
          </div>
          
          {!userId ? (
            <button 
              onClick={() => navigate('/auth')}
              className="bg-primary text-primary-foreground px-4 py-2 rounded-full text-xs font-semibold shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 transition-shadow"
            >
              Login
            </button>
          ) : (
            <button 
              className="group relative w-10 h-10 rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 flex items-center justify-center hover:bg-card hover:border-border hover:shadow-lg hover:shadow-black/10 transition-all duration-200"
            >
              <Bell className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-colors" />
              {/* Notification dot with glow */}
              <span className="absolute top-1 right-1 w-2 h-2 bg-primary rounded-full shadow-lg shadow-primary/50">
                <span className="absolute inset-0 bg-primary rounded-full animate-ping opacity-75" />
              </span>
            </button>
          )}
        </div>

        {/* Balance Card - Enhanced depth */}
        <div className="mx-4 mt-2 bg-gradient-to-br from-card to-card/80 border border-border/60 rounded-xl p-4 shadow-lg shadow-black/5 backdrop-blur-sm">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs text-muted-foreground uppercase tracking-wide">Balance</span>
              <p className="text-2xl font-bold text-foreground drop-shadow-sm">${formatNumber(userBalance)}</p>
            </div>
            <div className="flex gap-6">
              <div className="text-center">
                <span className="text-lg font-bold text-foreground">{holdingsCount}</span>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Holdings</p>
              </div>
              <div className="text-center">
                <span className="text-lg font-bold text-foreground">${formatNumber(totalProfit)}</span>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Profit</p>
              </div>
              <div className="text-center">
                <span className="text-lg font-bold text-foreground">{tradesCount}</span>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Trades</p>
              </div>
            </div>
          </div>
        </div>

        {/* Promotional Ads Carousel - Compact & Professional */}
        <div className="mx-4 mt-3">
          <div className="relative overflow-hidden rounded-xl">
            {banners.map((banner, index) => {
              const BannerIcon = banner.icon;
              return (
                <button 
                  key={banner.id}
                  onClick={() => {
                    if (banner.id === "lottery" && onEarnSectionNavigate) {
                      onEarnSectionNavigate("lottery");
                    } else if (banner.id === "rain" && onEarnSectionNavigate) {
                      onEarnSectionNavigate("rain");
                    } else if (banner.id === "coinflip" && onEarnSectionNavigate) {
                      onEarnSectionNavigate("coinflip");
                    } else if (banner.id === "savings" && onBankingClick) {
                      onBankingClick("savings");
                    } else if (banner.id === "bank" && onBankingClick) {
                      onBankingClick("credit");
                    }
                  }}
                  className={`${activeBanner === index ? "flex" : "hidden"} w-full bg-gradient-to-r ${banner.gradient} px-4 py-3 items-center gap-3 text-left transition-all duration-500`}
                >
                  {/* Icon - Left side, smaller */}
                  <div className="w-10 h-10 bg-white/15 rounded-xl flex items-center justify-center flex-shrink-0">
                    <BannerIcon className="w-5 h-5 text-white" />
                  </div>
                  
                  {/* Content - Compact */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-white truncate">{banner.title}</h3>
                      <span className="px-1.5 py-0.5 text-[8px] font-bold bg-white/20 rounded text-white/90 uppercase flex-shrink-0">
                        {banner.badge}
                      </span>
                    </div>
                    <p className={`text-[11px] ${banner.accent} truncate`}>{banner.subtitle}</p>
                  </div>
                  
                  {/* Arrow indicator */}
                  <div className="w-6 h-6 bg-white/10 rounded-full flex items-center justify-center flex-shrink-0">
                    <Zap className="w-3 h-3 text-white/80" />
                  </div>
                </button>
              );
            })}
          </div>
          
          {/* Dots - Smaller */}
          <div className="flex justify-center gap-1.5 mt-2">
            {banners.map((banner, index) => (
              <button
                key={banner.id}
                onClick={() => setActiveBanner(index)}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  activeBanner === index 
                    ? "bg-primary w-4" 
                    : "bg-muted-foreground/20 w-1.5 hover:bg-muted-foreground/40"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Features Grid Row 1 - Premium Glass Design */}
        <div className="px-4 mt-5 grid grid-cols-5 gap-3">
          {features1.map((feature) => {
            const Icon = feature.icon;
            const isHot = hottestFeature === feature.id;
            return (
              <button
                key={feature.id}
                onClick={() => {
                  trackFeatureClick(feature.id);
                  if (feature.id === "savings" && onBankingClick) {
                    onBankingClick("savings");
                  } else if (feature.id === "bank" && onBankingClick) {
                    onBankingClick("credit");
                  } else if (feature.id === "rain" && onEarnSectionNavigate) {
                    onEarnSectionNavigate("rain");
                  } else if (feature.id === "coinflip" && onEarnSectionNavigate) {
                    onEarnSectionNavigate("coinflip");
                  } else if (feature.id === "lottery" && onEarnSectionNavigate) {
                    onEarnSectionNavigate("lottery");
                  }
                }}
                className="flex flex-col items-center gap-1.5 py-2 group relative"
              >
                {/* Badge on top-right */}
                {feature.badge && (
                  <div className="absolute -top-0.5 -right-0.5 z-10">
                    <div className={`px-1.5 py-0.5 ${feature.badgeColor} rounded-full shadow-lg`}>
                      <span className="text-[8px] font-bold text-white">{feature.badge}</span>
                    </div>
                  </div>
                )}
                {/* Hot indicator */}
                {isHot && (
                  <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-20">
                    <div className="w-2 h-2 bg-red-500 rounded-full animate-ping" />
                  </div>
                )}
                <div className={`w-14 h-14 rounded-2xl ${feature.bgColor} flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-active:scale-95 ${isHot ? 'ring-2 ring-orange-500/60 ring-offset-2 ring-offset-background' : ''}`}>
                  <Icon className={`w-7 h-7 ${feature.color} drop-shadow-lg`} />
                </div>
                <span className="text-[10px] text-muted-foreground font-semibold group-hover:text-foreground transition-colors">{feature.label}</span>
              </button>
            );
          })}
        </div>

        {/* Features Grid Row 2 */}
        <div className="px-4 mt-3 grid grid-cols-5 gap-3">
          {features2.map((feature) => {
            const Icon = feature.icon;
            const isHot = hottestFeature === feature.id;
            return (
              <button
                key={feature.id}
                onClick={() => {
                  if (feature.id !== "more") trackFeatureClick(feature.id);
                  if (feature.id === "more") {
                    setShowMoreSheet(true);
                  } else if (feature.id === "invite") {
                    setShowInviteSheet(true);
                  } else if (feature.id === "rewards" && onRewardsClick) {
                    onRewardsClick();
                  } else if (feature.id === "mining") {
                    if (onMiningClick) {
                      onMiningClick();
                    }
                  } else if (feature.id === "launchpad" && onLaunchpadClick) {
                    onLaunchpadClick();
                  }
                }}
                className="flex flex-col items-center gap-1.5 py-2 relative group"
              >
                {/* Badge on top-right */}
                {feature.badge && (
                  <div className="absolute -top-0.5 -right-0.5 z-10">
                    <div className={`px-1.5 py-0.5 ${feature.badgeColor} rounded-full shadow-lg`}>
                      <span className="text-[8px] font-bold text-white">{feature.badge}</span>
                    </div>
                  </div>
                )}
                {/* Hot indicator */}
                {isHot && (
                  <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-20">
                    <div className="w-2 h-2 bg-red-500 rounded-full animate-ping" />
                  </div>
                )}
                <div className={`w-14 h-14 rounded-2xl ${feature.bgColor} flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-active:scale-95 ${isHot ? 'ring-2 ring-orange-500/60 ring-offset-2 ring-offset-background' : ''}`}>
                  <Icon className={`w-7 h-7 ${feature.color} drop-shadow-lg`} />
                </div>
                <span className="text-[10px] font-semibold text-muted-foreground group-hover:text-foreground transition-colors">{feature.label}</span>
              </button>
            );
          })}
        </div>

        {/* Features Grid Row 3 - NEW! */}
        <div className="px-4 mt-3 grid grid-cols-5 gap-3">
          {features3.map((feature) => {
            const Icon = feature.icon;
            return (
              <button
                key={feature.id}
                onClick={() => {
                  trackFeatureClick(feature.id);
                  // Coming soon features - show toast
                  if (["staking", "prediction", "airdrop", "nft", "p2p"].includes(feature.id)) {
                    setShowMoreSheet(true);
                  }
                }}
                className="flex flex-col items-center gap-1.5 py-2 relative group"
              >
                {/* Badge on top-right */}
                {feature.badge && (
                  <div className="absolute -top-0.5 -right-0.5 z-10">
                    <div className={`px-1.5 py-0.5 ${feature.badgeColor} rounded-full shadow-lg`}>
                      <span className="text-[8px] font-bold text-white">{feature.badge}</span>
                    </div>
                  </div>
                )}
                <div className={`w-14 h-14 rounded-2xl ${feature.bgColor} flex items-center justify-center transition-all duration-300 group-hover:scale-110 group-active:scale-95`}>
                  <Icon className={`w-7 h-7 ${feature.color} drop-shadow-lg`} />
                </div>
                <span className="text-[10px] font-semibold text-muted-foreground group-hover:text-foreground transition-colors">{feature.label}</span>
              </button>
            );
          })}
        </div>

        {/* Markets Section */}
        <div className="mt-6 px-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-foreground drop-shadow-sm">Markets</h3>
            <button 
              onClick={() => onTabChange("exchange")}
              className="text-xs text-primary font-medium hover:text-primary/80 transition-colors"
            >
              See all &gt;
            </button>
          </div>

          {/* Filter Tabs - Enhanced styling */}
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
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200 ${
                    activeFilter === filter.id
                      ? "bg-primary text-primary-foreground shadow-md shadow-primary/30"
                      : "bg-card/80 border border-border/60 text-muted-foreground hover:border-border hover:text-foreground"
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {filter.label}
                </button>
              );
            })}
          </div>

          {/* Horizontal Token Cards - Swipeable */}
          <div className="relative w-full max-w-full">
            <div 
              className="flex gap-2 overflow-x-auto scrollbar-hide pb-3 snap-x snap-mandatory -mx-4 px-4"
              style={{ 
                scrollbarWidth: 'none', 
                msOverflowStyle: 'none',
                WebkitOverflowScrolling: 'touch'
              }}
            >
              {isLoading ? (
                [1, 2, 3].map(i => (
                  <div key={i} className="min-w-[110px] w-[110px] flex-shrink-0 bg-card rounded-xl p-3 animate-pulse border border-border shadow-sm snap-start">
                    <div className="h-4 bg-muted rounded w-12 mb-2" />
                    <div className="h-5 bg-muted rounded w-16 mb-1" />
                    <div className="h-3 bg-muted rounded w-10" />
                  </div>
                ))
              ) : (
              filteredTokens.map((token) => {
                  const price = parseFloat(String(token.current_price || token.market_price || 0));
                  const change = parseFloat(String(token.price_change_24h || 0));
                  const isPositive = change >= 0;

                  return (
                    <button 
                      key={token.id}
                      onClick={() => handleTradeClick(token)}
                      className="min-w-[110px] w-[110px] flex-shrink-0 bg-gradient-to-br from-card to-card/80 rounded-xl p-2.5 border border-border/60 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/10 transition-all duration-200 group snap-start"
                    >
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <div className={`w-5 h-5 rounded-full ${isPositive ? 'bg-success/20' : 'bg-danger/20'} flex items-center justify-center text-[9px] font-bold ${isPositive ? 'text-success' : 'text-danger'} shadow-sm`}>
                          {token.symbol.slice(0, 2)}
                        </div>
                        <span className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors truncate">{token.symbol}</span>
                      </div>
                      <div className="text-sm font-bold text-foreground tabular-nums truncate">
                        ${formatPrice(price)}
                      </div>
                      <div className={`text-[10px] flex items-center gap-0.5 tabular-nums ${isPositive ? "text-success" : "text-danger"}`}>
                        {isPositive ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                        {isPositive ? "+" : ""}{change.toFixed(2)}%
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Token List - Enhanced styling */}
          <div className="mt-4">
            {/* Header */}
            <div className="flex items-center justify-between px-2 py-2 text-[10px] text-muted-foreground uppercase tracking-wider font-medium border-b border-border/40">
              <span className="flex-1">Pair</span>
              <span className="w-20 text-right">Price</span>
              <span className="w-16 text-right">24H</span>
            </div>

            {/* List */}
            <div className="space-y-0.5">
              {filteredTokens.map((token) => {
                const price = parseFloat(String(token.current_price || token.market_price || 0));
                const change = parseFloat(String(token.price_change_24h || 0));
                const volume = parseFloat(String(token.volume_24h || 0));
                const isPositive = change >= 0;

                return (
                  <button
                    key={token.id}
                    onClick={() => handleTradeClick(token)}
                    className="w-full flex items-center justify-between py-3 px-2 rounded-xl hover:bg-secondary/40 active:bg-secondary/60 transition-all duration-150 group"
                  >
                    <div className="flex items-center gap-3 flex-1">
                      <div className={`w-8 h-8 rounded-full ${isPositive ? 'bg-success/20' : 'bg-danger/20'} flex items-center justify-center text-xs font-bold ${isPositive ? 'text-success' : 'text-danger'} shadow-sm ring-1 ring-inset ${isPositive ? 'ring-success/20' : 'ring-danger/20'}`}>
                        {token.symbol.slice(0, 2)}
                      </div>
                      <div className="text-left">
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{token.symbol}</span>
                          <span className="text-[10px] text-muted-foreground/80">/USDT</span>
                        </div>
                        <div className="text-[10px] text-muted-foreground/70">${formatNumber(volume)} vol</div>
                      </div>
                    </div>
                    <div className="w-20 text-right">
                      <span className="text-sm font-semibold text-foreground tabular-nums">${formatPrice(price)}</span>
                    </div>
                    <div className="w-16 text-right">
                      <span className={`text-xs px-2 py-1 rounded-md font-medium tabular-nums ${
                        isPositive 
                          ? "bg-success/15 text-success shadow-sm shadow-success/10" 
                          : "bg-danger/15 text-danger shadow-sm shadow-danger/10"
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

    {/* More Features Sheet */}
    <Sheet open={showMoreSheet} onOpenChange={setShowMoreSheet}>
      <SheetContent side="bottom" className="h-[85vh] rounded-t-3xl bg-background border-t border-border">
        <SheetHeader className="pb-4 border-b border-border">
          <div className="flex items-center justify-between">
            <SheetTitle className="text-xl font-bold">More Features</SheetTitle>
            <button 
              onClick={() => setShowMoreSheet(false)}
              className="w-8 h-8 rounded-full bg-muted flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </SheetHeader>
        
        <ScrollArea className="h-[calc(85vh-80px)] mt-4">
          <div className="grid grid-cols-4 gap-3 pb-8">
            {moreFeatures.map((feature) => {
              const Icon = feature.icon;
              return (
                <button
                  key={feature.id}
                  className="flex flex-col items-center gap-2 p-3 rounded-xl bg-card border border-border hover:border-primary/30 transition-all group relative"
                >
                  {/* Coming Soon Badge */}
                  <div className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded text-[7px] font-bold bg-muted text-muted-foreground border border-border">
                    SOON
                  </div>
                  
                  <div className={`w-12 h-12 rounded-xl ${feature.bgColor} flex items-center justify-center shadow-md group-hover:shadow-lg transition-all opacity-70 group-hover:opacity-100`}>
                    <Icon className={`w-6 h-6 ${feature.color}`} />
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-medium text-foreground/80">{feature.label}</div>
                    <div className="text-[9px] text-muted-foreground mt-0.5 line-clamp-1">{feature.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
          
          {/* Footer note */}
          <div className="text-center pb-6">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20">
              <Sparkles className="w-4 h-4 text-primary" />
              <span className="text-xs text-primary font-medium">More features coming soon!</span>
            </div>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>

    {/* Profile Modal */}
    {userId && (
      <ProfileSettingsSheet
        open={showProfileModal}
        setOpen={setShowProfileModal}
        userId={userId}
        balance={userBalance}
        onLogout={onLogout || (() => {})}
      />
    )}

    {/* Invite Sheet */}
    <Sheet open={showInviteSheet} onOpenChange={setShowInviteSheet}>
      <SheetContent side="bottom" className="h-auto max-h-[85vh] rounded-t-[2.5rem] px-0 pt-0 pb-8 bg-background border-t border-border/30">
        <SheetTitle className="sr-only">Invite Friends</SheetTitle>
        {/* Handle bar */}
        <div className="flex justify-center pt-4 pb-2">
          <div className="w-12 h-1.5 rounded-full bg-muted-foreground/30" />
        </div>
        
        <div className="px-5">
          <ReferralCard userId={userId} />
        </div>
      </SheetContent>
    </Sheet>
    </>
  );
};
