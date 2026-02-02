import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/formatNumber";
import { CheckCircle2, XCircle, Clock, RefreshCw, Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
interface AdminRequestsPanelProps {
  onClose: () => void;
}

interface DepositRequest {
  id: string;
  user_id: string;
  amount: number;
  network: string;
  wallet_address: string;
  transaction_id: string | null;
  status: string;
  created_at: string;
  admin_notes: string | null;
  user_email?: string;
}

interface WithdrawRequest {
  id: string;
  user_id: string;
  amount: number;
  fee: number;
  net_amount: number;
  network: string;
  wallet_address: string;
  status: string;
  created_at: string;
  admin_notes: string | null;
  user_email?: string;
}

export const AdminRequestsPanel = ({ onClose }: AdminRequestsPanelProps) => {
  const [depositRequests, setDepositRequests] = useState<DepositRequest[]>([]);
  const [withdrawRequests, setWithdrawRequests] = useState<WithdrawRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("deposits");

  const loadRequests = async () => {
    setLoading(true);
    try {
      // Load deposit requests
      const { data: deposits, error: depositError } = await supabase
        .from("deposit_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (depositError) {
        console.error("Error loading deposits:", depositError);
      } else {
        // Get user emails for each request
        const depositsWithEmail = await Promise.all(
          (deposits || []).map(async (d) => {
            const { data: profile } = await supabase
              .from("profiles")
              .select("email")
              .eq("id", d.user_id)
              .maybeSingle();
            return { ...d, user_email: profile?.email || "Unknown" };
          })
        );
        setDepositRequests(depositsWithEmail);
      }

      // Load withdraw requests from withdrawal_requests table
      const { data: withdraws, error: withdrawError } = await supabase
        .from("withdrawal_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (withdrawError) {
        console.error("Error loading withdrawals:", withdrawError);
      } else {
        // Get user emails for each request
        const withdrawsWithEmail = await Promise.all(
          (withdraws || []).map(async (w: any) => {
            const { data: profile } = await supabase
              .from("profiles")
              .select("email")
              .eq("id", w.user_id)
              .maybeSingle();
            return { 
              ...w, 
              user_email: profile?.email || "Unknown",
              fee: 0,
              net_amount: w.amount
            };
          })
        );
        setWithdrawRequests(withdrawsWithEmail);
      }
    } catch (error) {
      console.error("Error loading requests:", error);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const approveDeposit = async (request: DepositRequest) => {
    setProcessing(request.id);
    try {
      // Update status to 'approved' - trigger will handle balance update
      const { error } = await supabase
        .from("deposit_requests")
        .update({ status: "approved" })
        .eq("id", request.id)
        .eq("status", "pending");

      if (error) {
        toast.error("Failed to approve deposit");
        setProcessing(null);
        return;
      }

      // Verify balance was updated
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", request.user_id)
        .single();

      toast.success(`Deposit of $${formatNumber(request.amount, 2)} approved! New balance: $${formatNumber(profile?.balance || 0, 2)}`);
      loadRequests();
    } catch (error) {
      toast.error("Failed to approve deposit");
    }
    setProcessing(null);
  };

  const rejectDeposit = async (request: DepositRequest) => {
    setProcessing(request.id);
    try {
      const { error } = await supabase
        .from("deposit_requests")
        .update({ status: "rejected" })
        .eq("id", request.id);

      if (error) {
        toast.error("Failed to reject deposit");
      } else {
        toast.success("Deposit rejected");
        loadRequests();
      }
    } catch (error) {
      toast.error("Failed to reject deposit");
    }
    setProcessing(null);
  };

  const approveWithdraw = async (request: WithdrawRequest) => {
    setProcessing(request.id);
    try {
      // Just update status to 'approved' - trigger will handle balance deduction
      const { error } = await supabase
        .from("withdrawal_requests")
        .update({ status: "approved" })
        .eq("id", request.id);

      if (error) {
        toast.error("Failed to approve withdrawal: " + error.message);
      } else {
        toast.success(`Withdrawal of $${formatNumber(request.amount, 2)} approved!`);
        loadRequests();
      }
    } catch (error) {
      toast.error("Failed to approve withdrawal");
    }
    setProcessing(null);
  };

  const rejectWithdraw = async (request: WithdrawRequest) => {
    setProcessing(request.id);
    try {
      // Update withdraw request status to rejected
      const { error } = await supabase
        .from("withdrawal_requests")
        .update({ status: "rejected" })
        .eq("id", request.id);

      if (error) {
        toast.error("Failed to reject withdrawal");
      } else {
        toast.success("Withdrawal rejected");
        loadRequests();
      }
    } catch (error) {
      toast.error("Failed to reject withdrawal");
    }
    setProcessing(null);
  };

  const getStatusBadge = (
    status: string, 
    onApprove?: () => void, 
    onReject?: () => void,
    isProcessing?: boolean
  ) => {
    // All statuses are now clickable with dropdown
    const getStatusStyle = () => {
      switch (status) {
        case "pending":
          return "bg-yellow-500/20 text-yellow-500 border-yellow-500/30 hover:bg-yellow-500/30";
        case "confirmed":
        case "approved":
          return "bg-success/20 text-success border-success/30 hover:bg-success/30";
        case "rejected":
        case "cancelled":
          return "bg-danger/20 text-danger border-danger/30 hover:bg-danger/30";
        default:
          return "bg-muted/20 text-muted-foreground border-muted/30 hover:bg-muted/30";
      }
    };

    const getStatusIcon = () => {
      switch (status) {
        case "pending":
          return <Clock className="w-3 h-3" />;
        case "confirmed":
        case "approved":
          return <CheckCircle2 className="w-3 h-3" />;
        case "rejected":
        case "cancelled":
          return <XCircle className="w-3 h-3" />;
        default:
          return <Clock className="w-3 h-3" />;
      }
    };

    const getStatusLabel = () => {
      switch (status) {
        case "pending":
          return "Pending";
        case "confirmed":
        case "approved":
          return "Done";
        case "rejected":
        case "cancelled":
          return "Cancel";
        default:
          return status;
      }
    };

    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button 
            className={`flex items-center gap-1 px-2 py-1 text-xs rounded-full border cursor-pointer transition-colors ${getStatusStyle()}`}
            disabled={isProcessing}
          >
            {getStatusIcon()} {isProcessing ? "Processing..." : `${getStatusLabel()} ▼`}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-36">
          <DropdownMenuItem 
            onClick={onApprove}
            className="text-success cursor-pointer"
            disabled={status === "approved" || status === "confirmed"}
          >
            <CheckCircle2 className="w-4 h-4 mr-2" />
            Done
          </DropdownMenuItem>
          <DropdownMenuItem 
            disabled={status === "pending"}
            className="text-yellow-500 cursor-pointer"
          >
            <Clock className="w-4 h-4 mr-2" />
            Pending
          </DropdownMenuItem>
          <DropdownMenuItem 
            onClick={onReject}
            className="text-danger cursor-pointer"
            disabled={status === "rejected" || status === "cancelled"}
          >
            <XCircle className="w-4 h-4 mr-2" />
            Cancel
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const pendingDeposits = depositRequests.filter(r => r.status === "pending");
  const pendingWithdraws = withdrawRequests.filter(r => r.status === "pending");

  return (
    <div className="fixed inset-0 bg-background z-50 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border">
        <h1 className="text-xl font-bold">Admin Panel</h1>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadRequests} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 p-4">
        <div className="p-4 rounded-xl bg-success/10 border border-success/20">
          <div className="flex items-center gap-2 mb-1">
            <Download className="w-4 h-4 text-success" />
            <span className="text-sm text-muted-foreground">Pending Deposits</span>
          </div>
          <div className="text-2xl font-bold text-success">{pendingDeposits.length}</div>
        </div>
        <div className="p-4 rounded-xl bg-danger/10 border border-danger/20">
          <div className="flex items-center gap-2 mb-1">
            <Upload className="w-4 h-4 text-danger" />
            <span className="text-sm text-muted-foreground">Pending Withdrawals</span>
          </div>
          <div className="text-2xl font-bold text-danger">{pendingWithdraws.length}</div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        <TabsList className="mx-4 mb-2">
          <TabsTrigger value="deposits" className="flex-1">
            Deposits ({pendingDeposits.length})
          </TabsTrigger>
          <TabsTrigger value="withdrawals" className="flex-1">
            Withdrawals ({pendingWithdraws.length})
          </TabsTrigger>
        </TabsList>

        {/* Deposits Tab */}
        <TabsContent value="deposits" className="flex-1 overflow-hidden m-0">
          <ScrollArea className="h-full">
            <div className="p-4 space-y-3">
              {loading ? (
                <div className="text-center py-12 text-muted-foreground">Loading...</div>
              ) : depositRequests.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">No deposit requests</div>
              ) : (
                depositRequests.map((request) => (
                  <div key={request.id} className="p-4 rounded-xl bg-card border border-border">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="text-lg font-bold text-success">
                          +${formatNumber(request.amount, 2)}
                        </div>
                        <div className="text-xs text-muted-foreground truncate max-w-[200px]">
                          {request.user_email}
                        </div>
                      </div>
                      {getStatusBadge(
                        request.status,
                        () => approveDeposit(request),
                        () => rejectDeposit(request),
                        processing === request.id
                      )}
                    </div>

                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Network:</span>
                        <span className="font-medium">{request.network}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">TxID:</span>
                        <span className="font-mono text-xs truncate max-w-[150px]">
                          {request.transaction_id || "N/A"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Date:</span>
                        <span>{new Date(request.created_at).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* Withdrawals Tab */}
        <TabsContent value="withdrawals" className="flex-1 overflow-hidden m-0">
          <ScrollArea className="h-full">
            <div className="p-4 space-y-3">
              {loading ? (
                <div className="text-center py-12 text-muted-foreground">Loading...</div>
              ) : withdrawRequests.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">No withdrawal requests</div>
              ) : (
                withdrawRequests.map((request) => (
                  <div key={request.id} className="p-4 rounded-xl bg-card border border-border">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="text-lg font-bold text-danger">
                          -${formatNumber(request.amount, 2)}
                        </div>
                        <div className="text-xs text-muted-foreground truncate max-w-[200px]">
                          {request.user_email}
                        </div>
                      </div>
                      {getStatusBadge(
                        request.status,
                        () => approveWithdraw(request),
                        () => rejectWithdraw(request),
                        processing === request.id
                      )}
                    </div>

                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Net Amount:</span>
                        <span className="font-medium text-success">${formatNumber(request.net_amount, 2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Fee:</span>
                        <span className="text-danger">${formatNumber(request.fee, 2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Network:</span>
                        <span className="font-medium">{request.network}</span>
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-muted-foreground">Wallet:</span>
                        <span className="font-mono text-xs break-all bg-muted/30 p-2 rounded">
                          {request.wallet_address}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Date:</span>
                        <span>{new Date(request.created_at).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  );
};
