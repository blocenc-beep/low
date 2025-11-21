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
  const [marketPrice, setMarketPrice] = useState("");
  const [ownerReserve, setOwnerReserve] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!name || !symbol || !supply || !marketPrice) {
      toast.error("Please fill all required fields");
      return;
    }

    const totalSupply = parseFloat(supply);
    const initialPrice = parseFloat(marketPrice);
    const reserve = ownerReserve ? parseFloat(ownerReserve) : 0;

    if (totalSupply <= 0 || initialPrice <= 0 || reserve < 0) {
      toast.error("Invalid values");
      return;
    }

    if (reserve > totalSupply) {
      toast.error("Owner reserve cannot exceed total supply");
      return;
    }

    const circulatingSupply = totalSupply - reserve;
    const marketCapValue = circulatingSupply * initialPrice;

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

      const { data: token, error } = await supabase
        .from("tokens")
        .insert({
          name,
          symbol: symbol.toUpperCase(),
          total_supply: totalSupply,
          circulating_supply: circulatingSupply,
          liquidity: marketCapValue,
          market_cap: marketCapValue,
          current_price: initialPrice,
          market_price: initialPrice,
          owner_reserve: reserve,
          creator_id: userId,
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

      toast.success(`Token ${symbol} created successfully!`);
      setOpen(false);
      setName("");
      setSymbol("");
      setSupply("");
      setMarketPrice("");
      setOwnerReserve("");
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
              onChange={(e) => setSupply(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Market Price (USDT)</label>
            <Input
              type="number"
              placeholder="10.00"
              value={marketPrice}
              onChange={(e) => setMarketPrice(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Owner Reserve (Optional)</label>
            <Input
              type="number"
              placeholder="0"
              value={ownerReserve}
              onChange={(e) => setOwnerReserve(e.target.value)}
            />
            <p className="text-xs text-muted-foreground mt-1">
              Tokens reserved for owner to sell manually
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
