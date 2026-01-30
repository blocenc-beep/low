import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { ArrowLeftRight, User, AlertTriangle, Check } from "lucide-react";
import { toast } from "sonner";

interface TransferModalProps {
  open: boolean;
  setOpen: (open: boolean) => void;
  userId: string;
  balance: number;
  onSuccess?: () => void;
}

export const TransferModal = ({ open, setOpen, userId, balance, onSuccess }: TransferModalProps) => {
  const [amount, setAmount] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [recipientFound, setRecipientFound] = useState<boolean | null>(null);

  const handleCheckRecipient = async (email: string) => {
    setRecipientEmail(email);
    if (!email || email.length < 5) {
      setRecipientFound(null);
      return;
    }

    // Check if recipient exists
    const { data: recipient } = await supabase
      .from("profiles")
      .select("id, email")
      .eq("email", email)
      .neq("id", userId)
      .maybeSingle();

    setRecipientFound(!!recipient);
  };

  const handleTransfer = async () => {
    const transferAmount = parseFloat(amount);
    if (!transferAmount || transferAmount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    if (transferAmount > balance) {
      toast.error("Insufficient balance");
      return;
    }

    if (!recipientEmail) {
      toast.error("Enter recipient email");
      return;
    }

    setLoading(true);
    try {
      // Find recipient
      const { data: recipient, error: recipientError } = await supabase
        .from("profiles")
        .select("id, balance, email")
        .eq("email", recipientEmail)
        .neq("id", userId)
        .maybeSingle();

      if (recipientError || !recipient) {
        toast.error("Recipient not found");
        setLoading(false);
        return;
      }

      // Deduct from sender
      const { error: senderError } = await supabase
        .from("profiles")
        .update({ balance: balance - transferAmount })
        .eq("id", userId);

      if (senderError) {
        toast.error("Transfer failed");
        setLoading(false);
        return;
      }

      // Add to recipient
      const recipientBalance = parseFloat(String(recipient.balance || 0));
      const { error: recipientUpdateError } = await supabase
        .from("profiles")
        .update({ balance: recipientBalance + transferAmount })
        .eq("id", recipient.id);

      if (recipientUpdateError) {
        // Rollback sender balance
        await supabase
          .from("profiles")
          .update({ balance: balance })
          .eq("id", userId);
        toast.error("Transfer failed");
        setLoading(false);
        return;
      }

      toast.success(`$${formatNumber(transferAmount, 2)} sent to ${recipientEmail}!`);
      setAmount("");
      setRecipientEmail("");
      setRecipientFound(null);
      setOpen(false);
      onSuccess?.();
    } catch (error) {
      toast.error("Transfer failed");
    }
    setLoading(false);
  };

  const transferAmount = parseFloat(amount) || 0;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom" className="h-[70vh] rounded-t-3xl px-6 pt-0 pb-6 bg-background border-border">
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-4">
          <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
        </div>

        <SheetHeader className="text-left mb-6">
          <SheetTitle className="flex items-center gap-2 text-xl">
            <ArrowLeftRight className="w-5 h-5 text-primary" />
            Transfer Funds
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-5">
          {/* Available Balance */}
          <div className="p-4 rounded-xl bg-card border border-border">
            <div className="text-sm text-muted-foreground mb-1">Available Balance</div>
            <div className="text-2xl font-bold text-foreground">${formatNumber(balance, 2)}</div>
          </div>

          {/* Recipient Email */}
          <div>
            <label className="text-sm text-muted-foreground mb-2 block">Recipient Email</label>
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <Input
                type="email"
                placeholder="user@example.com"
                value={recipientEmail}
                onChange={(e) => handleCheckRecipient(e.target.value)}
                className="pl-12 h-12 bg-card border-border"
              />
              {recipientFound !== null && (
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                  {recipientFound ? (
                    <Check className="w-5 h-5 text-success" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-danger" />
                  )}
                </div>
              )}
            </div>
            {recipientFound === false && recipientEmail.length > 5 && (
              <p className="text-xs text-danger mt-1">User not found</p>
            )}
          </div>

          {/* Amount Input */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm text-muted-foreground">Amount (USD)</label>
              <button
                onClick={() => setAmount(String(balance))}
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

          {/* Warning */}
          {transferAmount > balance && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-danger/10 border border-danger/20">
              <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
              <p className="text-xs text-danger">Insufficient balance for this transfer.</p>
            </div>
          )}

          {/* Transfer Button */}
          <Button
            onClick={handleTransfer}
            disabled={loading || !amount || transferAmount <= 0 || transferAmount > balance || !recipientFound}
            className="w-full h-12 text-base font-semibold"
          >
            {loading ? "Processing..." : `Send $${amount || "0"}`}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
};
