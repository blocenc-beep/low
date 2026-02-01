import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { ArrowLeft, Clock, CheckCircle2, XCircle, AlertTriangle, Wallet, Shield } from "lucide-react";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";

interface WithdrawPageProps {
  userId: string;
  balance: number;
  onClose: () => void;
  onSuccess?: () => void;
}

interface WithdrawRequest {
  id: string;
  amount: number;
  fee: number;
  net_amount: number;
  network: string;
  wallet_address: string;
  status: string;
  created_at: string;
  processed_at: string | null;
}

const NETWORKS = [
  { id: "TRC20", name: "Tron (TRC20)", minWithdraw: 10, networkFee: 1 },
  { id: "ERC20", name: "Ethereum (ERC20)", minWithdraw: 50, networkFee: 15 },
  { id: "BEP20", name: "BSC (BEP20)", minWithdraw: 10, networkFee: 0.5 },
];

const PLATFORM_FEE_FIXED = 2; // $2 fixed fee
const PLATFORM_FEE_PERCENT = 0.01; // 1% fee

export const WithdrawPage = ({ userId, balance, onClose, onSuccess }: WithdrawPageProps) => {
  const [step, setStep] = useState<"form" | "confirm">("form");
  const [selectedNetwork, setSelectedNetwork] = useState(NETWORKS[0]);
  const [amount, setAmount] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [requests, setRequests] = useState<WithdrawRequest[]>([]);

  useEffect(() => {
    loadRequests();
  }, [userId]);

  const loadRequests = async () => {
    const { data } = await supabase
      .from("withdraw_requests")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(10);
    
    if (data) {
      setRequests(data as WithdrawRequest[]);
    }
  };

  const withdrawAmount = parseFloat(amount) || 0;
  const platformFee = Math.max(PLATFORM_FEE_FIXED, withdrawAmount * PLATFORM_FEE_PERCENT);
  const networkFee = selectedNetwork.networkFee;
  const totalFee = platformFee + networkFee;
  const netAmount = Math.max(0, withdrawAmount - totalFee);
  const totalDeducted = withdrawAmount;

  const handleMaxAmount = () => {
    // Calculate max considering fees
    const maxWithdraw = balance;
    setAmount(String(Math.floor(maxWithdraw * 100) / 100));
  };

  const handleSubmit = async () => {
    if (withdrawAmount < selectedNetwork.minWithdraw) {
      toast.error(`Minimum withdrawal is $${selectedNetwork.minWithdraw} for ${selectedNetwork.name}`);
      return;
    }

    if (withdrawAmount > balance) {
      toast.error("Insufficient balance");
      return;
    }

    if (!walletAddress || walletAddress.length < 20) {
      toast.error("Enter a valid wallet address");
      return;
    }

    if (netAmount <= 0) {
      toast.error("Amount too low after fees");
      return;
    }

    setLoading(true);
    try {
      // Get current balance (fresh)
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .maybeSingle();

      if (profileError || !profile) {
        toast.error("Failed to verify balance");
        setLoading(false);
        return;
      }

      const currentBalance = parseFloat(String(profile.balance || 0));
      if (withdrawAmount > currentBalance) {
        toast.error("Insufficient balance");
        setLoading(false);
        return;
      }

      // Deduct balance immediately (lock funds)
      const newBalance = currentBalance - withdrawAmount;
      const { error: balanceError } = await supabase
        .from("profiles")
        .update({ balance: newBalance })
        .eq("id", userId);

      if (balanceError) {
        toast.error("Failed to process withdrawal");
        setLoading(false);
        return;
      }

      // Create withdrawal request
      const { error: requestError } = await supabase
        .from("withdraw_requests")
        .insert({
          user_id: userId,
          amount: withdrawAmount,
          fee: totalFee,
          net_amount: netAmount,
          network: selectedNetwork.id,
          wallet_address: walletAddress,
          status: "pending"
        });

      if (requestError) {
        // Rollback balance
        await supabase
          .from("profiles")
          .update({ balance: currentBalance })
          .eq("id", userId);
        
        toast.error("Failed to submit withdrawal request");
        setLoading(false);
        return;
      }

      toast.success("Withdrawal request submitted! Funds are locked until processed.");
      setAmount("");
      setWalletAddress("");
      setStep("form");
      loadRequests();
      onSuccess?.();
    } catch (error) {
      toast.error("Failed to submit withdrawal request");
    }
    setLoading(false);
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "pending":
        return <Clock className="w-4 h-4 text-yellow-500" />;
      case "approved":
        return <CheckCircle2 className="w-4 h-4 text-success" />;
      case "rejected":
        return <XCircle className="w-4 h-4 text-danger" />;
      default:
        return <Clock className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending":
        return "text-yellow-500 bg-yellow-500/10 border-yellow-500/20";
      case "approved":
        return "text-success bg-success/10 border-success/20";
      case "rejected":
        return "text-danger bg-danger/10 border-danger/20";
      default:
        return "text-muted-foreground bg-muted border-border";
    }
  };

  return (
    <div className="fixed inset-0 bg-background z-[60] flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b border-border">
        <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted/50">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-bold">Withdraw</h1>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6 pb-32">
          {/* Balance Card */}
          <div className="p-4 rounded-xl bg-gradient-to-br from-danger/20 to-danger/5 border border-danger/20">
            <div className="flex items-center gap-3 mb-2">
              <Wallet className="w-5 h-5 text-danger" />
              <span className="text-sm text-muted-foreground">Available Balance</span>
            </div>
            <div className="text-3xl font-bold">${formatNumber(balance, 2)}</div>
          </div>

          {/* Network Selector */}
          <div>
            <label className="text-sm text-muted-foreground mb-2 block">Select Network</label>
            <div className="grid grid-cols-3 gap-2">
              {NETWORKS.map((network) => (
                <button
                  key={network.id}
                  onClick={() => setSelectedNetwork(network)}
                  className={`p-3 rounded-xl border text-center transition-colors ${
                    selectedNetwork.id === network.id
                      ? "bg-primary/10 border-primary text-primary"
                      : "bg-card border-border hover:border-primary/50"
                  }`}
                >
                  <div className="font-semibold text-sm">{network.id}</div>
                  <div className="text-xs text-muted-foreground">Min ${network.minWithdraw}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Amount Input */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm text-muted-foreground">Amount (USDT)</label>
              <button onClick={handleMaxAmount} className="text-xs text-primary font-medium">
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

          {/* Wallet Address */}
          <div>
            <label className="text-sm text-muted-foreground mb-2 block">
              Wallet Address ({selectedNetwork.name})
            </label>
            <Input
              type="text"
              placeholder={selectedNetwork.id === "TRC20" ? "T..." : "0x..."}
              value={walletAddress}
              onChange={(e) => setWalletAddress(e.target.value)}
              className="h-12 bg-card border-border font-mono text-sm"
            />
          </div>

          {/* Fee Breakdown */}
          {withdrawAmount > 0 && (
            <div className="space-y-2 p-4 rounded-xl bg-card border border-border">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Withdraw Amount</span>
                <span className="font-medium">${formatNumber(withdrawAmount, 2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Platform Fee (max of $2 or 1%)</span>
                <span className="font-medium text-danger">-${formatNumber(platformFee, 2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Network Fee ({selectedNetwork.id})</span>
                <span className="font-medium text-danger">-${formatNumber(networkFee, 2)}</span>
              </div>
              <div className="border-t border-border pt-2 flex justify-between">
                <span className="text-muted-foreground font-medium">You'll Receive</span>
                <span className={`font-bold text-lg ${netAmount > 0 ? "text-success" : "text-danger"}`}>
                  ${formatNumber(netAmount, 2)}
                </span>
              </div>
            </div>
          )}

          {/* Warnings */}
          {withdrawAmount > balance && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-danger/10 border border-danger/20">
              <AlertTriangle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
              <p className="text-xs text-danger">Insufficient balance for this withdrawal.</p>
            </div>
          )}

          {/* Security Note */}
          <div className="flex items-start gap-3 p-3 rounded-lg bg-primary/10 border border-primary/20">
            <Shield className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground">
              <p className="font-medium text-primary mb-1">Security Notice</p>
              <ul className="space-y-1">
                <li>• Funds will be locked immediately upon request</li>
                <li>• Processing time: 1-24 hours</li>
                <li>• Rejected requests will be refunded automatically</li>
              </ul>
            </div>
          </div>

          {/* Request History */}
          {requests.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-semibold text-muted-foreground">Recent Requests</h3>
              {requests.map((req) => (
                <div key={req.id} className="p-4 rounded-xl bg-card border border-border">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <span className="font-bold">${formatNumber(req.amount, 2)}</span>
                      <span className="text-sm text-muted-foreground ml-2">
                        → ${formatNumber(req.net_amount, 2)}
                      </span>
                    </div>
                    <span className={`px-2 py-1 rounded-md border text-xs font-medium flex items-center gap-1 ${getStatusColor(req.status)}`}>
                      {getStatusIcon(req.status)}
                      {req.status.charAt(0).toUpperCase() + req.status.slice(1)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>{req.network}</span>
                    <span>{new Date(req.created_at).toLocaleDateString()}</span>
                  </div>
                  <p className="text-xs font-mono text-muted-foreground mt-2 truncate">
                    To: {req.wallet_address.slice(0, 20)}...
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Fixed Withdraw Button */}
      <div className="fixed bottom-0 left-0 right-0 pt-4 px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] bg-background border-t border-border z-[70]">
        <Button
          onClick={handleSubmit}
          disabled={
            loading || 
            !amount || 
            withdrawAmount < selectedNetwork.minWithdraw || 
            withdrawAmount > balance || 
            !walletAddress ||
            netAmount <= 0
          }
          variant="destructive"
          className="w-full h-12 text-base font-semibold"
        >
          {loading ? "Processing..." : `Withdraw $${formatNumber(withdrawAmount, 2)}`}
        </Button>
      </div>
    </div>
  );
};
