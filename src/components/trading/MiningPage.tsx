import { useState, useMemo, useEffect } from "react";
import { 
  ArrowLeft, Wallet, TrendingUp, Users, Lock, 
  Unlock, DollarSign, Info, Cpu, Layers, Gift,
  ChevronDown, ChevronUp, Zap, ArrowUpRight, 
  Timer, Activity, BarChart3, CircleDollarSign,
  Shield, Clock, Percent, RefreshCw, Server, Terminal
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
  const [currentTime, setCurrentTime] = useState(new Date());
  const [terminalLines, setTerminalLines] = useState<string[]>([]);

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

  // Update time every second
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Generate terminal-like log lines
  useEffect(() => {
    const generateLine = () => {
      const types = [
        `[HASH] Block ${Math.floor(Math.random() * 999999).toString().padStart(6, '0')} validated`,
        `[POOL] New miner connected: 0x${Math.random().toString(16).slice(2, 10)}`,
        `[SYNC] Hashrate updated: ${formatHashRate(globalHashRate)}`,
        `[TX] Reward distributed: $${(Math.random() * 0.5).toFixed(4)}`,
        `[NET] Peer sync completed: ${Math.floor(Math.random() * 50) + 10} nodes`,
        `[MINE] Nonce found: ${Math.random().toString(16).slice(2, 18)}`,
        `[DIST] Revenue allocated to pool: $${(Math.random() * 2).toFixed(2)}`,
      ];
      return types[Math.floor(Math.random() * types.length)];
    };

    const interval = setInterval(() => {
      setTerminalLines(prev => {
        const newLines = [...prev, generateLine()];
        return newLines.slice(-8);
      });
    }, 2000);

    // Initial lines
    setTerminalLines([
      '[INIT] Mining pool connected...',
      '[SYNC] Fetching blockchain state...',
      '[OK] Pool synchronization complete',
    ]);

    return () => clearInterval(interval);
  }, []);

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
      <div className="min-h-screen bg-black flex items-center justify-center font-mono">
        <div className="flex flex-col items-center gap-3 text-emerald-400">
          <div className="text-sm animate-pulse">
            <span className="text-emerald-600">[</span>
            <span>████████████████████</span>
            <span className="text-emerald-600">]</span>
          </div>
          <span className="text-xs text-emerald-400/60">Connecting to mining pool...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black pb-24 font-mono text-emerald-400">
      {/* Terminal Header Bar */}
      <div className="sticky top-0 z-50 bg-black border-b border-emerald-500/30">
        <div className="flex items-center justify-between px-3 py-2">
          <button 
            onClick={onBack} 
            className="flex items-center gap-2 text-emerald-400/70 hover:text-emerald-400 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-xs">EXIT</span>
          </button>
          <div className="flex items-center gap-1 text-[10px] text-emerald-400/50">
            <Terminal className="w-3 h-3" />
            <span>MINING_POOL v2.1.0</span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => refresh()} className="p-1.5 text-emerald-400/50 hover:text-emerald-400 transition-colors">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-1 px-2 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded text-[10px]">
              <span className="text-emerald-400/60">BAL:</span>
              <span className="text-emerald-400 font-bold">${formatNumber(balance)}</span>
            </div>
          </div>
        </div>
        
        {/* Terminal Title Bar */}
        <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/5 border-b border-emerald-500/20">
          <div className="flex gap-1">
            <div className="w-2 h-2 rounded-full bg-red-500/80" />
            <div className="w-2 h-2 rounded-full bg-yellow-500/80" />
            <div className="w-2 h-2 rounded-full bg-emerald-500/80" />
          </div>
          <span className="text-[10px] text-emerald-400/40">root@mining-pool:~#</span>
          <span className="text-[10px] text-emerald-400/60 flex-1">./start_mining.sh</span>
          <span className="text-[10px] text-emerald-400/30">{currentTime.toLocaleTimeString()}</span>
        </div>
      </div>

      <div className="px-3 py-3 space-y-3">
        
        {/* System Status ASCII Art Box */}
        <div className="bg-black border border-emerald-500/30 rounded overflow-hidden">
          <div className="px-3 py-1.5 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] text-emerald-400/70 uppercase tracking-wider">SYSTEM STATUS</span>
          </div>
          <div className="p-3 text-[11px] space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-emerald-400/50">│ GLOBAL_HASHRATE</span>
              <span className="text-emerald-400 font-bold">{formatHashRate(globalHashRate)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-emerald-400/50">│ ACTIVE_MINERS</span>
              <span className="text-cyan-400 font-bold">{stakerCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-emerald-400/50">│ POOL_STAKED</span>
              <span className="text-yellow-400 font-bold">${formatNumber(totalInvested)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-emerald-400/50">│ POOL_BALANCE</span>
              <span className="text-emerald-400 font-bold">${formatNumber(poolBalance)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-emerald-400/50">│ TOTAL_PAID</span>
              <span className="text-emerald-400/80">${formatNumber(totalPaidOut)}</span>
            </div>
            <div className="text-emerald-400/30 mt-2">└──────────────────────────────────┘</div>
          </div>
        </div>

        {/* Live Terminal Output */}
        <div className="bg-black border border-emerald-500/30 rounded overflow-hidden">
          <div className="px-3 py-1.5 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-3 h-3 text-emerald-400 animate-pulse" />
              <span className="text-[10px] text-emerald-400/70 uppercase tracking-wider">LIVE OUTPUT</span>
            </div>
            <span className="text-[9px] text-emerald-400/40">tail -f /var/log/mining.log</span>
          </div>
          <div className="p-3 h-32 overflow-hidden">
            <div className="space-y-0.5 text-[10px]">
              {terminalLines.map((line, i) => (
                <div key={i} className={cn(
                  "transition-opacity",
                  i === terminalLines.length - 1 ? "text-emerald-400" : "text-emerald-400/50"
                )}>
                  <span className="text-emerald-400/30">{currentTime.toLocaleTimeString()} </span>
                  {line}
                </div>
              ))}
              <div className="flex items-center gap-1 text-emerald-400">
                <span className="animate-pulse">█</span>
              </div>
            </div>
          </div>
        </div>

        {/* Pending Distribution - Revenue Pool */}
        {pendingDistribution > 0 && (
          <div className="bg-black border border-cyan-500/40 rounded overflow-hidden shadow-[0_0_20px_rgba(0,255,255,0.1)]">
            <div className="px-3 py-1.5 bg-cyan-500/10 border-b border-cyan-500/20 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-3 h-3 text-cyan-400" />
                <span className="text-[10px] text-cyan-400/80 uppercase tracking-wider">PENDING DISTRIBUTION</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping" />
                <span className="text-[9px] text-cyan-400/60">AWAITING</span>
              </div>
            </div>
            <div className="p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-cyan-400/50">AMOUNT:</span>
                <span className="text-xl font-bold text-cyan-400">${formatNumber(pendingDistribution)}</span>
              </div>
              <div className="text-[9px] text-cyan-400/40 border-t border-cyan-500/20 pt-2 mt-2">
                <span className="text-cyan-400/60">›</span> Revenue from: trading, games, lottery → miners
              </div>
              {/* Animated hash line */}
              <div className="mt-2 p-1.5 bg-cyan-950/30 rounded border border-cyan-500/10 overflow-hidden">
                <div className="text-[8px] text-cyan-400/30 whitespace-nowrap animate-[marquee_15s_linear_infinite]">
                  BLOCK:0x{Date.now().toString(16)}...{Math.random().toString(16).slice(2,14)}...MINING...{Math.random().toString(16).slice(2,14)}...PENDING...
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Your Position */}
        {userId && totalStaked > 0 && (
          <div className="bg-black border border-emerald-500/30 rounded overflow-hidden">
            <div className="px-3 py-1.5 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between">
              <span className="text-[10px] text-emerald-400/70 uppercase tracking-wider">YOUR POSITION</span>
              <span className="text-[9px] text-emerald-400 px-1.5 py-0.5 bg-emerald-500/20 rounded">
                {userSharePercent.toFixed(2)}% SHARE
              </span>
            </div>
            <div className="p-3 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-emerald-400/50">├─ STAKED</span>
                <span className="text-yellow-400 font-bold">${formatNumber(totalStaked)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-emerald-400/50">├─ HASHRATE</span>
                <span className="text-cyan-400 font-bold">{formatHashRate(totalHashRate)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-emerald-400/50">└─ EARNED</span>
                <span className="text-emerald-400 font-bold">+${totalEarnings.toFixed(2)}</span>
              </div>
              
              {/* Progress bar */}
              <div className="mt-2 pt-2 border-t border-emerald-500/20">
                <div className="flex justify-between text-[9px] mb-1">
                  <span className="text-emerald-400/40">POOL_SHARE</span>
                  <span className="text-emerald-400/60">{userSharePercent.toFixed(2)}%</span>
                </div>
                <div className="h-1.5 bg-emerald-950 rounded overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 rounded transition-all"
                    style={{ width: `${Math.min(userSharePercent, 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Stake Interface - Terminal Style */}
        <div className="bg-black border border-emerald-500/30 rounded overflow-hidden">
          <div className="px-3 py-1.5 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center gap-2">
            <Zap className="w-3 h-3 text-emerald-400" />
            <span className="text-[10px] text-emerald-400/70 uppercase tracking-wider">START MINING</span>
          </div>
          <div className="p-3 space-y-3">
            {/* Amount Input */}
            <div>
              <div className="text-[10px] text-emerald-400/50 mb-1">$ enter_stake_amount:</div>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-400/50 text-lg">$</span>
                <Input
                  type="number"
                  value={amount}
                  onChange={(e) => handleAmountChange(parseInt(e.target.value) || MIN_AMOUNT)}
                  min={MIN_AMOUNT}
                  max={MAX_AMOUNT}
                  className="h-12 text-xl font-bold pl-8 pr-16 bg-black border-emerald-500/30 text-emerald-400 rounded font-mono focus:border-emerald-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button 
                  onClick={() => setAmount(Math.min(balance, MAX_AMOUNT))}
                  className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 text-[10px] font-bold text-cyan-400 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 rounded transition-colors"
                >
                  MAX
                </button>
              </div>
            </div>
            
            {/* Slider */}
            <div className="px-1">
              <Slider
                value={[amount]}
                onValueChange={(v) => handleAmountChange(v[0])}
                min={MIN_AMOUNT}
                max={MAX_AMOUNT}
                step={10}
                className="[&_[role=slider]]:bg-emerald-400 [&_[role=slider]]:border-emerald-400"
              />
            </div>
            
            {/* Quick Amounts */}
            <div className="flex gap-1.5">
              {[100, 250, 500, 1000].map((preset) => (
                <button
                  key={preset}
                  onClick={() => setAmount(preset)}
                  className={cn(
                    "flex-1 py-1.5 rounded text-[11px] font-mono font-bold transition-all border",
                    amount === preset 
                      ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/50" 
                      : "bg-black text-emerald-400/50 border-emerald-500/20 hover:border-emerald-500/40"
                  )}
                >
                  ${preset}
                </button>
              ))}
            </div>

            {/* Calculation Output */}
            <div className="border border-emerald-500/20 rounded p-2 text-[10px] space-y-1 bg-emerald-950/20">
              <div className="text-emerald-400/40 text-[9px]">// STAKE CALCULATION</div>
              <div className="flex justify-between">
                <span className="text-emerald-400/50">STAKE_AMOUNT</span>
                <span className="text-emerald-400">${amount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-emerald-400/50">PLATFORM_FEE(20%)</span>
                <span className="text-red-400">-${platformFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between border-t border-emerald-500/20 pt-1 mt-1">
                <span className="text-emerald-400/50">NET_STAKE</span>
                <span className="text-emerald-400 font-bold">${stakingAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-emerald-400/50">HASH_POWER</span>
                <span className="text-cyan-400 font-bold">{formatHashRate(profitCalculation.hashRate)}</span>
              </div>
            </div>

            {/* Estimated Earnings */}
            <div className="grid grid-cols-3 gap-1.5">
              <div className="p-2 rounded bg-emerald-950/30 border border-emerald-500/20 text-center">
                <div className="text-[9px] text-emerald-400/40">DAILY</div>
                <div className="text-[11px] font-bold text-emerald-400">${profitCalculation.dailyNet.toFixed(4)}</div>
              </div>
              <div className="p-2 rounded bg-emerald-950/30 border border-emerald-500/20 text-center">
                <div className="text-[9px] text-emerald-400/40">WEEKLY</div>
                <div className="text-[11px] font-bold text-emerald-400">${profitCalculation.weeklyNet.toFixed(2)}</div>
              </div>
              <div className="p-2 rounded bg-emerald-950/30 border border-emerald-500/20 text-center">
                <div className="text-[9px] text-emerald-400/40">MONTHLY</div>
                <div className="text-[11px] font-bold text-emerald-400">${profitCalculation.monthlyNet.toFixed(2)}</div>
              </div>
            </div>

            {/* Info Tags */}
            <div className="flex items-center justify-center gap-2 flex-wrap text-[9px]">
              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/30 border border-emerald-500/20 text-emerald-400/50">
                <Clock className="w-2.5 h-2.5" />
                <span>24h LOCK</span>
              </div>
              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/30 border border-emerald-500/20 text-emerald-400/50">
                <Percent className="w-2.5 h-2.5" />
                <span>20% FEE</span>
              </div>
              <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/30 border border-emerald-500/20 text-emerald-400/50">
                <Shield className="w-2.5 h-2.5" />
                <span>SECURE</span>
              </div>
            </div>

            {/* Stake Button */}
            <Button 
              onClick={handleStake}
              disabled={isStaking || !userId || balance < amount}
              className="w-full h-11 font-mono font-bold text-sm bg-emerald-600 hover:bg-emerald-500 text-black border-0 rounded"
              size="lg"
            >
              {isStaking ? (
                <span className="flex items-center gap-2">
                  <span className="animate-pulse">[</span>
                  <span>PROCESSING...</span>
                  <span className="animate-pulse">]</span>
                </span>
              ) : !userId ? (
                <span className="flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  LOGIN_REQUIRED
                </span>
              ) : balance < amount ? (
                'INSUFFICIENT_BALANCE'
              ) : (
                <span className="flex items-center gap-2">
                  <span>{'>'}</span>
                  <span>START_MINING</span>
                  <span className="text-emerald-800">[${amount}]</span>
                </span>
              )}
            </Button>
          </div>
        </div>

        {/* Active Stakes */}
        {activeStakes.length > 0 && (
          <div className="bg-black border border-emerald-500/30 rounded overflow-hidden">
            <div className="px-3 py-1.5 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between">
              <span className="text-[10px] text-emerald-400/70 uppercase tracking-wider">ACTIVE STAKES</span>
              <span className="text-[9px] text-emerald-400/50">{activeStakes.length} RUNNING</span>
            </div>
            
            <div className="divide-y divide-emerald-500/10">
              {activeStakes.map((stakeItem) => {
                const locked = isLocked(stakeItem.lock_until);
                const lockRemaining = formatLockTimeRemaining(stakeItem.lock_until);
                
                return (
                  <div key={stakeItem.id} className="p-3">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className={cn(
                          "w-8 h-8 rounded flex items-center justify-center border",
                          locked 
                            ? "bg-amber-500/10 border-amber-500/30" 
                            : "bg-emerald-500/10 border-emerald-500/30"
                        )}>
                          <Cpu className={cn("w-4 h-4", locked ? "text-amber-400" : "text-emerald-400")} />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-emerald-400">${stakeItem.amount.toFixed(2)}</div>
                          <div className="text-[9px] text-emerald-400/50">{formatHashRate(stakeItem.hash_rate)}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-emerald-400">+${stakeItem.amount_paid.toFixed(2)}</div>
                        <div className="text-[9px] text-emerald-400/40">EARNED</div>
                      </div>
                    </div>
                    
                    {/* Status */}
                    <div className={cn(
                      "flex items-center gap-2 mb-2 px-2 py-1 rounded text-[10px] font-mono",
                      locked 
                        ? "bg-amber-500/10 text-amber-400 border border-amber-500/20" 
                        : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                    )}>
                      {locked ? (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>LOCKED: {lockRemaining}</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3 h-3" />
                          <span>UNLOCKED</span>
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
                        className="flex-1 h-8 text-[10px] font-mono bg-transparent border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
                      >
                        <Gift className="w-3 h-3 mr-1" />
                        CLAIM ${stakeItem.amount_paid.toFixed(2)}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleWithdraw(stakeItem.id)}
                        disabled={locked}
                        className={cn(
                          "flex-1 h-8 text-[10px] font-mono bg-transparent",
                          locked 
                            ? "border-emerald-500/10 text-emerald-400/30" 
                            : "border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                        )}
                      >
                        <ArrowUpRight className="w-3 h-3 mr-1" />
                        WITHDRAW
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* How It Works */}
        <Collapsible open={showHowItWorks} onOpenChange={setShowHowItWorks}>
          <CollapsibleTrigger asChild>
            <button className="w-full flex items-center justify-between p-3 bg-black border border-emerald-500/30 rounded hover:border-emerald-500/50 transition-colors">
              <div className="flex items-center gap-2">
                <Info className="w-3 h-3 text-emerald-400/50" />
                <span className="text-[11px] font-mono text-emerald-400/70">cat /docs/how_it_works.txt</span>
              </div>
              {showHowItWorks ? (
                <ChevronUp className="w-4 h-4 text-emerald-400/50" />
              ) : (
                <ChevronDown className="w-4 h-4 text-emerald-400/50" />
              )}
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-1 p-3 bg-black border border-emerald-500/20 rounded text-[10px] font-mono space-y-2">
              <div className="text-emerald-400/40"># MINING POOL DOCUMENTATION</div>
              <div className="text-emerald-400/60">
                <p>1. STAKE: 20% platform fee, 80% to pool</p>
                <p>2. REVENUE: Platform generates income</p>
                <p>3. DISTRIBUTE: 30% revenue → miners</p>
                <p>4. EARN: Your share = hashrate/global</p>
              </div>
              <div className="p-2 bg-amber-500/5 border border-amber-500/20 rounded text-amber-400/70 mt-2">
                <span className="text-amber-400">WARNING:</span> 24h lock | 20% commission | Variable returns
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* Pool Stats Footer */}
        <div className="text-[9px] font-mono text-emerald-400/30 text-center space-y-1 pt-2">
          <div>MINING_POOL_v2.1.0 | UPTIME: 99.9%</div>
          <div>Returns depend on platform activity. Not financial advice.</div>
        </div>
      </div>
    </div>
  );
};
