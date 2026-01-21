import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";

// Generate unique algorithm config for each token
const generateUniqueAlgorithm = () => {
  // Random seed based on timestamp + random for uniqueness
  const seed = Date.now() + Math.random() * 1000000;
  
  // Use seed to generate consistent but unique values
  const seededRandom = (min: number, max: number, offset: number = 0) => {
    const x = Math.sin(seed + offset) * 10000;
    const rand = x - Math.floor(x);
    return min + rand * (max - min);
  };

  // Generate unique pyramid levels (different from default)
  const baseLevels = [
    { spread: 0.002, sizePercent: 0.05 },  // Default tight
    { spread: 0.005, sizePercent: 0.10 },  // Default near
    { spread: 0.01, sizePercent: 0.15 },   // Default mid
    { spread: 0.02, sizePercent: 0.25 },   // Default far
    { spread: 0.05, sizePercent: 0.45 },   // Default wall
  ];

  // Randomize each level
  const customLevels = baseLevels.map((level, i) => ({
    spread: level.spread * seededRandom(0.5, 2.0, i * 100),
    sizePercent: level.sizePercent * seededRandom(0.6, 1.4, i * 200),
    label: ['tight', 'near', 'mid', 'far', 'wall'][i]
  }));

  // Randomize tier distribution (must sum to ~100%)
  const whalePercent = seededRandom(2, 8, 1000);
  const bigPercent = seededRandom(10, 20, 2000);
  const midPercent = seededRandom(25, 40, 3000);
  const smallPercent = 100 - whalePercent - bigPercent - midPercent;

  return {
    // Spread & Volatility
    spread_multiplier: seededRandom(0.6, 1.8, 100),
    volatility_factor: seededRandom(0.5, 2.0, 200),
    
    // Bot Behavior
    whale_activity: seededRandom(0.4, 1.6, 300),
    bot_aggression: seededRandom(0.5, 1.5, 400),
    
    // Timing
    wash_trade_interval: Math.floor(seededRandom(15, 60, 500)),
    trade_frequency: seededRandom(0.7, 1.5, 600),
    
    // Trend
    trend_bias: seededRandom(-0.3, 0.3, 700),
    momentum_factor: seededRandom(0.5, 1.5, 800),
    
    // Orderbook
    liquidity_depth: seededRandom(0.6, 1.8, 900),
    order_levels: customLevels,
    
    // Tier Distribution (unique per token)
    tier_distribution: {
      whale_percent: Number(whalePercent.toFixed(1)),
      big_percent: Number(bigPercent.toFixed(1)),
      mid_percent: Number(midPercent.toFixed(1)),
      small_percent: Number(smallPercent.toFixed(1)),
    },
    
    // Order Size Multipliers
    order_size_multipliers: {
      whale: seededRandom(0.7, 1.5, 1100),
      big: seededRandom(0.7, 1.4, 1200),
      mid: seededRandom(0.8, 1.3, 1300),
      small: seededRandom(0.8, 1.2, 1400),
    },
    
    // Unique identifier
    algorithm_version: 'v2-unique',
    generated_at: new Date().toISOString(),
  };
};

