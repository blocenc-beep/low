import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TradingChart } from "@/components/trading/TradingChart";
import { OrderBook } from "@/components/trading/OrderBook";
import { TradePanel } from "@/components/trading/TradePanel";
import { TokenSelector } from "@/components/trading/TokenSelector";
import { TokenInfo } from "@/components/trading/TokenInfo";
import { TrendingUp, TrendingDown, Wallet, Send, LogOut, BarChart3, Clock, ListOrdered, History, Home, Gift, X, Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPrice, formatNumber } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { TokenListItem, ProcessedHolding, AuthSession, TokenRealtimePayload } from "@/types/trading";

interface DesktopTradingLayoutProps {
  selectedToken: TokenListItem | null;
  onSelectToken: (token: TokenListItem | null) => void;
  userId: string;
  balance: number;
  holding: ProcessedHolding | null;
  session: AuthSession | null;
  profitLoss: { amount: number; percent: number } | null;
  onLogout: () => void;
  onProfileOpen: () => void;
  onSendMoneyOpen: () => void;
  onCreateTokenOpen: () => void;
  onUserOrdersOpen: () => void;
  onNavigateAuth: () => void;
  onBankingClick?: (section: "savings" | "credit") => void;
  onWalletClick?: () => void;
  onEarnClick?: () => void;
  onHomeClick?: () => void;
  onDepositClick?: () => void;
  onWithdrawClick?: () => void;
}

