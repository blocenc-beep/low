import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface UserOrder {
  id: string;
  token_id: string;
  side: string;
  order_type: string;
  price: number;
  amount: number;
  filled_amount: number;
  status: string;
  created_at: string;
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
  const { toast } = useToast();

  useEffect(() => {
    if (open && userId && tokenId) {
      loadOrders();
    }
  }, [open, userId, tokenId]);

  const loadOrders = async () => {
    const { data } = await supabase
      .from("orders")
      .select("*")
      .eq("user_id", userId)
      .eq("token_id", tokenId)
      .eq("status", "open")
      .order("created_at", { ascending: false });

    if (data) {
      setOrders(data as UserOrder[]);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    // Get order details to refund balance/tokens
    const { data: order } = await supabase
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .single();

    if (!order) {
      toast({
        title: "Error",
        description: "Order not found",
        variant: "destructive",
      });
      return;
    }

    // Cancel order
    const { error } = await supabase
      .from("orders")
      .update({ status: "cancelled" })
      .eq("id", orderId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to cancel order",
        variant: "destructive",
      });
      return;
    }

    // Refund balance or tokens
    const price = parseFloat(String(order.price || 0));
    const amount = parseFloat(String(order.amount || 0));
    const filledAmount = parseFloat(String(order.filled_amount || 0));
    const remainingAmount = amount - filledAmount;

    if (order.side === "buy") {
      // Refund USD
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
      }
    } else {
      // Refund tokens
      const { data: holding } = await supabase
        .from("holdings")
        .select("*")
        .eq("user_id", userId)
        .eq("token_id", order.token_id)
        .single();

      if (holding) {
        await supabase
          .from("holdings")
          .upsert({
            user_id: userId,
            token_id: order.token_id,
            amount: parseFloat(String(holding.amount)) + remainingAmount,
            buy_price: holding.buy_price,
          }, {
            onConflict: 'user_id,token_id'
          });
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
    }

    toast({
      title: "Success",
      description: "Order cancelled and funds returned",
    });
    loadOrders();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>My Active Orders</DialogTitle>
        </DialogHeader>

        {orders.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No active orders
          </div>
        ) : (
          <div className="space-y-2">
            {orders.map((order) => {
              const remaining = parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0));
              return (
                <div
                  key={order.id}
                  className="flex items-center justify-between p-3 bg-secondary/20 rounded-lg"
                >
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`font-semibold ${order.side === "buy" ? "text-success" : "text-danger"}`}>
                        {order.side.toUpperCase()}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {order.order_type}
                      </span>
                    </div>
                    <div className="text-sm">
                      <span>Price: ${parseFloat(String(order.price)).toFixed(2)}</span>
                      <span className="mx-2">•</span>
                      <span>Amount: {remaining.toFixed(4)}</span>
                      <span className="mx-2">•</span>
                      <span>Total: ${(parseFloat(String(order.price)) * remaining).toFixed(2)}</span>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCancelOrder(order.id)}
                    className="text-danger hover:text-danger"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
