import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { getLevelColor, getLevelGlow } from "@/lib/imageCompression";
import { 
  TrendingUp, Search, PiggyBank, DollarSign, Coins, 
  Building2, Pickaxe, Gift, Ticket, Users, Rocket, LayoutGrid,
  Flame, TrendingDown, Sparkles, Zap, Shield, Heart, Star,
  Trophy, Target, Gamepad2, Crown, Gem, Lock, Clock, Percent,
  CreditCard, BadgeDollarSign, Banknote, HandCoins, CircleDollarSign,
  Bitcoin, X, User, Bell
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
  const [userLevel, setUserLevel] = useState(1);
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | null>(null);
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
        .select("balance, level, avatar_url")
        .eq("id", user.id)
        .single();
      
      if (profile) {
        setUserBalance(profile.balance || 0);
        setUserLevel(profile.level || 1);
        setUserAvatarUrl(profile.avatar_url || null);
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

  // Row 1: 💰 EARN MONEY - Features that help users earn/save
  const features1 = [
    { id: "savings", label: "Savings", icon: PiggyBank, color: "text-emerald-400", bgColor: "bg-gradient-to-br from-emerald-500/25 to-teal-500/15 border border-emerald-500/20" },
    { id: "rain", label: "Free $8", icon: DollarSign, color: "text-green-400", bgColor: "bg-gradient-to-br from-green-500/25 to-emerald-500/15 border border-green-500/20" },
    { id: "mining", label: "Mining", icon: Pickaxe, color: "text-amber-400", bgColor: "bg-gradient-to-br from-amber-500/25 to-orange-500/15 border border-amber-500/20" },
    { id: "rewards", label: "Rewards", icon: Gift, color: "text-rose-400", bgColor: "bg-gradient-to-br from-rose-500/25 to-pink-500/15 border border-rose-500/20" },
    { id: "invite", label: "Invite", icon: Users, color: "text-cyan-400", bgColor: "bg-gradient-to-br from-cyan-500/25 to-blue-500/15 border border-cyan-500/20" },
  ];

  // Row 2: 🎮 GAMES & SERVICES - Fun games and financial services
  const features2 = [
    { id: "lottery", label: "Jackpot", icon: Ticket, color: "text-purple-400", bgColor: "bg-gradient-to-br from-purple-500/25 to-violet-500/15 border border-purple-500/20" },
    { id: "coinflip", label: "Coin Flip", icon: Coins, color: "text-yellow-400", bgColor: "bg-gradient-to-br from-yellow-500/25 to-amber-500/15 border border-yellow-500/20" },
    { id: "bank", label: "Loans", icon: CreditCard, color: "text-violet-400", bgColor: "bg-gradient-to-br from-violet-500/25 to-indigo-500/15 border border-violet-500/20" },
    { id: "launchpad", label: "Launch", icon: Rocket, color: "text-indigo-400", bgColor: "bg-gradient-to-br from-indigo-500/25 to-blue-500/15 border border-indigo-500/20" },
    { id: "more", label: "More", icon: LayoutGrid, color: "text-slate-400", bgColor: "bg-gradient-to-br from-slate-500/20 to-gray-500/10 border border-slate-500/15" },
  ];

  // Banner auto-rotation - 5 seconds for better UX
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveBanner((prev) => (prev + 1) % banners.length);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const banners = [
    { 
      id: "lottery",
      title: "🎰 Mega Jackpot", 
      subtitle: "Win up to $10,000 • Try now!", 
      badge: "🔥 LIVE",
      gradient: "from-violet-600 via-purple-600 to-fuchsia-500",
      icon: Ticket,
      accent: "text-violet-100",
      glow: "shadow-lg shadow-purple-500/40"
    },
    { 
      id: "rain",
      title: "💸 Watch & Earn", 
      subtitle: "Free $8 daily rewards • 0 risk", 
      badge: "🎁 FREE",
      gradient: "from-emerald-500 via-teal-500 to-cyan-500",
      icon: DollarSign,
      accent: "text-emerald-100",
      glow: "shadow-lg shadow-emerald-500/40"
    },
    { 
      id: "coinflip",
      title: "🪙 Coin Flip Battle", 
      subtitle: "2x your money • 50/50 odds", 
      badge: "⚡ HOT",
      gradient: "from-amber-500 via-orange-500 to-red-500",
      icon: Coins,
      accent: "text-amber-100",
      glow: "shadow-lg shadow-orange-500/40"
    },
    { 
      id: "savings",
      title: "🏦 Savings Vault", 
      subtitle: "Earn 8% APY • Guaranteed returns", 
      badge: "✅ SAFE",
      gradient: "from-sky-500 via-blue-500 to-indigo-500",
      icon: PiggyBank,
      accent: "text-sky-100",
      glow: "shadow-lg shadow-blue-500/40"
    },
    { 
      id: "bank",
      title: "💳 Instant Credit", 
      subtitle: "Get loans at 75% LTV • Fast approval", 
      badge: "🆕 NEW",
      gradient: "from-slate-600 via-zinc-600 to-neutral-700",
      icon: Building2,
      accent: "text-slate-100",
      glow: "shadow-lg shadow-zinc-500/30"
    },
    { 
      id: "mining",
      title: "⛏️ Cloud Mining", 
      subtitle: "Earn crypto 24/7 • Auto pilot", 
      badge: "🚀 SOON",
      gradient: "from-rose-500 via-pink-500 to-fuchsia-500",
      icon: Pickaxe,
      accent: "text-rose-100",
      glow: "shadow-lg shadow-pink-500/40"
    },
    { 
      id: "referral",
      title: "👥 Invite & Earn", 
      subtitle: "Get 10% of friends' trades forever", 
      badge: "💰 BONUS",
      gradient: "from-green-500 via-emerald-500 to-teal-500",
      icon: Users,
      accent: "text-green-100",
      glow: "shadow-lg shadow-green-500/40"
    },
    { 
      id: "launchpad",
      title: "🚀 Token Launchpad", 
      subtitle: "Create your own token • Go viral", 
      badge: "🔥 TRENDING",
      gradient: "from-indigo-500 via-violet-500 to-purple-600",
      icon: Rocket,
      accent: "text-indigo-100",
      glow: "shadow-lg shadow-violet-500/40"
    },
    { 
      id: "staking",
      title: "🔒 Stake & Earn", 
      subtitle: "Lock tokens • Get rewards daily", 
      badge: "📈 12% APY",
      gradient: "from-cyan-500 via-blue-500 to-violet-500",
      icon: Lock,
      accent: "text-cyan-100",
      glow: "shadow-lg shadow-cyan-500/40"
    },
    { 
      id: "rewards",
      title: "🎁 Daily Rewards", 
      subtitle: "Claim free tokens every day", 
      badge: "🎉 CLAIM",
      gradient: "from-yellow-500 via-amber-500 to-orange-500",
      icon: Gift,
      accent: "text-yellow-100",
      glow: "shadow-lg shadow-amber-500/40"
    },
  ];

  const filteredTokens = getFilteredTokens();

  return (
    <>
    <ScrollArea className="h-full w-full bg-background">
      <div className="pb-24 w-full max-w-full overflow-x-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3">
          {/* Profile Avatar with Level Ring */}
          <button 
            onClick={() => setShowProfileModal(true)}
            className="group relative"
          >
            {/* Level-based colored ring */}
            <div className={`p-0.5 rounded-full bg-gradient-to-br ${getLevelColor(userLevel)} shadow-md ${getLevelGlow(userLevel)} group-hover:scale-105 transition-transform`}>
              <div className="w-9 h-9 rounded-full bg-background overflow-hidden flex items-center justify-center">
                {userAvatarUrl ? (
                  <img 
                    src={userAvatarUrl} 
                    alt="Profile" 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-primary/30 to-primary/50 flex items-center justify-center">
                    <User className="w-4 h-4 text-primary" />
                  </div>
                )}
              </div>
            </div>
            {/* Level badge */}
            <div className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-gradient-to-r ${getLevelColor(userLevel)} flex items-center justify-center text-[8px] font-bold text-white shadow-sm border border-background`}>
              {userLevel}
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
          <div className="relative overflow-hidden rounded-2xl">
            {banners.map((banner, index) => {
              const BannerIcon = banner.icon;
              return (
                <button 
                  key={banner.id}
                  onClick={() => {
                    trackFeatureClick(banner.id);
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
                    } else if (banner.id === "mining" && onMiningClick) {
                      onMiningClick();
                    } else if (banner.id === "referral") {
                      setShowInviteSheet(true);
                    } else if (banner.id === "launchpad" && onLaunchpadClick) {
                      onLaunchpadClick();
                    } else if (banner.id === "staking" && onEarnSectionNavigate) {
                      onEarnSectionNavigate("staking");
                    } else if (banner.id === "rewards" && onRewardsClick) {
                      onRewardsClick();
                    }
                  }}
                  className={`${activeBanner === index ? "flex animate-fade-in" : "hidden"} w-full bg-gradient-to-r ${banner.gradient} ${banner.glow} px-4 py-4 items-center gap-4 text-left transition-all duration-500 relative overflow-hidden`}
                >
                  {/* Animated background shimmer */}
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full animate-[shimmer_3s_infinite]" 
                       style={{ animation: 'shimmer 3s infinite' }} />
                  
                  {/* Icon - Enhanced with glow */}
                  <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center flex-shrink-0 border border-white/20 shadow-inner">
                    <BannerIcon className="w-6 h-6 text-white drop-shadow-lg" />
                  </div>
                  
                  {/* Content - Better styling */}
                  <div className="flex-1 min-w-0 relative z-10">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-white truncate drop-shadow-md">{banner.title}</h3>
                      <span className="px-2 py-0.5 text-[9px] font-bold bg-white/25 backdrop-blur-sm rounded-full text-white border border-white/20 flex-shrink-0 shadow-sm">
                        {banner.badge}
                      </span>
                    </div>
                    <p className={`text-xs ${banner.accent} truncate mt-0.5 font-medium`}>{banner.subtitle}</p>
                  </div>
                  
                  {/* Arrow indicator - Enhanced */}
                  <div className="w-8 h-8 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center flex-shrink-0 border border-white/20 group-hover:scale-110 transition-transform">
                    <Zap className="w-4 h-4 text-white" />
                  </div>
                </button>
              );
            })}
          </div>
          
          {/* Progress dots - More visible */}
          <div className="flex justify-center gap-2 mt-3">
            {banners.map((banner, index) => (
              <button
                key={banner.id}
                onClick={() => setActiveBanner(index)}
                className={`rounded-full transition-all duration-300 ${
                  activeBanner === index 
                    ? "bg-primary w-6 h-2 shadow-lg shadow-primary/50" 
                    : "bg-muted-foreground/30 w-2 h-2 hover:bg-muted-foreground/50"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Features Grid Row 1 - Earn Money Section */}
        <div className="px-4 mt-5">
          <div className="flex items-center gap-2 mb-2 px-1">
            <span className="text-[9px] font-semibold text-emerald-400/80 uppercase tracking-wider">
              💰 Earn Money
            </span>
            <div className="flex-1 h-px bg-gradient-to-r from-emerald-500/30 to-transparent" />
          </div>
          <div className="grid grid-cols-5 gap-2 p-2 rounded-xl bg-gradient-to-r from-emerald-500/5 via-emerald-500/3 to-transparent border border-emerald-500/10">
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
                  } else if (feature.id === "rain" || feature.id === "coinflip" || feature.id === "lottery") {
                    onTabChange("earn");
                  }
                }}
                className="flex flex-col items-center gap-1.5 py-2 group relative"
              >
                {/* Hot Badge */}
                {isHot && (
                  <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-10">
                    <div className="relative px-1.5 py-0.5 bg-gradient-to-r from-orange-500 via-red-500 to-orange-500 rounded-full shadow-lg shadow-orange-500/40">
                      <div className="absolute inset-0 rounded-full bg-gradient-to-r from-orange-500 via-red-500 to-orange-500 blur-sm opacity-60" />
                      <div className="relative flex items-center gap-0.5">
                        <Flame className="w-2 h-2 text-white" />
                        <span className="text-[7px] font-bold text-white uppercase tracking-wide">Hot</span>
                      </div>
                    </div>
                  </div>
                )}
                <div className={`w-12 h-12 rounded-xl ${feature.bgColor} flex items-center justify-center shadow-md group-hover:shadow-lg transition-all duration-200 group-hover:scale-105 ${isHot ? 'ring-2 ring-orange-500/50 ring-offset-1 ring-offset-background' : ''}`}>
                  <Icon className={`w-6 h-6 ${feature.color} drop-shadow-sm`} />
                </div>
                <span className="text-[10px] text-muted-foreground font-medium group-hover:text-foreground transition-colors">{feature.label}</span>
              </button>
            );
          })}
          </div>
        </div>

        {/* Features Grid Row 2 - Games & Services Section */}
        <div className="px-4 mt-3">
          <div className="flex items-center gap-2 mb-2 px-1">
            <span className="text-[9px] font-semibold text-purple-400/80 uppercase tracking-wider">
              🎮 Games & More
            </span>
            <div className="flex-1 h-px bg-gradient-to-r from-purple-500/30 to-transparent" />
          </div>
          <div className="grid grid-cols-5 gap-2 p-2 rounded-xl bg-gradient-to-r from-purple-500/5 via-purple-500/3 to-transparent border border-purple-500/10">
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
                {/* Hot Badge - Animated */}
                {isHot && (
                  <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-10">
                    <div className="relative px-1.5 py-0.5 bg-gradient-to-r from-orange-500 via-red-500 to-orange-500 rounded-full shadow-lg shadow-orange-500/50 animate-pulse">
                      <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-orange-500 via-red-500 to-orange-500 blur-md opacity-70 animate-pulse" />
                      <div className="relative flex items-center gap-0.5">
                        <Flame className="w-2.5 h-2.5 text-white animate-bounce" style={{ animationDuration: '1s' }} />
                        <span className="text-[7px] font-bold text-white uppercase tracking-wide">Hot</span>
                      </div>
                    </div>
                  </div>
                )}
                <div className={`w-12 h-12 rounded-xl ${feature.bgColor} flex items-center justify-center shadow-md group-hover:shadow-lg transition-all duration-200 group-hover:scale-105 border border-white/5 ${isHot ? 'ring-2 ring-orange-500/50 ring-offset-1 ring-offset-background' : ''}`}>
                  <Icon className={`w-6 h-6 ${feature.color} drop-shadow-sm`} />
                </div>
                <span className="text-[10px] font-medium text-muted-foreground group-hover:text-foreground transition-colors">{feature.label}</span>
              </button>
            );
          })}
          </div>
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
        onAvatarChange={(url) => setUserAvatarUrl(url)}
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