export const DesktopTradingLayout = ({
  selectedToken,
  onSelectToken,
  userId,
  balance,
  holding,
  session,
  profitLoss,
  onLogout,
  onProfileOpen,
  onSendMoneyOpen,
  onCreateTokenOpen,
  onUserOrdersOpen,
  onNavigateAuth,
  onBankingClick,
  onWalletClick,
  onEarnClick,
  onDepositClick,
  onWithdrawClick,
  onHomeClick,
}: DesktopTradingLayoutProps) => {
  const [tokens, setTokens] = useState<TokenListItem[]>([]);
  const [activeBottomTab, setActiveBottomTab] = useState("orders");
  const [isMarketsOpen, setIsMarketsOpen] = useState(false);
  const [userOrders, setUserOrders] = useState<any[]>([]);
  const [tradeHistory, setTradeHistory] = useState<any[]>([]);

  // Fetch user's open orders (including partial)
  useEffect(() => {
    if (!userId) {
      setUserOrders([]);
      return;
    }

    const loadOrders = async () => {
      const { data } = await supabase
        .from('orders')
        .select('*, tokens(symbol)')
        .eq('user_id', userId)
        .in('status', ['open', 'partial'])
        .order('created_at', { ascending: false });
      
      if (data) setUserOrders(data);
    };

    loadOrders();

    // Subscribe to order changes
    const channel = supabase
      .channel(`desktop-user-orders-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'orders',
        filter: `user_id=eq.${userId}`,
      }, () => {
        loadOrders();
      })
      .subscribe();

    // Also listen for trade-completed event
    const handleTradeComplete = () => loadOrders();
    window.addEventListener('trade-completed', handleTradeComplete);

    return () => {
      channel.unsubscribe();
      window.removeEventListener('trade-completed', handleTradeComplete);
    };
  }, [userId]);

  // Fetch user's trade history
  useEffect(() => {
    if (!userId) {
      setTradeHistory([]);
      return;
    }

    const loadHistory = async () => {
      const { data } = await supabase
        .from('trades')
        .select('*, tokens(symbol)')
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .limit(50);
      
      if (data) setTradeHistory(data);
    };

    loadHistory();
  }, [userId]);

  // Cancel order handler with proper refund
  const handleCancelOrder = async (orderId: number) => {
    // First get the order details
    const { data: order, error: fetchError } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    if (fetchError || !order) {
      console.error('Order not found');
      return;
    }

    if (order.status === 'filled' || order.status === 'cancelled') {
      return;
    }

    // Cancel order first
    const { error } = await supabase
      .from('orders')
      .update({ status: 'cancelled' })
      .eq('id', orderId)
      .eq('status', order.status);

    if (error) return;

    // Calculate refund
    const price = parseFloat(String(order.price || 0));
    const amount = parseFloat(String(order.amount || 0));
    const filledAmount = parseFloat(String(order.filled_amount || 0));
    const remainingAmount = amount - filledAmount;

    if (remainingAmount <= 0) return;

    if (order.side === 'buy') {
      // Refund USD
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
    } else {
      // Refund tokens
      const { data: holding } = await supabase
        .from('holdings')
        .select('*')
        .eq('user_id', userId)
        .eq('token_id', order.token_id)
        .maybeSingle();

      if (holding) {
        await supabase
          .from('holdings')
          .update({
            amount: parseFloat(String(holding.amount)) + remainingAmount,
          })
          .eq('user_id', userId)
          .eq('token_id', order.token_id);
      } else {
        await supabase
          .from('holdings')
          .insert({
            user_id: userId,
            token_id: order.token_id,
            amount: remainingAmount,
            buy_price: price,
          });
      }
    }

    // Dispatch event to refresh data
    window.dispatchEvent(new CustomEvent('trade-completed'));
  };

  // Fetch tokens for ticker
  useEffect(() => {
    const loadTokens = async () => {
      const { data } = await supabase
        .from("tokens")
        .select("id, symbol, name, current_price, price_change_24h, volume_24h, high_24h, low_24h, market_cap, created_at")
        .order("volume_24h", { ascending: false })
        .limit(10);
      if (data) setTokens(data as TokenListItem[]);
    };
    loadTokens();

    // Realtime subscription for token updates
    const channel = supabase
      .channel('desktop-tokens-ticker')
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'tokens',
      }, (payload) => {
        const newData = payload.new as TokenListItem;
        setTokens(prev => prev.map(t => 
          t.id === newData.id ? { ...t, ...newData } : t
        ));
      })
      .subscribe();

    return () => { channel.unsubscribe(); };
  }, []);

  const stats24h = selectedToken ? {
    change: Number(selectedToken.price_change_24h || 0),
    high: Number(selectedToken.high_24h || selectedToken.current_price || 0),
    low: Number(selectedToken.low_24h || selectedToken.current_price || 0),
    volume: Number(selectedToken.volume_24h || 0),
  } : { change: 0, high: 0, low: 0, volume: 0 };

  return (
    <div className="h-screen flex flex-col bg-background text-foreground overflow-hidden">
      {/* Top Header */}
      <header className="h-12 border-b border-border px-4 flex items-center justify-between shrink-0 bg-card">
        <div className="flex items-center gap-6">
          <h1 className="text-lg font-bold text-primary">Nexus</h1>
          <nav className="flex items-center gap-1 text-sm">
            <Button variant="ghost" size="sm" className="text-muted-foreground gap-1.5" onClick={onHomeClick}>
              <Home className="h-3.5 w-3.5" />
              Home
            </Button>
            <Button variant="ghost" size="sm" className="text-foreground font-medium">Exchange</Button>
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setIsMarketsOpen(true)}>Markets</Button>
            <Button variant="ghost" size="sm" className="text-muted-foreground gap-1.5" onClick={onWalletClick}>
              <Wallet className="h-3.5 w-3.5" />
              Wallet
            </Button>
            <Button variant="ghost" size="sm" className="text-muted-foreground gap-1.5" onClick={onEarnClick}>
              <Gift className="h-3.5 w-3.5" />
              Earn
            </Button>
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onBankingClick?.("savings")}>Banking</Button>
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onBankingClick?.("credit")}>Loan</Button>
            <Button variant="ghost" size="sm" className="text-muted-foreground gap-1.5" onClick={onDepositClick}>
              <Download className="h-3.5 w-3.5" />
              Deposit
            </Button>
            <Button variant="ghost" size="sm" className="text-muted-foreground gap-1.5" onClick={onWithdrawClick}>
              <Upload className="h-3.5 w-3.5" />
              Withdraw
            </Button>
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={onCreateTokenOpen}>Create Token</Button>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          {session ? (
            <>
              <Button variant="outline" size="sm" onClick={onSendMoneyOpen} className="gap-1.5 h-8">
                <Send className="h-3.5 w-3.5" />
                Send
              </Button>
              <div 
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary/50 hover:bg-secondary cursor-pointer transition-colors"
                onClick={onProfileOpen}
              >
                <Wallet className="w-4 h-4 text-primary" />
                <span className="font-semibold text-sm">${formatNumber(balance)}</span>
              </div>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onLogout}>
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={onNavigateAuth}>Log In</Button>
              <Button variant="default" size="sm" onClick={onNavigateAuth}>Sign Up</Button>
            </div>
          )}
        </div>
      </header>

      {/* Token Info Bar */}
      <div className="h-14 border-b border-border px-4 flex items-center gap-6 bg-card/50 shrink-0">
        <TokenSelector selectedToken={selectedToken} onSelectToken={onSelectToken} userId={userId} externalOpen={isMarketsOpen} onOpenChange={setIsMarketsOpen} />
        
        {selectedToken && (
          <>
            <div className="flex flex-col">
              <span className={`text-xl font-bold tabular-nums ${stats24h.change >= 0 ? 'text-success' : 'text-danger'}`}>
                ${formatPrice(Number(selectedToken.current_price || 0))}
              </span>
              <span className={`text-xs tabular-nums ${stats24h.change >= 0 ? 'text-success' : 'text-danger'}`}>
                {stats24h.change >= 0 ? '+' : ''}{stats24h.change.toFixed(2)}%
              </span>
            </div>
            
            <div className="h-8 w-px bg-border" />
            
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground uppercase">24h High</span>
              <span className="text-sm font-medium tabular-nums">${formatPrice(stats24h.high)}</span>
            </div>
            
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground uppercase">24h Low</span>
              <span className="text-sm font-medium tabular-nums">${formatPrice(stats24h.low)}</span>
            </div>
            
            <div className="flex flex-col">
              <span className="text-[10px] text-muted-foreground uppercase">24h Volume (USDT)</span>
              <span className="text-sm font-medium tabular-nums">${formatNumber(stats24h.volume)}</span>
            </div>
          </>
        )}

        {/* Spacer */}
        <div className="flex-1" />

        {/* P&L Display */}
        {holding && selectedToken && profitLoss && (
          <div className={`text-sm font-medium px-3 py-1 rounded ${profitLoss.amount >= 0 ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}>
            {profitLoss.amount >= 0 ? '+' : ''}{profitLoss.percent.toFixed(2)}% (${Math.abs(profitLoss.amount).toFixed(2)})
          </div>
        )}
      </div>

      {/* Token Ticker Bar */}
      <div className="h-8 border-b border-border bg-card/30 shrink-0 overflow-x-auto scrollbar-hide">
        <div className="flex items-center h-full px-2 gap-4 min-w-max">
            {tokens.map((t) => {
              const price = Number(t.current_price || 0);
              const change = Number(t.price_change_24h || 0);
              const isPositive = change >= 0;
              
              return (
                <button
                  key={t.id}
                  onClick={() => onSelectToken(t)}
                  className={`flex items-center gap-2 px-2 py-0.5 rounded hover:bg-secondary/50 transition-colors whitespace-nowrap ${
                    selectedToken?.id === t.id ? 'bg-secondary' : ''
                  }`}
                >
                  <span className="text-xs font-medium">{t.symbol}/USDT</span>
                  <span className={`text-xs tabular-nums ${isPositive ? 'text-success' : 'text-danger'}`}>
                    ${formatPrice(price)}
                  </span>
                  <span className={`text-[10px] tabular-nums ${isPositive ? 'text-success' : 'text-danger'}`}>
                    {isPositive ? '+' : ''}{change.toFixed(2)}%
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {/* Main Trading Area - 3 Column Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Chart */}
        <div className="flex-1 flex flex-col border-r border-border min-w-0">
          <div className="flex-1 relative">
            <TradingChart token={selectedToken} userId={userId} />
            <TokenInfo 
              token={selectedToken} 
              holding={holding} 
              isOwner={selectedToken?.creator_id === userId} 
            />
          </div>
          
          {/* Bottom Tabs */}
          <div className="h-48 border-t border-border flex flex-col">
            <div className="h-9 border-b border-border flex items-center px-2 gap-1 shrink-0 bg-card/30">
              {[
                { id: 'orders', label: 'Open Orders', icon: ListOrdered },
                { id: 'history', label: 'Trade History', icon: History },
                { id: 'assets', label: 'Assets', icon: Wallet },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveBottomTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                    activeBottomTab === tab.id 
                      ? 'bg-primary/10 text-primary' 
                      : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'
                  }`}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-auto">
              {activeBottomTab === 'orders' && (
                !session ? (
                  <div className="text-xs text-muted-foreground text-center py-8">
                    Log in to view orders
                  </div>
                ) : userOrders.length === 0 ? (
                  <div className="text-xs text-muted-foreground text-center py-8">
                    No open orders
                  </div>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-card/90 backdrop-blur">
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="text-left py-2 px-2 font-medium">Pair</th>
                        <th className="text-left py-2 px-2 font-medium">Type</th>
                        <th className="text-left py-2 px-2 font-medium">Side</th>
                        <th className="text-right py-2 px-2 font-medium">Price</th>
                        <th className="text-right py-2 px-2 font-medium">Amount</th>
                        <th className="text-right py-2 px-2 font-medium">Total</th>
                        <th className="text-center py-2 px-2 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {userOrders.map((order) => (
                        <tr key={order.id} className="border-b border-border/50 hover:bg-secondary/30">
                          <td className="py-2 px-2 font-medium">{order.tokens?.symbol || 'N/A'}/USDT</td>
                          <td className="py-2 px-2 text-muted-foreground capitalize">{order.order_type}</td>
                          <td className={`py-2 px-2 font-medium ${order.side === 'buy' ? 'text-success' : 'text-danger'}`}>
                            {order.side.toUpperCase()}
                          </td>
                          <td className="py-2 px-2 text-right font-mono">{formatPrice(order.price || 0)}</td>
                          <td className="py-2 px-2 text-right font-mono">{formatNumber(order.amount)}</td>
                          <td className="py-2 px-2 text-right font-mono">${formatNumber((order.price || 0) * order.amount)}</td>
                          <td className="py-2 px-2 text-center">
                            <button
                              onClick={() => handleCancelOrder(order.id)}
                              className="p-1 rounded hover:bg-danger/20 text-danger transition-colors"
                              title="Cancel Order"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}
              {activeBottomTab === 'history' && (
                !session ? (
                  <div className="text-xs text-muted-foreground text-center py-8">
                    Log in to view history
                  </div>
                ) : tradeHistory.length === 0 ? (
                  <div className="text-xs text-muted-foreground text-center py-8">
                    No trade history
                  </div>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-card/90 backdrop-blur">
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="text-left py-2 px-2 font-medium">Time</th>
                        <th className="text-left py-2 px-2 font-medium">Pair</th>
                        <th className="text-left py-2 px-2 font-medium">Side</th>
                        <th className="text-right py-2 px-2 font-medium">Price</th>
                        <th className="text-right py-2 px-2 font-medium">Amount</th>
                        <th className="text-right py-2 px-2 font-medium">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tradeHistory.map((trade) => {
                        const isBuyer = trade.buyer_id === userId;
                        return (
                          <tr key={trade.id} className="border-b border-border/50 hover:bg-secondary/30">
                            <td className="py-2 px-2 text-muted-foreground">
                              {new Date(trade.created_at).toLocaleString('en-US', { 
                                month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' 
                              })}
                            </td>
                            <td className="py-2 px-2 font-medium">{trade.tokens?.symbol || 'N/A'}/USDT</td>
                            <td className={`py-2 px-2 font-medium ${isBuyer ? 'text-success' : 'text-danger'}`}>
                              {isBuyer ? 'BUY' : 'SELL'}
                            </td>
                            <td className="py-2 px-2 text-right font-mono">{formatPrice(trade.price)}</td>
                            <td className="py-2 px-2 text-right font-mono">{formatNumber(trade.amount)}</td>
                            <td className="py-2 px-2 text-right font-mono">${formatNumber(trade.total)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )
              )}
              {activeBottomTab === 'assets' && (
                <div className="text-xs text-muted-foreground text-center py-8">
                  {session ? `Balance: $${formatNumber(balance)}` : 'Log in to view assets'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Middle: Order Book */}
        <div className="w-[280px] border-r border-border flex flex-col shrink-0">
          <div className="h-9 border-b border-border flex items-center justify-between px-3 bg-card/30">
            <span className="text-xs font-medium">Order Book</span>
            <div className="flex items-center gap-1">
              <button className="p-1 rounded hover:bg-secondary">
                <BarChart3 className="w-3.5 h-3.5 text-muted-foreground" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-hidden">
            <OrderBook token={selectedToken} userId={userId} />
          </div>
        </div>

        {/* Right: Trade Panel */}
        <div className="w-[340px] flex flex-col shrink-0 border-l border-border">
          <div className="h-9 border-b border-border flex items-center px-3 bg-card/50">
            <span className="text-sm font-bold">Spot Trading</span>
          </div>
          <div className="flex-1 overflow-auto">
            <TradePanel 
              token={selectedToken} 
              userId={userId} 
              balance={balance} 
              holding={holding}
              onDepositClick={onDepositClick}
              onWithdrawClick={onWithdrawClick}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
