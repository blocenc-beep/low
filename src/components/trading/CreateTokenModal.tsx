import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { formatNumber } from "@/lib/formatNumber";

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

  // Load user balance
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

      toast.success(`Token ${symbol.toUpperCase()} created successfully!`);
      setOpen(false);
      setName("");
      setSymbol("");
      setSupply("");
      setMarketCap("");
      setMarketPrice("");
      setOwnerReservePercent("");
      setBotTokenPercent("10");
      setBotLiquidityUsdt("");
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

          <Button onClick={handleCreate} disabled={loading} className="w-full">
            {loading ? "Creating..." : "Create Token"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
