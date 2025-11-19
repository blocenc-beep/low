import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TradingChart } from "@/components/trading/TradingChart";
import { OrderBook } from "@/components/trading/OrderBook";
import { TradePanel } from "@/components/trading/TradePanel";
import { TokenSelector } from "@/components/trading/TokenSelector";
import { TokenInfo } from "@/components/trading/TokenInfo";
import { useTrading } from "@/hooks/useTrading";

const Trade = () => {
  const [selectedToken, setSelectedToken] = useState<any>(null);
  const [balance, setBalance] = useState(10000);
  const [userId, setUserId] = useState<string>("");

  useTrading(); // Initialize trading system

  useEffect(() => {
    initializeUser();
  }, []);

  const initializeUser = async () => {
    const walletAddress = `wallet-${Date.now()}`;
    
    const { data: existingUser } = await supabase
      .from("users")
      .select("*")
      .eq("wallet_address", walletAddress)
      .single();

    if (existingUser) {
      setUserId(existingUser.id);
      setBalance(parseFloat(String(existingUser.balance)));
    } else {
      const { data: newUser } = await supabase
        .from("users")
        .insert({ wallet_address: walletAddress })
        .select()
        .single();
      
      if (newUser) {
        setUserId(newUser.id);
        setBalance(parseFloat(String(newUser.balance)));
      }
    }
  };

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("user-balance")
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "users",
        filter: `id=eq.${userId}`,
      }, (payload) => {
        setBalance(parseFloat(String(payload.new.balance)));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-bold">Nexus Trade</h1>
          <TokenSelector 
            selectedToken={selectedToken} 
            onSelectToken={setSelectedToken} 
          />
        </div>
        <div className="text-sm text-muted-foreground">
          Balance: <span className="text-foreground font-semibold">${balance.toFixed(2)}</span>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-0 h-[calc(100vh-57px)]">
        <div className="flex flex-col">
          <div className="h-[60%] border-b border-border relative">
            <TradingChart token={selectedToken} />
            <TokenInfo token={selectedToken} />
          </div>
          <div className="h-[40%]">
            <TradePanel token={selectedToken} userId={userId} balance={balance} />
          </div>
        </div>
        <div className="border-l border-border">
          <OrderBook token={selectedToken} />
        </div>
      </div>
    </div>
  );
};

export default Trade;
