import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { X, Bot, TrendingUp, TrendingDown, Plus, Minus, RefreshCw, Settings2, Activity, Wallet, ArrowUpRight, ArrowDownRight, Users, PieChart } from "lucide-react";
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

interface VirtualBotStats {
  botId: string;
  botIndex: number;
  buyOrders: number;
  sellOrders: number;
  totalVolume: number;
  openOrders: number;
  status: 'active' | 'idle';
}

interface BotTrade {
  id: number;
  side: string;
  price: number;
  amount: number;
  created_at: string;
  user_id: string;
  status: string;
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
  const [recentBotTrades, setRecentBotTrades] = useState<BotTrade[]>([]);
  const [userBalance, setUserBalance] = useState(0);
  const [activeTab, setActiveTab] = useState<'pool' | 'bots' | 'activity'>('pool');
  const [currentPrice, setCurrentPrice] = useState(0);
  
  // Real user trade stats with bots
  const [realUserBotStats, setRealUserBotStats] = useState({
    botSoldToUsers: 0,
    botBoughtFromUsers: 0,
    tradesWithUsers: 0,
  });
  
  // Bot order book distribution
  const [orderBookDistribution, setOrderBookDistribution] = useState({
    openBuyOrders: 0,
    openSellOrders: 0,
    buyVolume: 0,
    sellVolume: 0,
  });
  
  // Pool actions
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [depositTokenAmount, setDepositTokenAmount] = useState("");
  const [ownerTokenBalance, setOwnerTokenBalance] = useState(0);

  // Initial allocation from token
  const initialUsdtLiquidity = parseFloat(String(token?.bot_initial_liquidity_usdt || 0));
  const tokenPercent = parseFloat(String(token?.bot_token_allocation_percent || 0));
  const totalSupply = parseFloat(String(token?.total_supply || 0));
  const tokenAmount = (totalSupply * tokenPercent) / 100;

