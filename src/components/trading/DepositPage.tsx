import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { ArrowLeft, Copy, Check, Clock, CheckCircle2, XCircle, Wallet, QrCode, AlertTriangle, ShieldX } from "lucide-react";
import { toast } from "sonner";

import { validateTxId, getTxIdFormatHint } from "@/lib/txidValidation";

interface DepositPageProps {
  userId: string;
  onClose: () => void;
  onSuccess?: () => void;
}

interface DepositRequest {
  id: string;
  amount: number;
  network: string;
  transaction_id: string | null;
  status: string;
  created_at: string;
  confirmed_at: string | null;
}

const NETWORKS = [
  { id: "TRC20", name: "Tron (TRC20)", address: "TXkQ7dYsVGcFh8oQ9KxNmZzLpJDWN2VxQV", fee: "1 USDT" },
  { id: "ERC20", name: "Ethereum (ERC20)", address: "0x742d35Cc6634C0532925a3b844Bc9e7595f8dEaB", fee: "~$15" },
  { id: "BEP20", name: "BSC (BEP20)", address: "0x742d35Cc6634C0532925a3b844Bc9e7595f8dEaB", fee: "~$0.50" },
];

export const DepositPage = ({ userId, onClose, onSuccess }: DepositPageProps) => {
  const [step, setStep] = useState<"network" | "details" | "confirm">("network");
  const [selectedNetwork, setSelectedNetwork] = useState<typeof NETWORKS[0] | null>(null);
  const [amount, setAmount] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [txIdError, setTxIdError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [requests, setRequests] = useState<DepositRequest[]>([]);
  const [isRestricted, setIsRestricted] = useState(false);
  const [restrictionReason, setRestrictionReason] = useState<string | null>(null);

  useEffect(() => {
    loadRequests();
    checkRestriction();
  }, [userId]);

  // Check if user is restricted from deposits
  const checkRestriction = async () => {
    const { data, error } = await supabase.rpc('check_user_deposit_restriction', {
      p_user_id: userId
    });
    if (!error && data) {
      const result = data as { is_restricted: boolean; reason?: string };
      if (result.is_restricted) {
        setIsRestricted(true);
        setRestrictionReason(result.reason || "Account restricted");
      }
    }
  };

  const loadRequests = async () => {
    const { data } = await supabase
      .from("deposit_requests")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(10);
    
    if (data) {
      setRequests(data as DepositRequest[]);
    }
  };

  const handleCopyAddress = () => {
    if (selectedNetwork) {
      navigator.clipboard.writeText(selectedNetwork.address);
      setCopied(true);
      toast.success("Address copied!");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Validate TxID on change
  const handleTxIdChange = (value: string) => {
    setTransactionId(value);
    if (value.length >= 3) {
      const validation = validateTxId(value, selectedNetwork?.id);
      if (!validation.isValid) {
        setTxIdError(validation.error || null);
      } else {
        setTxIdError(null);
      }
    } else {
      setTxIdError(null);
    }
  };

  const handleSubmit = async () => {
    const depositAmount = parseFloat(amount);
    if (!depositAmount || depositAmount < 10) {
      toast.error("Minimum deposit is $10");
      return;
    }

    // Validate TxID with our validator
    const txValidation = validateTxId(transactionId, selectedNetwork?.id);
    if (!txValidation.isValid) {
      toast.error(txValidation.error || "Invalid Transaction ID");
      return;
    }

    if (!selectedNetwork) {
      toast.error("Select a network");
      return;
    }

    setLoading(true);
    try {
      // Check if transaction ID already exists
      const { data: existing } = await supabase
        .from("deposit_requests")
        .select("id")
        .eq("transaction_id", transactionId)
        .maybeSingle();

      if (existing) {
        toast.error("This transaction ID has already been used");
        setLoading(false);
        return;
      }

      // Submit deposit request
      const { error } = await supabase
        .from("deposit_requests")
        .insert({
          user_id: userId,
          amount: depositAmount,
          network: selectedNetwork.id,
          wallet_address: selectedNetwork.address,
          transaction_id: transactionId,
          status: "pending"
        });

      if (error) {
        if (error.code === "23505") {
          toast.error("This transaction ID has already been used");
        } else {
          toast.error("Failed to submit deposit request");
        }
        setLoading(false);
        return;
      }

      toast.success("Deposit request submitted! Awaiting confirmation.");
      setAmount("");
      setTransactionId("");
      setStep("network");
      loadRequests();
      onSuccess?.();
    } catch (error) {
      toast.error("Failed to submit deposit request");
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

  // Show restriction banner if user is flagged
  if (isRestricted) {
    return (
      <div className="fixed inset-0 bg-background z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center gap-3 p-4 border-b border-border">
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted/50">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-bold">Deposit</h1>
        </div>

        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-center max-w-sm">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-destructive/20 flex items-center justify-center">
              <ShieldX className="w-8 h-8 text-destructive" />
            </div>
            <h2 className="text-xl font-bold text-destructive mb-2">Account Restricted</h2>
            <p className="text-muted-foreground text-sm mb-4">
              {restrictionReason || "Your deposit feature has been disabled due to suspicious activity."}
            </p>
            <p className="text-xs text-muted-foreground">
              Contact support if you believe this is an error.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-background z-[100] flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b border-border shrink-0">
        <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted/50">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-bold">Deposit</h1>
      </div>

      {/* Scrollable Content with fixed bottom padding for button */}
      <div className="flex-1 overflow-y-auto">
        <div className="p-4 space-y-4 pb-28">
          {/* Step 1: Select Network */}
          {step === "network" && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20">
                <div className="flex items-center gap-2 mb-1">
                  <Wallet className="w-4 h-4 text-primary" />
                  <span className="font-semibold text-sm">Select Network</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Choose the network you'll use to send USDT
                </p>
              </div>

              <div className="space-y-2">
                {NETWORKS.map((network) => (
                  <button
                    key={network.id}
                    onClick={() => {
                      setSelectedNetwork(network);
                      setStep("details");
                    }}
                    className="w-full p-3 rounded-xl bg-card border border-border hover:border-primary/50 transition-colors text-left"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-sm">{network.name}</div>
                        <div className="text-xs text-muted-foreground">Fee: {network.fee}</div>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <span className="text-[10px] font-bold text-primary">{network.id.slice(0, 3)}</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Deposit Details */}
          {step === "details" && selectedNetwork && (
            <div className="space-y-3">
              {/* Network Badge */}
              <div className="flex items-center gap-2">
                <button onClick={() => setStep("network")} className="text-xs text-primary">
                  ← Change
                </button>
                <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-xs font-medium">
                  {selectedNetwork.name}
                </span>
              </div>

              {/* Wallet Address - Compact */}
              <div className="p-3 rounded-xl bg-card border border-border">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-muted-foreground">Deposit Address</span>
                  <button
                    onClick={handleCopyAddress}
                    className="flex items-center gap-1 text-xs text-primary"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                
                {/* QR Placeholder - Smaller */}
                <div className="w-24 h-24 mx-auto mb-2 rounded-lg bg-white p-1.5 flex items-center justify-center">
                  <QrCode className="w-16 h-16 text-gray-800" />
                </div>

                <p className="text-[10px] font-mono text-foreground break-all text-center bg-muted/50 p-2 rounded-lg">
                  {selectedNetwork.address}
                </p>
              </div>

              {/* Amount Input - Compact */}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Amount (USDT)</label>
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
                <p className="text-[10px] text-muted-foreground mt-0.5">Minimum: $10</p>
              </div>

              {/* Transaction ID - Compact */}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Transaction ID / Hash</label>
                <Input
                  type="text"
                  placeholder="Enter your transaction hash..."
                  value={transactionId}
                  onChange={(e) => handleTxIdChange(e.target.value)}
                  className={`h-10 bg-card font-mono text-xs ${
                    txIdError ? "border-destructive focus:ring-destructive" : "border-border"
                  }`}
                />
                {txIdError ? (
                  <p className="text-[10px] text-destructive mt-0.5 flex items-center gap-1">
                    <XCircle className="w-3 h-3" />
                    {txIdError}
                  </p>
                ) : (
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {selectedNetwork ? getTxIdFormatHint(selectedNetwork.id) : "Copy the hash after sending"}
                  </p>
                )}
              </div>

              {/* Warning - Compact */}
              <div className="flex items-start gap-2 p-2 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
                <AlertTriangle className="w-4 h-4 text-yellow-500 shrink-0 mt-0.5" />
                <div className="text-[10px] text-muted-foreground">
                  <p className="font-medium text-yellow-500 mb-0.5">Important</p>
                  <ul className="space-y-0.5">
                    <li>• Send only USDT on {selectedNetwork.name}</li>
                    <li>• Wrong network = permanent loss</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Request History */}
          {requests.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-semibold text-xs text-muted-foreground">Recent Requests</h3>
              {requests.map((req) => (
                <div key={req.id} className="p-3 rounded-xl bg-card border border-border">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-sm">${formatNumber(req.amount, 2)}</span>
                    <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-medium flex items-center gap-1 ${getStatusColor(req.status)}`}>
                      {getStatusIcon(req.status)}
                      {req.status.charAt(0).toUpperCase() + req.status.slice(1)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{req.network}</span>
                    <span>{new Date(req.created_at).toLocaleDateString()}</span>
                  </div>
                  {req.transaction_id && (
                    <p className="text-[10px] font-mono text-muted-foreground mt-1 truncate">
                      TxID: {req.transaction_id.slice(0, 20)}...
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Fixed Submit Button */}
      {step === "details" && selectedNetwork && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-background border-t border-border z-[110]">
          <div className="pb-[env(safe-area-inset-bottom)]">
            <Button
              onClick={handleSubmit}
              disabled={loading || !amount || parseFloat(amount) < 10 || !transactionId || !!txIdError}
              className="w-full h-12 text-base font-semibold"
            >
              {loading ? "Submitting..." : "Submit Deposit Request"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
