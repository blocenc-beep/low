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
import { TokenAdminModal } from "@/components/trading/TokenAdminModal";
import { MobileBottomNav } from "@/components/trading/MobileBottomNav";
import { MobileTradePanel } from "@/components/trading/MobileTradePanel";
import { MobileMenu } from "@/components/trading/MobileMenu";
import { EarnPage } from "@/components/trading/EarnPage";
import { DepositPage } from "@/components/trading/DepositPage";
import { WithdrawPage } from "@/components/trading/WithdrawPage";
import { HomePage } from "@/components/trading/HomePage";
import { RewardsPage } from "@/components/trading/RewardsPage";
import { MiningPage } from "@/components/trading/MiningPage";
import { OnboardingTutorial } from "@/components/OnboardingTutorial";
import { WalletPage } from "@/components/trading/WalletPage";
import { DesktopTradingLayout } from "@/components/trading/DesktopTradingLayout";
import { BankingDashboard } from "@/components/trading/BankingDashboard";
import { MessengerInbox } from "@/components/social/MessengerInbox";
import { PublicProfile } from "@/components/social/PublicProfile";
import { useTrading } from "@/hooks/useTrading";
import { useIsMobile } from "@/hooks/use-mobile";
import { useClientStats } from "@/hooks/useClientStats";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogOut, Send, Wallet, TrendingUp, TrendingDown } from "lucide-react";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import type { Token, TokenListItem, HoldingsMap, ProcessedHolding, TradeCompletedEventDetail } from "@/types/trading";
import type { Session } from "@supabase/supabase-js";

