import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Bot, DollarSign, TrendingUp, TrendingDown, Users, Activity, Settings, RefreshCw, Save } from "lucide-react";
import { formatNumber } from "@/lib/formatNumber";

interface BotConfig {
  total_bots: number;
  min_balance: number;
  max_balance: number;
  token_allocation_percent: number;
  whale_percent: number;
  big_trader_percent: number;
  mid_trader_percent: number;
  small_trader_percent: number;
  trades_per_cycle_min: number;
  trades_per_cycle_max: number;
}

interface BotStats {
  total_bots: number;
  total_profit: number;
  total_loss: number;
  net_pnl: number;
  total_trades: number;
  total_usd_traded: number;
}

const Admin = () => {
  const [botConfig, setBotConfig] = useState<BotConfig>({
    total_bots: 830,
    min_balance: 10000,
    max_balance: 100000,
    token_allocation_percent: 60,
    whale_percent: 5,
    big_trader_percent: 15,
    mid_trader_percent: 30,
    small_trader_percent: 50,
    trades_per_cycle_min: 5,
    trades_per_cycle_max: 15,
  });
  
  const [botStats, setBotStats] = useState<BotStats>({
    total_bots: 0,
    total_profit: 0,
    total_loss: 0,
    net_pnl: 0,
    total_trades: 0,
    total_usd_traded: 0,
  });
  
  const [systemStats, setSystemStats] = useState({
    total_users: 0,
    total_tokens: 0,
    total_orders: 0,
    total_volume_24h: 0,
  });
  
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
    
    // Set up refresh interval
    const interval = setInterval(loadData, 30000);
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      // Load bot config
      const { data: configData } = await supabase
        .from('admin_settings')
        .select('setting_value')
        .eq('setting_key', 'bot_config')
        .single();
      
      if (configData?.setting_value) {
        setBotConfig(prev => ({ ...prev, ...configData.setting_value as any }));
      }

      // Load bot stats
      const { data: statsData } = await supabase
        .from('bot_stats')
        .select('total_profit, total_loss, total_trades, total_usd_traded');
      
      if (statsData) {
        const aggregated = statsData.reduce((acc, stat) => ({
          total_profit: acc.total_profit + parseFloat(String(stat.total_profit || 0)),
          total_loss: acc.total_loss + parseFloat(String(stat.total_loss || 0)),
          total_trades: acc.total_trades + parseInt(String(stat.total_trades || 0)),
          total_usd_traded: acc.total_usd_traded + parseFloat(String(stat.total_usd_traded || 0)),
        }), { total_profit: 0, total_loss: 0, total_trades: 0, total_usd_traded: 0 });
        
        setBotStats({
          total_bots: statsData.length,
          ...aggregated,
          net_pnl: aggregated.total_profit - aggregated.total_loss,
        });
      }

      // Load system stats
      const [usersRes, botsRes, tokensRes, ordersRes] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('users').select('id', { count: 'exact', head: true }).like('wallet_address', 'bot-%'),
        supabase.from('tokens').select('id, volume_24h'),
        supabase.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      ]);

      const totalVolume = tokensRes.data?.reduce((sum, t) => sum + parseFloat(String(t.volume_24h || 0)), 0) || 0;

      setSystemStats({
        total_users: (usersRes.count || 0),
        total_tokens: tokensRes.data?.length || 0,
        total_orders: ordersRes.count || 0,
        total_volume_24h: totalVolume,
      });

      setLoading(false);
    } catch (error) {
      console.error('Error loading admin data:', error);
      toast.error('Failed to load admin data');
    }
  };

  const saveConfig = async () => {
    setSaving(true);
    try {
      // First try to update existing
      const { data: existing } = await supabase
        .from('admin_settings')
        .select('id')
        .eq('setting_key', 'bot_config')
        .single();

      if (existing) {
        await supabase
          .from('admin_settings')
          .update({
            setting_value: botConfig as any,
            updated_at: new Date().toISOString(),
          })
          .eq('setting_key', 'bot_config');
      } else {
        await supabase
          .from('admin_settings')
          .insert({
            setting_key: 'bot_config',
            setting_value: botConfig as any,
            description: 'Bot configuration',
          });
      }

      toast.success('Configuration saved!');
    } catch (error) {
      toast.error('Failed to save configuration');
    }
    setSaving(false);
  };

  const triggerBotCycle = async () => {
    try {
      const { data, error } = await supabase.functions.invoke('ai-traders');
      if (error) throw error;
      toast.success('Bot cycle triggered');
      loadData();
    } catch (error) {
      toast.error('Failed to trigger bot cycle');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4 lg:p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <Settings className="w-8 h-8 text-primary" />
            <h1 className="text-2xl font-bold">Admin Control Panel</h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={loadData}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>
            <Button onClick={() => window.location.href = '/'}>
              Back to Trade
            </Button>
          </div>
        </div>

        {/* System Overview */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Users className="w-8 h-8 text-blue-500" />
                <div>
                  <div className="text-2xl font-bold">{systemStats.total_users}</div>
                  <div className="text-sm text-muted-foreground">Real Users</div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Bot className="w-8 h-8 text-purple-500" />
                <div>
                  <div className="text-2xl font-bold">{botStats.total_bots}</div>
                  <div className="text-sm text-muted-foreground">Active Bots</div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Activity className="w-8 h-8 text-orange-500" />
                <div>
                  <div className="text-2xl font-bold">{formatNumber(systemStats.total_orders)}</div>
                  <div className="text-sm text-muted-foreground">Open Orders</div>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <DollarSign className="w-8 h-8 text-green-500" />
                <div>
                  <div className="text-2xl font-bold">${formatNumber(systemStats.total_volume_24h)}</div>
                  <div className="text-sm text-muted-foreground">24h Volume</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Bot Statistics */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="w-5 h-5" />
              Bot Trading Statistics
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-secondary/50 rounded-lg p-4">
                <div className="text-sm text-muted-foreground mb-1">Total Trades</div>
                <div className="text-2xl font-bold">{formatNumber(botStats.total_trades)}</div>
              </div>
              <div className="bg-secondary/50 rounded-lg p-4">
                <div className="text-sm text-muted-foreground mb-1">Total USD Traded</div>
                <div className="text-2xl font-bold">${formatNumber(botStats.total_usd_traded)}</div>
              </div>
              <div className="bg-success/20 rounded-lg p-4">
                <div className="flex items-center gap-1 text-sm text-success mb-1">
                  <TrendingUp className="w-4 h-4" />
                  Total Profit
                </div>
                <div className="text-2xl font-bold text-success">${formatNumber(botStats.total_profit)}</div>
              </div>
              <div className="bg-danger/20 rounded-lg p-4">
                <div className="flex items-center gap-1 text-sm text-danger mb-1">
                  <TrendingDown className="w-4 h-4" />
                  Total Loss
                </div>
                <div className="text-2xl font-bold text-danger">${formatNumber(botStats.total_loss)}</div>
              </div>
              <div className={`rounded-lg p-4 ${botStats.net_pnl >= 0 ? 'bg-success/20' : 'bg-danger/20'}`}>
                <div className="text-sm text-muted-foreground mb-1">Net P/L</div>
                <div className={`text-2xl font-bold ${botStats.net_pnl >= 0 ? 'text-success' : 'text-danger'}`}>
                  {botStats.net_pnl >= 0 ? '+' : ''}${formatNumber(botStats.net_pnl)}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Bot Configuration */}
        <Card className="mb-8">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5" />
              Bot Configuration
            </CardTitle>
            <div className="flex gap-2">
              <Button variant="outline" onClick={triggerBotCycle}>
                <RefreshCw className="w-4 h-4 mr-2" />
                Trigger Bot Cycle
              </Button>
              <Button onClick={saveConfig} disabled={saving}>
                <Save className="w-4 h-4 mr-2" />
                {saving ? 'Saving...' : 'Save Config'}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="text-sm text-muted-foreground mb-2 block">Total Bots</label>
                <Input
                  type="number"
                  value={botConfig.total_bots}
                  onChange={(e) => setBotConfig({ ...botConfig, total_bots: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div>
                <label className="text-sm text-muted-foreground mb-2 block">Min Balance ($)</label>
                <Input
                  type="number"
                  value={botConfig.min_balance}
                  onChange={(e) => setBotConfig({ ...botConfig, min_balance: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div>
                <label className="text-sm text-muted-foreground mb-2 block">Max Balance ($)</label>
                <Input
                  type="number"
                  value={botConfig.max_balance}
                  onChange={(e) => setBotConfig({ ...botConfig, max_balance: parseInt(e.target.value) || 0 })}
                />
              </div>
              <div>
                <label className="text-sm text-muted-foreground mb-2 block">Token Allocation %</label>
                <Input
                  type="number"
                  value={botConfig.token_allocation_percent}
                  onChange={(e) => setBotConfig({ ...botConfig, token_allocation_percent: parseInt(e.target.value) || 0 })}
                />
              </div>
            </div>

            <div className="mt-6">
              <h4 className="font-medium mb-4">Trader Tier Distribution</h4>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="text-sm text-muted-foreground mb-2 block">Whale %</label>
                  <Input
                    type="number"
                    value={botConfig.whale_percent}
                    onChange={(e) => setBotConfig({ ...botConfig, whale_percent: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <label className="text-sm text-muted-foreground mb-2 block">Big Trader %</label>
                  <Input
                    type="number"
                    value={botConfig.big_trader_percent}
                    onChange={(e) => setBotConfig({ ...botConfig, big_trader_percent: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <label className="text-sm text-muted-foreground mb-2 block">Mid Trader %</label>
                  <Input
                    type="number"
                    value={botConfig.mid_trader_percent}
                    onChange={(e) => setBotConfig({ ...botConfig, mid_trader_percent: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <label className="text-sm text-muted-foreground mb-2 block">Small Trader %</label>
                  <Input
                    type="number"
                    value={botConfig.small_trader_percent}
                    onChange={(e) => setBotConfig({ ...botConfig, small_trader_percent: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </div>
            </div>

            <div className="mt-6">
              <h4 className="font-medium mb-4">Trading Frequency</h4>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-muted-foreground mb-2 block">Min Trades per Cycle</label>
                  <Input
                    type="number"
                    value={botConfig.trades_per_cycle_min}
                    onChange={(e) => setBotConfig({ ...botConfig, trades_per_cycle_min: parseInt(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <label className="text-sm text-muted-foreground mb-2 block">Max Trades per Cycle</label>
                  <Input
                    type="number"
                    value={botConfig.trades_per_cycle_max}
                    onChange={(e) => setBotConfig({ ...botConfig, trades_per_cycle_max: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Admin;
