import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { Download, Copy, Check, Wallet } from "lucide-react";
import { toast } from "sonner";

interface DepositModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  onSuccess?: () => void;
}

export const DepositModal = ({ open, setOpen, userId, onSuccess }: DepositModalProps) => {
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Demo deposit address
  const depositAddress = "0x1a2b3c4d5e6f7890abcdef1234567890abcdef12";

  const handleDeposit = async () => {
    const depositAmount = parseFloat(amount);
    if (!depositAmount || depositAmount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    setLoading(true);
    try {
      // Get current balance
      const { data: profile, error: fetchError } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .maybeSingle();

      if (fetchError || !profile) {
        toast.error("Failed to fetch balance");
        setLoading(false);
        return;
      }

      const currentBalance = parseFloat(String(profile.balance || 0));
      const newBalance = currentBalance + depositAmount;

      // Update balance
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ balance: newBalance })
        .eq("id", userId);

      if (updateError) {
        toast.error("Deposit failed");
        setLoading(false);
        return;
      }

      toast.success(`$${formatNumber(depositAmount, 2)} deposited successfully!`);
      setAmount("");
      setOpen(false);
      onSuccess?.();
    } catch (error) {
      toast.error("Deposit failed");
    }
    setLoading(false);
  };

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(depositAddress);
    setCopied(true);
    toast.success("Address copied!");
    setTimeout(() => setCopied(false), 2000);
  };

  const quickAmounts = [100, 500, 1000, 5000];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" className="max-h-[85vh] rounded-t-3xl px-4 pt-0 pb-0 bg-background border-border flex flex-col">
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-2 shrink-0">
          <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
        </div>

        <SheetHeader className="text-left mb-3 shrink-0">
          <SheetTitle className="flex items-center gap-2 text-lg">
            <Download className="w-5 h-5 text-primary" />
            Deposit Funds
          </SheetTitle>
        </SheetHeader>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto min-h-0">
          <div className="space-y-4 pb-4">
            {/* Amount Input */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Amount (USD)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">$</span>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="pl-7 text-xl font-bold h-12 bg-card border-border"
                />
              </div>
            </div>

            {/* Quick Amounts */}
            <div className="flex gap-1.5">
              {quickAmounts.map((qa) => (
                <button
                  key={qa}
                  onClick={() => setAmount(String(qa))}
                  className="flex-1 py-2 rounded-lg bg-card border border-border text-xs font-medium hover:bg-muted/50 transition-colors"
                >
                  ${qa}
                </button>
              ))}
            </div>

            {/* Deposit Address */}
            <div className="p-3 rounded-xl bg-card border border-border">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-muted-foreground">Deposit Address</span>
                <button
                  onClick={handleCopyAddress}
                  className="flex items-center gap-1 text-xs text-primary"
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="text-[10px] font-mono text-foreground break-all">{depositAddress}</p>
            </div>

            {/* Info */}
            <div className="flex items-start gap-2 p-2 rounded-lg bg-primary/10 border border-primary/20">
              <Wallet className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <p className="text-[10px] text-muted-foreground">
                For demo purposes, deposits are instant.
              </p>
            </div>
          </div>
        </div>

        {/* Sticky Button */}
        <div className="shrink-0 py-4 border-t border-border bg-background">
          <Button
            onClick={handleDeposit}
            disabled={loading || !amount || parseFloat(amount) <= 0}
            className="w-full h-12 text-base font-semibold"
          >
            {loading ? "Processing..." : `Deposit $${amount || "0"}`}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
};
