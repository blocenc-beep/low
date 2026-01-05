import { useState } from "react";
import { Gift, TrendingUp, Lock, Clock, Play, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const EarnPage = () => {
  const [watchingAd, setWatchingAd] = useState(false);
  const [adCooldown, setAdCooldown] = useState(false);

  const handleWatchAd = async () => {
    // Check if logged in
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      toast.error("Please login to earn rewards");
      return;
    }

    if (adCooldown) {
      toast.error("Please wait before watching another ad");
      return;
    }

    setWatchingAd(true);
    
    // Simulate watching ad (3 seconds)
    setTimeout(async () => {
      try {
        // Get current balance
        const { data: profile } = await supabase
          .from("profiles")
          .select("balance")
          .eq("id", session.user.id)
          .single();
        
        if (profile) {
          const newBalance = parseFloat(String(profile.balance || 0)) + 10;
          
          // Update balance
          const { error } = await supabase
            .from("profiles")
            .update({ balance: newBalance })
            .eq("id", session.user.id);
          
          if (error) throw error;
          
          toast.success("🎉 You earned $10!", {
            description: "Your balance has been updated"
          });
          
          // Set cooldown for 30 seconds
          setAdCooldown(true);
          setTimeout(() => setAdCooldown(false), 30000);
        }
      } catch (error) {
        toast.error("Failed to add reward");
      } finally {
        setWatchingAd(false);
      }
    }, 3000);
  };

  const earnOptions = [
    {
      title: "Staking Rewards",
      apy: "12.5%",
      description: "Stake your tokens and earn passive income",
      icon: Lock,
      color: "text-success",
      bgColor: "bg-success/10",
    },
    {
      title: "Liquidity Mining",
      apy: "25%",
      description: "Provide liquidity and earn trading fees",
      icon: TrendingUp,
      color: "text-primary",
      bgColor: "bg-primary/10",
    },
    {
      title: "Referral Bonus",
      apy: "5%",
      description: "Invite friends and earn commission",
      icon: Gift,
      color: "text-amber-500",
      bgColor: "bg-amber-500/10",
    },
  ];

  return (
    <div className="h-full flex flex-col bg-background p-4 pb-20">
      <h1 className="text-2xl font-bold mb-4">Earn</h1>
      
      {/* Watch Ad to Earn Card - Featured */}
      <div className="bg-gradient-to-r from-amber-500/20 to-orange-500/20 rounded-xl p-4 border border-amber-500/30 mb-4">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-lg bg-amber-500/20">
            <Play className="w-6 h-6 text-amber-500" />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-semibold text-lg">Watch & Earn</h3>
              <div className="flex items-center gap-1 text-amber-500">
                <DollarSign className="w-4 h-4" />
                <span className="text-lg font-bold">+$10</span>
              </div>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              Watch a short ad and earn $10 instantly!
            </p>
            <Button 
              onClick={handleWatchAd}
              disabled={watchingAd || adCooldown}
              className="w-full bg-amber-500 hover:bg-amber-600 text-black font-semibold"
            >
              {watchingAd ? (
                <span className="flex items-center gap-2">
                  <span className="animate-spin">⏳</span>
                  Watching...
                </span>
              ) : adCooldown ? (
                "Wait 30s..."
              ) : (
                <span className="flex items-center gap-2">
                  <Play className="w-4 h-4" />
                  Watch Ad
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>
      
      <div className="space-y-4">
        {earnOptions.map((option) => {
          const Icon = option.icon;
          return (
            <div 
              key={option.title}
              className="bg-card rounded-xl p-4 border border-border"
            >
              <div className="flex items-start gap-4">
                <div className={`p-3 rounded-lg ${option.bgColor}`}>
                  <Icon className={`w-6 h-6 ${option.color}`} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="font-semibold">{option.title}</h3>
                    <span className={`text-lg font-bold ${option.color}`}>
                      {option.apy} APY
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {option.description}
                  </p>
                </div>
              </div>
              <Button className="w-full mt-4" variant="outline">
                Start Earning
              </Button>
            </div>
          );
        })}
      </div>

      <div className="mt-6 bg-card rounded-xl p-4 border border-border">
        <div className="flex items-center gap-2 mb-3">
          <Clock className="w-5 h-5 text-muted-foreground" />
          <span className="font-medium">Coming Soon</span>
        </div>
        <p className="text-sm text-muted-foreground">
          More earning opportunities including yield farming, lending, and token launchpad rewards.
        </p>
      </div>
    </div>
  );
};
