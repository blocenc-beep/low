import { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Shield, CreditCard, Wallet } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { toast } from "@/hooks/use-toast";
import { SavingsVault } from "@/components/banking/SavingsVault";
import { CreditCenter } from "@/components/banking/CreditCenter";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import type { HoldingWithToken } from "@/types/trading";

interface BankingDashboardProps {
  onBack: () => void;
  userId?: string;
  section?: "savings" | "credit";
}

export const BankingDashboard = ({ onBack, userId, section = "savings" }: BankingDashboardProps) => {
  const [userBalance, setUserBalance] = useState(0);
  const [savingsAmount, setSavingsAmount] = useState("");
  const [loanAmount, setLoanAmount] = useState("");
  const [collateralAmount, setCollateralAmount] = useState(0);
  const [selectedDuration, setSelectedDuration] = useState(30);
  const [collateralType, setCollateralType] = useState<"balance" | "token">("balance");
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [selectedTokenAmount, setSelectedTokenAmount] = useState(0);
  const [userHoldings, setUserHoldings] = useState<HoldingWithToken[]>([]);

  interface SavingsDeposit {
    id: string;
    amount: number;
    duration_days: number;
    interest_rate: number;
    expected_profit: number;
    end_date: string;
    start_date: string;
    status: string;
  }

  interface ActiveLoan {
    id: string;
    amount: number;
    collateral_amount: number;
    duration_days: number;
    interest_rate: number;
    total_repayment: number;
    repayment_date: string;
    created_at: string;
    amount_repaid?: number;
    status: string;
    collateral_type?: string;
    collateral_token_id?: string;
    collateral_token_amount?: number;
    collateral_locked_price?: number;
    health_factor?: number;
    liquidation_price?: number;
  }

  interface PoolStats {
    id: string;
    total_deposits: number;
    total_loans: number;
    saving_interest_rate: number;
    loan_interest_rate: number;
    min_pool_threshold: number;
    updated_at: string;
    total_interest_earned?: number;
    saver_share_percent?: number;
    admin_share_percent?: number;
  }

  const [userSavings, setUserSavings] = useState<SavingsDeposit[]>([]);
  const [userLoans, setUserLoans] = useState<ActiveLoan[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [poolStats, setPoolStats] = useState<PoolStats | null>(null);

  const LTV_RATIO = 0.75;
  const TOKEN_LTV_RATIO = 0.65;
  const BASE_SAVINGS_APY = 5;
  const LOAN_APR = 12;
  const TOKEN_LOAN_APR = 18;

  const durations = [
    { days: 7, bonus: 0 },
    { days: 30, bonus: 0.5 },
    { days: 90, bonus: 1 },
  ];

  const currentAPY = useMemo(() => {
    if (!poolStats) return BASE_SAVINGS_APY;
    const { total_deposits, total_loans } = poolStats;
    if (total_deposits === 0) return BASE_SAVINGS_APY;
    const liquidityRatio = (total_deposits - total_loans) / total_deposits;
    
    if (liquidityRatio > 0.4) return 5;
    if (liquidityRatio > 0.2) return 6;
    if (liquidityRatio > 0.1) return 7;
    return 8;
  }, [poolStats]);

  const creditScore = useMemo(() => {
    let score = 550;
    const totalSavings = userSavings.reduce((sum, s) => sum + s.amount, 0);
    score += Math.min(75, totalSavings / 100);
    const hasNoActiveLoans = userLoans.length === 0;
    if (hasNoActiveLoans || userLoans.every(l => l.status !== 'defaulted')) {
      score += 100;
    }
    score += Math.min(60, userBalance / 200);
    const totalActiveLoans = userLoans.reduce((sum, l) => sum + l.amount, 0);
    if (totalSavings > 0) {
      const utilization = totalActiveLoans / (totalSavings * LTV_RATIO);
      if (utilization < 0.3) score += 60;
      else if (utilization < 0.6) score += 30;
    }
    return Math.min(850, Math.max(300, Math.round(score)));
  }, [userSavings, userLoans, userBalance]);

  const totalEarned = useMemo(() => {
    return userSavings.reduce((sum, s) => {
      const startDate = new Date(s.start_date);
      const now = new Date();
      const daysElapsed = Math.max(0, (now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
      const dailyRate = s.interest_rate / 365 / 100;
      return sum + (s.amount * dailyRate * daysElapsed);
    }, 0);
  }, [userSavings]);

  const totalSaved = useMemo(() => {
    return userSavings.reduce((sum, s) => sum + s.amount, 0);
  }, [userSavings]);

  // Calculate token holdings value
  const tokenHoldingsValue = useMemo(() => {
    return userHoldings.reduce((sum, h) => {
      const price = h.tokens?.current_price || 0;
      return sum + (h.amount * price);
    }, 0);
  }, [userHoldings]);

  // Calculate total credit limit including token collateral
  const totalCreditLimit = useMemo(() => {
    const balanceLimit = userBalance * LTV_RATIO;
    const tokenLimit = tokenHoldingsValue * TOKEN_LTV_RATIO;
    return balanceLimit + tokenLimit;
  }, [userBalance, tokenHoldingsValue]);

  useEffect(() => {
    loadData();
    
    const channel = supabase
      .channel('banking-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'savings_pool' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'savings_deposits' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loans' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collateral_locks' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'token_collateral_locks' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'holdings' }, loadData)
      .subscribe();

    return () => { channel.unsubscribe(); };
  }, [userId]);

  const loadData = async () => {
    let { data: pool } = await supabase
      .from("savings_pool")
      .select("*")
      .maybeSingle();
    
    if (!pool) {
      const { data: newPool } = await supabase
        .from("savings_pool")
        .insert({
          total_deposits: 0,
          total_loans: 0,
          saving_interest_rate: 5,
          loan_interest_rate: 12,
          min_pool_threshold: 1000,
          total_interest_earned: 0,
          saver_share_percent: 55,
          admin_share_percent: 28
        })
        .select()
        .single();
      pool = newPool;
    }
    
    if (pool) setPoolStats(pool);

    if (userId) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .single();
      
      if (profile) setUserBalance(profile.balance || 0);

      const { data: savings } = await supabase
        .from("savings_deposits")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false });
      
      if (savings) setUserSavings(savings);

      const { data: loans } = await supabase
        .from("loans")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("created_at", { ascending: false });
      
      if (loans) setUserLoans(loans);

      // Fetch user holdings with token data
      const { data: holdings } = await supabase
        .from("holdings")
        .select("*, tokens(*)")
        .eq("user_id", userId)
        .gt("amount", 0);

      if (holdings) setUserHoldings(holdings);
    }
  };

  const handleDeposit = async () => {
    const amount = parseFloat(savingsAmount);
    if (!amount || amount <= 0 || amount > userBalance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }
    if (!poolStats?.id) {
      toast({ title: "Pool not ready", description: "Please try again", variant: "destructive" });
      await loadData();
      return;
    }

    setIsLoading(true);
    try {
      const duration = durations.find(d => d.days === selectedDuration)!;
      const totalAPY = currentAPY + duration.bonus;
      const dailyRate = totalAPY / 365 / 100;
      const expectedProfit = amount * dailyRate * selectedDuration;
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + selectedDuration);

      await supabase
        .from("profiles")
        .update({ balance: userBalance - amount })
        .eq("id", userId);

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

      await supabase
        .from("savings_pool")
        .update({ total_deposits: (poolStats?.total_deposits || 0) + amount })
        .eq("id", poolStats?.id);

      toast({ title: "Deposit successful", description: `$${formatNumber(amount)} locked for ${selectedDuration} days` });
      setSavingsAmount("");
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to deposit", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleWithdrawEarly = async (savingsId: string) => {
    const saving = userSavings.find(s => s.id === savingsId);
    if (!saving) return;

    setIsLoading(true);
    try {
      const penalty = saving.amount * 0.02;
      const returnAmount = saving.amount - penalty;

      await supabase
        .from("profiles")
        .update({ balance: userBalance + returnAmount })
        .eq("id", userId);

      await supabase
        .from("savings_deposits")
        .update({ 
          status: "withdrawn",
          withdrawn_early: true,
          withdrawal_penalty: penalty
        })
        .eq("id", savingsId);

      await supabase
        .from("savings_pool")
        .update({ total_deposits: Math.max(0, (poolStats?.total_deposits || 0) - saving.amount) })
        .eq("id", poolStats?.id);

      toast({ 
        title: "Withdrawal complete", 
        description: `$${formatNumber(returnAmount)} returned ($${formatNumber(penalty)} penalty deducted)` 
      });
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to withdraw", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleBorrow = async () => {
    const amount = parseFloat(loanAmount);
    const maxLoan = collateralAmount * LTV_RATIO;
    
    if (!amount || amount <= 0 || amount > maxLoan || collateralAmount > userBalance) {
      toast({ title: "Invalid loan amount", variant: "destructive" });
      return;
    }
    if (!poolStats?.id) {
      toast({ title: "Pool not ready", description: "Please try again", variant: "destructive" });
      await loadData();
      return;
    }

    setIsLoading(true);
    try {
      const dailyRate = LOAN_APR / 365 / 100;
      const interest = amount * dailyRate * selectedDuration;
      const totalRepayment = amount + interest;
      const repaymentDate = new Date();
      repaymentDate.setDate(repaymentDate.getDate() + selectedDuration);

      const newBalance = userBalance - collateralAmount + amount;
      await supabase
        .from("profiles")
        .update({ balance: newBalance })
        .eq("id", userId);

      const { data: loan } = await supabase
        .from("loans")
        .insert({
          user_id: userId,
          amount,
          collateral_amount: collateralAmount,
          collateral_status: 'locked',
          collateral_type: 'balance',
          duration_days: selectedDuration,
          interest_rate: LOAN_APR,
          daily_interest: interest / selectedDuration,
          total_repayment: totalRepayment,
          repayment_date: repaymentDate.toISOString(),
          health_factor: 999,
        })
        .select()
        .single();

      if (loan) {
        await supabase
          .from("collateral_locks")
          .insert({
            user_id: userId,
            loan_id: loan.id,
            amount: collateralAmount,
            status: 'locked',
            release_date: repaymentDate.toISOString(),
          });
      }

      await supabase
        .from("savings_pool")
        .update({ total_loans: (poolStats?.total_loans || 0) + amount })
        .eq("id", poolStats?.id);

      toast({ 
        title: "Loan approved", 
        description: `$${formatNumber(amount)} added to wallet. $${formatNumber(collateralAmount)} collateral locked.` 
      });
      setLoanAmount("");
      setCollateralAmount(0);
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to process loan", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleBorrowWithToken = async (tokenId: string, tokenAmount: number, loanAmt: number) => {
    const holding = userHoldings.find(h => h.token_id === tokenId);
    if (!holding || !holding.tokens) {
      toast({ title: "Token not found", variant: "destructive" });
      return;
    }

    const tokenPrice = holding.tokens.current_price || 0;
    const collateralValue = tokenAmount * tokenPrice;
    const maxLoan = collateralValue * TOKEN_LTV_RATIO;

    if (loanAmt > maxLoan || tokenAmount > holding.amount) {
      toast({ title: "Invalid loan amount", variant: "destructive" });
      return;
    }
    if (!poolStats?.id) {
      toast({ title: "Pool not ready", description: "Please try again", variant: "destructive" });
      await loadData();
      return;
    }

    setIsLoading(true);
    try {
      const dailyRate = TOKEN_LOAN_APR / 365 / 100;
      const interest = loanAmt * dailyRate * selectedDuration;
      const totalRepayment = loanAmt + interest;
      const repaymentDate = new Date();
      repaymentDate.setDate(repaymentDate.getDate() + selectedDuration);

      // Calculate health factor and liquidation price
      const healthFactor = (collateralValue * TOKEN_LTV_RATIO) / loanAmt;
      const liquidationPrice = loanAmt / (tokenAmount * TOKEN_LTV_RATIO);

      // Reduce user's token holdings
      const newTokenAmount = holding.amount - tokenAmount;
      await supabase
        .from("holdings")
        .update({ amount: newTokenAmount })
        .eq("user_id", userId)
        .eq("token_id", tokenId);

      // Add loan amount to user balance
      await supabase
        .from("profiles")
        .update({ balance: userBalance + loanAmt })
        .eq("id", userId);

      // Create loan with token collateral info
      const { data: loan } = await supabase
        .from("loans")
        .insert({
          user_id: userId,
          amount: loanAmt,
          collateral_amount: collateralValue,
          collateral_status: 'locked',
          collateral_type: 'token',
          collateral_token_id: tokenId,
          collateral_token_amount: tokenAmount,
          collateral_locked_price: tokenPrice,
          duration_days: selectedDuration,
          interest_rate: TOKEN_LOAN_APR,
          daily_interest: interest / selectedDuration,
          total_repayment: totalRepayment,
          repayment_date: repaymentDate.toISOString(),
          health_factor: healthFactor,
          liquidation_price: liquidationPrice,
        })
        .select()
        .single();

      if (loan) {
        // Create token collateral lock
        await supabase
          .from("token_collateral_locks")
          .insert({
            user_id: userId,
            loan_id: loan.id,
            token_id: tokenId,
            token_amount: tokenAmount,
            locked_price: tokenPrice,
            current_value: collateralValue,
            status: 'locked',
          });
      }

      await supabase
        .from("savings_pool")
        .update({ total_loans: (poolStats?.total_loans || 0) + loanAmt })
        .eq("id", poolStats?.id);

      toast({ 
        title: "Token loan approved", 
        description: `$${formatNumber(loanAmt)} borrowed against ${formatNumber(tokenAmount)} ${holding.tokens.symbol}` 
      });
      setLoanAmount("");
      setSelectedTokenId(null);
      setSelectedTokenAmount(0);
      setCollateralType("balance");
      loadData();
    } catch (error) {
      console.error("Token borrow error:", error);
      toast({ title: "Error", description: "Failed to process token loan", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleRepayFull = async (loanId: string) => {
    const loan = userLoans.find(l => l.id === loanId);
    if (!loan) return;

    const remaining = loan.total_repayment - (loan.amount_repaid || 0);
    if (remaining > userBalance) {
      toast({ title: "Insufficient balance", variant: "destructive" });
      return;
    }

    setIsLoading(true);
    try {
      let newBalance = userBalance - remaining;

      if (loan.collateral_type === 'token' && loan.collateral_token_id && loan.collateral_token_amount) {
        // Return token collateral
        const { data: holding } = await supabase
          .from("holdings")
          .select("*")
          .eq("user_id", userId)
          .eq("token_id", loan.collateral_token_id)
          .single();

        if (holding) {
          await supabase
            .from("holdings")
            .update({ amount: holding.amount + loan.collateral_token_amount })
            .eq("id", holding.id);
        } else {
          await supabase
            .from("holdings")
            .insert({
              user_id: userId,
              token_id: loan.collateral_token_id,
              amount: loan.collateral_token_amount,
              buy_price: loan.collateral_locked_price,
            });
        }

        // Mark token collateral as released
        await supabase
          .from("token_collateral_locks")
          .update({ status: 'released' })
          .eq("loan_id", loanId);
      } else {
        // Balance collateral - return it
        newBalance += (loan.collateral_amount || 0);

        await supabase
          .from("collateral_locks")
          .update({ status: 'released' })
          .eq("loan_id", loanId);
      }

      await supabase
        .from("profiles")
        .update({ balance: newBalance })
        .eq("id", userId);

      // Track interest earned
      const interestPaid = remaining - loan.amount;
      await supabase
        .from("savings_pool")
        .update({ 
          total_loans: Math.max(0, (poolStats?.total_loans || 0) - loan.amount),
          total_interest_earned: (poolStats?.total_interest_earned || 0) + interestPaid
        })
        .eq("id", poolStats?.id);

      await supabase
        .from("loans")
        .update({ 
          status: "repaid",
          collateral_status: 'released'
        })
        .eq("id", loanId);

      const collateralMsg = loan.collateral_type === 'token' 
        ? `${formatNumber(loan.collateral_token_amount || 0)} tokens returned`
        : `$${formatNumber(loan.collateral_amount || 0)} collateral released`;

      toast({ 
        title: "Loan repaid", 
        description: collateralMsg
      });
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to repay loan", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const handleRepayPartial = async (loanId: string, amount: number) => {
    const loan = userLoans.find(l => l.id === loanId);
    if (!loan || amount <= 0 || amount > userBalance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }

    const remaining = loan.total_repayment - (loan.amount_repaid || 0);
    if (amount >= remaining) {
      return handleRepayFull(loanId);
    }

    setIsLoading(true);
    try {
      await supabase
        .from("profiles")
        .update({ balance: userBalance - amount })
        .eq("id", userId);

      toast({ title: "Payment complete", description: `$${formatNumber(amount)} applied to loan.` });
      loadData();
    } catch (error) {
      toast({ title: "Error", description: "Failed to process payment", variant: "destructive" });
    }
    setIsLoading(false);
  };

  const [activeTab, setActiveTab] = useState<"savings" | "credit">(section);
  const isMobile = useIsMobile();
  
  const [headerVisible, setHeaderVisible] = useState(true);
  const lastScrollY = useRef(0);
  
  useEffect(() => {
    if (!isMobile) return;
    
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const scrollingDown = currentScrollY > lastScrollY.current;
      const scrollThreshold = 50;
      
      if (currentScrollY < scrollThreshold) {
        setHeaderVisible(true);
      } else if (scrollingDown && currentScrollY > scrollThreshold) {
        setHeaderVisible(false);
      } else if (!scrollingDown) {
        setHeaderVisible(true);
      }
      
      lastScrollY.current = currentScrollY;
    };
    
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isMobile]);

  return (
    <div className="min-h-screen phantom-bg">
      {/* Phantom-style Header */}
      <div className={cn(
        "sticky top-0 z-20 transition-all duration-300 ease-out",
        isMobile && !headerVisible && "-translate-y-full opacity-0 pointer-events-none"
      )}>
        <div className="absolute inset-0 bg-gradient-to-b from-[hsl(260,60%,8%)] via-[hsl(260,50%,6%)] to-transparent pointer-events-none" />
        
        <div className="relative px-4 pt-4 pb-6">
          <div className="flex items-center justify-between mb-6">
            <button 
              onClick={onBack} 
              className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-all active:scale-95"
            >
              <ArrowLeft className="w-5 h-5 text-white/80" />
            </button>
            
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10">
              <Wallet className="w-4 h-4 text-white/60" />
              <span className="text-sm font-semibold text-white tabular-nums">${formatNumber(userBalance)}</span>
            </div>
          </div>

          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 mb-3">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-medium text-white/60">
                {activeTab === "savings" ? "Vault Balance" : "Credit Available"}
              </span>
            </div>
            <h1 className="text-5xl font-bold text-white tabular-nums tracking-tight phantom-glow-text">
              ${formatNumber(activeTab === "savings" ? totalSaved : totalCreditLimit)}
            </h1>
            {activeTab === "savings" && totalEarned > 0 && (
              <p className="text-emerald-400 text-sm font-medium mt-2 tabular-nums">
                +${formatNumber(totalEarned)} earned
              </p>
            )}
            {activeTab === "credit" && tokenHoldingsValue > 0 && (
              <p className="text-violet-400 text-xs font-medium mt-2">
                Includes ${formatNumber(tokenHoldingsValue * TOKEN_LTV_RATIO)} from token holdings
              </p>
            )}
          </div>

        </div>
      </div>

      {/* Tab Selector */}
      <div className={cn(
        "sticky z-10 px-4 py-3 bg-gradient-to-b from-[hsl(260,50%,6%)] to-transparent transition-all",
        isMobile && !headerVisible ? "top-0" : "top-[200px]"
      )}>
        <div className="flex gap-2 p-1.5 bg-white/5 rounded-2xl border border-white/10 backdrop-blur-xl">
          <button
            onClick={() => setActiveTab("savings")}
            className={cn(
              "flex-1 py-3 px-4 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2",
              activeTab === "savings"
                ? "bg-gradient-to-r from-emerald-500/30 to-teal-500/20 text-emerald-400 shadow-lg shadow-emerald-500/10"
                : "text-white/50 hover:text-white/70 hover:bg-white/5"
            )}
          >
            <Shield className="w-4 h-4" />
            Savings
          </button>
          <button
            onClick={() => setActiveTab("credit")}
            className={cn(
              "flex-1 py-3 px-4 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2",
              activeTab === "credit"
                ? "bg-gradient-to-r from-violet-500/30 to-purple-500/20 text-violet-400 shadow-lg shadow-violet-500/10"
                : "text-white/50 hover:text-white/70 hover:bg-white/5"
            )}
          >
            <CreditCard className="w-4 h-4" />
            Credit
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="px-4 pb-24 -mt-2">
        <div 
          key={activeTab}
          className="animate-in fade-in slide-in-from-bottom-4 duration-500"
        >
          {activeTab === "savings" ? (
            <SavingsVault
              userBalance={userBalance}
              userSavings={userSavings}
              totalEarned={totalEarned}
              currentAPY={currentAPY}
              savingsAmount={savingsAmount}
              setSavingsAmount={setSavingsAmount}
              selectedDuration={selectedDuration}
              setSelectedDuration={setSelectedDuration}
              onDeposit={handleDeposit}
              onWithdrawEarly={handleWithdrawEarly}
              isLoading={isLoading}
              poolStats={poolStats}
            />
          ) : (
            <CreditCenter
              userBalance={userBalance}
              creditScore={creditScore}
              userLoans={userLoans}
              loanAmount={loanAmount}
              setLoanAmount={setLoanAmount}
              collateralAmount={collateralAmount}
              setCollateralAmount={setCollateralAmount}
              selectedDuration={selectedDuration}
              setSelectedDuration={setSelectedDuration}
              onBorrow={handleBorrow}
              onBorrowWithToken={handleBorrowWithToken}
              onRepayFull={handleRepayFull}
              isLoading={isLoading}
              loanAPR={LOAN_APR}
              tokenLoanAPR={TOKEN_LOAN_APR}
              userHoldings={userHoldings}
              collateralType={collateralType}
              setCollateralType={setCollateralType}
              selectedTokenId={selectedTokenId}
              setSelectedTokenId={setSelectedTokenId}
              selectedTokenAmount={selectedTokenAmount}
              setSelectedTokenAmount={setSelectedTokenAmount}
            />
          )}
        </div>
      </div>
    </div>
  );
};
