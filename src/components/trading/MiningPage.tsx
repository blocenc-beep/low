import { useState, useEffect } from "react";
import { 
  ArrowLeft, Wallet, TrendingUp, Users, Lock, 
  Unlock, DollarSign, Shield, Info,
  ChevronDown, ChevronUp, Zap, 
  BarChart3, ArrowUpRight, Timer,
  Cpu, Server, Activity, Thermometer,
  Power, HardDrive, Gauge, Pickaxe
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
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface MiningPageProps {
  onBack: () => void;
  userId: string | null;
  balance: number;
  onBalanceChange?: (newBalance: number) => void;
}

// Mining terminal log generator
const generateMiningLog = () => {
  const logs = [
    'stratum+tcp://pool.mining.io:3333',
    'GPU #0: NVIDIA RTX 4090 - 120.5 MH/s',
    'GPU #1: NVIDIA RTX 4090 - 119.8 MH/s',
    'Accepted share 00000000d4e...',
    'New job received: height 847293',
    'Share accepted (diff: 32.0G)',
    'Block found! Reward: 0.00125 BTC',
    'Temperature: GPU0=65°C GPU1=67°C',
    'Power draw: 320W / 320W',
    'Hashrate: 240.3 MH/s (avg)',
  ];
  return logs[Math.floor(Math.random() * logs.length)];
};

// Revenue source labels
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
  const [terminalLogs, setTerminalLogs] = useState<string[]>([]);
  const [gpuTemp, setGpuTemp] = useState(65);
  const [currentHashRate, setCurrentHashRate] = useState(0);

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
  const PLATFORM_FEE = 0.20;

  // Calculations
  const stakingAmount = amount * (1 - PLATFORM_FEE);
  const platformFee = amount * PLATFORM_FEE;
  const estimatedHashRate = stakingAmount * 100;
  
  const globalHashRate = poolStats?.global_hash_rate || 1;
  const pendingDistribution = poolStats?.pending_distribution || 0;
  const userSharePercent = globalHashRate > 0 
    ? (totalHashRate / globalHashRate) * 100 
    : 0;
  
  const apyEstimate = calculateEstimatedAPY(
    (pendingDistribution * 0.8 * (estimatedHashRate / (globalHashRate + estimatedHashRate))),
    stakingAmount
  );

  // Animated terminal logs
  useEffect(() => {
    const interval = setInterval(() => {
      const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
      const log = `[${timestamp}] ${generateMiningLog()}`;
      setTerminalLogs(prev => [...prev.slice(-8), log]);
      
      // Fluctuate GPU temp
      setGpuTemp(prev => Math.max(55, Math.min(85, prev + (Math.random() - 0.5) * 4)));
      
      // Animate hash rate
      setCurrentHashRate(prev => {
        const target = totalHashRate || globalHashRate * 0.1;
        return prev + (target - prev) * 0.1 + (Math.random() - 0.5) * 100;
      });
    }, 2000);

    return () => clearInterval(interval);
  }, [totalHashRate, globalHashRate]);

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
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <Cpu className="w-16 h-16 text-primary animate-pulse" />
            <div className="absolute inset-0 animate-spin-slow">
              <div className="w-2 h-2 bg-primary rounded-full absolute top-0 left-1/2" />
            </div>
          </div>
          <div className="font-mono text-primary text-sm">INITIALIZING MINING RIG...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white pb-24">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-[#0a0a0a]/95 backdrop-blur-sm border-b border-primary/20">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={onBack} className="flex items-center gap-3 text-gray-400 hover:text-white transition-colors">
            <ArrowLeft className="w-5 h-5" />
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded bg-primary/20 flex items-center justify-center border border-primary/30">
                <Pickaxe className="w-4 h-4 text-primary" />
              </div>
              <div>
                <span className="font-mono font-bold text-white text-sm">MINING POOL</span>
                <div className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  <span className="text-[10px] text-primary font-mono">ONLINE</span>
                </div>
              </div>
            </div>
          </button>
          <div className="flex items-center gap-2 bg-black/50 px-3 py-2 rounded border border-primary/20">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="font-mono font-bold">${balance.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-4 space-y-4">
        {/* Mining Terminal */}
        <div className="rounded-lg bg-black border border-primary/30 overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 bg-primary/10 border-b border-primary/20">
            <div className="flex gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
              <div className="w-2.5 h-2.5 rounded-full bg-yellow-500" />
              <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
            </div>
            <span className="text-xs font-mono text-gray-400">mining-terminal — bash</span>
          </div>
          <div className="p-3 h-32 overflow-hidden font-mono text-xs">
            {terminalLogs.length === 0 ? (
              <div className="text-gray-500">Connecting to mining pool...</div>
            ) : (
              terminalLogs.map((log, i) => (
                <div 
                  key={i} 
                  className={cn(
                    "transition-opacity",
                    log.includes('Accepted') || log.includes('found') ? 'text-primary' : 
                    log.includes('GPU') ? 'text-cyan-400' : 'text-gray-400'
                  )}
                >
                  {log}
                </div>
              ))
            )}
            <span className="animate-blink text-primary">█</span>
          </div>
        </div>

        {/* GPU Stats Dashboard */}
        <div className="grid grid-cols-2 gap-3">
          {/* Hash Rate */}
          <div className="rounded-lg bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/30 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Gauge className="w-4 h-4 text-primary" />
              <span className="text-xs font-mono text-gray-400">HASH RATE</span>
            </div>
            <div className="text-2xl font-mono font-bold text-primary">
              {formatHashRate(Math.abs(currentHashRate) || totalHashRate)}
            </div>
            <div className="flex items-center gap-1 mt-1">
              <Activity className="w-3 h-3 text-primary animate-pulse" />
              <span className="text-[10px] text-gray-500 font-mono">MINING</span>
            </div>
          </div>

          {/* Your Earnings */}
          <div className="rounded-lg bg-gradient-to-br from-green-500/20 to-green-500/5 border border-green-500/30 p-4">
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className="w-4 h-4 text-green-500" />
              <span className="text-xs font-mono text-gray-400">EARNINGS</span>
            </div>
            <div className="text-2xl font-mono font-bold text-green-500">
              ${totalEarnings.toFixed(4)}
            </div>
            <div className="flex items-center gap-1 mt-1">
              <TrendingUp className="w-3 h-3 text-green-500" />
              <span className="text-[10px] text-gray-500 font-mono">+{userSharePercent.toFixed(1)}% SHARE</span>
            </div>
          </div>
        </div>

        {/* Mining Rig Visual */}
        <div className="rounded-lg bg-black/50 border border-gray-800 p-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Server className="w-5 h-5 text-cyan-400" />
              <span className="font-mono text-sm">MINING RIG STATUS</span>
            </div>
            <div className="flex items-center gap-2">
              <Power className="w-4 h-4 text-primary" />
              <span className="text-xs font-mono text-primary">ACTIVE</span>
            </div>
          </div>

          {/* GPU Cards */}
          <div className="space-y-3">
            {[
              { id: 0, name: 'NVIDIA RTX 4090', hashRate: totalHashRate * 0.4, temp: gpuTemp },
              { id: 1, name: 'NVIDIA RTX 4090', hashRate: totalHashRate * 0.35, temp: gpuTemp - 2 },
              { id: 2, name: 'AMD RX 7900 XTX', hashRate: totalHashRate * 0.25, temp: gpuTemp + 3 },
            ].map((gpu) => (
              <div key={gpu.id} className="flex items-center gap-3 bg-gray-900/50 rounded p-3 border border-gray-800">
                <div className="w-10 h-10 rounded bg-gradient-to-br from-cyan-500/20 to-blue-500/20 flex items-center justify-center border border-cyan-500/30">
                  <Cpu className="w-5 h-5 text-cyan-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-gray-300 truncate">GPU #{gpu.id}: {gpu.name}</span>
                    <span className="text-xs font-mono text-primary">{formatHashRate(gpu.hashRate)}</span>
                  </div>
                  <div className="flex items-center gap-3 mt-1.5">
                    <div className="flex items-center gap-1">
                      <Thermometer className="w-3 h-3 text-orange-400" />
                      <span className={cn(
                        "text-[10px] font-mono",
                        gpu.temp > 75 ? "text-red-400" : gpu.temp > 65 ? "text-orange-400" : "text-green-400"
                      )}>
                        {gpu.temp.toFixed(0)}°C
                      </span>
                    </div>
                    <Progress 
                      value={(gpu.hashRate / (totalHashRate || 1)) * 100} 
                      className="h-1.5 flex-1 bg-gray-800"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pool Stats */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-gray-800">
            <div className="text-center">
              <div className="text-lg font-mono font-bold">{stakerCount}</div>
              <div className="text-[10px] font-mono text-gray-500 flex items-center justify-center gap-1">
                <Users className="w-3 h-3" /> MINERS
              </div>
            </div>
            <div className="text-center border-x border-gray-800">
              <div className="text-lg font-mono font-bold text-primary">{formatHashRate(globalHashRate)}</div>
              <div className="text-[10px] font-mono text-gray-500 flex items-center justify-center gap-1">
                <Zap className="w-3 h-3" /> POOL POWER
              </div>
            </div>
            <div className="text-center">
              <div className="text-lg font-mono font-bold text-green-400">{apyEstimate.min.toFixed(1)}-{apyEstimate.max.toFixed(1)}%</div>
              <div className="text-[10px] font-mono text-gray-500 flex items-center justify-center gap-1">
                <TrendingUp className="w-3 h-3" /> DAILY APY
              </div>
            </div>
          </div>
        </div>

        {/* Deploy Mining Power */}
        <div className="rounded-lg bg-gradient-to-br from-primary/10 to-black border border-primary/30 overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 bg-primary/10 border-b border-primary/20">
            <HardDrive className="w-5 h-5 text-primary" />
            <span className="font-mono font-bold text-sm">DEPLOY MINING POWER</span>
          </div>
          
          <div className="p-4 space-y-4">
            {/* Amount Input */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-gray-400">INVESTMENT AMOUNT</span>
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
                  className="h-14 text-center text-2xl font-mono font-bold pl-12 pr-4 bg-black border-primary/30 text-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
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
              
              <div className="flex justify-between">
                {[100, 500, 1000, 2500].map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setAmount(preset)}
                    className={cn(
                      "px-3 py-1.5 rounded text-xs font-mono transition-all border",
                      amount === preset 
                        ? "bg-primary text-black border-primary font-bold" 
                        : "bg-black/50 text-gray-400 border-gray-700 hover:border-primary/50"
                    )}
                  >
                    ${preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Mining Stats */}
            <div className="bg-black/50 rounded border border-gray-800 p-3 space-y-2 font-mono text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Investment</span>
                <span>${amount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Platform Fee (20%)</span>
                <span className="text-red-400">-${platformFee.toFixed(2)}</span>
              </div>
              <div className="border-t border-gray-800 pt-2 flex justify-between">
                <span className="text-gray-400">Net Mining Power</span>
                <span className="text-primary font-bold">${stakingAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Hash Rate</span>
                <span className="text-cyan-400">{formatHashRate(estimatedHashRate)}</span>
              </div>
            </div>

            {/* Info Cards */}
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-primary/10 rounded p-3 border border-primary/20">
                <div className="flex items-center gap-1.5 mb-1">
                  <TrendingUp className="w-3.5 h-3.5 text-primary" />
                  <span className="text-[10px] font-mono text-gray-400">EST. DAILY</span>
                </div>
                <div className="text-lg font-mono font-bold text-primary">
                  {apyEstimate.min.toFixed(1)}%-{apyEstimate.max.toFixed(1)}%
                </div>
              </div>
              <div className="bg-amber-500/10 rounded p-3 border border-amber-500/20">
                <div className="flex items-center gap-1.5 mb-1">
                  <Timer className="w-3.5 h-3.5 text-amber-500" />
                  <span className="text-[10px] font-mono text-gray-400">LOCK PERIOD</span>
                </div>
                <div className="text-lg font-mono font-bold text-amber-500">24 HRS</div>
              </div>
            </div>

            {/* Deploy Button */}
            <Button 
              onClick={handleStake}
              disabled={isStaking || !userId || balance < amount}
              className="w-full h-12 font-mono font-bold bg-primary hover:bg-primary/90 text-black"
            >
              {isStaking ? (
                <span className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  DEPLOYING...
                </span>
              ) : !userId ? (
                <span className="flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  LOGIN TO MINE
                </span>
              ) : balance < amount ? (
                'INSUFFICIENT BALANCE'
              ) : (
                <span className="flex items-center gap-2">
                  <Zap className="w-4 h-4" />
                  DEPLOY ${amount} MINING POWER
                </span>
              )}
            </Button>

            <p className="text-center text-[10px] font-mono text-gray-500">
              30% OF ALL PLATFORM FEES → MINING POOL REWARDS
            </p>
          </div>
        </div>

        {/* Active Mining Rigs */}
        {activeStakes.length > 0 && (
          <Collapsible open={showMyStakes} onOpenChange={setShowMyStakes}>
            <div className="rounded-lg bg-black/50 border border-gray-800 overflow-hidden">
              <CollapsibleTrigger asChild>
                <button className="w-full p-4 flex items-center justify-between hover:bg-gray-900/50 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded bg-primary/20 flex items-center justify-center border border-primary/30">
                      <Server className="w-5 h-5 text-primary" />
                    </div>
                    <div className="text-left">
                      <div className="font-mono font-bold text-sm">MY MINING RIGS</div>
                      <div className="text-[10px] font-mono text-gray-500">{activeStakes.length} ACTIVE</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="font-mono font-bold text-primary">${totalStaked.toFixed(2)}</div>
                      <div className="text-[10px] font-mono text-gray-500">DEPLOYED</div>
                    </div>
                    {showMyStakes ? <ChevronUp className="w-5 h-5 text-gray-500" /> : <ChevronDown className="w-5 h-5 text-gray-500" />}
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
                        className="rounded bg-gray-900/50 border border-gray-800 p-4"
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded bg-cyan-500/20 flex items-center justify-center border border-cyan-500/30">
                              <Cpu className="w-4 h-4 text-cyan-400" />
                            </div>
                            <div>
                              <div className="font-mono font-bold">${stakeItem.amount.toFixed(2)}</div>
                              <div className="text-[10px] font-mono text-gray-500">{formatHashRate(stakeItem.hash_rate)}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-green-400 font-mono font-bold">+${stakeItem.amount_paid.toFixed(4)}</div>
                            <div className="text-[10px] font-mono text-gray-500">MINED</div>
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
                              <span>UNLOCKED • READY</span>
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
                              locked ? "border-gray-700 text-gray-500" : "border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10"
                            )}
                          >
                            <ArrowUpRight className="w-3.5 h-3.5 mr-1" />
                            WITHDRAW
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
          <div className="rounded-lg bg-black/50 border border-gray-800 overflow-hidden">
            <CollapsibleTrigger asChild>
              <button className="w-full p-4 flex items-center justify-between hover:bg-gray-900/50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded bg-blue-500/20 flex items-center justify-center border border-blue-500/30">
                    <Shield className="w-5 h-5 text-blue-400" />
                  </div>
                  <div className="text-left">
                    <div className="font-mono font-bold text-sm">POOL TRANSPARENCY</div>
                    <div className="text-[10px] font-mono text-gray-500">REVENUE SOURCES</div>
                  </div>
                </div>
                {showTransparency ? <ChevronUp className="w-5 h-5 text-gray-500" /> : <ChevronDown className="w-5 h-5 text-gray-500" />}
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="px-4 pb-4 space-y-4">
                {/* How it works */}
                <div className="rounded bg-blue-500/10 border border-blue-500/20 p-4">
                  <h4 className="font-mono font-bold text-sm flex items-center gap-2 mb-3">
                    <Info className="w-4 h-4 text-blue-400" />
                    HOW MINING REWARDS WORK
                  </h4>
                  <div className="space-y-2 font-mono text-xs text-gray-400">
                    <div className="flex items-center gap-2">
                      <span className="text-primary">→</span>
                      <span>30% of platform fees → Mining Pool</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-primary">→</span>
                      <span>Rewards distributed by hash power share</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-primary">→</span>
                      <span>Platform keeps 20% commission</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-primary">→</span>
                      <span>Daily returns: 0.5% - 2% (variable)</span>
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
                        const sourceInfo = REVENUE_SOURCE_LABELS[source] || { label: source, icon: '💵' };
                        return (
                          <div 
                            key={source} 
                            className="flex items-center justify-between rounded bg-gray-900/50 border border-gray-800 p-3"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-lg">{sourceInfo.icon}</span>
                              <span className="font-mono text-xs">{sourceInfo.label}</span>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-sm font-bold">${data.total.toFixed(2)}</div>
                              <div className="text-[10px] font-mono text-primary">+${data.poolAllocation.toFixed(2)} → POOL</div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-center font-mono text-xs text-gray-500 py-6 bg-gray-900/30 rounded border border-gray-800">
                        <BarChart3 className="w-8 h-8 mx-auto mb-2 text-gray-700" />
                        <p>NO REVENUE DATA YET</p>
                        <p className="text-[10px] mt-1">MINING REWARDS APPEAR AS PLATFORM GENERATES FEES</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Pool Stats */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded bg-gray-900/50 border border-gray-800 p-3 text-center">
                    <div className="text-[10px] font-mono text-gray-500 mb-1">POOL BALANCE</div>
                    <div className="font-mono font-bold">${poolStats?.pool_balance?.toFixed(2) || '0.00'}</div>
                  </div>
                  <div className="rounded bg-primary/10 border border-primary/20 p-3 text-center">
                    <div className="text-[10px] font-mono text-gray-500 mb-1">TOTAL PAID</div>
                    <div className="font-mono font-bold text-primary">${poolStats?.total_paid_out?.toFixed(2) || '0.00'}</div>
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
