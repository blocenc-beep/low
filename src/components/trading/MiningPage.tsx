import { useState } from "react";
import { 
  ArrowLeft, Wallet, TrendingUp, Users, Lock, 
  Unlock, DollarSign, Shield, Info,
  ChevronDown, ChevronUp, Coins, Zap, 
  BarChart3, ArrowUpRight, Sparkles, Timer,
  Gift, CircleDollarSign, Gem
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
  calculateEstimatedAPY 
} from "./mining/types";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface MiningPageProps {
  onBack: () => void;
  userId: string | null;
  balance: number;
  onBalanceChange?: (newBalance: number) => void;
}

// Revenue source display names
const REVENUE_SOURCE_LABELS: Record<string, { label: string; icon: string; color: string }> = {
  trading: { label: 'Trading Fees', icon: '📈', color: 'from-blue-500/20 to-blue-600/10' },
  card_war: { label: 'Card War', icon: '🃏', color: 'from-purple-500/20 to-purple-600/10' },
  coin_flip: { label: 'Coin Flip', icon: '🪙', color: 'from-amber-500/20 to-amber-600/10' },
  lottery: { label: 'Lottery', icon: '🎰', color: 'from-pink-500/20 to-pink-600/10' },
  spread: { label: 'Market Making', icon: '💹', color: 'from-emerald-500/20 to-emerald-600/10' },
  staking_fee: { label: 'Staking Fees', icon: '💰', color: 'from-primary/20 to-primary/10' },
  staking_commission: { label: 'Commission', icon: '🏦', color: 'from-cyan-500/20 to-cyan-600/10' },
};

