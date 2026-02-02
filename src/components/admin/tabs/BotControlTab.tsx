import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { 
  Bot,
  RefreshCw,
  Power,
  PowerOff,
  Wallet,
  Settings,
  Timer,
  TrendingUp,
  DollarSign,
  Droplets,
  Loader2,
  Users,
  PauseCircle
} from "lucide-react";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Slider } from "@/components/ui/slider";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface AutoPauseSettings {
  enabled: boolean;
  inactivity_threshold_minutes: number;
  min_active_users_for_bots: number;
}

interface MarketMakerBot {
  id: string;
  token_id: string | null;
  bot_index: number;
  token_balance: number | null;
  usdt_balance: number | null;
  status: string | null;
  inventory_ratio: number | null;
  trades_last_minute: number | null;
  last_trade_at: string | null;
  auto_funding_enabled: boolean | null;
  min_usdt_threshold: number | null;
  max_funding_request: number | null;
  trading_frequency_seconds: number | null;
  is_paused: boolean | null;
  token?: {
    symbol: string;
    name: string;
    current_price: number | null;
  };
}

interface BotPool {
  id: string;
  token_id: string;
  usdt_balance: number;
  token_balance: number | null;
  total_deposited: number;
  total_withdrawn: number;
}

interface Token {
  id: string;
  symbol: string;
  name: string;
}

