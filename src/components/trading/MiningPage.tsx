import { useState, useEffect, useRef } from "react";
import { ArrowLeft, DollarSign, Zap, Users, Cpu, Wallet, Activity, Server, CheckCircle, Clock, Shield, ChevronDown, ChevronUp, Coins, Minus, Plus, HardDrive, Flame, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { useInvestmentQueue } from "@/hooks/useInvestmentQueue";
import { formatHashRate } from "./mining/types";

interface MiningPageProps {
  onBack: () => void;
  userId: string | null;
  balance: number;
  onBalanceChange?: (newBalance: number) => void;
}

// Mining Terminal Component - Real-time mining simulation
const MiningTerminal = ({ 
  isActive, 
  hashRate, 
  blockNumber,
  earnings,
  poolHashRate 
}: { 
  isActive: boolean; 
  hashRate: number;
  blockNumber: number;
  earnings: number;
  poolHashRate: number;
}) => {
  const [logs, setLogs] = useState<string[]>([]);
  const [currentTime, setCurrentTime] = useState(new Date());
  const terminalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isActive) {
      setLogs(["[--:--:--] Waiting for mining session..."]);
      return;
    }

    const generateLog = () => {
      const time = currentTime.toTimeString().slice(0, 8);
      const logTypes = [
        `[${time}] STRATUM: New job received #${Math.random().toString(36).substring(2, 10)}`,
        `[${time}] MINER: Hashrate stable at ${formatHashRate(hashRate)}`,
        `[${time}] BLOCK: Searching for nonce...`,
        `[${time}] GPU: Temperature 65°C, Power 120W`,
        `[${time}] SHARE: Submitted share accepted ✓`,
        `[${time}] POOL: Difficulty adjusted to ${(Math.random() * 1000000).toFixed(0)}`,
        `[${time}] WALLET: Pending payout +$${(Math.random() * 0.01).toFixed(4)}`,
        `[${time}] STRATUM: Keep-alive sent`,
      ];
      
      return logTypes[Math.floor(Math.random() * logTypes.length)];
    };

    const interval = setInterval(() => {
      setLogs(prev => {
        const newLogs = [...prev, generateLog()];
        return newLogs.slice(-10);
      });
    }, 2000 + Math.random() * 1500);

    const time = currentTime.toTimeString().slice(0, 8);
    setLogs([
      `[${time}] INIT: Connecting to mining pool...`,
      `[${time}] AUTH: Worker authenticated ✓`,
      `[${time}] STRATUM: Subscribed to pool`,
      `[${time}] MINER: Starting mining threads...`,
    ]);

    return () => clearInterval(interval);
  }, [isActive, hashRate, currentTime]);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  const yourShare = poolHashRate > 0 ? ((hashRate / poolHashRate) * 100) : 0;

  return (
    <div className="bg-gradient-to-br from-emerald-950/80 via-black/90 to-emerald-950/50 rounded-2xl border border-emerald-500/30 overflow-hidden shadow-xl shadow-emerald-500/10">
      {/* Terminal Header */}
      <div className="bg-gradient-to-r from-emerald-900/50 to-emerald-800/30 px-4 py-3 flex items-center justify-between border-b border-emerald-500/20">
        <div className="flex items-center gap-3">
          <div className={cn(
            "w-3 h-3 rounded-full shadow-lg",
            isActive ? "bg-emerald-400 animate-pulse shadow-emerald-400/50" : "bg-gray-500"
          )} />
          <span className={cn(
            "text-sm font-bold tracking-wide",
            isActive ? "text-emerald-400" : "text-gray-500"
          )}>
            {isActive ? "⛏️ MINING ACTIVE" : "OFFLINE"}
          </span>
        </div>
        <div className="flex items-center gap-3 text-sm font-mono">
          <div className="px-2 py-1 bg-emerald-500/10 rounded-lg border border-emerald-500/20">
            <span className="text-emerald-400 font-bold">{formatHashRate(hashRate)}</span>
          </div>
          <div className="px-2 py-1 bg-amber-500/10 rounded-lg border border-amber-500/20">
            <span className="text-amber-400 font-bold">#{blockNumber.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Stats Bar */}
      <div className="grid grid-cols-3 gap-px bg-emerald-500/10">
        <div className="bg-black/50 px-3 py-2.5 text-center">
          <div className="text-[10px] text-emerald-400/60 uppercase tracking-wider mb-0.5">Pool Rate</div>
          <div className="text-sm font-bold text-emerald-400 font-mono">{formatHashRate(poolHashRate)}</div>
        </div>
        <div className="bg-black/50 px-3 py-2.5 text-center">
          <div className="text-[10px] text-amber-400/60 uppercase tracking-wider mb-0.5">Your Share</div>
          <div className="text-sm font-bold text-amber-400 font-mono">{yourShare.toFixed(2)}%</div>
        </div>
        <div className="bg-black/50 px-3 py-2.5 text-center">
          <div className="text-[10px] text-primary/60 uppercase tracking-wider mb-0.5">Earnings</div>
          <div className="text-sm font-bold text-primary font-mono">${earnings.toFixed(2)}</div>
        </div>
      </div>

      {/* Terminal Output */}
      <div 
        ref={terminalRef}
        className="p-3 h-28 overflow-y-auto font-mono text-xs scrollbar-thin scrollbar-thumb-emerald-500/20 bg-black/40"
      >
        {logs.map((log, i) => (
          <div 
            key={i} 
            className={cn(
              "mb-1 transition-all leading-relaxed",
              log.includes("SHARE") && "text-emerald-400",
              log.includes("BLOCK") && "text-amber-400",
              log.includes("WALLET") && "text-primary",
              log.includes("✓") && "text-emerald-400",
              !log.includes("SHARE") && !log.includes("BLOCK") && !log.includes("WALLET") && !log.includes("✓") && "text-emerald-400/60"
            )}
          >
            {log}
          </div>
        ))}
        {isActive && (
          <div className="text-emerald-400 animate-pulse flex items-center gap-2">
            <span>Mining in progress</span>
            <span className="inline-block w-2 h-4 bg-emerald-400" />
          </div>
        )}
      </div>
    </div>
  );
};

