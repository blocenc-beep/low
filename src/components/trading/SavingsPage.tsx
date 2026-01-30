import { useState, useEffect, useCallback } from "react";
import { 
  ArrowLeft, Wallet, TrendingUp, Loader2, Check, Clock, 
  Percent, DollarSign, Shield, Sparkles, ChevronDown, ChevronUp,
  PiggyBank, BadgeCheck, Info, Coins, Zap
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";

interface SavingsDeposit {
  id: string;
  amount: number;
  duration_days: number;
  interest_rate: number;
  expected_profit: number;
  start_date: string;
  end_date: string;
  status: string;
}

interface SavingsPool {
  id: string;
  total_deposits: number;
  saving_interest_rate: number;
  loan_interest_rate: number;
}

interface SavingsPageProps {
  userId: string | null;
  balance: number;
  onBack: () => void;
  onBalanceUpdate?: () => void;
}

const DURATION_OPTIONS = [
  { days: 7, label: "7D", bonus: 0, desc: "Flexible" },
  { days: 30, label: "30D", bonus: 0.01, desc: "+1% Bonus" },
  { days: 90, label: "90D", bonus: 0.02, desc: "+2% Bonus" },
];

export const SavingsPage = ({ userId, balance, onBack, onBalanceUpdate }: SavingsPageProps) => {
  const [amount, setAmount] = useState("");
  const [selectedDuration, setSelectedDuration] = useState(30);
  const [isDepositing, setIsDepositing] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [deposits, setDeposits] = useState<SavingsDeposit[]>([]);
  const [pool, setPool] = useState<SavingsPool | null>(null);
  const [showActiveDeposits, setShowActiveDeposits] = useState(true);

  // Load user deposits and pool info
  const loadData = useCallback(async () => {
    // Load pool info
    const { data: poolData } = await supabase
      .from("savings_pool")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (poolData) {
      setPool(poolData as SavingsPool);
    }

    if (!userId) return;

    // Load user's active deposits
    const { data: depositsData } = await supabase
      .from("savings_deposits")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (depositsData) {
      setDeposits(depositsData as SavingsDeposit[]);
    }
  }, [userId]);

  useEffect(() => {
    loadData();

    // Realtime subscription
    const channel = supabase
      .channel(`savings-page-${userId || 'anonymous'}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "savings_deposits",
        filter: userId ? `user_id=eq.${userId}` : undefined,
      }, loadData)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "savings_pool",
      }, loadData)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, loadData]);

  // Calculate expected profit
  const calculateExpectedProfit = (depositAmount: number, days: number): number => {
    if (!pool) return 0;
    const baseRate = pool.saving_interest_rate;
    const durationBonus = DURATION_OPTIONS.find(d => d.days === days)?.bonus || 0;
    const effectiveRate = baseRate + durationBonus;
    const periodRate = (effectiveRate * days) / 365;
    return depositAmount * periodRate;
  };

  const expectedProfit = amount ? calculateExpectedProfit(parseFloat(amount) || 0, selectedDuration) : 0;
  const baseAPY = pool?.saving_interest_rate || 0.05;
  const durationBonus = DURATION_OPTIONS.find(d => d.days === selectedDuration)?.bonus || 0;
  const effectiveAPY = ((baseAPY + durationBonus) * 100).toFixed(1);

  // Handle deposit
  const handleDeposit = async () => {
    if (!userId || !amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    const depositAmount = parseFloat(amount);
    if (depositAmount > balance) {
      toast.error("Insufficient balance");
      return;
    }

    setIsDepositing(true);
    try {
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + selectedDuration);
      
      const effectiveRate = baseAPY + durationBonus;
      const profit = calculateExpectedProfit(depositAmount, selectedDuration);

      // Deduct from user balance
      const { error: balanceError } = await supabase
        .from("profiles")
        .update({ balance: balance - depositAmount })
        .eq("id", userId);

      if (balanceError) throw balanceError;

      // Create deposit record
      const { error: depositError } = await supabase
        .from("savings_deposits")
        .insert({
          user_id: userId,
          amount: depositAmount,
          duration_days: selectedDuration,
          interest_rate: effectiveRate,
          expected_profit: profit,
          end_date: endDate.toISOString(),
        });

      if (depositError) throw depositError;

      // Update pool totals
      if (pool) {
        await supabase
          .from("savings_pool")
          .update({ 
            total_deposits: (pool.total_deposits || 0) + depositAmount,
            updated_at: new Date().toISOString()
          })
          .eq("id", pool.id as any);
      }

      toast.success(`Deposited $${formatNumber(depositAmount)} for ${selectedDuration} days!`);
      setAmount("");
      onBalanceUpdate?.();
      loadData();
    } catch (error: any) {
      toast.error(error.message || "Failed to deposit");
    } finally {
      setIsDepositing(false);
    }
  };

  // Handle withdrawal
  const handleWithdraw = async (deposit: SavingsDeposit) => {
    if (!userId) return;

    setIsWithdrawing(true);
    try {
      const now = new Date();
      const endDate = new Date(deposit.end_date);
      const isEarly = now < endDate;
      
      // Early withdrawal penalty: lose 50% of expected profit
      const penalty = isEarly ? deposit.expected_profit * 0.5 : 0;
      const payout = isEarly 
        ? deposit.amount - penalty 
        : deposit.amount + deposit.expected_profit;

      // Update user balance
      const { error: balanceError } = await supabase
        .from("profiles")
        .update({ balance: balance + payout })
        .eq("id", userId);

      if (balanceError) throw balanceError;

      // Update deposit status
      const { error: depositError } = await supabase
        .from("savings_deposits")
        .update({ status: isEarly ? "withdrawn" : "completed" })
        .eq("id", deposit.id);

      if (depositError) throw depositError;

      // Update pool totals
      if (pool) {
        await supabase
          .from("savings_pool")
          .update({ 
            total_deposits: Math.max(0, (pool.total_deposits || 0) - deposit.amount),
            updated_at: new Date().toISOString()
          })
          .eq("id", pool.id as any);
      }

      if (isEarly) {
        toast.warning(`Withdrawn with $${formatNumber(penalty)} penalty`);
      } else {
        toast.success(`Withdrawn $${formatNumber(payout)} (includes $${formatNumber(deposit.expected_profit)} profit)!`);
      }
      
      onBalanceUpdate?.();
      loadData();
    } catch (error: any) {
      toast.error(error.message || "Failed to withdraw");
    } finally {
      setIsWithdrawing(false);
    }
  };

  // Helpers
  const getDepositProgress = (deposit: SavingsDeposit) => {
    const start = new Date(deposit.start_date).getTime();
    const end = new Date(deposit.end_date).getTime();
    const now = Date.now();
    const progress = ((now - start) / (end - start)) * 100;
    return Math.min(100, Math.max(0, progress));
  };

  const getDaysRemaining = (deposit: SavingsDeposit) => {
    const end = new Date(deposit.end_date).getTime();
    const now = Date.now();
    const days = Math.ceil((end - now) / (1000 * 60 * 60 * 24));
    return Math.max(0, days);
  };

  const totalDeposited = deposits.reduce((sum, d) => sum + d.amount, 0);
  const totalExpectedProfit = deposits.reduce((sum, d) => sum + d.expected_profit, 0);
  const quickAmounts = [25, 50, 100, 250];

  return (
    <div className="flex flex-col h-full bg-gradient-to-b from-background via-background to-emerald-950/20">
      {/* Premium Header */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-600/20 via-green-600/10 to-teal-600/20" />
        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-24 h-24 bg-green-500/10 rounded-full blur-2xl" />
        
        <div className="relative flex items-center gap-3 p-4 pb-5">
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={onBack}
            className="rounded-full bg-white/5 backdrop-blur-sm hover:bg-white/10"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-gradient-to-br from-emerald-500 to-green-600">
                <PiggyBank className="w-4 h-4 text-white" />
              </div>
              <h1 className="text-xl font-bold tracking-tight">Savings</h1>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">Earn passive income on your deposits</p>
          </div>
          <div className="text-right bg-white/5 backdrop-blur-sm rounded-xl px-3 py-2">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Balance</div>
            <div className="text-base font-bold tabular-nums">${formatNumber(balance)}</div>
          </div>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-4 pb-8">
          
          {/* APY Stats Card */}
          <Card className="border-0 bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl shadow-2xl shadow-black/20 overflow-hidden">
            <CardContent className="p-0">
              {/* Header */}
              <div className="p-4 border-b border-white/5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Your Savings</span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] bg-blue-500/20 text-blue-400 font-medium">
                      Funds Loan Pool
                    </span>
                  </div>
                  <div className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-400">
                    {effectiveAPY}% APY
                  </div>
                </div>
                
                {/* User Stats */}
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-white tabular-nums">${formatNumber(totalDeposited)}</span>
                  {totalExpectedProfit > 0 && (
                    <span className="text-sm text-emerald-400 font-medium">+${formatNumber(totalExpectedProfit)}</span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground mt-1">Total deposited • {deposits.length} active</div>
              </div>
              
              {/* Stats Grid */}
              <div className="grid grid-cols-4 divide-x divide-white/5">
                <div className="p-3 text-center">
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Pool</div>
                  <div className="text-sm font-bold text-white tabular-nums">${formatNumber(pool?.total_deposits || 0)}</div>
                </div>
                <div className="p-3 text-center">
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Save APY</div>
                  <div className="text-sm font-bold text-emerald-400 tabular-nums">{(baseAPY * 100).toFixed(0)}%</div>
                </div>
                <div className="p-3 text-center">
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Loan APR</div>
                  <div className="text-sm font-bold text-blue-400 tabular-nums">{((pool?.loan_interest_rate || 0.12) * 100).toFixed(0)}%</div>
                </div>
                <div className="p-3 text-center">
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Active</div>
                  <div className="text-sm font-bold text-purple-400 tabular-nums">{deposits.length}</div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Deposit Form */}
          <Card className="border-0 bg-gradient-to-br from-emerald-900/30 via-green-900/20 to-teal-900/30 backdrop-blur-xl shadow-xl overflow-hidden">
            <CardContent className="p-4 space-y-4">
              {/* Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-gradient-to-br from-emerald-500/20 to-green-500/20">
                    <Coins className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <div className="font-semibold">New Deposit</div>
                    <div className="text-[10px] text-muted-foreground">Lock funds to earn interest</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10">
                  <Sparkles className="w-3 h-3 text-emerald-400" />
                  <span className="text-[10px] text-emerald-400 font-medium">Earn</span>
                </div>
              </div>

              {/* Duration Selection */}
              <div>
                <div className="text-xs text-muted-foreground mb-2">Lock Duration</div>
                <div className="grid grid-cols-3 gap-2">
                  {DURATION_OPTIONS.map((option) => (
                    <button
                      key={option.days}
                      onClick={() => setSelectedDuration(option.days)}
                      className={`relative p-3 rounded-xl text-center transition-all duration-200 ${
                        selectedDuration === option.days
                          ? "bg-gradient-to-br from-emerald-500/30 to-green-500/30 border border-emerald-500/50 shadow-lg shadow-emerald-500/20"
                          : "bg-white/5 border border-white/10 hover:bg-white/10"
                      }`}
                    >
                      <div className={`text-lg font-bold ${selectedDuration === option.days ? "text-emerald-400" : ""}`}>
                        {option.label}
                      </div>
                      <div className="text-[9px] text-muted-foreground">{option.desc}</div>
                      {selectedDuration === option.days && (
                        <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-500 flex items-center justify-center">
                          <BadgeCheck className="w-2 h-2 text-white" />
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount Input */}
              <div>
                <div className="flex justify-between text-xs mb-2">
                  <span className="text-muted-foreground">Deposit Amount</span>
                  <span className="text-muted-foreground">Available: <span className="text-emerald-400 font-medium">${formatNumber(balance)}</span></span>
                </div>
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-muted-foreground">$</div>
                  <Input
                    type="number"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="pl-10 pr-4 h-14 text-2xl font-bold bg-white/5 border-white/10 rounded-xl focus:border-emerald-500/50 focus:ring-emerald-500/20 tabular-nums"
                  />
                </div>
                
                {/* Quick Amount Buttons */}
                <div className="flex gap-2 mt-2">
                  {quickAmounts.map((amt) => (
                    <button
                      key={amt}
                      onClick={() => setAmount(Math.min(amt, balance).toString())}
                      className="flex-1 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium transition-colors"
                    >
                      ${amt}
                    </button>
                  ))}
                  <button
                    onClick={() => setAmount(balance.toString())}
                    className="flex-1 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-xs font-medium text-emerald-400 transition-colors"
                  >
                    MAX
                  </button>
                </div>
              </div>

              {/* Earnings Summary */}
              {parseFloat(amount) > 0 && (
                <div className="bg-white/5 rounded-xl p-3 space-y-2.5 border border-white/5">
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Percent className="w-3 h-3" /> APY Rate
                    </span>
                    <span className="text-sm font-semibold text-emerald-400 tabular-nums">
                      {effectiveAPY}%
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Clock className="w-3 h-3" /> Lock Period
                    </span>
                    <span className="text-sm font-semibold tabular-nums">
                      {selectedDuration} days
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-white/10">
                    <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <DollarSign className="w-3 h-3" /> Expected Profit
                    </span>
                    <span className="text-base font-bold text-emerald-400 tabular-nums">
                      +${formatNumber(expectedProfit)}
                    </span>
                  </div>
                </div>
              )}

              {/* Deposit Button */}
              <Button
                onClick={handleDeposit}
                disabled={!userId || isDepositing || !amount || parseFloat(amount) <= 0 || parseFloat(amount) > balance}
                className="w-full h-12 bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 hover:from-emerald-500 hover:via-green-500 hover:to-teal-500 border-0 rounded-xl font-semibold text-base shadow-lg shadow-emerald-500/25 transition-all duration-200"
              >
                {isDepositing ? (
                  <Loader2 className="w-5 h-5 animate-spin mr-2" />
                ) : (
                  <TrendingUp className="w-5 h-5 mr-2" />
                )}
                {isDepositing ? "Processing..." : `Deposit $${formatNumber(parseFloat(amount) || 0)}`}
              </Button>

              {/* Security Note */}
              <div className="flex items-center justify-center gap-2 text-[10px] text-muted-foreground">
                <Shield className="w-3 h-3" />
                <span>Secured deposits • Guaranteed returns</span>
              </div>
            </CardContent>
          </Card>

          {/* Active Deposits Section */}
          {deposits.length > 0 && (
            <Card className="border-0 bg-gradient-to-br from-slate-800/40 to-slate-900/40 backdrop-blur-xl overflow-hidden">
              <button
                onClick={() => setShowActiveDeposits(!showActiveDeposits)}
                className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-emerald-500/20">
                    <Wallet className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-left">
                    <div className="font-semibold flex items-center gap-2">
                      Active Deposits
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-[10px] text-emerald-400 font-bold">
                        {deposits.length}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Expected: <span className="text-emerald-400 font-semibold">+${formatNumber(totalExpectedProfit)}</span>
                    </div>
                  </div>
                </div>
                {showActiveDeposits ? (
                  <ChevronUp className="w-5 h-5 text-muted-foreground" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-muted-foreground" />
                )}
              </button>

              {showActiveDeposits && (
                <div className="px-4 pb-4 space-y-3">
                  {deposits.map((deposit) => {
                    const progress = getDepositProgress(deposit);
                    const daysLeft = getDaysRemaining(deposit);
                    const isMatured = daysLeft === 0;

                    return (
                      <div
                        key={deposit.id}
                        className={`p-3 rounded-xl border transition-all ${
                          isMatured 
                            ? "bg-emerald-500/10 border-emerald-500/30" 
                            : "bg-white/5 border-white/10"
                        }`}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold tabular-nums">${formatNumber(deposit.amount)}</span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-400">
                                {deposit.duration_days}D
                              </span>
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-0.5">
                              {(deposit.interest_rate * 100).toFixed(1)}% APY
                            </div>
                          </div>
                          <div className="text-right">
                            <div className={`font-bold tabular-nums ${isMatured ? "text-emerald-400" : "text-emerald-400/80"}`}>
                              +${formatNumber(deposit.expected_profit)}
                            </div>
                            <div className={`text-[10px] ${isMatured ? "text-emerald-400" : "text-muted-foreground"}`}>
                              {isMatured ? "✓ Ready to claim" : `${daysLeft}d left`}
                            </div>
                          </div>
                        </div>

                        <Progress value={progress} className="h-1.5 mb-3" />

                        <Button
                          size="sm"
                          onClick={() => handleWithdraw(deposit)}
                          disabled={isWithdrawing}
                          className={`w-full h-9 rounded-lg font-medium ${
                            isMatured
                              ? "bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-600 hover:to-green-600"
                              : "bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 border border-amber-500/30"
                          }`}
                        >
                          {isWithdrawing ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : isMatured ? (
                            <>
                              <Check className="w-4 h-4 mr-1" />
                              Claim ${formatNumber(deposit.amount + deposit.expected_profit)}
                            </>
                          ) : (
                            <>
                              <Info className="w-4 h-4 mr-1" />
                              Early Withdraw (50% penalty)
                            </>
                          )}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* Features Grid */}
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-white/5 rounded-xl p-3 text-center">
              <Sparkles className="w-5 h-5 mx-auto text-emerald-400 mb-1" />
              <div className="text-[10px] font-medium">{(baseAPY * 100).toFixed(0)}%</div>
              <div className="text-[9px] text-muted-foreground">Base APY</div>
            </div>
            <div className="bg-white/5 rounded-xl p-3 text-center">
              <Shield className="w-5 h-5 mx-auto text-blue-400 mb-1" />
              <div className="text-[10px] font-medium">Secured</div>
              <div className="text-[9px] text-muted-foreground">Deposits</div>
            </div>
            <div className="bg-white/5 rounded-xl p-3 text-center">
              <Zap className="w-5 h-5 mx-auto text-yellow-400 mb-1" />
              <div className="text-[10px] font-medium">Instant</div>
              <div className="text-[9px] text-muted-foreground">Withdrawals</div>
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  );
};
