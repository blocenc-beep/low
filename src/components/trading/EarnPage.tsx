import { Gift, TrendingUp, Lock, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";

export const EarnPage = () => {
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
      <h1 className="text-2xl font-bold mb-6">Earn</h1>
      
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
