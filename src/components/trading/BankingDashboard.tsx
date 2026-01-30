import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { 
  Shield, Building2, ArrowLeft, TrendingUp, Clock, 
  Percent, DollarSign, AlertCircle, Lock, Wallet,
  ChevronRight, CheckCircle2, Info, Banknote
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";

interface BankingDashboardProps {
  onBack: () => void;
  userId?: string;
}

export const BankingDashboard = ({ onBack, userId }: BankingDashboardProps) => {
  const [activeTab, setActiveTab] = useState<"savings" | "loan">("savings");
  const [totalSavingsPool, setTotalSavingsPool] = useState(0);
  const [userBalance, setUserBalance] = useState(0);
  const [savingsAmount, setSavingsAmount] = useState("");
  const [loanAmount, setLoanAmount] = useState("");
  const [selectedDuration, setSelectedDuration] = useState(30);
  const [userSavings, setUserSavings] = useState<any[]>([]);
  const [userLoans, setUserLoans] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [poolStats, setPoolStats] = useState<any>(null);

  // Interest rates
  const SAVINGS_APY = 5;
  const LOAN_APR = 12;
  const ADMIN_SPREAD = LOAN_APR - SAVINGS_APY; // 7%
  const MAX_LOAN_RATIO = 0.8; // 80% of total savings pool

  const durations = [
    { days: 7, bonus: 0, label: "7 Days" },
    { days: 30, bonus: 0.5, label: "30 Days" },
    { days: 90, bonus: 1, label: "90 Days" },
  ];

  useEffect(() => {
    loadData();
    
    // Real-time subscription
    const channel = supabase
      .channel('banking-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'savings_pool' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'savings_deposits' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loans' }, loadData)
      .subscribe();

    return () => { channel.unsubscribe(); };
  }, [userId]);

  const loadData = async () => {
    // Load savings pool
    const { data: pool } = await supabase
      .from("savings_pool")
      .select("*")
      .single();
    
    if (pool) {
      setPoolStats(pool);
      setTotalSavingsPool(pool.total_deposits || 0);
    }

    // Load user balance
    if (userId) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .single();
      
      if (profile) setUserBalance(profile.balance || 0);

      // Load user's savings
      const { data: savings } = await supabase
        .from("savings_deposits")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false });
      
      if (savings) setUserSavings(savings);

      // Load user's loans
      const { data: loans } = await supabase
        .from("loans")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false });
      
      if (loans) setUserLoans(loans);
    }
  };

  const calculateProjectedEarnings = () => {
    const amount = parseFloat(savingsAmount) || 0;
    const duration = durations.find(d => d.days === selectedDuration);
    const totalAPY = SAVINGS_APY + (duration?.bonus || 0);
    const dailyRate = totalAPY / 365 / 100;
    return amount * dailyRate * selectedDuration;
  };

  const calculateLoanRepayment = () => {
    const amount = parseFloat(loanAmount) || 0;
    const dailyRate = LOAN_APR / 365 / 100;
    const interest = amount * dailyRate * selectedDuration;
    return { total: amount + interest, interest, daily: interest / selectedDuration };
  };

  const maxLoanAvailable = totalSavingsPool * MAX_LOAN_RATIO;
  const isLoanDisabled = totalSavingsPool === 0;

  const handleDeposit = async () => {
    const amount = parseFloat(savingsAmount);
    if (!amount || amount <= 0 || amount > userBalance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }

    setIsLoading(true);
    try {
      const duration = durations.find(d => d.days === selectedDuration)!;
      const totalAPY = SAVINGS_APY + duration.bonus;
      const dailyRate = totalAPY / 365 / 100;
      const expectedProfit = amount * dailyRate * selectedDuration;
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + selectedDuration);

      // Deduct from balance
      await supabase
        .from("profiles")
        .update({ balance: userBalance - amount })
        .eq("id", userId);

      // Create deposit
      await supabase
        .from("savings_deposits")
        .insert({
          user_id: userId,
          amount,
          duration_days: selectedDuration,
          interest_rate: totalAPY,
          expected_profit: expectedProfit,
          end_date: endDate.toISOString(),
        });

      // Update pool
      await supabase
        .from("savings_pool")
        .update({ total_deposits: totalSavingsPool + amount })
        .eq("id", poolStats?.id);

      toast({ title: "Deposit successful!", description: `$${formatNumber(amount)} deposited for ${selectedDuration} days` });
      setSavingsAmount("");
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to deposit", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleTakeLoan = async () => {
    const amount = parseFloat(loanAmount);
    if (!amount || amount <= 0 || amount > maxLoanAvailable) {
      toast({ title: "Invalid loan amount", variant: "destructive" });
      return;
    }

    setIsLoading(true);
    try {
      const { total, interest, daily } = calculateLoanRepayment();
      const repaymentDate = new Date();
      repaymentDate.setDate(repaymentDate.getDate() + selectedDuration);

      // Add to user balance
      await supabase
        .from("profiles")
        .update({ balance: userBalance + amount })
        .eq("id", userId);

      // Create loan
      await supabase
        .from("loans")
        .insert({
          user_id: userId,
          amount,
          duration_days: selectedDuration,
          interest_rate: LOAN_APR,
          daily_interest: daily,
          total_repayment: total,
          repayment_date: repaymentDate.toISOString(),
        });

      // Update pool
      await supabase
        .from("savings_pool")
        .update({ total_loans: (poolStats?.total_loans || 0) + amount })
        .eq("id", poolStats?.id);

      toast({ title: "Loan approved!", description: `$${formatNumber(amount)} added to your wallet` });
      setLoanAmount("");
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to take loan", variant: "destructive" });
    }
    setIsLoading(false);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 -ml-2 hover:bg-muted/50 rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-bold">Banking</h1>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <Wallet className="w-4 h-4 text-muted-foreground" />
            <span className="font-semibold">${formatNumber(userBalance)}</span>
          </div>
        </div>
      </div>

      {/* Pool Stats Banner */}
      <div className="mx-4 mt-4 p-4 rounded-2xl bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border border-primary/20">
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-xs text-muted-foreground mb-1">Total Pool</p>
            <p className="text-lg font-bold text-primary">${formatNumber(totalSavingsPool)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-1">Savings APY</p>
            <p className="text-lg font-bold text-success">{SAVINGS_APY}%</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-1">Loan APR</p>
            <p className="text-lg font-bold text-amber-500">{LOAN_APR}%</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "savings" | "loan")} className="mt-4">
        <TabsList className="mx-4 w-[calc(100%-2rem)] grid grid-cols-2 h-12 p-1 bg-muted/50">
          <TabsTrigger 
            value="savings" 
            className="rounded-lg data-[state=active]:bg-success/20 data-[state=active]:text-success font-semibold transition-all"
          >
            <Shield className="w-4 h-4 mr-2" />
            Savings
          </TabsTrigger>
          <TabsTrigger 
            value="loan" 
            className="rounded-lg data-[state=active]:bg-blue-500/20 data-[state=active]:text-blue-400 font-semibold transition-all"
          >
            <Building2 className="w-4 h-4 mr-2" />
            Loan Bank
          </TabsTrigger>
        </TabsList>

        {/* Savings Tab */}
        <TabsContent value="savings" className="mt-4 px-4 pb-8 space-y-4">
          {/* Savings Form Card */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-success/5 via-success/10 to-transparent border border-success/20 shadow-lg shadow-success/5">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-10 h-10 rounded-xl bg-success/20 flex items-center justify-center">
                <Shield className="w-5 h-5 text-success" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Deposit & Earn</h3>
                <p className="text-xs text-muted-foreground">Secure your funds, earn interest</p>
              </div>
            </div>

            {/* Amount Input */}
            <div className="space-y-3">
              <label className="text-sm text-muted-foreground">Deposit Amount</label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  type="number"
                  value={savingsAmount}
                  onChange={(e) => setSavingsAmount(e.target.value)}
                  placeholder="0.00"
                  className="pl-9 h-12 text-lg font-semibold bg-background/50 border-success/30 focus:border-success"
                />
                <button 
                  onClick={() => setSavingsAmount(userBalance.toString())}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-success font-semibold hover:text-success/80"
                >
                  MAX
                </button>
              </div>
            </div>

            {/* Duration Selection */}
            <div className="mt-4 space-y-2">
              <label className="text-sm text-muted-foreground">Lock Period</label>
              <div className="grid grid-cols-3 gap-2">
                {durations.map((d) => (
                  <button
                    key={d.days}
                    onClick={() => setSelectedDuration(d.days)}
                    className={`p-3 rounded-xl border transition-all ${
                      selectedDuration === d.days
                        ? "bg-success/20 border-success text-success"
                        : "bg-muted/30 border-border hover:border-success/50"
                    }`}
                  >
                    <p className="font-semibold text-sm">{d.label}</p>
                    <p className="text-xs text-muted-foreground">+{d.bonus}% bonus</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Projected Earnings Card */}
            <div className="mt-4 p-4 rounded-xl bg-success/10 border border-success/20">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-success" />
                  <span className="text-sm font-medium">Projected Earnings</span>
                </div>
                <span className="text-lg font-bold text-success">
                  +${formatNumber(calculateProjectedEarnings())}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {SAVINGS_APY + (durations.find(d => d.days === selectedDuration)?.bonus || 0)}% APY for {selectedDuration} days
              </p>
            </div>

            <Button 
              onClick={handleDeposit}
              disabled={isLoading || !savingsAmount || parseFloat(savingsAmount) <= 0}
              className="w-full mt-4 h-12 bg-success hover:bg-success/90 text-white font-semibold rounded-xl shadow-lg shadow-success/25"
            >
              {isLoading ? "Processing..." : "Deposit Now"}
            </Button>
          </div>

          {/* Active Savings */}
          {userSavings.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <Lock className="w-4 h-4 text-success" />
                Active Deposits ({userSavings.length})
              </h3>
              {userSavings.map((saving) => (
                <div key={saving.id} className="p-4 rounded-xl bg-card border border-border">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold">${formatNumber(saving.amount)}</p>
                      <p className="text-xs text-muted-foreground">{saving.duration_days} days @ {saving.interest_rate}%</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-success">+${formatNumber(saving.expected_profit)}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(saving.end_date).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Loan Tab */}
        <TabsContent value="loan" className="mt-4 px-4 pb-8 space-y-4">
          {/* Loan Disabled Warning */}
          {isLoanDisabled && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-amber-500">Bank Funding Low</p>
                <p className="text-xs text-muted-foreground">
                  The savings pool is empty. Loans will be available once users deposit funds.
                </p>
              </div>
            </div>
          )}

          {/* Loan Form Card */}
          <div className={`p-5 rounded-2xl bg-gradient-to-br from-blue-500/5 via-blue-500/10 to-transparent border border-blue-500/20 shadow-lg shadow-blue-500/5 ${isLoanDisabled ? "opacity-50" : ""}`}>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
                <Building2 className="w-5 h-5 text-blue-400" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Quick Loan</h3>
                <p className="text-xs text-muted-foreground">Borrow up to 80% of pool</p>
              </div>
            </div>

            {/* Available Credit */}
            <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 mb-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Available Credit</span>
                <span className="font-bold text-blue-400">${formatNumber(maxLoanAvailable)}</span>
              </div>
            </div>

            {/* Amount Input */}
            <div className="space-y-3">
              <label className="text-sm text-muted-foreground">Loan Amount</label>
              <div className="relative">
                <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  type="number"
                  value={loanAmount}
                  onChange={(e) => setLoanAmount(e.target.value)}
                  placeholder="0.00"
                  disabled={isLoanDisabled}
                  className="pl-9 h-12 text-lg font-semibold bg-background/50 border-blue-500/30 focus:border-blue-500"
                />
                <button 
                  onClick={() => setLoanAmount(maxLoanAvailable.toString())}
                  disabled={isLoanDisabled}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-blue-400 font-semibold hover:text-blue-400/80"
                >
                  MAX
                </button>
              </div>
            </div>

            {/* Duration Selection */}
            <div className="mt-4 space-y-2">
              <label className="text-sm text-muted-foreground">Repayment Period</label>
              <div className="grid grid-cols-3 gap-2">
                {durations.map((d) => (
                  <button
                    key={d.days}
                    onClick={() => setSelectedDuration(d.days)}
                    disabled={isLoanDisabled}
                    className={`p-3 rounded-xl border transition-all ${
                      selectedDuration === d.days
                        ? "bg-blue-500/20 border-blue-500 text-blue-400"
                        : "bg-muted/30 border-border hover:border-blue-500/50"
                    }`}
                  >
                    <p className="font-semibold text-sm">{d.label}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Repayment Details */}
            {loanAmount && parseFloat(loanAmount) > 0 && (
              <div className="mt-4 p-4 rounded-xl bg-blue-500/10 border border-blue-500/20 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Daily Interest</span>
                  <span className="font-medium text-amber-400">
                    ${formatNumber(calculateLoanRepayment().daily)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Total Interest</span>
                  <span className="font-medium text-amber-400">
                    ${formatNumber(calculateLoanRepayment().interest)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border">
                  <span className="font-medium">Total Repayment</span>
                  <span className="text-lg font-bold text-blue-400">
                    ${formatNumber(calculateLoanRepayment().total)}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="w-3 h-3" />
                  Due: {new Date(Date.now() + selectedDuration * 24 * 60 * 60 * 1000).toLocaleDateString()}
                </div>
              </div>
            )}

            <Button 
              onClick={handleTakeLoan}
              disabled={isLoading || isLoanDisabled || !loanAmount || parseFloat(loanAmount) <= 0}
              className="w-full mt-4 h-12 bg-blue-500 hover:bg-blue-500/90 text-white font-semibold rounded-xl shadow-lg shadow-blue-500/25"
            >
              {isLoanDisabled ? "Bank Funding Low" : isLoading ? "Processing..." : "Take Loan"}
            </Button>
          </div>

          {/* Active Loans */}
          {userLoans.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <Banknote className="w-4 h-4 text-blue-400" />
                Active Loans ({userLoans.length})
              </h3>
              {userLoans.map((loan) => (
                <div key={loan.id} className="p-4 rounded-xl bg-card border border-border">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold">${formatNumber(loan.amount)}</p>
                      <p className="text-xs text-muted-foreground">{loan.duration_days} days @ {loan.interest_rate}%</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-amber-400">
                        Repay: ${formatNumber(loan.total_repayment)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Due: {new Date(loan.repayment_date).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Admin Profit Info (shown to all for transparency) */}
          <div className="p-4 rounded-xl bg-muted/30 border border-border">
            <div className="flex items-center gap-2 mb-2">
              <Info className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm font-medium">Platform Margin</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {ADMIN_SPREAD}% spread (Loan {LOAN_APR}% - Savings {SAVINGS_APY}%) sustains the platform.
            </p>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};
