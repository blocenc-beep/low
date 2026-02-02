import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Eye, EyeOff, ChevronDown, Download, Upload, Gift, RefreshCw, SlidersHorizontal, X } from "lucide-react";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DepositPage } from "./DepositPage";
import { WithdrawPage } from "./WithdrawPage";
import { GiftPage } from "./GiftPage";
import { ConvertPage } from "./ConvertPage";
import { AdminRequestsPanel } from "./AdminRequestsPanel";

interface WalletPageProps {
  userId: string;
  userEmail?: string;
  balance: number;
  onTabChange: (tab: string) => void;
}

export const WalletPage = ({
  userId,
  userEmail,
  balance,
  onTabChange
}: WalletPageProps) => {
  const [showBalance, setShowBalance] = useState(true);
  const [holdings, setHoldings] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [totalAssetsUSD, setTotalAssetsUSD] = useState(0);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState("overview");
  
  // Page visibility states
  const [activePage, setActivePage] = useState<"none" | "deposit" | "withdraw" | "gift" | "convert" | "admin">("none");
  const loadData = async () => {
    const { data: holdingsData } = await supabase
      .from("holdings")
      .select("*, tokens(*)")
      .eq("user_id", userId)
      .gt("amount", 0);
    if (holdingsData) {
      setHoldings(holdingsData);
    }
    
    const { data: ordersData } = await supabase
      .from('orders')
      .select('*, tokens(*)')
      .eq('user_id', userId)
      .in('status', ['open', 'partial'])
      .order('created_at', { ascending: false });
    if (ordersData) {
      setOrders(ordersData);
    }
  };

  useEffect(() => {
    if (userId) {
      loadData();

      // Real-time subscription for holdings
      const holdingsChannel = supabase
        .channel(`desktop-wallet-holdings-${userId}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'holdings',
          filter: `user_id=eq.${userId}`
        }, () => {
          loadData();
        })
        .subscribe();

      // Real-time subscription for orders
      const ordersChannel = supabase
        .channel(`desktop-wallet-orders-${userId}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `user_id=eq.${userId}`
        }, () => {
          loadData();
        })
        .subscribe();

      // Listen for trade-completed events
      const handleTradeCompleted = () => {
        loadData();
      };
      window.addEventListener('trade-completed', handleTradeCompleted);

      return () => {
        holdingsChannel.unsubscribe();
        ordersChannel.unsubscribe();
        window.removeEventListener('trade-completed', handleTradeCompleted);
      };
    }
  }, [userId]);

  // Calculate total P&L
  const { totalPnL, totalPnLPercent, calcHoldingsValue } = (() => {
    let holdingsVal = 0;
    let totalCost = 0;
    let totalCurrentValue = 0;
    
    holdings.forEach(h => {
      const currentPrice = parseFloat(h.tokens?.current_price || 0);
      const buyPrice = parseFloat(h.buy_price || currentPrice);
      const amount = h.amount;
      
      holdingsVal += amount * currentPrice;
      totalCost += amount * buyPrice;
      totalCurrentValue += amount * currentPrice;
    });
    
    const pnl = totalCurrentValue - totalCost;
    const pnlPercent = totalCost > 0 ? (pnl / totalCost) * 100 : 0;
    
    return {
      totalPnL: pnl,
      totalPnLPercent: pnlPercent,
      calcHoldingsValue: holdingsVal
    };
  })();

  useEffect(() => {
    setTotalAssetsUSD(balance + calcHoldingsValue);
  }, [balance, calcHoldingsValue]);
  const cancelOrder = async (orderId: number) => {
    // Find the order we're cancelling to calculate refund
    const orderToCancel = orders.find(o => o.id === orderId);
    if (!orderToCancel) {
      toast.error("Order not found");
      return;
    }

    // INSTANT UI UPDATE: Remove order from list immediately
    setOrders(prev => prev.filter(o => o.id !== orderId));
    setCancelling(orderId);

    try {
      const {
        data: freshOrder,
        error: fetchError
      } = await supabase.from('orders').select('*').eq('id', orderId).maybeSingle();
      
      if (fetchError || !freshOrder) {
        toast.error("Order not found in database");
        // Restore order if DB fetch failed
        setOrders(prev => [...prev, orderToCancel].sort((a, b) => 
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        ));
        setCancelling(null);
        return;
      }

      if (freshOrder.status === 'cancelled' || freshOrder.status === 'filled') {
        toast.info("Order already processed");
        setCancelling(null);
        return;
      }

      const price = parseFloat(String(freshOrder.price || 0));
      const amount = parseFloat(String(freshOrder.amount || 0));
      const filledAmount = parseFloat(String(freshOrder.filled_amount || 0));
      const remainingAmount = amount - filledAmount;

      const { error: updateError } = await supabase
        .from('orders')
        .update({ status: 'cancelled' })
        .eq('id', orderId)
        .eq('status', freshOrder.status);

      if (updateError) {
        toast.error("Failed to cancel order");
        // Restore order on failure
        setOrders(prev => [...prev, orderToCancel].sort((a, b) => 
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        ));
        setCancelling(null);
        return;
      }

      // Handle refund based on order side
      if (freshOrder.side === 'buy') {
        const refundAmount = price * remainingAmount;
        const { data: profile } = await supabase
          .from('profiles')
          .select('balance')
          .eq('id', userId)
          .maybeSingle();
          
        if (profile) {
          await supabase
            .from('profiles')
            .update({ balance: parseFloat(String(profile.balance)) + refundAmount })
            .eq('id', userId);
        }
        toast.success(`$${refundAmount.toFixed(2)} refunded to balance`);
      } else {
        // Sell order - return tokens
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
        }
        toast.success(`${remainingAmount.toFixed(4)} tokens returned`);
      }

      // Reload holdings data (balance updates via realtime subscription from parent)
      const { data: holdingsData } = await supabase
        .from("holdings")
        .select("*, tokens(*)")
        .eq("user_id", userId)
        .gt("amount", 0);
      if (holdingsData) {
        setHoldings(holdingsData);
      }
      
    } catch (error) {
      toast.error('Failed to cancel order');
      // Restore order on error
      setOrders(prev => [...prev, orderToCancel].sort((a, b) => 
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ));
    }
    setCancelling(null);
  };
  const btcEquivalent = totalAssetsUSD / 100000;
  const holdingsValue = holdings.reduce((sum, h) => sum + parseFloat(String(h.amount)) * parseFloat(String(h.tokens?.current_price || 0)), 0);

  // State for 24h P/L with realtime updates
  const [pnl24h, setPnl24h] = useState(0);
  const [nextResetTime, setNextResetTime] = useState<Date | null>(null);

  // Calculate UNREALIZED P/L from current holdings only (correct way)
  const calculateUnrealizedPnL = useCallback(() => {
    if (!holdings || holdings.length === 0) {
      setPnl24h(0);
      return;
    }

    // Unrealized P/L = (Current Price - Buy Price) × Amount for all holdings
    const unrealizedPnL = holdings.reduce((sum, h) => {
      const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
      const buyPrice = parseFloat(String(h.buy_price || 0));
      const amount = parseFloat(String(h.amount || 0));
      
      if (buyPrice <= 0 || amount <= 0) return sum;
      
      return sum + (currentPrice - buyPrice) * amount;
    }, 0);

    setPnl24h(unrealizedPnL);
  }, [holdings]);

  // Calculate next reset time (00:00 UTC daily)
  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now);
    nextMidnight.setUTCHours(24, 0, 0, 0); // Next 00:00 UTC
    setNextResetTime(nextMidnight);

    // Auto-reset at midnight UTC
    const msUntilMidnight = nextMidnight.getTime() - now.getTime();
    const resetTimeout = setTimeout(() => {
      // Trigger recalculation at midnight
      calculateUnrealizedPnL();
      // Set next reset time
      const newMidnight = new Date();
      newMidnight.setUTCHours(24, 0, 0, 0);
      setNextResetTime(newMidnight);
    }, msUntilMidnight);

    return () => clearTimeout(resetTimeout);
  }, [calculateUnrealizedPnL]);

  // Initial calculation and realtime subscription
  useEffect(() => {
    calculateUnrealizedPnL();

    // Subscribe to token price changes for realtime P/L updates
    const tokensChannel = supabase
      .channel('wallet-pnl-prices')
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'tokens',
      }, () => {
        calculateUnrealizedPnL();
      })
      .subscribe();

    return () => {
      tokensChannel.unsubscribe();
    };
  }, [calculateUnrealizedPnL]);

  // Recalculate when holdings change
  useEffect(() => {
    calculateUnrealizedPnL();
  }, [holdings, calculateUnrealizedPnL]);

  // For display - use unrealized P/L
  const totalUnrealizedPnL = pnl24h;
  const actionButtons = [{
    id: "deposit",
    label: "Deposit",
    icon: Download
  }, {
    id: "withdraw",
    label: "Withdraw",
    icon: Upload
  }, {
    id: "gift",
    label: "Gift",
    icon: Gift
  }, {
    id: "convert",
    label: "Convert",
    icon: RefreshCw
  }];

  const handleSuccess = () => {
    window.dispatchEvent(new CustomEvent("trade-completed", { detail: { userId } }));
  };

  // Render full-screen pages when active
  if (activePage === "deposit") {
    return <DepositPage userId={userId} onClose={() => setActivePage("none")} onSuccess={handleSuccess} />;
  }
  if (activePage === "withdraw") {
    return <WithdrawPage userId={userId} balance={balance} onClose={() => setActivePage("none")} onSuccess={handleSuccess} />;
  }
  if (activePage === "gift") {
    return <GiftPage userId={userId} userEmail={userEmail} balance={balance} onClose={() => setActivePage("none")} onSuccess={handleSuccess} />;
  }
  if (activePage === "convert") {
    return <ConvertPage userId={userId} balance={balance} onClose={() => setActivePage("none")} onSuccess={handleSuccess} />;
  }
  if (activePage === "admin") {
    return <AdminRequestsPanel onClose={() => setActivePage("none")} />;
  }

  return <ScrollArea className="h-full bg-background">
      <div className="pb-24 px-4">
        {/* Header */}
        <div className="pt-5 pb-3">
          <h1 className="text-xl font-semibold text-foreground">My Assets</h1>
        </div>

        {/* Total Assets Card */}
        <div className="bg-card rounded-2xl p-5 border border-border">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-sm text-muted-foreground">Total Assets</span>
            <button onClick={() => setShowBalance(!showBalance)}>
              {showBalance ? <Eye className="w-4 h-4 text-muted-foreground" /> : <EyeOff className="w-4 h-4 text-muted-foreground" />}
            </button>
          </div>
          
          <div className="flex items-baseline gap-3 mb-2">
            <span className="text-4xl font-bold text-foreground">
              {showBalance ? formatNumber(totalAssetsUSD, 2) : "****"}
            </span>
            <button className="flex items-center gap-1 text-base text-muted-foreground">
              <span>USD</span>
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
          
          <div className="text-sm text-muted-foreground">
            ≈ {showBalance ? btcEquivalent.toFixed(8) : "********"} BTC
          </div>
        </div>

        {/* Cash Balance & Unrealized P/L Cards */}
        <div className="grid grid-cols-2 gap-3 mt-4">
          <div className="bg-card rounded-xl p-4 border border-border">
            <div className="text-xs text-muted-foreground mb-2">Cash Balance</div>
            <div className="text-xl font-bold text-primary">
              {showBalance ? `$${formatNumber(balance, 2)}` : "****"}
            </div>
          </div>
          <div className="bg-card rounded-xl p-4 border border-border">
            <div className="text-xs text-muted-foreground mb-2">Unrealized P&L</div>
            <div className={`text-xl font-bold ${totalPnL >= 0 ? 'text-success' : 'text-danger'}`}>
              {showBalance ? `${totalPnL >= 0 ? '+' : ''}$${formatNumber(Math.abs(totalPnL), 2)}` : "****"}
            </div>
            <div className={`text-xs ${totalPnLPercent >= 0 ? 'text-success' : 'text-danger'}`}>
              {showBalance ? `${totalPnLPercent >= 0 ? '+' : ''}${formatNumber(totalPnLPercent, 2)}%` : "****"}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-4 gap-4 mt-5">
          {actionButtons.map(action => {
            const Icon = action.icon;
            const handleClick = () => {
              if (action.id === "deposit") setActivePage("deposit");
              else if (action.id === "withdraw") setActivePage("withdraw");
              else if (action.id === "gift") setActivePage("gift");
              else if (action.id === "convert") setActivePage("convert");
            };
            return (
              <button key={action.id} onClick={handleClick} className="flex flex-col items-center gap-2.5 py-3">
                <div className="w-14 h-14 rounded-xl bg-card border border-border flex items-center justify-center">
                  <Icon className="w-6 h-6 text-foreground" />
                </div>
                <span className="text-xs text-muted-foreground font-medium">{action.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tabs */}
        <div className="mt-4">
          <div className="flex items-center justify-between border-b border-border">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <div className="flex items-center justify-between">
                <TabsList className="bg-transparent p-0 h-auto gap-4">
                  <TabsTrigger value="overview" className="bg-transparent px-0 pb-3 pt-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-muted-foreground">
                    Overview
                  </TabsTrigger>
                  <TabsTrigger value="holdings" className="bg-transparent px-0 pb-3 pt-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-muted-foreground">
                    Holdings
                  </TabsTrigger>
                  <TabsTrigger value="orders" className="bg-transparent px-0 pb-3 pt-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-muted-foreground">
                    Orders
                  </TabsTrigger>
                  <TabsTrigger value="history" className="bg-transparent px-0 pb-3 pt-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-muted-foreground">
                    History
                  </TabsTrigger>
                </TabsList>
                <button className="p-2 text-muted-foreground">
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
              </div>

              {/* Overview Tab */}
              <TabsContent value="overview" className="mt-4">
                {holdings.length === 0 && orders.length === 0 ? <div className="text-center py-12 text-muted-foreground">
                    No holdings yet
                  </div> : <div className="space-y-4">
                    {/* Holdings Summary */}
                    {holdings.length > 0 && <div className="space-y-2">
                        {holdings.slice(0, 3).map(h => {
                    const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                    const amount = parseFloat(String(h.amount));
                    const value = amount * currentPrice;
                    return <div key={h.id} className="flex items-center justify-between py-3 px-3 bg-card rounded-xl border border-border">
                              <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center text-sm font-bold text-primary">
                                  {h.tokens?.symbol?.charAt(0) || "?"}
                                </div>
                                <div>
                                  <span className="text-sm font-medium text-foreground">{h.tokens?.symbol}</span>
                                  <p className="text-xs text-muted-foreground">
                                    {showBalance ? formatNumber(amount, 4) : "****"} tokens
                                  </p>
                                </div>
                              </div>
                              <div className="text-right">
                                <span className="text-sm font-medium text-foreground">
                                  {showBalance ? `$${formatNumber(value, 2)}` : "****"}
                                </span>
                              </div>
                            </div>;
                  })}
                      </div>}
                  </div>}
              </TabsContent>

              {/* Holdings Tab */}
              <TabsContent value="holdings" className="mt-4">
                {holdings.length === 0 ? <div className="text-center py-12 text-muted-foreground">
                    No holdings yet
                  </div> : <div className="space-y-2">
                    {holdings.map(h => {
                  const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                  const buyPrice = parseFloat(String(h.buy_price || 0));
                  const amount = parseFloat(String(h.amount));
                  const value = amount * currentPrice;
                  const pnl = buyPrice > 0 ? (currentPrice - buyPrice) / buyPrice * 100 : 0;
                  const isPositive = pnl >= 0;
                  return <div key={h.id} className="flex items-center justify-between py-3 px-3 bg-card rounded-xl border border-border">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center text-sm font-bold text-primary">
                              {h.tokens?.symbol?.charAt(0) || "?"}
                            </div>
                            <div>
                              <span className="text-sm font-medium text-foreground">{h.tokens?.symbol}</span>
                              <p className="text-xs text-muted-foreground">
                                {showBalance ? formatNumber(amount, 4) : "****"} tokens
                                {buyPrice > 0 && (
                                  <span className="ml-1.5 text-muted-foreground/70">
                                    @ ${formatNumber(buyPrice, buyPrice < 1 ? 4 : 2)}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="text-sm font-medium text-foreground">
                              {showBalance ? `$${formatNumber(value, 2)}` : "****"}
                            </span>
                            <p className={`text-xs ${isPositive ? "text-primary" : "text-destructive"}`}>
                              {isPositive ? "+" : ""}{pnl.toFixed(2)}%
                            </p>
                          </div>
                        </div>;
                })}
                  </div>}
              </TabsContent>

              {/* Orders Tab */}
              <TabsContent value="orders" className="mt-4">
                {orders.length === 0 ? <div className="text-center py-12 text-muted-foreground">
                    No open orders
                  </div> : <div className="space-y-2">
                    {orders.map(order => {
                  const price = parseFloat(String(order.price || 0));
                  const amount = parseFloat(String(order.amount || 0));
                  const filled = parseFloat(String(order.filled_amount || 0));
                  const total = price * amount;
                  const isBuy = order.side === 'buy';
                  return <div key={order.id} className="flex items-center justify-between py-3 px-3 bg-card rounded-xl border border-border">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold ${isBuy ? "bg-primary/20 text-primary" : "bg-destructive/20 text-destructive"}`}>
                              {isBuy ? "B" : "S"}
                            </div>
                            <div>
                              <div className="text-sm font-medium text-foreground">
                                {order.tokens?.symbol}
                                <span className={`ml-2 text-xs ${isBuy ? "text-primary" : "text-destructive"}`}>
                                  {isBuy ? "BUY" : "SELL"}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {formatNumber(amount, 4)} @ ${formatPrice(price)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <span className="text-sm font-medium text-foreground">${formatNumber(total, 2)}</span>
                              <p className="text-xs text-muted-foreground">
                                {(filled / amount * 100).toFixed(0)}% filled
                              </p>
                            </div>
                            <button onClick={() => cancelOrder(order.id)} disabled={cancelling === order.id} className="p-2 rounded-lg bg-destructive/20 text-destructive hover:bg-destructive/30 disabled:opacity-50">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>;
                })}
                  </div>}
              </TabsContent>

              {/* History Tab */}
              <TabsContent value="history" className="mt-4">
                <div className="text-center py-12 text-muted-foreground">
                  No trade history
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </div>

        {/* Chat/Support Button */}
        
      </div>
    </ScrollArea>;
};