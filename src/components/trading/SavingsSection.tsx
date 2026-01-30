import { useState, useEffect, useCallback } from "react";
import { Wallet, Clock, TrendingUp, Loader2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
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

interface SavingsSectionProps {
  userId: string | null;
  balance: number;
  onBalanceUpdate?: () => void;
}

const DURATION_OPTIONS = [
  { days: 7, label: "7 Days", bonus: 0 },
  { days: 30, label: "30 Days", bonus: 0.01 },
  { days: 90, label: "90 Days", bonus: 0.02 },
];

export const SavingsSection = ({ userId, balance, onBalanceUpdate }: SavingsSectionProps) => {
  const [amount, setAmount] = useState("");
  const [selectedDuration, setSelectedDuration] = useState(30);
  const [isDepositing, setIsDepositing] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [deposits, setDeposits] = useState<SavingsDeposit[]>([]);
  const [pool, setPool] = useState<SavingsPool | null>(null);

  // Load user deposits and pool info
  const loadData = useCallback(async () => {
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

    // Load pool info
    const { data: poolData } = await supabase
      .from("savings_pool")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (poolData) {
      setPool(poolData as SavingsPool);
    }
  }, [userId]);

  useEffect(() => {
    loadData();

    // Realtime subscription
    if (!userId) return;

    const channel = supabase
      .channel(`savings-${userId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "savings_deposits",
        filter: `user_id=eq.${userId}`,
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
    // Annual rate to period rate
    const periodRate = (effectiveRate * days) / 365;
    return depositAmount * periodRate;
  };

  const expectedProfit = amount ? calculateExpectedProfit(parseFloat(amount) || 0, selectedDuration) : 0;
  const effectiveAPY = pool ? ((pool.saving_interest_rate + (DURATION_OPTIONS.find(d => d.days === selectedDuration)?.bonus || 0)) * 100).toFixed(1) : "5.0";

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
      
      const effectiveRate = (pool?.saving_interest_rate || 0.05) + (DURATION_OPTIONS.find(d => d.days === selectedDuration)?.bonus || 0);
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

  // Handle early withdrawal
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

  // Calculate progress for each deposit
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

  return (
    <div className="space-y-4">
      {/* Deposit Form Card */}
      <Card className="bg-gradient-to-br from-emerald-500/10 to-green-600/5 border-emerald-500/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-400" />
            New Savings Deposit
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Duration Selection */}
          <div className="grid grid-cols-3 gap-2">
            {DURATION_OPTIONS.map((option) => (
              <Button
                key={option.days}
                variant={selectedDuration === option.days ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedDuration(option.days)}
                className={`text-xs ${selectedDuration === option.days ? "bg-emerald-500 hover:bg-emerald-600" : ""}`}
              >
                {option.label}
                {option.bonus > 0 && (
                  <span className="ml-1 text-[10px] text-emerald-300">+{option.bonus * 100}%</span>
                )}
              </Button>
            ))}
          </div>

          {/* Amount Input */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Amount</span>
              <span>Balance: ${formatNumber(balance)}</span>
            </div>
            <Input
              type="number"
              placeholder="Enter amount..."
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="bg-background/50"
            />
          </div>

          {/* Expected Profit Display */}
          <div className="bg-background/50 rounded-lg p-3 space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">APY Rate</span>
              <span className="text-emerald-400 font-medium">{effectiveAPY}%</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Expected Profit</span>
              <span className="text-emerald-400 font-bold">+${formatNumber(expectedProfit)}</span>
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Lock Period</span>
              <span>{selectedDuration} days</span>
            </div>
          </div>

          {/* Deposit Button */}
          <Button
            onClick={handleDeposit}
            disabled={!userId || isDepositing || !amount || parseFloat(amount) <= 0}
            className="w-full bg-emerald-500 hover:bg-emerald-600"
          >
            {isDepositing ? (
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
            ) : (
              <TrendingUp className="w-4 h-4 mr-2" />
            )}
            Deposit & Earn
          </Button>
        </CardContent>
      </Card>

      {/* Active Deposits */}
      {deposits.length > 0 && (
        <Card className="bg-card/50 border-border/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-400" />
                Your Savings ({deposits.length})
              </span>
              <span className="text-xs text-emerald-400">
                +${formatNumber(totalExpectedProfit)} expected
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {deposits.map((deposit) => {
              const progress = getDepositProgress(deposit);
              const daysLeft = getDaysRemaining(deposit);
              const isMatured = daysLeft === 0;

              return (
                <div 
                  key={deposit.id} 
                  className={`p-3 rounded-lg border ${isMatured ? "bg-emerald-500/10 border-emerald-500/30" : "bg-background/50 border-border/50"}`}
                >
                  <div className="flex justify-between items-center mb-2">
                    <div>
                      <span className="text-sm font-medium">${formatNumber(deposit.amount)}</span>
                      <span className="text-xs text-muted-foreground ml-2">{deposit.duration_days}d</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-emerald-400">+${formatNumber(deposit.expected_profit)}</span>
                      {isMatured && (
                        <span className="ml-2 text-xs bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded">
                          <Check className="w-3 h-3 inline" /> Ready
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <Progress value={progress} className="h-1.5 mb-2" />
                  
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-muted-foreground">
                      {isMatured ? "Matured!" : `${daysLeft} days left`}
                    </span>
                    <Button
                      size="sm"
                      variant={isMatured ? "default" : "outline"}
                      onClick={() => handleWithdraw(deposit)}
                      disabled={isWithdrawing}
                      className={`text-xs h-7 ${isMatured ? "bg-emerald-500 hover:bg-emerald-600" : ""}`}
                    >
                      {isWithdrawing ? <Loader2 className="w-3 h-3 animate-spin" /> : "Withdraw"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-card/50 rounded-lg p-3 border border-border/50">
          <div className="text-xs text-muted-foreground">Total Deposited</div>
          <div className="text-lg font-bold text-emerald-400">${formatNumber(totalDeposited)}</div>
        </div>
        <div className="bg-card/50 rounded-lg p-3 border border-border/50">
          <div className="text-xs text-muted-foreground">Pool Size</div>
          <div className="text-lg font-bold">${formatNumber(pool?.total_deposits || 0)}</div>
        </div>
      </div>
    </div>
  );
};
