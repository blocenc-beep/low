import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { StatCard } from "../components/StatCard";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  CreditCard,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  TrendingUp,
  Loader2,
  Gavel,
  CalendarPlus,
} from "lucide-react";
import { toast } from "sonner";

interface Loan {
  id: string;
  user_id: string;
  amount: number;
  total_repayment: number;
  interest_rate: number;
  repayment_date: string;
  status: string;
  health_factor: number | null;
  collateral_amount: number | null;
  user_email?: string;
}

export const LoansTab = () => {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [processing, setProcessing] = useState<string | null>(null);

  const loadLoans = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("loans")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error loading loans:", error);
      setLoading(false);
      return;
    }

    // Get user emails
    const loansWithEmail = await Promise.all(
      (data || []).map(async (l) => {
        const { data: profile } = await supabase
          .from("profiles")
          .select("email")
          .eq("id", l.user_id)
          .maybeSingle();
        return { ...l, user_email: profile?.email || "Unknown" };
      })
    );

    setLoans(loansWithEmail);
    setLoading(false);
  };

  useEffect(() => {
    loadLoans();
  }, []);

  const markRepaid = async (loan: Loan) => {
    setProcessing(loan.id);

    const currentUser = (await supabase.auth.getUser()).data.user;
    
    const { error } = await supabase
      .from("loans")
      .update({ status: "repaid" })
      .eq("id", loan.id);

    if (!error) {
      // Release collateral if any
      if (loan.collateral_amount && currentUser) {
        await supabase.rpc("adjust_user_balance", {
          p_user_id: loan.user_id,
          p_amount: loan.collateral_amount,
          p_admin_id: currentUser.id,
          p_reason: "Loan repaid - collateral released",
        });
      }
      toast.success("Loan marked as repaid");
      loadLoans();
    } else {
      toast.error("Failed to update loan");
    }
    setProcessing(null);
  };

  const forceLiquidate = async (loan: Loan) => {
    setProcessing(loan.id);

    const { error } = await supabase
      .from("loans")
      .update({ status: "liquidated", collateral_status: "seized" })
      .eq("id", loan.id);

    if (!error) {
      toast.success("Loan liquidated, collateral seized");
      loadLoans();
    } else {
      toast.error("Failed to liquidate");
    }
    setProcessing(null);
  };

  const extendDueDate = async (loan: Loan) => {
    setProcessing(loan.id);

    const currentDate = new Date(loan.repayment_date);
    currentDate.setDate(currentDate.getDate() + 7); // Add 7 days

    const { error } = await supabase
      .from("loans")
      .update({ repayment_date: currentDate.toISOString() })
      .eq("id", loan.id);

    if (!error) {
      toast.success("Extended by 7 days");
      loadLoans();
    } else {
      toast.error("Failed to extend");
    }
    setProcessing(null);
  };

  const activeLoans = loans.filter((l) => l.status === "active");
  const totalLent = activeLoans.reduce((sum, l) => sum + l.amount, 0);
  const totalInterest = loans.reduce(
    (sum, l) => sum + (l.total_repayment - l.amount),
    0
  );

  const filteredLoans = activeLoans.filter(
    (l) =>
      !search ||
      l.user_email?.toLowerCase().includes(search.toLowerCase()) ||
      l.amount.toString().includes(search)
  );

  const getHealthColor = (health: number | null) => {
    if (!health) return "text-muted-foreground";
    if (health >= 1.5) return "text-success";
    if (health >= 1.2) return "text-yellow-500";
    return "text-destructive";
  };

  return (
    <div className="flex flex-col h-full">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 p-3">
        <StatCard
          title="Total Lent"
          value={`৳${formatNumber(totalLent, 0)}`}
          icon={CreditCard}
          variant="info"
        />
        <StatCard
          title="Active Loans"
          value={activeLoans.length}
          icon={Clock}
          variant="warning"
        />
        <StatCard
          title="Interest Earned"
          value={`৳${formatNumber(totalInterest, 0)}`}
          icon={TrendingUp}
          variant="success"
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
          ) : filteredLoans.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No active loans
            </div>
          ) : (
            filteredLoans.map((loan) => {
              const dueDate = new Date(loan.repayment_date);
              const isOverdue = dueDate < new Date();
              const daysLeft = Math.ceil(
                (dueDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
              );

              return (
                <div
                  key={loan.id}
                  className={`p-3 rounded-lg border ${
                    isOverdue
                      ? "bg-destructive/5 border-destructive/30"
                      : "bg-card border-border"
                  }`}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="font-bold text-primary">
                        ৳{formatNumber(loan.amount, 0)}
                      </div>
                      <div className="text-xs text-muted-foreground truncate max-w-[180px]">
                        {loan.user_email}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-success hover:bg-success/10"
                        onClick={() => markRepaid(loan)}
                        disabled={processing === loan.id}
                        title="Mark as Repaid"
                      >
                        {processing === loan.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-primary hover:bg-primary/10"
                        onClick={() => extendDueDate(loan)}
                        disabled={processing === loan.id}
                        title="Extend 7 Days"
                      >
                        <CalendarPlus className="w-4 h-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-destructive hover:bg-destructive/10"
                        onClick={() => forceLiquidate(loan)}
                        disabled={processing === loan.id}
                        title="Force Liquidate"
                      >
                        <Gavel className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">Repay:</span>
                      <span className="ml-1 font-medium">
                        ৳{formatNumber(loan.total_repayment, 0)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">APR:</span>
                      <span className="ml-1 font-medium">
                        {loan.interest_rate}%
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Health:</span>
                      <span
                        className={`ml-1 font-medium ${getHealthColor(
                          loan.health_factor
                        )}`}
                      >
                        {loan.health_factor?.toFixed(2) || "N/A"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {isOverdue ? (
                        <>
                          <AlertTriangle className="w-3 h-3 text-destructive" />
                          <span className="font-medium text-destructive">
                            Overdue
                          </span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3 h-3 text-muted-foreground" />
                          <span className="font-medium">{daysLeft}d left</span>
                        </>
                      )}
                    </div>
                  </div>

                  {loan.collateral_amount && (
                    <div className="mt-2 text-xs">
                      <span className="text-muted-foreground">
                        Collateral:{" "}
                      </span>
                      <span className="font-medium">
                        ৳{formatNumber(loan.collateral_amount, 0)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
};
