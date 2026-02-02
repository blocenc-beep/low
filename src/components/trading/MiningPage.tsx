import { useState, useMemo } from "react";
import { 
  ArrowLeft, Wallet, TrendingUp, Users, Lock, 
  Unlock, DollarSign, Info, Cpu, Layers, Gift,
  ChevronDown, ChevronUp, Zap, ArrowUpRight, 
  Timer, Activity, BarChart3, CircleDollarSign,
  Shield, Clock, Percent, RefreshCw, Server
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
import { Progress } from "@/components/ui/progress";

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
    revenueBySource,
    stake,
    withdrawStake,
    claimEarnings,
    refresh,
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
  const totalPaidOut = poolStats?.total_paid_out || 0;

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

  // Calculate revenue breakdown for transparency
  const totalRevenueGenerated = Object.values(revenueBySource).reduce((sum, r) => sum + r.poolAllocation, 0);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
          <span className="text-sm text-muted-foreground">Loading pool data...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Professional Header */}
      <div className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="flex items-center justify-between px-4 py-3">
          <button 
            onClick={onBack} 
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-semibold">Mining Pool</span>
          </button>
          <div className="flex items-center gap-3">
            <button onClick={() => refresh()} className="p-2 rounded-full hover:bg-muted transition-colors">
              <RefreshCw className="w-4 h-4 text-muted-foreground" />
            </button>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card border border-border">
              <Wallet className="w-4 h-4 text-primary" />
              <span className="font-semibold text-sm">${formatNumber(balance)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 py-4 space-y-4">
        
        {/* Pool Statistics Grid - Clean Professional Style */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-4 rounded-xl bg-card border border-border">
            <div className="flex items-center gap-2 mb-2">
              <Server className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground uppercase tracking-wide">Global Hashrate</span>
            </div>
            <p className="text-xl font-bold">{formatHashRate(globalHashRate)}</p>
          </div>
          <div className="p-4 rounded-xl bg-card border border-border">
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground uppercase tracking-wide">Active Miners</span>
            </div>
            <p className="text-xl font-bold">{stakerCount}</p>
          </div>
          <div className="p-4 rounded-xl bg-card border border-border">
            <div className="flex items-center gap-2 mb-2">
              <Layers className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground uppercase tracking-wide">Total Staked</span>
            </div>
            <p className="text-xl font-bold">${formatNumber(totalInvested)}</p>
          </div>
          <div className="p-4 rounded-xl bg-card border border-border">
            <div className="flex items-center gap-2 mb-2">
              <CircleDollarSign className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground uppercase tracking-wide">Pool Balance</span>
            </div>
            <p className="text-xl font-bold text-primary">${formatNumber(poolBalance)}</p>
          </div>
        </div>

        {/* Revenue Breakdown - Hash Mining Terminal Style */}
        {pendingDistribution > 0 && (
          <div className="relative overflow-hidden rounded-xl bg-black/90 border border-emerald-500/30 shadow-[0_0_30px_rgba(16,185,129,0.15)]">
            {/* Scanning line animation */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent animate-[scan_3s_linear_infinite]" 
                   style={{ animation: 'scan 3s linear infinite' }} />
            </div>
            
            {/* Matrix-style hash background */}
            <div className="absolute inset-0 opacity-[0.03] font-mono text-[8px] text-emerald-400 overflow-hidden select-none pointer-events-none leading-tight">
              {Array(8).fill(0).map((_, i) => (
                <div key={i} className="whitespace-nowrap">
                  {Array(20).fill(0).map((_, j) => (
                    <span key={j} className="inline-block w-16">
                      {Math.random().toString(16).slice(2, 10)}
                    </span>
                  ))}
                </div>
              ))}
            </div>
            
            <div className="relative p-4">
              {/* Terminal Header */}
              <div className="flex items-center gap-2 mb-3 pb-2 border-b border-emerald-500/20">
                <div className="flex gap-1">
                  <div className="w-2 h-2 rounded-full bg-red-500/80" />
                  <div className="w-2 h-2 rounded-full bg-yellow-500/80" />
                  <div className="w-2 h-2 rounded-full bg-emerald-500/80" />
                </div>
                <span className="font-mono text-[10px] text-emerald-400/70 uppercase tracking-widest">
                  mining_pool.exe
                </span>
                <div className="ml-auto flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-mono text-[9px] text-emerald-400/60">LIVE</span>
                </div>
              </div>
              
              {/* Main Content */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
                      <BarChart3 className="w-5 h-5 text-emerald-400" />
                    </div>
                    <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 animate-ping opacity-75" />
                    <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-400" />
                  </div>
                  <div>
                    <p className="font-mono text-xs text-emerald-400/70 uppercase tracking-wider">Pending Distribution</p>
                    <p className="font-mono text-sm text-muted-foreground mt-0.5">
                      <span className="text-emerald-400/50">$</span> Awaiting next block...
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono text-2xl font-bold text-emerald-400 tracking-tight">
                    <span className="text-emerald-400/50 text-lg">$</span>
                    {formatNumber(pendingDistribution)}
                  </p>
                  <div className="flex items-center gap-1 justify-end mt-1">
                    <div className="w-1 h-1 rounded-full bg-emerald-400/60" />
                    <span className="font-mono text-[9px] text-emerald-400/50 uppercase">Revenue Pool</span>
                  </div>
                </div>
              </div>
              
              {/* Hash Animation Row */}
              <div className="mt-3 p-2 rounded-lg bg-emerald-950/50 border border-emerald-500/10">
                <div className="flex items-center gap-2 overflow-hidden">
                  <span className="text-emerald-500/60 text-[10px] font-mono shrink-0">BLOCK:</span>
                  <div className="overflow-hidden">
                    <p className="font-mono text-[10px] text-emerald-400/40 whitespace-nowrap animate-[marquee_20s_linear_infinite]"
                       style={{ animation: 'marquee 20s linear infinite' }}>
                      0x{Date.now().toString(16)}a1b2c3d4e5f6...mining...{Math.random().toString(16).slice(2,18)}...pending...
                    </p>
                  </div>
                </div>
              </div>
              
              {/* Info text */}
              <p className="font-mono text-[10px] text-emerald-400/40 mt-3 flex items-center gap-1">
                <span className="text-emerald-400/60">›</span>
                Trading fees, games & services → distributed to active miners
              </p>
            </div>
          </div>
        )}

        {/* Your Position - Only show if user has stakes */}
        {userId && totalStaked > 0 && (
          <div className="p-4 rounded-xl bg-card border border-border">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">Your Mining Position</h3>
              <span className="text-xs px-2 py-1 rounded-full bg-primary/10 text-primary font-medium">
                {userSharePercent.toFixed(2)}% share
              </span>
            </div>
            
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <p className="text-lg font-bold">${formatNumber(totalStaked)}</p>
                <p className="text-[10px] text-muted-foreground uppercase">Staked</p>
              </div>
              <div className="text-center p-3 rounded-lg bg-muted/50">
                <p className="text-lg font-bold">{formatHashRate(totalHashRate)}</p>
                <p className="text-[10px] text-muted-foreground uppercase">Hashrate</p>
              </div>
              <div className="text-center p-3 rounded-lg bg-primary/10">
                <p className="text-lg font-bold text-primary">+${totalEarnings.toFixed(2)}</p>
                <p className="text-[10px] text-primary/70 uppercase">Earned</p>
              </div>
            </div>

            {/* Pool Share Visualization */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Your share of the pool</span>
                <span className="font-medium">{userSharePercent.toFixed(2)}%</span>
              </div>
              <Progress value={Math.min(userSharePercent, 100)} className="h-2" />
            </div>
          </div>
        )}

        {/* Stake Card - Clean Professional Design */}
        <div className="p-4 rounded-xl bg-card border border-border">
          <div className="flex items-center gap-2 mb-4">
            <div className="p-2 rounded-lg bg-primary/10">
              <Zap className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h3 className="font-semibold">Start Mining</h3>
              <p className="text-xs text-muted-foreground">Stake to earn from platform revenue</p>
            </div>
          </div>
          
          {/* Amount Input */}
          <div className="relative mb-3">
            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-semibold text-muted-foreground">$</div>
            <Input
              type="number"
              value={amount}
              onChange={(e) => handleAmountChange(parseInt(e.target.value) || MIN_AMOUNT)}
              min={MIN_AMOUNT}
              max={MAX_AMOUNT}
              className="h-14 text-2xl font-bold pl-9 pr-16 bg-muted/30 border-border rounded-xl [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <button 
              onClick={() => setAmount(Math.min(balance, MAX_AMOUNT))}
              className="absolute right-3 top-1/2 -translate-y-1/2 px-2.5 py-1 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 rounded-md transition-colors"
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
          <div className="flex gap-2 mb-4">
            {[100, 250, 500, 1000].map((preset) => (
              <button
                key={preset}
                onClick={() => setAmount(preset)}
                className={cn(
                  "flex-1 py-2 rounded-lg text-sm font-medium transition-all",
                  amount === preset 
                    ? "bg-primary text-primary-foreground" 
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                )}
              >
                ${preset}
              </button>
            ))}
          </div>

          {/* Summary Table */}
          <div className="rounded-lg border border-border overflow-hidden mb-4">
            <div className="flex justify-between p-3 bg-muted/30">
              <span className="text-sm text-muted-foreground">Stake Amount</span>
              <span className="font-semibold">${amount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between p-3 border-t border-border">
              <span className="text-sm text-muted-foreground">Platform Fee (20%)</span>
              <span className="font-medium text-destructive">-${platformFee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between p-3 border-t border-border bg-muted/30">
              <span className="text-sm text-muted-foreground">Net Stake</span>
              <span className="font-bold text-primary">${stakingAmount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between p-3 border-t border-border">
              <span className="text-sm text-muted-foreground flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" />
                Hash Power
              </span>
              <span className="font-bold">{formatHashRate(profitCalculation.hashRate)}</span>
            </div>
          </div>

          {/* Estimated Earnings */}
          <div className="grid grid-cols-3 gap-2 mb-4">
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <p className="text-xs text-muted-foreground mb-1">Daily Est.</p>
              <p className="text-sm font-bold">${profitCalculation.dailyNet.toFixed(4)}</p>
            </div>
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <p className="text-xs text-muted-foreground mb-1">Weekly Est.</p>
              <p className="text-sm font-bold">${profitCalculation.weeklyNet.toFixed(2)}</p>
            </div>
            <div className="p-3 rounded-lg bg-muted/50 text-center">
              <p className="text-xs text-muted-foreground mb-1">Monthly Est.</p>
              <p className="text-sm font-bold">${profitCalculation.monthlyNet.toFixed(2)}</p>
            </div>
          </div>

          {/* Info Tags */}
          <div className="flex items-center justify-center gap-2 mb-4 flex-wrap">
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted text-xs text-muted-foreground">
              <Clock className="w-3 h-3" />
              <span>24h Lock</span>
            </div>
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted text-xs text-muted-foreground">
              <Percent className="w-3 h-3" />
              <span>20% Commission</span>
            </div>
            <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-muted text-xs text-muted-foreground">
              <Shield className="w-3 h-3" />
              <span>Secure</span>
            </div>
          </div>

          {/* Stake Button */}
          <Button 
            onClick={handleStake}
            disabled={isStaking || !userId || balance < amount}
            className="w-full h-12 font-semibold text-sm rounded-xl"
            size="lg"
          >
            {isStaking ? (
              <span className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                Processing...
              </span>
            ) : !userId ? (
              <span className="flex items-center gap-2">
                <Lock className="w-4 h-4" />
                Login to Mine
              </span>
            ) : balance < amount ? (
              'Insufficient Balance'
            ) : (
              <span className="flex items-center gap-2">
                <Zap className="w-4 h-4" />
                Start Mining - ${amount}
              </span>
            )}
          </Button>
        </div>

        {/* Active Stakes */}
        {activeStakes.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Active Stakes</h3>
              <span className="text-xs text-muted-foreground">{activeStakes.length} active</span>
            </div>
            
            {activeStakes.map((stakeItem) => {
              const locked = isLocked(stakeItem.lock_until);
              const lockRemaining = formatLockTimeRemaining(stakeItem.lock_until);
              
              return (
                <div 
                  key={stakeItem.id} 
                  className="p-4 rounded-xl bg-card border border-border"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-10 h-10 rounded-lg flex items-center justify-center",
                        locked ? "bg-amber-500/10" : "bg-primary/10"
                      )}>
                        <Cpu className={cn("w-5 h-5", locked ? "text-amber-500" : "text-primary")} />
                      </div>
                      <div>
                        <p className="font-bold">${stakeItem.amount.toFixed(2)}</p>
                        <p className="text-xs text-muted-foreground">{formatHashRate(stakeItem.hash_rate)}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-primary">+${stakeItem.amount_paid.toFixed(2)}</p>
                      <p className="text-xs text-muted-foreground">earned</p>
                    </div>
                  </div>
                  
                  {/* Status */}
                  <div className={cn(
                    "flex items-center gap-2 mb-3 px-3 py-2 rounded-lg text-xs font-medium",
                    locked 
                      ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" 
                      : "bg-primary/10 text-primary"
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
                      className="flex-1 h-10 rounded-lg"
                    >
                      <Gift className="w-4 h-4 mr-1.5" />
                      Claim ${stakeItem.amount_paid.toFixed(2)}
                    </Button>
                    <Button
                      variant={locked ? "ghost" : "outline"}
                      size="sm"
                      onClick={() => handleWithdraw(stakeItem.id)}
                      disabled={locked}
                      className="flex-1 h-10 rounded-lg"
                    >
                      <ArrowUpRight className="w-4 h-4 mr-1.5" />
                      Withdraw
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* How It Works */}
        <Collapsible open={showHowItWorks} onOpenChange={setShowHowItWorks}>
          <CollapsibleTrigger asChild>
            <button className="w-full flex items-center justify-between p-4 rounded-xl bg-card border border-border hover:bg-muted/30 transition-colors">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-muted-foreground" />
                <span className="font-medium text-sm">How Mining Works</span>
              </div>
              {showHowItWorks ? (
                <ChevronUp className="w-4 h-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              )}
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-2 p-4 rounded-xl bg-muted/30 border border-border space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">1</div>
                <div>
                  <p className="text-sm font-medium">Stake Your Funds</p>
                  <p className="text-xs text-muted-foreground">20% platform fee, 80% goes to mining pool</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">2</div>
                <div>
                  <p className="text-sm font-medium">Platform Generates Revenue</p>
                  <p className="text-xs text-muted-foreground">From trading fees, games, lottery & services</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">3</div>
                <div>
                  <p className="text-sm font-medium">Revenue Distribution</p>
                  <p className="text-xs text-muted-foreground">30% of platform revenue → distributed to miners</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0">4</div>
                <div>
                  <p className="text-sm font-medium">Earn Based on Hash Power</p>
                  <p className="text-xs text-muted-foreground">Your share = Your hashrate ÷ Global hashrate</p>
                </div>
              </div>
              <div className="mt-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  <strong>Note:</strong> 24h minimum lock period. 20% commission on earnings. Returns depend on platform activity.
                </p>
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* Pool Stats Summary */}
        <div className="p-4 rounded-xl bg-muted/30 border border-border">
          <h4 className="text-sm font-medium mb-3">Pool Statistics</h4>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Paid Out</span>
              <span className="font-medium">${formatNumber(totalPaidOut)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Active Miners</span>
              <span className="font-medium">{stakerCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pool Revenue (30%)</span>
              <span className="font-medium">${formatNumber(totalRevenueGenerated)}</span>
            </div>
          </div>
        </div>

        {/* Disclaimer */}
        <p className="text-[10px] text-center text-muted-foreground/70 px-4">
          Mining earnings are variable and depend on platform activity. Past performance does not guarantee future results.
        </p>
      </div>
    </div>
  );
};
