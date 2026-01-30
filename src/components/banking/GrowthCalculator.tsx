import { DollarSign } from "lucide-react";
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
  { days: 7, bonus: 0, label: "7d" },
  { days: 30, bonus: 0.5, label: "30d" },
  { days: 90, bonus: 1, label: "90d" },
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
    <div className="space-y-4">
      {/* Amount Input */}
      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
          <DollarSign className="w-3.5 h-3.5" />
          Amount
        </label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-lg font-bold text-muted-foreground">$</span>
          <Input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="pl-8 pr-16 h-12 text-xl font-bold bg-background border-border focus:border-emerald-500 rounded-lg"
          />
          <button 
            onClick={() => setAmount(maxAmount.toString())}
            className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/15 hover:bg-emerald-500/25 rounded transition-colors"
          >
            MAX
          </button>
        </div>
      </div>

      {/* Duration Selection */}
      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Duration</label>
        <div className="grid grid-cols-3 gap-2">
          {durations.map((d) => (
            <button
              key={d.days}
              onClick={() => setSelectedDuration(d.days)}
              className={`p-3 rounded-lg border transition-all ${
                selectedDuration === d.days
                  ? "bg-emerald-500/15 border-emerald-500/40"
                  : "bg-card border-border hover:border-emerald-500/30"
              }`}
            >
              <p className="font-bold text-sm">{d.label}</p>
              <p className="text-[10px] text-muted-foreground">{currentAPY + d.bonus}%</p>
            </button>
          ))}
        </div>
      </div>

      {/* Projection */}
      <div className="p-3 rounded-lg bg-muted/30 border border-border space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Deposit</span>
          <span className="font-medium tabular-nums">${formatNumber(numAmount)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Earnings ({totalAPY}%)</span>
          <span className="font-medium text-emerald-400 tabular-nums">+${formatNumber(projectedEarnings)}</span>
        </div>
        <div className="h-px bg-border" />
        <div className="flex justify-between">
          <span className="text-sm font-medium">Total</span>
          <span className="text-lg font-bold text-emerald-400 tabular-nums">${formatNumber(numAmount + projectedEarnings)}</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">Maturity</span>
          <span className="font-medium">{maturityDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
        </div>
      </div>

      {/* Deposit Button */}
      <Button 
        onClick={onDeposit}
        disabled={isLoading || !amount || numAmount <= 0 || numAmount > maxAmount}
        className="w-full h-12 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-lg transition-all disabled:opacity-50"
      >
        {isLoading ? "Processing..." : "Deposit"}
      </Button>
    </div>
  );
};