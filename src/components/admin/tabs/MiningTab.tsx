import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { StatCard } from "../components/StatCard";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Pickaxe,
  Search,
  CheckCircle2,
  XCircle,
  Loader2,
  Zap,
  TrendingUp,
  Users,
  DollarSign,
  Clock,
  Settings,
  RefreshCw,
  Lock,
  Unlock,
  Wallet,
  Activity,
} from "lucide-react";
import { toast } from "sonner";
import {
  formatHashRate,
  formatLockTimeRemaining,
  isLocked,
} from "@/components/trading/mining/types";

interface Investment {
  id: string;
  user_id: string;
  amount: number;
  target_payout: number;
  amount_paid: number;
  hash_rate: number;
  status: string;
  queue_position: number | null;
  lock_until: string | null;
  created_at: string;
  user_email?: string;
}

interface PoolStats {
  pool_balance: number;
  active_queue_count: number;
  global_hash_rate: number;
  total_invested: number;
  total_paid_out: number;
  pending_distribution: number;
  total_platform_revenue: number;
  last_distribution_at: string | null;
}

interface PoolConfig {
  platform_fee_percent: number;
  pool_allocation_percent: number;
  min_lock_hours: number;
  max_daily_apy: number;
  min_daily_apy: number;
}

interface RevenueStats {
  source: string;
  total: number;
  pool_allocation: number;
}

