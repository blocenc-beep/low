import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { Wallet, TrendingUp, TrendingDown, BarChart3, Clock, X, Send, QrCode } from "lucide-react";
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
  const [activeTab, setActiveTab] = useState<'overview' | 'holdings' | 'orders' | 'history'>('overview');

  useEffect(() => {
    if (open && userId) {
      loadData();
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
      
      // Calculate stats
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

    // Load holdings
    const { data: holdingsData } = await supabase
      .from('holdings')
      .select('*, tokens(*)')
      .eq('user_id', userId);
    
    if (holdingsData) {
      setHoldings(holdingsData);
    }

    // Load open orders
    const { data: ordersData } = await supabase
      .from('orders')
      .select('*, tokens(*)')
      .eq('user_id', userId)
      .eq('status', 'open')
      .order('created_at', { ascending: false });
    
    if (ordersData) {
      setOrders(ordersData);
    }
  };

  const cancelOrder = async (orderId: string, order: any) => {
    try {
      // Refund logic
      if (order.side === 'buy') {
        const refundAmount = parseFloat(String(order.price)) * 
          (parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0)));
        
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
      } else {
        // Refund tokens for sell orders
        const refundTokens = parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0));
        
        const { data: holding } = await supabase
          .from('holdings')
          .select('*')
          .eq('user_id', userId)
          .eq('token_id', order.token_id)
          .single();
        
        if (holding) {
          await supabase
            .from('holdings')
            .update({ amount: parseFloat(String(holding.amount)) + refundTokens })
            .eq('id', holding.id);
        }
      }

      await supabase
        .from('orders')
        .update({ status: 'cancelled' })
        .eq('id', orderId);

      toast.success('Order cancelled');
      loadData();
    } catch (error) {
      toast.error('Failed to cancel order');
    }
  };

  // Calculate portfolio value
  const portfolioValue = holdings.reduce((sum, h) => {
    const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
    return sum + (parseFloat(String(h.amount)) * currentPrice);
  }, balance);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg bg-card border-border max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary" />
            My Portfolio
          </DialogTitle>
        </DialogHeader>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-3 py-2">
          <div className="bg-secondary/50 rounded-lg p-3">
            <div className="text-xs text-muted-foreground">Balance</div>
            <div className="text-xl font-bold text-primary">${formatNumber(balance)}</div>
          </div>
          <div className="bg-secondary/50 rounded-lg p-3">
            <div className="text-xs text-muted-foreground">Portfolio Value</div>
            <div className="text-xl font-bold">${formatNumber(portfolioValue)}</div>
          </div>
          <div className="bg-secondary/50 rounded-lg p-3">
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <BarChart3 className="w-3 h-3" />
              Total Trades
            </div>
            <div className="text-lg font-bold">{stats.totalTrades}</div>
          </div>
          <div className="bg-secondary/50 rounded-lg p-3">
            <div className="text-xs text-muted-foreground">Total P&L</div>
            <div className={`text-lg font-bold ${stats.totalPnL >= 0 ? 'text-success' : 'text-danger'}`}>
              {stats.totalPnL >= 0 ? '+' : ''}${formatNumber(stats.totalPnL)}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-border">
          {(['overview', 'holdings', 'orders', 'history'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-2 text-sm font-medium transition-colors ${
                activeTab === tab 
                  ? 'text-primary border-b-2 border-primary' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {activeTab === 'overview' && (
            <div className="space-y-4 py-2">
              <div className="text-sm font-medium">Quick Actions</div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="flex items-center gap-2">
                  <Send className="w-4 h-4" />
                  Send USD
                </Button>
                <Button variant="outline" className="flex items-center gap-2">
                  <QrCode className="w-4 h-4" />
                  Receive
                </Button>
              </div>
              
              {holdings.length > 0 && (
                <>
                  <div className="text-sm font-medium mt-4">Top Holdings</div>
                  {holdings.slice(0, 3).map(h => (
                    <div key={h.id} className="flex items-center justify-between p-2 bg-secondary/30 rounded">
                      <div>
                        <div className="font-medium">{h.tokens?.symbol}</div>
                        <div className="text-xs text-muted-foreground">{formatNumber(parseFloat(String(h.amount)))}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium">${formatNumber(parseFloat(String(h.amount)) * parseFloat(String(h.tokens?.current_price || 0)))}</div>
                        <div className={`text-xs ${parseFloat(String(h.tokens?.current_price)) >= parseFloat(String(h.buy_price)) ? 'text-success' : 'text-danger'}`}>
                          {((parseFloat(String(h.tokens?.current_price)) - parseFloat(String(h.buy_price))) / parseFloat(String(h.buy_price)) * 100).toFixed(2)}%
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {activeTab === 'holdings' && (
            <div className="space-y-2 py-2">
              {holdings.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">No holdings yet</div>
              ) : (
                holdings.map(h => {
                  const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                  const buyPrice = parseFloat(String(h.buy_price || 0));
                  const amount = parseFloat(String(h.amount));
                  const value = amount * currentPrice;
                  const pnl = buyPrice > 0 ? ((currentPrice - buyPrice) / buyPrice) * 100 : 0;
                  
                  return (
                    <div key={h.id} className="flex items-center justify-between p-3 bg-secondary/30 rounded-lg">
                      <div>
                        <div className="font-medium">{h.tokens?.symbol}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatNumber(amount)} @ ${formatPrice(buyPrice)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium">${formatNumber(value)}</div>
                        <div className={`text-xs flex items-center gap-1 justify-end ${pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                          {pnl >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}%
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="space-y-2 py-2">
              {orders.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">No open orders</div>
              ) : (
                orders.map(o => (
                  <div key={o.id} className="flex items-center justify-between p-3 bg-secondary/30 rounded-lg">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                          o.side === 'buy' ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'
                        }`}>
                          {o.side.toUpperCase()}
                        </span>
                        <span className="font-medium">{o.tokens?.symbol}</span>
                      </div>
                      <div className="text-xs text-muted-foreground mt-1">
                        {formatNumber(parseFloat(String(o.amount)))} @ ${formatPrice(parseFloat(String(o.price)))}
                      </div>
                    </div>
                    <Button 
                      variant="ghost" 
                      size="sm"
                      onClick={() => cancelOrder(o.id, o)}
                      className="text-danger hover:text-danger hover:bg-danger/10"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-2 py-2">
              {trades.length === 0 ? (
                <div className="text-center text-muted-foreground py-8">No trade history</div>
              ) : (
                trades.slice(0, 20).map(t => {
                  const isBuy = t.buyer_id === userId;
                  return (
                    <div key={t.id} className="flex items-center justify-between p-2 bg-secondary/30 rounded">
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                          isBuy ? 'bg-success/20 text-success' : 'bg-danger/20 text-danger'
                        }`}>
                          {isBuy ? 'BUY' : 'SELL'}
                        </span>
                        <div>
                          <div className="text-sm font-medium">{t.tokens?.symbol}</div>
                          <div className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(t.created_at).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm">{formatNumber(parseFloat(String(t.amount)))}</div>
                        <div className="text-xs text-muted-foreground">${formatNumber(parseFloat(String(t.total)))}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
