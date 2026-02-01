import { useState, useMemo } from "react";
import { Lock, AlertTriangle, CreditCard, CheckCircle2, Shield, Zap, ChevronDown, Wallet, TrendingUp, Clock, Banknote, Coins, Activity, AlertCircle } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { HoldingWithToken } from "@/types/trading";

interface ActiveLoan {
  id: string;
  amount: number;
  collateral_amount: number;
  duration_days: number;
  interest_rate: number;
  total_repayment: number;
  repayment_date: string;
  created_at: string;
  amount_repaid?: number;
  collateral_type?: string;
  collateral_token_id?: string;
  collateral_token_amount?: number;
  collateral_locked_price?: number;
  health_factor?: number;
  liquidation_price?: number;
}

interface CreditCenterProps {
  userBalance: number;
  creditScore: number;
  userLoans: ActiveLoan[];
  loanAmount: string;
  setLoanAmount: (value: string) => void;
  collateralAmount: number;
  setCollateralAmount: (value: number) => void;
  selectedDuration: number;
  setSelectedDuration: (days: number) => void;
  onBorrow: () => void;
  onBorrowWithToken: (tokenId: string, tokenAmount: number, loanAmount: number) => void;
  onRepayFull: (loanId: string) => void;
  isLoading: boolean;
  loanAPR: number;
  tokenLoanAPR: number;
  userHoldings: HoldingWithToken[];
  collateralType: "balance" | "token";
  setCollateralType: (type: "balance" | "token") => void;
  selectedTokenId: string | null;
  setSelectedTokenId: (id: string | null) => void;
  selectedTokenAmount: number;
  setSelectedTokenAmount: (amount: number) => void;
}

const durations = [
  { days: 7, label: "7 Days", desc: "Quick" },
  { days: 30, label: "30 Days", desc: "Standard" },
  { days: 90, label: "90 Days", desc: "Extended" },
];

const getScoreInfo = (score: number) => {
  if (score >= 750) return { label: "Excellent", color: "text-emerald-400", stroke: "#10b981", bg: "from-emerald-500/20" };
  if (score >= 670) return { label: "Good", color: "text-green-400", stroke: "#22c55e", bg: "from-green-500/20" };
  if (score >= 580) return { label: "Fair", color: "text-amber-400", stroke: "#f59e0b", bg: "from-amber-500/20" };
  return { label: "Poor", color: "text-red-400", stroke: "#ef4444", bg: "from-red-500/20" };
};

const getHealthInfo = (health: number) => {
  if (health >= 1.5) return { label: "Safe", color: "text-emerald-400", bgColor: "bg-emerald-500/20", borderColor: "border-emerald-500/30" };
  if (health >= 1.2) return { label: "Moderate", color: "text-amber-400", bgColor: "bg-amber-500/20", borderColor: "border-amber-500/30" };
  if (health >= 1.0) return { label: "At Risk", color: "text-orange-400", bgColor: "bg-orange-500/20", borderColor: "border-orange-500/30" };
  return { label: "Liquidation", color: "text-red-400", bgColor: "bg-red-500/20", borderColor: "border-red-500/30" };
};

