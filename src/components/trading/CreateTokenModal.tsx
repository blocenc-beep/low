import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

export const CreateTokenModal = ({ userId }: { userId: string }) => {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [supply, setSupply] = useState("");
  const [initialLiquidity, setInitialLiquidity] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!name || !symbol || !supply || !initialLiquidity) {
      toast.error("Please fill all fields");
      return;
    }

    const totalSupply = parseFloat(supply);
    const liquidity = parseFloat(initialLiquidity);

    if (totalSupply <= 0 || liquidity <= 0) {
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

      if (!profile || parseFloat(String(profile.balance)) < liquidity) {
        toast.error("Insufficient balance");
        setLoading(false);
        return;
      }

      // Create token
      const circulatingSupply = totalSupply * 0.9; // 90% circulating
      const initialPrice = liquidity / circulatingSupply;
      const marketCap = circulatingSupply * initialPrice;

      const { data: token, error } = await supabase
        .from("tokens")
        .insert({
          name,
          symbol: symbol.toUpperCase(),
          total_supply: totalSupply,
          circulating_supply: circulatingSupply,
          liquidity,
          market_cap: marketCap,
          current_price: initialPrice,
          creator_id: userId,
        })
        .select()
        .single();

      if (error) throw error;

      // Deduct liquidity from user balance
      await supabase
        .from("profiles")
        .update({ balance: parseFloat(String(profile.balance)) - liquidity })
        .eq("id", userId);

      toast.success(`Token ${symbol} created successfully!`);
      setOpen(false);
      setName("");
      setSymbol("");
      setSupply("");
      setInitialLiquidity("");
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">Create Token</Button>
      </DialogTrigger>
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
            <label className="text-sm font-medium mb-2 block">Initial Liquidity (USDT)</label>
            <Input
              type="number"
              placeholder="5000000"
              value={initialLiquidity}
              onChange={(e) => setInitialLiquidity(e.target.value)}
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