export const MiningTab = () => {
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [poolStats, setPoolStats] = useState<PoolStats | null>(null);
  const [poolConfig, setPoolConfig] = useState<PoolConfig | null>(null);
  const [revenueStats, setRevenueStats] = useState<RevenueStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [processing, setProcessing] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState("stakers");

  const loadData = async () => {
    setLoading(true);

    try {
      // Load all data in parallel
      const [investResult, poolResult, configResult] = await Promise.all([
        supabase
          .from("investment_queue")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("investment_pool").select("*").single(),
        supabase.from("mining_pool_config").select("*").single(),
      ]);

      // Get user emails for investments
      if (investResult.data && investResult.data.length > 0) {
        const userIds = [...new Set(investResult.data.map((inv) => inv.user_id))] as string[];
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, email")
          .in("id", userIds);

        const emailMap = new Map(profiles?.map((p) => [p.id, p.email]) || []);
        const investmentsWithEmail = investResult.data.map((inv) => ({
          ...inv,
          user_email: emailMap.get(inv.user_id) || "Unknown",
        }));
        setInvestments(investmentsWithEmail);
      } else {
        setInvestments([]);
      }

      if (poolResult.data) {
        setPoolStats({
          pool_balance: poolResult.data.pool_balance || 0,
          active_queue_count: poolResult.data.active_queue_count || 0,
          global_hash_rate: poolResult.data.global_hash_rate || 0,
          total_invested: poolResult.data.total_invested || 0,
          total_paid_out: poolResult.data.total_paid_out || 0,
          pending_distribution: poolResult.data.pending_distribution || 0,
          total_platform_revenue: poolResult.data.total_platform_revenue || 0,
          last_distribution_at: poolResult.data.last_distribution_at,
        });
      }

      if (configResult.data) {
        setPoolConfig({
          platform_fee_percent: configResult.data.platform_fee_percent || 0.2,
          pool_allocation_percent: configResult.data.pool_allocation_percent || 0.3,
          min_lock_hours: configResult.data.min_lock_hours || 24,
          max_daily_apy: configResult.data.max_daily_apy || 0.02,
          min_daily_apy: configResult.data.min_daily_apy || 0.005,
        });
      }

      // Query platform_revenue directly for revenue stats
      const { data: revenueData } = await supabase
        .from("platform_revenue")
        .select("source, amount, mining_pool_allocation");
      
      if (revenueData && revenueData.length > 0) {
        const grouped = revenueData.reduce((acc, rev) => {
          if (!acc[rev.source]) {
            acc[rev.source] = { source: rev.source, total: 0, pool_allocation: 0 };
          }
          acc[rev.source].total += rev.amount;
          acc[rev.source].pool_allocation += rev.mining_pool_allocation;
          return acc;
        }, {} as Record<string, RevenueStats>);
        setRevenueStats(Object.values(grouped));
      }
    } catch (error) {
      console.error("Error loading mining data:", error);
      toast.error("Failed to load mining data");
    }

    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const addManualPayout = async (investment: Investment, amount: number) => {
    setProcessing(investment.id);

    const currentUser = (await supabase.auth.getUser()).data.user;
    if (!currentUser) {
      toast.error("Not authenticated");
      setProcessing(null);
      return;
    }

    const { error: balanceError } = await supabase.rpc("adjust_user_balance", {
      p_user_id: investment.user_id,
      p_amount: amount,
      p_admin_id: currentUser.id,
      p_reason: "Manual mining payout",
    });

    if (balanceError) {
      toast.error("Failed to update balance");
      setProcessing(null);
      return;
    }

    const newPaid = investment.amount_paid + amount;

    const { error } = await supabase
      .from("investment_queue")
      .update({ amount_paid: newPaid })
      .eq("id", investment.id);

    if (!error) {
      toast.success(`Added ৳${formatNumber(amount, 0)} payout`);
      loadData();
    }
    setProcessing(null);
  };

  const forceUnlock = async (investment: Investment) => {
    setProcessing(investment.id);

    const { error } = await supabase
      .from("investment_queue")
      .update({ lock_until: null })
      .eq("id", investment.id);

    if (!error) {
      toast.success("Stake unlocked");
      loadData();
    } else {
      toast.error("Failed to unlock");
    }
    setProcessing(null);
  };

  const forceWithdraw = async (investment: Investment) => {
    setProcessing(investment.id);

    const currentUser = (await supabase.auth.getUser()).data.user;
    if (!currentUser) {
      toast.error("Not authenticated");
      setProcessing(null);
      return;
    }

    // Return principal + earnings
    const totalReturn = investment.amount + investment.amount_paid;

    const { error: balanceError } = await supabase.rpc("adjust_user_balance", {
      p_user_id: investment.user_id,
      p_amount: totalReturn,
      p_admin_id: currentUser.id,
      p_reason: "Force withdraw - principal + earnings",
    });

    if (balanceError) {
      toast.error("Failed to update balance");
      setProcessing(null);
      return;
    }

    const { error } = await supabase
      .from("investment_queue")
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
      })
      .eq("id", investment.id);

    if (!error) {
      toast.success(`Withdrawn ৳${formatNumber(totalReturn, 0)} (Principal + Earnings)`);
      loadData();
    }
    setProcessing(null);
  };

  const cancelAndRefund = async (investment: Investment) => {
    setProcessing(investment.id);

    const currentUser = (await supabase.auth.getUser()).data.user;
    if (!currentUser) {
      toast.error("Not authenticated");
      setProcessing(null);
      return;
    }

    // Refund only principal (no earnings since cancelled)
    const { error: balanceError } = await supabase.rpc("adjust_user_balance", {
      p_user_id: investment.user_id,
      p_amount: investment.amount,
      p_admin_id: currentUser.id,
      p_reason: "Stake cancelled - refund principal",
    });

    if (balanceError) {
      toast.error("Failed to refund");
      setProcessing(null);
      return;
    }

    const { error } = await supabase
      .from("investment_queue")
      .update({ status: "cancelled" })
      .eq("id", investment.id);

    if (!error) {
      toast.success(`Cancelled and refunded ৳${formatNumber(investment.amount, 0)}`);
      loadData();
    }
    setProcessing(null);
  };

  const getStatusBadge = (status: string, lockUntil: string | null) => {
    if (status === "completed") {
      return (
        <span className="text-xs px-1.5 py-0.5 rounded bg-success/20 text-success">
          Completed
        </span>
      );
    }
    if (status === "cancelled") {
      return (
        <span className="text-xs px-1.5 py-0.5 rounded bg-destructive/20 text-destructive">
          Cancelled
        </span>
      );
    }
    if (isLocked(lockUntil)) {
      return (
        <span className="text-xs px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-500 flex items-center gap-1">
          <Lock className="w-3 h-3" />
          {formatLockTimeRemaining(lockUntil)}
        </span>
      );
    }
    return (
      <span className="text-xs px-1.5 py-0.5 rounded bg-primary/20 text-primary flex items-center gap-1">
        <Unlock className="w-3 h-3" />
        Active
      </span>
    );
  };

  const activeInvestments = investments.filter(
    (i) => i.status === "active" || i.status === "pending" || i.status === "partial"
  );
  const completedInvestments = investments.filter(
    (i) => i.status === "completed" || i.status === "cancelled"
  );

  const filteredInvestments = (activeSubTab === "stakers" ? activeInvestments : completedInvestments).filter(
    (i) =>
      !search ||
      i.user_email?.toLowerCase().includes(search.toLowerCase()) ||
      i.amount.toString().includes(search)
  );

  const totalStaked = activeInvestments.reduce((sum, i) => sum + i.amount, 0);
  const totalEarnings = activeInvestments.reduce((sum, i) => sum + i.amount_paid, 0);

  return (
    <div className="flex flex-col h-full">
      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 p-3">
        <StatCard
          title="Pending Distribution"
          value={`৳${formatNumber(poolStats?.pending_distribution || 0, 0)}`}
          icon={Wallet}
          variant="success"
        />
        <StatCard
          title="Active Stakers"
          value={activeInvestments.length}
          icon={Users}
          variant="info"
        />
        <StatCard
          title="Global Hashrate"
          value={formatHashRate(poolStats?.global_hash_rate || 0)}
          icon={Zap}
          variant="warning"
        />
        <StatCard
          title="Total Paid Out"
          value={`৳${formatNumber(poolStats?.total_paid_out || 0, 0)}`}
          icon={TrendingUp}
          variant="default"
        />
      </div>

      {/* Pool Config Summary */}
      {poolConfig && (
        <div className="mx-3 mb-2 p-2 rounded-lg bg-muted/30 border border-border">
          <div className="flex items-center gap-2 mb-2">
            <Settings className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-medium">Pool Configuration</span>
          </div>
          <div className="grid grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
            <div>
              <span className="text-muted-foreground">Platform Fee:</span>
              <span className="ml-1 font-medium text-primary">
                {(poolConfig.platform_fee_percent * 100).toFixed(0)}%
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Pool Alloc:</span>
              <span className="ml-1 font-medium text-success">
                {(poolConfig.pool_allocation_percent * 100).toFixed(0)}%
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Min Lock:</span>
              <span className="ml-1 font-medium">{poolConfig.min_lock_hours}h</span>
            </div>
            <div>
              <span className="text-muted-foreground">APY Range:</span>
              <span className="ml-1 font-medium text-amber-500">
                {(poolConfig.min_daily_apy * 100).toFixed(1)}% - {(poolConfig.max_daily_apy * 100).toFixed(1)}%
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">Total Staked:</span>
              <span className="ml-1 font-medium">৳{formatNumber(totalStaked, 0)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Revenue Stats */}
      {revenueStats.length > 0 && (
        <div className="mx-3 mb-2 p-2 rounded-lg bg-emerald-500/5 border border-emerald-500/10">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-emerald-500" />
            <span className="text-xs font-medium text-emerald-500">Platform Revenue Sources</span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            {revenueStats.map((rev) => (
              <div key={rev.source} className="flex justify-between">
                <span className="text-muted-foreground capitalize">{rev.source}:</span>
                <span className="font-medium">৳{formatNumber(rev.total, 0)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub Tabs & Search */}
      <div className="px-3 pb-2 space-y-2">
        <Tabs value={activeSubTab} onValueChange={setActiveSubTab}>
          <TabsList className="w-full h-8">
            <TabsTrigger value="stakers" className="flex-1 text-xs">
              Active ({activeInvestments.length})
            </TabsTrigger>
            <TabsTrigger value="history" className="flex-1 text-xs">
              History ({completedInvestments.length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search user or amount..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 pl-9 text-sm"
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-9"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* List */}
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-2">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredInvestments.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              {activeSubTab === "stakers" ? "No active stakers" : "No history yet"}
            </div>
          ) : (
            filteredInvestments.map((investment) => {
              const earningsPercent =
                investment.amount > 0
                  ? (investment.amount_paid / investment.amount) * 100
                  : 0;
              const locked = isLocked(investment.lock_until);

              return (
                <div
                  key={investment.id}
                  className="p-3 rounded-lg bg-card border border-border"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {getStatusBadge(investment.status, investment.lock_until)}
                        <span className="font-bold">
                          ৳{formatNumber(investment.amount, 0)}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground truncate max-w-[180px]">
                        {investment.user_email}
                      </div>
                    </div>
                    {(investment.status === "active" || investment.status === "pending" || investment.status === "partial") && (
                      <div className="flex items-center gap-1">
                        {locked && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-amber-500 hover:bg-amber-500/10"
                            onClick={() => forceUnlock(investment)}
                            disabled={processing === investment.id}
                            title="Force Unlock"
                          >
                            {processing === investment.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Unlock className="w-4 h-4" />
                            )}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-success hover:bg-success/10"
                          onClick={() => forceWithdraw(investment)}
                          disabled={processing === investment.id}
                          title="Force Withdraw (Principal + Earnings)"
                        >
                          {processing === investment.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-primary hover:bg-primary/10"
                          onClick={() => addManualPayout(investment, 50)}
                          disabled={processing === investment.id}
                          title="Add ৳50 Earnings"
                        >
                          <Pickaxe className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-destructive hover:bg-destructive/10"
                          onClick={() => cancelAndRefund(investment)}
                          disabled={processing === investment.id}
                          title="Cancel & Refund Principal"
                        >
                          <XCircle className="w-4 h-4" />
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Earnings Progress */}
                  <div className="mb-2">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Earnings</span>
                      <span className="font-medium text-success">
                        +৳{formatNumber(investment.amount_paid, 2)} ({earningsPercent.toFixed(1)}%)
                      </span>
                    </div>
                    <Progress value={Math.min(earningsPercent, 100)} className="h-2" />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">Hashrate:</span>
                      <span className="ml-1 font-medium text-primary">
                        {formatHashRate(investment.hash_rate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Staked:</span>
                      <span className="ml-1 font-medium">
                        {new Date(investment.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>

      {/* Summary Footer */}
      <div className="p-3 border-t border-border bg-muted/30">
        <div className="flex justify-between text-xs">
          <div>
            <span className="text-muted-foreground">Total Active Stake:</span>
            <span className="ml-1 font-bold">৳{formatNumber(totalStaked, 0)}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Total Earnings:</span>
            <span className="ml-1 font-bold text-success">+৳{formatNumber(totalEarnings, 2)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
