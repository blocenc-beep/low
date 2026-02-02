import { useState, useMemo } from "react";
import { 
  ArrowLeft, Wallet, TrendingUp, Users, Lock, 
  Unlock, DollarSign, Info,
  ChevronDown, ChevronUp, Zap, 
  ArrowUpRight, Timer, Activity, ChevronRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Progress } from "@/components/ui/progress";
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
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-primary/30 border-t-primary rounded-full animate-spin" />
          <span className="text-sm text-muted-foreground">Loading pool...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Clean Header */}
      <div className="sticky top-0 z-50 bg-background border-b border-border">
        <div className="flex items-center justify-between px-4 py-3">
          <button 
            onClick={onBack} 
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-semibold">Staking Pool</span>
          </button>
          <div className="flex items-center gap-1.5 text-sm">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="font-bold">${formatNumber(balance)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-5 space-y-5">
        {/* Hero Stats - Clean 2x2 Grid */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-4 rounded-2xl bg-card border border-border">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <Users className="w-4 h-4" />
              <span className="text-xs">Active Stakers</span>
            </div>
            <p className="text-2xl font-bold">{stakerCount}</p>
          </div>
          <div className="p-4 rounded-2xl bg-card border border-border">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <Activity className="w-4 h-4" />
              <span className="text-xs">Total Hash Rate</span>
            </div>
            <p className="text-2xl font-bold text-primary">{formatHashRate(globalHashRate)}</p>
          </div>
          <div className="p-4 rounded-2xl bg-card border border-border">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <DollarSign className="w-4 h-4" />
              <span className="text-xs">Pool Balance</span>
            </div>
            <p className="text-2xl font-bold text-success">${formatNumber(poolBalance)}</p>
          </div>
          <div className="p-4 rounded-2xl bg-card border border-border">
            <div className="flex items-center gap-2 text-muted-foreground mb-2">
              <TrendingUp className="w-4 h-4" />
              <span className="text-xs">Total Invested</span>
            </div>
            <p className="text-2xl font-bold">${formatNumber(totalInvested)}</p>
          </div>
        </div>

        {/* Your Position - Only if staked */}
        {userId && totalStaked > 0 && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/20">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-muted-foreground">Your Position</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-success/20 text-success">
                {userSharePercent.toFixed(2)}% share
              </span>
            </div>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-xl font-bold">${formatNumber(totalStaked)}</p>
                <p className="text-xs text-muted-foreground">Staked</p>
              </div>
              <div>
                <p className="text-xl font-bold text-primary">{formatHashRate(totalHashRate)}</p>
                <p className="text-xs text-muted-foreground">Hash Power</p>
              </div>
              <div>
                <p className="text-xl font-bold text-success">+${totalEarnings.toFixed(2)}</p>
                <p className="text-xs text-muted-foreground">Earned</p>
              </div>
            </div>
          </div>
        )}

        {/* Stake Card - Clean & Minimal */}
        <div className="p-5 rounded-2xl bg-card border border-border">
          <h3 className="font-semibold mb-4">Stake Amount</h3>
          
          {/* Amount Input */}
          <div className="relative mb-3">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-muted-foreground">$</span>
            <Input
              type="number"
              value={amount}
              onChange={(e) => handleAmountChange(parseInt(e.target.value) || MIN_AMOUNT)}
              min={MIN_AMOUNT}
              max={MAX_AMOUNT}
              className="h-14 text-2xl font-bold pl-9 bg-background border-border [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <button 
              onClick={() => setAmount(Math.min(balance, MAX_AMOUNT))}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-primary hover:underline"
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
            className="mb-4"
          />
          
          {/* Quick Amounts */}
          <div className="flex gap-2 mb-5">
            {[100, 250, 500, 1000].map((preset) => (
              <button
                key={preset}
                onClick={() => setAmount(preset)}
                className={cn(
                  "flex-1 py-2 rounded-lg text-sm font-medium transition-all border",
                  amount === preset 
                    ? "bg-primary text-primary-foreground border-primary" 
                    : "bg-muted/50 text-muted-foreground border-transparent hover:bg-muted"
                )}
              >
                ${preset}
              </button>
            ))}
          </div>

          {/* Summary */}
          <div className="space-y-2 text-sm mb-5">
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">You pay</span>
              <span className="font-semibold">${amount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Platform fee (20%)</span>
              <span className="text-destructive">-${platformFee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-border">
              <span className="text-muted-foreground">Net stake</span>
              <span className="font-semibold text-primary">${stakingAmount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-muted-foreground">Hash power</span>
              <span className="font-semibold">{formatHashRate(profitCalculation.hashRate)}</span>
            </div>
          </div>

          {/* Earnings Preview */}
          <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-success/5 border border-success/20 mb-5">
            <div className="text-center">
              <p className="text-xs text-muted-foreground mb-1">Daily</p>
              <p className="font-bold text-success">${profitCalculation.dailyNet.toFixed(4)}</p>
            </div>
            <div className="text-center border-x border-success/20">
              <p className="text-xs text-muted-foreground mb-1">Weekly</p>
              <p className="font-bold text-success">${profitCalculation.weeklyNet.toFixed(2)}</p>
            </div>
            <div className="text-center">
              <p className="text-xs text-muted-foreground mb-1">Monthly</p>
              <p className="font-bold text-success">${profitCalculation.monthlyNet.toFixed(2)}</p>
            </div>
          </div>

          {/* Info Row */}
          <div className="flex items-center justify-between mb-4 text-xs text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" />
              <span>24h lock period</span>
            </div>
            <div className="flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{profitCalculation.dailyROI.toFixed(2)}% daily ROI</span>
            </div>
          </div>

          {/* Stake Button */}
          <Button 
            onClick={handleStake}
            disabled={isStaking || !userId || balance < amount}
            className="w-full h-12 font-semibold text-base"
            size="lg"
          >
            {isStaking ? (
              <span className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                Staking...
              </span>
            ) : !userId ? (
              <span className="flex items-center gap-2">
                <Lock className="w-4 h-4" />
                Login to Stake
              </span>
            ) : balance < amount ? (
              'Insufficient Balance'
            ) : (
              <span className="flex items-center gap-2">
                <Zap className="w-4 h-4" />
                Stake ${amount}
              </span>
            )}
          </Button>
        </div>

        {/* Active Stakes */}
        {activeStakes.length > 0 && (
          <div className="space-y-3">
            <h3 className="font-semibold px-1">Your Stakes ({activeStakes.length})</h3>
            {activeStakes.map((stakeItem) => {
              const locked = isLocked(stakeItem.lock_until);
              const lockRemaining = formatLockTimeRemaining(stakeItem.lock_until);
              
              return (
                <div 
                  key={stakeItem.id} 
                  className="p-4 rounded-2xl bg-card border border-border"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-lg font-bold">${stakeItem.amount.toFixed(2)}</p>
                      <p className="text-xs text-muted-foreground">{formatHashRate(stakeItem.hash_rate)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-success">+${stakeItem.amount_paid.toFixed(2)}</p>
                      <p className="text-xs text-muted-foreground">earned</p>
                    </div>
                  </div>
                  
                  {/* Status */}
                  <div className={cn(
                    "flex items-center gap-2 mb-3 px-3 py-2 rounded-lg text-xs font-medium",
                    locked 
                      ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" 
                      : "bg-success/10 text-success"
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
                      className="flex-1 h-10"
                    >
                      <DollarSign className="w-4 h-4 mr-1.5" />
                      Claim ${stakeItem.amount_paid.toFixed(2)}
                    </Button>
                    <Button
                      variant={locked ? "ghost" : "outline"}
                      size="sm"
                      onClick={() => handleWithdraw(stakeItem.id)}
                      disabled={locked}
                      className="flex-1 h-10"
                    >
                      <ArrowUpRight className="w-4 h-4 mr-1.5" />
                      Withdraw All
                    </Button>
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
                <div className="p-2 rounded-lg bg-primary/10">
                  <Info className="w-4 h-4 text-primary" />
                </div>
                <span className="font-semibold">How It Works</span>
              </div>
              {showHowItWorks ? (
                <ChevronUp className="w-5 h-5 text-muted-foreground" />
              ) : (
                <ChevronRight className="w-5 h-5 text-muted-foreground" />
              )}
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-3 p-4 rounded-2xl bg-muted/30 border border-border space-y-3">
              {[
                { step: "1", text: "Stake funds → 20% platform fee → 80% goes to pool" },
                { step: "2", text: "Platform earns from trading, games & services" },
                { step: "3", text: "30% of all fees → distributed to stakers" },
                { step: "4", text: "Earn based on your hash power share" },
                { step: "5", text: "20% commission on earnings • 24h min lock" },
              ].map((item) => (
                <div key={item.step} className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-primary/20 text-primary text-xs font-bold flex items-center justify-center flex-shrink-0">
                    {item.step}
                  </div>
                  <p className="text-sm text-muted-foreground pt-0.5">{item.text}</p>
                </div>
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* Disclaimer */}
        <p className="text-xs text-center text-muted-foreground px-4">
          Earnings depend on platform activity. Estimates based on current pool. Returns may vary.
        </p>
      </div>
    </div>
  );
};