  // FAST parallel data loading
  const loadData = useCallback(async () => {
    if (!token?.id) return;
    
    try {
      // Get current price immediately
      setCurrentPrice(parseFloat(String(token.current_price || 0)));
      
      // Run ALL queries in parallel for speed
      const [
        userResult,
        poolResult,
        botOrdersResult,
        recentOrdersResult,
        tradesResult,
        holdingResult
      ] = await Promise.all([
        // 1. User balance
        supabase.auth.getUser().then(async ({ data: { user } }) => {
          if (!user) return null;
          const { data } = await supabase.from("profiles").select("balance").eq("id", user.id).single();
          return data?.balance || 0;
        }),
        
        // 2. Bot pool
        supabase.from("bot_pools").select("*").eq("token_id", token.id).maybeSingle(),
        
        // 3. Bot orders (limit to recent 500 for speed)
        supabase
          .from("orders")
          .select("user_id, side, price, amount, status")
          .eq("token_id", token.id)
          .in("user_id", VIRTUAL_BOT_IDS)
          .limit(500),
        
        // 4. Recent orders for activity feed (just 20)
        supabase
          .from("orders")
          .select("id, side, price, amount, created_at, user_id, status")
          .eq("token_id", token.id)
          .in("user_id", VIRTUAL_BOT_IDS)
          .order("created_at", { ascending: false })
          .limit(20),
        
        // 5. Trades for P/L (limit to recent 200)
        supabase
          .from("trades")
          .select("buyer_id, seller_id, total")
          .eq("token_id", token.id)
          .limit(200),
        
        // 6. Owner's token holdings
        supabase.auth.getUser().then(async ({ data: { user } }) => {
          if (!user) return 0;
          const { data } = await supabase
            .from("holdings")
            .select("amount")
            .eq("user_id", user.id)
            .eq("token_id", token.id)
            .maybeSingle();
          return parseFloat(String(data?.amount || 0));
        })
      ]);
      
      // Process results
      if (userResult) setUserBalance(userResult);
      setOwnerTokenBalance(holdingResult || 0);
      
      // Pool
      let poolData = poolResult.data;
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
      
      // Process bot orders quickly
      const botOrders = botOrdersResult.data || [];
      const botStatsMap = new Map<string, VirtualBotStats>();
      let totalOpenBuy = 0, totalOpenSell = 0;
      let totalOpenBuyVolume = 0, totalOpenSellVolume = 0;
      
      VIRTUAL_BOT_IDS.forEach((botId, idx) => {
        botStatsMap.set(botId, {
          botId,
          botIndex: idx + 1,
          buyOrders: 0,
          sellOrders: 0,
          totalVolume: 0,
          openOrders: 0,
          status: 'idle'
        });
      });
      
      botOrders.forEach((order: any) => {
        const stats = botStatsMap.get(order.user_id);
        if (stats) {
          const orderValue = parseFloat(String(order.amount * (order.price || 0)));
          const isOpen = order.status === 'open' || order.status === 'partial';
          
          if (order.side === 'buy') {
            stats.buyOrders++;
            if (isOpen) {
              totalOpenBuy++;
              totalOpenBuyVolume += orderValue;
              stats.openOrders++;
            }
          } else {
            stats.sellOrders++;
            if (isOpen) {
              totalOpenSell++;
              totalOpenSellVolume += orderValue;
              stats.openOrders++;
            }
          }
          stats.totalVolume += orderValue;
          if (stats.buyOrders + stats.sellOrders > 0) stats.status = 'active';
        }
      });
      
      setOrderBookDistribution({
        openBuyOrders: totalOpenBuy,
        openSellOrders: totalOpenSell,
        buyVolume: totalOpenBuyVolume,
        sellVolume: totalOpenSellVolume,
      });
      
      const activeBotStats = Array.from(botStatsMap.values())
        .filter(b => b.buyOrders > 0 || b.sellOrders > 0)
        .sort((a, b) => b.buyOrders + b.sellOrders - a.buyOrders - a.sellOrders);
      setVirtualBots(activeBotStats);
      
      // Recent orders
      const recentOrders = recentOrdersResult.data || [];
      setRecentBotTrades(recentOrders.map((o: any) => ({
        id: o.id,
        side: o.side,
        price: o.price || 0,
        amount: o.amount,
        created_at: o.created_at || '',
        user_id: o.user_id,
        status: o.status || 'open'
      })));
      
      // Real user trades P/L
      const trades = tradesResult.data || [];
      let botSoldToUsers = 0;
      let botBoughtFromUsers = 0;
      let tradesWithUsers = 0;
      
      trades.forEach((trade: any) => {
        const buyerIsBot = VIRTUAL_BOT_IDS.includes(trade.buyer_id);
        const sellerIsBot = VIRTUAL_BOT_IDS.includes(trade.seller_id);
        
        if (buyerIsBot && !sellerIsBot) {
          botBoughtFromUsers += parseFloat(String(trade.total || 0));
          tradesWithUsers++;
        } else if (!buyerIsBot && sellerIsBot) {
          botSoldToUsers += parseFloat(String(trade.total || 0));
          tradesWithUsers++;
        }
      });
      
      setRealUserBotStats({ botSoldToUsers, botBoughtFromUsers, tradesWithUsers });
      
    } catch (error) {
      console.error("Error loading admin data:", error);
    } finally {
      setLoading(false);
    }
  }, [token?.id, initialUsdtLiquidity]);

