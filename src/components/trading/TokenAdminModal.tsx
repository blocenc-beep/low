import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { X, Bot, TrendingUp, TrendingDown, Plus, Minus, RefreshCw, Settings2, Activity, Wallet, ArrowUpRight, ArrowDownRight, Zap, BarChart3 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";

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

interface VirtualBotStats {
  botId: string;
  botIndex: number;
  buyOrders: number;
  sellOrders: number;
  totalBuyVolume: number;
  totalSellVolume: number;
  lastActivity: string | null;
  status: 'active' | 'idle';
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
  user_id: string;
}

// Virtual bot IDs used by the system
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
  const [virtualBots, setVirtualBots] = useState<VirtualBotStats[]>([]);
  const [transactions, setTransactions] = useState<PoolTransaction[]>([]);
  const [recentBotTrades, setRecentBotTrades] = useState<BotTrade[]>([]);
  const [userBalance, setUserBalance] = useState(0);
  const [activeTab, setActiveTab] = useState<'pool' | 'bots' | 'activity'>('pool');
  
  // Initial allocation from token listing
  const [initialAllocation, setInitialAllocation] = useState({
    usdtLiquidity: 0,
    tokenPercent: 0,
    tokenAmount: 0,
    initialPrice: 0,
  });
  
  // Pool actions
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");

  useEffect(() => {
    if (open && token?.id) {
      loadData();
      
      // Subscribe to real-time bot orders
      const channel = supabase
        .channel(`bot-orders-${token.id}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `token_id=eq.${token.id}`,
        }, (payload) => {
          const order = payload.new as any;
          if (order && VIRTUAL_BOT_IDS.includes(order.user_id)) {
            setRecentBotTrades(prev => [{
              id: order.id,
              side: order.side,
              price: order.price || 0,
              amount: order.amount,
              created_at: order.created_at || new Date().toISOString(),
              user_id: order.user_id
            }, ...prev].slice(0, 30));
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

      // Set initial allocation from token data
      const initialUsdtLiquidity = parseFloat(String(token.bot_initial_liquidity_usdt || 0));
      const tokenPercent = parseFloat(String(token.bot_token_allocation_percent || 0));
      const totalSupply = parseFloat(String(token.total_supply || 0));
      const tokenAmount = (totalSupply * tokenPercent) / 100;
      const initialPrice = tokenAmount > 0 ? initialUsdtLiquidity / tokenAmount : 0;
      
      setInitialAllocation({
        usdtLiquidity: initialUsdtLiquidity,
        tokenPercent,
        tokenAmount,
        initialPrice,
      });

      // Get or create bot pool
      let { data: poolData } = await supabase
        .from("bot_pools")
        .select("*")
        .eq("token_id", token.id)
        .maybeSingle();

      if (!poolData) {
        const { data: newPool } = await supabase
          .from("bot_pools")
          .insert({ 
            token_id: token.id, 
            usdt_balance: initialUsdtLiquidity,
            total_deposited: initialUsdtLiquidity 
          })
          .select()
          .single();
        poolData = newPool;
      }
      setPool(poolData);

      // Get bot orders statistics from orders table
      const { data: botOrderStats } = await supabase
        .from("orders")
        .select("user_id, side, price, amount, created_at, status")
        .eq("token_id", token.id)
        .eq("is_bot", true)
        .in("user_id", VIRTUAL_BOT_IDS)
        .order("created_at", { ascending: false });

      // Aggregate bot stats
      const botStatsMap = new Map<string, VirtualBotStats>();
      VIRTUAL_BOT_IDS.forEach((botId, idx) => {
        botStatsMap.set(botId, {
          botId,
          botIndex: idx + 1,
          buyOrders: 0,
          sellOrders: 0,
          totalBuyVolume: 0,
          totalSellVolume: 0,
          lastActivity: null,
          status: 'idle'
        });
      });

      if (botOrderStats) {
        botOrderStats.forEach((order: any) => {
          const stats = botStatsMap.get(order.user_id);
          if (stats) {
            if (order.side === 'buy') {
              stats.buyOrders++;
              stats.totalBuyVolume += parseFloat(String(order.amount * (order.price || 0)));
            } else {
              stats.sellOrders++;
              stats.totalSellVolume += parseFloat(String(order.amount * (order.price || 0)));
            }
            // Set last activity and status
            if (!stats.lastActivity || new Date(order.created_at) > new Date(stats.lastActivity)) {
              stats.lastActivity = order.created_at;
              // Check if active in last 5 minutes
              const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
              stats.status = new Date(order.created_at) > fiveMinutesAgo ? 'active' : 'idle';
            }
          }
        });
      }

      // Filter only bots with activity
      const activeBotStats = Array.from(botStatsMap.values())
        .filter(b => b.buyOrders > 0 || b.sellOrders > 0)
        .sort((a, b) => b.buyOrders + b.sellOrders - a.buyOrders - a.sellOrders);
      
      setVirtualBots(activeBotStats);

      // Get recent bot orders for activity feed
      const { data: recentOrders } = await supabase
        .from("orders")
        .select("id, side, price, amount, created_at, user_id")
        .eq("token_id", token.id)
        .eq("is_bot", true)
        .in("user_id", VIRTUAL_BOT_IDS)
        .order("created_at", { ascending: false })
        .limit(30);
      
      if (recentOrders) {
        setRecentBotTrades(recentOrders.map(o => ({
          id: o.id,
          side: o.side,
          price: o.price || 0,
          amount: o.amount,
          created_at: o.created_at || '',
          user_id: o.user_id
        })));
      }

      // Get pool transactions
      if (poolData) {
        const { data: txData } = await supabase
          .from("bot_pool_transactions")
          .select("*")
          .eq("pool_id", poolData.id)
          .order("created_at", { ascending: false })
          .limit(15);
        setTransactions(txData || []);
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

  if (!open) return null;

  // Calculate stats from virtual bots
  const activeBotCount = virtualBots.filter(b => b.status === 'active').length;
  const totalBots = virtualBots.length;
  const totalBuyVolume = virtualBots.reduce((sum, b) => sum + b.totalBuyVolume, 0);
  const totalSellVolume = virtualBots.reduce((sum, b) => sum + b.totalSellVolume, 0);
  const totalVolume = totalBuyVolume + totalSellVolume;
  
  // Calculate P/L from initial allocation
  const currentPrice = parseFloat(String(token?.current_price || 0));
  const initialValue = initialAllocation.usdtLiquidity; // Initial USDT given to bots
  const currentTokenValue = initialAllocation.tokenAmount * currentPrice;
  
  // Simple P/L: Compare current token value to initial investment
  // This shows if the token allocation has gained or lost value
  const tokenValueChange = currentTokenValue - initialValue;
  const tokenPLPercent = initialValue > 0 ? (tokenValueChange / initialValue) * 100 : 0;
  
  // Trading P/L: Net from buy/sell activity
  const tradingPL = totalSellVolume - totalBuyVolume;
  const tradingPLPercent = totalBuyVolume > 0 ? (tradingPL / totalBuyVolume) * 100 : 0;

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
                    {/* Initial Allocation Card */}
                    <div className="bg-gradient-to-br from-amber-500/20 to-amber-500/5 rounded-xl p-4 border border-amber-500/20">
                      <div className="flex items-center gap-2 mb-3">
                        <BarChart3 className="w-4 h-4 text-amber-400" />
                        <span className="text-sm font-medium">Initial Bot Allocation</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-background/30 rounded-lg p-2.5">
                          <p className="text-xs text-muted-foreground">USDT Liquidity</p>
                          <p className="text-lg font-bold">${formatNumber(initialAllocation.usdtLiquidity)}</p>
                        </div>
                        <div className="bg-background/30 rounded-lg p-2.5">
                          <p className="text-xs text-muted-foreground">Token Allocation</p>
                          <p className="text-lg font-bold">{initialAllocation.tokenPercent}%</p>
                          <p className="text-[10px] text-muted-foreground">{formatNumber(initialAllocation.tokenAmount)} {token?.symbol}</p>
                        </div>
                      </div>
                    </div>

                    {/* P/L Performance */}
                    <div className="grid grid-cols-2 gap-3">
                      {/* Token Value P/L */}
                      <div className={`rounded-xl p-4 border ${
                        tokenPLPercent >= 0 
                          ? 'bg-success/10 border-success/20' 
                          : 'bg-danger/10 border-danger/20'
                      }`}>
                        <div className="flex items-center gap-1.5 mb-2">
                          {tokenPLPercent >= 0 ? (
                            <ArrowUpRight className="w-4 h-4 text-success" />
                          ) : (
                            <ArrowDownRight className="w-4 h-4 text-danger" />
                          )}
                          <span className="text-xs text-muted-foreground">Token Value</span>
                        </div>
                        <p className={`text-2xl font-bold ${tokenPLPercent >= 0 ? 'text-success' : 'text-danger'}`}>
                          {tokenPLPercent >= 0 ? '+' : ''}{tokenPLPercent.toFixed(2)}%
                        </p>
                        <p className="text-[10px] text-muted-foreground mt-1">
                          {tokenValueChange >= 0 ? '+' : ''}${formatNumber(tokenValueChange)}
                        </p>
                      </div>

                      {/* Trading P/L */}
                      <div className={`rounded-xl p-4 border ${
                        tradingPL >= 0 
                          ? 'bg-success/10 border-success/20' 
                          : 'bg-danger/10 border-danger/20'
                      }`}>
                        <div className="flex items-center gap-1.5 mb-2">
                          {tradingPL >= 0 ? (
                            <TrendingUp className="w-4 h-4 text-success" />
                          ) : (
                            <TrendingDown className="w-4 h-4 text-danger" />
                          )}
                          <span className="text-xs text-muted-foreground">Trading P/L</span>
                        </div>
                        <p className={`text-2xl font-bold ${tradingPL >= 0 ? 'text-success' : 'text-danger'}`}>
                          {tradingPL >= 0 ? '+' : ''}{tradingPLPercent.toFixed(2)}%
                        </p>
                        <p className="text-[10px] text-muted-foreground mt-1">
                          {tradingPL >= 0 ? '+' : ''}${formatNumber(tradingPL)}
                        </p>
                      </div>
                    </div>

                    {/* Pool Balance */}
                    <div className="bg-secondary/30 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-muted-foreground">Pool Balance</span>
                        <span className="text-lg font-bold">${formatNumber(pool?.usdt_balance || 0)}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 mt-3">
                        <div>
                          <Label className="text-xs text-success mb-1.5 block">Deposit</Label>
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
                          <p className="text-[10px] text-muted-foreground mt-1">Wallet: ${formatNumber(userBalance)}</p>
                        </div>
                        <div>
                          <Label className="text-xs text-danger mb-1.5 block">Withdraw</Label>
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
                    </div>

                    {/* Volume Stats */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="bg-secondary/30 rounded-lg p-3 text-center">
                        <p className="text-lg font-bold tabular-nums">{totalBots}</p>
                        <p className="text-[10px] text-muted-foreground">Total Bots</p>
                      </div>
                      <div className="bg-success/10 rounded-lg p-3 text-center">
                        <p className="text-lg font-bold tabular-nums text-success">${formatNumber(totalBuyVolume)}</p>
                        <p className="text-[10px] text-muted-foreground">Buy Volume</p>
                      </div>
                      <div className="bg-danger/10 rounded-lg p-3 text-center">
                        <p className="text-lg font-bold tabular-nums text-danger">${formatNumber(totalSellVolume)}</p>
                        <p className="text-[10px] text-muted-foreground">Sell Volume</p>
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
                          <span className="font-medium">Virtual Market Makers</span>
                        </div>
                        <span className="text-sm bg-blue-500/20 px-2 py-0.5 rounded-full">
                          <span className="text-success">{activeBotCount}</span>/{totalBots} active
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-background/30 rounded-lg p-2.5 text-center">
                          <p className="text-lg font-bold tabular-nums">${formatNumber(totalVolume)}</p>
                          <p className="text-[10px] text-muted-foreground">Total Volume</p>
                        </div>
                        <div className="bg-background/30 rounded-lg p-2.5 text-center">
                          <p className="text-lg font-bold tabular-nums">
                            {virtualBots.reduce((sum, b) => sum + b.buyOrders + b.sellOrders, 0)}
                          </p>
                          <p className="text-[10px] text-muted-foreground">Total Orders</p>
                        </div>
                      </div>
                    </div>

                    {/* Bot List */}
                    <div className="space-y-2">
                      <p className="text-sm font-medium px-1">Bot Fleet ({totalBots} bots)</p>
                      {virtualBots.length > 0 ? (
                        virtualBots.map((bot) => (
                          <div key={bot.botId} className="flex items-center justify-between bg-secondary/20 border border-border rounded-xl p-3">
                            <div className="flex items-center gap-3">
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                                bot.status === "active" ? 'bg-success/20' : 'bg-secondary'
                              }`}>
                                <Bot className={`w-4 h-4 ${bot.status === "active" ? 'text-success' : 'text-muted-foreground'}`} />
                              </div>
                              <div>
                                <p className="text-sm font-medium">Bot #{bot.botIndex}</p>
                                <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                  <span className="text-success">{bot.buyOrders} buys</span>
                                  <span>•</span>
                                  <span className="text-danger">{bot.sellOrders} sells</span>
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-mono">${formatNumber(bot.totalBuyVolume + bot.totalSellVolume)}</p>
                              <div className={`text-[10px] px-1.5 py-0.5 rounded ${
                                bot.status === 'active' 
                                  ? 'bg-success/20 text-success' 
                                  : 'bg-secondary text-muted-foreground'
                              }`}>
                                {bot.status === 'active' ? '● Active' : '○ Idle'}
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-8 text-muted-foreground bg-secondary/10 rounded-xl">
                          <Bot className="w-10 h-10 mx-auto mb-2 opacity-30" />
                          <p className="text-sm">No bot activity yet</p>
                          <p className="text-xs">Bots will appear here when they start trading</p>
                        </div>
                      )}
                    </div>

                    {/* Bot Performance Summary */}
                    {virtualBots.length > 0 && (
                      <div className="bg-secondary/20 rounded-xl p-4">
                        <p className="text-sm font-medium mb-3">Performance Summary</p>
                        <div className="space-y-2">
                          <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Net Trading</span>
                            <span className={tradingPL >= 0 ? 'text-success' : 'text-danger'}>
                              {tradingPL >= 0 ? '+' : ''}${formatNumber(tradingPL)}
                            </span>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Buy/Sell Ratio</span>
                            <span>
                              {((totalBuyVolume / Math.max(totalSellVolume, 1)) * 100).toFixed(0)}%
                            </span>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Avg Order Size</span>
                            <span>
                              ${formatNumber(totalVolume / Math.max(virtualBots.reduce((sum, b) => sum + b.buyOrders + b.sellOrders, 0), 1))}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Activity Tab */}
                {activeTab === 'activity' && (
                  <>
                    {/* Real-time Bot Orders */}
                    <div className="bg-secondary/20 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Activity className="w-4 h-4 text-primary animate-pulse" />
                          <span className="text-sm font-medium">Live Bot Orders</span>
                        </div>
                        <span className="text-[10px] bg-primary/20 text-primary px-2 py-0.5 rounded-full">
                          Real-time
                        </span>
                      </div>
                      <div className="space-y-1.5 max-h-64 overflow-y-auto">
                        {recentBotTrades.length > 0 ? (
                          recentBotTrades.map((trade) => {
                            const botIndex = VIRTUAL_BOT_IDS.indexOf(trade.user_id) + 1;
                            return (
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
                                    <p className={`text-xs font-medium ${
                                      trade.side === 'buy' ? 'text-success' : 'text-danger'
                                    }`}>
                                      Bot #{botIndex} {trade.side}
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
                            );
                          })
                        ) : (
                          <div className="text-center py-6 text-muted-foreground">
                            <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
                            <p className="text-xs">No recent bot activity</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Pool Transactions */}
                    {transactions.length > 0 && (
                      <div className="bg-secondary/20 rounded-xl p-4">
                        <p className="text-sm font-medium mb-3">Pool Transactions</p>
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
                        </div>
                      </div>
                    )}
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
