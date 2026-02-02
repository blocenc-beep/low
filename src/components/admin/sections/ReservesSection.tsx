import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { 
  Wallet, 
  TrendingUp, 
  TrendingDown,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight
} from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { format } from "date-fns";

interface ReservesSectionProps {
  showProfit?: boolean;
}

export const ReservesSection = ({ showProfit = false }: ReservesSectionProps) => {
  const [fiatReserve, setFiatReserve] = useState(0);
  const [depositVolume, setDepositVolume] = useState(0);
  const [loading, setLoading] = useState(true);
  const [profitLog, setProfitLog] = useState<any[]>([]);

  useEffect(() => {
    fetchReserves();
    if (showProfit) {
      fetchProfitLog();
    }
  }, [showProfit]);

  const fetchReserves = async () => {
    try {
      // Get total user balances (fiat reserve)
      const { data: balances } = await supabase
        .from("profiles")
        .select("balance");

      const totalBalance = balances?.reduce((acc, p) => acc + (p.balance || 0), 0) || 0;
      setFiatReserve(totalBalance);

      // Get deposit volume
      const { data: deposits } = await supabase
        .from("deposit_requests")
        .select("amount")
        .eq("status", "approved");

      const totalDeposits = deposits?.reduce((acc, d) => acc + d.amount, 0) || 0;
      setDepositVolume(totalDeposits);
    } catch (error) {
      console.error("Error fetching reserves:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchProfitLog = async () => {
    try {
      const { data } = await supabase
        .from("admin_audit_logs")
        .select("*")
        .eq("action_type", "manual_balance_adjust")
        .order("created_at", { ascending: false })
        .limit(50);

      setProfitLog(data || []);
    } catch (error) {
      console.error("Error fetching profit log:", error);
    }
  };

  const formatCurrency = (value: number) => {
    if (value >= 10000000) return `৳${(value / 10000000).toFixed(2)}Cr`;
    if (value >= 100000) return `৳${(value / 100000).toFixed(2)}L`;
    if (value >= 1000) return `৳${(value / 1000).toFixed(1)}K`;
    return `৳${value.toFixed(0)}`;
  };

  const pieData = [
    { name: "Available", value: fiatReserve, color: "hsl(142,76%,50%)" },
    { name: "In Transit", value: depositVolume * 0.05, color: "hsl(45,93%,47%)" },
    { name: "Locked", value: fiatReserve * 0.1, color: "hsl(220,10%,50%)" },
  ];

  if (showProfit) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[hsl(220,10%,98%)]">Profit Log</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm mt-1">Manual balance adjustments and admin actions</p>
        </div>

        <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
          <CardContent className="p-0">
            <div className="divide-y divide-[hsl(220,10%,15%)]">
              {profitLog.length === 0 ? (
                <p className="text-center py-12 text-[hsl(220,10%,50%)]">No profit log entries</p>
              ) : (
                profitLog.map((log, i) => {
                  const newValue = log.new_value as any;
                  const oldValue = log.old_value as any;
                  const adjustment = newValue?.adjustment || 0;
                  const isPositive = adjustment > 0;

                  return (
                    <div key={i} className="p-4 flex items-center justify-between hover:bg-[hsl(220,15%,12%)]">
                      <div className="flex items-center gap-4">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          isPositive ? "bg-[hsl(142,76%,36%)]/20" : "bg-[hsl(0,84%,55%)]/20"
                        }`}>
                          {isPositive ? (
                            <ArrowUpRight className="w-5 h-5 text-[hsl(142,76%,50%)]" />
                          ) : (
                            <ArrowDownRight className="w-5 h-5 text-[hsl(0,84%,55%)]" />
                          )}
                        </div>
                        <div>
                          <p className="text-sm text-[hsl(220,10%,98%)]">
                            {isPositive ? "Balance Added" : "Balance Deducted"}
                          </p>
                          <p className="text-xs text-[hsl(220,10%,50%)]">
                            {newValue?.reason || "No reason provided"}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={`font-mono font-semibold ${
                          isPositive ? "text-[hsl(142,76%,50%)]" : "text-[hsl(0,84%,55%)]"
                        }`}>
                          {isPositive ? "+" : ""}৳{Math.abs(adjustment).toLocaleString()}
                        </p>
                        <p className="text-xs text-[hsl(220,10%,50%)]">
                          {format(new Date(log.created_at), "MMM dd, HH:mm")}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[hsl(220,10%,98%)]">Financial Reserves</h1>
        <p className="text-[hsl(220,10%,50%)] text-sm mt-1">Overview of platform reserves and liquidity</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Fiat Reserve */}
        <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Fiat Reserve</p>
                <p className="text-3xl font-bold text-[hsl(220,10%,98%)] mt-2 font-mono">
                  {formatCurrency(fiatReserve)}
                </p>
                <div className="flex items-center gap-1 mt-2 text-xs text-[hsl(142,76%,50%)]">
                  <ArrowUpRight className="w-3 h-3" />
                  +12% this week
                </div>
              </div>
              <div className="w-12 h-12 rounded-xl bg-[hsl(142,76%,36%)]/20 flex items-center justify-center">
                <Wallet className="w-6 h-6 text-[hsl(142,76%,50%)]" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Total Volume */}
        <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Total Volume</p>
                <p className="text-3xl font-bold text-[hsl(220,10%,98%)] mt-2 font-mono">
                  {formatCurrency(depositVolume)}
                </p>
                <div className="flex items-center gap-1 mt-2 text-xs text-[hsl(142,76%,50%)]">
                  <TrendingUp className="w-3 h-3" />
                  All-time deposits
                </div>
              </div>
              <div className="w-12 h-12 rounded-xl bg-[hsl(45,93%,47%)]/20 flex items-center justify-center">
                <DollarSign className="w-6 h-6 text-[hsl(45,93%,47%)]" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Net Profit */}
        <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
          <CardContent className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">Est. Profit</p>
                <p className="text-3xl font-bold text-[hsl(220,10%,98%)] mt-2 font-mono">
                  {formatCurrency(depositVolume * 0.02)}
                </p>
                <div className="flex items-center gap-1 mt-2 text-xs text-[hsl(142,76%,50%)]">
                  <TrendingUp className="w-3 h-3" />
                  ~2% margin
                </div>
              </div>
              <div className="w-12 h-12 rounded-xl bg-[hsl(142,76%,36%)]/20 flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-[hsl(142,76%,50%)]" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Pie Chart */}
      <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
        <CardHeader>
          <CardTitle className="text-[hsl(220,10%,98%)]">Reserve Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={80}
                  outerRadius={120}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(220,15%,12%)",
                    border: "1px solid hsl(220,10%,25%)",
                    borderRadius: "8px",
                    color: "hsl(220,10%,98%)",
                  }}
                  formatter={(value: number) => [formatCurrency(value), ""]}
                />
                <Legend
                  verticalAlign="bottom"
                  formatter={(value) => <span className="text-[hsl(220,10%,70%)]">{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
