import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatNumber } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  TrendingUp,
  Wallet,
  Users,
  Activity,
  RefreshCw,
  Loader2,
  PiggyBank,
  CreditCard,
  Pickaxe,
  Gift,
  Percent,
  DollarSign,
  BarChart3,
  Coins,
} from "lucide-react";

interface PlatformStats {
  // Deposits & Withdrawals
  totalDeposits: number;
  pendingDeposits: number;
  approvedDeposits: number;
  totalWithdrawals: number;
  pendingWithdrawals: number;
  approvedWithdrawals: number;
  
  // Users
  totalUsers: number;
  activeUsers: number;
  
  // Trading
  totalTrades: number;
  tradingVolume: number;
  tradingFees: number;
  
  // Savings
  totalSavingsDeposits: number;
  activeSavings: number;
  savingsInterestPaid: number;
  
  // Loans
  totalLoansIssued: number;
  activeLoans: number;
  loanInterestEarned: number;
  
  // Mining
  totalMiningInvestments: number;
  miningPayouts: number;
  
  // Platform Revenue
  totalPlatformRevenue: number;
  
  // Net Balance
  netBalance: number;
}

export const OverviewTab = () => {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStats = async () => {
    setLoading(true);
    
    try {
      // Parallel fetch all data
      const [
        depositsResult,
        withdrawsResult,
        usersResult,
        tradesResult,
        savingsResult,
        loansResult,
        miningResult,
        revenueResult,
        investmentPoolResult,
      ] = await Promise.all([
        // Deposits
        supabase.from("deposit_requests").select("amount, status"),
        // Withdrawals
        supabase.from("withdraw_requests").select("amount, status"),
        // Users
        supabase.from("profiles").select("id, created_at"),
        // Trades
        supabase.from("trades").select("amount, price"),
        // Savings
        supabase.from("savings_deposits").select("amount, status, expected_profit"),
        // Loans
        supabase.from("loans").select("amount, status, total_repayment, daily_interest"),
        // Mining sessions
        supabase.from("mining_sessions").select("total_invested, total_mined"),
        // Platform revenue
        supabase.from("platform_revenue").select("amount, source"),
        // Investment pool
        supabase.from("investment_pool").select("*").limit(1).maybeSingle(),
      ]);

      const deposits = depositsResult.data || [];
      const withdraws = withdrawsResult.data || [];
      const users = usersResult.data || [];
      const trades = tradesResult.data || [];
      const savings = savingsResult.data || [];
      const loans = loansResult.data || [];
      const mining = miningResult.data || [];
      const revenue = revenueResult.data || [];
      const pool = investmentPoolResult.data;

      // Calculate deposit stats
      const approvedDeposits = deposits.filter(d => d.status === "approved" || d.status === "confirmed");
      const pendingDeposits = deposits.filter(d => d.status === "pending");
      const totalDeposits = approvedDeposits.reduce((sum, d) => sum + d.amount, 0);

      // Calculate withdrawal stats
      const approvedWithdraws = withdraws.filter(w => w.status === "approved" || w.status === "completed");
      const pendingWithdraws = withdraws.filter(w => w.status === "pending");
      const totalWithdrawals = approvedWithdraws.reduce((sum, w) => sum + w.amount, 0);

      // User stats
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const activeUsers = users.filter(u => new Date(u.created_at) >= thirtyDaysAgo).length;

      // Trading stats
      const tradingVolume = trades.reduce((sum, t) => sum + (t.amount * t.price), 0);
      const tradingFees = tradingVolume * 0.001; // Assuming 0.1% fee

      // Savings stats
      const activeSavingsDeposits = savings.filter(s => s.status === "active");
      const totalSavingsDeposits = activeSavingsDeposits.reduce((sum, s) => sum + s.amount, 0);
      const savingsInterestPaid = savings.filter(s => s.status === "completed")
        .reduce((sum, s) => sum + s.expected_profit, 0);

      // Loan stats
      const activeLoansData = loans.filter(l => l.status === "active");
      const totalLoansIssued = loans.reduce((sum, l) => sum + l.amount, 0);
      const activeLoansAmount = activeLoansData.reduce((sum, l) => sum + l.amount, 0);
      const loanInterestEarned = loans.filter(l => l.status === "repaid")
        .reduce((sum, l) => sum + (l.total_repayment - l.amount), 0);

      // Mining stats
      const totalMiningInvestments = mining.reduce((sum, m) => sum + (m.total_invested || 0), 0);
      const miningPayouts = mining.reduce((sum, m) => sum + m.total_mined, 0);

      // Platform revenue
      const totalPlatformRevenue = revenue.reduce((sum, r) => sum + r.amount, 0);

      // Net balance calculation
      const netBalance = totalDeposits - totalWithdrawals + tradingFees + loanInterestEarned - miningPayouts - savingsInterestPaid;

      setStats({
        totalDeposits,
        pendingDeposits: pendingDeposits.reduce((sum, d) => sum + d.amount, 0),
        approvedDeposits: approvedDeposits.length,
        totalWithdrawals,
        pendingWithdrawals: pendingWithdraws.reduce((sum, w) => sum + w.amount, 0),
        approvedWithdrawals: approvedWithdraws.length,
        totalUsers: users.length,
        activeUsers,
        totalTrades: trades.length,
        tradingVolume,
        tradingFees,
        totalSavingsDeposits,
        activeSavings: activeSavingsDeposits.length,
        savingsInterestPaid,
        totalLoansIssued,
        activeLoans: activeLoansData.length,
        loanInterestEarned,
        totalMiningInvestments,
        miningPayouts,
        totalPlatformRevenue,
        netBalance,
      });
    } catch (error) {
      console.error("Error loading stats:", error);
    }
    
    setLoading(false);
  };

  useEffect(() => {
    loadStats();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!stats) return null;

  const StatCard = ({ 
    title, 
    value, 
    icon: Icon, 
    color = "text-primary",
    bgColor = "bg-primary/10",
    subtitle,
    subValue,
  }: {
    title: string;
    value: string | number;
    icon: any;
    color?: string;
    bgColor?: string;
    subtitle?: string;
    subValue?: string | number;
  }) => (
    <div className={`p-4 rounded-xl border border-border ${bgColor}`}>
      <div className="flex items-center gap-3 mb-2">
        <div className={`p-2 rounded-lg ${bgColor}`}>
          <Icon className={`w-5 h-5 ${color}`} />
        </div>
        <span className="text-sm font-medium text-muted-foreground">{title}</span>
      </div>
      <div className={`text-2xl font-bold ${color}`}>{value}</div>
      {subtitle && (
        <div className="mt-1 text-xs text-muted-foreground">
          {subtitle}: <span className="font-medium">{subValue}</span>
        </div>
      )}
    </div>
  );

  return (
    <ScrollArea className="h-full">
      <div className="p-4 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-primary" />
              Platform Overview
            </h2>
            <p className="text-xs text-muted-foreground mt-1">সব ক্যালকুলেশন একসাথে</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={loadStats}
            disabled={loading}
            className="gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

        {/* Net Balance Card - Hero */}
        <div className="p-6 rounded-2xl bg-gradient-to-br from-primary/20 via-primary/10 to-background border border-primary/30">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-3 rounded-xl bg-primary/20">
              <Wallet className="w-6 h-6 text-primary" />
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Net Platform Balance</div>
              <div className="text-3xl font-bold text-primary">
                ৳{formatNumber(stats.netBalance, 2)}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4 mt-4 pt-4 border-t border-border/50">
            <div className="text-center">
              <div className="text-xs text-muted-foreground">Total In</div>
              <div className="text-lg font-bold text-success">+৳{formatNumber(stats.totalDeposits, 0)}</div>
            </div>
            <div className="text-center">
              <div className="text-xs text-muted-foreground">Total Out</div>
              <div className="text-lg font-bold text-destructive">-৳{formatNumber(stats.totalWithdrawals, 0)}</div>
            </div>
            <div className="text-center">
              <div className="text-xs text-muted-foreground">Revenue</div>
              <div className="text-lg font-bold text-amber-500">৳{formatNumber(stats.totalPlatformRevenue, 0)}</div>
            </div>
          </div>
        </div>

        {/* Users Section */}
        <div>
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Users className="w-4 h-4" /> Users
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              title="Total Users"
              value={formatNumber(stats.totalUsers, 0)}
              icon={Users}
              color="text-blue-500"
              bgColor="bg-blue-500/10"
            />
            <StatCard
              title="Active (30d)"
              value={formatNumber(stats.activeUsers, 0)}
              icon={Activity}
              color="text-green-500"
              bgColor="bg-green-500/10"
            />
          </div>
        </div>

        {/* Deposits & Withdrawals */}
        <div>
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <DollarSign className="w-4 h-4" /> Money Flow
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              title="Total Deposits"
              value={`৳${formatNumber(stats.totalDeposits, 0)}`}
              icon={ArrowDownCircle}
              color="text-success"
              bgColor="bg-success/10"
              subtitle="Pending"
              subValue={`৳${formatNumber(stats.pendingDeposits, 0)}`}
            />
            <StatCard
              title="Total Withdrawals"
              value={`৳${formatNumber(stats.totalWithdrawals, 0)}`}
              icon={ArrowUpCircle}
              color="text-destructive"
              bgColor="bg-destructive/10"
              subtitle="Pending"
              subValue={`৳${formatNumber(stats.pendingWithdrawals, 0)}`}
            />
          </div>
        </div>

        {/* Trading */}
        <div>
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <TrendingUp className="w-4 h-4" /> Trading
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              title="Total Trades"
              value={formatNumber(stats.totalTrades, 0)}
              icon={Activity}
              color="text-purple-500"
              bgColor="bg-purple-500/10"
            />
            <StatCard
              title="Trading Volume"
              value={`৳${formatNumber(stats.tradingVolume, 0)}`}
              icon={TrendingUp}
              color="text-purple-500"
              bgColor="bg-purple-500/10"
              subtitle="Fees Earned"
              subValue={`৳${formatNumber(stats.tradingFees, 2)}`}
            />
          </div>
        </div>

        {/* Savings & Loans */}
        <div>
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <PiggyBank className="w-4 h-4" /> Savings & Loans
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              title="Active Savings"
              value={`৳${formatNumber(stats.totalSavingsDeposits, 0)}`}
              icon={PiggyBank}
              color="text-emerald-500"
              bgColor="bg-emerald-500/10"
              subtitle="Interest Paid"
              subValue={`৳${formatNumber(stats.savingsInterestPaid, 2)}`}
            />
            <StatCard
              title="Loans Issued"
              value={`৳${formatNumber(stats.totalLoansIssued, 0)}`}
              icon={CreditCard}
              color="text-orange-500"
              bgColor="bg-orange-500/10"
              subtitle="Interest Earned"
              subValue={`৳${formatNumber(stats.loanInterestEarned, 2)}`}
            />
          </div>
        </div>

        {/* Mining */}
        <div>
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Pickaxe className="w-4 h-4" /> Mining
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <StatCard
              title="Total Invested"
              value={`৳${formatNumber(stats.totalMiningInvestments, 0)}`}
              icon={Coins}
              color="text-amber-500"
              bgColor="bg-amber-500/10"
            />
            <StatCard
              title="Total Payouts"
              value={`৳${formatNumber(stats.miningPayouts, 0)}`}
              icon={Gift}
              color="text-amber-500"
              bgColor="bg-amber-500/10"
            />
          </div>
        </div>

        {/* Earnings Breakdown */}
        <div className="p-4 rounded-xl bg-gradient-to-br from-amber-500/10 to-background border border-amber-500/20">
          <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <Percent className="w-4 h-4 text-amber-500" /> Earnings Breakdown
          </h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <span className="text-sm text-muted-foreground">Trading Fees</span>
              <span className="font-bold text-success">+৳{formatNumber(stats.tradingFees, 2)}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <span className="text-sm text-muted-foreground">Loan Interest</span>
              <span className="font-bold text-success">+৳{formatNumber(stats.loanInterestEarned, 2)}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <span className="text-sm text-muted-foreground">Savings Interest (Paid)</span>
              <span className="font-bold text-destructive">-৳{formatNumber(stats.savingsInterestPaid, 2)}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <span className="text-sm text-muted-foreground">Mining Payouts</span>
              <span className="font-bold text-destructive">-৳{formatNumber(stats.miningPayouts, 2)}</span>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-primary/10 border border-primary/20">
              <span className="text-sm font-medium">Platform Revenue</span>
              <span className="font-bold text-primary">৳{formatNumber(stats.totalPlatformRevenue, 2)}</span>
            </div>
          </div>
        </div>
      </div>
    </ScrollArea>
  );
};

export default OverviewTab;
