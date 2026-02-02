import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { 
  User, 
  Plus, 
  Minus, 
  Ban, 
  Shield,
  Calendar,
  TrendingUp,
  Wallet
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface UserProfileModalProps {
  userId: string;
  onClose: () => void;
}

interface UserProfile {
  id: string;
  email: string;
  balance: number;
  created_at: string;
  level: number;
}

interface UserStats {
  lifetime_deposits: number;
  total_trades: number;
  member_since: string;
  is_restricted: boolean;
}

export const UserProfileModal = ({ userId, onClose }: UserProfileModalProps) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [adjustmentType, setAdjustmentType] = useState<"add" | "deduct" | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [processing, setProcessing] = useState(false);
  const [recentTransactions, setRecentTransactions] = useState<any[]>([]);

  useEffect(() => {
    fetchUserData();
  }, [userId]);

  const fetchUserData = async () => {
    try {
      // Fetch profile
      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();

      if (profileError) throw profileError;
      setProfile(profileData);

      // Fetch stats using RPC
      const { data: statsData } = await supabase
        .rpc("get_user_stats", { p_user_id: userId });

      if (statsData) {
        setStats(statsData as unknown as UserStats);
      }

      // Fetch recent deposits
      const { data: deposits } = await supabase
        .from("deposit_requests")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(5);

      setRecentTransactions(deposits || []);
    } catch (error) {
      console.error("Error fetching user data:", error);
      toast.error("Failed to load user data");
    } finally {
      setLoading(false);
    }
  };

  const handleBalanceAdjustment = async () => {
    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    setProcessing(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const adjustmentAmount = adjustmentType === "add" 
        ? parseFloat(amount) 
        : -parseFloat(amount);

      const { data, error } = await supabase.rpc("adjust_user_balance", {
        p_user_id: userId,
        p_amount: adjustmentAmount,
        p_admin_id: user.id,
        p_reason: reason || null,
      });

      if (error) throw error;

      const result = data as { success: boolean; error?: string; new_balance?: number };
      
      if (!result.success) {
        throw new Error(result.error || "Failed to adjust balance");
      }

      toast.success(`Balance ${adjustmentType === "add" ? "added" : "deducted"} successfully`);
      setAmount("");
      setReason("");
      setAdjustmentType(null);
      fetchUserData();
    } catch (error: any) {
      console.error("Error adjusting balance:", error);
      toast.error(error.message || "Failed to adjust balance");
    } finally {
      setProcessing(false);
    }
  };

  const handleBanUser = async () => {
    if (!confirm("Are you sure you want to ban this user?")) return;

    try {
      const { error } = await supabase.from("user_restrictions").insert({
        user_id: userId,
        restriction_type: "ban",
        is_active: true,
        reason: "Banned by admin",
      });

      if (error) throw error;
      toast.success("User banned successfully");
      fetchUserData();
    } catch (error) {
      console.error("Error banning user:", error);
      toast.error("Failed to ban user");
    }
  };

  if (loading) {
    return (
      <Dialog open onOpenChange={onClose}>
        <DialogContent className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)] text-[hsl(220,10%,98%)]">
          <div className="text-center py-8">Loading...</div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)] text-[hsl(220,10%,98%)] max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[hsl(220,15%,15%)] flex items-center justify-center">
              <User className="w-6 h-6 text-[hsl(220,10%,50%)]" />
            </div>
            <div>
              <p className="text-lg">{profile?.email}</p>
              <p className="text-xs text-[hsl(220,10%,50%)] font-normal">User Profile</p>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 mt-4">
          {/* Balance Card */}
          <div className="p-6 rounded-xl bg-gradient-to-br from-[hsl(220,15%,12%)] to-[hsl(220,15%,8%)] border border-[hsl(220,10%,20%)]">
            <p className="text-xs text-[hsl(220,10%,50%)] uppercase tracking-wider mb-2">Current Balance</p>
            <p className="text-4xl font-bold font-mono text-[hsl(142,76%,50%)]">
              ৳{(profile?.balance || 0).toLocaleString()}
            </p>

            {/* Adjustment Buttons */}
            <div className="flex gap-3 mt-4">
              <Button
                onClick={() => setAdjustmentType("add")}
                variant={adjustmentType === "add" ? "default" : "outline"}
                className={cn(
                  "flex-1",
                  adjustmentType === "add" 
                    ? "bg-[hsl(142,76%,36%)] hover:bg-[hsl(142,76%,32%)]" 
                    : "border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)]"
                )}
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Funds
              </Button>
              <Button
                onClick={() => setAdjustmentType("deduct")}
                variant={adjustmentType === "deduct" ? "default" : "outline"}
                className={cn(
                  "flex-1",
                  adjustmentType === "deduct" 
                    ? "bg-[hsl(0,84%,55%)] hover:bg-[hsl(0,84%,50%)]" 
                    : "border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)]"
                )}
              >
                <Minus className="w-4 h-4 mr-2" />
                Deduct
              </Button>
            </div>

            {/* Adjustment Form */}
            {adjustmentType && (
              <div className="mt-4 p-4 rounded-lg bg-[hsl(220,15%,8%)] space-y-3">
                <div>
                  <Label className="text-xs text-[hsl(220,10%,50%)]">Amount</Label>
                  <Input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Enter amount"
                    className="mt-1 bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)]"
                  />
                </div>
                <div>
                  <Label className="text-xs text-[hsl(220,10%,50%)]">Reason (Optional)</Label>
                  <Input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Enter reason for adjustment"
                    className="mt-1 bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)]"
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    onClick={handleBalanceAdjustment}
                    disabled={processing}
                    className={adjustmentType === "add" 
                      ? "bg-[hsl(142,76%,36%)] hover:bg-[hsl(142,76%,32%)]" 
                      : "bg-[hsl(0,84%,55%)] hover:bg-[hsl(0,84%,50%)]"
                    }
                  >
                    {processing ? "Processing..." : "Apply"}
                  </Button>
                  <Button
                    onClick={() => { setAdjustmentType(null); setAmount(""); setReason(""); }}
                    variant="outline"
                    className="border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)]"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-[hsl(220,15%,12%)] border border-[hsl(220,10%,20%)]">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp className="w-4 h-4 text-[hsl(142,76%,50%)]" />
                <span className="text-xs text-[hsl(220,10%,50%)]">Lifetime Volume</span>
              </div>
              <p className="text-lg font-bold font-mono text-[hsl(220,10%,98%)]">
                ৳{(stats?.lifetime_deposits || 0).toLocaleString()}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[hsl(220,15%,12%)] border border-[hsl(220,10%,20%)]">
              <div className="flex items-center gap-2 mb-2">
                <Wallet className="w-4 h-4 text-[hsl(45,93%,47%)]" />
                <span className="text-xs text-[hsl(220,10%,50%)]">Total Trades</span>
              </div>
              <p className="text-lg font-bold font-mono text-[hsl(220,10%,98%)]">
                {stats?.total_trades || 0}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[hsl(220,15%,12%)] border border-[hsl(220,10%,20%)]">
              <div className="flex items-center gap-2 mb-2">
                <Calendar className="w-4 h-4 text-[hsl(220,10%,70%)]" />
                <span className="text-xs text-[hsl(220,10%,50%)]">Member Since</span>
              </div>
              <p className="text-lg font-bold text-[hsl(220,10%,98%)]">
                {profile?.created_at ? format(new Date(profile.created_at), "MMM yyyy") : "N/A"}
              </p>
            </div>
          </div>

          {/* Recent Transactions */}
          <div>
            <h3 className="text-sm font-semibold text-[hsl(220,10%,70%)] mb-3">Recent Transactions</h3>
            <div className="space-y-2">
              {recentTransactions.length === 0 ? (
                <p className="text-center py-4 text-[hsl(220,10%,50%)]">No transactions found</p>
              ) : (
                recentTransactions.map((tx) => (
                  <div 
                    key={tx.id} 
                    className="flex items-center justify-between p-3 rounded-lg bg-[hsl(220,15%,12%)]"
                  >
                    <div>
                      <p className="text-sm text-[hsl(220,10%,98%)]">Deposit</p>
                      <p className="text-xs text-[hsl(220,10%,50%)]">
                        {format(new Date(tx.created_at), "MMM dd, HH:mm")} • {tx.network}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[hsl(142,76%,50%)]">+৳{tx.amount.toLocaleString()}</p>
                      <Badge className={cn(
                        "text-xs",
                        tx.status === "approved" && "bg-[hsl(142,76%,36%)]/20 text-[hsl(142,76%,50%)]",
                        tx.status === "pending" && "bg-[hsl(45,93%,47%)]/20 text-[hsl(45,93%,47%)]",
                        tx.status === "rejected" && "bg-[hsl(0,84%,55%)]/20 text-[hsl(0,84%,55%)]"
                      )}>
                        {tx.status}
                      </Badge>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Account Actions */}
          <div className="flex gap-3 pt-4 border-t border-[hsl(220,10%,18%)]">
            <Button
              onClick={handleBanUser}
              variant="outline"
              className="flex-1 border-[hsl(0,84%,55%)]/30 text-[hsl(0,84%,55%)] hover:bg-[hsl(0,84%,55%)]/10"
            >
              <Ban className="w-4 h-4 mr-2" />
              Ban User
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
