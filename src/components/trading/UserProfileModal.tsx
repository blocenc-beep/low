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
      <DialogContent className="w-[95vw] max-w-4xl h-[90vh] max-h-[90vh] bg-card/95 backdrop-blur-xl border-border p-0 overflow-hidden flex flex-col">
        <DialogTitle className="sr-only">My Portfolio</DialogTitle>
        {/* Close button */}
        <button 
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 z-50 p-2 rounded-full bg-secondary/80 hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header - Premium Gradient with Glow */}
        <div className="relative p-6 pb-4 overflow-hidden">
          {/* Gradient Background */}
          <div className="absolute inset-0 bg-gradient-to-br from-primary/15 via-primary/5 to-transparent" />
          {/* Radial Glow Effect */}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,hsl(var(--primary)/0.2),transparent_70%)]" />
          
          <div className="relative flex items-center gap-4 mb-5">
            {/* Avatar with Glow Ring */}
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-primary/20 blur-xl scale-150" />
              <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-primary/30 to-primary/50 border-2 border-primary/50 flex items-center justify-center shadow-lg shadow-primary/20">
                <Wallet className="w-7 h-7 text-primary" />
              </div>
            </div>
            
            {/* Info */}
            <div>
              <h2 className="text-2xl font-bold">My Portfolio</h2>
              <p className="text-sm text-muted-foreground">Real-time updates</p>
            </div>
          </div>

          {/* Summary Cards - Glass Effect */}
          <div className="relative grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 p-4 shadow-lg shadow-black/5">
              <div className="text-xs text-muted-foreground mb-1">Cash Balance</div>
              <div className="text-xl font-bold text-primary tabular-nums">${formatNumber(balance)}</div>
            </div>
            <div className="rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 p-4 shadow-lg shadow-black/5">
              <div className="text-xs text-muted-foreground mb-1">Portfolio Value</div>
              <div className="text-xl font-bold tabular-nums">${formatNumber(portfolioValue)}</div>
            </div>
            <div className="rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 p-4 shadow-lg shadow-black/5">
              <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                <PieChart className="w-3 h-3" />
                Unrealized P/L
              </div>
              <div className={`text-xl font-bold tabular-nums ${totalUnrealizedPnL >= 0 ? 'text-success' : 'text-danger'}`}>
                {totalUnrealizedPnL >= 0 ? '+' : ''}${formatNumber(totalUnrealizedPnL)}
              </div>
            </div>
            <div className="rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 p-4 shadow-lg shadow-black/5">
              <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                <BarChart3 className="w-3 h-3" />
                Total Trades
              </div>
              <div className="text-xl font-bold tabular-nums">{stats.totalTrades}</div>
            </div>
          </div>
        </div>

        {/* Tabs - Pill Style */}
        <div className="flex gap-1 px-6 py-3 overflow-x-auto">
          <div className="flex bg-secondary/50 rounded-lg p-1">
            {tabs.map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-all whitespace-nowrap ${
                  activeTab === tab 
                    ? 'bg-primary text-primary-foreground shadow-sm' 
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
                }`}
              >
                {tab === 'pnl' ? 'P&L' : tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" className="h-14 flex items-center gap-3">
                  <Send className="w-5 h-5" />
                  <span>Send USD</span>
                </Button>
                <Button variant="outline" className="h-14 flex items-center gap-3">
                  <QrCode className="w-5 h-5" />
                  <span>Receive</span>
                </Button>
              </div>
              
              {holdings.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold mb-4">Top Holdings</h3>
                  <div className="space-y-3">
                    {holdings.slice(0, 5).map(h => {
                      const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                      const buyPrice = parseFloat(String(h.buy_price || 0));
                      const amount = parseFloat(String(h.amount));
                      const value = amount * currentPrice;
                      const pnl = buyPrice > 0 ? ((currentPrice - buyPrice) / buyPrice) * 100 : 0;
                      const pnlUsd = (currentPrice - buyPrice) * amount;
                      
                      return (
                        <div key={h.id} className="flex items-center justify-between p-4 rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 shadow-md hover:shadow-lg hover:border-primary/30 transition-all">
                          <div>
                            <div className="font-semibold text-lg">{h.tokens?.symbol}</div>
                            <div className="text-sm text-muted-foreground">{formatNumber(amount)} tokens</div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold">${formatNumber(value)}</div>
                            <div className={`text-sm flex items-center gap-1 justify-end ${pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                              {pnl >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                              {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}% ({pnlUsd >= 0 ? '+' : ''}${pnlUsd.toFixed(2)})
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
                  <h3 className="text-lg font-semibold mb-4">Portfolio Distribution</h3>
                  <div className="h-4 rounded-full overflow-hidden flex bg-secondary/30">
                    {holdings.map((h, i) => {
                      const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                      const value = parseFloat(String(h.amount)) * currentPrice;
                      const percent = (value / (holdingsTotal + balance)) * 100;
                      const colors = ['bg-primary', 'bg-success', 'bg-amber-500', 'bg-purple-500', 'bg-pink-500'];
                      return (
                        <div 
                          key={h.id} 
                          className={`${colors[i % colors.length]} transition-all`}
                          style={{ width: `${percent}%` }}
                          title={`${h.tokens?.symbol}: ${percent.toFixed(1)}%`}
                        />
                      );
                    })}
                    <div 
                      className="bg-muted-foreground/30"
                      style={{ width: `${(balance / (holdingsTotal + balance)) * 100}%` }}
                      title={`Cash: ${((balance / (holdingsTotal + balance)) * 100).toFixed(1)}%`}
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 mt-3 text-xs">
                    {holdings.slice(0, 5).map((h, i) => {
                      const colors = ['text-primary', 'text-success', 'text-amber-500', 'text-purple-500', 'text-pink-500'];
                      return (
                        <span key={h.id} className={`${colors[i % colors.length]} flex items-center gap-1`}>
                          <span className={`w-2 h-2 rounded-full ${colors[i % colors.length].replace('text-', 'bg-')}`} />
                          {h.tokens?.symbol}
                        </span>
                      );
                    })}
                    <span className="text-muted-foreground flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-muted-foreground/30" />
                      Cash
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'holdings' && (
            <div className="space-y-3">
              {holdings.length === 0 ? (
                <div className="text-center text-muted-foreground py-12">
                  <div className="text-4xl mb-4">📊</div>
                  <p>No holdings yet</p>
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
                    <div key={h.id} className="flex items-center justify-between p-4 rounded-xl bg-card/80 backdrop-blur-sm border border-border/60 shadow-md hover:shadow-lg hover:border-primary/30 transition-all">
                      <div>
                        <div className="font-semibold">{h.tokens?.symbol}</div>
                        <div className="text-sm text-muted-foreground">
                          {formatNumber(amount)} @ ${formatPrice(buyPrice)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold">${formatNumber(value)}</div>
                        <div className={`text-sm flex items-center gap-1 justify-end ${pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                          {pnl >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}% ({pnlUsd >= 0 ? '+' : ''}${pnlUsd.toFixed(2)})
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-3">
              {orders.length === 0 ? (
                <div className="text-center text-muted-foreground py-12">
                  <div className="text-4xl mb-4">📭</div>
                  <p>No open orders</p>
                </div>
              ) : (
                orders.map(o => {
                  const amount = parseFloat(String(o.amount));
                  const filled = parseFloat(String(o.filled_amount || 0));
                  const remaining = amount - filled;
                  const fillPercent = (filled / amount) * 100;
                  const isCancelling = cancelling === o.id;
                  
                  return (
                    <div key={o.id} className="flex items-center justify-between p-4 bg-secondary/30 rounded-xl">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-xs px-2 py-0.5 rounded ${o.side === 'buy' ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'}`}>
                            {o.side.toUpperCase()}
                          </span>
                          <span className="font-semibold">{o.tokens?.symbol}</span>
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {formatNumber(remaining)} @ ${formatPrice(parseFloat(String(o.price)))}
                        </div>
                        {filled > 0 && (
                          <div className="mt-2">
                            <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-primary rounded-full" 
                                style={{ width: `${fillPercent}%` }}
                              />
                            </div>
                            <div className="text-xs text-muted-foreground mt-1">
                              {fillPercent.toFixed(1)}% filled
                            </div>
                          </div>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => cancelOrder(o.id)}
                        disabled={isCancelling}
                        className="text-danger hover:text-danger hover:bg-danger/10"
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
            <div className="space-y-3">
              {trades.length === 0 ? (
                <div className="text-center text-muted-foreground py-12">
                  <div className="text-4xl mb-4">📈</div>
                  <p>No trade history yet</p>
                </div>
              ) : (
                trades.map(t => {
                  const isBuy = t.buyer_id === userId;
                  return (
                    <div key={t.id} className="flex items-center justify-between p-4 bg-secondary/30 rounded-xl">
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-full ${isBuy ? 'bg-success/20' : 'bg-danger/20'}`}>
                          {isBuy ? <TrendingUp className="w-4 h-4 text-success" /> : <TrendingDown className="w-4 h-4 text-danger" />}
                        </div>
                        <div>
                          <div className="font-semibold">{isBuy ? 'Bought' : 'Sold'} {t.tokens?.symbol}</div>
                          <div className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(t.created_at).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`font-semibold ${isBuy ? 'text-success' : 'text-danger'}`}>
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
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-success/10 rounded-xl p-6 text-center">
                  <div className="text-sm text-muted-foreground mb-2">Realized Gains</div>
                  <div className="text-3xl font-bold text-success">
                    +${formatNumber(Math.max(0, stats.totalPnL))}
                  </div>
                </div>
                <div className="bg-danger/10 rounded-xl p-6 text-center">
                  <div className="text-sm text-muted-foreground mb-2">Realized Losses</div>
                  <div className="text-3xl font-bold text-danger">
                    -${formatNumber(Math.abs(Math.min(0, stats.totalPnL)))}
                  </div>
                </div>
              </div>

              <div className="bg-secondary/30 rounded-xl p-6">
                <div className="text-center">
                  <div className="text-sm text-muted-foreground mb-2">Unrealized P/L</div>
                  <div className={`text-4xl font-bold ${totalUnrealizedPnL >= 0 ? 'text-success' : 'text-danger'}`}>
                    {totalUnrealizedPnL >= 0 ? '+' : ''}{formatNumber(totalUnrealizedPnL)}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="font-semibold">P/L by Token</h3>
                {holdings.map(h => {
                  const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                  const buyPrice = parseFloat(String(h.buy_price || 0));
                  const amount = parseFloat(String(h.amount));
                  const pnlUsd = (currentPrice - buyPrice) * amount;
                  const pnlPercent = buyPrice > 0 ? ((currentPrice - buyPrice) / buyPrice) * 100 : 0;
                  
                  return (
                    <div key={h.id} className="flex items-center justify-between p-4 bg-secondary/30 rounded-xl">
                      <div>
                        <div className="font-semibold">{h.tokens?.symbol}</div>
                        <div className="text-sm text-muted-foreground">
                          Entry: ${formatPrice(buyPrice)} → Current: ${formatPrice(currentPrice)}
                        </div>
                      </div>
                      <div className={`text-right font-bold ${pnlUsd >= 0 ? 'text-success' : 'text-danger'}`}>
                        {pnlUsd >= 0 ? '+' : ''}{pnlPercent.toFixed(2)}%
                        <div className="text-sm">
                          {pnlUsd >= 0 ? '+' : ''}${formatNumber(pnlUsd)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
