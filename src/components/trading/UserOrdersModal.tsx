import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { X, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface UserOrder {
  id: number;
  token_id: string;
  side: string;
  order_type: string;
  price: number;
  amount: number;
  filled_amount: number;
  status: string;
  created_at: string;
  tokens?: {
    symbol: string;
    name: string;
  };
}

export const UserOrdersModal = ({
  open,
  setOpen,
  userId,
  tokenId,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  tokenId: string;
}) => {
  const [orders, setOrders] = useState<UserOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const cancelCooldowns = useRef<Record<number, number>>({});

  useEffect(() => {
    if (open && userId) {
      loadOrders();
      // OPTIMIZED: 10 second polling to reduce server load
      const interval = setInterval(loadOrders, 10000);
      return () => clearInterval(interval);
    }
  }, [open, userId, tokenId]);

  const loadOrders = async () => {
    const { data } = await supabase
      .from("orders")
      .select("*, tokens(symbol, name)")
      .eq("user_id", userId)
      .in("status", ["open", "partial"])
      .order("created_at", { ascending: false });

    if (data) {
      setOrders(data as UserOrder[]);
    }
  };

  const handleCancelOrder = async (orderId: number) => {
    // Prevent double-click - 3 second cooldown per order
    const now = Date.now();
    if (cancelCooldowns.current[orderId] && now - cancelCooldowns.current[orderId] < 3000) {
      toast.warning("Please wait before cancelling again");
      return;
    }
    cancelCooldowns.current[orderId] = now;
    
    setCancellingId(orderId);
    
    // First check if order still exists and not already filled
    const { data: order, error: fetchError } = await supabase
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (fetchError || !order) {
      toast.error("Order not found or already executed");
      setCancellingId(null);
      loadOrders();
      return;
    }

    if (order.status === "filled" || order.status === "cancelled") {
      toast.error("Order already executed or cancelled");
      setCancellingId(null);
      loadOrders();
      return;
    }

    // Cancel order first
    const { error } = await supabase
      .from("orders")
      .update({ status: "cancelled" })
      .eq("id", orderId)
      .eq("status", order.status); // Ensure status hasn't changed

    if (error) {
      toast.error("Failed to cancel order");
      setCancellingId(null);
      return;
    }

    // Calculate refund ONCE only
    const price = parseFloat(String(order.price || 0));
    const amount = parseFloat(String(order.amount || 0));
    const filledAmount = parseFloat(String(order.filled_amount || 0));
    const remainingAmount = amount - filledAmount;

    if (remainingAmount <= 0) {
      toast.success("Order cancelled (already fully filled)");
      setCancellingId(null);
      loadOrders();
      return;
    }

    if (order.side === "buy") {
      // Refund USD - ONE time only
      const refundAmount = price * remainingAmount;
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .single();

      if (profile) {
        await supabase
          .from("profiles")
          .update({ balance: parseFloat(String(profile.balance)) + refundAmount })
          .eq("id", userId);
        
        toast.success(`Order cancelled — $${refundAmount.toFixed(2)} refunded`);
      }
    } else {
      // Refund tokens - ONE time only
      const { data: holding } = await supabase
        .from("holdings")
        .select("*")
        .eq("user_id", userId)
        .eq("token_id", order.token_id)
        .maybeSingle();

      if (holding) {
        await supabase
          .from("holdings")
          .update({
            amount: parseFloat(String(holding.amount)) + remainingAmount,
          })
          .eq("user_id", userId)
          .eq("token_id", order.token_id);
      } else {
        await supabase
          .from("holdings")
          .insert({
            user_id: userId,
            token_id: order.token_id,
            amount: remainingAmount,
            buy_price: price,
          });
      }
      
      toast.success(`Order cancelled — ${remainingAmount.toFixed(4)} tokens refunded`);
    }

    setCancellingId(null);
    loadOrders();
  };

  const handleCancelAll = async () => {
    if (!confirm("Cancel ALL open orders? Funds will be returned.")) return;
    
    setLoading(true);
    for (const order of orders) {
      await handleCancelOrder(order.id);
      // Small delay between cancellations
      await new Promise(r => setTimeout(r, 100));
    }
    setLoading(false);
  };

  const totalOpenValue = orders.reduce((sum, order) => {
    const remaining = parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0));
    return sum + (parseFloat(String(order.price)) * remaining);
  }, 0);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center justify-between">
            <span>My Active Orders</span>
            <span className="text-sm font-normal text-muted-foreground">
              Total: ${totalOpenValue.toFixed(2)}
            </span>
          </DialogTitle>
        </DialogHeader>

        {orders.length > 1 && (
          <div className="shrink-0 pb-2">
            <Button 
              variant="destructive" 
              size="sm" 
              onClick={handleCancelAll}
              disabled={loading}
              className="w-full"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Cancel All Orders
            </Button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {orders.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <div className="text-4xl mb-4">📭</div>
              <p>No active orders</p>
            </div>
          ) : (
            orders.map((order) => {
              const amount = parseFloat(String(order.amount));
              const filled = parseFloat(String(order.filled_amount || 0));
              const remaining = amount - filled;
              const price = parseFloat(String(order.price));
              const fillPercent = (filled / amount) * 100;
              const isBuy = order.side === "buy";
              const tokenSymbol = (order as any).tokens?.symbol || "TOKEN";
              const isCancelling = cancellingId === order.id;

              return (
                <div
                  key={order.id}
                  className={`relative p-4 rounded-xl border transition-all hover:shadow-lg ${
                    isBuy 
                      ? "bg-success/5 border-success/20 hover:border-success/40" 
                      : "bg-danger/5 border-danger/20 hover:border-danger/40"
                  }`}
                >
                  {/* Header */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                        isBuy ? "bg-success/20 text-success" : "bg-danger/20 text-danger"
                      }`}>
                        {order.side}
                      </div>
                      <span className="font-semibold">{tokenSymbol}</span>
                      <span className="text-xs text-muted-foreground bg-secondary/50 px-2 py-0.5 rounded">
                        {order.order_type}
                      </span>
                    </div>
                    
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCancelOrder(order.id)}
                      disabled={isCancelling || loading}
                      className="h-8 w-8 p-0 rounded-full hover:bg-danger/20 hover:text-danger transition-colors"
                    >
                      {isCancelling ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <X className="h-5 w-5" />
                      )}
                    </Button>
                  </div>

                  {/* Details */}
                  <div className="grid grid-cols-3 gap-4 text-sm mb-3">
                    <div>
                      <span className="text-muted-foreground text-xs block">Price</span>
                      <span className="font-medium">${price.toFixed(8)}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs block">Remaining</span>
                      <span className="font-medium">{remaining.toFixed(4)}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs block">Total</span>
                      <span className="font-medium">${(price * remaining).toFixed(2)}</span>
                    </div>
                  </div>

                  {/* Fill Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Fill Progress</span>
                      <span className={`font-medium ${fillPercent > 50 ? "text-success" : "text-muted-foreground"}`}>
                        {fillPercent.toFixed(1)}% ({filled.toFixed(4)} / {amount.toFixed(4)})
                      </span>
                    </div>
                    <div className="h-2 bg-secondary/50 rounded-full overflow-hidden">
                      <div 
                        className={`h-full rounded-full transition-all duration-500 ${
                          isBuy ? "bg-success" : "bg-danger"
                        }`}
                        style={{ width: `${fillPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