  // Load on open - set loading false quickly
  useEffect(() => {
    if (!open || !token?.id) return;
    
    setLoading(true);
    loadData();
    
    // Real-time for orders - update bot stats and activity
    const ordersChannel = supabase
      .channel(`admin-orders-${token.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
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
            user_id: order.user_id,
            status: order.status || 'open'
          }, ...prev].slice(0, 20));
          
          // Update order book distribution in real-time
          setOrderBookDistribution(prev => ({
            ...prev,
            openBuyOrders: order.side === 'buy' ? prev.openBuyOrders + 1 : prev.openBuyOrders,
            openSellOrders: order.side === 'sell' ? prev.openSellOrders + 1 : prev.openSellOrders,
          }));
        }
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'orders',
        filter: `token_id=eq.${token.id}`,
      }, (payload) => {
        const order = payload.new as any;
        const oldOrder = payload.old as any;
        // If order was filled/cancelled, update distribution
        if (order && oldOrder && order.status !== oldOrder.status && VIRTUAL_BOT_IDS.includes(order.user_id)) {
          if (order.status === 'filled' || order.status === 'cancelled') {
            setOrderBookDistribution(prev => ({
              ...prev,
              openBuyOrders: order.side === 'buy' ? Math.max(0, prev.openBuyOrders - 1) : prev.openBuyOrders,
              openSellOrders: order.side === 'sell' ? Math.max(0, prev.openSellOrders - 1) : prev.openSellOrders,
            }));
          }
        }
      })
      .subscribe();
    
    // Real-time for token price - updates Token Value instantly
    const tokenChannel = supabase
      .channel(`admin-token-${token.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'tokens',
        filter: `id=eq.${token.id}`,
      }, (payload) => {
        setCurrentPrice(parseFloat(String(payload.new.current_price || 0)));
      })
      .subscribe();
    
    // Real-time for pool - updates USD Balance instantly
    const poolChannel = supabase
      .channel(`admin-pool-${token.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'bot_pools',
        filter: `token_id=eq.${token.id}`,
      }, (payload) => {
        if (payload.new) setPool(payload.new as BotPool);
      })
      .subscribe();
    
    // Real-time for trades - updates Real User Trading P/L
    const tradesChannel = supabase
      .channel(`admin-trades-${token.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'trades',
        filter: `token_id=eq.${token.id}`,
      }, (payload) => {
        const trade = payload.new as any;
        if (!trade) return;
        
        const buyerIsBot = VIRTUAL_BOT_IDS.includes(trade.buyer_id);
        const sellerIsBot = VIRTUAL_BOT_IDS.includes(trade.seller_id);
        const total = parseFloat(String(trade.total || 0));
        
        // Only count trades between bots and real users
        if (buyerIsBot !== sellerIsBot) {
          setRealUserBotStats(prev => ({
            botSoldToUsers: sellerIsBot ? prev.botSoldToUsers + total : prev.botSoldToUsers,
            botBoughtFromUsers: buyerIsBot ? prev.botBoughtFromUsers + total : prev.botBoughtFromUsers,
            tradesWithUsers: prev.tradesWithUsers + 1,
          }));
        }
      })
      .subscribe();
    
    // Real-time for user balance
    const profileChannel = supabase
      .channel(`admin-profile-balance`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
      }, async (payload) => {
        // Check if this is the current user
        const { data: { user } } = await supabase.auth.getUser();
        if (user && payload.new && (payload.new as any).id === user.id) {
          setUserBalance(parseFloat(String((payload.new as any).balance || 0)));
        }
      })
      .subscribe();
    
    // Real-time for owner's token holdings
    const holdingsChannel = supabase
      .channel(`admin-holdings-${token.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'holdings',
        filter: `token_id=eq.${token.id}`,
      }, async (payload) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (user && payload.new && (payload.new as any).user_id === user.id) {
          setOwnerTokenBalance(parseFloat(String((payload.new as any).amount || 0)));
        }
      })
      .subscribe();
    
    return () => {
      ordersChannel.unsubscribe();
      tokenChannel.unsubscribe();
      poolChannel.unsubscribe();
      tradesChannel.unsubscribe();
      profileChannel.unsubscribe();
      holdingsChannel.unsubscribe();
    };
  }, [open, token?.id, loadData]);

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

  // Calculate stats
  const activeBotCount = virtualBots.filter(b => b.status === 'active').length;
  const totalBots = virtualBots.length;
  
  // Pool calculations
  const currentTokenValue = tokenAmount * currentPrice;
  const currentPoolUSD = pool?.usdt_balance || 0;
  const totalPoolValue = currentPoolUSD + currentTokenValue;
  
  // Pool Growth calculation - EXCLUDE manual deposits/withdrawals
  // Only count growth from trading, not from owner adding/removing funds
  const totalDeposited = pool?.total_deposited || initialUsdtLiquidity;
  const totalWithdrawn = pool?.total_withdrawn || 0;
  const netOwnerContribution = totalDeposited - totalWithdrawn; // Net amount owner put in
  
  // Growth = Current pool value - Net owner contribution
  // This way, if owner deposits $100, it doesn't count as "growth"
  const tradingGrowthAmount = totalPoolValue - netOwnerContribution;
  const tradingGrowthPercent = netOwnerContribution > 0 ? (tradingGrowthAmount / netOwnerContribution) * 100 : 0;
  
  // Real user trading P/L - This is the actual bot profit from trading with real users
  // Bot sells to users = Bot earns USD (profit)
  // Bot buys from users = Bot spends USD (cost)
  const realUserTradingPL = realUserBotStats.botSoldToUsers - realUserBotStats.botBoughtFromUsers;
  const realUserPLPercent = realUserBotStats.botBoughtFromUsers > 0 
    ? (realUserTradingPL / realUserBotStats.botBoughtFromUsers) * 100 
    : (realUserBotStats.botSoldToUsers > 0 ? 100 : 0);
  
  // Order distribution
  const totalOpenOrders = orderBookDistribution.openBuyOrders + orderBookDistribution.openSellOrders;
  const buyOrderPercent = totalOpenOrders > 0 ? (orderBookDistribution.openBuyOrders / totalOpenOrders) * 100 : 50;
  const sellOrderPercent = totalOpenOrders > 0 ? (orderBookDistribution.openSellOrders / totalOpenOrders) * 100 : 50;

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
                    {/* Pool Visualization */}
                    <div className="bg-gradient-to-br from-primary/20 to-primary/5 rounded-xl p-4 border border-primary/20">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Wallet className="w-5 h-5 text-primary" />
                          <span className="font-medium">Bot Pool</span>
                        </div>
                        <span className="text-lg font-bold tabular-nums">${formatNumber(totalPoolValue)}</span>
                      </div>
                      
                      {/* USD & Token Side by Side */}
                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <div className="bg-background/50 rounded-xl p-3 border border-success/20">
                          <div className="flex items-center gap-1.5 mb-1">
                            <div className="w-2 h-2 rounded-full bg-success" />
                            <span className="text-xs text-muted-foreground">USD Balance</span>
                          </div>
                          <p className="text-xl font-bold text-success tabular-nums">${formatNumber(currentPoolUSD)}</p>
                        </div>
                        <div className="bg-background/50 rounded-xl p-3 border border-blue-500/20">
                          <div className="flex items-center gap-1.5 mb-1">
                            <div className="w-2 h-2 rounded-full bg-blue-500" />
                            <span className="text-xs text-muted-foreground">{token?.symbol} Value</span>
                          </div>
                          <p className="text-xl font-bold text-blue-400 tabular-nums">${formatNumber(currentTokenValue)}</p>
                          <p className="text-[10px] text-muted-foreground">{formatNumber(tokenAmount)} {token?.symbol}</p>
                        </div>
                      </div>
                      
                      {/* Growth/Loss Indicator - Based on trading only, not deposits */}
                      <div className={`rounded-lg p-3 ${tradingGrowthPercent >= 0 ? 'bg-success/10 border border-success/20' : 'bg-danger/10 border border-danger/20'}`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {tradingGrowthPercent >= 0 ? (
                              <TrendingUp className="w-5 h-5 text-success" />
                            ) : (
                              <TrendingDown className="w-5 h-5 text-danger" />
                            )}
                            <span className="text-sm font-medium">Trading P/L</span>
                          </div>
                          <div className="text-right">
                            <p className={`text-lg font-bold tabular-nums ${tradingGrowthPercent >= 0 ? 'text-success' : 'text-danger'}`}>
                              {tradingGrowthPercent >= 0 ? '+' : ''}{tradingGrowthPercent.toFixed(2)}%
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {tradingGrowthAmount >= 0 ? '+' : ''}${formatNumber(tradingGrowthAmount)} from trading
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Real User Trading P/L */}
                    <div className={`rounded-xl p-4 border ${realUserTradingPL >= 0 ? 'bg-success/5 border-success/20' : 'bg-danger/5 border-danger/20'}`}>
                      <div className="flex items-center gap-2 mb-3">
                        <Users className="w-4 h-4 text-primary" />
                        <span className="text-sm font-medium">Real User Trading P/L</span>
                        <span className="text-[10px] bg-secondary px-1.5 py-0.5 rounded">{realUserBotStats.tradesWithUsers} trades</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="bg-background/50 rounded-lg p-2 text-center">
                          <p className="text-[10px] text-muted-foreground">Sold to Users</p>
                          <p className="text-sm font-bold text-success tabular-nums">+${formatNumber(realUserBotStats.botSoldToUsers)}</p>
                        </div>
                        <div className="bg-background/50 rounded-lg p-2 text-center">
                          <p className="text-[10px] text-muted-foreground">Bought from Users</p>
                          <p className="text-sm font-bold text-danger tabular-nums">-${formatNumber(realUserBotStats.botBoughtFromUsers)}</p>
                        </div>
                        <div className={`rounded-lg p-2 text-center ${realUserTradingPL >= 0 ? 'bg-success/20' : 'bg-danger/20'}`}>
                          <p className="text-[10px] text-muted-foreground">Net P/L</p>
                          <p className={`text-sm font-bold tabular-nums ${realUserTradingPL >= 0 ? 'text-success' : 'text-danger'}`}>
                            {realUserTradingPL >= 0 ? '+' : ''}{realUserPLPercent.toFixed(1)}%
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Deposit/Withdraw - Now includes Token deposit */}
                    <div className="bg-secondary/30 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-medium">Manage Pool</span>
                        <span className="text-xs text-muted-foreground">Wallet: ${formatNumber(userBalance)}</span>
                      </div>
                      
                      {/* USD Deposit/Withdraw */}
                      <div className="grid grid-cols-2 gap-3 mb-3">
                        <div>
                          <Label className="text-xs text-success mb-1.5 block">Deposit USD</Label>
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
                        <div>
                          <Label className="text-xs text-danger mb-1.5 block">Withdraw USD</Label>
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
                      
                      {/* Token Deposit */}
                      <div className="border-t border-border/50 pt-3">
                        <div className="flex items-center justify-between mb-1.5">
                          <Label className="text-xs text-blue-400">Add Tokens to Pool</Label>
                          <span className="text-xs text-muted-foreground">
                            Your balance: <span className="text-blue-400 font-medium">{formatNumber(ownerTokenBalance)} {token?.symbol}</span>
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <div className="flex-1 relative">
                            <Input
                              type="number"
                              placeholder={`0.00 ${token?.symbol || ''}`}
                              value={depositTokenAmount}
                              onChange={(e) => setDepositTokenAmount(e.target.value)}
                              className="w-full h-9 bg-background/50 border-blue-500/30 text-sm pr-14"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="absolute right-1 top-1/2 -translate-y-1/2 h-6 px-2 text-[10px] text-blue-400 hover:text-blue-300 hover:bg-blue-500/10"
                              onClick={() => setDepositTokenAmount(ownerTokenBalance.toString())}
                              disabled={ownerTokenBalance <= 0}
                            >
                              MAX
                            </Button>
                          </div>
                          <Button 
                            onClick={async () => {
                              const amount = parseFloat(depositTokenAmount);
                              if (!amount || amount <= 0) {
                                toast({ title: "Invalid token amount", variant: "destructive" });
                                return;
                              }
                              if (amount > ownerTokenBalance) {
                                toast({ title: `You only have ${formatNumber(ownerTokenBalance)} ${token?.symbol}`, variant: "destructive" });
                                return;
                              }
                              try {
                                const { data, error } = await supabase.functions.invoke("token-admin", {
                                  body: { action: "deposit_tokens", token_id: token.id, amount }
                                });
                                if (error) throw error;
                                if (data?.error) throw new Error(data.error);
                                toast({ title: `Added ${amount} ${token?.symbol} to pool` });
                                setDepositTokenAmount("");
                                loadData();
                              } catch (error: any) {
                                toast({ title: error.message || "Failed to add tokens", variant: "destructive" });
                              }
                            }} 
                            size="sm" 
                            className="h-9 bg-blue-500 hover:bg-blue-600 px-3"
                            disabled={ownerTokenBalance <= 0}
                          >
                            <Plus className="w-4 h-4" />
                          </Button>
                        </div>
                        {ownerTokenBalance <= 0 && (
                          <p className="text-[10px] text-amber-500 mt-1">You don't have any {token?.symbol} tokens to add</p>
                        )}
                        {ownerTokenBalance > 0 && (
                          <p className="text-[10px] text-muted-foreground mt-1">Transfer tokens from your holdings to the bot pool</p>
                        )}
                      </div>
                    </div>

                    {/* Bot Order Distribution - Moved below Manage Pool */}
                    <div className="bg-secondary/20 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <PieChart className="w-4 h-4 text-primary" />
                        <span className="text-sm font-medium">Bot Order Distribution</span>
                      </div>
                      
                      {/* Order Count Distribution */}
                      <div>
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="text-success">Buy: {orderBookDistribution.openBuyOrders}</span>
                          <span className="text-danger">Sell: {orderBookDistribution.openSellOrders}</span>
                        </div>
                        <div className="h-3 rounded-full overflow-hidden flex bg-secondary">
                          <div 
                            className="bg-success transition-all duration-500"
                            style={{ width: `${buyOrderPercent}%` }}
                          />
                          <div 
                            className="bg-danger transition-all duration-500"
                            style={{ width: `${sellOrderPercent}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                          <span>{buyOrderPercent.toFixed(1)}% Buy</span>
                          <span>{sellOrderPercent.toFixed(1)}% Sell</span>
                        </div>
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
                      <div className="grid grid-cols-2 gap-3 mb-3">
                        <div className="bg-background/30 rounded-lg p-2.5 text-center">
                          <p className="text-lg font-bold tabular-nums text-success">${formatNumber(totalPoolValue)}</p>
                          <p className="text-[10px] text-muted-foreground">Total Balance</p>
                        </div>
                        <div className="bg-background/30 rounded-lg p-2.5 text-center">
                          <p className="text-lg font-bold tabular-nums text-blue-400">
                            {formatNumber(tokenAmount)} <span className="text-xs">{token?.symbol}</span>
                          </p>
                          <p className="text-[10px] text-muted-foreground">Total Tokens</p>
                        </div>
                      </div>
                      
                      {/* P/L Percentage - Real-time */}
                      <div className={`rounded-lg p-3 ${tradingGrowthPercent >= 0 ? 'bg-success/10 border border-success/20' : 'bg-danger/10 border border-danger/20'}`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {tradingGrowthPercent >= 0 ? (
                              <TrendingUp className="w-4 h-4 text-success" />
                            ) : (
                              <TrendingDown className="w-4 h-4 text-danger" />
                            )}
                            <span className="text-sm font-medium">Trading P/L</span>
                          </div>
                          <span className={`text-lg font-bold tabular-nums ${tradingGrowthPercent >= 0 ? 'text-success' : 'text-danger'}`}>
                            {tradingGrowthPercent >= 0 ? '+' : ''}{tradingGrowthPercent.toFixed(2)}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-2 text-xs">
                          <div className="flex items-center gap-3">
                            <span className="text-success">
                              <ArrowUpRight className="w-3 h-3 inline mr-0.5" />
                              ${formatNumber(realUserBotStats.botSoldToUsers)}
                            </span>
                            <span className="text-danger">
                              <ArrowDownRight className="w-3 h-3 inline mr-0.5" />
                              ${formatNumber(realUserBotStats.botBoughtFromUsers)}
                            </span>
                          </div>
                          <span className="text-muted-foreground">{realUserBotStats.tradesWithUsers} trades</span>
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
                                  {bot.openOrders > 0 && (
                                    <>
                                      <span>•</span>
                                      <span className="text-primary">{bot.openOrders} open</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="text-xs font-mono tabular-nums">${formatNumber(bot.totalVolume)}</p>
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
                                  <p className="text-xs font-mono tabular-nums">{formatNumber(trade.amount)} {token?.symbol}</p>
                                  <div className="flex items-center gap-1">
                                    <p className="text-[10px] text-muted-foreground tabular-nums">@ ${formatPrice(trade.price)}</p>
                                    <span className={`text-[8px] px-1 rounded ${
                                      trade.status === 'filled' ? 'bg-success/20 text-success' :
                                      trade.status === 'open' ? 'bg-primary/20 text-primary' :
                                      'bg-amber-500/20 text-amber-400'
                                    }`}>
                                      {trade.status}
                                    </span>
                                  </div>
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
