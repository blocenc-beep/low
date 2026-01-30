import { useState, useEffect, useCallback } from "react";
import { 
  TrendingUp, DollarSign, Percent, PiggyBank, Landmark, 
  BarChart3, ArrowUpRight, ArrowDownRight, RefreshCw
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { formatNumber } from "@/lib/formatNumber";

interface SavingsPool {
  id: string;
  total_deposits: number;
  total_loans: number;
  saving_interest_rate: number;
  loan_interest_rate: number;
  min_pool_threshold: number;
}

export const AdminProfitDashboard = () => {
  const [pool, setPool] = useState<SavingsPool | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    const { data: poolData } = await supabase
      .from("savings_pool")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (poolData) {
      setPool(poolData as SavingsPool);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadData();

    const channel = supabase
      .channel("admin-dashboard")
      .on("postgres_changes", { event: "*", schema: "public", table: "savings_pool" }, loadData)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData]);

  // Calculations
  const totalDeposits = pool?.total_deposits || 0;
  const totalLoans = pool?.total_loans || 0;
  const savingsRate = pool?.saving_interest_rate || 0.05;
  const loanRate = pool?.loan_interest_rate || 0.12;
  const platformSpread = loanRate - savingsRate; // 7%
  
  // Annual interest calculations
  const annualInterestEarned = totalLoans * loanRate;
  const annualInterestPaid = totalDeposits * savingsRate;
  const annualNetProfit = annualInterestEarned - annualInterestPaid;
  
  // Monthly estimates
  const monthlyInterestEarned = annualInterestEarned / 12;
  const monthlyInterestPaid = annualInterestPaid / 12;
  const monthlyNetProfit = annualNetProfit / 12;

  // Pool utilization
  const loanCapacity = totalDeposits * 0.80;
  const utilizationRate = loanCapacity > 0 ? (totalLoans / loanCapacity) * 100 : 0;
  const reserveAmount = totalDeposits * 0.20;
  const availableLiquidity = Math.max(0, loanCapacity - totalLoans);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" />
            Admin Profit Dashboard
          </h2>
          <p className="text-sm text-muted-foreground">Real-time banking metrics & profit tracking</p>
        </div>
        <Button size="sm" variant="outline" onClick={loadData} disabled={isLoading}>
          <RefreshCw className={`w-4 h-4 mr-1 ${isLoading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Interest Rates Overview */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="bg-emerald-500/10 border-emerald-500/30">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <PiggyBank className="w-4 h-4 text-emerald-400" />
              <span className="text-xs text-muted-foreground">Savings APY</span>
            </div>
            <div className="text-2xl font-bold text-emerald-400">{(savingsRate * 100).toFixed(0)}%</div>
            <div className="text-[10px] text-muted-foreground">Paid to users</div>
          </CardContent>
        </Card>

        <Card className="bg-blue-500/10 border-blue-500/30">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Landmark className="w-4 h-4 text-blue-400" />
              <span className="text-xs text-muted-foreground">Loan APR</span>
            </div>
            <div className="text-2xl font-bold text-blue-400">{(loanRate * 100).toFixed(0)}%</div>
            <div className="text-[10px] text-muted-foreground">Charged on loans</div>
          </CardContent>
        </Card>

        <Card className="bg-purple-500/10 border-purple-500/30">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Percent className="w-4 h-4 text-purple-400" />
              <span className="text-xs text-muted-foreground">Platform Spread</span>
            </div>
            <div className="text-2xl font-bold text-purple-400">{(platformSpread * 100).toFixed(0)}%</div>
            <div className="text-[10px] text-muted-foreground">Profit margin</div>
          </CardContent>
        </Card>
      </div>

      {/* Pool Status */}
      <Card className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 border-0">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <DollarSign className="w-4 h-4" />
            Pool Status
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <div className="text-xs text-muted-foreground">Total Deposits (Pool)</div>
              <div className="text-xl font-bold">${formatNumber(totalDeposits)}</div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-muted-foreground">Total Active Loans</div>
              <div className="text-xl font-bold text-blue-400">${formatNumber(totalLoans)}</div>
            </div>
          </div>

          {/* Utilization Bar */}
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-muted-foreground">Pool Utilization</span>
              <span className={utilizationRate > 80 ? "text-red-400" : utilizationRate > 60 ? "text-amber-400" : "text-emerald-400"}>
                {utilizationRate.toFixed(1)}%
              </span>
            </div>
            <div className="relative h-2 bg-slate-700 rounded-full overflow-hidden">
              <div className="absolute right-0 top-0 bottom-0 w-[20%] bg-amber-500/30" />
              <div 
                className={`absolute inset-y-0 left-0 rounded-full transition-all ${
                  utilizationRate > 80 ? "bg-red-500" : utilizationRate > 60 ? "bg-amber-500" : "bg-emerald-500"
                }`}
                style={{ width: `${Math.min(utilizationRate, 100)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10">
            <div className="text-center">
              <div className="text-[10px] text-muted-foreground">Lendable (80%)</div>
              <div className="text-sm font-semibold text-blue-400">${formatNumber(loanCapacity)}</div>
            </div>
            <div className="text-center">
              <div className="text-[10px] text-muted-foreground">Available</div>
              <div className="text-sm font-semibold text-emerald-400">${formatNumber(availableLiquidity)}</div>
            </div>
            <div className="text-center">
              <div className="text-[10px] text-muted-foreground">Reserve (20%)</div>
              <div className="text-sm font-semibold text-amber-400">${formatNumber(reserveAmount)}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Profit Tracking */}
      <Card className="bg-gradient-to-br from-green-900/20 to-emerald-900/20 border-emerald-500/30">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            Profit Tracking
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Monthly Estimates */}
            <div>
              <div className="text-xs text-muted-foreground mb-2">Monthly Estimates</div>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white/5 rounded-lg p-3">
                  <div className="flex items-center gap-1 text-emerald-400 text-xs mb-1">
                    <ArrowUpRight className="w-3 h-3" />
                    Interest Earned
                  </div>
                  <div className="text-lg font-bold">${formatNumber(monthlyInterestEarned)}</div>
                  <div className="text-[10px] text-muted-foreground">From loans</div>
                </div>
                <div className="bg-white/5 rounded-lg p-3">
                  <div className="flex items-center gap-1 text-red-400 text-xs mb-1">
                    <ArrowDownRight className="w-3 h-3" />
                    Interest Paid
                  </div>
                  <div className="text-lg font-bold">${formatNumber(monthlyInterestPaid)}</div>
                  <div className="text-[10px] text-muted-foreground">To savers</div>
                </div>
                <div className="bg-emerald-500/10 rounded-lg p-3 border border-emerald-500/30">
                  <div className="flex items-center gap-1 text-emerald-400 text-xs mb-1">
                    <TrendingUp className="w-3 h-3" />
                    Net Profit
                  </div>
                  <div className="text-lg font-bold text-emerald-400">${formatNumber(monthlyNetProfit)}</div>
                  <div className="text-[10px] text-muted-foreground">Monthly</div>
                </div>
              </div>
            </div>

            {/* Annual Projections */}
            <div className="pt-3 border-t border-white/10">
              <div className="text-xs text-muted-foreground mb-2">Annual Projections</div>
              <div className="grid grid-cols-3 gap-3">
                <div className="text-center">
                  <div className="text-sm font-semibold">${formatNumber(annualInterestEarned)}</div>
                  <div className="text-[10px] text-muted-foreground">Revenue</div>
                </div>
                <div className="text-center">
                  <div className="text-sm font-semibold">${formatNumber(annualInterestPaid)}</div>
                  <div className="text-[10px] text-muted-foreground">Expense</div>
                </div>
                <div className="text-center">
                  <div className="text-sm font-semibold text-emerald-400">${formatNumber(annualNetProfit)}</div>
                  <div className="text-[10px] text-muted-foreground">Net Profit</div>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Key Metrics Summary */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="bg-white/5 border-white/10">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground mb-1">Profit per $1 Loaned</div>
            <div className="text-xl font-bold">${(platformSpread).toFixed(2)}</div>
            <div className="text-[10px] text-muted-foreground">Annual ({(platformSpread * 100).toFixed(0)}% spread)</div>
          </CardContent>
        </Card>
        <Card className="bg-white/5 border-white/10">
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground mb-1">Current ROI</div>
            <div className="text-xl font-bold text-emerald-400">
              {totalDeposits > 0 ? ((annualNetProfit / totalDeposits) * 100).toFixed(1) : "0.0"}%
            </div>
            <div className="text-[10px] text-muted-foreground">On total pool</div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
