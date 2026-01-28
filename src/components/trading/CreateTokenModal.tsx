import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";
import { DollarSign, Bot, User, Coins } from "lucide-react";

// Generate unique algorithm config for each token
const generateUniqueAlgorithm = () => {
  const seed = Date.now() + Math.random() * 1000000;
  
  const seededRandom = (min: number, max: number, offset: number = 0) => {
    const x = Math.sin(seed + offset) * 10000;
    const rand = x - Math.floor(x);
    return min + rand * (max - min);
  };

  const baseLevels = [
    { spread: 0.002, sizePercent: 0.05 },
    { spread: 0.005, sizePercent: 0.10 },
    { spread: 0.01, sizePercent: 0.15 },
    { spread: 0.02, sizePercent: 0.25 },
    { spread: 0.05, sizePercent: 0.45 },
  ];

  const customLevels = baseLevels.map((level, i) => ({
    spread: level.spread * seededRandom(0.5, 2.0, i * 100),
    sizePercent: level.sizePercent * seededRandom(0.6, 1.4, i * 200),
    label: ['tight', 'near', 'mid', 'far', 'wall'][i]
  }));

  const whalePercent = seededRandom(2, 8, 1000);
  const bigPercent = seededRandom(10, 20, 2000);
  const midPercent = seededRandom(25, 40, 3000);
  const smallPercent = 100 - whalePercent - bigPercent - midPercent;

  return {
    spread_multiplier: seededRandom(0.6, 1.8, 100),
    volatility_factor: seededRandom(0.5, 2.0, 200),
    whale_activity: seededRandom(0.4, 1.6, 300),
    bot_aggression: seededRandom(0.5, 1.5, 400),
    wash_trade_interval: Math.floor(seededRandom(15, 60, 500)),
    trade_frequency: seededRandom(0.7, 1.5, 600),
    trend_bias: seededRandom(-0.3, 0.3, 700),
    momentum_factor: seededRandom(0.5, 1.5, 800),
    liquidity_depth: seededRandom(0.6, 1.8, 900),
    order_levels: customLevels,
    tier_distribution: {
      whale_percent: Number(whalePercent.toFixed(1)),
      big_percent: Number(bigPercent.toFixed(1)),
      mid_percent: Number(midPercent.toFixed(1)),
      small_percent: Number(smallPercent.toFixed(1)),
    },
    order_size_multipliers: {
      whale: seededRandom(0.7, 1.5, 1100),
      big: seededRandom(0.7, 1.4, 1200),
      mid: seededRandom(0.8, 1.3, 1300),
      small: seededRandom(0.8, 1.2, 1400),
    },
    algorithm_version: 'v2-unique',
    generated_at: new Date().toISOString(),
  };
};

