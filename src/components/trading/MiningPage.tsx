import { useState } from "react";
import { ArrowLeft, DollarSign, Target, Activity, PieChart } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useInvestmentQueue } from "@/hooks/useInvestmentQueue";
import { InvestTab } from "./mining/InvestTab";
import { MyQueueTab } from "./mining/MyQueueTab";
import { LiveFeedTab } from "./mining/LiveFeedTab";
import { StatsTab } from "./mining/StatsTab";
import { formatHashRate } from "./mining/types";

interface MiningPageProps {
  onBack: () => void;
  userId: string | null;
  balance: number;
  onBalanceChange?: (newBalance: number) => void;
}

export const MiningPage = ({ onBack, userId, balance, onBalanceChange }: MiningPageProps) => {
  const [activeTab, setActiveTab] = useState("invest");

  const {
    myInvestments,
    activeInvestments,
    completedInvestments,
    poolStats,
    recentPayouts,
    queueCount,
    isLoading,
    isInvesting,
    totalInvested,
    totalEarned,
    invest,
    withdraw,
  } = useInvestmentQueue(userId);

  const handleInvest = async (amount: number) => {
    return invest(amount, balance, onBalanceChange);
  };

  const handleWithdraw = async (investmentId: string) => {
    return withdraw(investmentId, (delta) => {
      onBalanceChange?.(balance + delta);
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
          <span className="text-muted-foreground">Loading...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="flex items-center justify-between px-4 py-3">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-medium">Cloud Mining</span>
          </button>

          <div className="flex items-center gap-2 bg-card px-3 py-1.5 rounded-full border border-border">
            <DollarSign className="w-4 h-4 text-emerald-400" />
            <span className="font-semibold text-foreground">{balance.toFixed(2)}</span>
          </div>
        </div>

        {/* Global Stats Bar */}
        <div className="flex items-center justify-around px-4 py-2 bg-muted/30 text-xs">
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground">Pool:</span>
            <span className="font-medium text-foreground">
              ${(poolStats?.total_invested || 0).toLocaleString()}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground">Queue:</span>
            <span className="font-medium text-foreground">{queueCount}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-muted-foreground">Hash:</span>
            <span className="font-medium text-foreground">
              {formatHashRate(poolStats?.global_hash_rate || 0)}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="w-full grid grid-cols-4 h-12 bg-muted/50 rounded-none border-b border-border">
          <TabsTrigger
            value="invest"
            className={cn(
              "flex items-center gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-none rounded-none border-b-2 border-transparent data-[state=active]:border-primary"
            )}
          >
            <DollarSign className="w-4 h-4" />
            <span className="hidden sm:inline">Invest</span>
          </TabsTrigger>
          <TabsTrigger
            value="queue"
            className={cn(
              "flex items-center gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-none rounded-none border-b-2 border-transparent data-[state=active]:border-primary relative"
            )}
          >
            <Target className="w-4 h-4" />
            <span className="hidden sm:inline">My Queue</span>
            {activeInvestments.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                {activeInvestments.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="live"
            className={cn(
              "flex items-center gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-none rounded-none border-b-2 border-transparent data-[state=active]:border-primary"
            )}
          >
            <Activity className="w-4 h-4" />
            <span className="hidden sm:inline">Live</span>
          </TabsTrigger>
          <TabsTrigger
            value="stats"
            className={cn(
              "flex items-center gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-none rounded-none border-b-2 border-transparent data-[state=active]:border-primary"
            )}
          >
            <PieChart className="w-4 h-4" />
            <span className="hidden sm:inline">Stats</span>
          </TabsTrigger>
        </TabsList>

        <div className="px-4 py-4">
          <TabsContent value="invest" className="mt-0">
            <InvestTab
              balance={balance}
              queueCount={queueCount}
              isInvesting={isInvesting}
              onInvest={handleInvest}
            />
          </TabsContent>

          <TabsContent value="queue" className="mt-0">
            <MyQueueTab
              activeInvestments={activeInvestments}
              completedInvestments={completedInvestments}
              totalInvested={totalInvested}
              totalEarned={totalEarned}
              queueCount={queueCount}
              onWithdraw={handleWithdraw}
            />
          </TabsContent>

          <TabsContent value="live" className="mt-0">
            <LiveFeedTab
              poolStats={poolStats}
              recentPayouts={recentPayouts}
              queueCount={queueCount}
            />
          </TabsContent>

          <TabsContent value="stats" className="mt-0">
            <StatsTab
              poolStats={poolStats}
              queueCount={queueCount}
              totalInvested={totalInvested}
              totalEarned={totalEarned}
            />
          </TabsContent>
        </div>
      </Tabs>

      {/* Login Prompt for non-authenticated users */}
      {!userId && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-background/95 backdrop-blur-sm border-t border-border">
          <div className="text-center">
            <p className="text-muted-foreground mb-2">Login to start investing</p>
            <button
              onClick={onBack}
              className="px-6 py-2 bg-primary text-primary-foreground rounded-lg font-medium"
            >
              Login / Sign Up
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
