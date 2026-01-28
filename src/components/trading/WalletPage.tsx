import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Eye, EyeOff, ChevronDown, Download, Upload, ArrowLeftRight, RefreshCw, SlidersHorizontal, MessageCircle, X } from "lucide-react";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface WalletPageProps {
  userId: string;
  balance: number;
  onTabChange: (tab: string) => void;
}

export const WalletPage = ({ userId, balance, onTabChange }: WalletPageProps) => {
  const [showBalance, setShowBalance] = useState(true);
  const [holdings, setHoldings] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [totalAssetsUSD, setTotalAssetsUSD] = useState(0);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState("overview");

  useEffect(() => {
    if (userId) {
      loadData();
    }
  }, [userId]);

  useEffect(() => {
    let holdingsValue = 0;
    holdings.forEach(h => {
      holdingsValue += h.amount * parseFloat(h.tokens?.current_price || 0);
    });
    setTotalAssetsUSD(balance + holdingsValue);
  }, [balance, holdings]);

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

  const cancelOrder = async (orderId: number) => {
    setCancelling(orderId);
    
    try {
      const { data: freshOrder, error: fetchError } = await supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .single();
      
      if (fetchError || !freshOrder) {
        toast.error("Order not found");
        setCancelling(null);
        return;
      }
      
      if (freshOrder.status === 'cancelled' || freshOrder.status === 'filled') {
        toast.info("Order already processed");
        loadData();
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
        setCancelling(null);
        return;
      }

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
        toast.success(`$${refundAmount.toFixed(2)} refunded`);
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
        }
        toast.success(`${remainingAmount.toFixed(4)} tokens refunded`);
      }

      loadData();
    } catch (error) {
      toast.error('Failed to cancel order');
    }
    setCancelling(null);
  };

  const btcEquivalent = totalAssetsUSD / 100000;
  const holdingsValue = holdings.reduce((sum, h) => sum + (parseFloat(String(h.amount)) * parseFloat(String(h.tokens?.current_price || 0))), 0);

  // Calculate total unrealized P/L
  const totalUnrealizedPnL = holdings.reduce((sum, h) => {
    const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
    const buyPrice = parseFloat(String(h.buy_price || 0));
    const amount = parseFloat(String(h.amount));
    return sum + ((currentPrice - buyPrice) * amount);
  }, 0);

  const actionButtons = [
    { id: "deposit", label: "Deposit", icon: Download },
    { id: "withdraw", label: "Withdraw", icon: Upload },
    { id: "transfer", label: "Transfer", icon: ArrowLeftRight },
    { id: "convert", label: "Convert", icon: RefreshCw },
  ];

  return (
    <ScrollArea className="h-full bg-background">
      <div className="pb-24 px-4">
        {/* Header */}
        <div className="pt-4 pb-2">
          <h1 className="text-xl font-semibold text-primary">My Assets</h1>
        </div>

        {/* Total Assets Card */}
        <div className="bg-card rounded-xl p-4 border border-border mt-3">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-xs text-muted-foreground">Total Assets</span>
            <button onClick={() => setShowBalance(!showBalance)}>
              {showBalance ? (
                <Eye className="w-3.5 h-3.5 text-muted-foreground" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 text-muted-foreground" />
              )}
            </button>
          </div>
          
          <div className="flex items-baseline gap-2 mb-1">
            <span className="text-3xl font-bold text-foreground">
              {showBalance ? formatNumber(totalAssetsUSD, 0) : "****"}
            </span>
            <button className="flex items-center gap-1 text-sm text-muted-foreground">
              <span>USD</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
          
          <div className="text-xs text-muted-foreground">
            ≈ {showBalance ? btcEquivalent.toFixed(8) : "********"} BTC
          </div>
        </div>

        {/* Cash Balance & Unrealized P/L Cards */}
        <div className="grid grid-cols-2 gap-3 mt-3">
          <div className="bg-card rounded-xl p-4 border border-border">
            <div className="text-xs text-muted-foreground mb-2">Cash Balance</div>
            <div className="text-lg font-semibold text-primary">
              {showBalance ? `$${formatNumber(balance, 0)}` : "****"}
            </div>
          </div>
          <div className="bg-card rounded-xl p-4 border border-border">
            <div className="flex items-center gap-1 text-xs text-muted-foreground mb-2">
              <RefreshCw className="w-3 h-3" />
              <span>Unrealized P/L</span>
            </div>
            <div className={`text-lg font-semibold ${totalUnrealizedPnL >= 0 ? "text-primary" : "text-destructive"}`}>
              {showBalance 
                ? `${totalUnrealizedPnL >= 0 ? "+" : ""}$${formatNumber(Math.abs(totalUnrealizedPnL), 0)}`
                : "****"
              }
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-4 gap-3 mt-4">
          {actionButtons.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                onClick={() => toast.info(`${action.label} coming soon`)}
                className="flex flex-col items-center gap-2 py-3"
              >
                <div className="w-12 h-12 rounded-xl bg-card border border-border flex items-center justify-center">
                  <Icon className="w-5 h-5 text-foreground" />
                </div>
                <span className="text-xs text-muted-foreground">{action.label}</span>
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
                  <TabsTrigger 
                    value="overview" 
                    className="bg-transparent px-0 pb-3 pt-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-muted-foreground"
                  >
                    Overview
                  </TabsTrigger>
                  <TabsTrigger 
                    value="holdings"
                    className="bg-transparent px-0 pb-3 pt-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-muted-foreground"
                  >
                    Holdings
                  </TabsTrigger>
                  <TabsTrigger 
                    value="orders"
                    className="bg-transparent px-0 pb-3 pt-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-muted-foreground"
                  >
                    Orders
                  </TabsTrigger>
                  <TabsTrigger 
                    value="history"
                    className="bg-transparent px-0 pb-3 pt-0 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-muted-foreground"
                  >
                    History
                  </TabsTrigger>
                </TabsList>
                <button className="p-2 text-muted-foreground">
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
              </div>

              {/* Overview Tab */}
              <TabsContent value="overview" className="mt-4">
                {holdings.length === 0 && orders.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    No holdings yet
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Holdings Summary */}
                    {holdings.length > 0 && (
                      <div className="space-y-2">
                        {holdings.slice(0, 3).map((h) => {
                          const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                          const amount = parseFloat(String(h.amount));
                          const value = amount * currentPrice;

                          return (
                            <div
                              key={h.id}
                              className="flex items-center justify-between py-3 px-3 bg-card rounded-xl border border-border"
                            >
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
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </TabsContent>

              {/* Holdings Tab */}
              <TabsContent value="holdings" className="mt-4">
                {holdings.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    No holdings yet
                  </div>
                ) : (
                  <div className="space-y-2">
                    {holdings.map((h) => {
                      const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                      const buyPrice = parseFloat(String(h.buy_price || 0));
                      const amount = parseFloat(String(h.amount));
                      const value = amount * currentPrice;
                      const pnl = buyPrice > 0 ? ((currentPrice - buyPrice) / buyPrice) * 100 : 0;
                      const isPositive = pnl >= 0;

                      return (
                        <div
                          key={h.id}
                          className="flex items-center justify-between py-3 px-3 bg-card rounded-xl border border-border"
                        >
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
                            <p className={`text-xs ${isPositive ? "text-primary" : "text-destructive"}`}>
                              {isPositive ? "+" : ""}{pnl.toFixed(2)}%
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </TabsContent>

              {/* Orders Tab */}
              <TabsContent value="orders" className="mt-4">
                {orders.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    No open orders
                  </div>
                ) : (
                  <div className="space-y-2">
                    {orders.map((order) => {
                      const price = parseFloat(String(order.price || 0));
                      const amount = parseFloat(String(order.amount || 0));
                      const filled = parseFloat(String(order.filled_amount || 0));
                      const total = price * amount;
                      const isBuy = order.side === 'buy';

                      return (
                        <div
                          key={order.id}
                          className="flex items-center justify-between py-3 px-3 bg-card rounded-xl border border-border"
                        >
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold ${
                              isBuy ? "bg-primary/20 text-primary" : "bg-destructive/20 text-destructive"
                            }`}>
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
                                {((filled / amount) * 100).toFixed(0)}% filled
                              </p>
                            </div>
                            <button
                              onClick={() => cancelOrder(order.id)}
                              disabled={cancelling === order.id}
                              className="p-2 rounded-lg bg-destructive/20 text-destructive hover:bg-destructive/30 disabled:opacity-50"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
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
        <button className="fixed bottom-20 left-4 w-12 h-12 rounded-full bg-primary flex items-center justify-center shadow-lg z-40 lg:hidden">
          <MessageCircle className="w-5 h-5 text-primary-foreground" />
        </button>
      </div>
    </ScrollArea>
  );
};
