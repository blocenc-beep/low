import { useState } from "react";
import { 
  ArrowLeft, Wallet, TrendingUp, Users, Lock, 
  Unlock, Clock, DollarSign, Shield, Info,
  ChevronDown, ChevronUp, Coins, Zap, PiggyBank,
  BarChart3, ArrowUpRight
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
  calculateEstimatedAPY 
} from "./mining/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface MiningPageProps {
  onBack: () => void;
  userId: string | null;
  balance: number;
  onBalanceChange?: (newBalance: number) => void;
}

// Revenue source display names
const REVENUE_SOURCE_LABELS: Record<string, { label: string; icon: string }> = {
  trading: { label: 'Trading Fees', icon: '📈' },
  card_war: { label: 'Card War', icon: '🃏' },
  coin_flip: { label: 'Coin Flip', icon: '🪙' },
  lottery: { label: 'Lottery', icon: '🎰' },
  spread: { label: 'Market Making', icon: '💹' },
  staking_fee: { label: 'Staking Fees', icon: '💰' },
  staking_commission: { label: 'Commission', icon: '🏦' },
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
    await withdrawStake(investmentId, (newBal, oldBal) => {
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
          <PiggyBank className="w-12 h-12 text-primary animate-pulse" />
          <span className="text-muted-foreground font-medium">Loading staking pool...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-background/95 backdrop-blur-xl border-b border-border/50">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={onBack} className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-5 h-5" />
            <span className="font-bold text-foreground text-lg flex items-center gap-2">
              <span className="text-2xl">💎</span> Staking Pool
            </span>
          </button>
          <div className="flex items-center gap-2 bg-primary/10 px-4 py-2 rounded-full border border-primary/20">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="font-bold text-lg">${balance.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-5 space-y-5">
        {/* Hero Stats */}
        <div className="grid grid-cols-2 gap-3">
          <Card className="bg-gradient-to-br from-primary/10 to-primary/5 border-primary/20">
            <CardContent className="p-4 text-center">
              <PiggyBank className="w-6 h-6 text-primary mx-auto mb-2" />
              <div className="text-2xl font-bold text-primary">${totalStaked.toFixed(2)}</div>
              <div className="text-xs text-muted-foreground">Your Stake</div>
            </CardContent>
          </Card>
          <Card className="bg-gradient-to-br from-green-500/10 to-green-500/5 border-green-500/20">
            <CardContent className="p-4 text-center">
              <TrendingUp className="w-6 h-6 text-green-500 mx-auto mb-2" />
              <div className="text-2xl font-bold text-green-500">${totalEarnings.toFixed(2)}</div>
              <div className="text-xs text-muted-foreground">Earnings</div>
            </CardContent>
          </Card>
        </div>

        {/* Pool Stats */}
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <Users className="w-5 h-5 text-muted-foreground mx-auto mb-1" />
                <div className="font-bold">{stakerCount}</div>
                <div className="text-[10px] text-muted-foreground">Stakers</div>
              </div>
              <div>
                <Zap className="w-5 h-5 text-amber-500 mx-auto mb-1" />
                <div className="font-bold">{formatHashRate(globalHashRate)}</div>
                <div className="text-[10px] text-muted-foreground">Pool Power</div>
              </div>
              <div>
                <BarChart3 className="w-5 h-5 text-primary mx-auto mb-1" />
                <div className="font-bold">{userSharePercent.toFixed(2)}%</div>
                <div className="text-[10px] text-muted-foreground">Your Share</div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stake Card */}
        <Card className="border-primary/30 bg-gradient-to-br from-card to-card/80">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Coins className="w-5 h-5 text-primary" />
              Stake USDT
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Amount Input */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Amount to stake</span>
                <button 
                  onClick={() => setAmount(Math.min(balance, MAX_AMOUNT))}
                  className="text-primary text-xs font-medium hover:underline"
                >
                  Max: ${Math.min(balance, MAX_AMOUNT).toFixed(0)}
                </button>
              </div>
              
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-muted-foreground">$</span>
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => handleAmountChange(parseInt(e.target.value) || MIN_AMOUNT)}
                  min={MIN_AMOUNT}
                  max={MAX_AMOUNT}
                  className="h-14 text-center text-2xl font-bold pl-10 pr-4 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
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
                <span>${MIN_AMOUNT}</span>
                <span>${MAX_AMOUNT}</span>
              </div>
            </div>

            {/* Fee Breakdown */}
            <div className="bg-muted/30 rounded-xl p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">You pay</span>
                <span className="font-bold">${amount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Platform fee (20%)</span>
                <span className="text-destructive">-${platformFee.toFixed(2)}</span>
              </div>
              <div className="border-t border-border pt-2 flex justify-between text-sm">
                <span className="font-medium">Your stake</span>
                <span className="font-bold text-primary">${stakingAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Hash power</span>
                <span className="text-amber-500 font-medium">{formatHashRate(estimatedHashRate)}</span>
              </div>
            </div>

            {/* APY Estimate */}
            <div className="bg-gradient-to-r from-green-500/10 to-primary/10 rounded-xl p-4 border border-green-500/20">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium flex items-center gap-1">
                  <TrendingUp className="w-4 h-4 text-green-500" />
                  Est. Daily Return
                </span>
                <span className="text-xs text-muted-foreground">(Variable)</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-green-500">
                  {apyEstimate.min.toFixed(1)}% - {apyEstimate.max.toFixed(1)}%
                </span>
                <span className="text-xs text-muted-foreground">per day</span>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Returns depend on platform activity. 30% of all fees go to the staking pool.
              </p>
            </div>

            {/* Lock Period Notice */}
            <div className="flex items-start gap-3 bg-amber-500/10 rounded-xl p-3 border border-amber-500/20">
              <Lock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-amber-500">24-Hour Lock Period</p>
                <p className="text-xs text-muted-foreground">
                  Your stake will be locked for 24 hours. You can claim earnings anytime.
                </p>
              </div>
            </div>

            {/* Stake Button */}
            <Button 
              onClick={handleStake}
              disabled={isStaking || !userId || balance < amount}
              className="w-full h-12 text-lg font-bold"
            >
              {isStaking ? (
                'Staking...'
              ) : !userId ? (
                'Login to Stake'
              ) : balance < amount ? (
                'Insufficient Balance'
              ) : (
                <>Stake ${amount}</>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Active Stakes */}
        {activeStakes.length > 0 && (
          <Collapsible open={showMyStakes} onOpenChange={setShowMyStakes}>
            <Card>
              <CollapsibleTrigger asChild>
                <CardHeader className="cursor-pointer hover:bg-muted/30 transition-colors">
                  <CardTitle className="text-base flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <PiggyBank className="w-5 h-5 text-primary" />
                      Your Active Stakes ({activeStakes.length})
                    </span>
                    {showMyStakes ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </CardTitle>
                </CardHeader>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <CardContent className="space-y-3 pt-0">
                  {activeStakes.map((stake) => {
                    const locked = isLocked(stake.lock_until);
                    const lockRemaining = formatLockTimeRemaining(stake.lock_until);
                    
                    return (
                      <div 
                        key={stake.id} 
                        className="bg-muted/30 rounded-xl p-4 border border-border/50"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <div className="font-bold text-lg">${stake.amount.toFixed(2)}</div>
                            <div className="text-xs text-muted-foreground">{formatHashRate(stake.hash_rate)}</div>
                          </div>
                          <div className="text-right">
                            <div className="text-green-500 font-bold">+${stake.amount_paid.toFixed(4)}</div>
                            <div className="text-xs text-muted-foreground">Earnings</div>
                          </div>
                        </div>
                        
                        {/* Lock status */}
                        <div className="flex items-center gap-2 mb-3 text-xs">
                          {locked ? (
                            <div className="flex items-center gap-1 text-amber-500">
                              <Lock className="w-3 h-3" />
                              <span>Locked: {lockRemaining}</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 text-green-500">
                              <Unlock className="w-3 h-3" />
                              <span>Unlocked</span>
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleClaimEarnings(stake.id, stake.amount_paid)}
                            disabled={stake.amount_paid < 0.01}
                            className="flex-1"
                          >
                            <DollarSign className="w-4 h-4 mr-1" />
                            Claim ${stake.amount_paid.toFixed(2)}
                          </Button>
                          <Button
                            variant={locked ? "ghost" : "secondary"}
                            size="sm"
                            onClick={() => handleWithdraw(stake.id)}
                            disabled={locked}
                            className="flex-1"
                          >
                            <ArrowUpRight className="w-4 h-4 mr-1" />
                            Withdraw All
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        )}

        {/* Transparency Section */}
        <Collapsible open={showTransparency} onOpenChange={setShowTransparency}>
          <Card className="border-border/50">
            <CollapsibleTrigger asChild>
              <CardHeader className="cursor-pointer hover:bg-muted/30 transition-colors">
                <CardTitle className="text-base flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Shield className="w-5 h-5 text-blue-500" />
                    Pool Transparency
                  </span>
                  {showTransparency ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </CardTitle>
              </CardHeader>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <CardContent className="space-y-4 pt-0">
                {/* How it works */}
                <div className="bg-blue-500/10 rounded-xl p-4 border border-blue-500/20">
                  <h4 className="font-medium flex items-center gap-2 mb-2">
                    <Info className="w-4 h-4 text-blue-500" />
                    How Earnings Are Generated
                  </h4>
                  <ul className="text-xs text-muted-foreground space-y-1.5">
                    <li>• 30% of all platform fees go to the staking pool</li>
                    <li>• Earnings are distributed based on your hash power share</li>
                    <li>• Platform keeps 20% of distributed earnings</li>
                    <li>• Returns vary based on platform activity (0.5% - 2% daily)</li>
                  </ul>
                </div>

                {/* Revenue Sources */}
                <div>
                  <h4 className="font-medium mb-3 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-primary" />
                    Recent Revenue Sources
                  </h4>
                  <div className="space-y-2">
                    {Object.entries(revenueBySource).length > 0 ? (
                      Object.entries(revenueBySource).map(([source, data]) => {
                        const sourceInfo = REVENUE_SOURCE_LABELS[source] || { label: source, icon: '💵' };
                        return (
                          <div key={source} className="flex items-center justify-between bg-muted/30 rounded-lg p-3">
                            <div className="flex items-center gap-2">
                              <span>{sourceInfo.icon}</span>
                              <span className="text-sm">{sourceInfo.label}</span>
                            </div>
                            <div className="text-right">
                              <div className="text-sm font-medium">${data.total.toFixed(2)}</div>
                              <div className="text-xs text-green-500">+${data.poolAllocation.toFixed(2)} to pool</div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-center text-muted-foreground text-sm py-4">
                        No revenue recorded yet. Earnings will appear as the platform generates fees.
                      </div>
                    )}
                  </div>
                </div>

                {/* Pool Stats */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-muted/30 rounded-lg p-3 text-center">
                    <div className="text-xs text-muted-foreground mb-1">Total Pool</div>
                    <div className="font-bold">${poolStats?.pool_balance?.toFixed(2) || '0.00'}</div>
                  </div>
                  <div className="bg-muted/30 rounded-lg p-3 text-center">
                    <div className="text-xs text-muted-foreground mb-1">Total Paid Out</div>
                    <div className="font-bold text-green-500">${poolStats?.total_paid_out?.toFixed(2) || '0.00'}</div>
                  </div>
                </div>
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>
      </div>
    </div>
  );
};
