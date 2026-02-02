import { useState, useMemo } from "react";
import { 
  ArrowLeft, Wallet, TrendingUp, Users, Lock, 
  Unlock, DollarSign, Info,
  ChevronDown, ChevronUp, Zap, 
  ArrowUpRight, Timer, Activity, Sparkles, Cpu, Layers, Gift
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { useStakingPool } from "@/hooks/useStakingPool";
import { 
  formatHashRate, 
  formatLockTimeRemaining, 
  isLocked,
  getHashRateForAmount 
} from "./mining/types";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatNumber } from "@/lib/formatNumber";

interface MiningPageProps {
  onBack: () => void;
  userId: string | null;
  balance: number;
  onBalanceChange?: (newBalance: number) => void;
}

export const MiningPage = ({ onBack, userId, balance, onBalanceChange }: MiningPageProps) => {
  const [amount, setAmount] = useState(100);
  const [showHowItWorks, setShowHowItWorks] = useState(false);

  const {
    activeStakes,
    poolStats,
    stakerCount,
    isLoading,
    isStaking,
    totalStaked,
    totalEarnings,
    totalHashRate,
    stake,
    withdrawStake,
    claimEarnings,
  } = useStakingPool(userId);

  // Config
  const MIN_AMOUNT = 10;
  const MAX_AMOUNT = 5000;
  const PLATFORM_FEE = 0.20;
  const POOL_COMMISSION = 0.20;

  const stakingAmount = amount * (1 - PLATFORM_FEE);
  const platformFee = amount * PLATFORM_FEE;
  const estimatedHashRate = getHashRateForAmount(stakingAmount);
  
  const globalHashRate = poolStats?.global_hash_rate || 0;
  const pendingDistribution = poolStats?.pending_distribution || 0;
  const poolBalance = poolStats?.pool_balance || 0;
  const totalInvested = poolStats?.total_invested || 0;

  const userSharePercent = globalHashRate > 0 
    ? (totalHashRate / globalHashRate) * 100 
    : 0;

  const profitCalculation = useMemo(() => {
    const newGlobalHashRate = globalHashRate + estimatedHashRate;
    const userShare = newGlobalHashRate > 0 ? estimatedHashRate / newGlobalHashRate : 0;
    const dailyPoolIncome = pendingDistribution > 0 ? pendingDistribution : poolBalance * 0.01;
    const userDailyGross = dailyPoolIncome * userShare;
    const userDailyNet = userDailyGross * (1 - POOL_COMMISSION);
    const dailyROI = stakingAmount > 0 ? (userDailyNet / stakingAmount) * 100 : 0;
    const daysToBreakeven = userDailyNet > 0 ? platformFee / userDailyNet : Infinity;
    
    return {
      userShare: userShare * 100,
      dailyNet: userDailyNet,
      dailyROI,
      weeklyNet: userDailyNet * 7,
      monthlyNet: userDailyNet * 30,
      hashRate: estimatedHashRate,
      daysToBreakeven: Math.ceil(daysToBreakeven),
    };
  }, [amount, stakingAmount, platformFee, globalHashRate, estimatedHashRate, pendingDistribution, poolBalance]);

  const handleAmountChange = (value: number) => {
    setAmount(Math.max(MIN_AMOUNT, Math.min(MAX_AMOUNT, value)));
  };

  const handleStake = async () => {
    const success = await stake(amount, balance, onBalanceChange);
    if (success) setAmount(100);
  };

  const handleWithdraw = async (investmentId: string) => {
    await withdrawStake(investmentId, (newBal) => onBalanceChange?.(newBal));
  };

  const handleClaimEarnings = async (investmentId: string, earnings: number) => {
    await claimEarnings(investmentId, () => onBalanceChange?.(balance + earnings));
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-emerald-500 to-cyan-500 animate-pulse" />
            <Cpu className="w-8 h-8 text-white absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>
          <span className="text-sm text-muted-foreground">Loading pool...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-emerald-950/20 pb-24">
      {/* Header with Glassmorphism */}
      <div className="sticky top-0 z-50 backdrop-blur-xl bg-background/80 border-b border-border/50">
        <div className="flex items-center justify-between px-4 py-3">
          <button 
            onClick={onBack} 
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-bold">Mining Pool</span>
          </button>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
            <Wallet className="w-4 h-4 text-emerald-500" />
            <span className="font-bold text-emerald-500">${formatNumber(balance)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-5 space-y-5">
        
        {/* Hero Card - Unique Gradient Design */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600/20 via-cyan-600/15 to-teal-600/20 border border-emerald-500/30 p-5">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-400/10 via-transparent to-transparent" />
          <div className="absolute -top-20 -right-20 w-40 h-40 bg-cyan-500/10 rounded-full blur-3xl animate-pulse" />
          <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl" />
          
          <div className="relative">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/25">
                <Cpu className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Staking Pool</h2>
                <p className="text-xs text-emerald-300/70">Earn passive income</p>
              </div>
            </div>
            
            <div className="grid grid-cols-4 gap-2">
              {[
                { icon: Users, label: "Stakers", value: stakerCount, color: "text-white" },
                { icon: Activity, label: "Hash Rate", value: formatHashRate(globalHashRate), color: "text-cyan-400" },
                { icon: DollarSign, label: "Pool", value: `$${formatNumber(poolBalance)}`, color: "text-emerald-400" },
                { icon: Layers, label: "TVL", value: `$${formatNumber(totalInvested)}`, color: "text-white" },
              ].map((stat, i) => (
                <div key={i} className="text-center">
                  <div className="w-10 h-10 mx-auto mb-2 rounded-xl bg-white/5 backdrop-blur-sm border border-white/10 flex items-center justify-center">
                    <stat.icon className={cn("w-5 h-5", stat.color)} />
                  </div>
                  <p className={cn("text-sm font-bold", stat.color)}>{stat.value}</p>
                  <p className="text-[10px] text-white/50">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Your Position - Glowing Card */}
        {userId && totalStaked > 0 && (
          <div className="relative overflow-hidden p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-transparent to-cyan-500/10 border border-emerald-500/20">
            <div className="absolute top-0 left-0 w-24 h-24 bg-emerald-500/20 rounded-full blur-2xl -translate-x-1/2 -translate-y-1/2" />
            
            <div className="relative flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span className="text-sm font-semibold">Your Position</span>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-medium">
                {userSharePercent.toFixed(2)}% pool share
              </span>
            </div>
            
            <div className="relative grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-center">
                <p className="text-xl font-bold">${formatNumber(totalStaked)}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Staked</p>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-center">
                <p className="text-xl font-bold text-cyan-400">{formatHashRate(totalHashRate)}</p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Power</p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center">
                <p className="text-xl font-bold text-emerald-400">+${totalEarnings.toFixed(2)}</p>
                <p className="text-[10px] text-emerald-400/70 uppercase tracking-wide">Earned</p>
              </div>
            </div>
          </div>
        )}

        {/* Stake Card - Clean Modern Design */}
        <div className="relative overflow-hidden rounded-3xl bg-card border border-border">
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/5 rounded-full blur-3xl" />
          
          <div className="relative p-5">
            <div className="flex items-center gap-3 mb-5">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-500/20">
                <Zap className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h3 className="font-bold">Stake & Earn</h3>
                <p className="text-xs text-muted-foreground">Start mining rewards</p>
              </div>
            </div>
            
            {/* Amount Input - Large & Clean */}
            <div className="relative mb-4">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-muted-foreground">$</div>
              <Input
                type="number"
                value={amount}
                onChange={(e) => handleAmountChange(parseInt(e.target.value) || MIN_AMOUNT)}
                min={MIN_AMOUNT}
                max={MAX_AMOUNT}
                className="h-16 text-3xl font-bold pl-10 pr-16 bg-muted/30 border-border rounded-2xl [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500/50"
              />
              <button 
                onClick={() => setAmount(Math.min(balance, MAX_AMOUNT))}
                className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-emerald-400 bg-emerald-500/15 hover:bg-emerald-500/25 rounded-lg transition-colors border border-emerald-500/20"
              >
                MAX
              </button>
            </div>
            
            <Slider
              value={[amount]}
              onValueChange={(v) => handleAmountChange(v[0])}
              min={MIN_AMOUNT}
              max={MAX_AMOUNT}
              step={10}
              className="mb-5"
            />
            
            {/* Quick Amounts - Pill Style */}
            <div className="flex gap-2 mb-5">
              {[100, 250, 500, 1000].map((preset) => (
                <button
                  key={preset}
                  onClick={() => setAmount(preset)}
                  className={cn(
                    "flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all",
                    amount === preset 
                      ? "bg-gradient-to-r from-emerald-500 to-cyan-500 text-white shadow-lg shadow-emerald-500/25" 
                      : "bg-muted/50 text-muted-foreground hover:bg-muted border border-border"
                  )}
                >
                  ${preset}
                </button>
              ))}
            </div>

            {/* Summary - Clean Lines */}
            <div className="space-y-0 mb-5 rounded-2xl bg-muted/30 border border-border overflow-hidden">
              <div className="flex justify-between p-3 border-b border-border">
                <span className="text-sm text-muted-foreground">You pay</span>
                <span className="font-bold">${amount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between p-3 border-b border-border bg-destructive/5">
                <span className="text-sm text-muted-foreground">Platform fee (20%)</span>
                <span className="font-medium text-destructive">-${platformFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between p-3 border-b border-border">
                <span className="text-sm text-muted-foreground">Net stake</span>
                <span className="font-bold text-emerald-500">${stakingAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between p-3">
                <span className="text-sm text-muted-foreground flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5" />
                  Hash power
                </span>
                <span className="font-bold text-cyan-500">{formatHashRate(profitCalculation.hashRate)}</span>
              </div>
            </div>

            {/* Earnings Preview - Unique Gradient Cards */}
            <div className="grid grid-cols-3 gap-2 mb-5">
              <div className="relative overflow-hidden p-3 rounded-2xl bg-gradient-to-br from-emerald-500/15 to-emerald-500/5 border border-emerald-500/20 text-center">
                <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-transparent via-emerald-500 to-transparent" />
                <p className="text-[10px] text-emerald-400/70 uppercase tracking-wide mb-1">Daily</p>
                <p className="text-lg font-bold text-emerald-400">${profitCalculation.dailyNet.toFixed(4)}</p>
              </div>
              <div className="relative overflow-hidden p-3 rounded-2xl bg-gradient-to-br from-cyan-500/15 to-cyan-500/5 border border-cyan-500/20 text-center">
                <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-transparent via-cyan-500 to-transparent" />
                <p className="text-[10px] text-cyan-400/70 uppercase tracking-wide mb-1">Weekly</p>
                <p className="text-lg font-bold text-cyan-400">${profitCalculation.weeklyNet.toFixed(2)}</p>
              </div>
              <div className="relative overflow-hidden p-3 rounded-2xl bg-gradient-to-br from-teal-500/15 to-teal-500/5 border border-teal-500/20 text-center">
                <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-transparent via-teal-500 to-transparent" />
                <p className="text-[10px] text-teal-400/70 uppercase tracking-wide mb-1">Monthly</p>
                <p className="text-lg font-bold text-teal-400">${profitCalculation.monthlyNet.toFixed(2)}</p>
              </div>
            </div>

            {/* Info Badges */}
            <div className="flex items-center justify-center gap-3 mb-5">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-xs text-amber-500">
                <Timer className="w-3.5 h-3.5" />
                <span>24h lock</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-500">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{profitCalculation.dailyROI.toFixed(2)}% ROI</span>
              </div>
            </div>

            {/* Stake Button - Gradient */}
            <Button 
              onClick={handleStake}
              disabled={isStaking || !userId || balance < amount}
              className="w-full h-14 font-bold text-base bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-600 hover:to-cyan-600 text-white shadow-lg shadow-emerald-500/25 rounded-2xl transition-all active:scale-[0.98]"
              size="lg"
            >
              {isStaking ? (
                <span className="flex items-center gap-2">
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Processing...
                </span>
              ) : !userId ? (
                <span className="flex items-center gap-2">
                  <Lock className="w-5 h-5" />
                  Login to Stake
                </span>
              ) : balance < amount ? (
                'Insufficient Balance'
              ) : (
                <span className="flex items-center gap-2">
                  <Zap className="w-5 h-5" />
                  Stake ${amount}
                </span>
              )}
            </Button>
          </div>
        </div>

        {/* Active Stakes - Modern Cards */}
        {activeStakes.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="font-bold">Active Stakes</h3>
              <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-medium">
                {activeStakes.length} active
              </span>
            </div>
            
            {activeStakes.map((stakeItem) => {
              const locked = isLocked(stakeItem.lock_until);
              const lockRemaining = formatLockTimeRemaining(stakeItem.lock_until);
              
              return (
                <div 
                  key={stakeItem.id} 
                  className={cn(
                    "relative overflow-hidden p-4 rounded-2xl border transition-all",
                    locked 
                      ? "bg-amber-500/5 border-amber-500/20" 
                      : "bg-emerald-500/5 border-emerald-500/20"
                  )}
                >
                  {/* Glow Effect */}
                  <div className={cn(
                    "absolute top-0 right-0 w-24 h-24 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2",
                    locked ? "bg-amber-500/10" : "bg-emerald-500/10"
                  )} />
                  
                  <div className="relative">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "w-12 h-12 rounded-2xl flex items-center justify-center",
                          locked 
                            ? "bg-amber-500/15 border border-amber-500/30" 
                            : "bg-emerald-500/15 border border-emerald-500/30"
                        )}>
                          <Cpu className={cn("w-6 h-6", locked ? "text-amber-400" : "text-emerald-400")} />
                        </div>
                        <div>
                          <p className="text-lg font-bold">${stakeItem.amount.toFixed(2)}</p>
                          <p className="text-xs text-muted-foreground">{formatHashRate(stakeItem.hash_rate)}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-emerald-400">+${stakeItem.amount_paid.toFixed(2)}</p>
                        <p className="text-xs text-muted-foreground">earned</p>
                      </div>
                    </div>
                    
                    {/* Status Badge */}
                    <div className={cn(
                      "flex items-center gap-2 mb-4 px-3 py-2 rounded-xl text-xs font-medium",
                      locked 
                        ? "bg-amber-500/10 text-amber-500 border border-amber-500/20" 
                        : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                    )}>
                      {locked ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Locked • {lockRemaining} remaining</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Unlocked • Ready to withdraw</span>
                        </>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleClaimEarnings(stakeItem.id, stakeItem.amount_paid)}
                        disabled={stakeItem.amount_paid < 0.01}
                        className="flex-1 h-11 rounded-xl border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10"
                      >
                        <Gift className="w-4 h-4 mr-1.5" />
                        Claim ${stakeItem.amount_paid.toFixed(2)}
                      </Button>
                      <Button
                        variant={locked ? "ghost" : "outline"}
                        size="sm"
                        onClick={() => handleWithdraw(stakeItem.id)}
                        disabled={locked}
                        className={cn(
                          "flex-1 h-11 rounded-xl",
                          !locked && "border-cyan-500/30 text-cyan-500 hover:bg-cyan-500/10"
                        )}
                      >
                        <ArrowUpRight className="w-4 h-4 mr-1.5" />
                        Withdraw All
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* How It Works - Collapsible */}
        <Collapsible open={showHowItWorks} onOpenChange={setShowHowItWorks}>
          <CollapsibleTrigger asChild>
            <button className="w-full flex items-center justify-between p-4 rounded-2xl bg-card border border-border hover:bg-muted/30 transition-colors">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-500/20 to-purple-500/20 border border-blue-500/20">
                  <Info className="w-4 h-4 text-blue-400" />
                </div>
                <span className="font-semibold">How It Works</span>
              </div>
              {showHowItWorks ? (
                <ChevronUp className="w-5 h-5 text-muted-foreground" />
              ) : (
                <ChevronDown className="w-5 h-5 text-muted-foreground" />
              )}
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-3 p-4 rounded-2xl bg-muted/20 border border-border space-y-3">
              {[
                { step: "1", text: "Stake funds → 20% platform fee → 80% goes to pool", color: "from-emerald-500 to-cyan-500" },
                { step: "2", text: "Platform earns from trading, games & services", color: "from-cyan-500 to-blue-500" },
                { step: "3", text: "30% of all fees → distributed to stakers", color: "from-blue-500 to-purple-500" },
                { step: "4", text: "Earn based on your hash power share", color: "from-purple-500 to-pink-500" },
                { step: "5", text: "20% commission on earnings • 24h min lock", color: "from-pink-500 to-rose-500" },
              ].map((item) => (
                <div key={item.step} className="flex items-start gap-3">
                  <div className={cn(
                    "w-6 h-6 rounded-full bg-gradient-to-r flex items-center justify-center text-xs font-bold text-white shrink-0",
                    item.color
                  )}>
                    {item.step}
                  </div>
                  <p className="text-sm text-muted-foreground">{item.text}</p>
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* Disclaimer */}
        <p className="text-[10px] text-center text-muted-foreground/60 px-4">
          Earnings depend on platform activity. Estimates based on current pool. Returns may vary.
        </p>
      </div>
    </div>
  );
};
