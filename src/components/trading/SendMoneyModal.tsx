import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Send, Search } from "lucide-react";

const TRANSFER_FEE = 5; // $5 fixed fee

export const SendMoneyModal = ({ userId, open, setOpen }: { userId: string; open: boolean; setOpen: (open: boolean) => void }) => {
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [senderBalance, setSenderBalance] = useState(0);

  useEffect(() => {
    if (open && userId) {
      loadSenderBalance();
    }
  }, [open, userId]);

  const loadSenderBalance = async () => {
    const { data } = await supabase
      .from("profiles")
      .select("balance")
      .eq("id", userId)
      .single();
    
    if (data) {
      setSenderBalance(parseFloat(String(data.balance || 0)));
    }
  };

  const handleSend = async () => {
    if (!email.trim()) {
      toast.error("Please enter recipient email");
      return;
    }

    const sendAmount = parseFloat(amount);
    if (!sendAmount || sendAmount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    const totalDeducted = sendAmount + TRANSFER_FEE;
    if (totalDeducted > senderBalance) {
      toast.error(`Insufficient balance (need $${totalDeducted.toFixed(2)} including $${TRANSFER_FEE} fee)`);
      return;
    }

    setLoading(true);

    try {
      // Find receiver by email
      const { data: receiverProfile, error: findError } = await supabase
        .from("profiles")
        .select("id, balance, email")
        .eq("email", email.trim().toLowerCase())
        .single();

      if (findError || !receiverProfile) {
        toast.error("User not found with that email");
        setLoading(false);
        return;
      }

      if (receiverProfile.id === userId) {
        toast.error("Cannot send money to yourself");
        setLoading(false);
        return;
      }

      // Get fresh sender balance
      const { data: freshSender } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .single();

      if (!freshSender) {
        toast.error("Failed to verify balance");
        setLoading(false);
        return;
      }

      const currentSenderBalance = parseFloat(String(freshSender.balance || 0));
      const totalDeducted = sendAmount + TRANSFER_FEE;
      if (currentSenderBalance < totalDeducted) {
        toast.error(`Insufficient balance (need $${totalDeducted.toFixed(2)} including $${TRANSFER_FEE} fee)`);
        setLoading(false);
        return;
      }

      const receiverBalance = parseFloat(String(receiverProfile.balance || 0));

      // Deduct from sender (amount + fee)
      const { error: deductError } = await supabase
        .from("profiles")
        .update({ balance: currentSenderBalance - totalDeducted })
        .eq("id", userId);

      if (deductError) {
        console.error("Deduct error:", deductError);
        toast.error("Failed to send money");
        setLoading(false);
        return;
      }

      // Add to receiver
      const { error: addError } = await supabase
        .from("profiles")
        .update({ balance: receiverBalance + sendAmount })
        .eq("id", receiverProfile.id);

      if (addError) {
        console.error("Add error:", addError);
        // Rollback sender deduction
        await supabase
          .from("profiles")
          .update({ balance: currentSenderBalance })
          .eq("id", userId);
        toast.error("Failed to send money");
        setLoading(false);
        return;
      }

      toast.success(`Successfully sent $${sendAmount.toFixed(2)} to ${receiverProfile.email}`);
      setOpen(false);
      setAmount("");
      setEmail("");
    } catch (error) {
      console.error("Send error:", error);
      const appError = error as { message?: string };
      toast.error(appError.message || "Failed to send money");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Send className="h-5 w-5" />
            Send Money
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="text-sm text-muted-foreground">
            Available Balance: <span className="text-foreground font-medium">${senderBalance.toFixed(2)}</span>
          </div>
          
          <div>
            <label className="text-sm font-medium mb-2 block">Recipient Email</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="email"
                placeholder="Enter recipient's email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div>
            <label className="text-sm font-medium mb-2 block">Amount (USD)</label>
            <Input
              type="number"
              placeholder="0.00"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          {parseFloat(amount) > 0 && (
            <div className="p-3 bg-secondary/50 rounded-lg text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount to send:</span>
                <span className="font-medium">${parseFloat(amount).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Transfer Fee:</span>
                <span className="font-medium text-destructive">+${TRANSFER_FEE.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-1">
                <span className="text-muted-foreground">Total Deducted:</span>
                <span className="font-bold">${(parseFloat(amount) + TRANSFER_FEE).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Balance after:</span>
                <span className="font-medium">${(senderBalance - parseFloat(amount || "0") - TRANSFER_FEE).toFixed(2)}</span>
              </div>
            </div>
          )}

          <Button 
            onClick={handleSend} 
            disabled={loading || !email.trim() || !parseFloat(amount) || (parseFloat(amount) + TRANSFER_FEE) > senderBalance} 
            className="w-full"
          >
            <Send className="h-4 w-4 mr-2" />
            {loading ? "Sending..." : `Send $${parseFloat(amount || "0").toFixed(2)}`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};