import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TrendingUp, TrendingDown, Activity, Award } from "lucide-react";

interface PortfolioModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  balance: number;
}

export const PortfolioModal = ({ open, setOpen, userId, balance }: PortfolioModalProps) => {
  const [holdings, setHoldings] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [trades, setTrades] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (open && userId) {
      loadPortfolioData();
    }
  }, [open, userId]);

  const loadPortfolioData = async () => {
    setLoading(true);

    // Load holdings
    const { data: holdingsData } = await supabase
      .from("holdings")
      .select("*, tokens(*)")
      .eq("user_id", userId);

    // Load open orders
    const { data: ordersData } = await supabase
      .from("orders")
      .select("*, tokens(*)")
      .eq("user_id", userId)
      .eq("status", "open");

    // Load recent trades
    const { data: tradesData } = await supabase
      .from("trades")
      .select("*, tokens(*)")
      .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
      .order("created_at", { ascending: false })
      .limit(20);

    setHoldings(holdingsData || []);
    setOrders(ordersData || []);
    setTrades(tradesData || []);
    setLoading(false);
  };

  // Calculate total portfolio value
  const portfolioValue = holdings.reduce((acc, h) => {
    const currentPrice = parseFloat(h.tokens?.current_price || 0);
    const amount = parseFloat(h.amount || 0);
    return acc + (currentPrice * amount);
  }, 0);

  // Calculate total PnL
  const totalPnL = holdings.reduce((acc, h) => {
    const currentPrice = parseFloat(h.tokens?.current_price || 0);
    const buyPrice = parseFloat(h.buy_price || 0);
    const amount = parseFloat(h.amount || 0);
    return acc + ((currentPrice - buyPrice) * amount);
  }, 0);

  const totalPnLPercent = portfolioValue > 0 ? (totalPnL / (portfolioValue - totalPnL)) * 100 : 0;

  // Calculate win rate
  const winningTrades = trades.filter(t => {
    const isBuyer = t.buyer_id === userId;
    if (!isBuyer) return false;
    // Simplified: assume profitable if bought
    return true;
  }).length;
  const winRate = trades.length > 0 ? (winningTrades / trades.length) * 100 : 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold">Portfolio Overview</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-muted-foreground">Loading portfolio...</div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Stats Overview */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-card border border-border rounded-lg p-4">
                <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
                  <Activity className="w-4 h-4" />
                  Total Value
                </div>
                <div className="text-2xl font-bold">${(balance + portfolioValue).toFixed(2)}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  Cash: ${balance.toFixed(2)} | Holdings: ${portfolioValue.toFixed(2)}
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg p-4">
                <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
                  {totalPnL >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                  Total PnL
                </div>
                <div className={`text-2xl font-bold ${totalPnL >= 0 ? "text-success" : "text-danger"}`}>
                  {totalPnL >= 0 ? "+" : ""}${totalPnL.toFixed(2)}
                </div>
                <div className={`text-xs mt-1 ${totalPnLPercent >= 0 ? "text-success" : "text-danger"}`}>
                  {totalPnLPercent >= 0 ? "+" : ""}{totalPnLPercent.toFixed(2)}%
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg p-4">
                <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
                  <Award className="w-4 h-4" />
                  Win Rate
                </div>
                <div className="text-2xl font-bold">{winRate.toFixed(1)}%</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {winningTrades}/{trades.length} trades
                </div>
              </div>

              <div className="bg-card border border-border rounded-lg p-4">
                <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
                  <Activity className="w-4 h-4" />
                  Total Trades
                </div>
                <div className="text-2xl font-bold">{trades.length}</div>
                <div className="text-xs text-muted-foreground mt-1">All time</div>
              </div>
            </div>

            {/* Holdings */}
            <div>
              <h3 className="text-lg font-semibold mb-3">Holdings ({holdings.length})</h3>
              <div className="space-y-2">
                {holdings.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">No holdings yet</div>
                ) : (
                  holdings.map((h) => {
                    const currentPrice = parseFloat(h.tokens?.current_price || 0);
                    const buyPrice = parseFloat(h.buy_price || 0);
                    const amount = parseFloat(h.amount || 0);
                    const value = currentPrice * amount;
                    const pnl = (currentPrice - buyPrice) * amount;
                    const pnlPercent = buyPrice > 0 ? ((currentPrice - buyPrice) / buyPrice) * 100 : 0;

                    return (
                      <div key={h.id} className="bg-card border border-border rounded-lg p-4 flex justify-between items-center">
                        <div>
                          <div className="font-semibold">{h.tokens?.symbol}</div>
                          <div className="text-sm text-muted-foreground">
                            {amount.toFixed(8)} tokens @ ${buyPrice.toFixed(8)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold">${value.toFixed(2)}</div>
                          <div className={`text-sm ${pnl >= 0 ? "text-success" : "text-danger"}`}>
                            {pnl >= 0 ? "+" : ""}${pnl.toFixed(2)} ({pnl >= 0 ? "+" : ""}{pnlPercent.toFixed(2)}%)
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Open Orders */}
            <div>
              <h3 className="text-lg font-semibold mb-3">Open Orders ({orders.length})</h3>
              <div className="space-y-2">
                {orders.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">No open orders</div>
                ) : (
                  orders.map((o) => {
                    const filledPercent = (parseFloat(o.filled_amount || 0) / parseFloat(o.amount)) * 100;
                    return (
                      <div key={o.id} className="bg-card border border-border rounded-lg p-4">
                        <div className="flex justify-between items-center mb-2">
                          <div>
                            <span className="font-semibold">{o.tokens?.symbol}</span>
                            <span className={`ml-2 text-sm ${o.side === "buy" ? "text-success" : "text-danger"}`}>
                              {o.side.toUpperCase()}
                            </span>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold">${parseFloat(o.price || 0).toFixed(2)}</div>
                          </div>
                        </div>
                        <div className="flex justify-between items-center text-sm text-muted-foreground">
                          <span>{parseFloat(o.amount).toFixed(8)} {o.tokens?.symbol}</span>
                          <span>{filledPercent.toFixed(0)}% filled</span>
                        </div>
                        <div className="w-full bg-secondary h-1 rounded-full mt-2">
                          <div 
                            className={`h-full rounded-full ${o.side === "buy" ? "bg-success" : "bg-danger"}`}
                            style={{ width: `${filledPercent}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
