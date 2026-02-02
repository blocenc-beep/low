import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { 
  TrendingUp, 
  TrendingDown, 
  Users, 
  Clock, 
  Wallet,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight
} from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from "recharts";

interface Stats {
  totalUsers: number;
  pendingOrders: number;
  todayDeposits: number;
  todayWithdrawals: number;
  fiatReserve: number;
  cryptoReserve: number;
}

export const OverviewSection = () => {
  const [stats, setStats] = useState<Stats>({
    totalUsers: 0,
    pendingOrders: 0,
    todayDeposits: 0,
    todayWithdrawals: 0,
    fiatReserve: 0,
    cryptoReserve: 0,
  });
  const [hourlyData, setHourlyData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
    fetchHourlyData();
  }, []);

  const fetchStats = async () => {
    try {
      // Get total users
      const { count: userCount } = await supabase
        .from("profiles")
        .select("*", { count: "exact", head: true });

      // Get pending deposits
      const { count: pendingCount } = await supabase
        .from("deposit_requests")
        .select("*", { count: "exact", head: true })
        .eq("status", "pending");

      // Get today's deposits
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const { data: todayDeps } = await supabase
        .from("deposit_requests")
        .select("amount")
        .eq("status", "approved")
        .gte("created_at", today.toISOString());

      // Get fiat reserve (sum of all user balances)
      const { data: balances } = await supabase
        .from("profiles")
        .select("balance");

      const fiatReserve = balances?.reduce((acc, p) => acc + (p.balance || 0), 0) || 0;
      const todayDeposits = todayDeps?.reduce((acc, d) => acc + d.amount, 0) || 0;

      setStats({
        totalUsers: userCount || 0,
        pendingOrders: pendingCount || 0,
        todayDeposits,
        todayWithdrawals: 0,
        fiatReserve,
        cryptoReserve: 0,
      });
    } catch (error) {
      console.error("Error fetching stats:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchHourlyData = async () => {
    // Generate mock hourly data for now
    const data = [];
    for (let i = 0; i < 24; i++) {
      data.push({
        hour: `${i.toString().padStart(2, "0")}:00`,
        deposits: Math.floor(Math.random() * 50000) + 10000,
        withdrawals: Math.floor(Math.random() * 30000) + 5000,
      });
    }
    setHourlyData(data);
  };

  const StatCard = ({ 
    title, 
    value, 
    icon: Icon, 
    change, 
    changeType 
  }: { 
    title: string; 
    value: string; 
    icon: any;
    change?: string;
    changeType?: "up" | "down";
  }) => (
    <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)] hover:border-[hsl(220,10%,25%)] transition-colors">
      <CardContent className="p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-[hsl(220,10%,50%)] uppercase tracking-wider">{title}</p>
            <p className="text-2xl font-bold text-[hsl(220,10%,98%)] mt-2 font-mono">{value}</p>
            {change && (
              <div className={`flex items-center gap-1 mt-2 text-xs ${
                changeType === "up" ? "text-[hsl(142,76%,50%)]" : "text-[hsl(0,84%,55%)]"
              }`}>
                {changeType === "up" ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {change}
              </div>
            )}
          </div>
          <div className="w-12 h-12 rounded-xl bg-[hsl(220,15%,15%)] flex items-center justify-center">
            <Icon className="w-6 h-6 text-[hsl(142,76%,50%)]" />
          </div>
        </div>
      </CardContent>
    </Card>
  );

  const formatCurrency = (value: number) => {
    if (value >= 10000000) return `৳${(value / 10000000).toFixed(2)}Cr`;
    if (value >= 100000) return `৳${(value / 100000).toFixed(2)}L`;
    if (value >= 1000) return `৳${(value / 1000).toFixed(1)}K`;
    return `৳${value.toFixed(0)}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[hsl(220,10%,98%)]">Dashboard Overview</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm mt-1">Real-time financial metrics</p>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[hsl(142,76%,36%)]/10 border border-[hsl(142,76%,36%)]/30">
          <div className="w-2 h-2 rounded-full bg-[hsl(142,76%,50%)] animate-pulse" />
          <span className="text-xs font-medium text-[hsl(142,76%,50%)]">Live</span>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard 
          title="Fiat Reserve" 
          value={formatCurrency(stats.fiatReserve)} 
          icon={Wallet}
          change="+12% today"
          changeType="up"
        />
        <StatCard 
          title="Crypto Reserve" 
          value="$12,500" 
          icon={DollarSign}
          change="5.2 BTC"
          changeType="up"
        />
        <StatCard 
          title="Net Profit (Today)" 
          value={formatCurrency(stats.todayDeposits * 0.02)} 
          icon={TrendingUp}
          change="+8%"
          changeType="up"
        />
        <StatCard 
          title="Pending Orders" 
          value={stats.pendingOrders.toString()} 
          icon={Clock}
        />
        <StatCard 
          title="Total Users" 
          value={stats.totalUsers.toLocaleString()} 
          icon={Users}
          change="+24 this week"
          changeType="up"
        />
        <StatCard 
          title="Today's Volume" 
          value={formatCurrency(stats.todayDeposits)} 
          icon={TrendingUp}
        />
      </div>

      {/* Chart */}
      <Card className="bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)]">
        <CardHeader className="pb-2">
          <CardTitle className="text-[hsl(220,10%,98%)] text-lg font-semibold">Transaction Volume (24h)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourlyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="deposits" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(142,76%,50%)" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="hsl(142,76%,50%)" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="withdrawals" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(0,84%,55%)" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="hsl(0,84%,55%)" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,10%,18%)" />
                <XAxis 
                  dataKey="hour" 
                  stroke="hsl(220,10%,50%)" 
                  fontSize={12}
                  tickLine={false}
                />
                <YAxis 
                  stroke="hsl(220,10%,50%)" 
                  fontSize={12}
                  tickLine={false}
                  tickFormatter={(value) => `৳${(value / 1000).toFixed(0)}K`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(220,15%,12%)",
                    border: "1px solid hsl(220,10%,25%)",
                    borderRadius: "8px",
                    color: "hsl(220,10%,98%)",
                  }}
                  formatter={(value: number) => [`৳${value.toLocaleString()}`, ""]}
                />
                <Area 
                  type="monotone" 
                  dataKey="deposits" 
                  stroke="hsl(142,76%,50%)" 
                  fill="url(#deposits)"
                  strokeWidth={2}
                  name="Deposits"
                />
                <Area 
                  type="monotone" 
                  dataKey="withdrawals" 
                  stroke="hsl(0,84%,55%)" 
                  fill="url(#withdrawals)"
                  strokeWidth={2}
                  name="Withdrawals"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
