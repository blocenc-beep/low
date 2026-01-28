import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Eye, EyeOff, ChevronRight, Download, Upload, ArrowLeftRight, RefreshCw, TrendingUp, TrendingDown, X, Gift } from "lucide-react";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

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
    // Load holdings
    const { data: holdingsData } = await supabase
      .from("holdings")
      .select("*, tokens(*)")
      .eq("user_id", userId)
      .gt("amount", 0);
    
    if (holdingsData) {
      setHoldings(holdingsData);
    }

    // Load open orders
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

  const accounts = [
    { id: "funding", label: "Funding", balance: balance, isCount: false },
    { id: "spot", label: "Spot", balance: holdingsValue, isCount: false },
    { id: "orders", label: "Open Orders", balance: orders.length, isCount: true },
    { id: "earn", label: "Earn", balance: 0, isCount: false },
  ];

  return (
    <ScrollArea className="h-full bg-background">
      <div className="pb-24 px-4">
        {/* Header */}
        <div className="pt-4 pb-2">
          <h1 className="text-xl font-bold text-foreground">My Assets</h1>
        </div>

        {/* Total Assets Card */}
        <div className="bg-card rounded-xl p-5 border border-border mt-3">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-sm text-muted-foreground">Total Assets</span>
            <button onClick={() => setShowBalance(!showBalance)}>
              {showBalance ? (
                <Eye className="w-4 h-4 text-muted-foreground" />
              ) : (
                <EyeOff className="w-4 h-4 text-muted-foreground" />
              )}
            </button>
          </div>
          
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-4xl font-bold text-foreground">
              {showBalance ? formatNumber(totalAssetsUSD, 2) : "****"}
            </span>
            <span className="text-base text-muted-foreground">USD ▼</span>
          </div>
          
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <span>≈ {showBalance ? btcEquivalent.toFixed(8) : "********"} BTC</span>
            {holdings.length > 0 && (
              <span className={`flex items-center gap-1 ${totalUnrealizedPnL >= 0 ? "text-green-500" : "text-red-500"}`}>
                {totalUnrealizedPnL >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                {showBalance ? `${totalUnrealizedPnL >= 0 ? "+" : ""}$${Math.abs(totalUnrealizedPnL).toFixed(2)}` : "****"}
              </span>
            )}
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
                className="flex flex-col items-center gap-2 py-3 bg-card rounded-xl border border-border hover:bg-secondary/50 transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                  <Icon className="w-5 h-5 text-foreground" />
                </div>
                <span className="text-xs text-muted-foreground">{action.label}</span>
              </button>
            );
          })}
        </div>

        {/* My Accounts Section */}
        <div className="mt-6">
          <h2 className="text-sm font-semibold text-muted-foreground mb-3">My Accounts</h2>
          
          <div className="space-y-1">
            {accounts.map((account) => (
              <button
                key={account.id}
                onClick={() => {
                  if (account.id === "spot") onTabChange("exchange");
                  if (account.id === "earn") onTabChange("earn");
                }}
                className="w-full flex items-center justify-between py-4 px-3 bg-card rounded-xl border border-border hover:bg-secondary/30 transition-colors"
              >
                <span className="text-sm font-medium text-foreground">{account.label}</span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {account.isCount 
                      ? account.balance 
                      : showBalance 
                        ? `${formatNumber(account.balance, 2)} USD` 
                        : "****"
                    }
                  </span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Holdings Section */}
        {holdings.length > 0 && (
          <div className="mt-6">
            <h2 className="text-sm font-semibold text-muted-foreground mb-3">Holdings</h2>
            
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
                      <p className={`text-xs ${isPositive ? "text-green-500" : "text-red-500"}`}>
                        {isPositive ? "+" : ""}{pnl.toFixed(2)}%
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Open Orders Section */}
        {orders.length > 0 && (
          <div className="mt-6">
            <h2 className="text-sm font-semibold text-muted-foreground mb-3">Open Orders</h2>
            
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
                        isBuy ? "bg-green-500/20 text-green-500" : "bg-red-500/20 text-red-500"
                      }`}>
                        {isBuy ? "B" : "S"}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-foreground">
                          {order.tokens?.symbol}
                          <span className={`ml-2 text-xs ${isBuy ? "text-green-500" : "text-red-500"}`}>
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
                        className="p-2 rounded-lg bg-red-500/20 text-red-500 hover:bg-red-500/30 disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Earn Promo */}
        <div className="mt-6 bg-gradient-to-r from-primary/20 to-primary/5 border border-primary/30 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <Gift className="w-8 h-8 text-primary" />
            <div className="flex-1">
              <div className="text-sm font-semibold text-foreground">Earn Rewards</div>
              <div className="text-xs text-muted-foreground">Stake & earn up to 10% APY</div>
            </div>
            <Button 
              size="sm" 
              onClick={() => onTabChange("earn")}
              className="text-xs h-8"
            >
              Go
            </Button>
          </div>
        </div>
      </div>
    </ScrollArea>
  );
};
