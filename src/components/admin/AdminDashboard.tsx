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
  Users,
  AlertTriangle,
  Bot,
  Settings,
  Shield,
  BarChart3
} from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserProfileDrawer } from "./components/UserProfileDrawer";

// Lazy load tabs for code splitting
const OverviewTab = lazy(() => import("./tabs/OverviewTab").then(m => ({ default: m.OverviewTab })));
const TxIdMatcherTab = lazy(() => import("./tabs/TxIdMatcherTab").then(m => ({ default: m.TxIdMatcherTab })));
const SavingsTab = lazy(() => import("./tabs/SavingsTab").then(m => ({ default: m.SavingsTab })));
const LoansTab = lazy(() => import("./tabs/LoansTab").then(m => ({ default: m.LoansTab })));
const MiningTab = lazy(() => import("./tabs/MiningTab").then(m => ({ default: m.MiningTab })));
const TokenRequestsTab = lazy(() => import("./tabs/TokenRequestsTab").then(m => ({ default: m.TokenRequestsTab })));
const UsersTab = lazy(() => import("./tabs/UsersTab").then(m => ({ default: m.UsersTab })));
const TokensTab = lazy(() => import("./tabs/TokensTab").then(m => ({ default: m.TokensTab })));
const BotControlTab = lazy(() => import("./tabs/BotControlTab").then(m => ({ default: m.BotControlTab })));
const MarketStabilityTab = lazy(() => import("./tabs/MarketStabilityTab").then(m => ({ default: m.MarketStabilityTab })));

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
  const [activeTab, setActiveTab] = useState("overview");
  const [historySearch, setHistorySearch] = useState("");
  const [restrictedDepositIds, setRestrictedDepositIds] = useState<Set<string>>(new Set());
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [isProfileDrawerOpen, setIsProfileDrawerOpen] = useState(false);
  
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
      .from("withdraw_requests")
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
    
    // Setup realtime subscriptions for live updates
    const channel = supabase
      .channel('admin-requests-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'withdraw_requests' },
        () => {
          console.log('Withdraw request changed, reloading...');
          loadWithdrawRequests();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'deposit_requests' },
        () => {
          console.log('Deposit request changed, reloading...');
          loadDepositRequests();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadAllData, loadWithdrawRequests, loadDepositRequests]);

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
      
      // Fetch updated balance to confirm it was added
      const { data: updatedProfile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", request.user_id)
        .single();
      
      toast.success(`৳${formatNumber(request.amount, 0)} approved! Balance: ৳${formatNumber(updatedProfile?.balance || 0, 2)}`);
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
        .from("withdraw_requests")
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
        .from("withdraw_requests")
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

  // Handle Excel upload for auto-matching deposits (TxID + Amount)
  const handleDepositExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);

      // Extract TxID and Amount pairs from Excel
      const excelEntries: { txId: string; amount: number }[] = [];
      for (const row of jsonData) {
        const txId = row["TxID"] || row["txid"] || row["Transaction ID"] || row["transaction_id"] || 
                     row["TransactionID"] || row["Trx ID"] || row["trx_id"] ||
                     Object.values(row).find(v => 
                       typeof v === "string" && v.length >= 8 && /^[A-Za-z0-9]+$/.test(v)
                     );
        const amount = row["Amount"] || row["amount"] || row["AMOUNT"] || row["টাকা"] ||
                       Object.values(row).find(v => typeof v === "number" && v > 0);
        
        if (txId && typeof txId === "string" && amount) {
          excelEntries.push({ 
            txId: txId.trim().toUpperCase(), 
            amount: typeof amount === "number" ? amount : parseFloat(String(amount)) || 0
          });
        }
      }

      if (excelEntries.length === 0) {
        toast.error("No valid TxID + Amount pairs found in Excel");
        return;
      }

      // Match with pending deposits
      let matchedCount = 0;
      const newRestrictedIds = new Set<string>();
      
      for (const req of pendingDeposits) {
        const reqTxId = req.transaction_id?.trim().toUpperCase();
        const reqAmount = req.amount;
        
        // Check if this deposit matches any Excel entry (both TxID AND Amount must match)
        const match = excelEntries.find(entry => 
          entry.txId === reqTxId && Math.abs(entry.amount - reqAmount) < 1 // Allow 1 BDT tolerance
        );
        
        if (match) {
          // Auto-approve this deposit
          const { error } = await supabase
            .from("deposit_requests")
            .update({ status: "approved", admin_notes: "Auto-matched from Excel (TxID + Amount)" })
            .eq("id", req.id)
            .eq("status", "pending");
          
          if (!error) {
            matchedCount++;
          }
        } else {
          // Mark as restricted (unmatched)
          newRestrictedIds.add(req.id);
        }
      }

      // Update restricted IDs
      setRestrictedDepositIds(prev => new Set([...prev, ...newRestrictedIds]));

      if (matchedCount > 0) {
        toast.success(`✓ ${matchedCount} deposit(s) auto-confirmed!`);
      }
      
      if (newRestrictedIds.size > 0) {
        toast.warning(`⚠ ${newRestrictedIds.size} deposit(s) moved to Restricted (no match)`);
      }
      
      loadDepositRequests();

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

  // Separate restricted from regular pending
  const restrictedDeposits = pendingDeposits.filter(d => restrictedDepositIds.has(d.id));
  const normalPendingDeposits = pendingDeposits.filter(d => !restrictedDepositIds.has(d.id));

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
    userId,
    network, 
    txId, 
    wallet,
    date, 
    status,
    onApprove,
    onReject,
    onRejectAsFake,
    onUserClick,
    isProcessing
  }: {
    type: 'deposit' | 'withdraw';
    amount: number;
    email: string;
    userId: string;
    network: string;
    txId?: string | null;
    wallet?: string;
    date: string;
    status: string;
    onApprove?: () => void;
    onReject?: () => void;
    onRejectAsFake?: () => void;
    onUserClick?: () => void;
    isProcessing?: boolean;
  }) => {
    const isPending = status === "pending";
    const isApproved = status === "approved" || status === "confirmed";

    return (
      <div className={`p-3 rounded-lg border transition-all ${
        isPending 
          ? "bg-card border-border hover:border-primary/30" 
          : isApproved 
            ? "bg-success/5 border-success/20" 
            : "bg-destructive/5 border-destructive/20"
      }`}>
        {/* Top Row: Amount + Status */}
        <div className="flex items-center justify-between mb-2 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {type === 'deposit' ? (
              <ArrowDownCircle className="w-4 h-4 text-success shrink-0" />
            ) : (
              <ArrowUpCircle className="w-4 h-4 text-destructive shrink-0" />
            )}
            <span className={`font-bold text-base sm:text-lg ${type === 'deposit' ? 'text-success' : 'text-destructive'}`}>
              {type === 'deposit' ? '+' : '-'}৳{formatNumber(amount, 0)}
            </span>
          </div>
          
          {isPending ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                size="sm"
                variant="default"
                className="h-8 px-3 bg-success hover:bg-success/90 text-white touch-manipulation"
                onClick={onApprove}
                disabled={isProcessing}
              >
                <CheckCircle2 className="w-4 h-4" />
              </Button>
              <Button
                size="sm"
                variant="destructive"
                className="h-8 px-3 touch-manipulation"
                onClick={onReject}
                disabled={isProcessing}
              >
                <XCircle className="w-4 h-4" />
              </Button>
              {/* Fake TxID button - only for deposits */}
              {onRejectAsFake && type === 'deposit' && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 px-2 text-orange-500 border-orange-500/30 hover:bg-orange-500/10 text-xs touch-manipulation"
                  onClick={onRejectAsFake}
                  disabled={isProcessing}
                  title="Reject as Fake TxID (adds strike)"
                >
                  Fake
                </Button>
              )}
            </div>
          ) : (
            <span className={`text-xs px-2.5 py-1 rounded-full font-medium shrink-0 ${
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
          <div className="flex items-center gap-1 min-w-0">
            <button 
              onClick={onUserClick}
              className="text-primary hover:text-primary/80 hover:underline truncate text-left"
              title="View user profile"
            >
              {email}
            </button>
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

  const openUserProfile = (userId: string) => {
    setSelectedUserId(userId);
    setIsProfileDrawerOpen(true);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col lg:flex-row">
      {/* Desktop Sidebar - Hidden on Mobile */}
      <aside className="hidden lg:flex lg:flex-col lg:w-56 lg:shrink-0 border-r border-border bg-card/50">
        {/* Sidebar Header */}
        <div className="p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigate("/")}>
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <h1 className="font-semibold text-lg">Control Center</h1>
          </div>
        </div>

        {/* Sidebar Quick Stats */}
        <div className="p-3 space-y-2 border-b border-border">
          <div className="p-3 rounded-lg bg-success/10 border border-success/20">
            <div className="flex items-center gap-2 text-success">
              <ArrowDownCircle className="w-5 h-5" />
              <span className="text-xl font-bold">{pendingDeposits.length}</span>
            </div>
            <span className="text-xs text-muted-foreground">Pending Deposits</span>
          </div>
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20">
            <div className="flex items-center gap-2 text-destructive">
              <ArrowUpCircle className="w-5 h-5" />
              <span className="text-xl font-bold">{pendingWithdraws.length}</span>
            </div>
            <span className="text-xs text-muted-foreground">Pending Withdrawals</span>
          </div>
        </div>

        {/* Sidebar Navigation */}
        <nav className="flex-1 p-2 space-y-1">
          {[
            { value: "overview", icon: BarChart3, label: "Overview", color: "text-primary" },
            { value: "deposits", icon: ArrowDownCircle, label: "Deposits", color: "text-success" },
            { value: "withdrawals", icon: ArrowUpCircle, label: "Withdrawals", color: "text-destructive" },
            { value: "users", icon: Users, label: "Users", color: "text-primary" },
            { value: "stability", icon: Settings, label: "Trading Settings", color: "text-rose-500" },
            { value: "tokenManage", icon: Settings, label: "Token Control", color: "text-cyan-500" },
            { value: "bots", icon: Bot, label: "Bot Control", color: "text-violet-500" },
            { value: "tokens", icon: Coins, label: "Token Requests", color: "text-yellow-500" },
            { value: "matcher", icon: Zap, label: "TxID Matcher", color: "text-orange-500" },
            { value: "savings", icon: PiggyBank, label: "Savings", color: "text-emerald-500" },
            { value: "loans", icon: CreditCard, label: "Loans", color: "text-blue-500" },
            { value: "mining", icon: Pickaxe, label: "Mining", color: "text-purple-500" },
          ].map((item) => (
            <button
              key={item.value}
              onClick={() => setActiveTab(item.value)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === item.value
                  ? "bg-primary/10 text-primary"
                  : "hover:bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              <item.icon className={`w-4 h-4 ${activeTab === item.value ? "text-primary" : item.color}`} />
              {item.label}
            </button>
          ))}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-border">
          <Button 
            variant="outline" 
            size="sm"
            className="w-full gap-2"
            onClick={loadAllData} 
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh All
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-h-screen lg:min-h-0 lg:h-screen">
        {/* Mobile Header - Hidden on Desktop */}
        <div className="lg:hidden flex items-center justify-between px-3 py-2 border-b border-border bg-card/50 sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigate("/")}>
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <h1 className="font-semibold text-sm">Control Center</h1>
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

        {/* Mobile Quick Stats - 2 Column Grid */}
        <div className="lg:hidden grid grid-cols-2 gap-2 p-2">
          <div className="p-2 rounded-lg bg-success/10 border border-success/20">
            <div className="flex items-center gap-1.5 text-success">
              <ArrowDownCircle className="w-4 h-4" />
              <span className="text-lg font-bold">{pendingDeposits.length}</span>
            </div>
            <span className="text-[10px] text-muted-foreground">Deposits</span>
          </div>
          <div className="p-2 rounded-lg bg-destructive/10 border border-destructive/20">
            <div className="flex items-center gap-1.5 text-destructive">
              <ArrowUpCircle className="w-4 h-4" />
              <span className="text-lg font-bold">{pendingWithdraws.length}</span>
            </div>
            <span className="text-[10px] text-muted-foreground">Withdraws</span>
          </div>
        </div>

        {/* Tabs Container */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
          {/* Mobile Tab Navigation - Scrollable */}
          <div className="lg:hidden relative border-b border-border">
            {/* Scroll hint gradient - left */}
            <div className="absolute left-0 top-0 bottom-0 w-6 bg-gradient-to-r from-background to-transparent z-10 pointer-events-none" />
            {/* Scroll hint gradient - right */}
            <div className="absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-background to-transparent z-10 pointer-events-none" />
            
            <div className="overflow-x-auto pb-1" style={{ WebkitOverflowScrolling: 'touch' }}>
              <TabsList className="inline-flex h-11 px-3 gap-1.5 bg-transparent whitespace-nowrap">
                {[
                  { value: "overview", icon: BarChart3, label: "All" },
                  { value: "deposits", icon: ArrowDownCircle, label: "Dep" },
                  { value: "withdrawals", icon: ArrowUpCircle, label: "With" },
                  { value: "users", icon: Users, label: "Users" },
                  { value: "stability", icon: Settings, label: "Fees" },
                  { value: "tokenManage", icon: Settings, label: "Tokens" },
                  { value: "bots", icon: Bot, label: "Bots" },
                  { value: "tokens", icon: Coins, label: "Req" },
                  { value: "matcher", icon: Zap, label: "Match" },
                  { value: "savings", icon: PiggyBank, label: "Save" },
                  { value: "loans", icon: CreditCard, label: "Loan" },
                  { value: "mining", icon: Pickaxe, label: "Mine" },
                ].map((tab) => (
                  <TabsTrigger
                    key={tab.value}
                    value={tab.value}
                    className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 text-xs data-[state=active]:bg-primary/10 data-[state=active]:text-primary rounded-lg border border-transparent data-[state=active]:border-primary/20"
                  >
                    <tab.icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </div>

          {/* Desktop Hidden Tabs (content controlled by sidebar) */}
          <div className="hidden lg:block">
            <TabsList className="hidden">
              <TabsTrigger value="overview" />
              <TabsTrigger value="deposits" />
              <TabsTrigger value="withdrawals" />
              <TabsTrigger value="users" />
              <TabsTrigger value="stability" />
              <TabsTrigger value="tokenManage" />
              <TabsTrigger value="bots" />
              <TabsTrigger value="tokens" />
              <TabsTrigger value="matcher" />
              <TabsTrigger value="savings" />
              <TabsTrigger value="loans" />
              <TabsTrigger value="mining" />
            </TabsList>
          </div>

        {/* Overview Tab */}
        <TabsContent value="overview" className="flex-1 overflow-hidden m-0">
          <Suspense fallback={<TabLoader />}>
            <OverviewTab />
          </Suspense>
        </TabsContent>

        {/* Deposits Tab */}
        <TabsContent value="deposits" className="flex-1 overflow-hidden m-0 flex flex-col">
          <ScrollArea className="flex-1">
            <div className="p-3 space-y-4">
              {/* Excel Upload for Auto-Match */}
              <div className="p-3 rounded-lg bg-gradient-to-br from-success/10 to-success/5 border border-success/20">
                <div className="flex items-center gap-2 mb-2">
                  <Upload className="w-4 h-4 text-success" />
                  <span className="text-sm font-medium">Auto-Match from Excel</span>
                </div>
                <p className="text-xs text-muted-foreground mb-2">
                  Upload Excel with TxID + Amount to auto-confirm matching deposits
                </p>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleDepositExcelUpload}
                  className="hidden"
                  id="deposit-excel-upload"
                />
                <label htmlFor="deposit-excel-upload">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 text-xs cursor-pointer border-success/30 hover:bg-success/10"
                    asChild
                  >
                    <span>
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Upload Excel
                    </span>
                  </Button>
                </label>
              </div>

              {/* Restricted Section (Red - Unmatched after Excel scan) */}
              {restrictedDeposits.length > 0 && (
                <div className="p-3 rounded-lg bg-destructive/5 border border-destructive/30">
                  <div className="flex items-center gap-2 mb-3">
                    <AlertTriangle className="w-4 h-4 text-destructive" />
                    <span className="text-sm font-medium text-destructive">
                      RESTRICTED ({restrictedDeposits.length})
                    </span>
                    <span className="text-[10px] text-destructive/70 ml-auto">
                      No Excel match found
                    </span>
                  </div>
                  <div className="space-y-2">
                    {restrictedDeposits.map((req) => (
                      <div key={req.id} className="p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                        <div className="flex items-center justify-between mb-2 gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <ArrowDownCircle className="w-4 h-4 text-destructive shrink-0" />
                            <span className="font-bold text-base text-destructive">
                              +৳{formatNumber(req.amount, 0)}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              size="sm"
                              variant="default"
                              className="h-8 px-3 bg-success hover:bg-success/90 text-white touch-manipulation"
                              onClick={() => {
                                setRestrictedDepositIds(prev => {
                                  const next = new Set(prev);
                                  next.delete(req.id);
                                  return next;
                                });
                                approveDeposit(req);
                              }}
                              disabled={processing === req.id}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="h-8 px-3 touch-manipulation"
                              onClick={() => {
                                setRestrictedDepositIds(prev => {
                                  const next = new Set(prev);
                                  next.delete(req.id);
                                  return next;
                                });
                                rejectDeposit(req, true);
                              }}
                              disabled={processing === req.id}
                            >
                              <XCircle className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                          <button 
                            onClick={() => openUserProfile(req.user_id)}
                            className="text-primary hover:text-primary/80 hover:underline truncate text-left"
                          >
                            {req.user_email}
                          </button>
                          <div className="text-right text-muted-foreground">
                            {new Date(req.created_at).toLocaleDateString()}
                          </div>
                          <div className="text-muted-foreground">{req.network}</div>
                          {req.transaction_id && (
                            <div className="flex items-center justify-end gap-1">
                              <span className="font-mono truncate max-w-[80px] text-destructive">{req.transaction_id}</span>
                              <button 
                                onClick={() => copyToClipboard(req.transaction_id!, "TxID")}
                                className="p-0.5 hover:bg-muted rounded"
                              >
                                <Copy className="w-3 h-3 text-muted-foreground" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Normal Pending Section */}
              {normalPendingDeposits.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Clock className="w-3.5 h-3.5 text-yellow-500" />
                    <span className="text-xs font-medium text-muted-foreground">
                      PENDING ({normalPendingDeposits.length})
                    </span>
                  </div>
                  <div className="space-y-2">
                    {normalPendingDeposits.map((req) => (
                      <OrderCard
                        key={req.id}
                        type="deposit"
                        amount={req.amount}
                        email={req.user_email || ""}
                        userId={req.user_id}
                        network={req.network}
                        txId={req.transaction_id}
                        date={req.created_at}
                        status={req.status}
                        onApprove={() => approveDeposit(req)}
                        onReject={() => rejectDeposit(req)}
                        onRejectAsFake={() => rejectDeposit(req, true)}
                        onUserClick={() => openUserProfile(req.user_id)}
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
                        userId={req.user_id}
                        network={req.network}
                        txId={req.transaction_id}
                        date={req.created_at}
                        status={req.status}
                        onUserClick={() => openUserProfile(req.user_id)}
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
                        userId={req.user_id}
                        network={req.network}
                        wallet={req.wallet_address}
                        date={req.created_at}
                        status={req.status}
                        onApprove={() => approveWithdraw(req)}
                        onReject={() => rejectWithdraw(req)}
                        onUserClick={() => openUserProfile(req.user_id)}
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
                        userId={req.user_id}
                        network={req.network}
                        wallet={req.wallet_address}
                        date={req.created_at}
                        status={req.status}
                        onUserClick={() => openUserProfile(req.user_id)}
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

        {/* Token Management Tab */}
        <TabsContent value="tokenManage" className="flex-1 overflow-hidden m-0">
          <Suspense fallback={<TabLoader />}>
            <TokensTab />
          </Suspense>
        </TabsContent>

        {/* Bot Control Tab */}
        <TabsContent value="bots" className="flex-1 overflow-hidden m-0">
          <Suspense fallback={<TabLoader />}>
            <BotControlTab />
          </Suspense>
        </TabsContent>

        {/* Market Stability Tab */}
        <TabsContent value="stability" className="flex-1 overflow-hidden m-0">
          <Suspense fallback={<TabLoader />}>
            <MarketStabilityTab />
          </Suspense>
        </TabsContent>
      </Tabs>
      </div>

      {/* User Profile Drawer */}
      <UserProfileDrawer
        userId={selectedUserId}
        isOpen={isProfileDrawerOpen}
        onClose={() => {
          setIsProfileDrawerOpen(false);
          setSelectedUserId(null);
        }}
        onRefresh={loadAllData}
      />
    </div>
  );
};