export const CreditCenter = ({
  userBalance,
  creditScore,
  userLoans,
  loanAmount,
  setLoanAmount,
  collateralAmount,
  setCollateralAmount,
  selectedDuration,
  setSelectedDuration,
  onBorrow,
  onBorrowWithToken,
  onRepayFull,
  isLoading,
  loanAPR,
  tokenLoanAPR,
  userHoldings,
  collateralType,
  setCollateralType,
  selectedTokenId,
  setSelectedTokenId,
  selectedTokenAmount,
  setSelectedTokenAmount,
}: CreditCenterProps) => {
  const [showTokenSelector, setShowTokenSelector] = useState(false);
  
  const LTV_RATIO = 0.75;
  const TOKEN_LTV_RATIO = 0.65;
  
  const creditLimit = userBalance * LTV_RATIO;
  const numLoanAmount = parseFloat(loanAmount) || 0;
  
  // Get selected token data
  const selectedToken = useMemo(() => {
    if (!selectedTokenId) return null;
    return userHoldings.find(h => h.token_id === selectedTokenId);
  }, [selectedTokenId, userHoldings]);

  const selectedTokenPrice = selectedToken?.tokens?.current_price || 0;
  const selectedTokenValue = selectedTokenAmount * selectedTokenPrice;
  const tokenCreditLimit = selectedTokenValue * TOKEN_LTV_RATIO;

  // Calculate total token holdings value
  const totalTokenValue = useMemo(() => {
    return userHoldings.reduce((sum, h) => sum + (h.amount * (h.tokens?.current_price || 0)), 0);
  }, [userHoldings]);

  const currentAPR = collateralType === "token" ? tokenLoanAPR : loanAPR;
  const currentLTV = collateralType === "token" ? TOKEN_LTV_RATIO : LTV_RATIO;
  const currentCreditLimit = collateralType === "token" ? tokenCreditLimit : creditLimit;
  
  const requiredCollateral = collateralType === "token" 
    ? numLoanAmount / TOKEN_LTV_RATIO 
    : numLoanAmount / LTV_RATIO;
  
  const hasEnoughBalance = collateralType === "token"
    ? selectedTokenValue >= requiredCollateral
    : userBalance >= requiredCollateral;
  
  const calculateInterest = (amount: number, days: number) => {
    const dailyRate = currentAPR / 365 / 100;
    return amount * dailyRate * days;
  };

  const interest = calculateInterest(numLoanAmount, selectedDuration);
  const totalRepayment = numLoanAmount + interest;
  const scoreInfo = getScoreInfo(creditScore);
  
  // Health factor preview for token loans
  const previewHealthFactor = useMemo(() => {
    if (collateralType !== "token" || numLoanAmount <= 0) return 999;
    return (selectedTokenValue * TOKEN_LTV_RATIO) / numLoanAmount;
  }, [collateralType, selectedTokenValue, numLoanAmount]);

  // Liquidation price preview
  const previewLiquidationPrice = useMemo(() => {
    if (collateralType !== "token" || selectedTokenAmount <= 0 || numLoanAmount <= 0) return 0;
    return numLoanAmount / (selectedTokenAmount * TOKEN_LTV_RATIO);
  }, [collateralType, selectedTokenAmount, numLoanAmount]);

  const scorePercent = ((creditScore - 300) / 550) * 100;

  const handleLoanAmountChange = (value: string) => {
    const val = parseFloat(value) || 0;
    if (val <= currentCreditLimit) {
      setLoanAmount(value);
      if (collateralType === "balance") {
        const neededCollateral = val / LTV_RATIO;
        if (neededCollateral <= userBalance) {
          setCollateralAmount(neededCollateral);
        }
      }
    }
  };

  const handleTokenAmountChange = (value: string) => {
    const val = parseFloat(value) || 0;
    if (selectedToken && val <= selectedToken.amount) {
      setSelectedTokenAmount(val);
    }
  };

  const handleBorrow = () => {
    if (collateralType === "token") {
      if (selectedTokenId && selectedTokenAmount > 0 && numLoanAmount > 0) {
        onBorrowWithToken(selectedTokenId, selectedTokenAmount, numLoanAmount);
      }
    } else {
      if (numLoanAmount > 0 && hasEnoughBalance) {
        setCollateralAmount(requiredCollateral);
        onBorrow();
      }
    }
  };

  const totalDebt = userLoans.reduce((sum, loan) => sum + (loan.total_repayment - (loan.amount_repaid || 0)), 0);

  return (
    <div className="space-y-5 pb-6">
      
      {/* Hero Stats Card with Credit Score */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600/30 via-purple-600/20 to-violet-700/30 border border-violet-500/30 p-5">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-violet-400/10 via-transparent to-transparent" />
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-violet-500/10 rounded-full blur-3xl" />
        
        <div className="relative">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-violet-500/20 backdrop-blur-sm border border-violet-400/30 flex items-center justify-center">
                <CreditCard className="w-6 h-6 text-violet-400" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Credit Center</h2>
                <p className="text-xs text-violet-300/70">Balance + Token Loans</p>
              </div>
            </div>
            
            {/* Mini Credit Score Gauge */}
            <div className="relative">
              <svg className="w-16 h-16" viewBox="0 0 64 64">
                <path
                  d="M 8 48 A 24 24 0 1 1 56 48"
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path
                  d="M 8 48 A 24 24 0 1 1 56 48"
                  fill="none"
                  stroke={scoreInfo.stroke}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={`${scorePercent * 0.94} 94`}
                  style={{ filter: `drop-shadow(0 0 6px ${scoreInfo.stroke}50)` }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
                <span className="text-lg font-bold text-white tabular-nums">{creditScore}</span>
                <span className={cn("text-[8px] font-semibold", scoreInfo.color)}>{scoreInfo.label}</span>
              </div>
            </div>
          </div>
          
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
              <p className="text-2xl font-bold text-white tabular-nums">${formatNumber(creditLimit)}</p>
              <p className="text-[10px] text-violet-300/60 uppercase tracking-wide">Balance Credit</p>
            </div>
            <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
              <p className="text-2xl font-bold text-amber-400 tabular-nums">${formatNumber(totalTokenValue * TOKEN_LTV_RATIO)}</p>
              <p className="text-[10px] text-violet-300/60 uppercase tracking-wide">Token Credit</p>
            </div>
            <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-3 text-center border border-white/5">
              <p className="text-2xl font-bold text-red-400 tabular-nums">${formatNumber(totalDebt)}</p>
              <p className="text-[10px] text-violet-300/60 uppercase tracking-wide">Total Debt</p>
            </div>
          </div>
        </div>
      </div>

      {/* Collateral Type Selector */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => setCollateralType("balance")}
          className={cn(
            "relative p-4 rounded-2xl transition-all border overflow-hidden",
            collateralType === "balance"
              ? "bg-gradient-to-br from-violet-500/20 to-violet-600/10 border-violet-500/50"
              : "bg-white/5 border-white/10 hover:border-white/20"
          )}
        >
          <div className="flex items-center gap-3 mb-2">
            <Wallet className={cn("w-5 h-5", collateralType === "balance" ? "text-violet-400" : "text-white/50")} />
            <span className={cn("font-semibold", collateralType === "balance" ? "text-white" : "text-white/60")}>Balance</span>
          </div>
          <div className="text-left">
            <p className={cn("text-2xl font-bold tabular-nums", collateralType === "balance" ? "text-violet-400" : "text-white/40")}>75%</p>
            <p className="text-xs text-white/40">LTV • {loanAPR}% APR</p>
          </div>
          {collateralType === "balance" && (
            <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-violet-400" />
          )}
        </button>

        <button
          onClick={() => setCollateralType("token")}
          className={cn(
            "relative p-4 rounded-2xl transition-all border overflow-hidden",
            collateralType === "token"
              ? "bg-gradient-to-br from-amber-500/20 to-orange-600/10 border-amber-500/50"
              : "bg-white/5 border-white/10 hover:border-white/20"
          )}
        >
          <div className="flex items-center gap-3 mb-2">
            <Coins className={cn("w-5 h-5", collateralType === "token" ? "text-amber-400" : "text-white/50")} />
            <span className={cn("font-semibold", collateralType === "token" ? "text-white" : "text-white/60")}>Tokens</span>
          </div>
          <div className="text-left">
            <p className={cn("text-2xl font-bold tabular-nums", collateralType === "token" ? "text-amber-400" : "text-white/40")}>65%</p>
            <p className="text-xs text-white/40">LTV • {tokenLoanAPR}% APR</p>
          </div>
          {collateralType === "token" && (
            <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-400" />
          )}
        </button>
      </div>

      {/* Borrow Section */}
      <div className="phantom-card rounded-3xl p-5 space-y-5">
        <div className="flex items-center gap-3 mb-1">
          <div className={cn(
            "w-10 h-10 rounded-xl flex items-center justify-center",
            collateralType === "token" ? "bg-amber-500/20" : "bg-violet-500/20"
          )}>
            <Zap className={cn("w-5 h-5", collateralType === "token" ? "text-amber-400" : "text-violet-400")} />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              {collateralType === "token" ? "Token-Backed Loan" : "Balance-Backed Loan"}
            </p>
            <p className="text-xs text-white/40">
              {collateralType === "token" 
                ? `Lock tokens as collateral (${TOKEN_LTV_RATIO * 100}% LTV)`
                : `Borrow against your balance (${LTV_RATIO * 100}% LTV)`
              }
            </p>
          </div>
        </div>

        {/* Token Selector (only for token collateral) */}
        {collateralType === "token" && (
          <div className="space-y-3">
            <label className="text-xs text-white/50 uppercase tracking-wide px-1">Select Token Collateral</label>
            
            {userHoldings.length === 0 ? (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center">
                <Coins className="w-8 h-8 text-amber-400/50 mx-auto mb-2" />
                <p className="text-sm text-amber-400">No tokens available</p>
                <p className="text-xs text-white/40">Buy tokens to use as collateral</p>
              </div>
            ) : (
              <>
                <button
                  onClick={() => setShowTokenSelector(!showTokenSelector)}
                  className="w-full p-4 rounded-2xl bg-white/5 border border-white/10 hover:border-amber-500/30 transition-all flex items-center justify-between"
                >
                  {selectedToken ? (
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
                        <span className="text-lg">{selectedToken.tokens?.symbol?.charAt(0) || "?"}</span>
                      </div>
                      <div className="text-left">
                        <p className="font-semibold text-white">{selectedToken.tokens?.symbol}</p>
                        <p className="text-xs text-white/50">
                          {formatNumber(selectedToken.amount)} available • ${formatNumber(selectedToken.amount * selectedTokenPrice)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <span className="text-white/50">Select a token...</span>
                  )}
                  <ChevronDown className={cn("w-5 h-5 text-white/40 transition-transform", showTokenSelector && "rotate-180")} />
                </button>

                {showTokenSelector && (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {userHoldings.map((holding) => {
                      const price = holding.tokens?.current_price || 0;
                      const value = holding.amount * price;
                      const isSelected = selectedTokenId === holding.token_id;
                      
                      return (
                        <button
                          key={holding.token_id}
                          onClick={() => {
                            setSelectedTokenId(holding.token_id);
                            setSelectedTokenAmount(holding.amount);
                            setShowTokenSelector(false);
                            // Auto-calculate max loan amount
                            const maxLoan = value * TOKEN_LTV_RATIO;
                            setLoanAmount(maxLoan.toFixed(2));
                          }}
                          className={cn(
                            "w-full p-3 rounded-xl transition-all flex items-center justify-between",
                            isSelected 
                              ? "bg-amber-500/20 border border-amber-500/40"
                              : "bg-white/5 border border-white/5 hover:border-white/20"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-sm font-bold">
                              {holding.tokens?.symbol?.charAt(0) || "?"}
                            </div>
                            <div className="text-left">
                              <p className="font-medium text-white">{holding.tokens?.symbol}</p>
                              <p className="text-xs text-white/40">{formatNumber(holding.amount)} tokens</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-white tabular-nums">${formatNumber(value)}</p>
                            <p className="text-xs text-amber-400">Max ${formatNumber(value * TOKEN_LTV_RATIO)}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedToken && (
                  <div className="space-y-2">
                    <label className="text-xs text-white/50 uppercase tracking-wide px-1">Token Amount to Lock</label>
                    <div className="relative">
                      <Input
                        type="number"
                        value={selectedTokenAmount}
                        onChange={(e) => handleTokenAmountChange(e.target.value)}
                        placeholder="0"
                        className="pr-24 h-14 text-xl font-bold bg-white/5 border-white/10 text-white placeholder:text-white/20 rounded-2xl tabular-nums focus:border-amber-500/50 focus:ring-amber-500/20"
                      />
                      <button 
                        onClick={() => setSelectedTokenAmount(selectedToken.amount)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold text-amber-400 bg-amber-500/20 hover:bg-amber-500/30 rounded-lg transition-colors"
                      >
                        MAX
                      </button>
                    </div>
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs text-white/40">Value: ${formatNumber(selectedTokenValue)}</span>
                      <span className="text-xs text-amber-400">Max Loan: ${formatNumber(tokenCreditLimit)}</span>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Loan Amount Input */}
        <div className="space-y-2">
          <label className="text-xs text-white/50 uppercase tracking-wide px-1">Loan Amount</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-white/30">$</span>
            <Input
              type="number"
              value={loanAmount}
              onChange={(e) => handleLoanAmountChange(e.target.value)}
              placeholder="0"
              className={cn(
                "pl-10 pr-20 h-16 text-3xl font-bold bg-white/5 border-white/10 text-white placeholder:text-white/20 rounded-2xl tabular-nums text-center",
                collateralType === "token" ? "focus:border-amber-500/50 focus:ring-amber-500/20" : "focus:border-violet-500/50 focus:ring-violet-500/20"
              )}
            />
            <button 
              onClick={() => handleLoanAmountChange(currentCreditLimit.toString())}
              className={cn(
                "absolute right-3 top-1/2 -translate-y-1/2 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors",
                collateralType === "token" 
                  ? "text-amber-400 bg-amber-500/20 hover:bg-amber-500/30"
                  : "text-violet-400 bg-violet-500/20 hover:bg-violet-500/30"
              )}
            >
              MAX
            </button>
          </div>
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-white/40">Max borrowable</span>
            <span className="text-xs text-white/60 font-medium tabular-nums">${formatNumber(currentCreditLimit)}</span>
          </div>
        </div>

        {/* Duration Selection */}
        <div className="space-y-2">
          <label className="text-xs text-white/50 uppercase tracking-wide px-1">Repayment Period</label>
          <div className="grid grid-cols-3 gap-2">
            {durations.map((d) => {
              const isSelected = selectedDuration === d.days;
              return (
                <button
                  key={d.days}
                  onClick={() => setSelectedDuration(d.days)}
                  className={cn(
                    "relative py-4 px-2 rounded-2xl transition-all text-center overflow-hidden",
                    isSelected
                      ? collateralType === "token"
                        ? "bg-gradient-to-br from-amber-500/25 to-amber-600/15 border-2 border-amber-500/50 shadow-lg shadow-amber-500/10"
                        : "bg-gradient-to-br from-violet-500/25 to-violet-600/15 border-2 border-violet-500/50 shadow-lg shadow-violet-500/10"
                      : "bg-white/5 border border-white/10 hover:border-white/20 hover:bg-white/8"
                  )}
                >
                  <p className={cn(
                    "text-lg font-bold mb-0.5",
                    isSelected ? "text-white" : "text-white/60"
                  )}>{d.label}</p>
                  <p className={cn(
                    "text-xs",
                    isSelected 
                      ? collateralType === "token" ? "text-amber-300" : "text-violet-300"
                      : "text-white/40"
                  )}>{d.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Health Factor Display (Token loans only) */}
        {collateralType === "token" && numLoanAmount > 0 && selectedTokenAmount > 0 && (
          <div className="space-y-3">
            <div className={cn(
              "p-4 rounded-2xl border",
              getHealthInfo(previewHealthFactor).bgColor,
              getHealthInfo(previewHealthFactor).borderColor
            )}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Activity className={cn("w-5 h-5", getHealthInfo(previewHealthFactor).color)} />
                  <span className="text-sm text-white/70">Health Factor</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn("text-xl font-bold tabular-nums", getHealthInfo(previewHealthFactor).color)}>
                    {previewHealthFactor.toFixed(2)}
                  </span>
                  <span className={cn("text-xs px-2 py-0.5 rounded-full", getHealthInfo(previewHealthFactor).bgColor, getHealthInfo(previewHealthFactor).color)}>
                    {getHealthInfo(previewHealthFactor).label}
                  </span>
                </div>
              </div>
              
              {/* Health bar */}
              <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                <div 
                  className={cn(
                    "h-full transition-all",
                    previewHealthFactor >= 1.5 ? "bg-emerald-500" :
                    previewHealthFactor >= 1.2 ? "bg-amber-500" :
                    previewHealthFactor >= 1.0 ? "bg-orange-500" : "bg-red-500"
                  )}
                  style={{ width: `${Math.min(100, (previewHealthFactor / 2) * 100)}%` }}
                />
              </div>
            </div>

            {/* Liquidation Warning */}
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-red-400 font-medium">Liquidation Price: ${formatNumber(previewLiquidationPrice)}</p>
                <p className="text-xs text-white/40 mt-0.5">
                  If {selectedToken?.tokens?.symbol} drops to this price, your collateral will be seized
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Collateral & Summary */}
        <div className="space-y-3">
          {/* Collateral Info (Balance loans only) */}
          {collateralType === "balance" && (
            <div className={cn(
              "p-4 rounded-2xl flex items-center justify-between",
              numLoanAmount > 0 && !hasEnoughBalance 
                ? "bg-red-500/10 border border-red-500/20" 
                : "bg-white/5 border border-white/10"
            )}>
              <div className="flex items-center gap-3">
                <Lock className={cn("w-5 h-5", numLoanAmount > 0 && !hasEnoughBalance ? "text-red-400" : "text-white/40")} />
                <div>
                  <p className="text-xs text-white/40">Collateral Required</p>
                  <p className="text-sm font-bold text-white tabular-nums">
                    ${numLoanAmount > 0 ? formatNumber(requiredCollateral) : "0.00"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="text-right">
                  <p className="text-[10px] text-white/40">Your Balance</p>
                  <p className="text-xs font-medium text-white/70 tabular-nums">${formatNumber(userBalance)}</p>
                </div>
                {numLoanAmount > 0 && (
                  hasEnoughBalance ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-red-400" />
                  )
                )}
              </div>
            </div>
          )}

          {/* Repayment Summary */}
          <div className={cn(
            "p-4 rounded-2xl border",
            collateralType === "token" 
              ? "bg-gradient-to-r from-amber-500/15 to-orange-500/10 border-amber-500/20"
              : "bg-gradient-to-r from-violet-500/15 to-purple-500/10 border-violet-500/20"
          )}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Banknote className={cn("w-5 h-5", collateralType === "token" ? "text-amber-400" : "text-violet-400")} />
                <span className="text-sm text-white/70">Total Repayment</span>
              </div>
              <span className={cn("text-xl font-bold tabular-nums", collateralType === "token" ? "text-amber-400" : "text-violet-400")}>
                ${numLoanAmount > 0 ? formatNumber(totalRepayment) : "0.00"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-white/40 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Interest ({selectedDuration} days @ {currentAPR}% APR)
              </span>
              <span className="text-sm font-medium text-amber-400 tabular-nums">
                +${numLoanAmount > 0 ? formatNumber(interest) : "0.00"}
              </span>
            </div>
          </div>

          {numLoanAmount > 0 && !hasEnoughBalance && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <p className="text-xs text-red-400">
                {collateralType === "token" 
                  ? "Not enough tokens for this loan amount"
                  : `Insufficient balance. Need $${formatNumber(requiredCollateral - userBalance)} more.`
                }
              </p>
            </div>
          )}
        </div>

        {/* Borrow Button */}
        <button
          onClick={handleBorrow}
          disabled={isLoading || numLoanAmount <= 0 || !hasEnoughBalance || (collateralType === "token" && !selectedTokenId)}
          className={cn(
            "w-full h-14 text-white font-bold rounded-2xl shadow-lg transition-all disabled:opacity-50 disabled:shadow-none active:scale-[0.98] flex items-center justify-center gap-2 text-lg",
            collateralType === "token"
              ? "bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 shadow-amber-500/25"
              : "bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 shadow-violet-500/25"
          )}
        >
          {isLoading ? (
            <>
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <Zap className="w-5 h-5" />
              Get ${numLoanAmount > 0 ? formatNumber(numLoanAmount) : "0"} Now
            </>
          )}
        </button>
        
        <p className="text-[10px] text-white/30 text-center flex items-center justify-center gap-1">
          <Shield className="w-3 h-3" />
          {collateralType === "token" 
            ? "Tokens seized if health factor drops below 1.0"
            : "Collateral auto-forfeits on missed deadline"
          }
        </p>
      </div>

      {/* Active Loans */}
      {userLoans.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-sm font-semibold text-white">Active Loans</span>
            <span className="text-xs text-violet-400 font-medium px-2.5 py-1 bg-violet-500/10 rounded-full border border-violet-500/20">
              {userLoans.length} active
            </span>
          </div>
          
          {userLoans.map((loan) => {
            const dueDate = new Date(loan.repayment_date);
            const startDate = new Date(loan.created_at);
            const now = new Date();
            const msLeft = dueDate.getTime() - now.getTime();
            const daysLeft = Math.max(0, Math.ceil(msLeft / (1000 * 60 * 60 * 24)));
            const isUrgent = daysLeft < 3;
            const remaining = loan.total_repayment - (loan.amount_repaid || 0);
            
            const totalDays = (dueDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
            const daysElapsed = (now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
            const progress = Math.min(100, (daysElapsed / totalDays) * 100);

            const isTokenLoan = loan.collateral_type === 'token';
            const healthInfo = isTokenLoan ? getHealthInfo(loan.health_factor || 999) : null;

            return (
              <div 
                key={loan.id} 
                className={cn(
                  "phantom-card p-4 rounded-2xl transition-all",
                  isUrgent && "ring-2 ring-red-500/50 bg-red-500/5",
                  isTokenLoan && loan.health_factor && loan.health_factor < 1.2 && "ring-2 ring-amber-500/50"
                )}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <svg className="w-14 h-14 -rotate-90">
                        <circle cx="28" cy="28" r="24" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
                        <circle
                          cx="28"
                          cy="28"
                          r="24"
                          fill="none"
                          stroke={isUrgent ? "#ef4444" : isTokenLoan ? "#f59e0b" : "#8b5cf6"}
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeDasharray={`${progress * 1.508} 150.8`}
                          className="transition-all duration-500"
                          style={{ filter: isUrgent ? 'drop-shadow(0 0 6px #ef4444)' : undefined }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        {isTokenLoan ? (
                          <Coins className="w-5 h-5 text-amber-400" />
                        ) : (
                          <CreditCard className={cn("w-5 h-5", isUrgent ? "text-red-400" : "text-white/40")} />
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-white tabular-nums">${formatNumber(loan.amount)}</p>
                      <p className="text-xs text-white/40 flex items-center gap-1">
                        {isTokenLoan ? (
                          <>
                            <Coins className="w-3 h-3" />
                            {formatNumber(loan.collateral_token_amount || 0)} tokens locked
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            ${formatNumber(loan.collateral_amount || 0)} locked
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={cn(
                      "px-3 py-2 rounded-xl text-sm font-bold mb-1",
                      isUrgent 
                        ? "bg-red-500/20 text-red-400 animate-pulse" 
                        : "bg-white/5 text-white/60"
                    )}>
                      {daysLeft}d left
                    </div>
                    {isTokenLoan && healthInfo && (
                      <div className={cn("px-2 py-1 rounded-lg text-xs font-medium", healthInfo.bgColor, healthInfo.color)}>
                        HF: {(loan.health_factor || 0).toFixed(2)}
                      </div>
                    )}
                  </div>
                </div>

                {/* Interest Accrued Counter */}
                <div className="p-3 rounded-xl bg-white/5 border border-white/10 mb-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-white/50">Interest Accrued</span>
                    <span className="text-sm font-bold text-amber-400 tabular-nums">
                      +${formatNumber((loan.total_repayment - loan.amount) * (daysElapsed / totalDays))}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => onRepayFull(loan.id)}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-violet-500/20 to-purple-500/20 hover:from-violet-500/30 hover:to-purple-500/30 text-violet-400 font-semibold text-sm transition-all flex items-center justify-center gap-2 border border-violet-500/20"
                >
                  <TrendingUp className="w-4 h-4" />
                  Repay ${formatNumber(remaining)} (Principal + Interest)
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
