import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatNumber } from "@/lib/formatNumber";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import {
  User,
  Mail,
  Calendar,
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  TrendingUp,
  Shield,
  ShieldAlert,
  ShieldCheck,
  MessageSquare,
  Ban,
  Loader2,
  Activity,
  Star,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Unlock,
} from "lucide-react";

interface UserProfile {
  id: string;
  email: string;
  balance: number;
  created_at: string;
  xp: number;
  level: number;
  avatar_url: string | null;
  referral_code: string | null;
  total_referrals: number;
  referral_earnings: number;
}

interface UserStats {
  totalDeposits: number;
  totalWithdrawals: number;
  pendingDeposits: number;
  pendingWithdrawals: number;
  tradeCount: number;
  approvedDeposits: number;
  rejectedDeposits: number;
  fakeTxidCount: number;
}

interface UserRestriction {
  id: string;
  restriction_type: string;
  reason: string;
  is_active: boolean;
  expires_at: string | null;
  fake_txid_count: number;
}

interface UserProfileDrawerProps {
  userId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onRefresh?: () => void;
}

export const UserProfileDrawer = ({
  userId,
  isOpen,
  onClose,
  onRefresh,
}: UserProfileDrawerProps) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [restriction, setRestriction] = useState<UserRestriction | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (userId && isOpen) {
      loadUserData(userId);
    }
  }, [userId, isOpen]);

  const loadUserData = async (id: string) => {
    setLoading(true);

    try {
      // Load all data in parallel
      const [profileResult, depositsResult, withdrawsResult, tradesResult, restrictionResult] =
        await Promise.all([
          supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
          supabase
            .from("deposit_requests")
            .select("amount, status")
            .eq("user_id", id),
          supabase
            .from("withdraw_requests")
            .select("amount, status")
            .eq("user_id", id),
          supabase
            .from("trades")
            .select("id")
            .or(`buyer_id.eq.${id},seller_id.eq.${id}`),
          supabase
            .from("user_restrictions")
            .select("*")
            .eq("user_id", id)
            .eq("is_active", true)
            .maybeSingle(),
        ]);

      if (profileResult.data) {
        setProfile(profileResult.data as UserProfile);
      }

      // Calculate stats
      const deposits = depositsResult.data || [];
      const withdraws = withdrawsResult.data || [];

      const approvedDeposits = deposits.filter((d) => d.status === "approved");
      const rejectedDeposits = deposits.filter((d) => d.status === "rejected");
      const pendingDeposits = deposits.filter((d) => d.status === "pending");
      const approvedWithdrawals = withdraws.filter((w) => w.status === "approved");
      const pendingWithdrawals = withdraws.filter((w) => w.status === "pending");

      setStats({
        totalDeposits: approvedDeposits.reduce((sum, d) => sum + d.amount, 0),
        totalWithdrawals: approvedWithdrawals.reduce((sum, w) => sum + w.amount, 0),
        pendingDeposits: pendingDeposits.reduce((sum, d) => sum + d.amount, 0),
        pendingWithdrawals: pendingWithdrawals.reduce((sum, w) => sum + w.amount, 0),
        tradeCount: tradesResult.data?.length || 0,
        approvedDeposits: approvedDeposits.length,
        rejectedDeposits: rejectedDeposits.length,
        fakeTxidCount: (restrictionResult.data as UserRestriction)?.fake_txid_count || 0,
      });

      if (restrictionResult.data) {
        setRestriction(restrictionResult.data as UserRestriction);
      } else {
        setRestriction(null);
      }
    } catch (error) {
      console.error("Error loading user data:", error);
      toast.error("Failed to load user data");
    }

    setLoading(false);
  };

  const handleBanUser = async () => {
    if (!userId || !profile) return;

    setActionLoading(true);

    try {
      const currentUser = (await supabase.auth.getUser()).data.user;
      if (!currentUser) {
        toast.error("Not authenticated");
        setActionLoading(false);
        return;
      }

      // Check if already restricted
      if (restriction?.is_active) {
        // Unban - deactivate restriction
        const { error } = await supabase
          .from("user_restrictions")
          .update({ is_active: false })
          .eq("id", restriction.id);

        if (error) throw error;

        toast.success("User unbanned successfully");
        setRestriction(null);
      } else {
        // Ban - create new restriction
        const { error } = await supabase.from("user_restrictions").insert({
          user_id: userId,
          restriction_type: "full_ban",
          reason: "Banned by admin",
          restricted_by: currentUser.id,
          is_active: true,
        });

        if (error) throw error;

        toast.success("User banned successfully");
        loadUserData(userId);
      }

      onRefresh?.();
    } catch (error) {
      console.error("Error updating user restriction:", error);
      toast.error("Failed to update user status");
    }

    setActionLoading(false);
  };

  const handleFreezeDeposits = async () => {
    if (!userId) return;

    setActionLoading(true);

    try {
      const currentUser = (await supabase.auth.getUser()).data.user;
      if (!currentUser) {
        toast.error("Not authenticated");
        setActionLoading(false);
        return;
      }

      const { error } = await supabase.from("user_restrictions").insert({
        user_id: userId,
        restriction_type: "deposit_freeze",
        reason: "Deposit frozen by admin",
        restricted_by: currentUser.id,
        is_active: true,
      });

      if (error) throw error;

      toast.success("Deposits frozen for this user");
      loadUserData(userId);
      onRefresh?.();
    } catch (error) {
      console.error("Error freezing deposits:", error);
      toast.error("Failed to freeze deposits");
    }

    setActionLoading(false);
  };

  const getTrustScore = (): { score: number; label: string; color: string } => {
    if (!stats) return { score: 0, label: "Unknown", color: "text-muted-foreground" };

    let score = 50; // Base score

    // Positive factors
    score += Math.min(stats.approvedDeposits * 5, 25); // Up to +25 for approved deposits
    score += Math.min(stats.tradeCount * 2, 20); // Up to +20 for trades
    score += profile?.level ? profile.level * 2 : 0; // +2 per level

    // Negative factors
    score -= stats.fakeTxidCount * 20; // -20 per fake TxID
    score -= stats.rejectedDeposits * 10; // -10 per rejected deposit

    // Clamp score
    score = Math.max(0, Math.min(100, score));

    if (score >= 80) return { score, label: "Excellent", color: "text-success" };
    if (score >= 60) return { score, label: "Good", color: "text-primary" };
    if (score >= 40) return { score, label: "Average", color: "text-amber-500" };
    if (score >= 20) return { score, label: "Low", color: "text-orange-500" };
    return { score, label: "Critical", color: "text-destructive" };
  };

  const trustScore = getTrustScore();

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full sm:max-w-md p-0 flex flex-col">
        <SheetHeader className="p-4 border-b border-border">
          <SheetTitle className="flex items-center gap-2">
            <User className="w-5 h-5" />
            User Profile
          </SheetTitle>
        </SheetHeader>

        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : profile ? (
          <ScrollArea className="flex-1">
            <div className="p-4 space-y-4">
              {/* User Header */}
              <div className="flex items-start gap-4">
                <Avatar className="w-16 h-16 border-2 border-border">
                  <AvatarImage src={profile.avatar_url || undefined} />
                  <AvatarFallback className="bg-primary/10 text-primary text-xl">
                    {profile.email?.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold truncate">{profile.email}</h3>
                    {restriction?.is_active && (
                      <Badge variant="destructive" className="text-xs">
                        <Ban className="w-3 h-3 mr-1" />
                        Banned
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                    <Star className="w-4 h-4 text-amber-500" />
                    <span>Level {profile.level || 1}</span>
                    <span className="text-xs">({profile.xp || 0} XP)</span>
                  </div>
                  <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
                    <Calendar className="w-3 h-3" />
                    <span>Joined {formatDate(profile.created_at)}</span>
                  </div>
                </div>
              </div>

              {/* Trust Score */}
              <div className="p-3 rounded-lg bg-muted/30 border border-border">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium flex items-center gap-2">
                    <Shield className="w-4 h-4" />
                    Trust Score
                  </span>
                  <span className={`text-lg font-bold ${trustScore.color}`}>
                    {trustScore.score}/100
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      trustScore.score >= 60
                        ? "bg-success"
                        : trustScore.score >= 40
                        ? "bg-amber-500"
                        : "bg-destructive"
                    }`}
                    style={{ width: `${trustScore.score}%` }}
                  />
                </div>
                <div className="flex items-center justify-between mt-1">
                  <span className={`text-xs font-medium ${trustScore.color}`}>
                    {trustScore.label}
                  </span>
                  {stats?.fakeTxidCount && stats.fakeTxidCount > 0 && (
                    <span className="text-xs text-destructive flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      {stats.fakeTxidCount} Fake TxID(s)
                    </span>
                  )}
                </div>
              </div>

              <Separator />

              {/* Financial Summary */}
              <div>
                <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                  <Wallet className="w-4 h-4" />
                  Financial Summary
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 rounded-lg bg-primary/5 border border-primary/10">
                    <div className="text-xs text-muted-foreground">Current Balance</div>
                    <div className="text-lg font-bold text-primary">
                      ৳{formatNumber(profile.balance || 0, 2)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-success/5 border border-success/10">
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <ArrowDownCircle className="w-3 h-3" />
                      Total Deposits
                    </div>
                    <div className="text-lg font-bold text-success">
                      ৳{formatNumber(stats?.totalDeposits || 0, 0)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-destructive/5 border border-destructive/10">
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <ArrowUpCircle className="w-3 h-3" />
                      Total Withdrawals
                    </div>
                    <div className="text-lg font-bold text-destructive">
                      ৳{formatNumber(stats?.totalWithdrawals || 0, 0)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-amber-500/5 border border-amber-500/10">
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Pending
                    </div>
                    <div className="text-sm font-bold">
                      <span className="text-success">+৳{formatNumber(stats?.pendingDeposits || 0, 0)}</span>
                      <span className="text-muted-foreground mx-1">/</span>
                      <span className="text-destructive">-৳{formatNumber(stats?.pendingWithdrawals || 0, 0)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Activity Stats */}
              <div>
                <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  Activity & Risk
                </h4>
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30">
                    <span className="text-sm text-muted-foreground">Total Trades</span>
                    <span className="font-medium">{stats?.tradeCount || 0}</span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30">
                    <span className="text-sm text-muted-foreground">Approved Deposits</span>
                    <span className="font-medium text-success flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      {stats?.approvedDeposits || 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30">
                    <span className="text-sm text-muted-foreground">Rejected Deposits</span>
                    <span className="font-medium text-destructive flex items-center gap-1">
                      <XCircle className="w-3 h-3" />
                      {stats?.rejectedDeposits || 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30">
                    <span className="text-sm text-muted-foreground">Referrals</span>
                    <span className="font-medium">{profile.total_referrals || 0}</span>
                  </div>
                  {profile.referral_code && (
                    <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30">
                      <span className="text-sm text-muted-foreground">Referral Code</span>
                      <span className="font-mono text-xs">{profile.referral_code}</span>
                    </div>
                  )}
                </div>
              </div>

              <Separator />

              {/* Quick Actions */}
              <div>
                <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                  <Shield className="w-4 h-4" />
                  Quick Actions
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 gap-2"
                    disabled={actionLoading}
                  >
                    <MessageSquare className="w-4 h-4" />
                    Message
                  </Button>
                  <Button
                    variant={restriction?.is_active ? "default" : "destructive"}
                    size="sm"
                    className="h-10 gap-2"
                    onClick={handleBanUser}
                    disabled={actionLoading}
                  >
                    {actionLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : restriction?.is_active ? (
                      <>
                        <Unlock className="w-4 h-4" />
                        Unban
                      </>
                    ) : (
                      <>
                        <Ban className="w-4 h-4" />
                        Ban User
                      </>
                    )}
                  </Button>
                  {!restriction?.is_active && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-10 gap-2 col-span-2 text-orange-500 border-orange-500/30 hover:bg-orange-500/10"
                      onClick={handleFreezeDeposits}
                      disabled={actionLoading}
                    >
                      <ShieldAlert className="w-4 h-4" />
                      Freeze Deposits/Withdrawals
                    </Button>
                  )}
                </div>
              </div>

              {/* Restriction Info */}
              {restriction?.is_active && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                  <div className="flex items-center gap-2 text-destructive font-medium">
                    <ShieldAlert className="w-4 h-4" />
                    Account Restricted
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    <div>Type: {restriction.restriction_type}</div>
                    <div>Reason: {restriction.reason}</div>
                    {restriction.expires_at && (
                      <div>Expires: {formatDate(restriction.expires_at)}</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            User not found
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};
