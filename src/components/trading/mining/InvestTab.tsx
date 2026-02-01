import { useState, useEffect } from 'react';
import { DollarSign, Zap, Target, TrendingUp, Crown, Star, Sparkles, Cpu, Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import { 
  INVESTMENT_PACKAGES, 
  getMultiplierForAmount, 
  getHashRateForAmount,
  formatHashRate 
} from './types';
import { MiningParticles, MiningGPUCard, AnimatedHashRate } from './MiningVisuals';

interface InvestTabProps {
  balance: number;
  queueCount: number;
  isInvesting: boolean;
  onInvest: (amount: number) => Promise<boolean>;
}

export const InvestTab = ({ balance, queueCount, isInvesting, onInvest }: InvestTabProps) => {
  const [customAmount, setCustomAmount] = useState(100);
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);

  const multiplier = getMultiplierForAmount(customAmount);
  const targetReturn = customAmount * multiplier;
  const hashRate = getHashRateForAmount(customAmount);

  const handleInvest = async (amount: number) => {
    const success = await onInvest(amount);
    if (success) {
      setSelectedPackage(null);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    }
  };

  return (
    <div className="space-y-6 pb-24">
      {/* Mining Rig Preview */}
      <div className="relative bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 rounded-2xl p-5 border border-zinc-700 overflow-hidden">
        <MiningParticles isActive={true} intensity={0.5} />
        
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-4">
            <Cpu className="w-5 h-5 text-amber-400" />
            <span className="font-semibold text-foreground">Mining Rig Preview</span>
            <div className="ml-auto flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs text-emerald-400">Ready</span>
            </div>
          </div>

          {/* GPU Cards preview */}
          <div className="grid grid-cols-2 gap-2 mb-4">
            <MiningGPUCard 
              hashRate={hashRate * 0.5} 
              temperature={62} 
              isActive={true}
              label="GPU 0"
            />
            <MiningGPUCard 
              hashRate={hashRate * 0.5} 
              temperature={65} 
              isActive={true}
              label="GPU 1"
            />
          </div>

          <div className="flex items-center justify-between bg-black/30 rounded-lg p-3">
            <div className="text-center">
              <div className="text-xs text-zinc-400 mb-1">Total Hash Rate</div>
              <AnimatedHashRate value={hashRate} className="text-lg font-bold text-emerald-400" />
            </div>
            <div className="text-center">
              <div className="text-xs text-zinc-400 mb-1">Expected Return</div>
              <div className="text-lg font-bold text-amber-400">${targetReturn.toFixed(0)}</div>
            </div>
            <div className="text-center">
              <div className="text-xs text-zinc-400 mb-1">ROI</div>
              <div className="text-lg font-bold text-foreground">{(multiplier * 100).toFixed(0)}%</div>
            </div>
          </div>
        </div>
      </div>

      {/* Custom Amount Card */}
      <div className="bg-gradient-to-br from-primary/10 via-primary/5 to-transparent border border-primary/20 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
            <DollarSign className="w-4 h-4 text-primary" />
          </div>
          <span className="font-semibold text-foreground">Investment Amount</span>
        </div>

        <div className="mb-6">
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-4xl font-bold text-foreground">${customAmount.toLocaleString()}</span>
            <span className="text-sm text-muted-foreground">
              Min $1 • Max $10,000
            </span>
          </div>
          
          <Slider
            value={[customAmount]}
            onValueChange={(v) => setCustomAmount(v[0])}
            min={1}
            max={10000}
            step={1}
            className="mb-4"
          />

          {/* Quick select buttons */}
          <div className="flex gap-2">
            {[10, 50, 100, 500, 1000].map((amt) => (
              <button
                key={amt}
                onClick={() => setCustomAmount(amt)}
                className={cn(
                  "flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors",
                  customAmount === amt
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/50 text-muted-foreground hover:bg-muted"
                )}
              >
                ${amt}
              </button>
            ))}
          </div>
        </div>

        {/* ROI Preview */}
        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className="bg-background/50 rounded-xl p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-emerald-400 mb-1">
              <TrendingUp className="w-3 h-3" />
              <span className="text-xs font-medium">Return</span>
            </div>
            <div className="font-bold text-foreground">${targetReturn.toFixed(0)}</div>
            <div className="text-xs text-emerald-400">{(multiplier * 100).toFixed(0)}%</div>
          </div>
          
          <div className="bg-background/50 rounded-xl p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-blue-400 mb-1">
              <Zap className="w-3 h-3" />
              <span className="text-xs font-medium">Hash Rate</span>
            </div>
            <div className="font-bold text-foreground">{formatHashRate(hashRate)}</div>
          </div>
          
          <div className="bg-background/50 rounded-xl p-3 text-center">
            <div className="flex items-center justify-center gap-1 text-amber-400 mb-1">
              <Target className="w-3 h-3" />
              <span className="text-xs font-medium">Queue</span>
            </div>
            <div className="font-bold text-foreground">#{queueCount + 1}</div>
          </div>
        </div>

        <Button
          onClick={() => handleInvest(customAmount)}
          disabled={isInvesting || balance < customAmount}
          className="w-full h-14 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-bold text-lg relative overflow-hidden group"
        >
          {isInvesting ? (
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Starting Mining...
            </div>
          ) : (
            <>
              <Cpu className="w-5 h-5 mr-2" />
              Start Mining ${customAmount.toLocaleString()}
            </>
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
        </Button>
      </div>

      {/* Divider */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-border" />
        <span className="text-sm text-muted-foreground flex items-center gap-2">
          <Activity className="w-4 h-4" />
          Mining Packages
        </span>
        <div className="flex-1 h-px bg-border" />
      </div>

      {/* Quick Packages */}
      <div className="grid grid-cols-3 gap-2">
        {INVESTMENT_PACKAGES.slice(0, 3).map((pkg) => (
          <button
            key={pkg.id}
            onClick={() => handleInvest(pkg.amount)}
            disabled={isInvesting || balance < pkg.amount}
            className={cn(
              "relative p-4 rounded-xl border transition-all",
              "bg-card hover:bg-accent/50",
              "border-border hover:border-primary/50",
              pkg.popular && "border-primary/30 bg-primary/5"
            )}
          >
            {pkg.popular && (
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-primary rounded-full">
                <span className="text-[10px] font-bold text-primary-foreground">HOT</span>
              </div>
            )}
            <div className="text-xl font-bold text-foreground">${pkg.amount}</div>
            <div className="text-xs text-emerald-400">{(pkg.multiplier * 100).toFixed(0)}%</div>
            <div className="text-xs text-muted-foreground mt-1">{formatHashRate(pkg.hashRate)}</div>
          </button>
        ))}
      </div>

      {/* Premium Package */}
      <div
        onClick={() => !isInvesting && balance >= 300 && handleInvest(300)}
        className={cn(
          "relative p-5 rounded-2xl border-2 cursor-pointer transition-all overflow-hidden",
          "bg-gradient-to-br from-amber-500/10 via-orange-500/5 to-transparent",
          "border-amber-500/30 hover:border-amber-500/50",
          (isInvesting || balance < 300) && "opacity-50 cursor-not-allowed"
        )}
      >
        <MiningParticles isActive={true} intensity={0.3} />
        
        <div className="relative z-10">
          <div className="absolute top-0 right-0">
            <Star className="w-6 h-6 text-amber-400 fill-amber-400" />
          </div>
          
          <div className="flex items-center gap-2 mb-2">
            <span className="text-lg font-bold text-foreground">Premium Mining Rig</span>
          </div>
          
          <div className="flex items-baseline gap-2 mb-3">
            <span className="text-3xl font-bold text-foreground">$300</span>
            <span className="text-emerald-400 font-semibold">→ $480</span>
            <span className="text-sm text-amber-400 font-bold">(160% ROI)</span>
          </div>
          
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>{formatHashRate(40000)}</span>
            </div>
            <span className="px-2 py-0.5 bg-amber-500/20 rounded-full text-xs font-medium text-amber-400">
              Priority Queue
            </span>
          </div>
        </div>
      </div>

      {/* Elite Package */}
      <div
        onClick={() => !isInvesting && balance >= 1000 && handleInvest(1000)}
        className={cn(
          "relative p-5 rounded-2xl border-2 cursor-pointer transition-all overflow-hidden",
          "bg-gradient-to-br from-purple-500/10 via-pink-500/5 to-transparent",
          "border-purple-500/30 hover:border-purple-500/50",
          (isInvesting || balance < 1000) && "opacity-50 cursor-not-allowed"
        )}
      >
        <MiningParticles isActive={true} intensity={0.4} />
        
        <div className="relative z-10">
          <div className="absolute top-0 right-0 flex items-center gap-1">
            <Crown className="w-6 h-6 text-purple-400" />
            <span className="text-xs font-bold text-purple-400 bg-purple-500/20 px-1.5 py-0.5 rounded">VIP</span>
          </div>
          
          <div className="flex items-center gap-2 mb-2">
            <span className="text-lg font-bold text-foreground">Elite Mining Farm</span>
          </div>
          
          <div className="flex items-baseline gap-2 mb-3">
            <span className="text-3xl font-bold text-foreground">$1,000</span>
            <span className="text-emerald-400 font-semibold">→ $1,700</span>
            <span className="text-sm text-purple-400 font-bold">(170% ROI)</span>
          </div>
          
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <Zap className="w-4 h-4 text-purple-400" />
              <span>{formatHashRate(150000)}</span>
            </div>
            <div className="flex items-center gap-1">
              <Sparkles className="w-4 h-4 text-purple-400" />
              <span>Priority Payouts</span>
            </div>
          </div>
        </div>
      </div>

      {/* Balance reminder */}
      <div className="text-center text-sm text-muted-foreground bg-muted/30 rounded-lg py-3">
        Your balance: <span className="text-foreground font-bold">${balance.toFixed(2)}</span>
      </div>

      {/* Success toast */}
      {showSuccess && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 animate-fade-in">
          <div className="bg-emerald-500 text-white px-6 py-3 rounded-xl shadow-2xl flex items-center gap-2">
            <Cpu className="w-5 h-5" />
            <span className="font-medium">Mining started successfully!</span>
          </div>
        </div>
      )}
    </div>
  );
};
