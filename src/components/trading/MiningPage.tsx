import { useState } from "react";
import { ArrowLeft, DollarSign, Target, Activity, PieChart, Cpu, Zap } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useInvestmentQueue } from "@/hooks/useInvestmentQueue";
import { InvestTab } from "./mining/InvestTab";
import { MyQueueTab } from "./mining/MyQueueTab";
import { LiveFeedTab } from "./mining/LiveFeedTab";
import { StatsTab } from "./mining/StatsTab";
import { formatHashRate } from "./mining/types";
import { AnimatedHashRate, MiningParticles } from "./mining/MiningVisuals";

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
          <div className="relative">
            <Cpu className="w-16 h-16 text-primary animate-pulse" />
            <div className="absolute inset-0 w-16 h-16 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
          </div>
          <span className="text-muted-foreground">Initializing Mining Rig...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header with Mining Theme */}
      <div className="sticky top-0 z-50 bg-zinc-900/95 backdrop-blur-sm border-b border-zinc-800">
        <div className="flex items-center justify-between px-4 py-3">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-zinc-400 hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-primary" />
              <span className="font-semibold text-foreground">Cloud Mining</span>
            </div>
          </button>

          <div className="flex items-center gap-2 bg-zinc-800 px-3 py-1.5 rounded-full border border-zinc-700">
            <DollarSign className="w-4 h-4 text-emerald-400" />
            <span className="font-bold text-foreground">{balance.toFixed(2)}</span>
          </div>
        </div>

        {/* Global Stats Bar with Mining Style */}
        <div className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/5 via-primary/5 to-amber-500/5" />
          <div className="relative flex items-center justify-around px-4 py-2.5 text-xs">
            <div className="flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-zinc-400">Pool:</span>
              <span className="font-bold text-foreground">
                ${(poolStats?.total_invested || 0).toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-zinc-400">Queue:</span>
              <span className="font-bold text-foreground">{queueCount}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-primary" />
              <span className="text-zinc-400">Hash:</span>
              <AnimatedHashRate 
                value={poolStats?.global_hash_rate || 0} 
                className="font-bold text-foreground"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Tabs with Mining Icons */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="w-full grid grid-cols-4 h-12 bg-zinc-900/50 rounded-none border-b border-zinc-800">
          <TabsTrigger
            value="invest"
            className={cn(
              "flex items-center gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-none rounded-none border-b-2 border-transparent data-[state=active]:border-emerald-500 text-zinc-400 data-[state=active]:text-foreground"
            )}
          >
            <DollarSign className="w-4 h-4" />
            <span className="hidden sm:inline">Invest</span>
          </TabsTrigger>
          <TabsTrigger
            value="queue"
            className={cn(
              "flex items-center gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-none rounded-none border-b-2 border-transparent data-[state=active]:border-primary relative text-zinc-400 data-[state=active]:text-foreground"
            )}
          >
            <Cpu className="w-4 h-4" />
            <span className="hidden sm:inline">My Rigs</span>
            {activeInvestments.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-pulse">
                {activeInvestments.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="live"
            className={cn(
              "flex items-center gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-none rounded-none border-b-2 border-transparent data-[state=active]:border-amber-500 text-zinc-400 data-[state=active]:text-foreground"
            )}
          >
            <Activity className="w-4 h-4" />
            <span className="hidden sm:inline">Live</span>
          </TabsTrigger>
          <TabsTrigger
            value="stats"
            className={cn(
              "flex items-center gap-1.5 data-[state=active]:bg-background data-[state=active]:shadow-none rounded-none border-b-2 border-transparent data-[state=active]:border-purple-500 text-zinc-400 data-[state=active]:text-foreground"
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
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-zinc-900/95 backdrop-blur-sm border-t border-zinc-800">
          <div className="text-center">
            <p className="text-zinc-400 mb-2">Login to start mining</p>
            <button
              onClick={onBack}
              className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-emerald-500 text-white rounded-lg font-medium flex items-center gap-2 mx-auto hover:from-emerald-500 hover:to-emerald-400 transition-all"
            >
              <Cpu className="w-4 h-4" />
              Login / Sign Up
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
