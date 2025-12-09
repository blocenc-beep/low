import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

export const CreateTokenModal = ({ userId, open, setOpen }: { userId: string; open: boolean; setOpen: (open: boolean) => void }) => {
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [supply, setSupply] = useState("");
  const [marketCap, setMarketCap] = useState("");
  const [marketPrice, setMarketPrice] = useState("");
  const [ownerReservePercent, setOwnerReservePercent] = useState("");
  const [launchPoolDuration, setLaunchPoolDuration] = useState("");
  const [useLaunchPool, setUseLaunchPool] = useState(false);
  const [loading, setLoading] = useState(false);

  // Auto-calculate market price from market cap and supply
  const calculateMarketPrice = () => {
    if (marketCap && supply) {
      const mc = parseFloat(marketCap);
      const ts = parseFloat(supply);
      if (mc > 0 && ts > 0) {
        const price = mc / ts;
        setMarketPrice(price.toFixed(8));
      }
    }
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

    if (totalSupply <= 0 || marketCapValue <= 0 || reservePercent < 0 || reservePercent > 115) {
      toast.error("Invalid values (reserve must be 0-115%)");
      return;
    }

    const reserve = (totalSupply * reservePercent) / 100;
    const circulatingSupply = totalSupply - reserve;

    setLoading(true);

    try {
      // Check user balance - user needs to have marketCap in balance
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .single();

      if (!profile || parseFloat(String(profile.balance)) < marketCapValue) {
        toast.error(`Insufficient balance. Need $${marketCapValue.toFixed(2)} for market cap`);
        setLoading(false);
        return;
      }

      const launchPoolEndTime = useLaunchPool && launchPoolDuration 
        ? new Date(Date.now() + parseFloat(launchPoolDuration) * 60 * 1000).toISOString()
        : null;

      const { data: token, error } = await supabase
        .from("tokens")
        .insert({
          name,
          symbol: symbol.toUpperCase(),
          total_supply: totalSupply,
          circulating_supply: circulatingSupply,
          liquidity: 0, // Will be calculated from orders
          market_cap: marketCapValue,
          current_price: initialPrice,
          market_price: initialPrice,
          owner_reserve: reserve,
          creator_id: userId,
          launch_pool_active: useLaunchPool,
          launch_pool_end_time: launchPoolEndTime,
          launch_pool_duration: useLaunchPool ? parseFloat(launchPoolDuration) : 0,
          status: useLaunchPool ? 'launch_pool' : 'listed',
        })
        .select()
        .single();

      if (error) throw error;

      // Deduct market cap from user balance
      await supabase
        .from("profiles")
        .update({ balance: parseFloat(String(profile.balance)) - marketCapValue })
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

      const message = useLaunchPool 
        ? `Token ${symbol} created! Launch pool active for ${launchPoolDuration} minutes`
        : `Token ${symbol} created successfully!`;
      toast.success(message);
      setOpen(false);
      setName("");
      setSymbol("");
      setSupply("");
      setMarketCap("");
      setMarketPrice("");
      setOwnerReservePercent("");
      setLaunchPoolDuration("");
      setUseLaunchPool(false);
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
                calculateMarketPrice();
              }}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Market Cap (USDT)</label>
            <Input
              type="number"
              placeholder="1000000"
              value={marketCap}
              onChange={(e) => {
                setMarketCap(e.target.value);
                calculateMarketPrice();
              }}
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
            <label className="text-sm font-medium mb-2 block">Owner Reserve (0-115%)</label>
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
          
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={useLaunchPool}
              onChange={(e) => setUseLaunchPool(e.target.checked)}
              className="w-4 h-4"
            />
            <label className="text-sm font-medium">Enable Launch Pool (Optional)</label>
          </div>

          {useLaunchPool && (
            <div>
              <label className="text-sm font-medium mb-2 block">Launch Pool Duration (minutes) - Optional</label>
              <Input
                type="number"
                placeholder="Leave empty for no timer"
                value={launchPoolDuration}
                onChange={(e) => setLaunchPoolDuration(e.target.value)}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Optional: Set pre-market price, bots buy before listing
              </p>
            </div>
          )}

          <Button onClick={handleCreate} disabled={loading} className="w-full">
            {loading ? "Creating..." : useLaunchPool ? "Create with Launch Pool" : "Create Token"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
