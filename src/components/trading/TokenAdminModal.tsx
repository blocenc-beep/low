import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { X, Bot, TrendingUp, TrendingDown, Plus, Minus, RefreshCw, Settings2, Activity, Wallet, ArrowUpRight, ArrowDownRight, Zap, BarChart3, Users, PieChart, Rocket } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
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
  max_usdt_per_trade: number;
  max_token_per_trade: number;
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
  openBuyOrders: number;
  openSellOrders: number;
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
  status: string;
}

interface RealUserTrade {
  id: number;
  buyer_id: string;
  seller_id: string;
  price: number;
  amount: number;
  total: number;
  created_at: string;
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
  const [currentTokenData, setCurrentTokenData] = useState<TokenListItem | null>(null);
  
  // Real user trade stats with bots
  const [realUserBotStats, setRealUserBotStats] = useState({
    botSoldToUsers: 0,     // USD bots earned from selling to users
    botBoughtFromUsers: 0, // USD bots spent buying from users
    tradesWithUsers: 0,
  });
  
  // Bot order book distribution
  const [orderBookDistribution, setOrderBookDistribution] = useState({
    openBuyOrders: 0,
    openSellOrders: 0,
    buyVolume: 0,
    sellVolume: 0,
  });
  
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
  const [tokenDepositAmount, setTokenDepositAmount] = useState("");
  const [tokenWithdrawAmount, setTokenWithdrawAmount] = useState("");
  
  // Pre-market settings
  const [premarketPrice, setPremarketPrice] = useState("");
  const [premarketAmount, setPremarketAmount] = useState("");
  const [premarketEndDays, setPremarketEndDays] = useState("7");
  const [savingPremarket, setSavingPremarket] = useState(false);

