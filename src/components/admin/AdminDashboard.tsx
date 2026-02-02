import { useState, useEffect, useCallback, lazy, Suspense, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { 
  CheckCircle2, 
  XCircle, 
  Clock, 
  RefreshCw, 
  ArrowLeft, 
  Search,
  Copy,
  ArrowDownCircle,
  ArrowUpCircle,
  History,
  Zap,
  PiggyBank,
  CreditCard,
  Pickaxe,
  Loader2,
  Download,
  Coins,
  Upload,
  FileSpreadsheet,
  Users
} from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Lazy load tabs for code splitting
const TxIdMatcherTab = lazy(() => import("./tabs/TxIdMatcherTab").then(m => ({ default: m.TxIdMatcherTab })));
const SavingsTab = lazy(() => import("./tabs/SavingsTab").then(m => ({ default: m.SavingsTab })));
const LoansTab = lazy(() => import("./tabs/LoansTab").then(m => ({ default: m.LoansTab })));
const MiningTab = lazy(() => import("./tabs/MiningTab").then(m => ({ default: m.MiningTab })));
const TokenRequestsTab = lazy(() => import("./tabs/TokenRequestsTab").then(m => ({ default: m.TokenRequestsTab })));
const UsersTab = lazy(() => import("./tabs/UsersTab").then(m => ({ default: m.UsersTab })));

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

const TabLoader = () => (
  <div className="flex items-center justify-center py-12">
    <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
  </div>
);

export const AdminDashboard = () => {
  const navigate = useNavigate();
  const [depositRequests, setDepositRequests] = useState<DepositRequest[]>([]);
  const [withdrawRequests, setWithdrawRequests] = useState<WithdrawRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("deposits");
  const [historySearch, setHistorySearch] = useState("");
  
  // Double-click protection ref
  const actionInProgressRef = useRef<Set<string>>(new Set());

  const loadDepositRequests = useCallback(async () => {
    const { data, error } = await supabase
      .from("deposit_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Error loading deposits:", error);
      return;
    }

    const depositsWithEmail = await Promise.all(
      (data || []).map(async (d) => {
        const { data: profile } = await supabase
          .from("profiles")
          .select("email")
          .eq("id", d.user_id)
          .maybeSingle();
        return { ...d, user_email: profile?.email || "Unknown" };
      })
    );

    setDepositRequests(depositsWithEmail);
  }, []);

  const loadWithdrawRequests = useCallback(async () => {
    const { data, error } = await supabase
      .from("withdrawal_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("Error loading withdrawals:", error);
      return;
    }

    const withdrawsWithEmail = await Promise.all(
      (data || []).map(async (w: any) => {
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
  }, []);

  const loadAllData = useCallback(async () => {
    setLoading(true);
    await Promise.all([loadDepositRequests(), loadWithdrawRequests()]);
    setLoading(false);
  }, [loadDepositRequests, loadWithdrawRequests]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const approveDeposit = async (request: DepositRequest) => {
    // Double-click guard
    if (actionInProgressRef.current.has(request.id)) {
      return;
    }
    actionInProgressRef.current.add(request.id);
    setProcessing(request.id);
    
    try {
      // Database-level protection: only update if still pending
      const { data, error } = await supabase
        .from("deposit_requests")
        .update({ status: "approved" })
        .eq("id", request.id)
        .eq("status", "pending")
        .select()
        .single();

      if (error) {
        toast.error("Failed to approve");
        return;
      }
      
      if (!data) {
        toast.warning("Already processed - refreshing...");
        loadDepositRequests();
        return;
      }
      
      // Optimistic UI update
      setDepositRequests(prev => 
        prev.map(r => r.id === request.id ? { ...r, status: 'approved' } : r)
      );
      
      toast.success(`৳${formatNumber(request.amount, 0)} approved!`);
      loadDepositRequests();
    } finally {
      actionInProgressRef.current.delete(request.id);
      setProcessing(null);
    }
  };

  const rejectDeposit = async (request: DepositRequest, asFakeTxId = false) => {
    // Double-click guard
    if (actionInProgressRef.current.has(request.id)) {
      return;
    }
    actionInProgressRef.current.add(request.id);
    setProcessing(request.id);
    
    try {
      const adminId = (await supabase.auth.getUser()).data.user?.id;
      
      // Database-level protection: only update if still pending
      const { data, error } = await supabase
        .from("deposit_requests")
        .update({ 
          status: "rejected",
          admin_notes: asFakeTxId ? "Rejected: Fake/Invalid TxID" : "Rejected by admin"
        })
        .eq("id", request.id)
        .eq("status", "pending")
        .select()
        .single();

      if (!data) {
        toast.warning("Already processed - refreshing...");
        loadDepositRequests();
        return;
      }

      if (!error) {
        // If rejected as Fake TxID, increment strike count
        if (asFakeTxId && adminId) {
          const { data: strikeResult } = await supabase.rpc('increment_fake_txid_count', {
            p_user_id: request.user_id,
            p_admin_id: adminId,
            p_reason: `Fake TxID: ${request.transaction_id}`
          });
          
          const result = strikeResult as { fake_txid_count: number; is_suspended: boolean } | null;
          if (result?.is_suspended) {
            toast.warning(`User suspended! (${result.fake_txid_count} fake TxID strikes)`);
          } else if (result) {
            toast.info(`Strike ${result.fake_txid_count}/3 for fake TxID`);
          }
        }
        
        setDepositRequests(prev => 
          prev.map(r => r.id === request.id ? { ...r, status: 'rejected' } : r)
        );
        toast.success(asFakeTxId ? "Rejected as Fake TxID" : "Rejected");
        loadDepositRequests();
      }
    } finally {
      actionInProgressRef.current.delete(request.id);
      setProcessing(null);
    }
  };

  const approveWithdraw = async (request: WithdrawRequest) => {
    // Double-click guard
    if (actionInProgressRef.current.has(request.id)) {
      return;
    }
    actionInProgressRef.current.add(request.id);
    setProcessing(request.id);
    
    try {
      // Database-level protection: only update if still pending
      const { data, error } = await supabase
        .from("withdrawal_requests")
        .update({ status: "approved" })
        .eq("id", request.id)
        .eq("status", "pending")
        .select()
        .single();

      if (!data) {
        toast.warning("Already processed - refreshing...");
        loadWithdrawRequests();
        return;
      }

      if (!error) {
        setWithdrawRequests(prev => 
          prev.map(r => r.id === request.id ? { ...r, status: 'approved' } : r)
        );
        toast.success(`৳${formatNumber(request.amount, 0)} approved!`);
        loadWithdrawRequests();
      }
    } finally {
      actionInProgressRef.current.delete(request.id);
      setProcessing(null);
    }
  };

  const rejectWithdraw = async (request: WithdrawRequest) => {
    // Double-click guard
    if (actionInProgressRef.current.has(request.id)) {
      return;
    }
    actionInProgressRef.current.add(request.id);
    setProcessing(request.id);
    
    try {
      // Database-level protection: only update if still pending
      const { data, error } = await supabase
        .from("withdrawal_requests")
        .update({ status: "rejected" })
        .eq("id", request.id)
        .eq("status", "pending")
        .select()
        .single();

      if (!data) {
        toast.warning("Already processed - refreshing...");
        loadWithdrawRequests();
        return;
      }

      if (!error) {
        setWithdrawRequests(prev => 
          prev.map(r => r.id === request.id ? { ...r, status: 'rejected' } : r)
        );
        toast.success("Rejected");
        loadWithdrawRequests();
      }
    } finally {
      actionInProgressRef.current.delete(request.id);
      setProcessing(null);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  };

  // Excel Export Functions
  const exportDepositsToExcel = () => {
    const data = depositRequests.map(req => ({
      "Date": new Date(req.created_at).toLocaleString(),
      "Email": req.user_email || "",
      "Amount": req.amount,
      "Network": req.network,
      "TxID": req.transaction_id || "",
      "Status": req.status,
      "Notes": req.admin_notes || ""
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Deposits");
    
    // Auto-size columns
    const colWidths = [
      { wch: 20 }, // Date
      { wch: 25 }, // Email
      { wch: 12 }, // Amount
      { wch: 10 }, // Network
      { wch: 30 }, // TxID
      { wch: 10 }, // Status
      { wch: 30 }, // Notes
    ];
    worksheet["!cols"] = colWidths;

    XLSX.writeFile(workbook, `deposits_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success("Deposits exported!");
  };

  const exportWithdrawalsToExcel = () => {
    const data = withdrawRequests.map(req => ({
      "Date": new Date(req.created_at).toLocaleString(),
      "Email": req.user_email || "",
      "Amount": req.amount,
      "Fee": req.fee,
      "Net Amount": req.net_amount,
      "Network": req.network,
      "Wallet": req.wallet_address,
      "Status": req.status,
      "Notes": req.admin_notes || ""
    }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Withdrawals");
    
    // Auto-size columns
    const colWidths = [
      { wch: 20 }, // Date
      { wch: 25 }, // Email
      { wch: 12 }, // Amount
      { wch: 10 }, // Fee
      { wch: 12 }, // Net Amount
      { wch: 10 }, // Network
      { wch: 40 }, // Wallet
      { wch: 10 }, // Status
      { wch: 30 }, // Notes
    ];
    worksheet["!cols"] = colWidths;

    XLSX.writeFile(workbook, `withdrawals_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success("Withdrawals exported!");
  };

  // Handle Excel upload for auto-matching withdrawals
  const handleWithdrawExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);

      // Extract wallet addresses from Excel (look for common column names)
      const walletAddresses: string[] = [];
      for (const row of jsonData) {
        const wallet = row["Wallet"] || row["wallet"] || row["wallet_address"] || 
                       row["Wallet Address"] || row["address"] || row["Address"] ||
                       Object.values(row).find(v => 
                         typeof v === "string" && v.length >= 20 && /^[A-Za-z0-9]+$/.test(v)
                       );
        if (wallet && typeof wallet === "string") {
          walletAddresses.push(wallet.trim().toLowerCase());
        }
      }

      if (walletAddresses.length === 0) {
        toast.error("No wallet addresses found in Excel");
        return;
      }

      // Match with pending withdrawals
      let matchedCount = 0;
      for (const req of pendingWithdraws) {
        const reqWallet = req.wallet_address?.toLowerCase().trim();
        if (reqWallet && walletAddresses.includes(reqWallet)) {
          // Auto-approve this withdrawal
          const { error } = await supabase
            .from("withdraw_requests")
            .update({ status: "approved", admin_notes: "Auto-matched from Excel" })
            .eq("id", req.id)
            .eq("status", "pending");
          
          if (!error) {
            matchedCount++;
          }
        }
      }

      if (matchedCount > 0) {
        toast.success(`✓ ${matchedCount} withdrawal(s) auto-confirmed!`);
        loadWithdrawRequests();
      } else {
        toast.info("No matching pending withdrawals found");
      }

      // Reset file input
      e.target.value = "";
    } catch (error) {
      console.error("Excel parse error:", error);
      toast.error("Failed to parse Excel file");
    }
  };

  // Separate pending from history
  const pendingDeposits = depositRequests.filter(r => r.status === "pending");
  const historyDeposits = depositRequests.filter(r => r.status !== "pending");
  const pendingWithdraws = withdrawRequests.filter(r => r.status === "pending");
  const historyWithdraws = withdrawRequests.filter(r => r.status !== "pending");

  // Filter history by search
  const filteredDepositHistory = historyDeposits.filter(d => 
    !historySearch || 
    d.transaction_id?.toLowerCase().includes(historySearch.toLowerCase()) ||
    d.user_email?.toLowerCase().includes(historySearch.toLowerCase()) ||
    d.amount.toString().includes(historySearch)
  );

  const filteredWithdrawHistory = historyWithdraws.filter(w => 
    !historySearch || 
    w.wallet_address?.toLowerCase().includes(historySearch.toLowerCase()) ||
    w.user_email?.toLowerCase().includes(historySearch.toLowerCase()) ||
    w.amount.toString().includes(historySearch)
  );

  // Compact Order Card Component
  const OrderCard = ({ 
    type, 
    amount, 
    email, 
    network, 
    txId, 
    wallet,
    date, 
    status,
    onApprove,
    onReject,
    onRejectAsFake,
    isProcessing
  }: {
    type: 'deposit' | 'withdraw';
    amount: number;
    email: string;
    network: string;
    txId?: string | null;
    wallet?: string;
    date: string;
    status: string;
    onApprove?: () => void;
    onReject?: () => void;
    onRejectAsFake?: () => void;
    isProcessing?: boolean;
  }) => {
    const isPending = status === "pending";
    const isApproved = status === "approved" || status === "confirmed";

    return (
      <div className={`p-3 rounded-lg border transition-all ${
        isPending 
          ? "bg-card border-border" 
          : isApproved 
            ? "bg-success/5 border-success/20" 
            : "bg-destructive/5 border-destructive/20"
      }`}>
        {/* Top Row: Amount + Status */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {type === 'deposit' ? (
              <ArrowDownCircle className="w-4 h-4 text-success" />
            ) : (
              <ArrowUpCircle className="w-4 h-4 text-destructive" />
            )}
            <span className={`font-bold ${type === 'deposit' ? 'text-success' : 'text-destructive'}`}>
              {type === 'deposit' ? '+' : '-'}৳{formatNumber(amount, 0)}
            </span>
          </div>
          
          {isPending ? (
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-success hover:bg-success/10"
                onClick={onApprove}
                disabled={isProcessing}
              >
                <CheckCircle2 className="w-4 h-4" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-destructive hover:bg-destructive/10"
                onClick={onReject}
                disabled={isProcessing}
              >
                <XCircle className="w-4 h-4" />
              </Button>
              {/* Fake TxID button - only for deposits */}
              {onRejectAsFake && type === 'deposit' && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-1 text-orange-500 hover:bg-orange-500/10 text-[10px]"
                  onClick={onRejectAsFake}
                  disabled={isProcessing}
                  title="Reject as Fake TxID (adds strike)"
                >
                  Fake
                </Button>
              )}
            </div>
          ) : (
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              isApproved 
                ? "bg-success/20 text-success" 
                : "bg-destructive/20 text-destructive"
            }`}>
              {isApproved ? "Done" : "Cancelled"}
            </span>
          )}
        </div>

        {/* Info Grid */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <div className="flex items-center gap-1 text-muted-foreground truncate">
            <span className="truncate">{email}</span>
          </div>
          <div className="text-right text-muted-foreground">
            {new Date(date).toLocaleDateString()}
          </div>
          
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground">{network}</span>
          </div>
          
          {txId && (
            <div className="flex items-center justify-end gap-1">
              <span className="font-mono truncate max-w-[80px]">{txId}</span>
              <button 
                onClick={() => copyToClipboard(txId, "TxID")}
                className="p-0.5 hover:bg-muted rounded"
              >
                <Copy className="w-3 h-3 text-muted-foreground" />
              </button>
            </div>
          )}
        </div>

        {/* Wallet for withdrawals */}
        {wallet && (
          <div className="mt-2 flex items-center gap-1 text-xs">
            <span className="font-mono text-muted-foreground truncate flex-1">{wallet}</span>
            <button 
              onClick={() => copyToClipboard(wallet, "Wallet")}
              className="p-0.5 hover:bg-muted rounded shrink-0"
            >
              <Copy className="w-3 h-3 text-muted-foreground" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-screen bg-background flex flex-col">
      {/* Minimal Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigate("/")}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <h1 className="font-semibold">Control Center</h1>
        </div>
        <Button 
          variant="ghost" 
          size="icon" 
          className="h-8 w-8"
          onClick={loadAllData} 
          disabled={loading}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {/* Quick Stats */}
      <div className="flex gap-2 p-3">
        <div className="flex-1 p-2.5 rounded-lg bg-success/10 border border-success/20">
          <div className="flex items-center gap-1.5 text-success">
            <ArrowDownCircle className="w-4 h-4" />
            <span className="text-lg font-bold">{pendingDeposits.length}</span>
          </div>
          <span className="text-[10px] text-muted-foreground">Deposits</span>
        </div>
        <div className="flex-1 p-2.5 rounded-lg bg-destructive/10 border border-destructive/20">
          <div className="flex items-center gap-1.5 text-destructive">
            <ArrowUpCircle className="w-4 h-4" />
            <span className="text-lg font-bold">{pendingWithdraws.length}</span>
          </div>
          <span className="text-[10px] text-muted-foreground">Withdraws</span>
        </div>
      </div>

      {/* Main Tabs - 8 Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        <TabsList className="mx-3 grid grid-cols-8 h-10">
          <TabsTrigger value="deposits" className="text-xs p-0 gap-0.5 flex-col h-full">
            <ArrowDownCircle className="w-4 h-4" />
            <span className="text-[9px]">Dep</span>
          </TabsTrigger>
          <TabsTrigger value="withdrawals" className="text-xs p-0 gap-0.5 flex-col h-full">
            <ArrowUpCircle className="w-4 h-4" />
            <span className="text-[9px]">With</span>
          </TabsTrigger>
          <TabsTrigger value="users" className="text-xs p-0 gap-0.5 flex-col h-full">
            <Users className="w-4 h-4" />
            <span className="text-[9px]">Users</span>
          </TabsTrigger>
          <TabsTrigger value="tokens" className="text-xs p-0 gap-0.5 flex-col h-full">
            <Coins className="w-4 h-4" />
            <span className="text-[9px]">Token</span>
          </TabsTrigger>
          <TabsTrigger value="matcher" className="text-xs p-0 gap-0.5 flex-col h-full">
            <Zap className="w-4 h-4" />
            <span className="text-[9px]">Match</span>
          </TabsTrigger>
          <TabsTrigger value="savings" className="text-xs p-0 gap-0.5 flex-col h-full">
            <PiggyBank className="w-4 h-4" />
            <span className="text-[9px]">Save</span>
          </TabsTrigger>
          <TabsTrigger value="loans" className="text-xs p-0 gap-0.5 flex-col h-full">
            <CreditCard className="w-4 h-4" />
            <span className="text-[9px]">Loan</span>
          </TabsTrigger>
          <TabsTrigger value="mining" className="text-xs p-0 gap-0.5 flex-col h-full">
            <Pickaxe className="w-4 h-4" />
            <span className="text-[9px]">Mine</span>
          </TabsTrigger>
        </TabsList>

        {/* Deposits Tab */}
        <TabsContent value="deposits" className="flex-1 overflow-hidden m-0 flex flex-col">
          <ScrollArea className="flex-1">
            <div className="p-3 space-y-4">
              {/* Pending Section */}
              {pendingDeposits.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Clock className="w-3.5 h-3.5 text-yellow-500" />
                    <span className="text-xs font-medium text-muted-foreground">
                      PENDING ({pendingDeposits.length})
                    </span>
                  </div>
                  <div className="space-y-2">
                    {pendingDeposits.map((req) => (
                      <OrderCard
                        key={req.id}
                        type="deposit"
                        amount={req.amount}
                        email={req.user_email || ""}
                        network={req.network}
                        txId={req.transaction_id}
                        date={req.created_at}
                        status={req.status}
                        onApprove={() => approveDeposit(req)}
                        onReject={() => rejectDeposit(req)}
                        onRejectAsFake={() => rejectDeposit(req, true)}
                        isProcessing={processing === req.id}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* History Section */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <History className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-xs font-medium text-muted-foreground">
                      HISTORY ({historyDeposits.length})
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 gap-1 text-xs"
                    onClick={exportDepositsToExcel}
                    disabled={depositRequests.length === 0}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Excel
                  </Button>
                </div>
                
                {/* Search */}
                <div className="relative mb-2">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search TxID, email, amount..."
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>

                {filteredDepositHistory.length === 0 ? (
                  <div className="text-center py-6 text-xs text-muted-foreground">
                    No history found
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredDepositHistory.slice(0, 20).map((req) => (
                      <OrderCard
                        key={req.id}
                        type="deposit"
                        amount={req.amount}
                        email={req.user_email || ""}
                        network={req.network}
                        txId={req.transaction_id}
                        date={req.created_at}
                        status={req.status}
                      />
                    ))}
                  </div>
                )}
              </div>

              {loading && (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  Loading...
                </div>
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* Withdrawals Tab */}
        <TabsContent value="withdrawals" className="flex-1 overflow-hidden m-0 flex flex-col">
          <ScrollArea className="flex-1">
            <div className="p-3 space-y-4">
              {/* Excel Upload for Auto-Match */}
              <div className="p-3 rounded-lg bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20">
                <div className="flex items-center gap-2 mb-2">
                  <Upload className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium">Auto-Match from Excel</span>
                </div>
                <p className="text-xs text-muted-foreground mb-2">
                  Upload Excel with wallet addresses to auto-confirm matching pending withdrawals
                </p>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleWithdrawExcelUpload}
                  className="hidden"
                  id="withdraw-excel-upload"
                />
                <label htmlFor="withdraw-excel-upload">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 text-xs cursor-pointer"
                    asChild
                  >
                    <span>
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Upload Excel
                    </span>
                  </Button>
                </label>
              </div>

              {/* Pending Section */}
              {pendingWithdraws.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Clock className="w-3.5 h-3.5 text-yellow-500" />
                    <span className="text-xs font-medium text-muted-foreground">
                      PENDING ({pendingWithdraws.length})
                    </span>
                  </div>
                  <div className="space-y-2">
                    {pendingWithdraws.map((req) => (
                      <OrderCard
                        key={req.id}
                        type="withdraw"
                        amount={req.amount}
                        email={req.user_email || ""}
                        network={req.network}
                        wallet={req.wallet_address}
                        date={req.created_at}
                        status={req.status}
                        onApprove={() => approveWithdraw(req)}
                        onReject={() => rejectWithdraw(req)}
                        isProcessing={processing === req.id}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* History Section */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <History className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-xs font-medium text-muted-foreground">
                      HISTORY ({historyWithdraws.length})
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 gap-1 text-xs"
                    onClick={exportWithdrawalsToExcel}
                    disabled={withdrawRequests.length === 0}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Excel
                  </Button>
                </div>
                
                {/* Search */}
                <div className="relative mb-2">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search wallet, email, amount..."
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>

                {filteredWithdrawHistory.length === 0 ? (
                  <div className="text-center py-6 text-xs text-muted-foreground">
                    No history found
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredWithdrawHistory.slice(0, 20).map((req) => (
                      <OrderCard
                        key={req.id}
                        type="withdraw"
                        amount={req.amount}
                        email={req.user_email || ""}
                        network={req.network}
                        wallet={req.wallet_address}
                        date={req.created_at}
                        status={req.status}
                      />
                    ))}
                  </div>
                )}
              </div>

              {loading && (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  Loading...
                </div>
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* Token Requests Tab */}
        <TabsContent value="tokens" className="flex-1 overflow-hidden m-0">
          <Suspense fallback={<TabLoader />}>
            <TokenRequestsTab />
          </Suspense>
        </TabsContent>

        {/* Matcher Tab */}
        <TabsContent value="matcher" className="flex-1 overflow-hidden m-0">
          <Suspense fallback={<TabLoader />}>
            <TxIdMatcherTab />
          </Suspense>
        </TabsContent>

        {/* Savings Tab */}
        <TabsContent value="savings" className="flex-1 overflow-hidden m-0">
          <Suspense fallback={<TabLoader />}>
            <SavingsTab />
          </Suspense>
        </TabsContent>

        {/* Loans Tab */}
        <TabsContent value="loans" className="flex-1 overflow-hidden m-0">
          <Suspense fallback={<TabLoader />}>
            <LoansTab />
          </Suspense>
        </TabsContent>

        {/* Mining Tab */}
        <TabsContent value="mining" className="flex-1 overflow-hidden m-0">
          <Suspense fallback={<TabLoader />}>
            <MiningTab />
          </Suspense>
        </TabsContent>

        {/* Users Tab */}
        <TabsContent value="users" className="flex-1 overflow-hidden m-0">
          <Suspense fallback={<TabLoader />}>
            <UsersTab />
          </Suspense>
        </TabsContent>
      </Tabs>
    </div>
  );
};