const Trade = () => {
  const [selectedToken, setSelectedToken] = useState<TokenListItem | null>(null);
  const [balance, setBalance] = useState(0);
  const [holdings, setHoldings] = useState<HoldingsMap>({});
  const [userId, setUserId] = useState<string>("");
  const [session, setSession] = useState<Session | null>(null);
  const [createTokenOpen, setCreateTokenOpen] = useState(false);
  const [sendMoneyOpen, setSendMoneyOpen] = useState(false);
  const [userOrdersOpen, setUserOrdersOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [tokenAdminOpen, setTokenAdminOpen] = useState(false);
  const [ownedTokens, setOwnedTokens] = useState<Token[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  // walletOpen removed - wallet is now a tab
  const [mobileTab, setMobileTab] = useState("home");
  const [earnScrollTo, setEarnScrollTo] = useState<string | null>(null);
  const [showRewards, setShowRewards] = useState(false);
  const [showBanking, setShowBanking] = useState(false);
  const [bankingSection, setBankingSection] = useState<"savings" | "credit">("savings");
  const [showMining, setShowMining] = useState(false);
  const [showDesktopHome, setShowDesktopHome] = useState(false);
  const [showDesktopEarn, setShowDesktopEarn] = useState(false);
  const [showDeposit, setShowDeposit] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  // stats24h removed - now using client-side calculation from chart candles
  const [showOnboarding, setShowOnboarding] = useState(false);
  // Social features state
  const [messengerOpen, setMessengerOpen] = useState(false);
  const [messengerChatUserId, setMessengerChatUserId] = useState<string | null>(null);
  const [publicProfileOpen, setPublicProfileOpen] = useState(false);
  const [publicProfileUserId, setPublicProfileUserId] = useState<string | null>(null);
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const clickTimeout = useRef<NodeJS.Timeout | null>(null);
  const clickCount = useRef(0);
  useTrading();

  // Client-side 24h stats calculation - zero extra server calls!
  // Stats are calculated from chart candles data via CustomEvent
  const clientStats = useClientStats(selectedToken?.id);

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
  const handleSelectToken = (token: TokenListItem | null) => {
    setSelectedToken(token);
    if (token?.id) {
      localStorage.setItem('nexus-selected-token', token.id);
    }
  };

  // Token subscription for real-time price and stats updates
  useEffect(() => {
    if (!selectedToken?.id) return;
    
    const channel = supabase
      .channel(`token-price-${selectedToken.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'tokens',
        filter: `id=eq.${selectedToken.id}`,
      }, (payload) => {
        // Update selectedToken with new price AND 24h stats data (REAL-TIME!)
        console.log('[Trade] Token update received:', payload.new.symbol, {
          price: payload.new.current_price,
          change: payload.new.price_change_24h,
          high: payload.new.high_24h,
          low: payload.new.low_24h
        });
        setSelectedToken((prev) => prev ? { 
          ...prev, 
          current_price: payload.new.current_price,
          market_cap: payload.new.market_cap,
          volume_24h: payload.new.volume_24h,
          price_change_24h: payload.new.price_change_24h,
          high_24h: payload.new.high_24h,
          low_24h: payload.new.low_24h,
          open_24h: payload.new.open_24h,
        } : prev);
      })
      .subscribe();
    
    return () => {
      channel.unsubscribe();
    };
  }, [selectedToken?.id]);

  // 24h stats from database (tokens table) - real-time updated via subscription
  const stats24h = {
    change: parseFloat(String(selectedToken?.price_change_24h || 0)),
    high: parseFloat(String(selectedToken?.high_24h || selectedToken?.current_price || 0)),
    low: parseFloat(String(selectedToken?.low_24h || selectedToken?.current_price || 0)),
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
      const holdingsMap: HoldingsMap = {};
      holdingsData.forEach((h) => {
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
    
    // Load user's owned tokens (tokens they created)
    const { data: tokens } = await supabase
      .from("tokens")
      .select("*")
      .eq("creator_id", uid);
    if (tokens) {
      setOwnedTokens(tokens);
    }
  };

  // REAL-TIME subscriptions for balance and holdings - ensures instant updates
  useEffect(() => {
    if (!userId) return;
    
    // Real-time subscription for profile/balance changes
    const profileChannel = supabase
      .channel(`user-profile-${userId}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
        filter: `id=eq.${userId}`
      }, (payload) => {
        console.log('[Trade] Profile update:', payload.new.balance);
        setBalance(parseFloat(String(payload.new.balance || 0)));
      })
      .subscribe();
    
    // Real-time subscription for holdings changes
    const holdingsChannel = supabase
      .channel(`user-holdings-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'holdings',
        filter: `user_id=eq.${userId}`
      }, () => {
        // Reload all holdings on any change
        loadUserData(userId);
      })
      .subscribe();
    
    // Real-time subscription for orders (for wallet page sync)
    const ordersChannel = supabase
      .channel(`user-orders-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'orders',
        filter: `user_id=eq.${userId}`
      }, () => {
        // Trigger refresh event for child components
        window.dispatchEvent(new CustomEvent("orders-updated", { detail: { userId } }));
      })
      .subscribe();
    
    // Listen for trade-completed events for INSTANT user data refresh
    const handleTradeCompleted = (e: CustomEvent<TradeCompletedEventDetail>) => {
      if (e.detail?.userId === userId) {
        // Immediate refresh after trade
        loadUserData(userId);
      }
    };
    
    window.addEventListener("trade-completed", handleTradeCompleted as EventListener);
    
    return () => {
      profileChannel.unsubscribe();
      holdingsChannel.unsubscribe();
      ordersChannel.unsubscribe();
      window.removeEventListener("trade-completed", handleTradeCompleted as EventListener);
    };
  }, [userId]);

  // Token updates come from TokenSelector's realtime - no extra subscription needed here!
  // This eliminates duplicate subscriptions and reduces data usage to ~0%
  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };
  const currentHolding = selectedToken ? holdings[selectedToken.id] : null;
  const currentPrice = selectedToken?.current_price ? parseFloat(String(selectedToken.current_price)) : 0;
  const profitLoss = currentHolding && selectedToken && currentPrice > 0 ? {
    amount: currentPrice * currentHolding.amount - (currentHolding.buy_price || currentPrice) * currentHolding.amount,
    percent: currentHolding.buy_price ? (currentPrice - currentHolding.buy_price) / currentHolding.buy_price * 100 : 0
  } : null;
  // Desktop uses new full-page layout
  if (!isMobile) {
    return (
      <>
        {showOnboarding && <OnboardingTutorial onComplete={() => setShowOnboarding(false)} />}
        
        {/* Desktop Home Overlay */}
        {showDesktopHome && (
          <div className="fixed inset-0 z-50 bg-background overflow-auto">
            <div className="min-h-screen">
              <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-4 py-3 flex items-center justify-between">
                <h1 className="text-lg font-bold text-primary">Nexus Home</h1>
                <Button variant="outline" size="sm" onClick={() => setShowDesktopHome(false)}>
                  Back to Exchange
                </Button>
              </div>
              <HomePage 
                onSelectToken={(token) => {
                  handleSelectToken(token);
                  setShowDesktopHome(false);
                }} 
                onTabChange={() => setShowDesktopHome(false)}
                onDepositClick={() => setProfileOpen(true)}
                onRewardsClick={() => setShowRewards(true)}
                onEarnSectionNavigate={() => setShowRewards(true)}
                onWalletClick={() => setProfileOpen(true)}
                onBankingClick={(section) => {
                  setBankingSection(section);
                  setShowBanking(true);
                }}
                onLogout={handleLogout}
                onMiningClick={() => setShowMining(true)}
                onLaunchpadClick={() => setCreateTokenOpen(true)}
              />
            </div>
          </div>
        )}

        {/* Desktop Earn Page Overlay */}
        {showDesktopEarn && (
          <div className="fixed inset-0 z-50 bg-background overflow-auto">
            <div className="min-h-screen">
              <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b border-border px-4 py-3 flex items-center justify-between">
                <h1 className="text-lg font-bold text-primary">Earn</h1>
                <Button variant="outline" size="sm" onClick={() => setShowDesktopEarn(false)}>
                  Back to Exchange
                </Button>
              </div>
              <div className="max-w-4xl mx-auto p-4">
                <EarnPage />
              </div>
            </div>
          </div>
        )}

        {/* Desktop Banking Overlay */}
        {showBanking && (
          <div className="fixed inset-0 z-50 bg-background">
            <BankingDashboard 
              onBack={() => setShowBanking(false)} 
              userId={userId} 
              section={bankingSection} 
            />
          </div>
        )}

        {/* Deposit Page Overlay */}
        {showDeposit && (
          <div className="fixed inset-0 z-50 bg-background">
            <DepositPage onClose={() => setShowDeposit(false)} userId={userId} />
          </div>
        )}

        {/* Withdraw Page Overlay */}
        {showWithdraw && (
          <div className="fixed inset-0 z-50 bg-background">
            <WithdrawPage onClose={() => setShowWithdraw(false)} userId={userId} balance={balance} />
          </div>
        )}
        
        <CreateTokenModal userId={userId} open={createTokenOpen} setOpen={setCreateTokenOpen} />
        <SendMoneyModal userId={userId} open={sendMoneyOpen} setOpen={setSendMoneyOpen} />
        <UserOrdersModal open={userOrdersOpen} setOpen={setUserOrdersOpen} userId={userId} tokenId={selectedToken?.id || ""} />
        <UserProfileModal open={profileOpen} setOpen={setProfileOpen} userId={userId} balance={balance} />
        
        <DesktopTradingLayout
          selectedToken={selectedToken}
          onSelectToken={handleSelectToken}
          userId={userId}
          balance={balance}
          holding={currentHolding}
          session={session}
          profitLoss={profitLoss}
          onLogout={handleLogout}
          onProfileOpen={() => setProfileOpen(true)}
          onSendMoneyOpen={() => setSendMoneyOpen(true)}
          onCreateTokenOpen={() => setCreateTokenOpen(true)}
          onUserOrdersOpen={() => setUserOrdersOpen(true)}
          onNavigateAuth={() => navigate("/auth")}
          onBankingClick={(section) => {
            setBankingSection(section);
            setShowBanking(true);
          }}
          onWalletClick={() => setProfileOpen(true)}
          onEarnClick={() => setShowDesktopEarn(true)}
          onHomeClick={() => setShowDesktopHome(true)}
          onDepositClick={() => setShowDeposit(true)}
          onWithdrawClick={() => setShowWithdraw(true)}
        />
      </>
    );
  }

  // Mobile layout
  return <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Onboarding Tutorial */}
      {showOnboarding && <OnboardingTutorial onComplete={() => setShowOnboarding(false)} />}

      {/* Mobile Header with 24h Stats */}
      <header className="border-b border-border px-2 py-1.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1">
          <h1 className="text-sm font-bold">Nexus</h1>
          {/* 24h Stats - Clean Professional Design */}
          {selectedToken && (
            <div className="flex items-center gap-1.5 text-[10px] bg-muted/30 rounded px-1.5 py-0.5">
              <span className={`flex items-center gap-0.5 font-medium tabular-nums ${stats24h.change >= 0 ? "text-success" : "text-danger"}`}>
                {stats24h.change >= 0 ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                {stats24h.change >= 0 ? "+" : ""}{stats24h.change.toFixed(2)}%
              </span>
              <span className="text-muted-foreground/60">|</span>
              <span className="text-success/80 tabular-nums font-medium">
                H:{formatPrice(stats24h.high)}
              </span>
              <span className="text-danger/80 tabular-nums font-medium">
                L:{formatPrice(stats24h.low)}
              </span>
            </div>
          )}
        </div>
        <TokenSelector selectedToken={selectedToken} onSelectToken={handleSelectToken} userId={userId} />
      </header>

      <CreateTokenModal userId={userId} open={createTokenOpen} setOpen={setCreateTokenOpen} />
      <SendMoneyModal userId={userId} open={sendMoneyOpen} setOpen={setSendMoneyOpen} />
      <UserOrdersModal open={userOrdersOpen} setOpen={setUserOrdersOpen} userId={userId} tokenId={selectedToken?.id || ""} />
      <UserProfileModal open={profileOpen} setOpen={setProfileOpen} userId={userId} balance={balance} />
      <TokenAdminModal 
        open={tokenAdminOpen} 
        onClose={() => setTokenAdminOpen(false)} 
        token={ownedTokens.find(t => t.id === selectedToken?.id) || ownedTokens[0] || null} 
      />
      
      {/* Social Components */}
      <MessengerInbox
        open={messengerOpen}
        onClose={() => { setMessengerOpen(false); setMessengerChatUserId(null); }}
        userId={userId}
        initialChatUserId={messengerChatUserId}
      />
      <PublicProfile
        open={publicProfileOpen}
        onClose={() => { setPublicProfileOpen(false); setPublicProfileUserId(null); }}
        profileUserId={publicProfileUserId || ''}
        currentUserId={userId || null}
        onOpenMessages={(partnerId) => {
          setMessengerChatUserId(partnerId);
          setMessengerOpen(true);
        }}
      />
      
      <MobileMenu 
        open={menuOpen} 
        onClose={() => setMenuOpen(false)} 
        onLogout={handleLogout} 
        onCreateToken={() => setCreateTokenOpen(true)} 
        onSendMoney={() => setSendMoneyOpen(true)} 
        onOpenProfile={() => setProfileOpen(true)} 
        onTokenAdmin={() => setTokenAdminOpen(true)}
        onOpenMessages={() => setMessengerOpen(true)}
        onViewProfile={(id) => {
          setPublicProfileUserId(id);
          setPublicProfileOpen(true);
        }}
        isLoggedIn={!!session} 
        hasOwnedTokens={ownedTokens.length > 0}
        userId={userId}
      />

      {/* Mobile Layout - Tab Caching */}
      <div className="flex-1 overflow-hidden pb-14">
        {/* Rewards Page Overlay */}
        {showRewards && (
          <div className="absolute inset-0 z-50 bg-background">
            <RewardsPage onBack={() => setShowRewards(false)} />
          </div>
        )}
        {/* Banking Dashboard Overlay */}
        {showBanking && (
          <div className="absolute inset-0 z-50 bg-background">
            <BankingDashboard onBack={() => setShowBanking(false)} userId={userId} section={bankingSection} />
          </div>
        )}
        {/* Mining Page Overlay */}
        {showMining && (
          <div className="absolute inset-0 z-50 bg-background">
            <MiningPage 
              onBack={() => setShowMining(false)} 
              userId={userId} 
              balance={balance}
              onBalanceChange={setBalance}
            />
          </div>
        )}
        {/* Home Tab */}
        <div className={`h-full ${mobileTab === "home" ? "block" : "hidden"}`}>
          <HomePage 
            onSelectToken={handleSelectToken} 
            onTabChange={(tab) => {
              setMobileTab(tab);
              // Clear scroll target when switching away from earn
              if (tab !== "earn") {
                setEarnScrollTo(null);
              }
            }}
            onDepositClick={() => setProfileOpen(true)}
            onRewardsClick={() => setShowRewards(true)}
            onEarnSectionNavigate={(section) => {
              setEarnScrollTo(section);
              setMobileTab("earn");
            }}
            onWalletClick={() => setProfileOpen(true)}
            onBankingClick={(section) => {
              setBankingSection(section);
              setShowBanking(true);
            }}
            onLogout={handleLogout}
            onMiningClick={() => {
              setShowMining(true);
            }}
            onLaunchpadClick={() => {
              // Open Create Token Modal for launching new tokens
              setCreateTokenOpen(true);
            }}
          />
        </div>
        {/* Exchange Tab */}
        <div className={`h-full flex flex-col ${mobileTab === "exchange" ? "block" : "hidden"}`}>
          <div className="h-[280px] border-b border-border trading-chart">
            <TradingChart token={selectedToken} userId={userId} />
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
          <EarnPage scrollToSection={earnScrollTo} />
        </div>
        {/* Wallet Tab */}
        <div className={`h-full ${mobileTab === "wallet" ? "block" : "hidden"}`}>
          <WalletPage 
            userId={userId} 
            userEmail={session?.user?.email}
            balance={balance} 
            onTabChange={setMobileTab}
          />
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav activeTab={mobileTab} onTabChange={(tab) => {
        // Close banking/rewards/mining overlays when switching tabs
        if (tab === "wallet" || tab === "earn") {
          setShowBanking(false);
          setShowRewards(false);
          setShowMining(false);
        }
        setMobileTab(tab);
      }} onMenuClick={() => setMenuOpen(prev => !prev)} balance={balance} />
    </div>;
};

export default Trade;