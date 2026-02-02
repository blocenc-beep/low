import { useState, useMemo } from "react";
import { 
  ArrowLeft, Wallet, TrendingUp, Users, Lock, 
  Unlock, DollarSign, Shield, Info,
  ChevronDown, ChevronUp, Zap, 
  BarChart3, ArrowUpRight, Timer,
  Cpu, Server, Activity, Calculator,
  Power, HardDrive, Gauge, Pickaxe, Clock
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

interface MiningPageProps {
  onBack: () => void;
  userId: string | null;
  balance: number;
  onBalanceChange?: (newBalance: number) => void;
}

// Revenue source labels
const REVENUE_SOURCE_LABELS: Record<string, { label: string; icon: string; color: string }> = {
  trading: { label: 'Trading Fees', icon: '📈', color: 'text-blue-400' },
  card_war: { label: 'Card War', icon: '🃏', color: 'text-purple-400' },
  coin_flip: { label: 'Coin Flip', icon: '🪙', color: 'text-yellow-400' },
  lottery: { label: 'Lottery', icon: '🎰', color: 'text-pink-400' },
  spread: { label: 'Market Making', icon: '💹', color: 'text-green-400' },
  staking_fee: { label: 'Staking Fees', icon: '💰', color: 'text-primary' },
  staking_commission: { label: 'Commission', icon: '🏦', color: 'text-cyan-400' },
};

export const MiningPage = ({ onBack, userId, balance, onBalanceChange }: MiningPageProps) => {
  const [amount, setAmount] = useState(100);
  const [showTransparency, setShowTransparency] = useState(false);
  const [showMyStakes, setShowMyStakes] = useState(true);
  const [showCalculator, setShowCalculator] = useState(true);

  const {
    activeStakes,
    poolStats,
    revenueBySource,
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
  const PLATFORM_FEE = 0.20; // 20% platform fee on investment
  const POOL_COMMISSION = 0.20; // 20% commission on earnings

  // Real calculations based on actual pool data
  const stakingAmount = amount * (1 - PLATFORM_FEE);
  const platformFee = amount * PLATFORM_FEE;
  const estimatedHashRate = getHashRateForAmount(stakingAmount);
  
  const globalHashRate = poolStats?.global_hash_rate || 0;
  const pendingDistribution = poolStats?.pending_distribution || 0;
  const poolBalance = poolStats?.pool_balance || 0;
  const totalPaidOut = poolStats?.total_paid_out || 0;
  const totalInvested = poolStats?.total_invested || 0;

  // Calculate user's current share of pool
  const userSharePercent = globalHashRate > 0 
    ? (totalHashRate / globalHashRate) * 100 
    : 0;

  // Profit Calculator - Based on real pool data
  const profitCalculation = useMemo(() => {
    const newGlobalHashRate = globalHashRate + estimatedHashRate;
    const userShare = newGlobalHashRate > 0 ? estimatedHashRate / newGlobalHashRate : 0;
    
    // Calculate based on actual pending distribution
    const dailyPoolIncome = pendingDistribution > 0 ? pendingDistribution : poolBalance * 0.01; // Estimate 1% if no pending
    const userDailyGross = dailyPoolIncome * userShare;
    const userDailyNet = userDailyGross * (1 - POOL_COMMISSION); // After 20% commission
    
    // Calculate ROI
    const dailyROI = stakingAmount > 0 ? (userDailyNet / stakingAmount) * 100 : 0;
    const weeklyNet = userDailyNet * 7;
    const monthlyNet = userDailyNet * 30;
    const yearlyNet = userDailyNet * 365;
    
    // Break-even calculation
    const daysToBreakeven = userDailyNet > 0 ? platformFee / userDailyNet : Infinity;
    
    return {
      userShare: userShare * 100,
      dailyGross: userDailyGross,
      dailyNet: userDailyNet,
      dailyROI,
      weeklyNet,
      monthlyNet,
      yearlyNet,
      daysToBreakeven: Math.ceil(daysToBreakeven),
      hashRate: estimatedHashRate,
    };
  }, [amount, stakingAmount, platformFee, globalHashRate, estimatedHashRate, pendingDistribution, poolBalance]);

  const handleAmountChange = (value: number) => {
    const clampedValue = Math.max(MIN_AMOUNT, Math.min(MAX_AMOUNT, value));
    setAmount(clampedValue);
  };

  const handleStake = async () => {
    const success = await stake(amount, balance, onBalanceChange);
    if (success) {
      setAmount(100);
    }
  };

  const handleWithdraw = async (investmentId: string) => {
    await withdrawStake(investmentId, (newBal) => {
      onBalanceChange?.(newBal);
    });
  };

  const handleClaimEarnings = async (investmentId: string, earnings: number) => {
    await claimEarnings(investmentId, () => {
      onBalanceChange?.(balance + earnings);
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <Cpu className="w-16 h-16 text-primary animate-pulse" />
          </div>
          <div className="font-mono text-primary text-sm">Loading Mining Pool...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-24">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={onBack} className="flex items-center gap-3 text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-5 h-5" />
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded bg-primary/20 flex items-center justify-center border border-primary/30">
                <Pickaxe className="w-4 h-4 text-primary" />
              </div>
              <div>
                <span className="font-mono font-bold text-foreground text-sm">STAKING POOL</span>
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                  <span className="text-[10px] text-green-500 font-mono">LIVE</span>
                </div>
              </div>
            </div>
          </button>
          <div className="flex items-center gap-2 bg-card px-3 py-2 rounded border border-border">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="font-mono font-bold">${balance.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-4 space-y-4">
        {/* Pool Overview - Real Stats */}
        <div className="rounded-xl bg-gradient-to-br from-primary/20 via-primary/10 to-transparent border border-primary/30 p-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Server className="w-5 h-5 text-primary" />
              <span className="font-mono font-bold">POOL STATS</span>
            </div>
            <div className="px-2 py-1 rounded bg-green-500/20 border border-green-500/30">
              <span className="text-xs font-mono text-green-400">{stakerCount} STAKERS</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-card/50 rounded-lg p-3 border border-border">
              <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                <Gauge className="w-3.5 h-3.5" />
                <span className="text-[10px] font-mono">TOTAL HASH POWER</span>
              </div>
              <div className="text-xl font-mono font-bold text-primary">
                {formatHashRate(globalHashRate)}
              </div>
            </div>
            <div className="bg-card/50 rounded-lg p-3 border border-border">
              <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                <DollarSign className="w-3.5 h-3.5" />
                <span className="text-[10px] font-mono">POOL BALANCE</span>
              </div>
              <div className="text-xl font-mono font-bold text-green-500">
                ${poolBalance.toFixed(2)}
              </div>
            </div>
            <div className="bg-card/50 rounded-lg p-3 border border-border">
              <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                <TrendingUp className="w-3.5 h-3.5" />
                <span className="text-[10px] font-mono">TOTAL INVESTED</span>
              </div>
              <div className="text-xl font-mono font-bold">
                ${totalInvested.toFixed(2)}
              </div>
            </div>
            <div className="bg-card/50 rounded-lg p-3 border border-border">
              <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
                <Activity className="w-3.5 h-3.5" />
                <span className="text-[10px] font-mono">PENDING REWARDS</span>
              </div>
              <div className="text-xl font-mono font-bold text-amber-500">
                ${pendingDistribution.toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        {/* Your Stats (if logged in and has stakes) */}
        {userId && totalStaked > 0 && (
          <div className="rounded-lg bg-green-500/10 border border-green-500/30 p-4">
            <div className="flex items-center gap-2 mb-3">
              <Cpu className="w-4 h-4 text-green-500" />
              <span className="text-xs font-mono text-green-400">YOUR MINING STATUS</span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="text-center">
                <div className="text-2xl font-mono font-bold text-green-500">${totalStaked.toFixed(2)}</div>
                <div className="text-[10px] font-mono text-muted-foreground">STAKED</div>
              </div>
              <div className="text-center border-x border-green-500/20">
                <div className="text-2xl font-mono font-bold text-primary">{formatHashRate(totalHashRate)}</div>
                <div className="text-[10px] font-mono text-muted-foreground">HASH POWER</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-mono font-bold text-amber-500">${totalEarnings.toFixed(4)}</div>
                <div className="text-[10px] font-mono text-muted-foreground">EARNED</div>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-green-500/20">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-muted-foreground">Your Pool Share:</span>
                <span className="text-green-400 font-bold">{userSharePercent.toFixed(4)}%</span>
              </div>
            </div>
          </div>
        )}

        {/* Profit Calculator */}
        <Collapsible open={showCalculator} onOpenChange={setShowCalculator}>
          <div className="rounded-xl bg-gradient-to-br from-amber-500/10 to-transparent border border-amber-500/30 overflow-hidden">
            <CollapsibleTrigger asChild>
              <button className="w-full p-4 flex items-center justify-between hover:bg-amber-500/5 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-amber-500/20 flex items-center justify-center border border-amber-500/30">
                    <Calculator className="w-5 h-5 text-amber-500" />
                  </div>
                  <div className="text-left">
                    <div className="font-mono font-bold">PROFIT CALCULATOR</div>
                    <div className="text-[10px] font-mono text-muted-foreground">SEE YOUR EXPECTED RETURNS</div>
                  </div>
                </div>
                {showCalculator ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="px-4 pb-4 space-y-4">
                {/* Amount Input */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-muted-foreground">INVESTMENT AMOUNT</span>
                    <button 
                      onClick={() => setAmount(Math.min(balance, MAX_AMOUNT))}
                      className="text-primary text-xs font-mono hover:underline"
                    >
                      MAX: ${Math.min(balance, MAX_AMOUNT).toFixed(0)}
                    </button>
                  </div>
                  
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-mono font-bold text-primary">$</span>
                    <Input
                      type="number"
                      value={amount}
                      onChange={(e) => handleAmountChange(parseInt(e.target.value) || MIN_AMOUNT)}
                      min={MIN_AMOUNT}
                      max={MAX_AMOUNT}
                      className="h-14 text-center text-2xl font-mono font-bold pl-12 pr-4 bg-card border-border text-foreground [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                  </div>
                  
                  <Slider
                    value={[amount]}
                    onValueChange={(values) => handleAmountChange(values[0])}
                    min={MIN_AMOUNT}
                    max={MAX_AMOUNT}
                    step={10}
                    className="w-full"
                  />
                  
                  <div className="flex justify-between gap-2">
                    {[100, 500, 1000, 2500].map((preset) => (
                      <button
                        key={preset}
                        onClick={() => setAmount(preset)}
                        className={cn(
                          "flex-1 px-2 py-2 rounded text-xs font-mono transition-all border",
                          amount === preset 
                            ? "bg-primary text-primary-foreground border-primary font-bold" 
                            : "bg-card text-muted-foreground border-border hover:border-primary/50"
                        )}
                      >
                        ${preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Fee Breakdown */}
                <div className="bg-card rounded-lg border border-border p-3 space-y-2 font-mono text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Investment</span>
                    <span>${amount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Platform Fee (20%)</span>
                    <span className="text-red-400">-${platformFee.toFixed(2)}</span>
                  </div>
                  <div className="border-t border-border pt-2 flex justify-between">
                    <span className="text-foreground font-bold">Net Staking Amount</span>
                    <span className="text-primary font-bold">${stakingAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Hash Power</span>
                    <span className="text-cyan-400">{formatHashRate(profitCalculation.hashRate)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Your Pool Share</span>
                    <span className="text-amber-400">{profitCalculation.userShare.toFixed(4)}%</span>
                  </div>
                </div>

                {/* Profit Estimates */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 mb-2">
                    <TrendingUp className="w-4 h-4 text-green-500" />
                    <span className="font-mono text-sm font-bold text-green-500">ESTIMATED EARNINGS</span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-green-500/10 rounded-lg p-3 border border-green-500/20">
                      <div className="text-[10px] font-mono text-muted-foreground mb-1">DAILY</div>
                      <div className="text-lg font-mono font-bold text-green-500">
                        ${profitCalculation.dailyNet.toFixed(4)}
                      </div>
                      <div className="text-[10px] font-mono text-green-400">
                        {profitCalculation.dailyROI.toFixed(2)}% ROI
                      </div>
                    </div>
                    <div className="bg-green-500/10 rounded-lg p-3 border border-green-500/20">
                      <div className="text-[10px] font-mono text-muted-foreground mb-1">WEEKLY</div>
                      <div className="text-lg font-mono font-bold text-green-500">
                        ${profitCalculation.weeklyNet.toFixed(2)}
                      </div>
                      <div className="text-[10px] font-mono text-green-400">7 days</div>
                    </div>
                    <div className="bg-green-500/10 rounded-lg p-3 border border-green-500/20">
                      <div className="text-[10px] font-mono text-muted-foreground mb-1">MONTHLY</div>
                      <div className="text-lg font-mono font-bold text-green-500">
                        ${profitCalculation.monthlyNet.toFixed(2)}
                      </div>
                      <div className="text-[10px] font-mono text-green-400">30 days</div>
                    </div>
                    <div className="bg-green-500/10 rounded-lg p-3 border border-green-500/20">
                      <div className="text-[10px] font-mono text-muted-foreground mb-1">YEARLY</div>
                      <div className="text-lg font-mono font-bold text-green-500">
                        ${profitCalculation.yearlyNet.toFixed(2)}
                      </div>
                      <div className="text-[10px] font-mono text-green-400">365 days</div>
                    </div>
                  </div>

                  {/* Break-even info */}
                  <div className="bg-amber-500/10 rounded-lg p-3 border border-amber-500/20 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-500" />
                      <span className="text-xs font-mono text-muted-foreground">BREAK-EVEN (fee recovery)</span>
                    </div>
                    <span className="font-mono font-bold text-amber-500">
                      {profitCalculation.daysToBreakeven === Infinity ? 'N/A' : `~${profitCalculation.daysToBreakeven} days`}
                    </span>
                  </div>

                  <div className="bg-blue-500/10 rounded-lg p-2 border border-blue-500/20">
                    <div className="flex items-start gap-2">
                      <Info className="w-3.5 h-3.5 text-blue-400 mt-0.5 shrink-0" />
                      <p className="text-[10px] font-mono text-muted-foreground">
                        Earnings depend on platform activity. Estimates based on current pool distribution. 
                        Actual returns may vary. 20% commission applies on all earnings.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Info Cards */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-primary/10 rounded-lg p-3 border border-primary/20">
                    <div className="flex items-center gap-1.5 mb-1">
                      <TrendingUp className="w-3.5 h-3.5 text-primary" />
                      <span className="text-[10px] font-mono text-muted-foreground">EST. DAILY ROI</span>
                    </div>
                    <div className="text-lg font-mono font-bold text-primary">
                      {profitCalculation.dailyROI.toFixed(2)}%
                    </div>
                  </div>
                  <div className="bg-amber-500/10 rounded-lg p-3 border border-amber-500/20">
                    <div className="flex items-center gap-1.5 mb-1">
                      <Timer className="w-3.5 h-3.5 text-amber-500" />
                      <span className="text-[10px] font-mono text-muted-foreground">LOCK PERIOD</span>
                    </div>
                    <div className="text-lg font-mono font-bold text-amber-500">24 HRS</div>
                  </div>
                </div>

                {/* Deploy Button */}
                <Button 
                  onClick={handleStake}
                  disabled={isStaking || !userId || balance < amount}
                  className="w-full h-12 font-mono font-bold bg-primary hover:bg-primary/90"
                >
                  {isStaking ? (
                    <span className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                      STAKING...
                    </span>
                  ) : !userId ? (
                    <span className="flex items-center gap-2">
                      <Lock className="w-4 h-4" />
                      LOGIN TO STAKE
                    </span>
                  ) : balance < amount ? (
                    'INSUFFICIENT BALANCE'
                  ) : (
                    <span className="flex items-center gap-2">
                      <Zap className="w-4 h-4" />
                      STAKE ${amount}
                    </span>
                  )}
                </Button>

                <p className="text-center text-[10px] font-mono text-muted-foreground">
                  30% of platform fees go to staking pool rewards
                </p>
              </div>
            </CollapsibleContent>
          </div>
        </Collapsible>

        {/* Active Stakes */}
        {activeStakes.length > 0 && (
          <Collapsible open={showMyStakes} onOpenChange={setShowMyStakes}>
            <div className="rounded-xl bg-card border border-border overflow-hidden">
              <CollapsibleTrigger asChild>
                <button className="w-full p-4 flex items-center justify-between hover:bg-accent/50 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/30">
                      <Server className="w-5 h-5 text-primary" />
                    </div>
                    <div className="text-left">
                      <div className="font-mono font-bold">MY STAKES</div>
                      <div className="text-[10px] font-mono text-muted-foreground">{activeStakes.length} ACTIVE</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="font-mono font-bold text-primary">${totalStaked.toFixed(2)}</div>
                      <div className="text-[10px] font-mono text-muted-foreground">TOTAL</div>
                    </div>
                    {showMyStakes ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
                  </div>
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="px-4 pb-4 space-y-3">
                  {activeStakes.map((stakeItem) => {
                    const locked = isLocked(stakeItem.lock_until);
                    const lockRemaining = formatLockTimeRemaining(stakeItem.lock_until);
                    
                    return (
                      <div 
                        key={stakeItem.id} 
                        className="rounded-lg bg-accent/30 border border-border p-4"
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded bg-cyan-500/20 flex items-center justify-center border border-cyan-500/30">
                              <Cpu className="w-4 h-4 text-cyan-400" />
                            </div>
                            <div>
                              <div className="font-mono font-bold">${stakeItem.amount.toFixed(2)}</div>
                              <div className="text-[10px] font-mono text-muted-foreground">{formatHashRate(stakeItem.hash_rate)}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-green-400 font-mono font-bold">+${stakeItem.amount_paid.toFixed(4)}</div>
                            <div className="text-[10px] font-mono text-muted-foreground">EARNED</div>
                          </div>
                        </div>
                        
                        <div className={cn(
                          "flex items-center gap-2 mb-3 px-2 py-1.5 rounded text-xs font-mono",
                          locked ? "bg-amber-500/10 text-amber-400 border border-amber-500/20" : "bg-green-500/10 text-green-400 border border-green-500/20"
                        )}>
                          {locked ? (
                            <>
                              <Lock className="w-3 h-3" />
                              <span>LOCKED • {lockRemaining}</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="w-3 h-3" />
                              <span>UNLOCKED • READY TO WITHDRAW</span>
                            </>
                          )}
                        </div>

                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleClaimEarnings(stakeItem.id, stakeItem.amount_paid)}
                            disabled={stakeItem.amount_paid < 0.01}
                            className="flex-1 h-9 font-mono text-xs bg-transparent border-primary/30 text-primary hover:bg-primary/10"
                          >
                            <DollarSign className="w-3.5 h-3.5 mr-1" />
                            CLAIM ${stakeItem.amount_paid.toFixed(2)}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleWithdraw(stakeItem.id)}
                            disabled={locked}
                            className={cn(
                              "flex-1 h-9 font-mono text-xs bg-transparent",
                              locked ? "border-muted text-muted-foreground" : "border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10"
                            )}
                          >
                            <ArrowUpRight className="w-3.5 h-3.5 mr-1" />
                            WITHDRAW ALL
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CollapsibleContent>
            </div>
          </Collapsible>
        )}

        {/* Pool Transparency */}
        <Collapsible open={showTransparency} onOpenChange={setShowTransparency}>
          <div className="rounded-xl bg-card border border-border overflow-hidden">
            <CollapsibleTrigger asChild>
              <button className="w-full p-4 flex items-center justify-between hover:bg-accent/50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-blue-500/20 flex items-center justify-center border border-blue-500/30">
                    <Shield className="w-5 h-5 text-blue-400" />
                  </div>
                  <div className="text-left">
                    <div className="font-mono font-bold">POOL TRANSPARENCY</div>
                    <div className="text-[10px] font-mono text-muted-foreground">HOW REWARDS WORK</div>
                  </div>
                </div>
                {showTransparency ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="px-4 pb-4 space-y-4">
                {/* How it works */}
                <div className="rounded-lg bg-blue-500/10 border border-blue-500/20 p-4">
                  <h4 className="font-mono font-bold text-sm flex items-center gap-2 mb-3">
                    <Info className="w-4 h-4 text-blue-400" />
                    HOW IT WORKS
                  </h4>
                  <div className="space-y-2 font-mono text-xs text-muted-foreground">
                    <div className="flex items-start gap-2">
                      <span className="text-primary mt-0.5">1.</span>
                      <span>You stake funds → 20% platform fee → 80% goes to pool</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-primary mt-0.5">2.</span>
                      <span>Platform collects fees from trading, games, etc.</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-primary mt-0.5">3.</span>
                      <span>30% of all platform fees → Mining Pool</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-primary mt-0.5">4.</span>
                      <span>Rewards distributed based on your hash power share</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-primary mt-0.5">5.</span>
                      <span>Platform keeps 20% commission on distributed earnings</span>
                    </div>
                  </div>
                </div>

                {/* Revenue Sources */}
                <div>
                  <h4 className="font-mono font-bold text-sm mb-3 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-primary" />
                    REVENUE SOURCES
                  </h4>
                  <div className="space-y-2">
                    {Object.entries(revenueBySource).length > 0 ? (
                      Object.entries(revenueBySource).map(([source, data]) => {
                        const sourceInfo = REVENUE_SOURCE_LABELS[source] || { label: source, icon: '💵', color: 'text-foreground' };
                        return (
                          <div 
                            key={source} 
                            className="flex items-center justify-between rounded-lg bg-accent/30 border border-border p-3"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-lg">{sourceInfo.icon}</span>
                              <span className="font-mono text-xs">{sourceInfo.label}</span>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-sm font-bold">${data.total.toFixed(2)}</div>
                              <div className="text-[10px] font-mono text-primary">+${data.poolAllocation.toFixed(2)} to pool</div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-center font-mono text-xs text-muted-foreground py-6 bg-accent/30 rounded-lg border border-border">
                        <BarChart3 className="w-8 h-8 mx-auto mb-2 text-muted" />
                        <p>No revenue data yet</p>
                        <p className="text-[10px] mt-1">Earnings appear as platform generates fees</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Pool Stats Summary */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-accent/30 border border-border p-3 text-center">
                    <div className="text-[10px] font-mono text-muted-foreground mb-1">TOTAL PAID OUT</div>
                    <div className="font-mono font-bold text-green-500">${totalPaidOut.toFixed(2)}</div>
                  </div>
                  <div className="rounded-lg bg-primary/10 border border-primary/20 p-3 text-center">
                    <div className="text-[10px] font-mono text-muted-foreground mb-1">PLATFORM REVENUE</div>
                    <div className="font-mono font-bold text-primary">${(poolStats?.total_platform_revenue || 0).toFixed(2)}</div>
                  </div>
                </div>
              </div>
            </CollapsibleContent>
          </div>
        </Collapsible>
      </div>
    </div>
  );
};