export const BotControlTab = () => {
  const [bots, setBots] = useState<MarketMakerBot[]>([]);
  const [pools, setPools] = useState<BotPool[]>([]);
  const [tokens, setTokens] = useState<Token[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBot, setSelectedBot] = useState<MarketMakerBot | null>(null);
  const [saving, setSaving] = useState(false);
  
  // Auto-pause state
  const [autoPauseSettings, setAutoPauseSettings] = useState<AutoPauseSettings>({
    enabled: false,
    inactivity_threshold_minutes: 5,
    min_active_users_for_bots: 1,
  });
  const [activeUsersCount, setActiveUsersCount] = useState<number>(0);
  const [savingAutoPause, setSavingAutoPause] = useState(false);
  
  // Liquidity injection state
  const [selectedTokenId, setSelectedTokenId] = useState<string>("");
  const [injectUsdtAmount, setInjectUsdtAmount] = useState<string>("");
  const [injectTokenAmount, setInjectTokenAmount] = useState<string>("");
  const [injecting, setInjecting] = useState(false);
  
  const [botSettings, setBotSettings] = useState({
    tradingFrequency: 30,
    isPaused: false,
    autoFunding: true,
    minUsdtThreshold: 100,
    maxFundingRequest: 500,
  });

  useEffect(() => {
    loadData();
    loadTokens();
    loadAutoPauseSettings();
  }, []);

  const loadAutoPauseSettings = async () => {
    try {
      // Load settings
      const { data: settings } = await supabase
        .from('admin_settings')
        .select('setting_value')
        .eq('setting_key', 'auto_pause_settings')
        .maybeSingle();
      
      if (settings?.setting_value) {
        const parsed = settings.setting_value as any;
        setAutoPauseSettings({
          enabled: parsed.enabled || false,
          inactivity_threshold_minutes: parsed.inactivity_threshold_minutes || 5,
          min_active_users_for_bots: parsed.min_active_users_for_bots || 1,
        });
      }
      
      // Count active users
      const thresholdMinutes = (settings?.setting_value as any)?.inactivity_threshold_minutes || 5;
      const cutoffTime = new Date(Date.now() - thresholdMinutes * 60 * 1000).toISOString();
      
      const { count } = await supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .gte('last_active_at', cutoffTime);
      
      setActiveUsersCount(count || 0);
    } catch (error) {
      console.error("Error loading auto-pause settings:", error);
    }
  };

  const saveAutoPauseSettings = async () => {
    setSavingAutoPause(true);
    try {
      const settingsJson = {
        enabled: autoPauseSettings.enabled,
        inactivity_threshold_minutes: autoPauseSettings.inactivity_threshold_minutes,
        min_active_users_for_bots: autoPauseSettings.min_active_users_for_bots,
      };
      
      const { error } = await supabase
        .from('admin_settings')
        .update({ 
          setting_value: settingsJson,
          updated_at: new Date().toISOString()
        })
        .eq('setting_key', 'auto_pause_settings');
      
      if (error) throw error;
      toast.success("Auto-pause settings saved!");
    } catch (error) {
      console.error("Error saving auto-pause settings:", error);
      toast.error("Failed to save settings");
    } finally {
      setSavingAutoPause(false);
    }
  };

  const loadTokens = async () => {
    try {
      const { data, error } = await supabase
        .from('tokens')
        .select('id, symbol, name')
        .order('symbol');
      
      if (error) throw error;
      setTokens(data || []);
    } catch (error) {
      console.error("Error loading tokens:", error);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [botsResult, poolsResult] = await Promise.all([
        supabase
          .from("market_maker_bots")
          .select(`
            *,
            token:tokens(symbol, name, current_price)
          `)
          .order("bot_index", { ascending: true }),
        supabase
          .from("bot_pools")
          .select("*")
      ]);

      if (botsResult.error) throw botsResult.error;
      if (poolsResult.error) throw poolsResult.error;

      setBots(botsResult.data || []);
      setPools(poolsResult.data || []);
    } catch (error) {
      console.error("Error loading bot data:", error);
      toast.error("Failed to load bot data");
    } finally {
      setLoading(false);
    }
  };

  const openBotDetail = (bot: MarketMakerBot) => {
    setSelectedBot(bot);
    setBotSettings({
      tradingFrequency: bot.trading_frequency_seconds || 30,
      isPaused: bot.is_paused || false,
      autoFunding: bot.auto_funding_enabled ?? true,
      minUsdtThreshold: bot.min_usdt_threshold || 100,
      maxFundingRequest: bot.max_funding_request || 500,
    });
  };

  const toggleBotStatus = async (bot: MarketMakerBot) => {
    const newStatus = bot.status === 'active' ? 'inactive' : 'active';
    
    try {
      const { error } = await supabase
        .from("market_maker_bots")
        .update({ status: newStatus })
        .eq("id", bot.id);

      if (error) throw error;

      toast.success(`Bot ${bot.bot_index} ${newStatus === 'active' ? 'activated' : 'deactivated'}`);
      loadData();
    } catch (error) {
      console.error("Error toggling bot:", error);
      toast.error("Failed to toggle bot status");
    }
  };

  const toggleAllBots = async (activate: boolean) => {
    try {
      const { error } = await supabase
        .from("market_maker_bots")
        .update({ status: activate ? 'active' : 'inactive' })
        .neq("id", "00000000-0000-0000-0000-000000000000"); // Update all

      if (error) throw error;

      toast.success(`All bots ${activate ? 'activated' : 'deactivated'}`);
      loadData();
    } catch (error) {
      console.error("Error toggling all bots:", error);
      toast.error("Failed to toggle all bots");
    }
  };

  // Inject liquidity function
  const injectLiquidity = async () => {
    if (!selectedTokenId) {
      toast.error("টোকেন সিলেক্ট করুন");
      return;
    }

    const usdtAmount = parseFloat(injectUsdtAmount) || 0;
    const tokenAmount = parseFloat(injectTokenAmount) || 0;

    if (usdtAmount <= 0 && tokenAmount <= 0) {
      toast.error("অন্তত একটি amount দিন");
      return;
    }

    setInjecting(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-liquidity-inject', {
        body: {
          token_id: selectedTokenId,
          usdt_amount: usdtAmount,
          token_amount: tokenAmount
        }
      });

      if (error) throw error;

      toast.success(`$${data.injected_usdt} + ${data.injected_tokens} ${data.token_symbol} injected to ${data.bots_funded} bots!`);
      
      // Reset form and refresh data
      setInjectUsdtAmount("");
      setInjectTokenAmount("");
      loadData();
    } catch (err: any) {
      console.error("Inject error:", err);
      toast.error(err.message || "Liquidity inject করতে সমস্যা হয়েছে");
    } finally {
      setInjecting(false);
    }
  };

  const saveBotSettings = async () => {
    if (!selectedBot) return;
    setSaving(true);

    try {
      const { error } = await supabase
        .from("market_maker_bots")
        .update({
          trading_frequency_seconds: botSettings.tradingFrequency,
          is_paused: botSettings.isPaused,
          auto_funding_enabled: botSettings.autoFunding,
          min_usdt_threshold: botSettings.minUsdtThreshold,
          max_funding_request: botSettings.maxFundingRequest,
        })
        .eq("id", selectedBot.id);

      if (error) throw error;

      toast.success("Bot settings saved");
      loadData();
      setSelectedBot(null);
    } catch (error) {
      console.error("Error saving bot settings:", error);
      toast.error("Failed to save bot settings");
    } finally {
      setSaving(false);
    }
  };

  // Group bots by token
  const botsByToken = bots.reduce((acc, bot) => {
    const tokenId = bot.token_id || 'unknown';
    if (!acc[tokenId]) {
      acc[tokenId] = {
        tokenSymbol: bot.token?.symbol || 'Unknown',
        tokenName: bot.token?.name || 'Unknown Token',
        bots: [],
      };
    }
    acc[tokenId].bots.push(bot);
    return acc;
  }, {} as Record<string, { tokenSymbol: string; tokenName: string; bots: MarketMakerBot[] }>);

  const activeBots = bots.filter(b => b.status === 'active').length;
  const totalBots = bots.length;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-3 border-b border-border">
        <div className="flex items-center gap-2 mb-3">
          <Bot className="w-4 h-4 text-primary" />
          <span className="font-medium text-sm">Bot Control Center</span>
          <span className="text-xs text-muted-foreground ml-auto">
            {activeBots}/{totalBots} active
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={loadData}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {/* Quick Actions */}
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 h-8 gap-1 text-xs text-success border-success/30 hover:bg-success/10"
            onClick={() => toggleAllBots(true)}
          >
            <Power className="w-3.5 h-3.5" />
            All ON
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1 h-8 gap-1 text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
            onClick={() => toggleAllBots(false)}
          >
            <PowerOff className="w-3.5 h-3.5" />
            All OFF
          </Button>
        </div>
      </div>

      {/* Auto-Pause Section */}
      <div className="p-3 border-b border-border bg-amber-500/5">
        <div className="flex items-center gap-2 mb-3">
          <PauseCircle className="w-4 h-4 text-amber-500" />
          <span className="font-medium text-sm">Auto-Pause Settings</span>
          <div className="ml-auto flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-muted-foreground" />
            <span className="text-xs">
              <span className={activeUsersCount > 0 ? "text-success font-medium" : "text-destructive font-medium"}>
                {activeUsersCount}
              </span>
              <span className="text-muted-foreground"> online</span>
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {/* Enable Toggle */}
          <div className="flex items-center justify-between p-2 rounded-lg bg-background/50">
            <Label htmlFor="auto-pause-toggle" className="text-sm cursor-pointer">
              ইউজার না থাকলে বট বন্ধ করুন
            </Label>
            <Switch
              id="auto-pause-toggle"
              checked={autoPauseSettings.enabled}
              onCheckedChange={(checked) => setAutoPauseSettings({
                ...autoPauseSettings,
                enabled: checked
              })}
            />
          </div>

          {autoPauseSettings.enabled && (
            <div className="space-y-3 p-3 rounded-lg bg-background/30">
              {/* Inactivity Threshold */}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">
                  Inactivity Threshold (minutes)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={60}
                  value={autoPauseSettings.inactivity_threshold_minutes}
                  onChange={(e) => setAutoPauseSettings({
                    ...autoPauseSettings,
                    inactivity_threshold_minutes: parseInt(e.target.value) || 5
                  })}
                  className="h-8"
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  ইউজার কত মিনিট inactive থাকলে offline ধরা হবে
                </p>
              </div>

              {/* Min Users */}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">
                  Min Active Users for Bots
                </label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={autoPauseSettings.min_active_users_for_bots}
                  onChange={(e) => setAutoPauseSettings({
                    ...autoPauseSettings,
                    min_active_users_for_bots: parseInt(e.target.value) || 1
                  })}
                  className="h-8"
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  ন্যূনতম কতজন ইউজার থাকলে বট চলবে (0 = always run)
                </p>
              </div>
            </div>
          )}

          {/* Current Status */}
          <div className="flex items-center gap-2 p-2 rounded-lg bg-background/50">
            <span className="text-xs text-muted-foreground">Bot Status:</span>
            {autoPauseSettings.enabled && activeUsersCount < autoPauseSettings.min_active_users_for_bots ? (
              <span className="text-xs text-amber-500 font-medium flex items-center gap-1">
                <PauseCircle className="w-3 h-3" /> PAUSED
              </span>
            ) : (
              <span className="text-xs text-success font-medium flex items-center gap-1">
                <Power className="w-3 h-3" /> RUNNING
              </span>
            )}
          </div>

          {/* Save Button */}
          <Button
            onClick={saveAutoPauseSettings}
            disabled={savingAutoPause}
            size="sm"
            className="w-full h-8"
          >
            {savingAutoPause ? "Saving..." : "Save Settings"}
          </Button>
        </div>
      </div>

      {/* Liquidity Injection Section */}
      <div className="p-3 border-b border-border bg-primary/5">
        <div className="flex items-center gap-2 mb-3">
          <Droplets className="w-4 h-4 text-primary" />
          <span className="font-medium text-sm">Inject Liquidity</span>
        </div>

        <div className="space-y-3">
          {/* Token Selector */}
          <Select value={selectedTokenId} onValueChange={setSelectedTokenId}>
            <SelectTrigger className="h-9">
              <SelectValue placeholder="টোকেন সিলেক্ট করুন" />
            </SelectTrigger>
            <SelectContent>
              {tokens.map((token) => (
                <SelectItem key={token.id} value={token.id}>
                  {token.symbol} - {token.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Amount Inputs */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">USDT Amount</label>
              <Input
                type="number"
                placeholder="0.00"
                value={injectUsdtAmount}
                onChange={(e) => setInjectUsdtAmount(e.target.value)}
                className="h-9"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Token Amount</label>
              <Input
                type="number"
                placeholder="0.00"
                value={injectTokenAmount}
                onChange={(e) => setInjectTokenAmount(e.target.value)}
                className="h-9"
              />
            </div>
          </div>

          {/* Inject Button */}
          <Button
            onClick={injectLiquidity}
            disabled={injecting || !selectedTokenId}
            className="w-full h-9 gap-2"
          >
            {injecting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Injecting...
              </>
            ) : (
              <>
                <Droplets className="w-4 h-4" />
                Inject to Bots
              </>
            )}
          </Button>

          <p className="text-[10px] text-muted-foreground text-center">
            Amount সমান ভাগে সব active বটদের মধ্যে ভাগ হবে
          </p>
        </div>
      </div>

      {/* Bot List */}
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-4">
          {loading ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              Loading bots...
            </div>
          ) : Object.keys(botsByToken).length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No bots configured
            </div>
          ) : (
            Object.entries(botsByToken).map(([tokenId, { tokenSymbol, tokenName, bots: tokenBots }]) => {
              const pool = pools.find(p => p.token_id === tokenId);
              
              return (
                <div key={tokenId} className="space-y-2">
                  {/* Token Header */}
                  <div className="flex items-center justify-between p-2 rounded-lg bg-primary/5 border border-primary/10">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-primary" />
                      <span className="font-medium text-sm">{tokenSymbol}</span>
                      <span className="text-xs text-muted-foreground">{tokenName}</span>
                    </div>
                    {pool && (
                      <div className="text-xs text-muted-foreground flex items-center gap-1">
                        <Wallet className="w-3 h-3" />
                        Pool: ${formatNumber(pool.usdt_balance, 0)}
                      </div>
                    )}
                  </div>

                  {/* Bots for this token */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                    {tokenBots.map((bot) => (
                      <button
                        key={bot.id}
                        onClick={() => openBotDetail(bot)}
                        className={`p-3 rounded-lg border transition-all text-left ${
                          bot.status === 'active'
                            ? 'bg-success/5 border-success/30 hover:border-success/50'
                            : 'bg-muted/30 border-border hover:border-muted-foreground/30'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-medium">Bot #{bot.bot_index}</span>
                          <div className={`w-2 h-2 rounded-full ${
                            bot.status === 'active' ? 'bg-success animate-pulse' : 'bg-muted-foreground'
                          }`} />
                        </div>
                        <div className="space-y-1 text-[10px]">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">USDT</span>
                            <span>${formatNumber(bot.usdt_balance || 0, 0)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Token</span>
                            <span>{formatNumber(bot.token_balance || 0, 2)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Trades/min</span>
                            <span>{bot.trades_last_minute || 0}</span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>

      {/* Bot Detail Modal */}
      <Dialog open={!!selectedBot} onOpenChange={(open) => !open && setSelectedBot(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bot className="w-4 h-4" />
              Bot #{selectedBot?.bot_index} Settings
            </DialogTitle>
          </DialogHeader>

          {selectedBot && (
            <div className="space-y-4">
              {/* Status Toggle */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                <div className="flex items-center gap-2">
                  {selectedBot.status === 'active' ? (
                    <Power className="w-4 h-4 text-success" />
                  ) : (
                    <PowerOff className="w-4 h-4 text-muted-foreground" />
                  )}
                  <span className="text-sm font-medium">Bot Status</span>
                </div>
                <Switch
                  checked={selectedBot.status === 'active'}
                  onCheckedChange={() => toggleBotStatus(selectedBot)}
                />
              </div>

              {/* Balance Info */}
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 rounded bg-muted/30">
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                    <DollarSign className="w-3 h-3" /> USDT Balance
                  </div>
                  <div className="font-medium">${formatNumber(selectedBot.usdt_balance || 0, 2)}</div>
                </div>
                <div className="p-2 rounded bg-muted/30">
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
                    <TrendingUp className="w-3 h-3" /> Token Balance
                  </div>
                  <div className="font-medium">{formatNumber(selectedBot.token_balance || 0, 4)}</div>
                </div>
              </div>

              {/* Settings */}
              <div className="space-y-4">
                {/* Trading Frequency */}
                <div>
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Timer className="w-3 h-3" /> Trading Frequency
                    </span>
                    <span className="font-medium">{botSettings.tradingFrequency}s</span>
                  </div>
                  <Slider
                    value={[botSettings.tradingFrequency]}
                    onValueChange={([v]) => setBotSettings({ ...botSettings, tradingFrequency: v })}
                    min={5}
                    max={120}
                    step={5}
                    className="w-full"
                  />
                  <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                    <span>5s (fast)</span>
                    <span>120s (slow)</span>
                  </div>
                </div>

                {/* Pause Toggle */}
                <div className="flex items-center justify-between">
                  <span className="text-sm">Pause Trading</span>
                  <Switch
                    checked={botSettings.isPaused}
                    onCheckedChange={(v) => setBotSettings({ ...botSettings, isPaused: v })}
                  />
                </div>

                {/* Auto Funding */}
                <div className="flex items-center justify-between">
                  <span className="text-sm">Auto Funding</span>
                  <Switch
                    checked={botSettings.autoFunding}
                    onCheckedChange={(v) => setBotSettings({ ...botSettings, autoFunding: v })}
                  />
                </div>

                {botSettings.autoFunding && (
                  <div className="space-y-3 p-3 rounded-lg bg-muted/30">
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">
                        Min USDT Threshold
                      </label>
                      <Input
                        type="number"
                        value={botSettings.minUsdtThreshold}
                        onChange={(e) => setBotSettings({ 
                          ...botSettings, 
                          minUsdtThreshold: parseFloat(e.target.value) || 0 
                        })}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">
                        Max Funding Request
                      </label>
                      <Input
                        type="number"
                        value={botSettings.maxFundingRequest}
                        onChange={(e) => setBotSettings({ 
                          ...botSettings, 
                          maxFundingRequest: parseFloat(e.target.value) || 0 
                        })}
                        className="h-8"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setSelectedBot(null)}
                >
                  Cancel
                </Button>
                <Button
                  className="flex-1"
                  onClick={saveBotSettings}
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Settings"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
