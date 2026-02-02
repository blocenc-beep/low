import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { Save, RefreshCw, TrendingUp, TrendingDown } from "lucide-react";
import { toast } from "sonner";

interface ExchangeRate {
  id: string;
  currency_pair: string;
  buy_rate: number;
  sell_rate: number;
  is_active: boolean;
  updated_at: string;
}

export const RatesSection = () => {
  const [rates, setRates] = useState<ExchangeRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editedRates, setEditedRates] = useState<Map<string, { buy_rate: number; sell_rate: number }>>(new Map());

  useEffect(() => {
    fetchRates();

    // Subscribe to realtime updates
    const channel = supabase
      .channel("exchange_rates_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "exchange_rates" },
        () => fetchRates()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const fetchRates = async () => {
    try {
      const { data, error } = await supabase
        .from("exchange_rates")
        .select("*")
        .order("currency_pair");

      if (error) throw error;
      setRates(data || []);
      setEditedRates(new Map());
    } catch (error) {
      console.error("Error fetching rates:", error);
      toast.error("Failed to fetch rates");
    } finally {
      setLoading(false);
    }
  };

  const handleRateChange = (id: string, field: "buy_rate" | "sell_rate", value: string) => {
    const numValue = parseFloat(value) || 0;
    const current = editedRates.get(id) || { 
      buy_rate: rates.find(r => r.id === id)?.buy_rate || 0,
      sell_rate: rates.find(r => r.id === id)?.sell_rate || 0
    };
    
    setEditedRates(new Map(editedRates.set(id, { ...current, [field]: numValue })));
  };

  const toggleActive = async (id: string, currentState: boolean) => {
    try {
      const { error } = await supabase
        .from("exchange_rates")
        .update({ is_active: !currentState, updated_at: new Date().toISOString() })
        .eq("id", id);

      if (error) throw error;
      toast.success(`Rate ${!currentState ? "activated" : "deactivated"}`);
    } catch (error) {
      console.error("Error toggling rate:", error);
      toast.error("Failed to update rate");
    }
  };

  const saveAllChanges = async () => {
    if (editedRates.size === 0) {
      toast.info("No changes to save");
      return;
    }

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();

      for (const [id, values] of editedRates.entries()) {
        const { error } = await supabase
          .from("exchange_rates")
          .update({ 
            buy_rate: values.buy_rate, 
            sell_rate: values.sell_rate,
            updated_at: new Date().toISOString(),
            updated_by: user?.id
          })
          .eq("id", id);

        if (error) throw error;
      }

      toast.success("All rates updated successfully");
      fetchRates();
    } catch (error) {
      console.error("Error saving rates:", error);
      toast.error("Failed to save rates");
    } finally {
      setSaving(false);
    }
  };

  const getSpread = (buyRate: number, sellRate: number) => {
    const spread = sellRate - buyRate;
    const spreadPercent = ((spread / buyRate) * 100).toFixed(2);
    return { spread, spreadPercent };
  };

  const formatPair = (pair: string) => {
    const [from, to] = pair.split("_");
    return { from, to };
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[hsl(220,10%,98%)]">Rate Engine</h1>
          <p className="text-[hsl(220,10%,50%)] text-sm mt-1">Live exchange rate management</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[hsl(142,76%,36%)]/10 border border-[hsl(142,76%,36%)]/30">
            <div className="w-2 h-2 rounded-full bg-[hsl(142,76%,50%)] animate-pulse" />
            <span className="text-xs font-medium text-[hsl(142,76%,50%)]">Realtime Sync</span>
          </div>
          <Button
            onClick={fetchRates}
            variant="outline"
            className="border-[hsl(220,10%,25%)] text-[hsl(220,10%,70%)]"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
          <Button 
            onClick={saveAllChanges}
            disabled={saving || editedRates.size === 0}
            className="bg-[hsl(142,76%,36%)] hover:bg-[hsl(142,76%,32%)]"
          >
            <Save className="w-4 h-4 mr-2" />
            {saving ? "Saving..." : "Save All"}
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-[hsl(220,10%,50%)]">Loading...</div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {rates.map((rate) => {
            const { from, to } = formatPair(rate.currency_pair);
            const edited = editedRates.get(rate.id);
            const buyRate = edited?.buy_rate ?? rate.buy_rate;
            const sellRate = edited?.sell_rate ?? rate.sell_rate;
            const { spread, spreadPercent } = getSpread(buyRate, sellRate);
            const hasChanges = edited !== undefined;

            return (
              <Card 
                key={rate.id} 
                className={`bg-[hsl(220,15%,10%)] border-[hsl(220,10%,18%)] transition-all ${
                  hasChanges ? "ring-2 ring-[hsl(142,76%,36%)]/50" : ""
                }`}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="text-lg font-bold text-[hsl(220,10%,98%)]">
                        {from} / {to}
                      </div>
                      {hasChanges && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-[hsl(142,76%,36%)]/20 text-[hsl(142,76%,50%)]">
                          Modified
                        </span>
                      )}
                    </div>
                    <Switch
                      checked={rate.is_active}
                      onCheckedChange={() => toggleActive(rate.id, rate.is_active)}
                    />
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    {/* Buy Rate */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-[hsl(220,10%,50%)]">
                        <TrendingDown className="w-3 h-3 text-[hsl(142,76%,50%)]" />
                        <span>BUY RATE (Admin buys)</span>
                      </div>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[hsl(220,10%,50%)]">৳</span>
                        <Input
                          type="number"
                          step="0.01"
                          value={buyRate}
                          onChange={(e) => handleRateChange(rate.id, "buy_rate", e.target.value)}
                          className="pl-8 bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)] text-[hsl(220,10%,98%)] font-mono text-lg"
                        />
                      </div>
                    </div>

                    {/* Sell Rate */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-[hsl(220,10%,50%)]">
                        <TrendingUp className="w-3 h-3 text-[hsl(0,84%,55%)]" />
                        <span>SELL RATE (Admin sells)</span>
                      </div>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[hsl(220,10%,50%)]">৳</span>
                        <Input
                          type="number"
                          step="0.01"
                          value={sellRate}
                          onChange={(e) => handleRateChange(rate.id, "sell_rate", e.target.value)}
                          className="pl-8 bg-[hsl(220,15%,12%)] border-[hsl(220,10%,20%)] text-[hsl(220,10%,98%)] font-mono text-lg"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Spread Info */}
                  <div className="flex items-center justify-between p-3 rounded-lg bg-[hsl(220,15%,12%)] border border-[hsl(220,10%,20%)]">
                    <span className="text-sm text-[hsl(220,10%,50%)]">Spread</span>
                    <div className="text-right">
                      <span className="font-mono text-[hsl(142,76%,50%)]">৳{spread.toFixed(2)}</span>
                      <span className="text-xs text-[hsl(220,10%,50%)] ml-2">({spreadPercent}%)</span>
                    </div>
                  </div>

                  <p className="text-xs text-[hsl(220,10%,40%)]">
                    Last updated: {new Date(rate.updated_at).toLocaleString()}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
