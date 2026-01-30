import { Lock, Unlock, AlertTriangle, Wallet } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { formatNumber } from "@/lib/formatNumber";

interface CollateralSliderProps {
  maxBalance: number;
  collateralAmount: number;
  setCollateralAmount: (value: number) => void;
  ltvRatio?: number;
}

export const CollateralSlider = ({
  maxBalance,
  collateralAmount,
  setCollateralAmount,
  ltvRatio = 0.75,
}: CollateralSliderProps) => {
  const availableLoan = collateralAmount * ltvRatio;

  return (
    <div className="space-y-4">
      {/* Available Balance */}
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground flex items-center gap-1.5">
          <Wallet className="w-3.5 h-3.5" />
          Available
        </span>
        <span className="font-bold tabular-nums">${formatNumber(maxBalance)}</span>
      </div>

      {/* Slider */}
      <div className="space-y-2">
        <Slider
          value={[collateralAmount]}
          onValueChange={([value]) => setCollateralAmount(value)}
          max={maxBalance}
          step={10}
          className="py-4"
        />
        
        {/* Scale */}
        <div className="flex justify-between text-[10px] text-muted-foreground px-1">
          <span>$0</span>
          <span>${formatNumber(maxBalance / 2)}</span>
          <span>${formatNumber(maxBalance)}</span>
        </div>
      </div>

      {/* Result */}
      <div className="p-4 rounded-lg bg-indigo-500/10 border border-indigo-500/20 space-y-3">
        <div className="flex justify-between items-center">
          <span className="text-sm text-muted-foreground flex items-center gap-2">
            <Lock className="w-3.5 h-3.5" />
            Collateral
          </span>
          <span className="font-bold tabular-nums">${formatNumber(collateralAmount)}</span>
        </div>
        
        <div className="h-px bg-border/50" />
        
        <div className="flex justify-between items-center">
          <span className="text-sm font-medium flex items-center gap-2 text-emerald-400">
            <Unlock className="w-3.5 h-3.5" />
            Borrow Limit
          </span>
          <span className="text-xl font-bold text-emerald-400 tabular-nums">${formatNumber(availableLoan)}</span>
        </div>
        
        <p className="text-[10px] text-muted-foreground text-center">
          {(ltvRatio * 100).toFixed(0)}% LTV
        </p>
      </div>

      {/* Warning */}
      {collateralAmount > 0 && (
        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <p className="text-xs text-muted-foreground">
            Late repayment forfeits collateral
          </p>
        </div>
      )}
    </div>
  );
};