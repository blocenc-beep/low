import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { Wallet, TrendingUp, TrendingDown, BarChart3, Clock, X, Send, QrCode, PieChart, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface UserProfileModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  balance: number;
}

export const UserProfileModal = ({ open, setOpen, userId, balance }: UserProfileModalProps) => {
  const [trades, setTrades] = useState<any[]>([]);
  const [holdings, setHoldings] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [stats, setStats] = useState({ totalTrades: 0, winRate: 0, totalPnL: 0 });
  const [activeTab, setActiveTab] = useState<'overview' | 'holdings' | 'orders' | 'history' | 'pnl'>('overview');
  const [cancelling, setCancelling] = useState<number | null>(null);
  
  // Cooldown tracker to prevent double refunds
  const cancelCooldowns = useRef<Record<number, number>>({});
  // Track orders being processed
  const processingOrders = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (open && userId) {
      loadData();
      // OPTIMIZED: 15 second polling to reduce server load
      const interval = setInterval(loadData, 15000);
      return () => clearInterval(interval);
    }
  }, [open, userId]);

  const loadData = async () => {
    // Load trades
    const { data: tradesData } = await supabase
      .from('trades')
      .select('*, tokens(*)')
      .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
      .order('created_at', { ascending: false })
      .limit(50);
    
    if (tradesData) {
      setTrades(tradesData);
      
      const wins = tradesData.filter(t => t.seller_id === userId).length;
      const totalPnL = tradesData.reduce((sum, t) => {
        if (t.seller_id === userId) return sum + parseFloat(String(t.total));
        if (t.buyer_id === userId) return sum - parseFloat(String(t.total));
        return sum;
      }, 0);
      
      setStats({
        totalTrades: tradesData.length,
        winRate: tradesData.length > 0 ? (wins / tradesData.length) * 100 : 0,
        totalPnL,
      });
    }

    // Load holdings with current prices
    const { data: holdingsData } = await supabase
      .from('holdings')
      .select('*, tokens(*)')
      .eq('user_id', userId);
    
    if (holdingsData) {
      setHoldings(holdingsData);
    }

    // Load open orders - filter out any that are being cancelled
    const { data: ordersData } = await supabase
      .from('orders')
      .select('*, tokens(*)')
      .eq('user_id', userId)
      .in('status', ['open', 'partial'])
      .order('created_at', { ascending: false });
    
    if (ordersData) {
      // Filter out orders that are currently being processed
      const filteredOrders = ordersData.filter(o => !processingOrders.current.has(o.id));
      setOrders(filteredOrders);
    }
  };

  const cancelOrder = async (orderId: number) => {
    // Prevent if already processing
    if (processingOrders.current.has(orderId)) {
      toast.warning("Order is being cancelled...");
      return;
    }

    // 3-second cooldown per order to prevent double clicks/refunds
    const now = Date.now();
    if (cancelCooldowns.current[orderId] && now - cancelCooldowns.current[orderId] < 3000) {
      toast.warning("Please wait before cancelling again");
      return;
    }
    cancelCooldowns.current[orderId] = now;
    
    // Mark as processing immediately
    processingOrders.current.add(orderId);
    setCancelling(orderId);
    
    // Immediately remove from UI
    setOrders(prev => prev.filter(o => o.id !== orderId));
    
    try {
      // Server-side verification FIRST - check actual order status
      const { data: freshOrder, error: fetchError } = await supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .single();
      
      if (fetchError || !freshOrder) {
        toast.error("Order not found");
        processingOrders.current.delete(orderId);
        loadData();
        setCancelling(null);
        return;
      }
      
      // Prevent double refund - check if already cancelled/filled
      if (freshOrder.status === 'cancelled' || freshOrder.status === 'filled') {
        toast.info("Order already processed");
        processingOrders.current.delete(orderId);
        loadData();
        setCancelling(null);
        return;
      }
      
      // Use fresh data from server, not stale local state
      const price = parseFloat(String(freshOrder.price || 0));
      const amount = parseFloat(String(freshOrder.amount || 0));
      const filledAmount = parseFloat(String(freshOrder.filled_amount || 0));
      const remainingAmount = amount - filledAmount;
      
      if (remainingAmount <= 0) {
        toast.info("Order already fully filled");
        processingOrders.current.delete(orderId);
        loadData();
        setCancelling(null);
        return;
      }

      // Mark as cancelled FIRST with atomic update to prevent race conditions
      const { error: updateError, data: updatedOrder } = await supabase
        .from('orders')
        .update({ status: 'cancelled' })
        .eq('id', orderId)
        .eq('status', freshOrder.status) // Only update if status hasn't changed
        .select()
        .single();
      
      if (updateError || !updatedOrder) {
        toast.error("Failed to cancel order - it may have been modified");
        processingOrders.current.delete(orderId);
        loadData();
        setCancelling(null);
        return;
      }

      // Now process refund
      if (freshOrder.side === 'buy') {
        const refundAmount = price * remainingAmount;
        const { data: profile } = await supabase
          .from('profiles')
          .select('balance')
          .eq('id', userId)
          .single();
        
        if (profile) {
          await supabase
            .from('profiles')
            .update({ balance: parseFloat(String(profile.balance)) + refundAmount })
            .eq('id', userId);
        }
        toast.success(`Order cancelled — $${refundAmount.toFixed(2)} refunded`);
      } else {
        const { data: holding } = await supabase
          .from('holdings')
          .select('*')
          .eq('user_id', userId)
          .eq('token_id', freshOrder.token_id)
          .maybeSingle();
        
        if (holding) {
          await supabase
            .from('holdings')
            .update({ amount: parseFloat(String(holding.amount)) + remainingAmount })
            .eq('id', holding.id);
        } else {
          await supabase
            .from('holdings')
            .insert({
              user_id: userId,
              token_id: freshOrder.token_id,
              amount: remainingAmount,
              buy_price: price,
            });
        }
        toast.success(`Order cancelled — ${remainingAmount.toFixed(4)} tokens refunded`);
      }

      processingOrders.current.delete(orderId);
      loadData();
    } catch (error) {
      toast.error('Failed to cancel order');
      processingOrders.current.delete(orderId);
      loadData();
    }
    setCancelling(null);
  };

  // Calculate portfolio value
  const portfolioValue = holdings.reduce((sum, h) => {
    const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
    return sum + (parseFloat(String(h.amount)) * currentPrice);
  }, balance);

  // Calculate total unrealized P/L
  const totalUnrealizedPnL = holdings.reduce((sum, h) => {
    const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
    const buyPrice = parseFloat(String(h.buy_price || 0));
    const amount = parseFloat(String(h.amount));
    return sum + ((currentPrice - buyPrice) * amount);
  }, 0);

  // Calculate distribution for pie chart
  const holdingsTotal = holdings.reduce((sum, h) => {
    const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
    return sum + (parseFloat(String(h.amount)) * currentPrice);
  }, 0);

  const tabs = ['overview', 'holdings', 'orders', 'history', 'pnl'] as const;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="w-[95vw] max-w-4xl h-[90vh] max-h-[90vh] bg-gradient-to-b from-card via-card to-card/95 border-border/50 p-0 overflow-hidden flex flex-col gap-0">
        <DialogTitle className="sr-only">My Portfolio</DialogTitle>
        
        {/* Premium Header */}
        <div className="relative">
          {/* Background Effects */}
          <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-transparent" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.15),transparent_60%)]" />
          
          {/* Close Button */}
          <button 
            onClick={() => setOpen(false)}
            className="absolute right-4 top-4 z-50 w-8 h-8 rounded-full bg-muted/80 hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-all hover:scale-105"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="relative px-6 pt-6 pb-5">
            {/* Title Section */}
            <div className="flex items-center gap-4 mb-6">
              <div className="relative">
                <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-primary/30 to-primary/10 blur-xl scale-150" />
                <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/40 border border-primary/30 flex items-center justify-center shadow-xl shadow-primary/10">
                  <Wallet className="w-6 h-6 text-primary" />
                </div>
              </div>
              <div>
                <h2 className="text-xl font-bold">Portfolio</h2>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <div className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                  Live
                </div>
              </div>
            </div>

            {/* Stats Grid - Premium Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {/* Cash Balance */}
              <div className="group relative overflow-hidden rounded-xl bg-card/60 backdrop-blur border border-border/50 p-4 transition-all hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="relative">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium uppercase tracking-wider mb-2">
                    <div className="w-1 h-1 rounded-full bg-primary" />
                    Cash
                  </div>
                  <div className="text-xl font-bold text-primary tabular-nums">${formatNumber(balance)}</div>
                </div>
              </div>

              {/* Portfolio Value */}
              <div className="group relative overflow-hidden rounded-xl bg-card/60 backdrop-blur border border-border/50 p-4 transition-all hover:border-border hover:shadow-lg">
                <div className="relative">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium uppercase tracking-wider mb-2">
                    <div className="w-1 h-1 rounded-full bg-foreground/50" />
                    Portfolio
                  </div>
                  <div className="text-xl font-bold tabular-nums">${formatNumber(portfolioValue)}</div>
                </div>
              </div>

              {/* Unrealized P/L */}
              <div className={`group relative overflow-hidden rounded-xl backdrop-blur border p-4 transition-all hover:shadow-lg ${
                totalUnrealizedPnL >= 0 
                  ? 'bg-success/5 border-success/20 hover:border-success/40 hover:shadow-success/5' 
                  : 'bg-danger/5 border-danger/20 hover:border-danger/40 hover:shadow-danger/5'
              }`}>
                <div className="relative">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium uppercase tracking-wider mb-2">
                    {totalUnrealizedPnL >= 0 ? (
                      <TrendingUp className="w-3 h-3 text-success" />
                    ) : (
                      <TrendingDown className="w-3 h-3 text-danger" />
                    )}
                    P/L
                  </div>
                  <div className={`text-xl font-bold tabular-nums ${totalUnrealizedPnL >= 0 ? 'text-success' : 'text-danger'}`}>
                    {totalUnrealizedPnL >= 0 ? '+' : ''}${formatNumber(Math.abs(totalUnrealizedPnL))}
                  </div>
                </div>
              </div>

              {/* Total Trades */}
              <div className="group relative overflow-hidden rounded-xl bg-card/60 backdrop-blur border border-border/50 p-4 transition-all hover:border-border hover:shadow-lg">
                <div className="relative">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-medium uppercase tracking-wider mb-2">
                    <BarChart3 className="w-3 h-3" />
                    Trades
                  </div>
                  <div className="text-xl font-bold tabular-nums">{stats.totalTrades}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation - Premium Pills */}
        <div className="px-6 py-2 border-b border-border/30">
          <div className="flex gap-1 p-1 bg-muted/30 rounded-xl w-fit">
            {tabs.map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`relative px-4 py-2 text-xs font-bold rounded-lg transition-all duration-200 ${
                  activeTab === tab 
                    ? 'text-primary-foreground' 
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {activeTab === tab && (
                  <div className="absolute inset-0 bg-gradient-to-r from-primary to-primary/80 rounded-lg shadow-lg shadow-primary/25" />
                )}
                <span className="relative capitalize">
                  {tab === 'pnl' ? 'P&L' : tab}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" className="h-14 rounded-xl border-border/50 hover:border-primary/50 hover:bg-primary/5 transition-all group">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-primary/10 group-hover:bg-primary/20 flex items-center justify-center transition-colors">
                      <Send className="w-4 h-4 text-primary" />
                    </div>
                    <span className="font-semibold">Send</span>
                  </div>
                </Button>
                <Button variant="outline" className="h-14 rounded-xl border-border/50 hover:border-primary/50 hover:bg-primary/5 transition-all group">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-primary/10 group-hover:bg-primary/20 flex items-center justify-center transition-colors">
                      <QrCode className="w-4 h-4 text-primary" />
                    </div>
                    <span className="font-semibold">Receive</span>
                  </div>
                </Button>
              </div>
              
              {/* Top Holdings */}
              {holdings.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Top Holdings</h3>
                    <button 
                      onClick={() => setActiveTab('holdings')}
                      className="text-xs text-primary hover:text-primary/80 font-semibold"
                    >
                      View All →
                    </button>
                  </div>
                  <div className="space-y-2">
                    {holdings.slice(0, 4).map(h => {
                      const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                      const buyPrice = parseFloat(String(h.buy_price || 0));
                      const amount = parseFloat(String(h.amount));
                      const value = amount * currentPrice;
                      const pnl = buyPrice > 0 ? ((currentPrice - buyPrice) / buyPrice) * 100 : 0;
                      const pnlUsd = (currentPrice - buyPrice) * amount;
                      
                      return (
                        <div key={h.id} className="group flex items-center justify-between p-4 rounded-xl bg-muted/20 border border-border/30 hover:border-border/60 hover:bg-muted/30 transition-all">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center font-bold text-sm text-primary">
                              {h.tokens?.symbol?.slice(0, 2)}
                            </div>
                            <div>
                              <div className="font-bold">{h.tokens?.symbol}</div>
                              <div className="text-xs text-muted-foreground">{formatNumber(amount)} tokens</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold tabular-nums">${formatNumber(value)}</div>
                            <div className={`text-xs font-semibold flex items-center gap-1 justify-end ${pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                              {pnl >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                              {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}%
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Portfolio Distribution */}
              {holdings.length > 0 && holdingsTotal > 0 && (
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-4">Distribution</h3>
                  <div className="bg-muted/20 rounded-xl border border-border/30 p-4">
                    <div className="h-3 rounded-full overflow-hidden flex bg-muted/50 mb-4">
                      {holdings.map((h, i) => {
                        const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                        const value = parseFloat(String(h.amount)) * currentPrice;
                        const percent = (value / (holdingsTotal + balance)) * 100;
                        const colors = ['bg-primary', 'bg-success', 'bg-amber-500', 'bg-purple-500', 'bg-pink-500'];
                        return (
                          <div 
                            key={h.id} 
                            className={`${colors[i % colors.length]} first:rounded-l-full last:rounded-r-full transition-all`}
                            style={{ width: `${percent}%` }}
                            title={`${h.tokens?.symbol}: ${percent.toFixed(1)}%`}
                          />
                        );
                      })}
                      <div 
                        className="bg-muted-foreground/20"
                        style={{ width: `${(balance / (holdingsTotal + balance)) * 100}%` }}
                        title={`Cash: ${((balance / (holdingsTotal + balance)) * 100).toFixed(1)}%`}
                      />
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
                      {holdings.slice(0, 4).map((h, i) => {
                        const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                        const value = parseFloat(String(h.amount)) * currentPrice;
                        const percent = (value / (holdingsTotal + balance)) * 100;
                        const colors = ['text-primary', 'text-success', 'text-amber-500', 'text-purple-500', 'text-pink-500'];
                        const bgColors = ['bg-primary', 'bg-success', 'bg-amber-500', 'bg-purple-500', 'bg-pink-500'];
                        return (
                          <span key={h.id} className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${bgColors[i % bgColors.length]}`} />
                            <span className="font-semibold">{h.tokens?.symbol}</span>
                            <span className="text-muted-foreground">{percent.toFixed(1)}%</span>
                          </span>
                        );
                      })}
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <span className="w-2 h-2 rounded-full bg-muted-foreground/30" />
                        <span className="font-semibold">Cash</span>
                        <span>{((balance / (holdingsTotal + balance)) * 100).toFixed(1)}%</span>
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {holdings.length === 0 && (
                <div className="text-center py-12 bg-muted/10 rounded-2xl border border-dashed border-border/50">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-muted/30 flex items-center justify-center">
                    <PieChart className="w-8 h-8 text-muted-foreground/50" />
                  </div>
                  <p className="text-muted-foreground font-medium">No holdings yet</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">Start trading to build your portfolio</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'holdings' && (
            <div className="space-y-2">
              {holdings.length === 0 ? (
                <div className="text-center py-16 bg-muted/10 rounded-2xl border border-dashed border-border/50">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-muted/30 flex items-center justify-center">
                    <PieChart className="w-8 h-8 text-muted-foreground/50" />
                  </div>
                  <p className="text-muted-foreground font-medium">No holdings yet</p>
                </div>
              ) : (
                holdings.map(h => {
                  const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                  const buyPrice = parseFloat(String(h.buy_price || 0));
                  const amount = parseFloat(String(h.amount));
                  const value = amount * currentPrice;
                  const pnl = buyPrice > 0 ? ((currentPrice - buyPrice) / buyPrice) * 100 : 0;
                  const pnlUsd = (currentPrice - buyPrice) * amount;
                  
                  return (
                    <div key={h.id} className="group flex items-center justify-between p-4 rounded-xl bg-muted/20 border border-border/30 hover:border-border/60 hover:bg-muted/30 transition-all">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center font-bold text-sm text-primary">
                          {h.tokens?.symbol?.slice(0, 2)}
                        </div>
                        <div>
                          <div className="font-bold">{h.tokens?.symbol}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatNumber(amount)} @ ${formatPrice(buyPrice)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold tabular-nums">${formatNumber(value)}</div>
                        <div className={`text-xs font-semibold flex items-center gap-1 justify-end ${pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                          {pnl >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}% (${pnlUsd >= 0 ? '+' : ''}{pnlUsd.toFixed(2)})
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-2">
              {orders.length === 0 ? (
                <div className="text-center py-16 bg-muted/10 rounded-2xl border border-dashed border-border/50">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-muted/30 flex items-center justify-center">
                    <Clock className="w-8 h-8 text-muted-foreground/50" />
                  </div>
                  <p className="text-muted-foreground font-medium">No open orders</p>
                </div>
              ) : (
                orders.map(o => {
                  const amount = parseFloat(String(o.amount));
                  const filled = parseFloat(String(o.filled_amount || 0));
                  const remaining = amount - filled;
                  const fillPercent = (filled / amount) * 100;
                  const isCancelling = cancelling === o.id;
                  
                  return (
                    <div key={o.id} className="group flex items-center justify-between p-4 rounded-xl bg-muted/20 border border-border/30 hover:border-border/60 transition-all">
                      <div className="flex items-center gap-3 flex-1">
                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-xs ${
                          o.side === 'buy' 
                            ? 'bg-success/10 border border-success/20 text-success' 
                            : 'bg-danger/10 border border-danger/20 text-danger'
                        }`}>
                          {o.side === 'buy' ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-bold">{o.tokens?.symbol}</span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold uppercase ${
                              o.side === 'buy' ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'
                            }`}>
                              {o.side}
                            </span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {formatNumber(remaining)} @ ${formatPrice(parseFloat(String(o.price)))}
                          </div>
                          {filled > 0 && (
                            <div className="mt-2">
                              <div className="h-1 bg-muted rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full ${o.side === 'buy' ? 'bg-success' : 'bg-danger'}`}
                                  style={{ width: `${fillPercent}%` }}
                                />
                              </div>
                              <div className="text-[10px] text-muted-foreground mt-1">
                                {fillPercent.toFixed(0)}% filled
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => cancelOrder(o.id)}
                        disabled={isCancelling}
                        className="w-9 h-9 rounded-lg text-muted-foreground hover:text-danger hover:bg-danger/10"
                      >
                        {isCancelling ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <X className="w-4 h-4" />
                        )}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-2">
              {trades.length === 0 ? (
                <div className="text-center py-16 bg-muted/10 rounded-2xl border border-dashed border-border/50">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-muted/30 flex items-center justify-center">
                    <BarChart3 className="w-8 h-8 text-muted-foreground/50" />
                  </div>
                  <p className="text-muted-foreground font-medium">No trade history</p>
                </div>
              ) : (
                trades.map(t => {
                  const isBuy = t.buyer_id === userId;
                  return (
                    <div key={t.id} className="group flex items-center justify-between p-4 rounded-xl bg-muted/20 border border-border/30 hover:border-border/60 transition-all">
                      <div className="flex items-center gap-3">
                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                          isBuy ? 'bg-success/10 border border-success/20' : 'bg-danger/10 border border-danger/20'
                        }`}>
                          {isBuy ? <TrendingUp className="w-5 h-5 text-success" /> : <TrendingDown className="w-5 h-5 text-danger" />}
                        </div>
                        <div>
                          <div className="font-bold">{isBuy ? 'Bought' : 'Sold'} {t.tokens?.symbol}</div>
                          <div className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(t.created_at).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`font-bold tabular-nums ${isBuy ? 'text-danger' : 'text-success'}`}>
                          {isBuy ? '-' : '+'}${formatNumber(parseFloat(String(t.total)))}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {formatNumber(parseFloat(String(t.amount)))} @ ${formatPrice(parseFloat(String(t.price)))}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'pnl' && (
            <div className="space-y-6">
              {/* P/L Summary Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-success/10 to-success/5 border border-success/20 p-5">
                  <div className="absolute top-0 right-0 w-24 h-24 bg-success/10 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2" />
                  <div className="relative">
                    <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2">Realized Gains</div>
                    <div className="text-2xl md:text-3xl font-bold text-success tabular-nums">
                      +${formatNumber(Math.max(0, stats.totalPnL))}
                    </div>
                  </div>
                </div>
                <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-danger/10 to-danger/5 border border-danger/20 p-5">
                  <div className="absolute top-0 right-0 w-24 h-24 bg-danger/10 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2" />
                  <div className="relative">
                    <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2">Realized Losses</div>
                    <div className="text-2xl md:text-3xl font-bold text-danger tabular-nums">
                      -${formatNumber(Math.abs(Math.min(0, stats.totalPnL)))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Unrealized P/L */}
              <div className={`relative overflow-hidden rounded-xl p-6 text-center ${
                totalUnrealizedPnL >= 0 
                  ? 'bg-gradient-to-br from-success/10 via-success/5 to-transparent border border-success/20' 
                  : 'bg-gradient-to-br from-danger/10 via-danger/5 to-transparent border border-danger/20'
              }`}>
                <div className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2">Unrealized P/L</div>
                <div className={`text-3xl md:text-4xl font-bold tabular-nums ${totalUnrealizedPnL >= 0 ? 'text-success' : 'text-danger'}`}>
                  {totalUnrealizedPnL >= 0 ? '+' : ''}${formatNumber(Math.abs(totalUnrealizedPnL))}
                </div>
              </div>

              {/* P/L by Token */}
              {holdings.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">By Token</h3>
                  <div className="space-y-2">
                    {holdings.map(h => {
                      const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                      const buyPrice = parseFloat(String(h.buy_price || 0));
                      const amount = parseFloat(String(h.amount));
                      const pnlUsd = (currentPrice - buyPrice) * amount;
                      const pnlPercent = buyPrice > 0 ? ((currentPrice - buyPrice) / buyPrice) * 100 : 0;
                      
                      return (
                        <div key={h.id} className="flex items-center justify-between p-4 rounded-xl bg-muted/20 border border-border/30">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 flex items-center justify-center font-bold text-sm text-primary">
                              {h.tokens?.symbol?.slice(0, 2)}
                            </div>
                            <div>
                              <div className="font-bold">{h.tokens?.symbol}</div>
                              <div className="text-xs text-muted-foreground">
                                ${formatPrice(buyPrice)} → ${formatPrice(currentPrice)}
                              </div>
                            </div>
                          </div>
                          <div className={`text-right ${pnlUsd >= 0 ? 'text-success' : 'text-danger'}`}>
                            <div className="font-bold tabular-nums">{pnlUsd >= 0 ? '+' : ''}{pnlPercent.toFixed(2)}%</div>
                            <div className="text-xs font-semibold">
                              {pnlUsd >= 0 ? '+' : ''}${formatNumber(Math.abs(pnlUsd))}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
