import { useState, useEffect, useCallback, useRef } from "react";
import { ArrowLeft, DollarSign, Zap, Users, TrendingUp, Cpu, Wallet, Activity, Server, HardDrive } from "lucide-react";
import { Button } from "@/components/ui/button";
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
        `[${time}] SHARE: Submitted share accepted (${Math.floor(Math.random() * 5) + 1}/5)`,
        `[${time}] POOL: Difficulty adjusted to ${(Math.random() * 1000000).toFixed(0)}`,
        `[${time}] WALLET: Pending payout +$${(Math.random() * 0.001).toFixed(6)}`,
        `[${time}] STRATUM: Keep-alive sent`,
      ];
      
      return logTypes[Math.floor(Math.random() * logTypes.length)];
    };

    const interval = setInterval(() => {
      setLogs(prev => {
        const newLogs = [...prev, generateLog()];
        return newLogs.slice(-12); // Keep last 12 logs
      });
    }, 2000 + Math.random() * 1500);

    // Initial logs
    const time = currentTime.toTimeString().slice(0, 8);
    setLogs([
      `[${time}] INIT: Connecting to mining pool...`,
      `[${time}] AUTH: Worker authenticated successfully`,
      `[${time}] STRATUM: Subscribed to pool stratum+tcp://pool.nexus.io:3333`,
      `[${time}] MINER: Starting GPU mining threads...`,
    ]);

    return () => clearInterval(interval);
  }, [isActive, hashRate, currentTime]);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div className="bg-black/90 rounded-xl border border-emerald-500/30 overflow-hidden">
      {/* Terminal Header */}
      <div className="bg-emerald-900/30 px-4 py-2 flex items-center justify-between border-b border-emerald-500/20">
        <div className="flex items-center gap-2">
          <div className={cn(
            "w-2 h-2 rounded-full",
            isActive ? "bg-emerald-400 animate-pulse" : "bg-gray-500"
          )} />
          <span className="text-emerald-400 text-xs font-mono font-bold">
            {isActive ? "MINING ACTIVE" : "OFFLINE"}
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono">
          <div className="text-emerald-400/70">
            <span className="text-emerald-400">{formatHashRate(hashRate)}</span>
          </div>
          <div className="text-amber-400/70">
            Block: <span className="text-amber-400">#{blockNumber.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Pool Stats Bar */}
      <div className="bg-emerald-900/10 px-4 py-2 flex items-center justify-between border-b border-emerald-500/10 text-xs font-mono">
        <div className="flex items-center gap-4">
          <span className="text-muted-foreground">Pool Hashrate:</span>
          <span className="text-emerald-400">{formatHashRate(poolHashRate)}</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-muted-foreground">Your Share:</span>
          <span className="text-amber-400">{poolHashRate > 0 ? ((hashRate / poolHashRate) * 100).toFixed(4) : 0}%</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-muted-foreground">Earnings:</span>
          <span className="text-emerald-400">${earnings.toFixed(2)}</span>
        </div>
      </div>

      {/* Terminal Output */}
      <div 
        ref={terminalRef}
        className="p-4 h-48 overflow-y-auto font-mono text-xs scrollbar-thin scrollbar-thumb-emerald-500/20"
      >
        {logs.map((log, i) => (
          <div 
            key={i} 
            className={cn(
              "mb-1 transition-all",
              log.includes("SHARE") && "text-emerald-400",
              log.includes("BLOCK") && "text-amber-400",
              log.includes("ERROR") && "text-red-400",
              log.includes("WALLET") && "text-primary",
              !log.includes("SHARE") && !log.includes("BLOCK") && !log.includes("ERROR") && !log.includes("WALLET") && "text-emerald-400/70"
            )}
          >
            {log}
          </div>
        ))}
        <div className="text-emerald-400 animate-pulse">Mining in progress...█</div>
      </div>
    </div>
  );
};

