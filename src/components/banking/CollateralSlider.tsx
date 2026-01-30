import { Lock, Unlock, AlertTriangle } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { formatNumber } from "@/lib/formatNumber";

interface CollateralSliderProps {
  maxBalance: number;
  collateralAmount: number;
  setCollateralAmount: (value: number) => void;
  ltvRatio?: number; // Default 75%
}

export const CollateralSlider = ({
  maxBalance,
  collateralAmount,
  setCollateralAmount,
  ltvRatio = 0.75,
}: CollateralSliderProps) => {
  const availableLoan = collateralAmount * ltvRatio;
  const percentage = maxBalance > 0 ? (collateralAmount / maxBalance) * 100 : 0;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-indigo-500/20">
            <Lock className="w-4 h-4 text-indigo-400" />
          </div>
          <span className="font-semibold text-foreground">Collateral (জামানত)</span>
        </div>
        <span className="text-sm text-muted-foreground">
          Balance: ${formatNumber(maxBalance)}
        </span>
      </div>

      {/* Slider */}
      <div className="space-y-3">
        <Slider
          value={[collateralAmount]}
          onValueChange={([value]) => setCollateralAmount(value)}
          max={maxBalance}
          step={10}
          className="py-4"
        />
        
        {/* Scale */}
        <div className="flex justify-between text-xs text-muted-foreground px-1">
          <span>$0</span>
          <span>${formatNumber(maxBalance / 2)}</span>
          <span>${formatNumber(maxBalance)}</span>
        </div>
      </div>

      {/* Collateral Stats Card */}
      <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-indigo-500/30 space-y-3">
        <div className="flex justify-between items-center">
          <span className="text-muted-foreground flex items-center gap-2">
            <Lock className="w-3.5 h-3.5" />
            Collateral Locked
          </span>
          <span className="font-bold text-lg">${formatNumber(collateralAmount)}</span>
        </div>
        
        <div className="flex justify-between items-center">
          <span className="text-muted-foreground">LTV Ratio</span>
          <span className="font-semibold text-indigo-400">{ltvRatio * 100}%</span>
        </div>
        
        <div className="h-px bg-border/50" />
        
        <div className="flex justify-between items-center">
          <span className="font-medium flex items-center gap-2">
            <Unlock className="w-3.5 h-3.5 text-emerald-400" />
            Available Loan
          </span>
          <span className="text-2xl font-bold text-emerald-400">${formatNumber(availableLoan)}</span>
        </div>
      </div>

      {/* Warning */}
      {collateralAmount > 0 && (
        <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground">
            <span className="text-amber-400 font-semibold">Warning:</span> If you fail to repay the loan by the due date, your collateral of ${formatNumber(collateralAmount)} will be automatically liquidated.
          </p>
        </div>
      )}
    </div>
  );
};
