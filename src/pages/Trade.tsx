import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TradingChart } from "@/components/trading/TradingChart";
import { OrderBook } from "@/components/trading/OrderBook";
import { TradePanel } from "@/components/trading/TradePanel";
import { TokenSelector } from "@/components/trading/TokenSelector";
import { TokenInfo } from "@/components/trading/TokenInfo";
import { CreateTokenModal } from "@/components/trading/CreateTokenModal";
import { SendMoneyModal } from "@/components/trading/SendMoneyModal";
import { UserOrdersModal } from "@/components/trading/UserOrdersModal";
import { UserProfileModal } from "@/components/trading/UserProfileModal";
import { MobileBottomNav } from "@/components/trading/MobileBottomNav";
import { MobileTradePanel } from "@/components/trading/MobileTradePanel";
import { MobileMenu } from "@/components/trading/MobileMenu";
import { EarnPage } from "@/components/trading/EarnPage";
import { HomePage } from "@/components/trading/HomePage";
import { RewardsPage } from "@/components/trading/RewardsPage";
import { OnboardingTutorial } from "@/components/OnboardingTutorial";
import { WalletPage } from "@/components/trading/WalletPage";
import { useTrading } from "@/hooks/useTrading";
import { useIsMobile } from "@/hooks/use-mobile";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogOut, Send, Wallet, TrendingUp, TrendingDown } from "lucide-react";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
const Trade = () => {
  const [selectedToken, setSelectedToken] = useState<any>(null);
  const [balance, setBalance] = useState(0);
  const [holdings, setHoldings] = useState<any>({});
  const [userId, setUserId] = useState<string>("");
  const [session, setSession] = useState<any>(null);
  const [createTokenOpen, setCreateTokenOpen] = useState(false);
  const [sendMoneyOpen, setSendMoneyOpen] = useState(false);
  const [userOrdersOpen, setUserOrdersOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // walletOpen removed - wallet is now a tab
  const [mobileTab, setMobileTab] = useState("home");
  const [showRewards, setShowRewards] = useState(false);
  const [stats24h, setStats24h] = useState({
    change: 0,
    high: 0,
    low: 0
  });
  const [showOnboarding, setShowOnboarding] = useState(false);
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const clickTimeout = useRef<NodeJS.Timeout | null>(null);
  const clickCount = useRef(0);
  useTrading();

  // Check if user needs onboarding - ONLY for truly new users (created in last 5 minutes)
  useEffect(() => {
    const onboardingComplete = localStorage.getItem('onboarding-complete');
    if (!onboardingComplete && session?.user) {
      // Check if user was created in last 5 minutes (truly new)
      const userCreatedAt = new Date(session.user.created_at);
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      if (userCreatedAt > fiveMinutesAgo) {
        // Truly new user - show onboarding after small delay
        setTimeout(() => setShowOnboarding(true), 800);
      } else {
        // Old user - mark as complete to not show again
        localStorage.setItem('onboarding-complete', 'true');
      }
    }
  }, [session]);
  const handleSelectToken = (token: any) => {
    setSelectedToken(token);
    if (token?.id) {
      localStorage.setItem('nexus-selected-token', token.id);
      load24hStats(token.id, parseFloat(token.current_price || 0));
    }
  };

  // Load 24h stats for token
  const load24hStats = async (tokenId: string, currentPrice: number) => {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    
    // Get high and low from trades in last 24h - use aggregate query for accuracy
    const { data: highData } = await supabase
      .from('trades')
      .select('price')
      .eq('token_id', tokenId)
      .gte('created_at', twentyFourHoursAgo)
      .order('price', { ascending: false })
      .limit(1);
    
    const { data: lowData } = await supabase
      .from('trades')
      .select('price')
      .eq('token_id', tokenId)
      .gte('created_at', twentyFourHoursAgo)
      .order('price', { ascending: true })
      .limit(1);
    
    // Get oldest trade for change calculation
    const { data: oldestTrade } = await supabase
      .from('trades')
      .select('price')
      .eq('token_id', tokenId)
      .gte('created_at', twentyFourHoursAgo)
      .order('created_at', { ascending: true })
      .limit(1);

    const high24h = highData?.[0]?.price ? parseFloat(String(highData[0].price)) : currentPrice;
    const low24h = lowData?.[0]?.price ? parseFloat(String(lowData[0].price)) : currentPrice;
    const oldestPrice = oldestTrade?.[0]?.price ? parseFloat(String(oldestTrade[0].price)) : currentPrice;
    
    // Include current price in high/low calculation
    const high = Math.max(high24h, currentPrice);
    const low = Math.min(low24h, currentPrice);
    const change = oldestPrice > 0 ? ((currentPrice - oldestPrice) / oldestPrice) * 100 : 0;
    
    setStats24h({ change, high, low });
  };
  useEffect(() => {
    supabase.auth.getSession().then(({
      data: {
        session
      }
    }) => {
      if (session) {
        setSession(session);
        setUserId(session.user.id);
        loadUserData(session.user.id);
      }
    });
    const {
      data: {
        subscription
      }
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        setSession(session);
        setUserId(session.user.id);
        loadUserData(session.user.id);
      } else {
        setSession(null);
        setUserId("");
        setBalance(0);
        setHoldings({});
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  // Update 24h stats when token changes (not on every price change)
  useEffect(() => {
    if (selectedToken?.id) {
      load24hStats(selectedToken.id, parseFloat(selectedToken.current_price || 0));

      // Refresh every 3 minutes (reduced from 60s for performance)
      const interval = setInterval(() => {
        load24hStats(selectedToken.id, parseFloat(selectedToken.current_price || 0));
      }, 180000);
      return () => clearInterval(interval);
    }
  }, [selectedToken?.id]); // Removed current_price dependency to reduce calls
  const loadUserData = async (uid: string) => {
    const {
      data: profile
    } = await supabase.from("profiles").select("*").eq("id", uid).single();
    if (profile) setBalance(parseFloat(String(profile.balance)));
    const {
      data: holdingsData
    } = await supabase.from("holdings").select("*, tokens(*)").eq("user_id", uid);
    if (holdingsData) {
      const holdingsMap: any = {};
      holdingsData.forEach((h: any) => {
        holdingsMap[h.token_id] = {
          amount: parseFloat(String(h.amount)),
          buy_price: parseFloat(String(h.buy_price || 0)),
          token: h.tokens
        };
      });
      setHoldings(holdingsMap);
    }
  };

  // Listen for trade-completed events for INSTANT user data refresh
  useEffect(() => {
    if (!userId) return;
    
    const handleTradeCompleted = (e: CustomEvent) => {
      if (e.detail?.userId === userId) {
        // Immediate refresh after trade
        loadUserData(userId);
      }
    };
    
    window.addEventListener("trade-completed", handleTradeCompleted as EventListener);
    
    // Fallback poll every 2 minutes
    const pollInterval = setInterval(() => {
      loadUserData(userId);
    }, 120000);
    
    return () => {
      window.removeEventListener("trade-completed", handleTradeCompleted as EventListener);
      clearInterval(pollInterval);
    };
  }, [userId]);

  // OPTIMIZED: Use realtime for active token (lower data + faster), with slow fallback poll
  useEffect(() => {
    if (!selectedToken?.id) return;

    let mounted = true;

    const fetchTokenOnce = async () => {
      if (document.hidden) return;
      const { data, error } = await supabase
        .from("tokens")
        .select("id, current_price, price_change_24h, volume_24h, market_cap, market_price")
        .eq("id", selectedToken.id)
        .maybeSingle();

      if (!mounted) return;
      if (error) {
        console.error("Token refresh error:", error);
        return;
      }
      if (data) {
        setSelectedToken((prev: any) => (prev ? { ...prev, ...data } : data));
      }
    };

    // Initial small fetch
    fetchTokenOnce();

    // Realtime updates (single row)
    const channel = supabase
      .channel(`active-token-${selectedToken.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "tokens",
          filter: `id=eq.${selectedToken.id}`,
        },
        (payload) => {
          if (!mounted) return;
          setSelectedToken((prev: any) => (prev ? { ...prev, ...(payload.new as any) } : payload.new));
        }
      )
      .subscribe();

    // Slow fallback poll (2 min)
    const interval = setInterval(fetchTokenOnce, 120000);

    return () => {
      mounted = false;
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [selectedToken?.id]);
  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };
  const currentHolding = selectedToken ? holdings[selectedToken.id] : null;
  const profitLoss = currentHolding && selectedToken ? {
    amount: parseFloat(selectedToken.current_price) * currentHolding.amount - (currentHolding.buy_price || parseFloat(selectedToken.current_price)) * currentHolding.amount,
    percent: currentHolding.buy_price ? (parseFloat(selectedToken.current_price) - currentHolding.buy_price) / currentHolding.buy_price * 100 : 0
  } : null;
  return <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Onboarding Tutorial */}
      {showOnboarding && <OnboardingTutorial onComplete={() => setShowOnboarding(false)} />}

      {/* Desktop Header */}
      {!isMobile && (
      <header className="border-b border-border px-4 py-2 items-center justify-between shrink-0 flex">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold">Nexus Trade</h1>
          <TokenSelector selectedToken={selectedToken} onSelectToken={handleSelectToken} userId={userId} />
          {session && <Button variant="outline" size="sm" onClick={() => setSendMoneyOpen(true)} className="gap-1" aria-label="Send money">
              <Send className="h-3 w-3" /><span className="text-xs">Send</span>
            </Button>}
        </div>
        <div className="flex items-center gap-4">
          {session ? <>
              <div className="text-sm cursor-pointer hover:bg-secondary/50 px-3 py-1.5 rounded-lg flex items-center gap-2" onClick={() => setProfileOpen(true)} role="button" aria-label="View profile">
                <Wallet className="w-4 h-4 text-primary" />
                <span className="font-semibold">${formatNumber(balance)}</span>
              </div>
              {currentHolding && selectedToken && profitLoss && <div className={`text-xs font-medium ${profitLoss.amount >= 0 ? "text-success" : "text-danger"}`}>
                  {profitLoss.amount >= 0 ? "+" : ""}{profitLoss.percent.toFixed(2)}% (${Math.abs(profitLoss.amount).toFixed(2)})
                </div>}
              <Button variant="ghost" size="sm" onClick={handleLogout} aria-label="Logout"><LogOut className="h-4 w-4" /></Button>
            </> : <Button variant="default" size="sm" onClick={() => navigate("/auth")} aria-label="Login to trade">Login to Trade</Button>}
        </div>
      </header>
      )}

      {/* Mobile Header with 24h Stats */}
      {isMobile && (
      <header className="border-b border-border px-2 py-1.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1">
          <h1 className="text-sm font-bold">Nexus</h1>
          {/* 24h Stats */}
          {selectedToken && <div className="flex items-center gap-1 text-[10px]">
              <span className={`flex items-center ${stats24h.change >= 0 ? "text-success" : "text-danger"}`}>
                {stats24h.change >= 0 ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                {stats24h.change >= 0 ? "+" : ""}{stats24h.change.toFixed(1)}%
              </span>
              <span className="text-muted-foreground">
                H:{formatPrice(stats24h.high)}
              </span>
              <span className="text-muted-foreground font-sans">
                L:{formatPrice(stats24h.low)}
              </span>
            </div>}
        </div>
        <TokenSelector selectedToken={selectedToken} onSelectToken={handleSelectToken} userId={userId} />
      </header>
      )}

      <CreateTokenModal userId={userId} open={createTokenOpen} setOpen={setCreateTokenOpen} />
      <SendMoneyModal userId={userId} open={sendMoneyOpen} setOpen={setSendMoneyOpen} />
      <UserOrdersModal open={userOrdersOpen} setOpen={setUserOrdersOpen} userId={userId} tokenId={selectedToken?.id || ""} />
      <UserProfileModal open={profileOpen} setOpen={setProfileOpen} userId={userId} balance={balance} />
      <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} onLogout={handleLogout} onCreateToken={() => setCreateTokenOpen(true)} onSendMoney={() => setSendMoneyOpen(true)} onOpenProfile={() => setProfileOpen(true)} isLoggedIn={!!session} />

      {/* Desktop Layout */}
      {!isMobile && (
      <div className="grid grid-cols-[1fr_280px] flex-1 overflow-hidden">
        <div className="flex flex-col overflow-hidden">
          <div className="h-[55%] border-b border-border relative trading-chart">
            <TradingChart token={selectedToken} />
            <TokenInfo token={selectedToken} holding={currentHolding} isOwner={selectedToken?.creator_id === userId} />
          </div>
          <div className="h-[45%] overflow-auto trade-panel">
            <TradePanel token={selectedToken} userId={userId} balance={balance} holding={currentHolding} />
          </div>
        </div>
        <div className="border-l border-border overflow-hidden orderbook">
          <OrderBook token={selectedToken} userId={userId} />
        </div>
      </div>
      )}

      {/* Mobile Layout - Tab Caching */}
      {isMobile && (<> 
      <div className="flex-1 overflow-hidden pb-14">
        {/* Rewards Page Overlay */}
        {showRewards && (
          <div className="absolute inset-0 z-50 bg-background">
            <RewardsPage onBack={() => setShowRewards(false)} />
          </div>
        )}
        {/* Home Tab */}
        <div className={`h-full ${mobileTab === "home" ? "block" : "hidden"}`}>
          <HomePage 
            onSelectToken={handleSelectToken} 
            onTabChange={setMobileTab}
            onDepositClick={() => setProfileOpen(true)}
            onRewardsClick={() => setShowRewards(true)}
          />
        </div>
        {/* Exchange Tab */}
        <div className={`h-full flex flex-col ${mobileTab === "exchange" ? "block" : "hidden"}`}>
          <div className="h-[200px] border-b border-border trading-chart">
            <TradingChart token={selectedToken} />
          </div>
          <div className="flex-1 flex overflow-hidden">
            <div className="w-[45%] border-r border-border overflow-y-auto orderbook">
              <OrderBook token={selectedToken} userId={userId} />
            </div>
            <div className="w-[55%] overflow-y-auto trade-panel">
              <MobileTradePanel token={selectedToken} userId={userId} balance={balance} holding={currentHolding} />
            </div>
          </div>
        </div>
        {/* Earn Tab */}
        <div className={`earn-tab ${mobileTab === "earn" ? "block h-full" : "hidden"}`}>
          <EarnPage />
        </div>
        {/* Wallet Tab */}
        <div className={`h-full ${mobileTab === "wallet" ? "block" : "hidden"}`}>
          <WalletPage 
            userId={userId} 
            balance={balance} 
            onTabChange={setMobileTab}
          />
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav activeTab={mobileTab} onTabChange={setMobileTab} onMenuClick={() => setMenuOpen(true)} balance={balance} />
      </>)}
    </div>;
};

export default Trade;