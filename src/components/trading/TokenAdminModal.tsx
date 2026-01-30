import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { X, Bot, DollarSign, TrendingUp, TrendingDown, Plus, Minus, RefreshCw, Settings2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { formatNumber, formatPrice } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";

interface TokenAdminModalProps {
  open: boolean;
  onClose: () => void;
  token: any;
}

interface BotPool {
  id: string;
  token_id: string;
  usdt_balance: number;
  total_deposited: number;
  total_withdrawn: number;
}

interface MarketMakerBot {
  id: string;
  bot_index: number;
  token_balance: number;
  usdt_balance: number;
  status: string;
  auto_funding_enabled: boolean;
  min_usdt_threshold: number;
  max_funding_request: number;
}

interface PoolTransaction {
  id: string;
  transaction_type: string;
  amount: number;
  description: string;
  created_at: string;
}

export const TokenAdminModal = ({ open, onClose, token }: TokenAdminModalProps) => {
  const [loading, setLoading] = useState(true);
  const [pool, setPool] = useState<BotPool | null>(null);
  const [bots, setBots] = useState<MarketMakerBot[]>([]);
  const [transactions, setTransactions] = useState<PoolTransaction[]>([]);
  const [userBalance, setUserBalance] = useState(0);
  
  // Pool actions
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  
  // Bot settings
  const [addingBots, setAddingBots] = useState(false);
  const [botsToAdd, setBotsToAdd] = useState(1);

  useEffect(() => {
    if (open && token?.id) {
      loadData();
    }
  }, [open, token?.id]);

  const loadData = async () => {
    if (!token?.id) return;
    
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get user balance
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", user.id)
        .single();
      if (profile) setUserBalance(profile.balance || 0);

      // Get or create bot pool
      let { data: poolData } = await supabase
        .from("bot_pools")
        .select("*")
        .eq("token_id", token.id)
        .single();

      if (!poolData) {
        const { data: newPool } = await supabase
          .from("bot_pools")
          .insert({ token_id: token.id, usdt_balance: 0 })
          .select()
          .single();
        poolData = newPool;
      }
      setPool(poolData);

      // Get bots
      const { data: botsData } = await supabase
        .from("market_maker_bots")
        .select("*")
        .eq("token_id", token.id)
        .order("bot_index", { ascending: true });
      setBots(botsData || []);

      // Get transactions
      if (poolData) {
        const { data: txData } = await supabase
          .from("bot_pool_transactions")
          .select("*")
          .eq("pool_id", poolData.id)
          .order("created_at", { ascending: false })
          .limit(10);
        setTransactions(txData || []);
      }
    } catch (error) {
      console.error("Error loading admin data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeposit = async () => {
    const amount = parseFloat(depositAmount);
    if (!amount || amount <= 0 || amount > userBalance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "deposit_pool", token_id: token.id, amount }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Deposited $${amount.toFixed(2)}` });
      setDepositAmount("");
      loadData();
    } catch (error: any) {
      toast({ title: error.message || "Failed", variant: "destructive" });
    }
  };

  const handleWithdraw = async () => {
    const amount = parseFloat(withdrawAmount);
    if (!amount || amount <= 0 || !pool || amount > pool.usdt_balance) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "withdraw_pool", token_id: token.id, amount }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Withdrew $${amount.toFixed(2)}` });
      setWithdrawAmount("");
      loadData();
    } catch (error: any) {
      toast({ title: error.message || "Failed", variant: "destructive" });
    }
  };

  const handleAddBots = async () => {
    if (botsToAdd < 1 || botsToAdd > 10) return;

    setAddingBots(true);
    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "add_bots", token_id: token.id, count: botsToAdd }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Added ${botsToAdd} bot(s)` });
      loadData();
    } catch (error: any) {
      toast({ title: error.message || "Failed", variant: "destructive" });
    } finally {
      setAddingBots(false);
    }
  };

  const handleToggleBotFunding = async (botId: string, enabled: boolean) => {
    try {
      await supabase
        .from("market_maker_bots")
        .update({ auto_funding_enabled: enabled })
        .eq("id", botId);
      loadData();
    } catch (error) {
      toast({ title: "Failed to update", variant: "destructive" });
    }
  };

  if (!open) return null;

  const activeBots = bots.filter(b => b.status === "active").length;
  const totalBotUsdt = bots.reduce((sum, b) => sum + (b.usdt_balance || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      
      {/* Modal */}
      <div className="relative w-full max-w-md mx-4 bg-card border border-border rounded-xl shadow-xl max-h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-primary" />
            <span className="font-bold">{token?.symbol} Admin</span>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-secondary rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <ScrollArea className="h-[calc(85vh-60px)]">
          <div className="p-4 space-y-4">
            {loading ? (
              <div className="flex justify-center py-8">
                <RefreshCw className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : (
              <>
                {/* Pool Balance */}
                <div className="bg-secondary/30 rounded-lg p-4 text-center">
                  <DollarSign className="w-6 h-6 text-success mx-auto mb-1" />
                  <p className="text-2xl font-bold text-success tabular-nums">
                    ${formatNumber(pool?.usdt_balance || 0)}
                  </p>
                  <p className="text-xs text-muted-foreground">Bot Pool Balance</p>
                </div>

                {/* Deposit/Withdraw */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Deposit (${formatNumber(userBalance)})</Label>
                    <div className="flex gap-1.5">
                      <Input
                        type="number"
                        placeholder="Amount"
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        className="flex-1 h-9"
                      />
                      <Button onClick={handleDeposit} size="sm" className="h-9 bg-success hover:bg-success/80">
                        <Plus className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Withdraw</Label>
                    <div className="flex gap-1.5">
                      <Input
                        type="number"
                        placeholder="Amount"
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        className="flex-1 h-9"
                      />
                      <Button onClick={handleWithdraw} size="sm" variant="destructive" className="h-9">
                        <Minus className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Bots Section */}
                <div className="bg-secondary/20 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Bot className="w-4 h-4 text-primary" />
                      <span className="text-sm font-medium">Smart Bots</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{activeBots}/{bots.length} Active</span>
                  </div>

                  {/* Bot Stats */}
                  <div className="bg-secondary/30 rounded-lg p-2 mb-3 text-center">
                    <p className="text-lg font-bold text-success tabular-nums">${formatNumber(totalBotUsdt)}</p>
                    <p className="text-[10px] text-muted-foreground">Total Bot USDT</p>
                  </div>

                  {/* Add Bots */}
                  <div className="flex items-center gap-2 mb-3">
                    <Label className="text-xs whitespace-nowrap">Add:</Label>
                    <Input
                      type="number"
                      min={1}
                      max={10}
                      value={botsToAdd}
                      onChange={(e) => setBotsToAdd(parseInt(e.target.value) || 1)}
                      className="w-16 h-8"
                    />
                    <Button onClick={handleAddBots} disabled={addingBots} size="sm" className="h-8">
                      {addingBots ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                      Add
                    </Button>
                  </div>

                  {/* Bot List */}
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {bots.map((bot) => (
                      <div key={bot.id} className="flex items-center justify-between bg-secondary/30 rounded p-2">
                        <div className="flex items-center gap-2">
                          <div className={`w-1.5 h-1.5 rounded-full ${bot.status === "active" ? "bg-success" : "bg-danger"}`} />
                          <span className="text-xs">Bot #{bot.bot_index}</span>
                          <span className="text-[10px] text-muted-foreground">${formatNumber(bot.usdt_balance || 0)}</span>
                        </div>
                        <Switch
                          checked={bot.auto_funding_enabled}
                          onCheckedChange={(checked) => handleToggleBotFunding(bot.id, checked)}
                          className="scale-75"
                        />
                      </div>
                    ))}
                    {bots.length === 0 && (
                      <p className="text-xs text-muted-foreground text-center py-2">No bots yet</p>
                    )}
                  </div>
                </div>

                {/* Recent Transactions */}
                <div className="bg-secondary/20 rounded-lg p-3">
                  <p className="text-sm font-medium mb-2">Recent Transactions</p>
                  <div className="space-y-1 max-h-24 overflow-y-auto">
                    {transactions.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          {tx.transaction_type === "deposit" ? (
                            <TrendingUp className="w-3 h-3 text-success" />
                          ) : (
                            <TrendingDown className="w-3 h-3 text-danger" />
                          )}
                          <span className="capitalize">{tx.transaction_type}</span>
                        </div>
                        <span className={tx.transaction_type === "deposit" ? "text-success" : "text-danger"}>
                          {tx.transaction_type === "deposit" ? "+" : "-"}${formatNumber(tx.amount)}
                        </span>
                      </div>
                    ))}
                    {transactions.length === 0 && (
                      <p className="text-xs text-muted-foreground text-center">No transactions</p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
};
