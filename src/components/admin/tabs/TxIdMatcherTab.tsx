import { useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatNumber } from "@/lib/formatNumber";
import { FileUploader, ParsedTransaction } from "../components/FileUploader";
import { 
  Search, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Copy, 
  Loader2,
  ShieldAlert,
  CheckCheck,
  History,
} from "lucide-react";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";

interface BankTransaction {
  txId: string;
  amount: number;
  rawLine: string;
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
  user_email?: string;
}

interface MatchResult {
  status: 'matched' | 'amount_mismatch' | 'not_found' | 'no_txid';
  depositRequest: DepositRequest;
  bankAmount?: number;
  userClaimedAmount: number;
  difference?: number;
  isHighRisk?: boolean;
  isDuplicate?: boolean;
}

interface UnmatchedBank {
  txId: string;
  amount: number;
}

export const TxIdMatcherTab = () => {
  const [bankData, setBankData] = useState("");
  const [pendingDeposits, setPendingDeposits] = useState<DepositRequest[]>([]);
  const [matchResults, setMatchResults] = useState<MatchResult[]>([]);
  const [unmatchedBank, setUnmatchedBank] = useState<UnmatchedBank[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState("");
  const [matchHistory, setMatchHistory] = useState<DepositRequest[]>([]);
  
  // Double-click protection ref
  const actionInProgressRef = useRef<Set<string>>(new Set());

  // Parse bank SMS data: supports "TxID, Amount" or "TxID Amount" format
  const parseBankData = (text: string): BankTransaction[] => {
    const lines = text.trim().split('\n').filter(line => line.trim());
    const transactions: BankTransaction[] = [];

    for (const line of lines) {
      const trimmed = line.trim();
      // Try comma-separated first, then space/tab
      let parts = trimmed.split(/[,\t]+/).map(p => p.trim());
      
      if (parts.length < 2) {
        // Try space-separated
        parts = trimmed.split(/\s+/).filter(p => p.length > 0);
      }

      if (parts.length >= 2) {
        const txId = parts[0];
        // Find the amount - look for number in remaining parts
        const amountStr = parts.find((p, i) => i > 0 && /^[\d,.]+$/.test(p.replace(/[৳$]/g, '')));
        if (amountStr) {
          const amount = parseFloat(amountStr.replace(/[৳$,]/g, ''));
          if (!isNaN(amount) && amount > 0) {
            transactions.push({ txId, amount, rawLine: trimmed });
          }
        }
      }
    }

    return transactions;
  };

  // Load pending deposits
  const loadPendingDeposits = async () => {
    const { data, error } = await supabase
      .from("deposit_requests")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    if (error) {
      toast.error("Failed to load pending deposits");
      return [];
    }

    // Get user emails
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

    return depositsWithEmail;
  };

  // Load match history
  const loadMatchHistory = async () => {
    const { data, error } = await supabase
      .from("deposit_requests")
      .select("*")
      .neq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(50);

    if (!error && data) {
      const historyWithEmail = await Promise.all(
        data.map(async (d) => {
          const { data: profile } = await supabase
            .from("profiles")
            .select("email")
            .eq("id", d.user_id)
            .maybeSingle();
          return { ...d, user_email: profile?.email || "Unknown" };
        })
      );
      setMatchHistory(historyWithEmail);
    }
  };

  // Handle file upload
  const handleFileUpload = useCallback((transactions: ParsedTransaction[]) => {
    const formattedData = transactions
      .map(t => `${t.txId}, ${t.amount}`)
      .join('\n');
    setBankData(formattedData);
    toast.success(`${transactions.length} transactions loaded from file`);
  }, []);

  // Check for duplicate TxID usage
  const checkDuplicateTxId = async (txId: string): Promise<boolean> => {
    const { count } = await supabase
      .from("deposit_requests")
      .select("id", { count: "exact", head: true })
      .ilike("transaction_id", txId);
    return (count || 0) > 1;
  };

  // Main matching logic
  const scanAndMatch = async () => {
    if (!bankData.trim()) {
      toast.error("Please paste bank transaction data first");
      return;
    }

    setIsScanning(true);
    const bankTransactions = parseBankData(bankData);

    if (bankTransactions.length === 0) {
      toast.error("No valid transactions found. Use format: TxID, Amount");
      setIsScanning(false);
      return;
    }

    const deposits = await loadPendingDeposits();
    setPendingDeposits(deposits);

    const results: MatchResult[] = [];
    const matchedBankTxIds = new Set<string>();

    // Match each pending deposit against bank data
    for (const deposit of deposits) {
      if (!deposit.transaction_id) {
        results.push({
          status: 'no_txid',
          depositRequest: deposit,
          userClaimedAmount: deposit.amount
        });
        continue;
      }

      const bankMatch = bankTransactions.find(
        b => b.txId.toLowerCase() === deposit.transaction_id?.toLowerCase()
      );

      if (!bankMatch) {
        results.push({
          status: 'not_found',
          depositRequest: deposit,
          userClaimedAmount: deposit.amount
        });
        continue;
      }

      matchedBankTxIds.add(bankMatch.txId.toLowerCase());

      // Amount tolerance: ±1% for small fee variations
      const tolerance = bankMatch.amount * 0.01;
      const amountDiff = Math.abs(bankMatch.amount - deposit.amount);
      const isHighRisk = deposit.amount > bankMatch.amount * 1.5;
      const isDuplicate = await checkDuplicateTxId(deposit.transaction_id);

      if (amountDiff <= tolerance) {
        results.push({
          status: 'matched',
          depositRequest: deposit,
          bankAmount: bankMatch.amount,
          userClaimedAmount: deposit.amount,
          isDuplicate
        });
      } else {
        results.push({
          status: 'amount_mismatch',
          depositRequest: deposit,
          bankAmount: bankMatch.amount,
          userClaimedAmount: deposit.amount,
          difference: deposit.amount - bankMatch.amount,
          isHighRisk,
          isDuplicate
        });
      }
    }

    // Find bank transactions that don't match any pending deposit
    const unmatched = bankTransactions.filter(
      b => !matchedBankTxIds.has(b.txId.toLowerCase())
    );

    setMatchResults(results);
    setUnmatchedBank(unmatched);
    setIsScanning(false);

    const matched = results.filter(r => r.status === 'matched').length;
    const mismatched = results.filter(r => r.status === 'amount_mismatch').length;
    toast.success(`Scan complete: ${matched} matched, ${mismatched} mismatched`);
  };

  // Approve matched deposits with double-click protection
  const confirmAllMatched = async () => {
    const matched = matchResults.filter(r => r.status === 'matched' && !r.isDuplicate);
    if (matched.length === 0) {
      toast.error("No valid matches to confirm");
      return;
    }

    // Guard: prevent rapid re-clicks
    if (isConfirming) return;
    setIsConfirming(true);
    
    let successCount = 0;
    const userId = (await supabase.auth.getUser()).data.user?.id;

    for (const result of matched) {
      // Skip if already being processed
      if (actionInProgressRef.current.has(result.depositRequest.id)) {
        continue;
      }
      actionInProgressRef.current.add(result.depositRequest.id);
      
      try {
        // Database-level protection: only update if still pending
        const { data, error } = await supabase
          .from("deposit_requests")
          .update({ status: "approved" })
          .eq("id", result.depositRequest.id)
          .eq("status", "pending")
          .select()
          .single();

        if (data && !error) {
          successCount++;
          // Log audit trail
          await supabase.from("admin_audit_logs").insert({
            admin_id: userId,
            action_type: "txid_auto_approve",
            target_table: "deposit_requests",
            target_id: result.depositRequest.id,
            new_value: {
              amount: result.bankAmount,
              txid: result.depositRequest.transaction_id
            }
          });
        }
      } finally {
        actionInProgressRef.current.delete(result.depositRequest.id);
      }
    }

    toast.success(`${successCount} deposits approved!`);
    setMatchResults(prev => 
      prev.map(r => 
        r.status === 'matched' && !r.isDuplicate 
          ? { ...r, depositRequest: { ...r.depositRequest, status: 'approved' } }
          : r
      )
    );
    setIsConfirming(false);
  };

  // Handle mismatch actions with double-click protection
  const handleMismatchAction = async (
    result: MatchResult, 
    action: 'approve_actual' | 'reject' | 'review'
  ) => {
    const depositId = result.depositRequest.id;
    
    // Double-click guard
    if (actionInProgressRef.current.has(depositId)) {
      return;
    }
    actionInProgressRef.current.add(depositId);
    setProcessingId(depositId);
    
    try {
      const userId = (await supabase.auth.getUser()).data.user?.id;

      if (action === 'approve_actual' && result.bankAmount) {
        // Database-level protection: only update if still pending
        const { data, error } = await supabase
          .from("deposit_requests")
          .update({ 
            status: "approved",
            amount: result.bankAmount,
            admin_notes: `Amount corrected from ${result.userClaimedAmount} to ${result.bankAmount}`
          })
          .eq("id", depositId)
          .eq("status", "pending")
          .select()
          .single();

        if (!data) {
          toast.warning("Already processed - refreshing...");
          return;
        }

        if (!error) {
          await supabase.from("admin_audit_logs").insert({
            admin_id: userId,
            action_type: "amount_correction_approve",
            target_table: "deposit_requests",
            target_id: depositId,
            old_value: { claimed_amount: result.userClaimedAmount },
            new_value: { actual_amount: result.bankAmount, difference: result.difference }
          });
          toast.success(`Approved with actual amount: ৳${formatNumber(result.bankAmount, 0)}`);
        }
      } else if (action === 'reject') {
        // Database-level protection: only update if still pending
        const { data, error } = await supabase
          .from("deposit_requests")
          .update({ 
            status: "rejected",
            admin_notes: `Rejected: Amount mismatch (claimed ${result.userClaimedAmount}, actual ${result.bankAmount})`
          })
          .eq("id", depositId)
          .eq("status", "pending")
          .select()
          .single();

        if (!data) {
          toast.warning("Already processed - refreshing...");
          return;
        }

        if (!error) {
          await supabase.from("admin_audit_logs").insert({
            admin_id: userId,
            action_type: "fraud_rejection",
            target_table: "deposit_requests",
            target_id: depositId,
            old_value: { claimed_amount: result.userClaimedAmount },
            new_value: { actual_amount: result.bankAmount, reason: "amount_mismatch" }
          });

          // Flag user if high risk
          if (result.isHighRisk) {
            await supabase.from("user_restrictions").insert({
              user_id: result.depositRequest.user_id,
              restriction_type: "fraud_attempt",
              reason: `Attempted to claim ৳${result.userClaimedAmount} for actual ৳${result.bankAmount} deposit`,
              restricted_by: userId
            });
          }

          toast.success("Deposit rejected");
        }
      }

      // Optimistic UI update - remove from results
      setMatchResults(prev => 
        prev.filter(r => r.depositRequest.id !== depositId)
      );
    } finally {
      actionInProgressRef.current.delete(depositId);
      setProcessingId(null);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  };

  const matchedResults = matchResults.filter(r => r.status === 'matched');
  const mismatchedResults = matchResults.filter(r => r.status === 'amount_mismatch');
  const notFoundResults = matchResults.filter(r => r.status === 'not_found' || r.status === 'no_txid');

  const filteredHistory = matchHistory.filter(
    (d) =>
      !historySearch ||
      d.transaction_id?.toLowerCase().includes(historySearch.toLowerCase()) ||
      d.user_email?.toLowerCase().includes(historySearch.toLowerCase()) ||
      d.amount.toString().includes(historySearch)
  );

  return (
    <div className="p-3 space-y-3">
      {/* Toggle Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">TxID Matcher</h2>
        <Button
          variant={showHistory ? "default" : "outline"}
          size="sm"
          className="h-8 text-xs gap-1"
          onClick={() => {
            setShowHistory(!showHistory);
            if (!showHistory) loadMatchHistory();
          }}
        >
          <History className="w-3.5 h-3.5" />
          {showHistory ? "Back" : "History"}
        </Button>
      </div>

      {showHistory ? (
        /* History View */
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search TxID, email, amount..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              className="h-9 pl-9 text-sm"
            />
          </div>
          <ScrollArea className="h-[calc(100vh-240px)]">
            <div className="space-y-2">
              {filteredHistory.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  No history found
                </div>
              ) : (
                filteredHistory.map((req) => (
                  <div
                    key={req.id}
                    className={`p-3 rounded-lg border ${
                      req.status === "approved"
                        ? "bg-success/5 border-success/20"
                        : "bg-destructive/5 border-destructive/20"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-success">
                        ৳{formatNumber(req.amount, 0)}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full ${
                          req.status === "approved"
                            ? "bg-success/20 text-success"
                            : "bg-destructive/20 text-destructive"
                        }`}
                      >
                        {req.status === "approved" ? "Matched" : "Rejected"}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {req.user_email}
                    </div>
                    {req.transaction_id && (
                      <div className="flex items-center gap-1 mt-1">
                        <span className="font-mono text-xs truncate max-w-[150px]">
                          {req.transaction_id}
                        </span>
                        <button
                          onClick={() => copyToClipboard(req.transaction_id!, "TxID")}
                          className="p-0.5 hover:bg-muted rounded"
                        >
                          <Copy className="w-3 h-3 text-muted-foreground" />
                        </button>
                      </div>
                    )}
                    <div className="text-xs text-muted-foreground mt-1">
                      {new Date(req.created_at).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </div>
      ) : (
        /* Main Matcher View */
        <>
          {/* File Upload */}
          <FileUploader onDataParsed={handleFileUpload} />

          {/* Manual Input */}
          <div className="relative">
            <div className="absolute left-0 right-0 top-0 flex items-center justify-center">
              <span className="bg-background px-2 text-xs text-muted-foreground -translate-y-1/2">
                OR paste manually
              </span>
            </div>
          </div>

          <Textarea
            placeholder="TXN12345, 5000&#10;TXN67890, 10000"
            value={bankData}
            onChange={(e) => setBankData(e.target.value)}
            className="min-h-[80px] font-mono text-xs"
          />

          <Button
            onClick={scanAndMatch}
            disabled={isScanning || !bankData.trim()}
            className="w-full h-10"
          >
            {isScanning ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Scanning...
              </>
            ) : (
              <>
                <Search className="w-4 h-4 mr-2" /> Scan & Match
              </>
            )}
          </Button>

          {/* Results Section */}
          {matchResults.length > 0 && (
            <ScrollArea className="h-[calc(100vh-450px)]">
              <div className="space-y-3">
                {/* Matched Section */}
                {matchedResults.length > 0 && (
              <Card className="border-success/30 bg-success/5">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2 text-success">
                    <CheckCircle2 className="w-4 h-4" />
                    Matched ({matchedResults.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {matchedResults.map((result) => (
                    <div 
                      key={result.depositRequest.id} 
                      className="flex items-center justify-between p-2 bg-background rounded-lg border"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1 text-xs">
                          <span className="font-mono truncate max-w-[100px]">
                            {result.depositRequest.transaction_id}
                          </span>
                          <button
                            onClick={() => copyToClipboard(result.depositRequest.transaction_id!, "TxID")}
                            className="p-0.5 hover:bg-muted rounded"
                          >
                            <Copy className="w-3 h-3 text-muted-foreground" />
                          </button>
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          {result.depositRequest.user_email}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-success text-sm">
                          ৳{formatNumber(result.bankAmount!, 0)}
                        </div>
                        {result.isDuplicate && (
                          <Badge variant="destructive" className="text-[10px]">
                            Dup
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
                  <Button 
                    onClick={confirmAllMatched} 
                    disabled={isConfirming || matchedResults.every(r => r.isDuplicate)}
                    className="w-full h-9 bg-success hover:bg-success/90"
                  >
                    {isConfirming ? (
                      <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing...</>
                    ) : (
                      <><CheckCheck className="w-4 h-4 mr-2" /> Confirm All ({matchedResults.filter(r => !r.isDuplicate).length})</>
                    )}
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Mismatch Section */}
            {mismatchedResults.length > 0 && (
              <Card className="border-yellow-500/30 bg-yellow-500/5">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2 text-yellow-500">
                    <AlertTriangle className="w-5 h-5" />
                    Amount Mismatch ({mismatchedResults.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {mismatchedResults.map((result) => (
                    <div 
                      key={result.depositRequest.id} 
                      className="p-3 bg-background rounded-lg border space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm truncate max-w-[120px]">
                            {result.depositRequest.transaction_id}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6"
                            onClick={() => copyToClipboard(result.depositRequest.transaction_id!, "TxID")}
                          >
                            <Copy className="w-3 h-3" />
                          </Button>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {result.depositRequest.user_email}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-sm">
                        <div>
                          <span className="text-muted-foreground">Bank: </span>
                          <span className="font-bold text-success">৳{formatNumber(result.bankAmount!, 0)}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Claimed: </span>
                          <span className="font-bold text-destructive">৳{formatNumber(result.userClaimedAmount, 0)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {result.isHighRisk && (
                          <Badge variant="destructive" className="gap-1">
                            <ShieldAlert className="w-3 h-3" />
                            High Risk (+{Math.round((result.difference! / result.bankAmount!) * 100)}%)
                          </Badge>
                        )}
                        {result.isDuplicate && (
                          <Badge variant="outline" className="text-yellow-500 border-yellow-500">
                            Duplicate TxID
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-destructive">
                          Diff: ৳{formatNumber(Math.abs(result.difference!), 0)}
                        </Badge>
                      </div>

                      <div className="flex gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 text-success border-success/30 hover:bg-success/10"
                          onClick={() => handleMismatchAction(result, 'approve_actual')}
                          disabled={processingId === result.depositRequest.id}
                        >
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                          Approve ৳{formatNumber(result.bankAmount!, 0)}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 text-destructive border-destructive/30 hover:bg-destructive/10"
                          onClick={() => handleMismatchAction(result, 'reject')}
                          disabled={processingId === result.depositRequest.id}
                        >
                          <XCircle className="w-3 h-3 mr-1" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Not Found Section */}
            {notFoundResults.length > 0 && (
              <Card className="border-muted">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2 text-muted-foreground">
                    <XCircle className="w-5 h-5" />
                    Not Found in Bank Data ({notFoundResults.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {notFoundResults.map((result) => (
                    <div 
                      key={result.depositRequest.id} 
                      className="flex items-center justify-between p-2 bg-muted/30 rounded-lg text-sm"
                    >
                      <div className="truncate max-w-[200px]">
                        {result.depositRequest.transaction_id || "No TxID"}
                      </div>
                      <div className="text-muted-foreground">
                        ৳{formatNumber(result.userClaimedAmount, 0)}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Unmatched Bank Transactions */}
            {unmatchedBank.length > 0 && (
              <Card className="border-muted">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base text-muted-foreground">
                    Bank TxIDs Not in Pending ({unmatchedBank.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  {unmatchedBank.map((tx, i) => (
                    <div 
                      key={i} 
                      className="flex items-center justify-between p-2 bg-muted/30 rounded text-sm"
                    >
                      <span className="font-mono truncate max-w-[180px]">{tx.txId}</span>
                      <span>৳{formatNumber(tx.amount, 0)}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
              </div>
            </ScrollArea>
          )}
        </>
      )}
    </div>
  );
};