export const MiningPage = ({ onBack, userId, balance, onBalanceChange }: MiningPageProps) => {
  const [amount, setAmount] = useState(50);
  const [blockNumber, setBlockNumber] = useState(867323);
  const [showDetails, setShowDetails] = useState(false);

  const {
    activeInvestments,
    completedInvestments,
    poolStats,
    queueCount,
    isLoading,
    isInvesting,
    totalEarned,
    invest,
    withdraw,
  } = useInvestmentQueue(userId);

  const currentHashRate = activeInvestments.reduce((sum, inv) => sum + inv.hash_rate, 0);
  const poolHashRate = poolStats?.global_hash_rate || 0;
  const isActiveMining = activeInvestments.length > 0;

  // Min/Max amounts
  const MIN_AMOUNT = 10;
  const MAX_AMOUNT = 5000;

  useEffect(() => {
    if (!isActiveMining) return;
    const interval = setInterval(() => {
      setBlockNumber(prev => prev + Math.floor(Math.random() * 3));
    }, 10000);
    return () => clearInterval(interval);
  }, [isActiveMining]);

  const getMultiplier = (amt: number) => {
    if (amt >= 1000) return 1.7;
    if (amt >= 300) return 1.6;
    return 1.5;
  };
  
  const multiplier = getMultiplier(amount);
  const targetReturn = amount * multiplier;
  const profit = targetReturn - amount;
  const estimatedHashRate = amount * 100;

  const handleAmountChange = (value: number) => {
    const clampedValue = Math.max(MIN_AMOUNT, Math.min(MAX_AMOUNT, value));
    setAmount(clampedValue);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value) || MIN_AMOUNT;
    handleAmountChange(value);
  };

  const handleInvest = async () => {
    const success = await invest(amount, balance, onBalanceChange);
    if (success) {
      setAmount(50);
    }
  };

  const handleWithdraw = async (investmentId: string, amountPaid: number) => {
    await withdraw(investmentId, () => {
      onBalanceChange?.(balance + amountPaid);
    });
  };

  // Quick amount buttons
  const quickAmounts = [25, 50, 100, 250, 500, 1000];

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <Cpu className="w-12 h-12 text-emerald-500 animate-pulse" />
            <div className="absolute inset-0 w-12 h-12 rounded-full bg-emerald-500/20 animate-ping" />
          </div>
          <span className="text-muted-foreground font-medium">Loading mining rig...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-emerald-950/10 pb-24">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-background/95 backdrop-blur-xl border-b border-border/50">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={onBack} className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-5 h-5" />
            <span className="font-bold text-foreground text-lg flex items-center gap-2">
              <span className="text-2xl">⛏️</span> Mining Rig
            </span>
          </button>
          <div className="flex items-center gap-2 bg-gradient-to-r from-primary/10 to-primary/5 px-4 py-2 rounded-full border border-primary/20">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="font-bold text-lg">${balance.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-5 space-y-5">
        {/* Mining Terminal */}
        <MiningTerminal 
          isActive={isActiveMining}
          hashRate={currentHashRate}
          blockNumber={blockNumber}
          earnings={totalEarned}
          poolHashRate={poolHashRate}
        />

        {/* Quick Stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 border border-emerald-500/20 rounded-2xl p-3.5 text-center">
            <Server className="w-5 h-5 text-emerald-400 mx-auto mb-1.5" />
            <div className="text-lg font-bold font-mono text-emerald-400">{formatHashRate(currentHashRate)}</div>
            <div className="text-[10px] text-muted-foreground font-medium">Your Power</div>
          </div>
          <div className="bg-gradient-to-br from-amber-500/10 to-amber-500/5 border border-amber-500/20 rounded-2xl p-3.5 text-center">
            <Users className="w-5 h-5 text-amber-400 mx-auto mb-1.5" />
            <div className="text-lg font-bold text-amber-400">{queueCount}</div>
            <div className="text-[10px] text-muted-foreground font-medium">Active Miners</div>
          </div>
          <div className="bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 rounded-2xl p-3.5 text-center">
            <Coins className="w-5 h-5 text-primary mx-auto mb-1.5" />
            <div className="text-lg font-bold text-primary">${totalEarned.toFixed(0)}</div>
            <div className="text-[10px] text-muted-foreground font-medium">Your Earnings</div>
          </div>
        </div>

        {/* Buy Hash Power Section */}
        <div className="bg-gradient-to-br from-card/80 to-card/40 border border-emerald-500/20 rounded-2xl p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-bold text-lg flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-emerald-400" />
              Buy Hash Power
            </h2>
            <div className="flex items-center gap-1.5 text-xs bg-emerald-500/10 text-emerald-400 px-3 py-1.5 rounded-full border border-emerald-500/20">
              <Flame className="w-3 h-3" />
              <span className="font-bold">$1 = 100 H/s</span>
            </div>
          </div>

          {/* Hash Power Display */}
          <div className="bg-gradient-to-br from-emerald-950/60 to-black/60 rounded-xl p-5 mb-5 border border-emerald-500/20">
            <div className="text-center mb-4">
              <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Hash Power You'll Get</div>
              <div className="text-4xl font-bold text-emerald-400 font-mono flex items-center justify-center gap-2">
                <Zap className="w-8 h-8" />
                {formatHashRate(estimatedHashRate)}
              </div>
            </div>

            {/* Amount Input with +/- buttons */}
            <div className="flex items-center gap-3 mb-4">
              <button
                onClick={() => handleAmountChange(amount - 10)}
                disabled={amount <= MIN_AMOUNT}
                className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 hover:bg-emerald-500/30 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Minus className="w-5 h-5" />
              </button>
              
              <div className="flex-1 relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-muted-foreground">$</span>
                <Input
                  type="number"
                  value={amount}
                  onChange={handleInputChange}
                  min={MIN_AMOUNT}
                  max={MAX_AMOUNT}
                  className="h-14 text-center text-3xl font-bold bg-black/40 border-emerald-500/30 rounded-xl pl-10 pr-4 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>
              
              <button
                onClick={() => handleAmountChange(amount + 10)}
                disabled={amount >= MAX_AMOUNT}
                className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 hover:bg-emerald-500/30 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>

            {/* Slider */}
            <div className="px-1 mb-4">
              <Slider
                value={[amount]}
                onValueChange={(values) => handleAmountChange(values[0])}
                min={MIN_AMOUNT}
                max={MAX_AMOUNT}
                step={10}
                className="w-full"
              />
              <div className="flex justify-between text-xs text-muted-foreground mt-2">
                <span>${MIN_AMOUNT}</span>
                <span>${MAX_AMOUNT}</span>
              </div>
            </div>

            {/* Quick Amount Buttons */}
            <div className="grid grid-cols-6 gap-2">
              {quickAmounts.map((amt) => (
                <button
                  key={amt}
                  onClick={() => handleAmountChange(amt)}
                  className={cn(
                    "py-2 rounded-lg text-xs font-bold transition-all duration-200",
                    amount === amt
                      ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/30"
                      : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20"
                  )}
                >
                  ${amt}
                </button>
              ))}
            </div>
          </div>

          {/* Returns Preview */}
          <div className="grid grid-cols-3 gap-3 mb-5">
            <div className="bg-black/30 rounded-xl p-3 text-center border border-border/30">
              <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Investment</div>
              <div className="text-lg font-bold">${amount}</div>
            </div>
            <div className="bg-black/30 rounded-xl p-3 text-center border border-border/30">
              <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Returns</div>
              <div className="text-lg font-bold text-primary">${targetReturn.toFixed(0)}</div>
            </div>
            <div className="bg-emerald-500/10 rounded-xl p-3 text-center border border-emerald-500/20">
              <div className="text-[10px] text-emerald-400/80 uppercase tracking-wider mb-1">Profit</div>
              <div className="text-lg font-bold text-emerald-400 flex items-center justify-center gap-1">
                <TrendingUp className="w-4 h-4" />
                +{((multiplier - 1) * 100).toFixed(0)}%
              </div>
            </div>
          </div>

          {/* Multiplier Info */}
          <div className="flex items-center justify-center gap-4 mb-5 text-xs">
            <div className={cn("px-3 py-1.5 rounded-full border", amount < 300 ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400" : "bg-muted/30 border-border/30 text-muted-foreground")}>
              $10-$299: 150%
            </div>
            <div className={cn("px-3 py-1.5 rounded-full border", amount >= 300 && amount < 1000 ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400" : "bg-muted/30 border-border/30 text-muted-foreground")}>
              $300-$999: 160%
            </div>
            <div className={cn("px-3 py-1.5 rounded-full border", amount >= 1000 ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400" : "bg-muted/30 border-border/30 text-muted-foreground")}>
              $1000+: 170%
            </div>
          </div>

          {/* Start Mining Button */}
          <Button
            onClick={handleInvest}
            disabled={isInvesting || balance < amount || !userId || amount < MIN_AMOUNT}
            className="w-full h-14 bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-600 hover:from-emerald-500 hover:to-emerald-400 text-white font-bold text-lg shadow-xl shadow-emerald-500/30 transition-all duration-300 hover:shadow-emerald-500/40 hover:scale-[1.02] active:scale-[0.98] rounded-xl"
          >
            {isInvesting ? (
              <div className="flex items-center gap-2">
                <Cpu className="w-5 h-5 animate-spin" />
                Deploying Miners...
              </div>
            ) : !userId ? (
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5" />
                Login to Start Mining
              </div>
            ) : balance < amount ? (
              "Insufficient Balance"
            ) : (
              <div className="flex items-center gap-2">
                <Zap className="w-5 h-5" />
                Buy {formatHashRate(estimatedHashRate)} for ${amount}
              </div>
            )}
          </Button>
        </div>

        {/* Active Mining Sessions */}
        {activeInvestments.length > 0 && (
          <div className="bg-card/50 border border-emerald-500/20 rounded-2xl p-5 backdrop-blur-sm">
            <h3 className="font-bold mb-4 flex items-center gap-2 text-lg">
              <Activity className="w-5 h-5 text-emerald-400" />
              Your Mining Rigs
              <span className="ml-auto text-xs bg-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded-full font-bold">
                {activeInvestments.length} Active
              </span>
            </h3>
            
            <div className="space-y-3">
              {activeInvestments.map((inv) => {
                const progress = (inv.amount_paid / inv.target_payout) * 100;
                
                return (
                  <div key={inv.id} className="bg-gradient-to-br from-emerald-950/50 to-black/50 rounded-xl p-4 border border-emerald-500/20">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shadow-lg shadow-emerald-400/50" />
                        <span className="font-bold text-emerald-400">{formatHashRate(inv.hash_rate)}</span>
                      </div>
                      <span className="text-xs text-muted-foreground bg-muted/50 px-2.5 py-1 rounded-full font-medium">
                        Queue #{inv.queue_position || "..."}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-3 bg-black/50 rounded-full overflow-hidden mb-2 border border-emerald-500/10">
                      <div 
                        className="h-full bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-400 rounded-full transition-all duration-700 relative overflow-hidden"
                        style={{ width: `${Math.min(progress, 100)}%` }}
                      >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shimmer" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-sm mb-3">
                      <span className="text-muted-foreground font-mono">
                        ${inv.amount_paid.toFixed(2)} / ${inv.target_payout.toFixed(2)}
                      </span>
                      <span className="text-emerald-400 font-bold">{progress.toFixed(1)}%</span>
                    </div>

                    {inv.amount_paid > 0 && (
                      <Button
                        onClick={() => handleWithdraw(inv.id, inv.amount_paid)}
                        className="w-full bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 h-11 font-bold rounded-lg shadow-lg shadow-emerald-500/20"
                      >
                        <DollarSign className="w-4 h-4 mr-2" />
                        Collect ${inv.amount_paid.toFixed(2)}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Completed Sessions */}
        {completedInvestments.length > 0 && (
          <div className="bg-card/50 border border-border/50 rounded-2xl overflow-hidden">
            <button
              onClick={() => setShowDetails(!showDetails)}
              className="w-full p-4 flex items-center justify-between hover:bg-muted/30 transition-colors"
            >
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-emerald-500" />
                <span className="font-bold">Completed Mining</span>
                <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">
                  {completedInvestments.length}
                </span>
              </div>
              {showDetails ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            </button>
            
            {showDetails && (
              <div className="p-4 pt-0 space-y-2 max-h-48 overflow-y-auto">
                {completedInvestments.slice(0, 10).map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between py-2.5 px-3 bg-muted/30 rounded-lg text-sm">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-emerald-500" />
                      <span className="text-muted-foreground">{formatHashRate(inv.hash_rate)}</span>
                    </div>
                    <span className="text-emerald-400 font-bold">+${(inv.target_payout - inv.amount).toFixed(0)}</span>
                  </div>
                ))}
              </div>
            )}
            
            {totalEarned > 0 && (
              <div className="p-4 border-t border-border/50 flex items-center justify-between bg-gradient-to-r from-emerald-500/5 to-transparent">
                <span className="text-muted-foreground font-medium">Total Earnings</span>
                <span className="font-bold text-emerald-400 text-xl">${totalEarned.toFixed(2)}</span>
              </div>
            )}
          </div>
        )}

        {/* How It Works */}
        <div className="bg-gradient-to-br from-muted/30 to-muted/10 rounded-2xl p-5 border border-border/30">
          <h4 className="font-bold mb-3 flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            How Mining Works
          </h4>
          <div className="space-y-2.5">
            {[
              { icon: "💰", text: "Buy hash power with any amount you want" },
              { icon: "⛏️", text: "Your miner joins the pool and starts working" },
              { icon: "📈", text: "Earnings accumulate from pool rewards" },
              { icon: "💸", text: "Collect earnings anytime they're available" },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3 text-sm text-muted-foreground">
                <span className="text-lg">{item.icon}</span>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Login Prompt */}
      {!userId && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-background via-background to-transparent">
          <Button 
            onClick={onBack} 
            className="w-full h-14 bg-gradient-to-r from-emerald-600 to-emerald-500 text-white font-bold text-lg shadow-xl shadow-emerald-500/30 rounded-xl"
          >
            <Shield className="w-5 h-5 mr-2" />
            Login to Start Mining
          </Button>
        </div>
      )}
    </div>
  );
};
