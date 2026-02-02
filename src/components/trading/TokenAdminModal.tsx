import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, TrendingUp, TrendingDown, Plus, Minus, RefreshCw, Settings2, Wallet, Users, Coins, Bot } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { formatNumber } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { TokenListItem } from "@/types/trading";

interface TokenAdminModalProps {
  open: boolean;
  onClose: () => void;
  token: TokenListItem | null;
}

interface BotPool {
  id: string;
  token_id: string;
  usdt_balance: number;
  token_balance: number;
  total_deposited: number;
  total_withdrawn: number;
}

// Virtual bot IDs
const VIRTUAL_BOT_IDS = [
  '00000000-0001-0000-0000-000000000001',
  '00000000-0001-0000-0000-000000000002',
  '00000000-0001-0000-0000-000000000003',
  '00000000-0001-0000-0000-000000000004',
  '00000000-0001-0000-0000-000000000005',
  '00000000-0001-0000-0000-000000000006',
  '00000000-0001-0000-0000-000000000007',
  '00000000-0001-0000-0000-000000000008',
  '00000000-0001-0000-0000-000000000009',
  '00000000-0001-0000-0000-000000000010',
];

export const TokenAdminModal = ({ open, onClose, token }: TokenAdminModalProps) => {
  const [loading, setLoading] = useState(true);
  const [pool, setPool] = useState<BotPool | null>(null);
  const [userBalance, setUserBalance] = useState(0);
  const [userTokenBalance, setUserTokenBalance] = useState(0);
  const [usdtAmount, setUsdtAmount] = useState("");
  const [tokenAmount, setTokenAmount] = useState("");
  const [activeBots, setActiveBots] = useState(0);
  const [totalBots, setTotalBots] = useState(8);
  
  // Bot P/L stats
  const [botPL, setBotPL] = useState({
    sold: 0,      // USD earned from selling to users
    bought: 0,    // USD spent buying from users
    trades: 0,
  });

  const loadData = useCallback(async () => {
    if (!token?.id) return;
    setLoading(true);
    
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Parallel data fetching
      const [profileRes, poolRes, holdingRes, botsRes, tradesRes] = await Promise.all([
        supabase.from("profiles").select("balance").eq("id", user.id).single(),
        supabase.from("bot_pools").select("*").eq("token_id", token.id).maybeSingle(),
        supabase.from("holdings").select("amount").eq("user_id", user.id).eq("token_id", token.id).maybeSingle(),
        supabase.from("market_maker_bots").select("id, status").eq("token_id", token.id),
        supabase.from("trades").select("buyer_id, seller_id, total").eq("token_id", token.id),
      ]);

      // User balance
      setUserBalance(profileRes.data?.balance || 0);
      setUserTokenBalance(holdingRes.data?.amount || 0);

      // Pool data - create if not exists
      if (poolRes.data) {
        setPool(poolRes.data);
      } else {
        // Create pool with initial allocation from token
        const initialUsdt = parseFloat(String(token.bot_initial_liquidity_usdt || 0));
        const tokenPercent = parseFloat(String(token.bot_token_allocation_percent || 0));
        const tokenAlloc = (parseFloat(String(token.total_supply || 0)) * tokenPercent) / 100;
        
        const { data: newPool } = await supabase
          .from("bot_pools")
          .insert({ 
            token_id: token.id, 
            usdt_balance: initialUsdt,
            token_balance: tokenAlloc,
            total_deposited: initialUsdt 
          })
          .select()
          .single();
        setPool(newPool);
      }

      // Bots stats
      if (botsRes.data) {
        setTotalBots(botsRes.data.length);
        setActiveBots(botsRes.data.filter(b => b.status === 'active').length);
      }

      // P/L calculation from trades
      let sold = 0, bought = 0, trades = 0;
      if (tradesRes.data) {
        tradesRes.data.forEach((trade) => {
          const buyerIsBot = VIRTUAL_BOT_IDS.includes(trade.buyer_id || '');
          const sellerIsBot = VIRTUAL_BOT_IDS.includes(trade.seller_id || '');
          
          if (buyerIsBot && !sellerIsBot) {
            // Bot bought from real user
            bought += parseFloat(String(trade.total || 0));
            trades++;
          } else if (!buyerIsBot && sellerIsBot) {
            // Bot sold to real user
            sold += parseFloat(String(trade.total || 0));
            trades++;
          }
        });
      }
      setBotPL({ sold, bought, trades });

    } catch (error) {
      console.error("Error loading admin data:", error);
    } finally {
      setLoading(false);
    }
  }, [token?.id, token?.bot_initial_liquidity_usdt, token?.bot_token_allocation_percent, token?.total_supply]);

  // Load data and subscribe to updates
  useEffect(() => {
    if (!open || !token?.id) return;
    loadData();
    
    const channel = supabase
      .channel(`admin-pool-${token.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bot_pools', filter: `token_id=eq.${token.id}` }, 
        (payload) => payload.new && setPool(payload.new as BotPool))
      .subscribe();
    
    return () => { channel.unsubscribe(); };
  }, [open, token?.id, loadData]);

  // USDT Deposit
  const handleDepositUsdt = async () => {
    const amt = parseFloat(usdtAmount);
    if (!amt || amt <= 0 || amt > userBalance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }
    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "deposit_pool", token_id: token?.id, amount: amt }
      });
      if (error || data?.error) throw new Error(data?.error || "Failed");
      toast({ title: `Deposited $${amt.toFixed(2)}` });
      setUsdtAmount("");
      loadData();
    } catch (e: unknown) {
      toast({ title: (e as Error).message, variant: "destructive" });
    }
  };

  // USDT Withdraw
  const handleWithdrawUsdt = async () => {
    const amt = parseFloat(usdtAmount);
    if (!amt || amt <= 0 || !pool || amt > pool.usdt_balance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }
    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "withdraw_pool", token_id: token?.id, amount: amt }
      });
      if (error || data?.error) throw new Error(data?.error || "Failed");
      toast({ title: `Withdrew $${amt.toFixed(2)}` });
      setUsdtAmount("");
      loadData();
    } catch (e: unknown) {
      toast({ title: (e as Error).message, variant: "destructive" });
    }
  };

  // Token Deposit
  const handleDepositToken = async () => {
    const amt = parseFloat(tokenAmount);
    if (!amt || amt <= 0 || amt > userTokenBalance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }
    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "deposit_token", token_id: token?.id, amount: amt }
      });
      if (error || data?.error) throw new Error(data?.error || "Failed");
      toast({ title: `Deposited ${amt} ${token?.symbol}` });
      setTokenAmount("");
      loadData();
    } catch (e: unknown) {
      toast({ title: (e as Error).message, variant: "destructive" });
    }
  };

  // Token Withdraw
  const handleWithdrawToken = async () => {
    const amt = parseFloat(tokenAmount);
    if (!amt || amt <= 0 || !pool || amt > (pool.token_balance || 0)) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }
    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "withdraw_token", token_id: token?.id, amount: amt }
      });
      if (error || data?.error) throw new Error(data?.error || "Failed");
      toast({ title: `Withdrew ${amt} ${token?.symbol}` });
      setTokenAmount("");
      loadData();
    } catch (e: unknown) {
      toast({ title: (e as Error).message, variant: "destructive" });
    }
  };

  // Add Bots Handler
  const handleAddBots = async (count: number) => {
    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "add_bots", token_id: token?.id, count }
      });
      if (error || data?.error) throw new Error(data?.error || "Failed");
      toast({ title: `Added ${count} bots successfully!` });
      loadData();
    } catch (e: unknown) {
      toast({ title: (e as Error).message, variant: "destructive" });
    }
  };

  if (!open) return null;

  const netPL = botPL.sold - botPL.bought;
  const plPercent = botPL.bought > 0 ? (netPL / botPL.bought) * 100 : (botPL.sold > 0 ? 100 : 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      
      <div className="relative w-full max-w-md mx-4 bg-gradient-to-b from-card to-background border border-border rounded-2xl shadow-2xl max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border bg-secondary/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
              <Settings2 className="w-5 h-5 text-primary" />
            </div>
            <div>
              <span className="font-bold text-lg">{token?.symbol}</span>
              <span className="text-muted-foreground ml-1.5 text-sm">Admin</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-[10px] text-success bg-success/10 px-2 py-1 rounded-full animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
              Live
            </div>
            <button onClick={onClose} className="p-2 hover:bg-secondary rounded-xl transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <ScrollArea className="h-[calc(90vh-80px)]">
          <div className="p-4 space-y-4">
            {loading ? (
              <div className="flex justify-center py-12">
                <RefreshCw className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : (
              <>
                {/* Section 1: Bot Performance (P/L) */}
                <div className={`rounded-xl p-4 border ${netPL >= 0 ? 'bg-success/5 border-success/30' : 'bg-danger/5 border-danger/30'}`}>
                  <div className="flex items-center gap-2 mb-4">
                    {netPL >= 0 ? <TrendingUp className="w-5 h-5 text-success" /> : <TrendingDown className="w-5 h-5 text-danger" />}
                    <span className="font-semibold">Bot Performance (P/L)</span>
                  </div>
                  
                  <div className="grid grid-cols-3 gap-3 mb-4">
                    {/* Profit (Sold) */}
                    <div className="bg-background/60 rounded-xl p-3 text-center border border-success/20">
                      <p className="text-[10px] text-muted-foreground mb-1">PROFIT</p>
                      <p className="text-lg font-bold text-success">+${formatNumber(botPL.sold)}</p>
                      <p className="text-[10px] text-muted-foreground">Sold to users</p>
                    </div>
                    
                    {/* Loss (Bought) */}
                    <div className="bg-background/60 rounded-xl p-3 text-center border border-danger/20">
                      <p className="text-[10px] text-muted-foreground mb-1">LOSS</p>
                      <p className="text-lg font-bold text-danger">-${formatNumber(botPL.bought)}</p>
                      <p className="text-[10px] text-muted-foreground">Bought from users</p>
                    </div>
                    
                    {/* Net P/L */}
                    <div className={`rounded-xl p-3 text-center ${netPL >= 0 ? 'bg-success/20 border border-success/40' : 'bg-danger/20 border border-danger/40'}`}>
                      <p className="text-[10px] text-muted-foreground mb-1">NET P/L</p>
                      <p className={`text-lg font-bold ${netPL >= 0 ? 'text-success' : 'text-danger'}`}>
                        {netPL >= 0 ? '+' : ''}{plPercent.toFixed(1)}%
                      </p>
                      <p className={`text-[10px] ${netPL >= 0 ? 'text-success' : 'text-danger'}`}>
                        {netPL >= 0 ? '+' : ''}${formatNumber(netPL)}
                      </p>
                    </div>
                  </div>
                  
                  {/* Trade Stats */}
                  <div className="flex items-center justify-center gap-4 text-sm text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      <span>Real User Trades: <span className="text-foreground font-medium">{botPL.trades}</span></span>
                    </div>
                    <span className="text-border">|</span>
                    <span>Active Bots: <span className="text-success font-medium">{activeBots}</span>/{totalBots}</span>
                  </div>
                </div>

                {/* Section 2: Liquidity Pool */}
                <div className="bg-secondary/20 rounded-xl p-4 border border-border">
                  <div className="flex items-center gap-2 mb-4">
                    <Wallet className="w-5 h-5 text-primary" />
                    <span className="font-semibold">Liquidity Pool</span>
                  </div>
                  
                  {/* Pool Balances Side by Side */}
                  <div className="grid grid-cols-2 gap-4">
                    {/* USDT Pool */}
                    <div className="bg-background/50 rounded-xl p-3 border border-success/20">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-6 h-6 rounded-full bg-success/20 flex items-center justify-center">
                          <span className="text-xs font-bold text-success">$</span>
                        </div>
                        <span className="text-sm font-medium">USDT Pool</span>
                      </div>
                      <p className="text-2xl font-bold text-success mb-3">${formatNumber(pool?.usdt_balance || 0)}</p>
                      
                      {/* Quick buttons */}
                      <div className="flex gap-1 mb-2">
                        {[25, 50, 75, 100].map(pct => (
                          <button
                            key={pct}
                            onClick={() => setUsdtAmount(String((userBalance * pct / 100).toFixed(2)))}
                            className="flex-1 text-[10px] py-1 bg-secondary hover:bg-secondary/80 rounded text-muted-foreground"
                          >
                            {pct === 100 ? 'Max' : `${pct}%`}
                          </button>
                        ))}
                      </div>
                      
                      <Input
                        type="number"
                        placeholder="Amount"
                        value={usdtAmount}
                        onChange={(e) => setUsdtAmount(e.target.value)}
                        className="h-9 mb-2 text-sm"
                      />
                      
                      <div className="flex gap-2">
                        <Button onClick={handleDepositUsdt} size="sm" className="flex-1 h-8 bg-success hover:bg-success/80">
                          <Plus className="w-3 h-3 mr-1" /> Add
                        </Button>
                        <Button onClick={handleWithdrawUsdt} size="sm" variant="destructive" className="flex-1 h-8">
                          <Minus className="w-3 h-3 mr-1" /> Out
                        </Button>
                      </div>
                      
                      <p className="text-[10px] text-muted-foreground mt-2 text-center">
                        Your wallet: ${formatNumber(userBalance)}
                      </p>
                    </div>

                    {/* Token Pool */}
                    <div className="bg-background/50 rounded-xl p-3 border border-blue-500/20">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-6 h-6 rounded-full bg-blue-500/20 flex items-center justify-center">
                          <Coins className="w-3 h-3 text-blue-400" />
                        </div>
                        <span className="text-sm font-medium">{token?.symbol} Pool</span>
                      </div>
                      <p className="text-2xl font-bold text-blue-400 mb-3">{formatNumber(pool?.token_balance || 0)}</p>
                      
                      {/* Quick buttons */}
                      <div className="flex gap-1 mb-2">
                        {[25, 50, 75, 100].map(pct => (
                          <button
                            key={pct}
                            onClick={() => setTokenAmount(String((userTokenBalance * pct / 100).toFixed(4)))}
                            className="flex-1 text-[10px] py-1 bg-secondary hover:bg-secondary/80 rounded text-muted-foreground"
                          >
                            {pct === 100 ? 'Max' : `${pct}%`}
                          </button>
                        ))}
                      </div>
                      
                      <Input
                        type="number"
                        placeholder="Amount"
                        value={tokenAmount}
                        onChange={(e) => setTokenAmount(e.target.value)}
                        className="h-9 mb-2 text-sm"
                      />
                      
                      <div className="flex gap-2">
                        <Button onClick={handleDepositToken} size="sm" className="flex-1 h-8 bg-blue-600 hover:bg-blue-500">
                          <Plus className="w-3 h-3 mr-1" /> Add
                        </Button>
                        <Button onClick={handleWithdrawToken} size="sm" variant="outline" className="flex-1 h-8 border-blue-500/50 text-blue-400 hover:bg-blue-500/10">
                          <Minus className="w-3 h-3 mr-1" /> Out
                        </Button>
                      </div>
                      
                      <p className="text-[10px] text-muted-foreground mt-2 text-center">
                        Your {token?.symbol}: {formatNumber(userTokenBalance)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Section 3: Bot Management */}
                <div className="bg-secondary/20 rounded-xl p-4 border border-border">
                  <div className="flex items-center gap-2 mb-4">
                    <Bot className="w-5 h-5 text-primary" />
                    <span className="font-semibold">Bot Management</span>
                  </div>
                  
                  {/* Bot Status */}
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-sm text-muted-foreground">
                      Active: <span className="text-foreground font-medium">{activeBots}</span> / {totalBots}
                    </span>
                    <div className="w-24 h-2 bg-secondary rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-success transition-all" 
                        style={{ width: `${totalBots > 0 ? (activeBots / totalBots) * 100 : 0}%` }} 
                      />
                    </div>
                  </div>
                  
                  {/* Quick Add Buttons */}
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <Button 
                      onClick={() => handleAddBots(1)} 
                      size="sm" 
                      variant="outline"
                      className="h-10"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      +1 Bot
                    </Button>
                    <Button 
                      onClick={() => handleAddBots(4)} 
                      size="sm" 
                      variant="outline"
                      className="h-10"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      +4 Bots
                    </Button>
                    <Button 
                      onClick={() => handleAddBots(8)} 
                      size="sm" 
                      className="h-10 bg-primary hover:bg-primary/80"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      +8 Bots
                    </Button>
                  </div>
                  
                  {/* Info */}
                  <p className="text-[10px] text-muted-foreground text-center">
                    💡 Each bot gets ~${Math.floor(Math.min((pool?.usdt_balance || 0) / 8 / 2, 500))} initial funding from pool
                  </p>
                </div>
              </>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
};
