import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TradingChart } from "@/components/trading/TradingChart";
import { OrderBook } from "@/components/trading/OrderBook";
import { TradePanel } from "@/components/trading/TradePanel";
import { TokenSelector } from "@/components/trading/TokenSelector";
import { TokenInfo } from "@/components/trading/TokenInfo";
import { CreateTokenModal } from "@/components/trading/CreateTokenModal";
import { SendMoneyModal } from "@/components/trading/SendMoneyModal";
import { OwnerReservePanel } from "@/components/trading/OwnerReservePanel";
import { UserOrdersModal } from "@/components/trading/UserOrdersModal";
import { UserProfileModal } from "@/components/trading/UserProfileModal";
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
  const navigate = useNavigate();
  const clickTimeout = useRef<NodeJS.Timeout | null>(null);
  const clickCount = useRef(0);
  const tokenInitialized = useRef(false);
  useTrading(); // Initialize trading system

  // Token selection now handled by TokenSelector with auto-default to first token
  // This just ensures we keep the ref for persistence
  useEffect(() => {
    tokenInitialized.current = true;
  }, []);

  // Save token selection to localStorage
  const handleSelectToken = (token: any) => {
    setSelectedToken(token);
    if (token?.id) {
      localStorage.setItem('nexus-selected-token', token.id);
    }
  };

  useEffect(() => {
    // Check auth status - but don't redirect if not logged in (allow viewing)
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

  const loadUserData = async (uid: string) => {
    // Load profile
    const {
      data: profile
    } = await supabase.from("profiles").select("*").eq("id", uid).single();
    if (profile) {
      setBalance(parseFloat(String(profile.balance)));
    }

    // Load holdings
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

  useEffect(() => {
    if (!userId) return;

    // Subscribe to balance changes
    const profileChannel = supabase.channel("user-profile").on("postgres_changes", {
      event: "UPDATE",
      schema: "public",
      table: "profiles",
      filter: `id=eq.${userId}`
    }, payload => {
      setBalance(parseFloat(String(payload.new.balance)));
    }).subscribe();

    // Subscribe to holdings changes
    const holdingsChannel = supabase.channel("user-holdings").on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "holdings",
      filter: `user_id=eq.${userId}`
    }, () => {
      loadUserData(userId);
    }).subscribe();

    return () => {
      supabase.removeChannel(profileChannel);
      supabase.removeChannel(holdingsChannel);
    };
  }, [userId]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/auth");
  };

  const handleTitleClick = () => {
    clickCount.current += 1;
    if (clickTimeout.current) {
      clearTimeout(clickTimeout.current);
    }
    clickTimeout.current = setTimeout(() => {
      if (clickCount.current === 1) {
        // Single click - refresh
        if (userId) {
          loadUserData(userId);
        }
      } else if (clickCount.current === 2) {
        // Double click - open create token
        setCreateTokenOpen(true);
      }
      clickCount.current = 0;
    }, 300);
  };

  const currentHolding = selectedToken ? holdings[selectedToken.id] : null;

  // Calculate profit/loss
  const profitLoss = currentHolding && selectedToken ? {
    amount: parseFloat(selectedToken.current_price) * currentHolding.amount - (currentHolding.buy_price || parseFloat(selectedToken.current_price)) * currentHolding.amount,
    percent: currentHolding.buy_price ? (parseFloat(selectedToken.current_price) - currentHolding.buy_price) / currentHolding.buy_price * 100 : 0
  } : null;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold cursor-pointer hover:opacity-80 transition-opacity" onClick={handleTitleClick}>
            Nexus Trade
          </h1>
          <TokenSelector selectedToken={selectedToken} onSelectToken={handleSelectToken} userId={userId} />
          {session && (
            <Button variant="outline" size="sm" onClick={() => setSendMoneyOpen(true)} className="gap-1">
              <Send className="h-3 w-3" />
              <span className="text-xs">Send</span>
            </Button>
          )}
        </div>
        <div className="flex items-center gap-4">
          {session ? (
            <>
              <div 
                className="text-sm cursor-pointer hover:bg-secondary/50 transition-all px-3 py-1.5 rounded-lg flex items-center gap-2"
                onClick={() => setProfileOpen(true)}
              >
                <Wallet className="w-4 h-4 text-primary" />
                <span className="text-foreground font-semibold">${formatNumber(balance)}</span>
              </div>
              {currentHolding && selectedToken && (
                <div className="text-sm flex items-center gap-2">
                  <div>
                    <span className="text-muted-foreground">{selectedToken.symbol}: </span>
                    <span className="text-foreground font-semibold">{currentHolding.amount.toFixed(4)}</span>
                  </div>
                  {profitLoss && (
                    <div className={`text-xs font-medium ${profitLoss.amount >= 0 ? "text-success" : "text-danger"}`}>
                      {profitLoss.amount >= 0 ? "+" : ""}{profitLoss.percent.toFixed(2)}%
                      <span className="ml-1">
                        ({profitLoss.amount >= 0 ? "+" : ""}${Math.abs(profitLoss.amount).toFixed(2)})
                      </span>
                    </div>
                  )}
                </div>
              )}
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <Button variant="default" size="sm" onClick={() => navigate("/auth")}>
              Login to Trade
            </Button>
          )}
        </div>
      </header>

      <CreateTokenModal userId={userId} open={createTokenOpen} setOpen={setCreateTokenOpen} />
      <SendMoneyModal userId={userId} open={sendMoneyOpen} setOpen={setSendMoneyOpen} />
      <UserOrdersModal 
        open={userOrdersOpen} 
        setOpen={setUserOrdersOpen} 
        userId={userId}
        tokenId={selectedToken?.id || ""}
      />
      <UserProfileModal
        open={profileOpen}
        setOpen={setProfileOpen}
        userId={userId}
        balance={balance}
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

      {/* Mobile Layout - Stacked with scrollable orderbook */}
      <div className="lg:hidden flex-1 overflow-y-auto">
        <div className="h-[300px] border-b border-border relative">
          <TradingChart token={selectedToken} />
          <TokenInfo token={selectedToken} holding={currentHolding} isOwner={selectedToken?.creator_id === userId} />
        </div>
        <div className="border-b border-border">
          <TradePanel token={selectedToken} userId={userId} balance={balance} holding={currentHolding} />
        </div>
        <div className="min-h-[400px]">
          <OrderBook token={selectedToken} userId={userId} />
        </div>
      </div>
    </div>
  );
};

export default Trade;
