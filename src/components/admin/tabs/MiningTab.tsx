import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { StatCard } from "../components/StatCard";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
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
} from "lucide-react";
import { toast } from "sonner";

interface Investment {
  id: string;
  user_id: string;
  amount: number;
  target_payout: number;
  amount_paid: number;
  hash_rate: number;
  status: string;
  queue_position: number | null;
  created_at: string;
  user_email?: string;
}

interface PoolStats {
  pool_balance: number;
  active_queue_count: number;
  global_hash_rate: number;
  total_invested: number;
  total_paid_out: number;
}

export const MiningTab = () => {
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [poolStats, setPoolStats] = useState<PoolStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [processing, setProcessing] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);

    // Load investments
    const { data: investData, error: investError } = await supabase
      .from("investment_queue")
      .select("*")
      .order("queue_position", { ascending: true });

    if (investError) {
      console.error("Error loading investments:", investError);
    }

    // Get user emails
    const investmentsWithEmail = await Promise.all(
      (investData || []).map(async (inv) => {
        const { data: profile } = await supabase
          .from("profiles")
          .select("email")
          .eq("id", inv.user_id)
          .maybeSingle();
        return { ...inv, user_email: profile?.email || "Unknown" };
      })
    );

    setInvestments(investmentsWithEmail);

    // Load pool stats
    const { data: poolData } = await supabase
      .from("investment_pool")
      .select("*")
      .single();

    if (poolData) {
      setPoolStats(poolData);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const forceComplete = async (investment: Investment) => {
    setProcessing(investment.id);

    const currentUser = (await supabase.auth.getUser()).data.user;
    if (!currentUser) {
      toast.error("Not authenticated");
      setProcessing(null);
      return;
    }

    // Pay remaining amount
    const remaining = investment.target_payout - investment.amount_paid;

    const { error: balanceError } = await supabase.rpc("adjust_user_balance", {
      p_user_id: investment.user_id,
      p_amount: remaining,
      p_admin_id: currentUser.id,
      p_reason: "Force complete investment",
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
        amount_paid: investment.target_payout,
        completed_at: new Date().toISOString(),
      })
      .eq("id", investment.id);

    if (!error) {
      toast.success(
        `Force completed - Paid ৳${formatNumber(remaining, 0)} remaining`
      );
      loadData();
    } else {
      toast.error("Failed to complete");
    }
    setProcessing(null);
  };

  const addPayout = async (investment: Investment, amount: number) => {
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
      p_reason: "Manual payout added",
    });

    if (balanceError) {
      toast.error("Failed to update balance");
      setProcessing(null);
      return;
    }

    const newPaid = investment.amount_paid + amount;
    const isComplete = newPaid >= investment.target_payout;

    const { error } = await supabase
      .from("investment_queue")
      .update({
        amount_paid: newPaid,
        status: isComplete ? "completed" : "active",
        completed_at: isComplete ? new Date().toISOString() : null,
      })
      .eq("id", investment.id);

    if (!error) {
      toast.success(`Added ৳${formatNumber(amount, 0)} payout`);
      loadData();
    }
    setProcessing(null);
  };

  const cancelInvestment = async (investment: Investment) => {
    setProcessing(investment.id);

    const currentUser = (await supabase.auth.getUser()).data.user;
    if (!currentUser) {
      toast.error("Not authenticated");
      setProcessing(null);
      return;
    }

    // Refund original amount
    const { error: balanceError } = await supabase.rpc("adjust_user_balance", {
      p_user_id: investment.user_id,
      p_amount: investment.amount,
      p_admin_id: currentUser.id,
      p_reason: "Investment cancelled - refund",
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

  const activeInvestments = investments.filter((i) => i.status === "active");

  const filteredInvestments = activeInvestments.filter(
    (i) =>
      !search ||
      i.user_email?.toLowerCase().includes(search.toLowerCase()) ||
      i.amount.toString().includes(search)
  );

  return (
    <div className="flex flex-col h-full">
      {/* Stats */}
      <div className="grid grid-cols-2 gap-2 p-3">
        <StatCard
          title="Pool Balance"
          value={`৳${formatNumber(poolStats?.pool_balance || 0, 0)}`}
          icon={DollarSign}
          variant="success"
        />
        <StatCard
          title="Active Miners"
          value={poolStats?.active_queue_count || 0}
          icon={Users}
          variant="info"
        />
        <StatCard
          title="Total Hashrate"
          value={`${formatNumber(poolStats?.global_hash_rate || 0, 0)} TH/s`}
          icon={Zap}
          variant="warning"
        />
        <StatCard
          title="Total Paid"
          value={`৳${formatNumber(poolStats?.total_paid_out || 0, 0)}`}
          icon={TrendingUp}
          variant="default"
        />
      </div>

      {/* Search */}
      <div className="px-3 pb-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search user or amount..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pl-9 text-sm"
          />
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
              No active investments in queue
            </div>
          ) : (
            filteredInvestments.map((investment) => {
              const progress =
                (investment.amount_paid / investment.target_payout) * 100;

              return (
                <div
                  key={investment.id}
                  className="p-3 rounded-lg bg-card border border-border"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs px-1.5 py-0.5 rounded bg-primary/20 text-primary font-medium">
                          #{investment.queue_position || "?"}
                        </span>
                        <span className="font-bold">
                          ৳{formatNumber(investment.amount, 0)}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground truncate max-w-[180px]">
                        {investment.user_email}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-success hover:bg-success/10"
                        onClick={() => forceComplete(investment)}
                        disabled={processing === investment.id}
                        title="Force Complete"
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
                        onClick={() => addPayout(investment, 100)}
                        disabled={processing === investment.id}
                        title="Add ৳100 Payout"
                      >
                        <Pickaxe className="w-4 h-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-destructive hover:bg-destructive/10"
                        onClick={() => cancelInvestment(investment)}
                        disabled={processing === investment.id}
                        title="Cancel & Refund"
                      >
                        <XCircle className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Progress */}
                  <div className="mb-2">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Progress</span>
                      <span className="font-medium">
                        ৳{formatNumber(investment.amount_paid, 0)} /{" "}
                        ৳{formatNumber(investment.target_payout, 0)}
                      </span>
                    </div>
                    <Progress value={progress} className="h-2" />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">Hashrate:</span>
                      <span className="ml-1 font-medium text-primary">
                        {investment.hash_rate} TH/s
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">ROI:</span>
                      <span className="ml-1 font-medium text-success">
                        {(
                          ((investment.target_payout - investment.amount) /
                            investment.amount) *
                          100
                        ).toFixed(0)}
                        %
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
};
