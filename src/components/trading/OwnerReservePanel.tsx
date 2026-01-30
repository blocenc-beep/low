import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import type { Token, ProcessedHolding } from "@/types/trading";

interface OwnerReservePanelProps {
  token: Token | null;
  userId: string;
  holding: ProcessedHolding | null;
}

export const OwnerReservePanel = ({ 
  token, 
  userId, 
  holding 
}: OwnerReservePanelProps) => {
  const [sellAmount, setSellAmount] = useState("");
  const [sellPrice, setSellPrice] = useState("");
  const [loading, setLoading] = useState(false);

  if (!token || token.creator_id !== userId) {
    return null;
  }

  const ownerReserve = Number(token.owner_reserve || 0);
  const currentHolding = holding ? Number(holding.amount || 0) : 0;

  const handleOwnerSell = async () => {
    if (!sellAmount || !sellPrice) {
      toast.error("Enter amount and price");
      return;
    }

    const amount = parseFloat(sellAmount);
    const price = parseFloat(sellPrice);

    if (amount <= 0 || price <= 0) {
      toast.error("Invalid values");
      return;
    }

    if (amount > currentHolding) {
      toast.error(`Only ${currentHolding.toFixed(8)} tokens available`);
      return;
    }

    setLoading(true);

    try {
      // Create sell order from owner reserve
      const { error: orderError } = await supabase
        .from("orders")
        .insert({
          user_id: userId,
          token_id: token.id,
          side: "sell",
          order_type: "limit",
          amount: amount,
          price: price,
          status: "open",
        });

      if (orderError) throw orderError;

      toast.success(`Sell order placed for ${amount.toFixed(4)} ${token.symbol} at $${price.toFixed(2)}`);
      setSellAmount("");
      setSellPrice("");
    } catch (error) {
      const appError = error as { message?: string };
      toast.error(appError.message || "Failed to place order");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border border-border rounded-lg p-4 bg-card">
      <div className="flex items-center gap-2 mb-3">
        <Lock className="h-4 w-4 text-primary" />
        <h3 className="font-semibold text-sm">Owner Reserve</h3>
      </div>
      
      <div className="space-y-3">
        <div className="text-sm">
          <span className="text-muted-foreground">Your Holdings: </span>
          <span className="font-semibold text-foreground">
            {currentHolding.toFixed(8)} {token.symbol}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Amount</label>
            <Input
              type="number"
              placeholder="0.00"
              value={sellAmount}
              onChange={(e) => setSellAmount(e.target.value)}
              className="h-8 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground block mb-1">Price (USDT)</label>
            <Input
              type="number"
              placeholder="0.00"
              value={sellPrice}
              onChange={(e) => setSellPrice(e.target.value)}
              className="h-8 text-sm"
            />
          </div>
        </div>

        <Button 
          onClick={handleOwnerSell} 
          disabled={loading}
          size="sm"
          className="w-full"
        >
          {loading ? "Placing..." : "Sell Reserve"}
        </Button>
      </div>
    </div>
  );
};