export const CreateTokenModal = ({ userId, open, setOpen }: { userId: string; open: boolean; setOpen: (open: boolean) => void }) => {
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [description, setDescription] = useState("");
  const [supply, setSupply] = useState("1000000");
  const [marketCap, setMarketCap] = useState("1000");
  const [ownerReservePercent, setOwnerReservePercent] = useState("0");
  const [botPercent, setBotPercent] = useState("0");
  const [loading, setLoading] = useState(false);
  const [userBalance, setUserBalance] = useState(0);

  // Calculated values
  const totalSupply = parseFloat(supply) || 0;
  const marketCapValue = parseFloat(marketCap) || 0;
  const ownerPercent = parseFloat(ownerReservePercent) || 0;
  const botPercentValue = parseFloat(botPercent) || 0;

  // Market Price = Market Cap / Total Supply
  const marketPrice = totalSupply > 0 ? marketCapValue / totalSupply : 0;
  
  // Listing fee = Market Cap
  const listingFee = marketCapValue;
  
  // Bot allocation: same % from tokens AND market cap
  const botTokens = (totalSupply * botPercentValue) / 100;
  const botUsdt = (marketCapValue * botPercentValue) / 100;
  
  // Owner reserve tokens and their dollar value
  const ownerTokens = (totalSupply * ownerPercent) / 100;
  const ownerTokensCost = ownerTokens * marketPrice; // User pays for these tokens
  
  // Total cost = Market Cap + Bot USDT (extra liquidity) + Owner Tokens Cost
  // User pays: base market cap + extra USDT for bots + cost of reserved tokens
  const totalCost = marketCapValue + botUsdt + ownerTokensCost;

  // Check if has enough balance
  const hasEnoughBalance = userBalance >= totalCost;
  const neededMore = totalCost - userBalance;

  useEffect(() => {
    if (open && userId) {
      loadBalance();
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

  const handleCreate = async () => {
    if (!name || !symbol || !supply || !marketCap) {
      toast.error("Please fill all required fields");
      return;
    }

    if (totalSupply <= 0 || marketCapValue <= 0) {
      toast.error("Invalid supply or market cap");
      return;
    }

    if (ownerPercent < 0 || ownerPercent > 100) {
      toast.error("Owner reserve must be 0-100%");
      return;
    }

    if (botPercentValue < 0 || botPercentValue > 50) {
      toast.error("Bot % must be 0-50%");
      return;
    }

    if (!hasEnoughBalance) {
      toast.error(`Insufficient balance. Need $${formatNumber(neededMore)} more.`);
      return;
    }

    const circulatingSupply = totalSupply - ownerTokens;
    const uniqueAlgorithm = generateUniqueAlgorithm();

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
          market_cap: listingFee,
          current_price: marketPrice,
          market_price: marketPrice,
          owner_reserve: ownerTokens,
          creator_id: userId,
          status: 'listed',
          algorithm_config: uniqueAlgorithm,
          bot_token_allocation_percent: botPercentValue,
          bot_initial_liquidity_usdt: botUsdt,
        })
        .select()
        .single();

      if (error) throw error;

      // Deduct total cost from user balance
      await supabase
        .from("profiles")
        .update({ balance: userBalance - totalCost })
        .eq("id", userId);

      // Create holding for owner if they have reserve
      if (ownerTokens > 0) {
        await supabase
          .from("holdings")
          .insert({
            user_id: userId,
            token_id: token.id,
            amount: ownerTokens,
            buy_price: marketPrice,
          });
      }

      // Initialize market maker bots if bot % is set
      if (botPercentValue > 0) {
        await supabase.functions.invoke('init-trading', {
          body: {
            tokenId: token.id,
            tokenAllocation: botTokens,
            usdtAllocation: botUsdt,
            initialPrice: marketPrice,
          }
        });
      }

      toast.success(`Token ${symbol.toUpperCase()} listed successfully!`);
      setOpen(false);
      // Reset form
      setName("");
      setSymbol("");
      setDescription("");
      setSupply("1000000");
      setMarketCap("1000");
      setOwnerReservePercent("0");
      setBotPercent("0");
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="bg-[#1a1a1a] border-[#2a2a2a] text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-white">
            <div className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center">
              <Coins className="w-4 h-4 text-emerald-400" />
            </div>
            List New Token
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4 py-2">
          {/* Token Name & Symbol - Two Column */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Token Name</label>
              <Input
                placeholder="Bitcoin"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-10"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Symbol</label>
              <Input
                placeholder="BTC"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-10"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="text-xs text-gray-400 mb-1.5 block">Description</label>
            <Textarea
              placeholder="Describe your token, its purpose, and what makes it unique..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 min-h-[70px] resize-none"
              maxLength={500}
            />
            <div className="text-right text-xs text-gray-500 mt-1">{description.length}/500</div>
          </div>

          {/* Total Supply & Initial Price - Two Column */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Total Supply</label>
              <Input
                type="number"
                placeholder="1,000,000"
                value={supply}
                onChange={(e) => setSupply(e.target.value)}
                className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-10"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 block">Market Cap ($)</label>
              <Input
                type="number"
                placeholder="1000"
                value={marketCap}
                onChange={(e) => setMarketCap(e.target.value)}
                step="1"
                className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-10"
              />
            </div>
          </div>

          {/* Calculated Market Price Display */}
          <div className="bg-[#0d0d0d] rounded-lg p-3 border border-emerald-500/30">
            <div className="flex justify-between items-center">
              <span className="text-xs text-gray-400">Market Price (auto-calculated)</span>
              <span className="text-emerald-400 font-bold text-lg">
                ${marketPrice > 0 ? (marketPrice < 0.000001 ? marketPrice.toExponential(4) : formatNumber(marketPrice, 6)) : '0'}
              </span>
            </div>
            <p className="text-[10px] text-gray-500 mt-1">= Market Cap ÷ Total Supply</p>
          </div>

          {/* Owner Reserve & Bot % - Two Column */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-gray-400 mb-1.5 flex items-center gap-1">
                <User className="w-3 h-3" /> Owner Reserve %
              </label>
              <Input
                type="number"
                placeholder="0"
                value={ownerReservePercent}
                onChange={(e) => setOwnerReservePercent(e.target.value)}
                min="0"
                max="100"
                className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-10"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1.5 flex items-center gap-1">
                <Bot className="w-3 h-3" /> Bot Allocation %
              </label>
              <Input
                type="number"
                placeholder="0"
                value={botPercent}
                onChange={(e) => setBotPercent(e.target.value)}
                min="0"
                max="50"
                className="bg-[#0d0d0d] border-[#2a2a2a] text-white placeholder:text-gray-600 h-10"
              />
            </div>
          </div>

          {/* Summary Section */}
          <div className="bg-[#0d0d0d] rounded-lg p-3 space-y-2 border border-[#2a2a2a]">
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Market Cap</span>
              <span className="text-white font-medium">${formatNumber(marketCapValue)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Market Price</span>
              <span className="text-emerald-400 font-medium">
                ${marketPrice > 0 ? (marketPrice < 0.000001 ? marketPrice.toExponential(4) : formatNumber(marketPrice, 6)) : '0'}
              </span>
            </div>
            {ownerPercent > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-400">Owner Reserve</span>
                <span className="text-blue-400">{formatNumber(ownerTokens)} tokens (${formatNumber(ownerTokensCost)})</span>
              </div>
            )}
            {botPercentValue > 0 && (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Bot Tokens</span>
                  <span className="text-purple-400">{formatNumber(botTokens)} tokens</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Bot USDT</span>
                  <span className="text-purple-400">${formatNumber(botUsdt)}</span>
                </div>
              </>
            )}
            <div className="border-t border-[#2a2a2a] pt-2 mt-2">
              <div className="flex justify-between">
                <span className="text-white font-medium">Total Cost</span>
                <span className="text-emerald-400 font-bold text-lg">${formatNumber(totalCost)}</span>
              </div>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Your Balance</span>
              <span className={hasEnoughBalance ? "text-gray-400" : "text-red-400"}>
                ${formatNumber(userBalance)}
              </span>
            </div>
          </div>

          {/* List Button */}
          <Button
            onClick={handleCreate}
            disabled={loading || !hasEnoughBalance}
            className={`w-full h-12 text-base font-semibold transition-all ${
              hasEnoughBalance
                ? "bg-emerald-500 hover:bg-emerald-600 text-white"
                : "bg-emerald-500/50 text-white/70 cursor-not-allowed"
            }`}
          >
            <DollarSign className="w-5 h-5 mr-1" />
            {loading ? "Listing..." : `List Token ($${formatNumber(totalCost)})`}
          </Button>

          {/* Insufficient Balance Warning */}
          {!hasEnoughBalance && totalCost > 0 && (
            <p className="text-center text-red-400 text-sm">
              Insufficient balance. Need ${formatNumber(neededMore)} more.
            </p>
          )}

          {/* Bot Info */}
          {botPercentValue > 0 && (
            <p className="text-center text-xs text-gray-500">
              🤖 Bots will start smart trading after listing
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
