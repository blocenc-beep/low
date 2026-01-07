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
import { useTrading } from "@/hooks/useTrading";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogOut, Send, Wallet } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";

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
  const [mobileTab, setMobileTab] = useState("exchange");
  const navigate = useNavigate();
  const clickTimeout = useRef<NodeJS.Timeout | null>(null);
  const clickCount = useRef(0);
  useTrading();

  const handleSelectToken = (token: any) => {
    setSelectedToken(token);
    if (token?.id) {
      localStorage.setItem('nexus-selected-token', token.id);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setSession(session);
        setUserId(session.user.id);
        loadUserData(session.user.id);
      }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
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

  const loadUserData = async (uid: string) => {
    const { data: profile } = await supabase.from("profiles").select("*").eq("id", uid).single();
    if (profile) setBalance(parseFloat(String(profile.balance)));

    const { data: holdingsData } = await supabase.from("holdings").select("*, tokens(*)").eq("user_id", uid);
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

  useEffect(() => {
    if (!userId) return;
    const profileChannel = supabase.channel("user-profile").on("postgres_changes", {
      event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${userId}`
    }, payload => setBalance(parseFloat(String(payload.new.balance)))).subscribe();

    const holdingsChannel = supabase.channel("user-holdings").on("postgres_changes", {
      event: "*", schema: "public", table: "holdings", filter: `user_id=eq.${userId}`
    }, () => loadUserData(userId)).subscribe();

    return () => {
      supabase.removeChannel(profileChannel);
      supabase.removeChannel(holdingsChannel);
    };
  }, [userId]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };

  const currentHolding = selectedToken ? holdings[selectedToken.id] : null;
  const profitLoss = currentHolding && selectedToken ? {
    amount: parseFloat(selectedToken.current_price) * currentHolding.amount - (currentHolding.buy_price || parseFloat(selectedToken.current_price)) * currentHolding.amount,
    percent: currentHolding.buy_price ? (parseFloat(selectedToken.current_price) - currentHolding.buy_price) / currentHolding.buy_price * 100 : 0
  } : null;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Desktop Header */}
      <header className="hidden lg:flex border-b border-border px-4 py-2 items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold">Nexus Trade</h1>
          <TokenSelector selectedToken={selectedToken} onSelectToken={handleSelectToken} userId={userId} />
          {session && (
            <Button variant="outline" size="sm" onClick={() => setSendMoneyOpen(true)} className="gap-1">
              <Send className="h-3 w-3" /><span className="text-xs">Send</span>
            </Button>
          )}
        </div>
        <div className="flex items-center gap-4">
          {session ? (
            <>
              <div className="text-sm cursor-pointer hover:bg-secondary/50 px-3 py-1.5 rounded-lg flex items-center gap-2" onClick={() => setProfileOpen(true)}>
                <Wallet className="w-4 h-4 text-primary" />
                <span className="font-semibold">${formatNumber(balance)}</span>
              </div>
              {currentHolding && selectedToken && profitLoss && (
                <div className={`text-xs font-medium ${profitLoss.amount >= 0 ? "text-success" : "text-danger"}`}>
                  {profitLoss.amount >= 0 ? "+" : ""}{profitLoss.percent.toFixed(2)}% (${Math.abs(profitLoss.amount).toFixed(2)})
                </div>
              )}
              <Button variant="ghost" size="sm" onClick={handleLogout}><LogOut className="h-4 w-4" /></Button>
            </>
          ) : (
            <Button variant="default" size="sm" onClick={() => navigate("/auth")}>Login to Trade</Button>
          )}
        </div>
      </header>

      {/* Mobile Header */}
      <header className="lg:hidden border-b border-border px-3 py-2 flex items-center justify-between shrink-0">
        <h1 className="text-lg font-bold">Nexus</h1>
        <TokenSelector selectedToken={selectedToken} onSelectToken={handleSelectToken} userId={userId} />
      </header>

      <CreateTokenModal userId={userId} open={createTokenOpen} setOpen={setCreateTokenOpen} />
      <SendMoneyModal userId={userId} open={sendMoneyOpen} setOpen={setSendMoneyOpen} />
      <UserOrdersModal open={userOrdersOpen} setOpen={setUserOrdersOpen} userId={userId} tokenId={selectedToken?.id || ""} />
      <UserProfileModal open={profileOpen} setOpen={setProfileOpen} userId={userId} balance={balance} />
      <MobileMenu 
        open={menuOpen} 
        onClose={() => setMenuOpen(false)} 
        onLogout={handleLogout}
        onCreateToken={() => setCreateTokenOpen(true)}
        onSendMoney={() => setSendMoneyOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
        isLoggedIn={!!session}
      />

      {/* Desktop Layout */}
      <div className="hidden lg:grid lg:grid-cols-[1fr_280px] flex-1 overflow-hidden">
        <div className="flex flex-col overflow-hidden">
          <div className="h-[55%] border-b border-border relative">
            <TradingChart token={selectedToken} />
            <TokenInfo token={selectedToken} holding={currentHolding} isOwner={selectedToken?.creator_id === userId} />
          </div>
          <div className="h-[45%] overflow-auto">
            <TradePanel token={selectedToken} userId={userId} balance={balance} holding={currentHolding} />
          </div>
        </div>
        <div className="border-l border-border overflow-hidden">
          <OrderBook token={selectedToken} userId={userId} />
        </div>
      </div>

      {/* Mobile Layout - Binance Style with Tab Caching */}
      <div className="lg:hidden flex-1 overflow-hidden pb-14">
        {/* Exchange Tab - keep mounted but hidden when not active */}
        <div className={`h-full flex flex-col ${mobileTab === "exchange" ? "block" : "hidden"}`}>
          <div className="h-[200px] border-b border-border">
            <TradingChart token={selectedToken} />
          </div>
          <div className="flex-1 flex overflow-hidden">
            <div className="w-[45%] border-r border-border overflow-y-auto">
              <OrderBook token={selectedToken} userId={userId} />
            </div>
            <div className="w-[55%] overflow-y-auto">
              <MobileTradePanel token={selectedToken} userId={userId} balance={balance} holding={currentHolding} />
            </div>
          </div>
        </div>
        {/* Earn Tab - keep mounted but hidden when not active */}
        <div className={mobileTab === "earn" ? "block h-full" : "hidden"}>
          <EarnPage />
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav
        activeTab={mobileTab}
        onTabChange={setMobileTab}
        onWalletClick={() => setProfileOpen(true)}
        onMenuClick={() => setMenuOpen(true)}
        balance={balance}
      />
    </div>
  );
};

export default Trade;