  // Real-time data loading
  const loadData = useCallback(async () => {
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

      // Set current token data
      setCurrentTokenData(token);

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
            token_balance: tokenAmount,
            max_usdt_per_trade: 100,
            max_token_per_trade: 500,
            total_deposited: initialUsdtLiquidity 
          })
          .select()
          .single();
        poolData = newPool;
      }
      setPool(poolData);

      // Get ALL bot orders for statistics
      const { data: botOrders } = await supabase
        .from("orders")
        .select("user_id, side, price, amount, created_at, status, filled_amount")
        .eq("token_id", token.id)
        .in("user_id", VIRTUAL_BOT_IDS)
        .order("created_at", { ascending: false });

      // Aggregate bot stats and order book distribution
      const botStatsMap = new Map<string, VirtualBotStats>();
      let totalOpenBuy = 0, totalOpenSell = 0;
      let totalOpenBuyVolume = 0, totalOpenSellVolume = 0;
      
      VIRTUAL_BOT_IDS.forEach((botId, idx) => {
        botStatsMap.set(botId, {
          botId,
          botIndex: idx + 1,
          buyOrders: 0,
          sellOrders: 0,
          totalBuyVolume: 0,
          totalSellVolume: 0,
          openBuyOrders: 0,
          openSellOrders: 0,
          lastActivity: null,
          status: 'idle'
        });
      });

      if (botOrders) {
        botOrders.forEach((order) => {
          const stats = botStatsMap.get(order.user_id || '');
          if (stats) {
            const orderValue = parseFloat(String(order.amount * (order.price || 0)));
            const isOpen = order.status === 'open' || order.status === 'partial';
            
            if (order.side === 'buy') {
              stats.buyOrders++;
              stats.totalBuyVolume += orderValue;
              if (isOpen) {
                stats.openBuyOrders++;
                totalOpenBuy++;
                totalOpenBuyVolume += orderValue;
              }
            } else {
              stats.sellOrders++;
              stats.totalSellVolume += orderValue;
              if (isOpen) {
                stats.openSellOrders++;
                totalOpenSell++;
                totalOpenSellVolume += orderValue;
              }
            }
            
            if (!stats.lastActivity || new Date(order.created_at) > new Date(stats.lastActivity)) {
              stats.lastActivity = order.created_at;
              const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
              stats.status = new Date(order.created_at) > fiveMinutesAgo ? 'active' : 'idle';
            }
          }
        });
      }

      setOrderBookDistribution({
        openBuyOrders: totalOpenBuy,
        openSellOrders: totalOpenSell,
        buyVolume: totalOpenBuyVolume,
        sellVolume: totalOpenSellVolume,
      });

      // Filter only bots with activity
      const activeBotStats = Array.from(botStatsMap.values())
        .filter(b => b.buyOrders > 0 || b.sellOrders > 0)
        .sort((a, b) => b.buyOrders + b.sellOrders - a.buyOrders - a.sellOrders);
      
      setVirtualBots(activeBotStats);

      // Get trades between bots and real users
      const { data: realUserTrades } = await supabase
        .from("trades")
        .select("buyer_id, seller_id, price, amount, total")
        .eq("token_id", token.id);

      let botSoldToUsers = 0;
      let botBoughtFromUsers = 0;
      let tradesWithUsers = 0;

      if (realUserTrades) {
        realUserTrades.forEach((trade) => {
          const buyerIsBot = VIRTUAL_BOT_IDS.includes(trade.buyer_id || '');
          const sellerIsBot = VIRTUAL_BOT_IDS.includes(trade.seller_id || '');
          
          // Trade between bot and real user
          if (buyerIsBot && !sellerIsBot) {
            // Bot bought from real user
            botBoughtFromUsers += parseFloat(String(trade.total || 0));
            tradesWithUsers++;
          } else if (!buyerIsBot && sellerIsBot) {
            // Bot sold to real user
            botSoldToUsers += parseFloat(String(trade.total || 0));
            tradesWithUsers++;
          }
        });
      }

      setRealUserBotStats({
        botSoldToUsers,
        botBoughtFromUsers,
        tradesWithUsers,
      });

      // Get recent bot orders for activity feed
      const { data: recentOrders } = await supabase
        .from("orders")
        .select("id, side, price, amount, created_at, user_id, status")
        .eq("token_id", token.id)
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
          user_id: o.user_id,
          status: o.status || 'open'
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
  }, [token?.id]);

  // Set up real-time subscriptions
  useEffect(() => {
    if (!open || !token?.id) return;
    
    loadData();
    
    // Real-time subscription for orders (bot activity)
    const ordersChannel = supabase
      .channel(`admin-orders-${token.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'orders',
        filter: `token_id=eq.${token.id}`,
      }, (payload) => {
        const order = payload.new as { id: number; user_id: string; side: string; price: number | null; amount: number; created_at: string | null; status: string | null };
        if (order && VIRTUAL_BOT_IDS.includes(order.user_id)) {
          // Update recent trades
          setRecentBotTrades(prev => [{
            id: order.id,
            side: order.side,
            price: order.price || 0,
            amount: order.amount,
            created_at: order.created_at || new Date().toISOString(),
            user_id: order.user_id,
            status: order.status || 'open'
          }, ...prev].slice(0, 30));
          
          // Reload full data for accurate stats
          loadData();
        }
      })
      .subscribe();
    
    // Real-time subscription for trades (for real user stats)
    const tradesChannel = supabase
      .channel(`admin-trades-${token.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'trades',
        filter: `token_id=eq.${token.id}`,
      }, () => {
        // Reload stats when new trades occur
        loadData();
      })
      .subscribe();
    
    // Real-time subscription for token price
    const tokenChannel = supabase
      .channel(`admin-token-${token.id}`)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'tokens',
        filter: `id=eq.${token.id}`,
      }, (payload) => {
        const newData = payload.new as { current_price?: number | null; market_cap?: number | null };
        setCurrentTokenData((prev) => prev ? {
          ...prev,
          current_price: newData.current_price ?? prev.current_price,
          market_cap: newData.market_cap ?? prev.market_cap,
        } : prev);
      })
      .subscribe();
    
    // Real-time subscription for bot pool
    const poolChannel = supabase
      .channel(`admin-pool-${token.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'bot_pools',
        filter: `token_id=eq.${token.id}`,
      }, (payload) => {
        if (payload.new) {
          setPool(payload.new as BotPool);
        }
      })
      .subscribe();
    
    return () => {
      ordersChannel.unsubscribe();
      tradesChannel.unsubscribe();
      tokenChannel.unsubscribe();
      poolChannel.unsubscribe();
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
    } catch (error) {
      const appError = error as { message?: string };
      toast({ title: appError.message || "Failed", variant: "destructive" });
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
    } catch (error) {
      const appError = error as { message?: string };
      toast({ title: appError.message || "Failed", variant: "destructive" });
    }
  };

  // Token deposit handler
  const handleTokenDeposit = async () => {
    const amount = parseFloat(tokenDepositAmount);
    if (!amount || amount <= 0 || !token) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "deposit_token", token_id: token.id, amount }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Deposited ${amount.toFixed(2)} ${token.symbol} tokens` });
      setTokenDepositAmount("");
      loadData();
    } catch (error) {
      const appError = error as { message?: string };
      toast({ title: appError.message || "Failed", variant: "destructive" });
    }
  };

  // Token withdraw handler
  const handleTokenWithdraw = async () => {
    const amount = parseFloat(tokenWithdrawAmount);
    if (!amount || amount <= 0 || !pool || amount > (pool.token_balance || 0)) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "withdraw_token", token_id: token?.id, amount }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Withdrew ${amount.toFixed(2)} ${token?.symbol} tokens` });
      setTokenWithdrawAmount("");
      loadData();
    } catch (error) {
      const appError = error as { message?: string };
      toast({ title: appError.message || "Failed", variant: "destructive" });
    }
  };

  // Pre-market settings handler
  const handleSavePremarket = async () => {
    if (!token?.id) return;
    
    const price = parseFloat(premarketPrice);
    const amount = parseFloat(premarketAmount);
    const days = parseInt(premarketEndDays);
    
    if (!price || price <= 0 || !amount || amount <= 0) {
      toast({ title: "Enter valid price and amount", variant: "destructive" });
      return;
    }
    
    setSavingPremarket(true);
    try {
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + (days || 7));
      
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { 
          action: "set_premarket", 
          token_id: token.id,
          premarket_price: price,
          premarket_amount: amount,
          premarket_end_date: endDate.toISOString(),
          activate: false // Set to premarket status
        }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ 
        title: "Pre-market configured!", 
        description: `${amount} ${token.symbol} at $${price} for ${days} days` 
      });
      loadData();
    } catch (error) {
      const appError = error as { message?: string };
      toast({ title: appError.message || "Failed", variant: "destructive" });
    } finally {
      setSavingPremarket(false);
    }
  };

  const handleActivateToken = async () => {
    if (!token?.id) return;
    
    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { 
          action: "set_premarket", 
          token_id: token.id,
          activate: true // Activate for normal trading
        }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: "Token activated for trading!" });
      loadData();
    } catch (error) {
      const appError = error as { message?: string };
      toast({ title: appError.message || "Failed", variant: "destructive" });
    }
  };

  if (!open) return null;

  // Calculate stats
  const activeBotCount = virtualBots.filter(b => b.status === 'active').length;
  const totalBots = virtualBots.length;
  const totalBuyVolume = virtualBots.reduce((sum, b) => sum + b.totalBuyVolume, 0);
  const totalSellVolume = virtualBots.reduce((sum, b) => sum + b.totalSellVolume, 0);
  
  // Current price and pool calculations
  const currentPrice = parseFloat(String(currentTokenData?.current_price || token?.current_price || 0));
  const poolTokenBalance = pool?.token_balance || 0;
  const currentTokenValue = poolTokenBalance * currentPrice;
  const currentPoolUSD = pool?.usdt_balance || 0;
  const totalPoolValue = currentPoolUSD + currentTokenValue;
  
  // Owner reserve for token deposits
  const ownerReserve = parseFloat(String(token?.owner_reserve || 0));
  
  // Growth calculation from initial
  const initialTotalValue = initialAllocation.usdtLiquidity + (initialAllocation.tokenAmount * initialAllocation.initialPrice);
  const growthAmount = totalPoolValue - initialTotalValue;
  const growthPercent = initialTotalValue > 0 ? (growthAmount / initialTotalValue) * 100 : 0;
  
  // Real user trading P/L
  const realUserTradingPL = realUserBotStats.botSoldToUsers - realUserBotStats.botBoughtFromUsers;
  const realUserPLPercent = realUserBotStats.botBoughtFromUsers > 0 
    ? (realUserTradingPL / realUserBotStats.botBoughtFromUsers) * 100 
    : (realUserBotStats.botSoldToUsers > 0 ? 100 : 0);
  
  // Order book distribution percentages
  const totalOpenOrders = orderBookDistribution.openBuyOrders + orderBookDistribution.openSellOrders;
  const buyOrderPercent = totalOpenOrders > 0 ? (orderBookDistribution.openBuyOrders / totalOpenOrders) * 100 : 50;
  const sellOrderPercent = totalOpenOrders > 0 ? (orderBookDistribution.openSellOrders / totalOpenOrders) * 100 : 50;
  
  const totalOpenVolume = orderBookDistribution.buyVolume + orderBookDistribution.sellVolume;
  const buyVolumePercent = totalOpenVolume > 0 ? (orderBookDistribution.buyVolume / totalOpenVolume) * 100 : 50;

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
                    {/* Pool Visualization - USD & Token Side by Side */}
                    <div className="bg-gradient-to-br from-primary/20 to-primary/5 rounded-xl p-4 border border-primary/20">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Wallet className="w-5 h-5 text-primary" />
                          <span className="font-medium">Bot Pool</span>
                        </div>
                        <span className="text-lg font-bold">${formatNumber(totalPoolValue)}</span>
                      </div>
                      
                      {/* USD & Token Side by Side */}
                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <div className="bg-background/50 rounded-xl p-3 border border-success/20">
                          <div className="flex items-center gap-1.5 mb-1">
                            <div className="w-2 h-2 rounded-full bg-success" />
                            <span className="text-xs text-muted-foreground">USDT Balance</span>
                          </div>
                          <p className="text-xl font-bold text-success">${formatNumber(currentPoolUSD)}</p>
                          <p className="text-[10px] text-muted-foreground">Max/trade: ${pool?.max_usdt_per_trade || 100}</p>
                        </div>
                        <div className="bg-background/50 rounded-xl p-3 border border-blue-500/20">
                          <div className="flex items-center gap-1.5 mb-1">
                            <div className="w-2 h-2 rounded-full bg-blue-500" />
                            <span className="text-xs text-muted-foreground">Token Balance</span>
                          </div>
                          <p className="text-xl font-bold text-blue-400">{formatNumber(poolTokenBalance)}</p>
                          <p className="text-[10px] text-muted-foreground">≈ ${formatNumber(currentTokenValue)} | Max/trade: {pool?.max_token_per_trade || 500}</p>
                        </div>
                      </div>
                      
                      {/* Growth/Loss Indicator */}
                      <div className={`rounded-lg p-3 ${growthPercent >= 0 ? 'bg-success/10 border border-success/20' : 'bg-danger/10 border border-danger/20'}`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {growthPercent >= 0 ? (
                              <TrendingUp className="w-5 h-5 text-success" />
                            ) : (
                              <TrendingDown className="w-5 h-5 text-danger" />
                            )}
                            <span className="text-sm font-medium">Pool Growth</span>
                          </div>
                          <div className="text-right">
                            <p className={`text-lg font-bold ${growthPercent >= 0 ? 'text-success' : 'text-danger'}`}>
                              {growthPercent >= 0 ? '+' : ''}{growthPercent.toFixed(2)}%
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {growthAmount >= 0 ? '+' : ''}${formatNumber(growthAmount)} from initial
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
                          <p className="text-sm font-bold text-success">+${formatNumber(realUserBotStats.botSoldToUsers)}</p>
                        </div>
                        <div className="bg-background/50 rounded-lg p-2 text-center">
                          <p className="text-[10px] text-muted-foreground">Bought from Users</p>
                          <p className="text-sm font-bold text-danger">-${formatNumber(realUserBotStats.botBoughtFromUsers)}</p>
                        </div>
                        <div className={`rounded-lg p-2 text-center ${realUserTradingPL >= 0 ? 'bg-success/20' : 'bg-danger/20'}`}>
                          <p className="text-[10px] text-muted-foreground">Net P/L</p>
                          <p className={`text-sm font-bold ${realUserTradingPL >= 0 ? 'text-success' : 'text-danger'}`}>
                            {realUserTradingPL >= 0 ? '+' : ''}{realUserPLPercent.toFixed(1)}%
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Bot Order Distribution */}
                    <div className="bg-secondary/20 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <PieChart className="w-4 h-4 text-primary" />
                        <span className="text-sm font-medium">Bot Order Distribution</span>
                      </div>
                      
                      {/* Order Count Distribution */}
                      <div className="mb-4">
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="text-success">Buy Orders: {orderBookDistribution.openBuyOrders}</span>
                          <span className="text-danger">Sell Orders: {orderBookDistribution.openSellOrders}</span>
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
                          <span>{buyOrderPercent.toFixed(1)}% Buy Side</span>
                          <span>{sellOrderPercent.toFixed(1)}% Sell Side</span>
                        </div>
                      </div>
                      
                      {/* Volume Distribution */}
                      <div>
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="text-success">${formatNumber(orderBookDistribution.buyVolume)}</span>
                          <span className="text-danger">${formatNumber(orderBookDistribution.sellVolume)}</span>
                        </div>
                        <Progress value={buyVolumePercent} className="h-2" />
                        <p className="text-center text-[10px] text-muted-foreground mt-1">
                          Volume Distribution
                        </p>
                      </div>
                    </div>

                    {/* USDT Deposit/Withdraw */}
                    <div className="bg-secondary/30 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-medium">💵 USDT Management</span>
                        <span className="text-xs text-muted-foreground">Wallet: ${formatNumber(userBalance)}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label className="text-xs text-success mb-1.5 block">Deposit USDT</Label>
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
                          <Label className="text-xs text-danger mb-1.5 block">Withdraw USDT</Label>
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

                    {/* Token Deposit/Withdraw */}
                    <div className="bg-blue-500/10 rounded-xl p-4 border border-blue-500/20">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-medium">🪙 Token Management</span>
                        <span className="text-xs text-muted-foreground">Reserve: {formatNumber(ownerReserve)} {token?.symbol}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label className="text-xs text-blue-400 mb-1.5 block">Deposit Tokens</Label>
                          <div className="flex gap-2">
                            <Input
                              type="number"
                              placeholder="0.00"
                              value={tokenDepositAmount}
                              onChange={(e) => setTokenDepositAmount(e.target.value)}
                              className="flex-1 h-9 bg-background/50 border-blue-500/30 text-sm"
                            />
                            <Button onClick={handleTokenDeposit} size="sm" className="h-9 bg-blue-500 hover:bg-blue-600 px-3">
                              <Plus className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <div>
                          <Label className="text-xs text-orange-400 mb-1.5 block">Withdraw Tokens</Label>
                          <div className="flex gap-2">
                            <Input
                              type="number"
                              placeholder="0.00"
                              value={tokenWithdrawAmount}
                              onChange={(e) => setTokenWithdrawAmount(e.target.value)}
                              className="flex-1 h-9 bg-background/50 border-orange-500/30 text-sm"
                            />
                            <Button onClick={handleTokenWithdraw} size="sm" className="h-9 bg-orange-500 hover:bg-orange-600 px-3">
                              <Minus className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-2 text-center">
                        💡 Pool needs both USDT and Tokens for bots to trade. Bots can only buy if USDT available, sell if Tokens available.
                      </p>
                    </div>

                    {/* Pre-Market Settings */}
                    <div className="bg-gradient-to-br from-indigo-500/15 to-purple-500/10 rounded-xl p-4 border border-indigo-500/20">
                      <div className="flex items-center gap-2 mb-3">
                        <Rocket className="w-5 h-5 text-indigo-400" />
                        <span className="text-sm font-medium">Pre-Market Settings</span>
                        {currentTokenData && (currentTokenData as any).status === 'premarket' && (
                          <span className="text-[10px] bg-indigo-500/20 text-indigo-400 px-2 py-0.5 rounded-full">Active</span>
                        )}
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3 mb-3">
                        <div>
                          <Label className="text-xs text-muted-foreground mb-1 block">Price per Token</Label>
                          <Input
                            type="number"
                            placeholder="$0.00"
                            value={premarketPrice}
                            onChange={(e) => setPremarketPrice(e.target.value)}
                            className="h-9 bg-background/50 border-indigo-500/30 text-sm"
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground mb-1 block">Tokens for Sale</Label>
                          <Input
                            type="number"
                            placeholder="0"
                            value={premarketAmount}
                            onChange={(e) => setPremarketAmount(e.target.value)}
                            className="h-9 bg-background/50 border-indigo-500/30 text-sm"
                          />
                        </div>
                      </div>
                      
                      <div className="mb-3">
                        <Label className="text-xs text-muted-foreground mb-1 block">Duration (days)</Label>
                        <Input
                          type="number"
                          placeholder="7"
                          value={premarketEndDays}
                          onChange={(e) => setPremarketEndDays(e.target.value)}
                          className="h-9 bg-background/50 border-indigo-500/30 text-sm"
                        />
                      </div>
                      
                      <div className="flex gap-2">
                        <Button 
                          onClick={handleSavePremarket} 
                          disabled={savingPremarket}
                          className="flex-1 h-9 bg-indigo-500 hover:bg-indigo-600"
                        >
                          {savingPremarket ? (
                            <RefreshCw className="w-4 h-4 animate-spin mr-1" />
                          ) : (
                            <Rocket className="w-4 h-4 mr-1" />
                          )}
                          Start Pre-Market
                        </Button>
                        {currentTokenData && (currentTokenData as any).status === 'premarket' && (
                          <Button 
                            onClick={handleActivateToken}
                            variant="outline"
                            className="h-9 border-success text-success hover:bg-success/10"
                          >
                            <Zap className="w-4 h-4 mr-1" />
                            Go Live
                          </Button>
                        )}
                      </div>
                      
                      <p className="text-[10px] text-muted-foreground mt-2 text-center">
                        🚀 Users can buy tokens at fixed price in Pre-Market. Token activates for trading when sold out or deadline passes.
                      </p>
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
                          <p className="text-lg font-bold tabular-nums">${formatNumber(totalBuyVolume + totalSellVolume)}</p>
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
                                  {bot.openBuyOrders + bot.openSellOrders > 0 && (
                                    <>
                                      <span>•</span>
                                      <span className="text-primary">{bot.openBuyOrders + bot.openSellOrders} open</span>
                                    </>
                                  )}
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
                                  <div className="flex items-center gap-1">
                                    <p className="text-[10px] text-muted-foreground">@ ${formatPrice(trade.price)}</p>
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
