import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Gift, ArrowLeft, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/formatNumber";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

interface RewardsPageProps {
  onBack: () => void;
}

export const RewardsPage = ({ onBack }: RewardsPageProps) => {
  const [unclaimedRewards, setUnclaimedRewards] = useState<any[]>([]);
  const [claimedRewards, setClaimedRewards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [showCaptcha, setShowCaptcha] = useState(false);
  const [pendingClaimId, setPendingClaimId] = useState<string | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const captchaRef = useRef({ num1: 0, num2: 0 });

  useEffect(() => {
    loadRewards();
  }, []);

  const loadRewards = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }

    // Load unclaimed rewards
    const { data: unclaimed } = await supabase
      .from("user_rewards")
      .select("*")
      .eq("user_id", user.id)
      .eq("claimed", false)
      .order("created_at", { ascending: false });

    // Load claimed rewards (last 10)
    const { data: claimed } = await supabase
      .from("user_rewards")
      .select("*")
      .eq("user_id", user.id)
      .eq("claimed", true)
      .order("created_at", { ascending: false })
      .limit(10);

    setUnclaimedRewards(unclaimed || []);
    setClaimedRewards(claimed || []);
    setLoading(false);
  };

  const initiateClaimReward = (rewardId: string) => {
    captchaRef.current = {
      num1: Math.floor(Math.random() * 10) + 1,
      num2: Math.floor(Math.random() * 10) + 1,
    };
    setCaptchaAnswer("");
    setPendingClaimId(rewardId);
    setShowCaptcha(true);
  };

  const verifyCaptchaAndClaim = async () => {
    const correctAnswer = captchaRef.current.num1 + captchaRef.current.num2;
    if (parseInt(captchaAnswer) !== correctAnswer) {
      toast.error("Incorrect answer. Please try again.");
      return;
    }

    if (!pendingClaimId) return;

    setClaiming(true);
    try {
      const reward = unclaimedRewards.find(r => r.id === pendingClaimId);
      if (!reward) throw new Error("Reward not found");

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not logged in");

      // Get current balance
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", user.id)
        .single();

      const currentBalance = profile?.balance || 0;

      // Update reward as claimed and add to balance
      const { error: updateError } = await supabase
        .from("user_rewards")
        .update({ claimed: true })
        .eq("id", pendingClaimId);

      if (updateError) throw updateError;

      // Add to balance
      await supabase
        .from("profiles")
        .update({ balance: currentBalance + reward.amount })
        .eq("id", user.id);

      toast.success(`Claimed $${formatNumber(reward.amount, 2)}!`);
      setShowCaptcha(false);
      setPendingClaimId(null);
      loadRewards();
    } catch (err) {
      const appError = err as { message?: string };
      toast.error(appError.message || "Failed to claim reward");
    }
    setClaiming(false);
  };

  const claimAllRewards = async () => {
    if (unclaimedRewards.length === 0) return;
    
    captchaRef.current = {
      num1: Math.floor(Math.random() * 10) + 1,
      num2: Math.floor(Math.random() * 10) + 1,
    };
    setCaptchaAnswer("");
    setPendingClaimId("all");
    setShowCaptcha(true);
  };

  const verifyCaptchaAndClaimAll = async () => {
    const correctAnswer = captchaRef.current.num1 + captchaRef.current.num2;
    if (parseInt(captchaAnswer) !== correctAnswer) {
      toast.error("Incorrect answer. Please try again.");
      return;
    }

    setClaiming(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not logged in");

      // Get current balance
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", user.id)
        .single();

      const currentBalance = profile?.balance || 0;
      let totalClaimed = 0;

      for (const reward of unclaimedRewards) {
        await supabase
          .from("user_rewards")
          .update({ claimed: true })
          .eq("id", reward.id);
        
        totalClaimed += reward.amount;
      }

      // Add total to balance
      await supabase
        .from("profiles")
        .update({ balance: currentBalance + totalClaimed })
        .eq("id", user.id);

      toast.success(`Claimed $${formatNumber(totalClaimed, 2)} total!`);
      setShowCaptcha(false);
      setPendingClaimId(null);
      loadRewards();
    } catch (err) {
      const appError = err as { message?: string };
      toast.error(appError.message || "Failed to claim rewards");
    }
    setClaiming(false);
  };

  return (
    <div className="h-full bg-background">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b border-border">
        <button onClick={onBack} className="p-2 rounded-lg hover:bg-secondary">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <Gift className="w-6 h-6 text-amber-400" />
          <h1 className="text-xl font-bold">Reward Hub</h1>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {/* Unclaimed Rewards */}
            {unclaimedRewards.length > 0 && (
              <div className="bg-gradient-to-r from-amber-500/20 to-orange-500/20 rounded-xl p-4 border border-amber-500/30">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-lg">Pending Rewards</span>
                    <span className="text-xs bg-amber-500/20 px-2 py-1 rounded text-amber-400">
                      {unclaimedRewards.length} pending
                    </span>
                  </div>
                  {unclaimedRewards.length > 1 && (
                    <Button 
                      size="sm" 
                      onClick={claimAllRewards}
                      className="bg-amber-500 hover:bg-amber-600 text-black"
                    >
                      Claim All
                    </Button>
                  )}
                </div>
                <div className="space-y-2">
                  {unclaimedRewards.map(reward => (
                    <div key={reward.id} className="flex justify-between items-center p-3 bg-black/20 rounded-lg">
                      <div>
                        <div className="font-medium capitalize">{reward.reward_type.replace('_', ' ')}</div>
                        <div className="text-sm text-amber-400 font-semibold">+${formatNumber(reward.amount, 2)}</div>
                      </div>
                      <Button 
                        size="sm" 
                        onClick={() => initiateClaimReward(reward.id)} 
                        className="bg-amber-500 hover:bg-amber-600 text-black"
                      >
                        Claim
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* No Pending Rewards */}
            {unclaimedRewards.length === 0 && (
              <div className="bg-card rounded-xl p-8 border border-border text-center">
                <Gift className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <h3 className="font-semibold mb-1">No Pending Rewards</h3>
                <p className="text-sm text-muted-foreground">
                  Play games and participate in activities to earn rewards!
                </p>
              </div>
            )}

            {/* Claimed History */}
            {claimedRewards.length > 0 && (
              <div className="bg-card rounded-xl p-4 border border-border">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Check className="w-4 h-4 text-success" />
                  Recently Claimed
                </h3>
                <div className="space-y-2">
                  {claimedRewards.map(reward => (
                    <div key={reward.id} className="flex justify-between items-center p-3 bg-secondary/30 rounded-lg opacity-70">
                      <div>
                        <div className="font-medium capitalize text-sm">{reward.reward_type.replace('_', ' ')}</div>
                        <div className="text-xs text-muted-foreground">
                          {new Date(reward.created_at).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="text-sm text-success font-semibold">+${formatNumber(reward.amount, 2)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Captcha Dialog */}
      <Dialog open={showCaptcha} onOpenChange={setShowCaptcha}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Verify You're Human</DialogTitle>
            <DialogDescription>
              Solve this simple math problem to claim your reward
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="text-center p-4 bg-secondary rounded-lg">
              <span className="text-2xl font-bold">
                {captchaRef.current.num1} + {captchaRef.current.num2} = ?
              </span>
            </div>
            <input
              type="number"
              value={captchaAnswer}
              onChange={(e) => setCaptchaAnswer(e.target.value)}
              placeholder="Enter answer"
              className="w-full p-3 rounded-lg bg-secondary border border-border text-center text-xl"
            />
            <Button 
              onClick={pendingClaimId === "all" ? verifyCaptchaAndClaimAll : verifyCaptchaAndClaim} 
              disabled={claiming} 
              className="w-full"
            >
              {claiming ? "Claiming..." : "Verify & Claim"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};
