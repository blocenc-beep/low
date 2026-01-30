import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { Upload, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

interface WithdrawModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  balance: number;
  onSuccess?: () => void;
}

export const WithdrawModal = ({ open, setOpen, userId, balance, onSuccess }: WithdrawModalProps) => {
  const [amount, setAmount] = useState("");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);

  const handleWithdraw = async () => {
    const withdrawAmount = parseFloat(amount);
    if (!withdrawAmount || withdrawAmount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    if (withdrawAmount > balance) {
      toast.error("Insufficient balance");
      return;
    }

    if (!address || address.length < 10) {
      toast.error("Enter a valid withdrawal address");
      return;
    }

    setLoading(true);
    try {
      const newBalance = balance - withdrawAmount;

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ balance: newBalance })
        .eq("id", userId);

      if (updateError) {
        toast.error("Withdrawal failed");
        setLoading(false);
        return;
      }

      toast.success(`$${formatNumber(withdrawAmount, 2)} withdrawn successfully!`);
      setAmount("");
      setAddress("");
      setOpen(false);
      onSuccess?.();
    } catch (error) {
      toast.error("Withdrawal failed");
    }
    setLoading(false);
  };

  const handleMaxAmount = () => {
    setAmount(String(balance));
  };

  const withdrawAmount = parseFloat(amount) || 0;
  const remainingBalance = balance - withdrawAmount;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" className="h-[75vh] rounded-t-3xl px-6 pt-0 pb-6 bg-background border-border">
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-4">
          <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
        </div>

        <SheetHeader className="text-left mb-6">
          <SheetTitle className="flex items-center gap-2 text-xl">
            <Upload className="w-5 h-5 text-danger" />
            Withdraw Funds
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-5">
          {/* Available Balance */}
          <div className="p-4 rounded-xl bg-card border border-border">
            <div className="text-sm text-muted-foreground mb-1">Available Balance</div>
            <div className="text-2xl font-bold text-foreground">${formatNumber(balance, 2)}</div>
          </div>

          {/* Amount Input */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm text-muted-foreground">Amount (USD)</label>
              <button
                onClick={handleMaxAmount}
                className="text-xs text-primary font-medium"
              >
                MAX
              </button>
            </div>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-semibold text-muted-foreground">$</span>
              <Input
                type="number"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="pl-8 text-2xl font-bold h-14 bg-card border-border"
              />
            </div>
          </div>

          {/* Withdrawal Address */}
          <div>
            <label className="text-sm text-muted-foreground mb-2 block">Withdrawal Address</label>
            <Input
              type="text"
              placeholder="0x..."
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="h-12 bg-card border-border font-mono text-sm"
            />
          </div>

          {/* Summary */}
          <div className="space-y-2 p-4 rounded-xl bg-muted/30 border border-border">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Withdraw Amount</span>
              <span className="font-medium">${formatNumber(withdrawAmount, 2)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Network Fee</span>
              <span className="font-medium text-muted-foreground">$0.00</span>
            </div>
            <div className="border-t border-border pt-2 flex justify-between text-sm">
              <span className="text-muted-foreground">Remaining Balance</span>
              <span className={`font-medium ${remainingBalance < 0 ? "text-danger" : ""}`}>
                ${formatNumber(Math.max(0, remainingBalance), 2)}
              </span>
            </div>
          </div>

          {/* Warning */}
          {withdrawAmount > balance && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-danger/10 border border-danger/20">
              <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
              <p className="text-xs text-danger">Insufficient balance for this withdrawal.</p>
            </div>
          )}

          {/* Withdraw Button */}
          <Button
            onClick={handleWithdraw}
            disabled={loading || !amount || withdrawAmount <= 0 || withdrawAmount > balance || !address}
            variant="destructive"
            className="w-full h-12 text-base font-semibold"
          >
            {loading ? "Processing..." : `Withdraw $${amount || "0"}`}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
};
