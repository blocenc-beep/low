import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TradingChart } from "@/components/trading/TradingChart";
import { OrderBook } from "@/components/trading/OrderBook";
import { TradePanel } from "@/components/trading/TradePanel";
import { TokenSelector } from "@/components/trading/TokenSelector";
import { TokenInfo } from "@/components/trading/TokenInfo";
import { CreateTokenModal } from "@/components/trading/CreateTokenModal";
import { useTrading } from "@/hooks/useTrading";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";

const Trade = () => {
  const [selectedToken, setSelectedToken] = useState<any>(null);
  const [balance, setBalance] = useState(0);
  const [holdings, setHoldings] = useState<any>({});
  const [userId, setUserId] = useState<string>("");
  const [session, setSession] = useState<any>(null);
  const navigate = useNavigate();

  useTrading(); // Initialize trading system

  useEffect(() => {
    // Check auth status
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) {
        navigate("/auth");
      } else {
        setSession(session);
        setUserId(session.user.id);
        loadUserData(session.user.id);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth");
      } else {
        setSession(session);
        setUserId(session.user.id);
        loadUserData(session.user.id);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const loadUserData = async (uid: string) => {
    // Load profile
    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", uid)
      .single();

    if (profile) {
      setBalance(parseFloat(String(profile.balance)));
    }

    // Load holdings
    const { data: holdingsData } = await supabase
      .from("holdings")
      .select("*, tokens(*)")
      .eq("user_id", uid);

    if (holdingsData) {
      const holdingsMap: any = {};
      holdingsData.forEach((h: any) => {
        holdingsMap[h.token_id] = {
          amount: parseFloat(String(h.amount)),
          token: h.tokens,
        };
      });
      setHoldings(holdingsMap);
    }
  };

  useEffect(() => {
    if (!userId) return;

    // Subscribe to balance changes
    const profileChannel = supabase
      .channel("user-profile")
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "profiles",
        filter: `id=eq.${userId}`,
      }, (payload) => {
        setBalance(parseFloat(String(payload.new.balance)));
      })
      .subscribe();

    // Subscribe to holdings changes
    const holdingsChannel = supabase
      .channel("user-holdings")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "holdings",
        filter: `user_id=eq.${userId}`,
      }, () => {
        loadUserData(userId);
      })
      .subscribe();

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

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold">Nexus Trade</h1>
          <TokenSelector 
            selectedToken={selectedToken} 
            onSelectToken={setSelectedToken}
            userId={userId}
          />
          <CreateTokenModal userId={userId} />
        </div>
        <div className="flex items-center gap-4">
          <div className="text-sm">
            <span className="text-muted-foreground">Balance: </span>
            <span className="text-foreground font-semibold">${balance.toFixed(2)}</span>
          </div>
          {currentHolding && (
            <div className="text-sm">
              <span className="text-muted-foreground">{selectedToken?.symbol}: </span>
              <span className="text-foreground font-semibold">{currentHolding.amount.toFixed(8)}</span>
            </div>
          )}
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-0 h-[calc(100vh-57px)]">
        <div className="flex flex-col">
          <div className="h-[60%] border-b border-border relative">
            <TradingChart token={selectedToken} />
            <TokenInfo token={selectedToken} />
          </div>
          <div className="h-[40%]">
            <TradePanel 
              token={selectedToken} 
              userId={userId} 
              balance={balance}
              holding={currentHolding}
            />
          </div>
        </div>
        <div className="border-l border-border">
          <OrderBook token={selectedToken} userId={userId} />
        </div>
      </div>
    </div>
  );
};

export default Trade;
