import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { X, Bot, DollarSign, TrendingUp, TrendingDown, Plus, Minus, RefreshCw, Settings2, Activity, Wallet, ArrowUpRight, ArrowDownRight, Zap } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";

interface TokenAdminModalProps {
  open: boolean;
  onClose: () => void;
  token: any;
}

interface BotPool {
  id: string;
  token_id: string;
  usdt_balance: number;
  total_deposited: number;
  total_withdrawn: number;
}

interface MarketMakerBot {
  id: string;
  bot_index: number;
  token_balance: number;
  usdt_balance: number;
  status: string;
  auto_funding_enabled: boolean;
  min_usdt_threshold: number;
  max_funding_request: number;
  last_trade_at: string | null;
}

interface PoolTransaction {
  id: string;
  transaction_type: string;
  amount: number;
  description: string;
  created_at: string;
}

interface BotTrade {
  id: number;
  side: string;
  price: number;
  amount: number;
  created_at: string;
}

export const TokenAdminModal = ({ open, onClose, token }: TokenAdminModalProps) => {
  const [loading, setLoading] = useState(true);
  const [pool, setPool] = useState<BotPool | null>(null);
  const [bots, setBots] = useState<MarketMakerBot[]>([]);
  const [transactions, setTransactions] = useState<PoolTransaction[]>([]);
  const [recentBotTrades, setRecentBotTrades] = useState<BotTrade[]>([]);
  const [userBalance, setUserBalance] = useState(0);
  const [activeTab, setActiveTab] = useState<'pool' | 'bots' | 'activity'>('pool');
  
  // Pool actions
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  
  // Bot settings
  const [addingBots, setAddingBots] = useState(false);
  const [botsToAdd, setBotsToAdd] = useState(1);

  useEffect(() => {
    if (open && token?.id) {
      loadData();
      
      // Subscribe to real-time bot trades
      const channel = supabase
        .channel(`bot-trades-${token.id}`)
        .on('postgres_changes', {
          event: 'INSERT',
          schema: 'public',
          table: 'trades',
          filter: `token_id=eq.${token.id}`,
        }, (payload) => {
          // Check if it's a bot trade (buyer or seller is bot)
          const trade = payload.new as any;
          if (trade) {
            setRecentBotTrades(prev => [{
              id: trade.id,
              side: trade.buyer_id?.includes('bot') ? 'buy' : 'sell',
              price: trade.price,
              amount: trade.amount,
              created_at: trade.created_at
            }, ...prev].slice(0, 20));
          }
        })
        .subscribe();
      
      return () => {
        channel.unsubscribe();
      };
    }
  }, [open, token?.id]);

  const loadData = async () => {
    if (!token?.id) return;
    
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get user balance
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", user.id)
        .single();
      if (profile) setUserBalance(profile.balance || 0);

      // Get or create bot pool
      let { data: poolData } = await supabase
        .from("bot_pools")
        .select("*")
        .eq("token_id", token.id)
        .maybeSingle();

      if (!poolData) {
        const { data: newPool } = await supabase
          .from("bot_pools")
          .insert({ token_id: token.id, usdt_balance: 0 })
          .select()
          .single();
        poolData = newPool;
      }
      setPool(poolData);

      // Get bots
      const { data: botsData } = await supabase
        .from("market_maker_bots")
        .select("*")
        .eq("token_id", token.id)
        .order("bot_index", { ascending: true });
      setBots(botsData || []);

      // Get transactions
      if (poolData) {
        const { data: txData } = await supabase
          .from("bot_pool_transactions")
          .select("*")
          .eq("pool_id", poolData.id)
          .order("created_at", { ascending: false })
          .limit(15);
        setTransactions(txData || []);
      }

      // Get recent bot orders
      const { data: ordersData } = await supabase
        .from("orders")
        .select("*")
        .eq("token_id", token.id)
        .eq("is_bot", true)
        .order("created_at", { ascending: false })
        .limit(20);
      
      if (ordersData) {
        setRecentBotTrades(ordersData.map(o => ({
          id: o.id,
          side: o.side,
          price: o.price || 0,
          amount: o.amount,
          created_at: o.created_at || ''
        })));
      }
    } catch (error) {
      console.error("Error loading admin data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeposit = async () => {
    const amount = parseFloat(depositAmount);
    if (!amount || amount <= 0 || amount > userBalance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "deposit_pool", token_id: token.id, amount }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Deposited $${amount.toFixed(2)}` });
      setDepositAmount("");
      loadData();
    } catch (error: any) {
      toast({ title: error.message || "Failed", variant: "destructive" });
    }
  };

  const handleWithdraw = async () => {
    const amount = parseFloat(withdrawAmount);
    if (!amount || amount <= 0 || !pool || amount > pool.usdt_balance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "withdraw_pool", token_id: token.id, amount }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Withdrew $${amount.toFixed(2)}` });
      setWithdrawAmount("");
      loadData();
    } catch (error: any) {
      toast({ title: error.message || "Failed", variant: "destructive" });
    }
  };

  const handleAddBots = async () => {
    if (botsToAdd < 1 || botsToAdd > 10) return;

    setAddingBots(true);
    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "add_bots", token_id: token.id, count: botsToAdd }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Added ${botsToAdd} bot(s)` });
      loadData();
    } catch (error: any) {
      toast({ title: error.message || "Failed", variant: "destructive" });
    } finally {
      setAddingBots(false);
    }
  };

  const handleToggleBotFunding = async (botId: string, enabled: boolean) => {
    try {
      await supabase
        .from("market_maker_bots")
        .update({ auto_funding_enabled: enabled })
        .eq("id", botId);
      loadData();
    } catch (error) {
      toast({ title: "Failed to update", variant: "destructive" });
    }
  };

  if (!open) return null;

  const activeBots = bots.filter(b => b.status === "active").length;
  const totalBotUsdt = bots.reduce((sum, b) => sum + (b.usdt_balance || 0), 0);
  const totalBotTokens = bots.reduce((sum, b) => sum + (b.token_balance || 0), 0);
  
  // Calculate P/L
  const totalDeposited = pool?.total_deposited || 0;
  const totalWithdrawn = pool?.total_withdrawn || 0;
  const currentPoolValue = (pool?.usdt_balance || 0) + totalBotUsdt + (totalBotTokens * (token?.current_price || 0));
  const netPL = currentPoolValue + totalWithdrawn - totalDeposited;
  const plPercent = totalDeposited > 0 ? (netPL / totalDeposited) * 100 : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      
      {/* Modal */}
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
          <button onClick={onClose} className="p-2 hover:bg-secondary rounded-xl transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-border bg-secondary/10">
          {[
            { id: 'pool', label: 'Pool', icon: Wallet },
            { id: 'bots', label: 'Bots', icon: Bot },
            { id: 'activity', label: 'Activity', icon: Activity },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-sm font-medium transition-colors ${
                activeTab === tab.id 
                  ? 'text-primary border-b-2 border-primary bg-primary/5' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        <ScrollArea className="h-[calc(90vh-130px)]">
          <div className="p-4 space-y-4">
            {loading ? (
              <div className="flex justify-center py-12">
                <RefreshCw className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : (
              <>
                {/* Pool Tab */}
                {activeTab === 'pool' && (
                  <>
                    {/* Main Balance Card */}
                    <div className="bg-gradient-to-br from-primary/20 to-primary/5 rounded-xl p-5 border border-primary/20">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm text-muted-foreground">Pool Balance</span>
                        <div className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${
                          plPercent >= 0 ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'
                        }`}>
                          {plPercent >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                          {plPercent >= 0 ? '+' : ''}{plPercent.toFixed(2)}%
                        </div>
                      </div>
                      <p className="text-3xl font-bold tabular-nums mb-1">
                        ${formatNumber(pool?.usdt_balance || 0)}
                      </p>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span>Total Value: ${formatNumber(currentPoolValue)}</span>
                        <span className={netPL >= 0 ? 'text-success' : 'text-danger'}>
                          P/L: {netPL >= 0 ? '+' : ''}${formatNumber(netPL)}
                        </span>
                      </div>
                    </div>

                    {/* P/L Progress Bar */}
                    <div className="bg-secondary/30 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-muted-foreground">Performance</span>
                        <span className={`text-sm font-bold ${netPL >= 0 ? 'text-success' : 'text-danger'}`}>
                          {plPercent >= 0 ? '+' : ''}{plPercent.toFixed(2)}%
                        </span>
                      </div>
                      <div className="relative h-3 bg-secondary rounded-full overflow-hidden">
                        <div 
                          className={`absolute inset-y-0 left-0 rounded-full transition-all ${
                            plPercent >= 0 ? 'bg-gradient-to-r from-success to-success/60' : 'bg-gradient-to-r from-danger to-danger/60'
                          }`}
                          style={{ width: `${Math.min(Math.abs(plPercent), 100)}%` }}
                        />
                      </div>
                      <div className="flex justify-between mt-2 text-[10px] text-muted-foreground">
                        <span>Deposited: ${formatNumber(totalDeposited)}</span>
                        <span>Withdrawn: ${formatNumber(totalWithdrawn)}</span>
                      </div>
                    </div>

                    {/* Deposit/Withdraw */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-success/10 border border-success/20 rounded-xl p-3">
                        <Label className="text-xs text-success mb-1.5 block">Deposit</Label>
                        <div className="text-[10px] text-muted-foreground mb-2">
                          Wallet: ${formatNumber(userBalance)}
                        </div>
                        <div className="flex gap-2">
                          <Input
                            type="number"
                            placeholder="0.00"
                            value={depositAmount}
                            onChange={(e) => setDepositAmount(e.target.value)}
                            className="flex-1 h-9 bg-background/50 border-success/30 text-sm"
                          />
                          <Button onClick={handleDeposit} size="sm" className="h-9 bg-success hover:bg-success/80 px-3">
                            <Plus className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                      <div className="bg-danger/10 border border-danger/20 rounded-xl p-3">
                        <Label className="text-xs text-danger mb-1.5 block">Withdraw</Label>
                        <div className="text-[10px] text-muted-foreground mb-2">
                          Available: ${formatNumber(pool?.usdt_balance || 0)}
                        </div>
                        <div className="flex gap-2">
                          <Input
                            type="number"
                            placeholder="0.00"
                            value={withdrawAmount}
                            onChange={(e) => setWithdrawAmount(e.target.value)}
                            className="flex-1 h-9 bg-background/50 border-danger/30 text-sm"
                          />
                          <Button onClick={handleWithdraw} size="sm" variant="destructive" className="h-9 px-3">
                            <Minus className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>

                    {/* Quick Stats */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="bg-secondary/30 rounded-lg p-3 text-center">
                        <p className="text-lg font-bold tabular-nums">{bots.length}</p>
                        <p className="text-[10px] text-muted-foreground">Total Bots</p>
                      </div>
                      <div className="bg-secondary/30 rounded-lg p-3 text-center">
                        <p className="text-lg font-bold tabular-nums text-success">{activeBots}</p>
                        <p className="text-[10px] text-muted-foreground">Active</p>
                      </div>
                      <div className="bg-secondary/30 rounded-lg p-3 text-center">
                        <p className="text-lg font-bold tabular-nums">${formatNumber(totalBotUsdt)}</p>
                        <p className="text-[10px] text-muted-foreground">Bot USDT</p>
                      </div>
                    </div>
                  </>
                )}

                {/* Bots Tab */}
                {activeTab === 'bots' && (
                  <>
                    {/* Bot Summary */}
                    <div className="bg-gradient-to-br from-blue-500/20 to-blue-500/5 rounded-xl p-4 border border-blue-500/20">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Bot className="w-5 h-5 text-blue-400" />
                          <span className="font-medium">Smart Bots</span>
                        </div>
                        <span className="text-sm bg-blue-500/20 px-2 py-0.5 rounded-full">
                          {activeBots}/{bots.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-background/30 rounded-lg p-2.5 text-center">
                          <p className="text-lg font-bold tabular-nums">${formatNumber(totalBotUsdt)}</p>
                          <p className="text-[10px] text-muted-foreground">USDT Balance</p>
                        </div>
                        <div className="bg-background/30 rounded-lg p-2.5 text-center">
                          <p className="text-lg font-bold tabular-nums">{formatNumber(totalBotTokens)}</p>
                          <p className="text-[10px] text-muted-foreground">{token?.symbol} Balance</p>
                        </div>
                      </div>
                    </div>

                    {/* Add Bots */}
                    <div className="flex items-center gap-3 bg-secondary/30 rounded-xl p-3">
                      <Zap className="w-5 h-5 text-yellow-400" />
                      <div className="flex-1">
                        <p className="text-sm font-medium">Add More Bots</p>
                        <p className="text-[10px] text-muted-foreground">Increase market making capacity</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          min={1}
                          max={10}
                          value={botsToAdd}
                          onChange={(e) => setBotsToAdd(parseInt(e.target.value) || 1)}
                          className="w-14 h-8 text-center text-sm"
                        />
                        <Button onClick={handleAddBots} disabled={addingBots} size="sm" className="h-8">
                          {addingBots ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                        </Button>
                      </div>
                    </div>

                    {/* Bot List */}
                    <div className="space-y-2">
                      <p className="text-sm font-medium px-1">Bot Fleet</p>
                      {bots.map((bot) => (
                        <div key={bot.id} className="flex items-center justify-between bg-secondary/20 border border-border rounded-xl p-3">
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                              bot.status === "active" ? 'bg-success/20' : 'bg-danger/20'
                            }`}>
                              <Bot className={`w-4 h-4 ${bot.status === "active" ? 'text-success' : 'text-danger'}`} />
                            </div>
                            <div>
                              <p className="text-sm font-medium">Bot #{bot.bot_index}</p>
                              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                <span>${formatNumber(bot.usdt_balance || 0)}</span>
                                <span>•</span>
                                <span>{formatNumber(bot.token_balance || 0)} {token?.symbol}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-muted-foreground">Auto-fund</span>
                            <Switch
                              checked={bot.auto_funding_enabled}
                              onCheckedChange={(checked) => handleToggleBotFunding(bot.id, checked)}
                              className="scale-75"
                            />
                          </div>
                        </div>
                      ))}
                      {bots.length === 0 && (
                        <div className="text-center py-8 text-muted-foreground">
                          <Bot className="w-10 h-10 mx-auto mb-2 opacity-30" />
                          <p className="text-sm">No bots deployed yet</p>
                          <p className="text-xs">Add bots to start market making</p>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Activity Tab */}
                {activeTab === 'activity' && (
                  <>
                    {/* Real-time Bot Trades */}
                    <div className="bg-secondary/20 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Activity className="w-4 h-4 text-primary animate-pulse" />
                          <span className="text-sm font-medium">Live Bot Activity</span>
                        </div>
                        <span className="text-[10px] bg-primary/20 text-primary px-2 py-0.5 rounded-full">
                          Real-time
                        </span>
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {recentBotTrades.map((trade) => (
                          <div key={trade.id} className="flex items-center justify-between bg-background/40 rounded-lg px-3 py-2">
                            <div className="flex items-center gap-2">
                              <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                                trade.side === 'buy' ? 'bg-success/20' : 'bg-danger/20'
                              }`}>
                                {trade.side === 'buy' ? (
                                  <ArrowUpRight className="w-3 h-3 text-success" />
                                ) : (
                                  <ArrowDownRight className="w-3 h-3 text-danger" />
                                )}
                              </div>
                              <div>
                                <p className={`text-xs font-medium capitalize ${
                                  trade.side === 'buy' ? 'text-success' : 'text-danger'
                                }`}>
                                  {trade.side}
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                  {new Date(trade.created_at).toLocaleTimeString()}
                                </p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-mono">{formatNumber(trade.amount)} {token?.symbol}</p>
                              <p className="text-[10px] text-muted-foreground">@ ${formatPrice(trade.price)}</p>
                            </div>
                          </div>
                        ))}
                        {recentBotTrades.length === 0 && (
                          <div className="text-center py-6 text-muted-foreground">
                            <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
                            <p className="text-xs">No recent bot activity</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Pool Transactions */}
                    <div className="bg-secondary/20 rounded-xl p-4">
                      <p className="text-sm font-medium mb-3">Transaction History</p>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {transactions.map((tx) => (
                          <div key={tx.id} className="flex items-center justify-between bg-background/40 rounded-lg px-3 py-2">
                            <div className="flex items-center gap-2">
                              {tx.transaction_type === "deposit" ? (
                                <div className="w-6 h-6 rounded-full bg-success/20 flex items-center justify-center">
                                  <TrendingUp className="w-3 h-3 text-success" />
                                </div>
                              ) : (
                                <div className="w-6 h-6 rounded-full bg-danger/20 flex items-center justify-center">
                                  <TrendingDown className="w-3 h-3 text-danger" />
                                </div>
                              )}
                              <div>
                                <p className="text-xs font-medium capitalize">{tx.transaction_type}</p>
                                <p className="text-[10px] text-muted-foreground">
                                  {new Date(tx.created_at).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                            <span className={`text-sm font-mono ${
                              tx.transaction_type === "deposit" ? "text-success" : "text-danger"
                            }`}>
                              {tx.transaction_type === "deposit" ? "+" : "-"}${formatNumber(tx.amount)}
                            </span>
                          </div>
                        ))}
                        {transactions.length === 0 && (
                          <p className="text-xs text-muted-foreground text-center py-4">No transactions</p>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
};