export const CreateTokenModal = ({ userId, open, setOpen }: { userId: string; open: boolean; setOpen: (open: boolean) => void }) => {
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [supply, setSupply] = useState("");
  const [marketCap, setMarketCap] = useState("");
  const [marketPrice, setMarketPrice] = useState("");
  const [ownerReservePercent, setOwnerReservePercent] = useState("");
  // NEW: Bot allocation fields
  const [botTokenPercent, setBotTokenPercent] = useState("10"); // 10% of supply for bots
  const [botLiquidityUsdt, setBotLiquidityUsdt] = useState(""); // USDT for bot liquidity
  const [loading, setLoading] = useState(false);
  const [userBalance, setUserBalance] = useState(0);
  
  // Preview of generated algorithm
  const [algorithmPreview, setAlgorithmPreview] = useState<any>(null);

  // Load user balance
  useEffect(() => {
    if (open && userId) {
      loadBalance();
      // Generate preview of unique algorithm
      setAlgorithmPreview(generateUniqueAlgorithm());
    }
  }, [open, userId]);

  const loadBalance = async () => {
    const { data: profile } = await supabase
      .from("profiles")
      .select("balance")
      .eq("id", userId)
      .single();
    
    if (profile) {
      setUserBalance(parseFloat(String(profile.balance)));
    }
  };

  // Auto-calculate market price from market cap and supply
  const calculateMarketPrice = (mc: string, ts: string) => {
    const mcValue = parseFloat(mc);
    const tsValue = parseFloat(ts);
    if (mcValue > 0 && tsValue > 0) {
      const price = mcValue / tsValue;
      setMarketPrice(price.toFixed(8));
    }
  };

  const handleMarketCapChange = (value: string) => {
    const numValue = parseFloat(value);
    
    // Prevent typing more than balance
    if (numValue > userBalance) {
      toast.error(`Cannot exceed your balance: $${userBalance.toFixed(2)}`);
      setMarketCap(userBalance.toString());
      calculateMarketPrice(userBalance.toString(), supply);
      return;
    }
    
    setMarketCap(value);
    calculateMarketPrice(value, supply);
  };

  // Regenerate algorithm preview
  const regenerateAlgorithm = () => {
    setAlgorithmPreview(generateUniqueAlgorithm());
    toast.success("New unique algorithm generated!");
  };

  const handleCreate = async () => {
    if (!name || !symbol || !supply || !marketCap) {
      toast.error("Please fill all required fields");
      return;
    }

    const totalSupply = parseFloat(supply);
    const marketCapValue = parseFloat(marketCap);
    const initialPrice = marketCapValue / totalSupply;
    const reservePercent = ownerReservePercent ? parseFloat(ownerReservePercent) : 0;
    const botTokenPercentValue = botTokenPercent ? parseFloat(botTokenPercent) : 10;
    const botLiquidityValue = botLiquidityUsdt ? parseFloat(botLiquidityUsdt) : 0;

    if (totalSupply <= 0 || marketCapValue <= 0 || reservePercent < 0 || reservePercent > 100) {
      toast.error("Invalid values (reserve must be 0-100%)");
      return;
    }

    if (marketCapValue > userBalance) {
      toast.error(`Insufficient balance. Need $${marketCapValue.toFixed(2)}, you have $${userBalance.toFixed(2)}`);
      return;
    }

    const reserve = (totalSupply * reservePercent) / 100;
    const circulatingSupply = totalSupply - reserve;

    // Generate unique algorithm for this token
    const uniqueAlgorithm = algorithmPreview || generateUniqueAlgorithm();

    setLoading(true);

    try {
      const { data: token, error } = await supabase
        .from("tokens")
        .insert({
          name,
          symbol: symbol.toUpperCase(),
          total_supply: totalSupply,
          circulating_supply: circulatingSupply,
          liquidity: 0,
          market_cap: marketCapValue,
          current_price: initialPrice,
          market_price: initialPrice,
          owner_reserve: reserve,
          creator_id: userId,
          status: 'listed',
          algorithm_config: uniqueAlgorithm,
        })
        .select()
        .single();

      if (error) throw error;

      // Deduct market cap from user balance
      await supabase
        .from("profiles")
        .update({ balance: userBalance - marketCapValue })
        .eq("id", userId);

      // Create holding for owner if they have reserve
      if (reserve > 0) {
        await supabase
          .from("holdings")
          .insert({
            user_id: userId,
            token_id: token.id,
            amount: reserve,
            buy_price: initialPrice,
          });
      }

      toast.success(`Token ${symbol.toUpperCase()} created with unique algorithm!`);
      setOpen(false);
      setName("");
      setSymbol("");
      setSupply("");
      setMarketCap("");
      setMarketPrice("");
      setOwnerReservePercent("");
      setBotTokenPercent("10");
      setBotLiquidityUsdt("");
      setAlgorithmPreview(null);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create New Token</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div>
            <label className="text-sm font-medium mb-2 block">Token Name</label>
            <Input
              placeholder="Bitcoin"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Symbol</label>
            <Input
              placeholder="BTC"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Total Supply</label>
            <Input
              type="number"
              placeholder="21000000"
              value={supply}
              onChange={(e) => {
                setSupply(e.target.value);
                calculateMarketPrice(marketCap, e.target.value);
              }}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">
              Market Cap (USDT) 
              <span className="text-muted-foreground ml-2">Max: ${userBalance.toFixed(2)}</span>
            </label>
            <Input
              type="number"
              placeholder="1000000"
              value={marketCap}
              max={userBalance}
              onChange={(e) => handleMarketCapChange(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Market Price (Auto-calculated)</label>
            <Input
              type="number"
              placeholder="Auto"
              value={marketPrice}
              disabled
              className="bg-muted"
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Owner Reserve (0-100%)</label>
            <Input
              type="number"
              placeholder="0"
              value={ownerReservePercent}
              onChange={(e) => setOwnerReservePercent(e.target.value)}
            />
            <p className="text-xs text-muted-foreground mt-1">
              Percentage of supply reserved for owner
            </p>
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Bot Token Allocation %</label>
            <Input
              type="number"
              placeholder="10"
              value={botTokenPercent}
              onChange={(e) => setBotTokenPercent(e.target.value)}
            />
            <p className="text-xs text-muted-foreground mt-1">
              Percentage of supply allocated to market maker bots
            </p>
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Bot Initial Liquidity (USDT)</label>
            <Input
              type="number"
              placeholder="1000"
              value={botLiquidityUsdt}
              onChange={(e) => setBotLiquidityUsdt(e.target.value)}
            />
            <p className="text-xs text-muted-foreground mt-1">
              USDT allocated for bot trading liquidity
            </p>
          </div>

          {/* Unique Algorithm Preview */}
          {algorithmPreview && (
            <div className="border border-border rounded-lg p-3 bg-muted/30">
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium">🧬 Unique Algorithm</label>
                <Button 
                  type="button" 
                  variant="ghost" 
                  size="sm" 
                  onClick={regenerateAlgorithm}
                  className="h-6 text-xs"
                >
                  🔄 Regenerate
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Spread:</span>
                  <span className={algorithmPreview.spread_multiplier > 1 ? "text-orange-400" : "text-green-400"}>
                    {(algorithmPreview.spread_multiplier * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Volatility:</span>
                  <span className={algorithmPreview.volatility_factor > 1.2 ? "text-red-400" : "text-blue-400"}>
                    {(algorithmPreview.volatility_factor * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Whale:</span>
                  <span>{algorithmPreview.tier_distribution?.whale_percent?.toFixed(1)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Trend:</span>
                  <span className={algorithmPreview.trend_bias > 0 ? "text-green-400" : algorithmPreview.trend_bias < 0 ? "text-red-400" : ""}>
                    {algorithmPreview.trend_bias > 0 ? "📈" : algorithmPreview.trend_bias < 0 ? "📉" : "➡️"} 
                    {(algorithmPreview.trend_bias * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bot Aggression:</span>
                  <span>{(algorithmPreview.bot_aggression * 100).toFixed(0)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Liquidity:</span>
                  <span>{(algorithmPreview.liquidity_depth * 100).toFixed(0)}%</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-2 italic">
                এই token এর জন্য unique algorithm - অন্য token থেকে আলাদা behavior হবে
              </p>
            </div>
          )}

          <Button onClick={handleCreate} disabled={loading} className="w-full">
            {loading ? "Creating..." : "Create Token with Unique Algorithm"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
