import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Settings,
  RefreshCw,
  Save,
  DollarSign,
  ShoppingCart,
  ArrowDownCircle,
  ArrowUpCircle
} from "lucide-react";
import { toast } from "sonner";

interface TradingFeeSettings {
  tradingFeePercent: number;
  depositFeePercent: number;
  withdrawFeePercent: number;
  minOrderAmount: number;
  maxBuyAmount: number;
  maxSellAmount: number;
  minBuyAmount: number;
  minSellAmount: number;
}

export const MarketStabilityTab = () => {
  const [settings, setSettings] = useState<TradingFeeSettings>({
    tradingFeePercent: 0.1,
    depositFeePercent: 0,
    withdrawFeePercent: 1,
    minOrderAmount: 1,
    maxBuyAmount: 10000,
    maxSellAmount: 10000,
    minBuyAmount: 1,
    minSellAmount: 1,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const { data } = await supabase
        .from("admin_settings")
        .select("*")
        .eq("setting_key", "trading_fees")
        .single();

      if (data?.setting_value) {
        const value = data.setting_value as unknown as TradingFeeSettings;
        setSettings({
          ...settings,
          ...value
        });
      }
    } catch (error) {
      console.error("Error loading trading fee settings:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Upsert the settings
      const { error } = await supabase
        .from("admin_settings")
        .upsert({
          setting_key: "trading_fees",
          setting_value: JSON.parse(JSON.stringify(settings)),
          description: "Trading fees and order limits",
          updated_at: new Date().toISOString(),
        }, { onConflict: 'setting_key' });

      if (error) throw error;

      toast.success("Trading settings saved!");
    } catch (error) {
      console.error("Error saving settings:", error);
      toast.error("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-3 border-b border-border">
        <div className="flex items-center gap-2 mb-2">
          <Settings className="w-4 h-4 text-primary" />
          <span className="font-medium text-sm">Trading Settings</span>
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
          Configure trading fees and order limits
        </p>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6">
          {/* Fee Settings */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-success" />
              <span className="text-sm font-medium">Fee Settings</span>
            </div>

            <div className="p-4 rounded-lg bg-success/5 border border-success/10 space-y-4">
              {/* Trading Fee */}
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Trading Fee (Buy/Sell) %
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  value={settings.tradingFeePercent}
                  onChange={(e) => setSettings({ ...settings, tradingFeePercent: parseFloat(e.target.value) || 0 })}
                  className="h-9"
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  প্রতি ট্রেডে এই পার্সেন্ট ফি কাটা হবে
                </p>
              </div>

              {/* Deposit Fee */}
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Deposit Fee %
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  value={settings.depositFeePercent}
                  onChange={(e) => setSettings({ ...settings, depositFeePercent: parseFloat(e.target.value) || 0 })}
                  className="h-9"
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  ডিপোজিটে এই পার্সেন্ট ফি কাটা হবে
                </p>
              </div>

              {/* Withdraw Fee */}
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Withdraw Fee %
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  value={settings.withdrawFeePercent}
                  onChange={(e) => setSettings({ ...settings, withdrawFeePercent: parseFloat(e.target.value) || 0 })}
                  className="h-9"
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  উইথড্রতে এই পার্সেন্ট ফি কাটা হবে
                </p>
              </div>
            </div>
          </div>

          {/* Minimum Order */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-blue-500" />
              <span className="text-sm font-medium">Order Limits</span>
            </div>

            <div className="p-4 rounded-lg bg-blue-500/5 border border-blue-500/10 space-y-4">
              {/* Minimum Order Amount */}
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Minimum Order Amount ($)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={settings.minOrderAmount}
                  onChange={(e) => setSettings({ ...settings, minOrderAmount: parseFloat(e.target.value) || 0 })}
                  className="h-9"
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  সর্বনিম্ন এই পরিমাণ অর্ডার দিতে পারবে
                </p>
              </div>
            </div>
          </div>

          {/* Buy Limits */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ArrowDownCircle className="w-4 h-4 text-emerald-500" />
              <span className="text-sm font-medium">Buy Limits</span>
            </div>

            <div className="p-4 rounded-lg bg-emerald-500/5 border border-emerald-500/10 space-y-4">
              {/* Min Buy */}
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Minimum Buy Amount ($)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={settings.minBuyAmount}
                  onChange={(e) => setSettings({ ...settings, minBuyAmount: parseFloat(e.target.value) || 0 })}
                  className="h-9"
                />
              </div>

              {/* Max Buy */}
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Maximum Buy Amount ($)
                </label>
                <Input
                  type="number"
                  step="1"
                  min="0"
                  value={settings.maxBuyAmount}
                  onChange={(e) => setSettings({ ...settings, maxBuyAmount: parseFloat(e.target.value) || 0 })}
                  className="h-9"
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  একবারে সর্বোচ্চ এই পরিমাণ Buy করতে পারবে
                </p>
              </div>
            </div>
          </div>

          {/* Sell Limits */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ArrowUpCircle className="w-4 h-4 text-rose-500" />
              <span className="text-sm font-medium">Sell Limits</span>
            </div>

            <div className="p-4 rounded-lg bg-rose-500/5 border border-rose-500/10 space-y-4">
              {/* Min Sell */}
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Minimum Sell Amount ($)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={settings.minSellAmount}
                  onChange={(e) => setSettings({ ...settings, minSellAmount: parseFloat(e.target.value) || 0 })}
                  className="h-9"
                />
              </div>

              {/* Max Sell */}
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block">
                  Maximum Sell Amount ($)
                </label>
                <Input
                  type="number"
                  step="1"
                  min="0"
                  value={settings.maxSellAmount}
                  onChange={(e) => setSettings({ ...settings, maxSellAmount: parseFloat(e.target.value) || 0 })}
                  className="h-9"
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  একবারে সর্বোচ্চ এই পরিমাণ Sell করতে পারবে
                </p>
              </div>
            </div>
          </div>

          {/* Summary Card */}
          <div className="p-4 rounded-lg bg-muted/30 border border-border">
            <div className="text-sm font-medium mb-3">Current Settings</div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Trading Fee:</span>
                <span className="font-medium">{settings.tradingFeePercent}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Deposit Fee:</span>
                <span className="font-medium">{settings.depositFeePercent}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Withdraw Fee:</span>
                <span className="font-medium">{settings.withdrawFeePercent}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Min Order:</span>
                <span className="font-medium">${settings.minOrderAmount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Max Buy:</span>
                <span className="font-medium text-emerald-500">${settings.maxBuyAmount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Max Sell:</span>
                <span className="font-medium text-rose-500">${settings.maxSellAmount}</span>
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
