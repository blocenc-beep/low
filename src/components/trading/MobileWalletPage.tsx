import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { 
  Eye, EyeOff, ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, RefreshCw,
  ChevronRight, Gift, TrendingUp, TrendingDown, X
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { LoginPromptBanner } from "./LoginPromptBanner";
import { DepositPage } from "./DepositPage";
import { WithdrawPage } from "./WithdrawPage";
import { TransferModal } from "./TransferModal";
import { ConvertModal } from "./ConvertModal";

interface MobileWalletPageProps {
  userId: string;
  balance: number;
  onClose: () => void;
  onTabChange: (tab: string) => void;
  onRefresh?: () => void;
}

export const MobileWalletPage = ({ userId, balance, onClose, onTabChange, onRefresh }: MobileWalletPageProps) => {
  const [holdings, setHoldings] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [showBalance, setShowBalance] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [cancelling, setCancelling] = useState<number | null>(null);
  
  // Modal states
  const [showDeposit, setShowDeposit] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showConvert, setShowConvert] = useState(false);

  useEffect(() => {
    if (userId) {
      loadData();
    }
  }, [userId]);

  const loadData = async () => {
    setIsLoading(true);
    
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
      .in('status', ['open', 'partial'])
      .order('created_at', { ascending: false });
    
    if (ordersData) {
      setOrders(ordersData);
    }

    setIsLoading(false);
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

  // Calculate total assets
  const holdingsValue = holdings.reduce((sum, h) => {
    const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
    return sum + (parseFloat(String(h.amount)) * currentPrice);
  }, 0);
  const totalAssets = balance + holdingsValue;

  // Calculate total unrealized P/L
  const totalUnrealizedPnL = holdings.reduce((sum, h) => {
    const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
    const buyPrice = parseFloat(String(h.buy_price || 0));
    const amount = parseFloat(String(h.amount));
    return sum + ((currentPrice - buyPrice) * amount);
  }, 0);

  const handleActionClick = (actionId: string) => {
    if (!userId) {
      toast.error("Please login to continue");
      return;
    }
    
    switch (actionId) {
      case "deposit":
        setShowDeposit(true);
        break;
      case "withdraw":
        setShowWithdraw(true);
        break;
      case "transfer":
        setShowTransfer(true);
        break;
      case "convert":
        setShowConvert(true);
        break;
    }
  };

  const handleSuccess = () => {
    loadData();
    onRefresh?.();
  };

  const actionButtons = [
    { id: "deposit", label: "Deposit", icon: ArrowDownToLine },
    { id: "withdraw", label: "Withdraw", icon: ArrowUpFromLine },
    { id: "transfer", label: "Transfer", icon: ArrowLeftRight },
    { id: "convert", label: "Convert", icon: RefreshCw },
  ];

  const accounts = [
    { id: "funding", label: "Funding", balance: balance, hint: "" },
    { id: "spot", label: "Spot", balance: holdingsValue, hint: "" },
    { id: "orders", label: "Open Orders", balance: orders.length, hint: "orders", isCount: true },
    { id: "earn", label: "Earn", balance: 0, hint: "" },
  ];

  // Render modals/pages
  if (showDeposit) {
    return (
      <DepositPage
        userId={userId}
        onClose={() => setShowDeposit(false)}
        onSuccess={handleSuccess}
      />
    );
  }

  if (showWithdraw) {
    return (
      <WithdrawPage
        userId={userId}
        balance={balance}
        onClose={() => setShowWithdraw(false)}
        onSuccess={handleSuccess}
      />
    );
  }

  return (
    <>
      <div className="fixed inset-0 z-50 bg-background flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h1 className="text-lg font-bold">My Assets</h1>
          <button onClick={onClose} className="p-1">
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        <ScrollArea className="flex-1">
          <div className="pb-20">

            {/* Total Assets */}
            <div className="px-4 pt-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                <span>Total Assets</span>
                <button onClick={() => setShowBalance(!showBalance)}>
                  {showBalance ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-bold">
                  {showBalance ? formatNumber(totalAssets, 2) : "****"}
                </span>
                <span className="text-sm text-muted-foreground">USD</span>
              </div>
              {/* Unrealized P/L */}
              {holdings.length > 0 && (
                <div className={`text-xs mt-1 flex items-center gap-1 ${totalUnrealizedPnL >= 0 ? "text-success" : "text-danger"}`}>
                  {totalUnrealizedPnL >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {showBalance 
                    ? `${totalUnrealizedPnL >= 0 ? "+" : ""}$${Math.abs(totalUnrealizedPnL).toFixed(2)} P/L`
                    : "****"
                  }
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-4 gap-2 px-4 mt-5">
              {actionButtons.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.id}
                    onClick={() => handleActionClick(action.id)}
                    className="flex flex-col items-center gap-1.5 py-3 bg-card border border-border rounded-xl hover:bg-secondary/50 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                      <Icon className="w-4 h-4 text-primary" />
                    </div>
                    <span className="text-[10px] text-muted-foreground">{action.label}</span>
                  </button>
                );
              })}
            </div>

            {/* My Accounts */}
            <div className="px-4 mt-6">
              <h3 className="text-sm font-semibold text-foreground mb-3">My Accounts</h3>
              <div className="space-y-1">
                {accounts.map((account) => (
                  <button
                    key={account.id}
                    onClick={() => {
                      if (account.id === "earn") onTabChange("earn");
                      else if (account.id === "spot") onTabChange("exchange");
                    }}
                    className="w-full flex items-center justify-between py-3 px-3 rounded-lg hover:bg-secondary/50 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-foreground">{account.label}</span>
                      {account.hint && !account.isCount && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-primary/20 text-primary rounded">
                          {account.hint}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">
                        {account.isCount 
                          ? `${account.balance}` 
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

          {/* My Accounts */}
          <div className="px-4 mt-6">
            <h3 className="text-sm font-semibold text-foreground mb-3">My Accounts</h3>
            <div className="space-y-1">
              {accounts.map((account) => (
                <button
                  key={account.id}
                  onClick={() => {
                    if (account.id === "earn") onTabChange("earn");
                    else if (account.id === "spot") onTabChange("exchange");
                  }}
                  className="w-full flex items-center justify-between py-3 px-3 rounded-lg hover:bg-secondary/50 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-foreground">{account.label}</span>
                    {account.hint && !account.isCount && (
                      <span className="text-[10px] px-1.5 py-0.5 bg-primary/20 text-primary rounded">
                        {account.hint}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">
                      {account.isCount 
                        ? `${account.balance}` 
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

          {/* Holdings */}
          <div className="px-4 mt-6">
            <h3 className="text-sm font-semibold text-foreground mb-3">Holdings</h3>
            {!userId ? (
              /* Login prompt in place of "No holdings" */
              <LoginPromptBanner variant="full" />
            ) : holdings.length > 0 ? (
              <div className="space-y-2">
                {holdings.map((h) => {
                  const currentPrice = parseFloat(String(h.tokens?.current_price || 0));
                  const buyPrice = parseFloat(String(h.buy_price || 0));
                  const amount = parseFloat(String(h.amount));
                  const value = amount * currentPrice;
                  const pnl = buyPrice > 0 ? ((currentPrice - buyPrice) / buyPrice) * 100 : 0;
                  const pnlUsd = (currentPrice - buyPrice) * amount;
                  const isPositive = pnl >= 0;

                  return (
                    <div
                      key={h.id}
                      className="flex items-center justify-between py-3 px-3 bg-card border border-border/50 rounded-lg"
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                          {h.tokens?.symbol?.charAt(0)}
                        </div>
                        <div>
                          <div className="text-sm font-medium">{h.tokens?.symbol}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {showBalance ? formatNumber(amount, 4) : "****"} tokens
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium">
                          {showBalance ? `$${formatNumber(value, 2)}` : "****"}
                        </div>
                        <div className={`text-[10px] ${isPositive ? "text-success" : "text-danger"}`}>
                          {isPositive ? "+" : ""}{pnl.toFixed(2)}%
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground text-sm">
                No holdings yet
              </div>
            )}
          </div>

          {/* Open Orders */}
          {orders.length > 0 && (
            <div className="px-4 mt-6">
              <h3 className="text-sm font-semibold text-foreground mb-3">Open Orders</h3>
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
                      className="flex items-center justify-between py-3 px-3 bg-card border border-border/50 rounded-lg"
                    >
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                          isBuy ? "bg-success/20 text-success" : "bg-danger/20 text-danger"
                        }`}>
                          {isBuy ? "B" : "S"}
                        </div>
                        <div>
                          <div className="text-sm font-medium">
                            {order.tokens?.symbol} 
                            <span className={`ml-1 text-[10px] ${isBuy ? "text-success" : "text-danger"}`}>
                              {isBuy ? "BUY" : "SELL"}
                            </span>
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {formatNumber(amount, 4)} @ ${formatPrice(price)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          <div className="text-sm font-medium">${formatNumber(total, 2)}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {((filled / amount) * 100).toFixed(0)}% filled
                          </div>
                        </div>
                        <button
                          onClick={() => cancelOrder(order.id)}
                          disabled={cancelling === order.id}
                          className="p-1.5 rounded-lg bg-danger/20 text-danger hover:bg-danger/30 disabled:opacity-50"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Earn Promo */}
          <div className="mx-4 mt-6 bg-gradient-to-r from-primary/20 to-primary/5 border border-primary/30 rounded-xl p-4">
            <div className="flex items-center gap-3">
              <Gift className="w-8 h-8 text-primary" />
              <div className="flex-1">
                <div className="text-sm font-semibold">Earn Rewards</div>
                <div className="text-[10px] text-muted-foreground">Stake & earn up to 10% APY</div>
              </div>
              <Button 
                size="sm" 
                onClick={() => {
                  onTabChange("earn");
                  onClose();
                }}
                className="text-xs h-8"
              >
                Go
              </Button>
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>

    {/* Transfer Modal */}
    <TransferModal
      open={showTransfer}
      setOpen={setShowTransfer}
      userId={userId}
      balance={balance}
      onSuccess={handleSuccess}
    />

    {/* Convert Modal */}
    <ConvertModal
      open={showConvert}
      setOpen={setShowConvert}
      userId={userId}
      balance={balance}
      onSuccess={handleSuccess}
    />
  </>
  );
};