export const MiningPage = ({ onBack, userId, balance, onBalanceChange }: MiningPageProps) => {
  const [amount, setAmount] = useState(100);
  const [blockNumber, setBlockNumber] = useState(867323);

  const {
    activeInvestments,
    completedInvestments,
    poolStats,
    queueCount,
    isLoading,
    isInvesting,
    totalInvested,
    totalEarned,
    invest,
    withdraw,
  } = useInvestmentQueue(userId);

  // Calculate current hash rate from active investments
  const currentHashRate = activeInvestments.reduce((sum, inv) => sum + inv.hash_rate, 0);
  const poolHashRate = poolStats?.global_hash_rate || 0;
  const isActiveMining = activeInvestments.length > 0;

  // Simulate block number increment
  useEffect(() => {
    if (!isActiveMining) return;
    const interval = setInterval(() => {
      setBlockNumber(prev => prev + Math.floor(Math.random() * 3));
    }, 10000);
    return () => clearInterval(interval);
  }, [isActiveMining]);

  // Calculate returns
  const getMultiplier = (amt: number) => {
    if (amt >= 1000) return 1.7;
    if (amt >= 300) return 1.6;
    return 1.5;
  };
  
  const multiplier = getMultiplier(amount);
  const targetReturn = amount * multiplier;
  const profit = targetReturn - amount;
  const estimatedHashRate = amount * 100; // 100 H/s per $1

  const handleInvest = async () => {
    const success = await invest(amount, balance, onBalanceChange);
    if (success) {
      setAmount(100);
    }
  };

  const handleWithdraw = async (investmentId: string, amountPaid: number) => {
    await withdraw(investmentId, () => {
      onBalanceChange?.(balance + amountPaid);
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Cpu className="w-10 h-10 text-primary animate-pulse" />
          <span className="text-muted-foreground">Loading mining data...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={onBack} className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-5 h-5" />
            <span className="font-bold text-foreground text-lg">⛏️ Mining</span>
          </button>
          <div className="flex items-center gap-2 bg-card px-3 py-1.5 rounded-full border border-border">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="font-bold">${balance.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-4 space-y-4">
        {/* Mining Terminal - Always visible */}
        <MiningTerminal 
          isActive={isActiveMining}
          hashRate={currentHashRate}
          blockNumber={blockNumber}
          earnings={totalEarned}
          poolHashRate={poolHashRate}
        />

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-card border border-border rounded-xl p-3 text-center">
            <Server className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
            <div className="text-lg font-bold font-mono">{formatHashRate(currentHashRate)}</div>
            <div className="text-[10px] text-muted-foreground">Your Hashrate</div>
          </div>
          <div className="bg-card border border-border rounded-xl p-3 text-center">
            <Users className="w-4 h-4 text-amber-400 mx-auto mb-1" />
            <div className="text-lg font-bold">{queueCount}</div>
            <div className="text-[10px] text-muted-foreground">Active Miners</div>
          </div>
          <div className="bg-card border border-border rounded-xl p-3 text-center">
            <TrendingUp className="w-4 h-4 text-primary mx-auto mb-1" />
            <div className="text-lg font-bold">${(poolStats?.pool_balance || 0).toLocaleString()}</div>
            <div className="text-[10px] text-muted-foreground">Pool Balance</div>
          </div>
        </div>

        {/* Purchase Hash Power */}
        <div className="bg-card border border-border rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-primary" />
              Purchase Hash Power
            </h2>
            <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-full">
              $1 = 100 H/s
            </span>
          </div>

          {/* Amount Display */}
          <div className="text-center mb-4 bg-muted/30 rounded-xl py-4">
            <div className="text-4xl font-bold text-foreground font-mono">${amount.toLocaleString()}</div>
            <div className="text-sm text-muted-foreground mt-1">
              = {formatHashRate(estimatedHashRate)} mining power
            </div>
          </div>

          {/* Slider */}
          <Slider
            value={[amount]}
            onValueChange={(v) => setAmount(v[0])}
            min={10}
            max={5000}
            step={10}
            className="mb-4"
          />

          {/* Quick Amounts */}
          <div className="flex gap-2 mb-5">
            {[50, 100, 500, 1000, 2000].map((amt) => (
              <button
                key={amt}
                onClick={() => setAmount(amt)}
                className={cn(
                  "flex-1 py-2 text-xs font-bold rounded-lg transition-all",
                  amount === amt
                    ? "bg-primary text-primary-foreground shadow-lg"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                )}
              >
                ${amt}
              </button>
            ))}
          </div>

          {/* Return Preview */}
          <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 mb-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">You invest</span>
              <span className="font-bold">${amount.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Hash Power</span>
              <span className="font-bold text-emerald-400">{formatHashRate(estimatedHashRate)}</span>
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Expected Return</span>
              <span className="font-bold text-primary">${targetReturn.toFixed(0)}</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-emerald-500/20">
              <span className="text-sm text-muted-foreground">Profit</span>
              <span className="font-bold text-emerald-400">+${profit.toFixed(0)} ({((multiplier - 1) * 100).toFixed(0)}%)</span>
            </div>
          </div>

          {/* Start Mining Button */}
          <Button
            onClick={handleInvest}
            disabled={isInvesting || balance < amount || !userId}
            className="w-full h-12 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-bold text-base shadow-lg"
          >
            {isInvesting ? (
              <Cpu className="w-5 h-5 animate-spin" />
            ) : !userId ? (
              "Login to Start Mining"
            ) : balance < amount ? (
              "Insufficient Balance"
            ) : (
              <>
                <Zap className="w-5 h-5 mr-2" />
                Start Mining
              </>
            )}
          </Button>
        </div>

        {/* Active Mining Sessions */}
        {activeInvestments.length > 0 && (
          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="font-bold mb-4 flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-400" />
              Active Mining Sessions
            </h3>
            
            <div className="space-y-3">
              {activeInvestments.map((inv) => {
                const progress = (inv.amount_paid / inv.target_payout) * 100;
                return (
                  <div key={inv.id} className="bg-muted/50 rounded-xl p-4 border border-emerald-500/20">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span className="font-bold">{formatHashRate(inv.hash_rate)}</span>
                      </div>
                      <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-full">
                        Queue #{inv.queue_position || "..."}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-3 bg-muted rounded-full overflow-hidden mb-2">
                      <div 
                        className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 rounded-full transition-all duration-500"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-sm mb-3">
                      <span className="text-muted-foreground">
                        ${inv.amount_paid.toFixed(2)} / ${inv.target_payout.toFixed(2)}
                      </span>
                      <span className="text-emerald-400 font-bold">{progress.toFixed(1)}%</span>
                    </div>

                    {inv.amount_paid > 0 && (
                      <Button
                        onClick={() => handleWithdraw(inv.id, inv.amount_paid)}
                        className="w-full bg-emerald-600 hover:bg-emerald-500 h-10 font-bold"
                      >
                        <DollarSign className="w-4 h-4 mr-2" />
                        Withdraw ${inv.amount_paid.toFixed(2)}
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
          <div className="bg-card border border-border rounded-2xl p-5">
            <h3 className="font-bold mb-3 flex items-center gap-2 text-sm">
              <TrendingUp className="w-4 h-4 text-primary" />
              Completed ({completedInvestments.length})
            </h3>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {completedInvestments.slice(0, 5).map((inv) => (
                <div key={inv.id} className="flex items-center justify-between py-2 border-b border-border last:border-0 text-sm">
                  <span className="text-muted-foreground">${inv.amount} invested</span>
                  <span className="text-emerald-400 font-bold">+${(inv.target_payout - inv.amount).toFixed(0)}</span>
                </div>
              ))}
            </div>
            {totalEarned > 0 && (
              <div className="mt-3 pt-3 border-t border-border flex items-center justify-between">
                <span className="text-muted-foreground">Total Earned</span>
                <span className="font-bold text-emerald-400 text-lg">${totalEarned.toFixed(2)}</span>
              </div>
            )}
          </div>
        )}

        {/* How It Works - Simplified */}
        <div className="bg-muted/30 rounded-xl p-4 text-sm">
          <h4 className="font-bold mb-2">How Mining Works</h4>
          <ul className="space-y-1 text-muted-foreground text-xs">
            <li>• Purchase hash power with your wallet balance</li>
            <li>• Your miner joins the pool and starts earning</li>
            <li>• Earnings accumulate in real-time from pool rewards</li>
            <li>• Withdraw anytime once you've earned enough</li>
          </ul>
        </div>
      </div>

      {/* Login Prompt */}
      {!userId && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-background/95 backdrop-blur-sm border-t border-border">
          <Button onClick={onBack} className="w-full h-12 bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
            Login to Start Mining
          </Button>
        </div>
      )}
    </div>
  );
};
