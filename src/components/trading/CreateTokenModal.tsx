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
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!name || !symbol || !supply || !marketCap) {
      toast.error("Please fill all fields");
      return;
    }

    const totalSupply = parseFloat(supply);
    const marketCapValue = parseFloat(marketCap);

    if (totalSupply <= 0 || marketCapValue <= 0) {
      toast.error("Invalid values");
      return;
    }

    setLoading(true);

    try {
      // Check user balance
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", userId)
        .single();

      if (!profile || parseFloat(String(profile.balance)) < marketCapValue) {
        toast.error("Insufficient balance for market cap");
        setLoading(false);
        return;
      }

      // Calculate price from market cap and supply
      const initialPrice = marketCapValue / totalSupply;
      const circulatingSupply = totalSupply;

      const { data: token, error } = await supabase
        .from("tokens")
        .insert({
          name,
          symbol: symbol.toUpperCase(),
          total_supply: totalSupply,
          circulating_supply: circulatingSupply,
          liquidity: marketCapValue * 0.1,
          market_cap: marketCapValue,
          current_price: initialPrice,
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

      toast.success(`Token ${symbol} created successfully!`);
      setOpen(false);
      setName("");
      setSymbol("");
      setSupply("");
      setMarketCap("");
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
            <label className="text-sm font-medium mb-2 block">Market Cap (USDT)</label>
            <Input
              type="number"
              placeholder="1000000"
              value={marketCap}
              onChange={(e) => setMarketCap(e.target.value)}
            />
          </div>
          <Button onClick={handleCreate} disabled={loading} className="w-full">
            {loading ? "Creating..." : "Create Token"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
