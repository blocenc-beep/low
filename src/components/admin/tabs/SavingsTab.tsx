import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { StatCard } from "../components/StatCard";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  PiggyBank,
  Search,
  Unlock,
  XCircle,
  Clock,
  TrendingUp,
  Loader2,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";

interface SavingsDeposit {
  id: string;
  user_id: string;
  amount: number;
  interest_rate: number;
  duration_days: number;
  start_date: string;
  end_date: string;
  expected_profit: number;
  status: string;
  user_email?: string;
}

export const SavingsTab = () => {
  const [deposits, setDeposits] = useState<SavingsDeposit[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [processing, setProcessing] = useState<string | null>(null);

  const loadDeposits = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("savings_deposits")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error loading savings:", error);
      setLoading(false);
      return;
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

    setDeposits(depositsWithEmail);
    setLoading(false);
  };

  useEffect(() => {
    loadDeposits();
  }, []);

  const forceUnlock = async (deposit: SavingsDeposit) => {
    setProcessing(deposit.id);

    // Calculate earned profit up to now
    const startDate = new Date(deposit.start_date);
    const now = new Date();
    const daysElapsed = Math.floor(
      (now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    const dailyRate = deposit.interest_rate / 365 / 100;
    const earnedProfit = deposit.amount * dailyRate * daysElapsed;

    const currentUser = (await supabase.auth.getUser()).data.user;
    if (!currentUser) {
      toast.error("Not authenticated");
      setProcessing(null);
      return;
    }

    // Update user balance
    const { error: balanceError } = await supabase.rpc("adjust_user_balance", {
      p_user_id: deposit.user_id,
      p_amount: deposit.amount + earnedProfit,
      p_admin_id: currentUser.id,
      p_reason: "Force unlock savings deposit",
    });

    if (balanceError) {
      toast.error("Failed to update balance");
      setProcessing(null);
      return;
    }

    // Update deposit status
    const { error } = await supabase
      .from("savings_deposits")
      .update({
        status: "completed",
        expected_profit: earnedProfit,
      })
      .eq("id", deposit.id);

    if (!error) {
      toast.success(
        `Unlocked ৳${formatNumber(deposit.amount + earnedProfit, 0)}`
      );
      loadDeposits();
    } else {
      toast.error("Failed to unlock deposit");
    }
    setProcessing(null);
  };

  const cancelDeposit = async (deposit: SavingsDeposit) => {
    setProcessing(deposit.id);

    const currentUser = (await supabase.auth.getUser()).data.user;
    if (!currentUser) {
      toast.error("Not authenticated");
      setProcessing(null);
      return;
    }

    // Return original amount only
    const { error: balanceError } = await supabase.rpc("adjust_user_balance", {
      p_user_id: deposit.user_id,
      p_amount: deposit.amount,
      p_admin_id: currentUser.id,
      p_reason: "Cancel savings deposit",
    });

    if (balanceError) {
      toast.error("Failed to update balance");
      setProcessing(null);
      return;
    }

    const { error } = await supabase
      .from("savings_deposits")
      .update({ status: "cancelled", expected_profit: 0 })
      .eq("id", deposit.id);

    if (!error) {
      toast.success(`Cancelled and returned ৳${formatNumber(deposit.amount, 0)}`);
      loadDeposits();
    }
    setProcessing(null);
  };

  const activeDeposits = deposits.filter((d) => d.status === "active");
  const completedDeposits = deposits.filter((d) => d.status !== "active");
  const totalLocked = activeDeposits.reduce((sum, d) => sum + d.amount, 0);
  const totalProfit = deposits.reduce((sum, d) => sum + d.expected_profit, 0);

  const filteredActive = activeDeposits.filter(
    (d) =>
      !search ||
      d.user_email?.toLowerCase().includes(search.toLowerCase()) ||
      d.amount.toString().includes(search)
  );

  return (
    <div className="flex flex-col h-full">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 p-3">
        <StatCard
          title="Total Locked"
          value={`৳${formatNumber(totalLocked, 0)}`}
          icon={PiggyBank}
          variant="success"
        />
        <StatCard
          title="Active"
          value={activeDeposits.length}
          icon={Clock}
          variant="info"
        />
        <StatCard
          title="Total Profit"
          value={`৳${formatNumber(totalProfit, 0)}`}
          icon={TrendingUp}
          variant="warning"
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
          ) : filteredActive.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No active savings deposits
            </div>
          ) : (
            filteredActive.map((deposit) => {
              const endDate = new Date(deposit.end_date);
              const daysLeft = Math.max(
                0,
                Math.ceil(
                  (endDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                )
              );

              return (
                <div
                  key={deposit.id}
                  className="p-3 rounded-lg bg-card border border-border"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="font-bold text-success">
                        ৳{formatNumber(deposit.amount, 0)}
                      </div>
                      <div className="text-xs text-muted-foreground truncate max-w-[180px]">
                        {deposit.user_email}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-primary hover:bg-primary/10"
                        onClick={() => forceUnlock(deposit)}
                        disabled={processing === deposit.id}
                      >
                        {processing === deposit.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Unlock className="w-4 h-4" />
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-destructive hover:bg-destructive/10"
                        onClick={() => cancelDeposit(deposit)}
                        disabled={processing === deposit.id}
                      >
                        <XCircle className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">APY:</span>
                      <span className="ml-1 font-medium text-success">
                        {deposit.interest_rate}%
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Days:</span>
                      <span className="ml-1 font-medium">
                        {deposit.duration_days}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-muted-foreground" />
                      <span className="font-medium text-primary">
                        {daysLeft}d left
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 text-xs">
                    <span className="text-muted-foreground">Expected: </span>
                    <span className="font-medium text-success">
                      +৳{formatNumber(deposit.expected_profit, 0)}
                    </span>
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
