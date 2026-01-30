import { DollarSign, TrendingUp, Calendar, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/formatNumber";

interface GrowthCalculatorProps {
  amount: string;
  setAmount: (value: string) => void;
  selectedDuration: number;
  setSelectedDuration: (days: number) => void;
  maxAmount: number;
  onDeposit: () => void;
  isLoading: boolean;
  currentAPY: number;
}

const durations = [
  { days: 7, bonus: 0, label: "7 Days" },
  { days: 30, bonus: 0.5, label: "30 Days" },
  { days: 90, bonus: 1, label: "90 Days" },
];

export const GrowthCalculator = ({
  amount,
  setAmount,
  selectedDuration,
  setSelectedDuration,
  maxAmount,
  onDeposit,
  isLoading,
  currentAPY,
}: GrowthCalculatorProps) => {
  const duration = durations.find(d => d.days === selectedDuration);
  const totalAPY = currentAPY + (duration?.bonus || 0);
  const dailyRate = totalAPY / 365 / 100;
  const numAmount = parseFloat(amount) || 0;
  const projectedEarnings = numAmount * dailyRate * selectedDuration;
  const maturityDate = new Date();
  maturityDate.setDate(maturityDate.getDate() + selectedDuration);

  return (
    <div className="space-y-5">
      {/* Amount Input */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground flex items-center gap-2">
          <DollarSign className="w-4 h-4" />
          Deposit Amount
        </label>
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-muted-foreground">$</span>
          <Input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="pl-10 pr-16 h-14 text-2xl font-bold bg-background/60 border-blue-500/30 focus:border-emerald-500 rounded-xl"
          />
          <button 
            onClick={() => setAmount(maxAmount.toString())}
            className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1 text-xs font-bold text-emerald-400 bg-emerald-500/20 hover:bg-emerald-500/30 rounded-lg transition-colors"
          >
            MAX
          </button>
        </div>
      </div>

      {/* Duration Selection */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-muted-foreground flex items-center gap-2">
          <Calendar className="w-4 h-4" />
          Lock Period
        </label>
        <div className="grid grid-cols-3 gap-3">
          {durations.map((d) => (
            <button
              key={d.days}
              onClick={() => setSelectedDuration(d.days)}
              className={`relative p-4 rounded-xl border-2 transition-all duration-200 ${
                selectedDuration === d.days
                  ? "bg-gradient-to-br from-emerald-500/20 to-blue-500/10 border-emerald-500 shadow-lg shadow-emerald-500/20"
                  : "bg-card/50 border-border hover:border-emerald-500/50 hover:bg-card"
              }`}
            >
              {d.bonus > 0 && (
                <div className="absolute -top-2 -right-2 px-2 py-0.5 bg-emerald-500 text-white text-[10px] font-bold rounded-full flex items-center gap-0.5">
                  <Sparkles className="w-2.5 h-2.5" />
                  +{d.bonus}%
                </div>
              )}
              <p className="font-bold text-lg">{d.label}</p>
              <p className="text-xs text-muted-foreground">{currentAPY + d.bonus}% APY</p>
            </button>
          ))}
        </div>
      </div>

      {/* Projected Earnings Card */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-blue-500/10 border border-emerald-500/30">
        <div className="flex items-center gap-2 mb-4">
          <div className="p-2 rounded-lg bg-emerald-500/20">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
          </div>
          <span className="font-semibold text-foreground">Projected Earnings</span>
        </div>
        
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Principal</span>
            <span className="font-semibold">${formatNumber(numAmount)}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Interest ({totalAPY}% APY)</span>
            <span className="font-semibold text-emerald-400">+${formatNumber(projectedEarnings)}</span>
          </div>
          <div className="h-px bg-border" />
          <div className="flex justify-between items-center">
            <span className="font-medium">Final Amount</span>
            <span className="text-xl font-bold text-emerald-400">${formatNumber(numAmount + projectedEarnings)}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-muted-foreground">Maturity Date</span>
            <span className="font-medium">{maturityDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
          </div>
        </div>
      </div>

      {/* Deposit Button */}
      <Button 
        onClick={onDeposit}
        disabled={isLoading || !amount || numAmount <= 0 || numAmount > maxAmount}
        className="w-full h-14 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-bold text-lg rounded-xl shadow-lg shadow-emerald-500/30 transition-all hover:shadow-emerald-500/40 hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100"
      >
        {isLoading ? "Processing..." : "💚 Deposit & Earn"}
      </Button>
    </div>
  );
};
