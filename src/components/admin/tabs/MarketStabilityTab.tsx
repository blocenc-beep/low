import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Shield,
  RefreshCw,
  Save,
  AlertTriangle,
  TrendingUp,
  Wallet,
  Zap,
  Settings,
  Activity
} from "lucide-react";
import { toast } from "sonner";

interface MarketStabilitySettings {
  maxPriceImpactPercent: number;
  minSpreadPercent: number;
  flashLiquidityEnabled: boolean;
  botInventoryPoolId: string | null;
  orderBookThickeningEnabled: boolean;
  partialFillMode: boolean;
}

interface BotPool {
  id: string;
  token_id: string;
  usdt_balance: number;
  token_balance: number | null;
  token?: {
    symbol: string;
  };
}

export const MarketStabilityTab = () => {
  const [settings, setSettings] = useState<MarketStabilitySettings>({
    maxPriceImpactPercent: 2,
    minSpreadPercent: 0.3,
    flashLiquidityEnabled: true,
    botInventoryPoolId: null,
    orderBookThickeningEnabled: true,
    partialFillMode: true,
  });
  const [pools, setPools] = useState<BotPool[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [settingsResult, poolsResult] = await Promise.all([
        supabase
          .from("admin_settings")
          .select("*")
          .eq("setting_key", "market_stability")
          .single(),
        supabase
          .from("bot_pools")
          .select(`
            *,
            token:tokens(symbol)
          `)
      ]);

      if (settingsResult.data?.setting_value) {
        const value = settingsResult.data.setting_value as unknown as MarketStabilitySettings;
        setSettings({
          ...settings,
          ...value
        });
      }

      if (poolsResult.data) {
        setPools(poolsResult.data);
      }
    } catch (error) {
      console.error("Error loading market stability settings:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("admin_settings")
        .update({
          setting_value: JSON.parse(JSON.stringify(settings)),
          updated_at: new Date().toISOString(),
        })
        .eq("setting_key", "market_stability");

      if (error) throw error;

      toast.success("Market stability settings saved");
    } catch (error) {
      console.error("Error saving settings:", error);
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const totalPoolLiquidity = pools.reduce((sum, p) => sum + (p.usdt_balance || 0), 0);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-3 border-b border-border">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="w-4 h-4 text-primary" />
          <span className="font-medium text-sm">Market Stability Settings</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 ml-auto"
            onClick={loadData}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Configure slippage protection, flash liquidity, and order book controls
        </p>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6">
          {/* Pool Liquidity Overview */}
          <div className="p-4 rounded-lg bg-primary/5 border border-primary/10">
            <div className="flex items-center gap-2 mb-3">
              <Wallet className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium">Master Liquidity Pool</span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-3 rounded bg-background/50">
                <div className="text-xs text-muted-foreground mb-1">Total USDT</div>
                <div className="text-lg font-bold text-success">
                  ${totalPoolLiquidity.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </div>
              </div>
              <div className="p-3 rounded bg-background/50">
                <div className="text-xs text-muted-foreground mb-1">Active Pools</div>
                <div className="text-lg font-bold">{pools.length}</div>
              </div>
            </div>
            {pools.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {pools.slice(0, 5).map((pool) => (
                  <div key={pool.id} className="flex justify-between text-xs">
                    <span className="text-muted-foreground">{pool.token?.symbol || 'Unknown'}</span>
                    <span>${(pool.usdt_balance || 0).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Slippage Protection */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-yellow-500" />
              <span className="text-sm font-medium">Slippage Protection</span>
            </div>

            <div className="p-4 rounded-lg bg-yellow-500/5 border border-yellow-500/10 space-y-4">
              {/* Max Price Impact */}
              <div>
                <div className="flex justify-between text-xs mb-2">
                  <span className="text-muted-foreground">Max Price Impact per Order</span>
                  <span className="font-medium text-yellow-500">
                    {settings.maxPriceImpactPercent}%
                  </span>
                </div>
                <Slider
                  value={[settings.maxPriceImpactPercent]}
                  onValueChange={([v]) => setSettings({ ...settings, maxPriceImpactPercent: v })}
                  min={0.5}
                  max={5}
                  step={0.1}
                  className="w-full"
                />
                <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                  <span>0.5% (Strict)</span>
                  <span>5% (Loose)</span>
                </div>
              </div>

              {/* Partial Fill Mode */}
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm">Partial Fill Mode</div>
                  <div className="text-xs text-muted-foreground">
                    Fill orders within slippage limit, cancel the rest
                  </div>
                </div>
                <Switch
                  checked={settings.partialFillMode}
                  onCheckedChange={(v) => setSettings({ ...settings, partialFillMode: v })}
                />
              </div>
            </div>
          </div>

          {/* Order Book Controls */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-500" />
              <span className="text-sm font-medium">Order Book Controls</span>
            </div>

            <div className="p-4 rounded-lg bg-blue-500/5 border border-blue-500/10 space-y-4">
              {/* Minimum Spread */}
              <div>
                <div className="flex justify-between text-xs mb-2">
                  <span className="text-muted-foreground">Minimum Spread (Bid-Ask)</span>
                  <span className="font-medium text-blue-500">
                    {settings.minSpreadPercent}%
                  </span>
                </div>
                <Slider
                  value={[settings.minSpreadPercent]}
                  onValueChange={([v]) => setSettings({ ...settings, minSpreadPercent: v })}
                  min={0.1}
                  max={2}
                  step={0.1}
                  className="w-full"
                />
                <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                  <span>0.1% (Tight)</span>
                  <span>2% (Wide)</span>
                </div>
              </div>

              {/* Order Book Thickening */}
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm">Order Book Thickening</div>
                  <div className="text-xs text-muted-foreground">
                    Bots auto-fill thin order book levels
                  </div>
                </div>
                <Switch
                  checked={settings.orderBookThickeningEnabled}
                  onCheckedChange={(v) => setSettings({ ...settings, orderBookThickeningEnabled: v })}
                />
              </div>
            </div>
          </div>

          {/* Flash Liquidity */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-violet-500" />
              <span className="text-sm font-medium">Flash Liquidity Injection</span>
            </div>

            <div className="p-4 rounded-lg bg-violet-500/5 border border-violet-500/10 space-y-4">
              {/* Enable Flash Liquidity */}
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm">Enable Flash Liquidity</div>
                  <div className="text-xs text-muted-foreground">
                    Instantly inject counter-liquidity for large orders
                  </div>
                </div>
                <Switch
                  checked={settings.flashLiquidityEnabled}
                  onCheckedChange={(v) => setSettings({ ...settings, flashLiquidityEnabled: v })}
                />
              </div>

              {settings.flashLiquidityEnabled && (
                <div className="p-3 rounded bg-background/50">
                  <div className="text-xs text-muted-foreground mb-2">How it works:</div>
                  <ul className="text-xs space-y-1 text-muted-foreground list-disc list-inside">
                    <li>Detects large market orders</li>
                    <li>Injects counter-orders from bot pool</li>
                    <li>Prevents price jumps beyond slippage limit</li>
                    <li>Fills order at fair price levels</li>
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Order Priority Info */}
          <div className="p-4 rounded-lg bg-muted/30 border border-border">
            <div className="flex items-center gap-2 mb-3">
              <Settings className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm font-medium">Order Execution Priority</span>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-success/20 flex items-center justify-center text-xs text-success font-bold">1</div>
                <span className="text-xs">Real User Limit Orders</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-xs text-primary font-bold">2</div>
                <span className="text-xs">Bot Liquidity Orders</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-xs text-muted-foreground font-bold">3</div>
                <span className="text-xs">Market Orders</span>
              </div>
            </div>
          </div>
        </div>
      </ScrollArea>

      {/* Save Button */}
      <div className="p-3 border-t border-border bg-background/95 backdrop-blur">
        <Button
          className="w-full h-10 gap-2"
          onClick={handleSave}
          disabled={saving}
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Save Settings"}
        </Button>
      </div>
    </div>
  );
};
