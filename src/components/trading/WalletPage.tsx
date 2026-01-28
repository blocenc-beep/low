import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Eye, EyeOff, ChevronRight, Download, Upload, ArrowLeftRight, RefreshCw } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";

interface WalletPageProps {
  userId: string;
  balance: number;
  onTabChange: (tab: string) => void;
}

export const WalletPage = ({ userId, balance, onTabChange }: WalletPageProps) => {
  const [showBalance, setShowBalance] = useState(true);
  const [holdings, setHoldings] = useState<any[]>([]);
  const [totalAssetsUSD, setTotalAssetsUSD] = useState(0);

  useEffect(() => {
    if (userId) {
      loadHoldings();
    }
  }, [userId]);

  useEffect(() => {
    // Calculate total assets (balance + holdings value)
    let holdingsValue = 0;
    holdings.forEach(h => {
      holdingsValue += h.amount * parseFloat(h.tokens?.current_price || 0);
    });
    setTotalAssetsUSD(balance + holdingsValue);
  }, [balance, holdings]);

  const loadHoldings = async () => {
    const { data } = await supabase
      .from("holdings")
      .select("*, tokens(*)")
      .eq("user_id", userId)
      .gt("amount", 0);
    
    if (data) {
      setHoldings(data);
    }
  };

  const btcEquivalent = totalAssetsUSD / 100000; // Mock BTC price

  const actionButtons = [
    { id: "deposit", label: "Deposit", icon: Download },
    { id: "withdraw", label: "Withdraw", icon: Upload },
    { id: "transfer", label: "Transfer", icon: ArrowLeftRight },
    { id: "convert", label: "Convert", icon: RefreshCw },
  ];

  const accounts = [
    { id: "funding", label: "Funding", balance: balance, hasInfo: false },
    { id: "spot", label: "Spot", balance: holdings.reduce((acc, h) => acc + (h.amount * parseFloat(h.tokens?.current_price || 0)), 0), hasInfo: true },
    { id: "derivatives", label: "Derivatives", balance: 0, hasInfo: true },
    { id: "usdc", label: "USDC", balance: 0, hasInfo: true },
    { id: "earn", label: "Earn", balance: 0, hasInfo: false },
  ];

  return (
    <ScrollArea className="h-full bg-background">
      <div className="pb-24 px-4">
        {/* Header */}
        <div className="pt-4 pb-2">
          <h1 className="text-xl font-bold text-foreground">My Assets</h1>
        </div>

        {/* Total Assets Card */}
        <div className="bg-card rounded-xl p-5 border border-border mt-3">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-sm text-muted-foreground">Total Assets</span>
            <button onClick={() => setShowBalance(!showBalance)}>
              {showBalance ? (
                <Eye className="w-4 h-4 text-muted-foreground" />
              ) : (
                <EyeOff className="w-4 h-4 text-muted-foreground" />
              )}
            </button>
          </div>
          
          <div className="flex items-baseline gap-2 mb-2">
            <span className="text-4xl font-bold text-foreground">
              {showBalance ? formatNumber(totalAssetsUSD, 2) : "****"}
            </span>
            <span className="text-base text-muted-foreground">USD ▼</span>
          </div>
          
          <div className="flex items-center gap-1 text-sm text-muted-foreground">
            <span>≈ {showBalance ? btcEquivalent.toFixed(8) : "********"} BTC</span>
            <span className="text-primary">ⓘ</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-4 gap-3 mt-4">
          {actionButtons.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                className="flex flex-col items-center gap-2 py-3 bg-card rounded-xl border border-border hover:bg-secondary/50 transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                  <Icon className="w-5 h-5 text-foreground" />
                </div>
                <span className="text-xs text-muted-foreground">{action.label}</span>
              </button>
            );
          })}
        </div>

        {/* My Accounts Section */}
        <div className="mt-6">
          <h2 className="text-sm font-semibold text-muted-foreground mb-3">My Accounts</h2>
          
          <div className="space-y-1">
            {accounts.map((account) => (
              <button
                key={account.id}
                onClick={() => {
                  if (account.id === "spot") onTabChange("exchange");
                  if (account.id === "earn") onTabChange("earn");
                }}
                className="w-full flex items-center justify-between py-4 px-3 bg-card rounded-xl border border-border hover:bg-secondary/30 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">{account.label}</span>
                  {account.hasInfo && (
                    <span className="text-amber-500 text-xs">ⓘ</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <span className="text-sm font-medium text-foreground">
                      {showBalance ? formatNumber(account.balance, 2) : "****"} 
                    </span>
                    <span className="text-sm text-muted-foreground ml-1">USD</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Holdings Section */}
        {holdings.length > 0 && (
          <div className="mt-6">
            <h2 className="text-sm font-semibold text-muted-foreground mb-3">Spot Holdings</h2>
            
            <div className="space-y-1">
              {holdings.map((holding) => {
                const value = holding.amount * parseFloat(holding.tokens?.current_price || 0);
                return (
                  <div
                    key={holding.id}
                    className="flex items-center justify-between py-4 px-3 bg-card rounded-xl border border-border"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-bold text-primary">
                        {holding.tokens?.symbol?.charAt(0) || "?"}
                      </div>
                      <div>
                        <span className="text-sm font-medium text-foreground">{holding.tokens?.symbol}</span>
                        <p className="text-xs text-muted-foreground">{holding.tokens?.name}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-medium text-foreground">
                        {showBalance ? formatNumber(holding.amount, 4) : "****"}
                      </span>
                      <p className="text-xs text-muted-foreground">
                        ≈ ${showBalance ? formatNumber(value, 2) : "****"}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </ScrollArea>
  );
};
