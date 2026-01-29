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
  // stats24h removed - calculate directly from token to avoid extra state updates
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
    }
  };

  // Subscribe to selected token updates for realtime 24h stats
  useEffect(() => {
    if (!selectedToken?.id) return;
    
    const channel = supabase
      .channel(`token-stats-${selectedToken.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'tokens',
        filter: `id=eq.${selectedToken.id}`,
      }, (payload) => {
        // Update selectedToken with new data
        setSelectedToken((prev: any) => prev ? { ...prev, ...payload.new } : prev);
      })
      .subscribe();
    
    return () => {
      channel.unsubscribe();
    };
  }, [selectedToken?.id]);

  // Calculate 24h stats directly from token
  const get24hStats = () => {
    if (!selectedToken) return { change: 0, high: 0, low: 0 };
    const currentPrice = parseFloat(selectedToken.current_price || 0);
    const high = parseFloat(selectedToken.high_24h || 0);
    const low = parseFloat(selectedToken.low_24h || 0);
    // Use actual price_change_24h from DB if available, otherwise calculate
    const change = parseFloat(selectedToken.price_change_24h || 0);
    return { 
      change: change, 
      high: high > 0 ? high : currentPrice, 
      low: low > 0 ? low : currentPrice 
    };
  };
  const stats24h = get24hStats();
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

  // 24h stats now calculated directly from selectedToken - no useEffect needed!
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
        const amount = parseFloat(String(h.amount));
        // Only include holdings with amount > 0 (filter out sold positions)
        if (amount > 0.00000001) {
          holdingsMap[h.token_id] = {
            amount: amount,
            buy_price: parseFloat(String(h.buy_price || 0)),
            token: h.tokens
          };
        }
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

  // Token updates come from TokenSelector's realtime - no extra subscription needed here!
  // This eliminates duplicate subscriptions and reduces data usage to ~0%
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

      {/* Desktop Header - KuCoin Style */}
      {!isMobile && (
      <header className="border-b border-border bg-card shrink-0">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-6">
            <h1 className="text-lg font-bold text-foreground">Nexus Trade</h1>
            <TokenSelector selectedToken={selectedToken} onSelectToken={handleSelectToken} userId={userId} />
            
            {/* Token Stats - KuCoin Style */}
            {selectedToken && (
              <div className="flex items-center gap-6 text-sm">
                <div className="flex flex-col">
                  <span className={`text-lg font-bold tabular-nums ${stats24h.change >= 0 ? "text-success" : "text-danger"}`}>
                    {formatPrice(parseFloat(selectedToken.current_price || 0))}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    ≈${formatNumber(parseFloat(selectedToken.current_price || 0), 2)} USD
                  </span>
                </div>
                
                <div className="h-8 w-px bg-border" />
                
                <div className="flex flex-col">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wide">24h Change</span>
                  <span className={`text-sm font-semibold tabular-nums ${stats24h.change >= 0 ? "text-success" : "text-danger"}`}>
                    {stats24h.change >= 0 ? "+" : ""}{stats24h.change.toFixed(2)}%
                  </span>
                </div>
                
                <div className="flex flex-col">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wide">24h High</span>
                  <span className="text-sm font-medium tabular-nums text-foreground">{formatPrice(stats24h.high)}</span>
                </div>
                
                <div className="flex flex-col">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wide">24h Low</span>
                  <span className="text-sm font-medium tabular-nums text-foreground">{formatPrice(stats24h.low)}</span>
                </div>
                
                <div className="flex flex-col">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wide">24h Volume</span>
                  <span className="text-sm font-medium tabular-nums text-foreground">
                    ${formatNumber(parseFloat(selectedToken.volume_24h || 0), 2)}
                  </span>
                </div>
              </div>
            )}
          </div>
          
          <div className="flex items-center gap-3">
            {session && (
              <Button variant="ghost" size="sm" onClick={() => setSendMoneyOpen(true)} className="gap-1.5 text-muted-foreground hover:text-foreground">
                <Send className="h-4 w-4" />
                <span className="text-xs">Send</span>
              </Button>
            )}
            
            {session ? (
              <>
                <div 
                  className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-secondary/50 hover:bg-secondary cursor-pointer transition-colors" 
                  onClick={() => setProfileOpen(true)}
                >
                  <Wallet className="w-4 h-4 text-primary" />
                  <span className="font-semibold text-sm tabular-nums">${formatNumber(balance)}</span>
                </div>
                {currentHolding && selectedToken && profitLoss && (
                  <div className={`text-xs font-medium px-2 py-1 rounded ${profitLoss.amount >= 0 ? "text-success bg-success/10" : "text-danger bg-danger/10"}`}>
                    {profitLoss.amount >= 0 ? "+" : ""}{profitLoss.percent.toFixed(2)}%
                  </div>
                )}
                <Button variant="ghost" size="sm" onClick={handleLogout} className="text-muted-foreground hover:text-foreground">
                  <LogOut className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <Button variant="default" size="sm" onClick={() => navigate("/auth")}>
                Login
              </Button>
            )}
          </div>
        </div>
      </header>
      )}

      {/* Desktop Layout - KuCoin Style: Chart | OrderBook | TradePanel */}
      {!isMobile && (
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Chart Area */}
        <div className="flex-1 flex flex-col border-r border-border min-w-0">
          <div className="flex-1 relative trading-chart">
            <TradingChart token={selectedToken} />
          </div>
          {/* Token Info Bar */}
          <div className="border-t border-border shrink-0">
            <TokenInfo token={selectedToken} holding={currentHolding} isOwner={selectedToken?.creator_id === userId} />
          </div>
        </div>
        
        {/* Center: Order Book */}
        <div className="w-[280px] border-r border-border flex flex-col orderbook">
          <div className="px-3 py-2 border-b border-border bg-card">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Order Book</h3>
          </div>
          <div className="flex-1 overflow-hidden">
            <OrderBook token={selectedToken} userId={userId} />
          </div>
        </div>
        
        {/* Right: Trade Panel */}
        <div className="w-[300px] flex flex-col trade-panel bg-card">
          <div className="flex-1 overflow-y-auto">
            <TradePanel token={selectedToken} userId={userId} balance={balance} holding={currentHolding} />
          </div>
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