export const MiningPage = ({ onBack, userId, balance, onBalanceChange }: MiningPageProps) => {
  const [amount, setAmount] = useState(100);
  const [showTransparency, setShowTransparency] = useState(false);
  const [showMyStakes, setShowMyStakes] = useState(true);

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
  const PLATFORM_FEE = 0.20; // 20%

  // Calculations
  const stakingAmount = amount * (1 - PLATFORM_FEE);
  const platformFee = amount * PLATFORM_FEE;
  const estimatedHashRate = stakingAmount * 100;
  
  // Estimated daily earnings based on pool activity
  const globalHashRate = poolStats?.global_hash_rate || 1;
  const pendingDistribution = poolStats?.pending_distribution || 0;
  const userSharePercent = globalHashRate > 0 
    ? (totalHashRate / globalHashRate) * 100 
    : 0;
  
  // APY estimates
  const apyEstimate = calculateEstimatedAPY(
    (pendingDistribution * 0.8 * (estimatedHashRate / (globalHashRate + estimatedHashRate))),
    stakingAmount
  );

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
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center animate-pulse">
              <Gem className="w-8 h-8 text-primary" />
            </div>
            <div className="absolute -inset-1 rounded-2xl bg-primary/20 blur-xl animate-pulse" />
          </div>
          <span className="text-muted-foreground font-medium">Loading staking pool...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-primary/5 pb-24">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/30">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={onBack} className="flex items-center gap-3 text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-5 h-5" />
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center shadow-lg shadow-primary/20">
                <Gem className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-foreground text-lg">Staking Pool</span>
            </div>
          </button>
          <div className="flex items-center gap-2 bg-gradient-to-r from-primary/15 to-primary/5 px-4 py-2 rounded-full border border-primary/20 shadow-sm">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="font-bold text-lg">${balance.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-6 space-y-6">
        {/* Hero Stats */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-card to-primary/5 border border-primary/20 p-5 shadow-xl shadow-primary/5">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-3xl" />
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-primary/5 rounded-full blur-2xl" />
          
          <div className="relative grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-muted-foreground text-xs">
                <CircleDollarSign className="w-3.5 h-3.5" />
                <span>Your Total Stake</span>
              </div>
              <div className="text-3xl font-bold bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
                ${totalStaked.toFixed(2)}
              </div>
              <div className="text-xs text-muted-foreground">{formatHashRate(totalHashRate)} power</div>
            </div>
            <div className="space-y-1 text-right">
              <div className="flex items-center gap-2 text-muted-foreground text-xs justify-end">
                <Gift className="w-3.5 h-3.5" />
                <span>Total Earnings</span>
              </div>
              <div className="text-3xl font-bold text-primary">
                ${totalEarnings.toFixed(2)}
              </div>
              <div className="text-xs text-primary/70">+{userSharePercent.toFixed(1)}% share</div>
            </div>
          </div>

          {/* Pool Stats Bar */}
          <div className="mt-5 pt-4 border-t border-border/30 grid grid-cols-3 gap-3">
            <div className="text-center">
              <div className="flex items-center justify-center gap-1.5 mb-1">
                <Users className="w-3.5 h-3.5 text-blue-400" />
                <span className="text-lg font-bold">{stakerCount}</span>
              </div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Stakers</div>
            </div>
            <div className="text-center border-x border-border/30">
              <div className="flex items-center justify-center gap-1.5 mb-1">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-lg font-bold">{formatHashRate(globalHashRate)}</span>
              </div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Pool Power</div>
            </div>
            <div className="text-center">
              <div className="flex items-center justify-center gap-1.5 mb-1">
                <TrendingUp className="w-3.5 h-3.5 text-primary" />
                <span className="text-lg font-bold">{apyEstimate.min.toFixed(1)}-{apyEstimate.max.toFixed(1)}%</span>
              </div>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Daily APY</div>
            </div>
          </div>
        </div>

        {/* Stake Card */}
        <div className="rounded-2xl bg-card border border-border/50 overflow-hidden shadow-lg">
          <div className="bg-gradient-to-r from-primary/10 to-transparent p-4 border-b border-border/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
                <Coins className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h3 className="font-bold text-lg">Stake USDT</h3>
                <p className="text-xs text-muted-foreground">Earn passive income from platform fees</p>
              </div>
            </div>
          </div>
          
          <div className="p-5 space-y-5">
            {/* Amount Input */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Amount</span>
                <button 
                  onClick={() => setAmount(Math.min(balance, MAX_AMOUNT))}
                  className="text-primary text-xs font-semibold hover:underline flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" />
                  Max: ${Math.min(balance, MAX_AMOUNT).toFixed(0)}
                </button>
              </div>
              
              <div className="relative">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <span className="text-lg font-bold text-primary">$</span>
                </div>
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => handleAmountChange(parseInt(e.target.value) || MIN_AMOUNT)}
                  min={MIN_AMOUNT}
                  max={MAX_AMOUNT}
                  className="h-16 text-center text-3xl font-bold pl-16 pr-4 bg-muted/30 border-border/50 rounded-xl [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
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
              
              <div className="flex justify-between text-xs text-muted-foreground">
                <span className="px-2 py-1 bg-muted/50 rounded-md">${MIN_AMOUNT}</span>
                <div className="flex gap-2">
                  {[100, 500, 1000].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => setAmount(preset)}
                      className={cn(
                        "px-3 py-1 rounded-md text-xs font-medium transition-all",
                        amount === preset 
                          ? "bg-primary text-primary-foreground" 
                          : "bg-muted/50 hover:bg-muted"
                      )}
                    >
                      ${preset}
                    </button>
                  ))}
                </div>
                <span className="px-2 py-1 bg-muted/50 rounded-md">${MAX_AMOUNT}</span>
              </div>
            </div>

            {/* Fee Breakdown */}
            <div className="rounded-xl bg-muted/20 border border-border/30 overflow-hidden">
              <div className="p-4 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">You pay</span>
                  <span className="font-bold text-lg">${amount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Platform fee (20%)</span>
                  <span className="text-destructive font-medium">-${platformFee.toFixed(2)}</span>
                </div>
              </div>
              <div className="bg-primary/5 border-t border-primary/20 p-4">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
                      <Gem className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <div className="font-semibold text-sm">Your Stake</div>
                      <div className="text-xs text-amber-500 font-medium">{formatHashRate(estimatedHashRate)} hash power</div>
                    </div>
                  </div>
                  <span className="text-2xl font-bold text-primary">${stakingAmount.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* APY & Lock Info */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp className="w-4 h-4 text-primary" />
                  <span className="text-xs text-muted-foreground">Est. Daily Return</span>
                </div>
                <div className="text-xl font-bold text-primary">
                  {apyEstimate.min.toFixed(1)}% - {apyEstimate.max.toFixed(1)}%
                </div>
                <div className="text-[10px] text-muted-foreground mt-1">Based on platform activity</div>
              </div>
              <div className="rounded-xl bg-gradient-to-br from-amber-500/10 to-amber-500/5 border border-amber-500/20 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Timer className="w-4 h-4 text-amber-500" />
                  <span className="text-xs text-muted-foreground">Lock Period</span>
                </div>
                <div className="text-xl font-bold text-amber-500">24 Hours</div>
                <div className="text-[10px] text-muted-foreground mt-1">Claim earnings anytime</div>
              </div>
            </div>

            {/* Stake Button */}
            <Button 
              onClick={handleStake}
              disabled={isStaking || !userId || balance < amount}
              className="w-full h-14 text-lg font-bold rounded-xl bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 shadow-lg shadow-primary/20 transition-all hover:shadow-xl hover:shadow-primary/30"
            >
              {isStaking ? (
                <span className="flex items-center gap-2">
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Staking...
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
                  <Sparkles className="w-5 h-5" />
                  Stake ${amount}
                </span>
              )}
            </Button>

            <p className="text-center text-xs text-muted-foreground">
              30% of all platform fees are distributed to stakers
            </p>
          </div>
        </div>

        {/* Active Stakes */}
        {activeStakes.length > 0 && (
          <Collapsible open={showMyStakes} onOpenChange={setShowMyStakes}>
            <div className="rounded-2xl bg-card border border-border/50 overflow-hidden">
              <CollapsibleTrigger asChild>
                <button className="w-full p-4 flex items-center justify-between hover:bg-muted/30 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center">
                      <Gem className="w-5 h-5 text-primary" />
                    </div>
                    <div className="text-left">
                      <div className="font-bold">Your Active Stakes</div>
                      <div className="text-xs text-muted-foreground">{activeStakes.length} active position{activeStakes.length > 1 ? 's' : ''}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="font-bold text-primary">${totalStaked.toFixed(2)}</div>
                      <div className="text-xs text-muted-foreground">Total staked</div>
                    </div>
                    {showMyStakes ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
                  </div>
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="px-4 pb-4 space-y-3">
                  {activeStakes.map((stakeItem, index) => {
                    const locked = isLocked(stakeItem.lock_until);
                    const lockRemaining = formatLockTimeRemaining(stakeItem.lock_until);
                    
                    return (
                      <div 
                        key={stakeItem.id} 
                        className="rounded-xl bg-gradient-to-br from-muted/30 to-muted/10 border border-border/30 p-4"
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                              #{index + 1}
                            </div>
                            <div>
                              <div className="font-bold text-lg">${stakeItem.amount.toFixed(2)}</div>
                              <div className="text-xs text-muted-foreground">{formatHashRate(stakeItem.hash_rate)}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-primary font-bold text-lg">+${stakeItem.amount_paid.toFixed(4)}</div>
                            <div className="text-xs text-muted-foreground">Earnings</div>
                          </div>
                        </div>
                        
                        {/* Lock status */}
                        <div className={cn(
                          "flex items-center gap-2 mb-3 px-3 py-2 rounded-lg text-xs font-medium",
                          locked ? "bg-amber-500/10 text-amber-500" : "bg-primary/10 text-primary"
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
                            <DollarSign className="w-4 h-4 mr-1.5" />
                            Claim ${stakeItem.amount_paid.toFixed(2)}
                          </Button>
                          <Button
                            variant={locked ? "ghost" : "secondary"}
                            size="sm"
                            onClick={() => handleWithdraw(stakeItem.id)}
                            disabled={locked}
                            className="flex-1 h-10 rounded-lg"
                          >
                            <ArrowUpRight className="w-4 h-4 mr-1.5" />
                            Withdraw All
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

        {/* Transparency Section */}
        <Collapsible open={showTransparency} onOpenChange={setShowTransparency}>
          <div className="rounded-2xl bg-card border border-border/50 overflow-hidden">
            <CollapsibleTrigger asChild>
              <button className="w-full p-4 flex items-center justify-between hover:bg-muted/30 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/20 to-blue-500/10 flex items-center justify-center">
                    <Shield className="w-5 h-5 text-blue-500" />
                  </div>
                  <div className="text-left">
                    <div className="font-bold">Pool Transparency</div>
                    <div className="text-xs text-muted-foreground">See how earnings are generated</div>
                  </div>
                </div>
                {showTransparency ? <ChevronUp className="w-5 h-5 text-muted-foreground" /> : <ChevronDown className="w-5 h-5 text-muted-foreground" />}
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="px-4 pb-4 space-y-4">
                {/* How it works */}
                <div className="rounded-xl bg-gradient-to-br from-blue-500/10 to-blue-500/5 border border-blue-500/20 p-4">
                  <h4 className="font-semibold flex items-center gap-2 mb-3">
                    <Info className="w-4 h-4 text-blue-500" />
                    How Earnings Work
                  </h4>
                  <div className="space-y-2">
                    {[
                      { icon: '📊', text: '30% of all platform fees → Staking Pool' },
                      { icon: '⚡', text: 'Earnings distributed by hash power share' },
                      { icon: '🏦', text: 'Platform keeps 20% of distributed earnings' },
                      { icon: '📈', text: 'Returns: 0.5% - 2% daily (based on activity)' },
                    ].map((item, i) => (
                      <div key={i} className="flex items-center gap-3 text-sm text-muted-foreground">
                        <span className="text-base">{item.icon}</span>
                        <span>{item.text}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Revenue Sources */}
                <div>
                  <h4 className="font-semibold mb-3 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-primary" />
                    Revenue Sources
                  </h4>
                  <div className="space-y-2">
                    {Object.entries(revenueBySource).length > 0 ? (
                      Object.entries(revenueBySource).map(([source, data]) => {
                        const sourceInfo = REVENUE_SOURCE_LABELS[source] || { label: source, icon: '💵', color: 'from-muted to-muted/50' };
                        return (
                          <div 
                            key={source} 
                            className={cn(
                              "flex items-center justify-between rounded-xl bg-gradient-to-r p-3 border border-border/30",
                              sourceInfo.color
                            )}
                          >
                            <div className="flex items-center gap-3">
                              <span className="text-xl">{sourceInfo.icon}</span>
                              <span className="font-medium text-sm">{sourceInfo.label}</span>
                            </div>
                            <div className="text-right">
                              <div className="font-bold">${data.total.toFixed(2)}</div>
                              <div className="text-xs text-primary">+${data.poolAllocation.toFixed(2)} to pool</div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-center text-muted-foreground text-sm py-6 bg-muted/20 rounded-xl">
                        <BarChart3 className="w-8 h-8 mx-auto mb-2 text-muted-foreground/50" />
                        <p>No revenue recorded yet</p>
                        <p className="text-xs mt-1">Earnings appear as platform generates fees</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Pool Stats */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-muted/30 border border-border/30 p-4 text-center">
                    <div className="text-xs text-muted-foreground mb-1">Total Pool Balance</div>
                    <div className="text-xl font-bold">${poolStats?.pool_balance?.toFixed(2) || '0.00'}</div>
                  </div>
                  <div className="rounded-xl bg-primary/5 border border-primary/20 p-4 text-center">
                    <div className="text-xs text-muted-foreground mb-1">Total Paid Out</div>
                    <div className="text-xl font-bold text-primary">${poolStats?.total_paid_out?.toFixed(2) || '0.00'}</div>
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
