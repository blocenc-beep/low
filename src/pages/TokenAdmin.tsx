import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, Bot, DollarSign, TrendingUp, TrendingDown, Plus, Minus, RefreshCw, Settings2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { formatNumber, formatPrice } from "@/lib/formatNumber";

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
  last_trade_at: string | null;
  defensive_mode: boolean;
}

interface Token {
  id: string;
  name: string;
  symbol: string;
  current_price: number;
  creator_id: string;
  total_supply: number;
  circulating_supply: number;
  owner_reserve: number;
  volume_24h: number;
}

interface PoolTransaction {
  id: string;
  transaction_type: string;
  amount: number;
  description: string;
  created_at: string;
}

const TokenAdmin = () => {
  const { tokenId } = useParams<{ tokenId: string }>();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState<Token | null>(null);
  const [pool, setPool] = useState<BotPool | null>(null);
  const [bots, setBots] = useState<MarketMakerBot[]>([]);
  const [transactions, setTransactions] = useState<PoolTransaction[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  
  // Pool actions
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [userBalance, setUserBalance] = useState(0);
  
  // Bot settings
  const [addingBots, setAddingBots] = useState(false);
  const [botsToAdd, setBotsToAdd] = useState(1);

  useEffect(() => {
    loadData();
  }, [tokenId]);

  const loadData = async () => {
    if (!tokenId) return;
    
    setLoading(true);
    try {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast({ title: "Please login first", variant: "destructive" });
        navigate("/auth");
        return;
      }

      // Get user balance
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", user.id)
        .single();
      if (profile) setUserBalance(profile.balance || 0);

      // Get token info
      const { data: tokenData, error: tokenError } = await supabase
        .from("tokens")
        .select("*")
        .eq("id", tokenId)
        .single();

      if (tokenError || !tokenData) {
        toast({ title: "Token not found", variant: "destructive" });
        navigate("/");
        return;
      }

      setToken(tokenData);
      setIsOwner(tokenData.creator_id === user.id);

      if (tokenData.creator_id !== user.id) {
        toast({ title: "You are not the owner of this token", variant: "destructive" });
        navigate("/");
        return;
      }

      // Get or create bot pool
      let { data: poolData } = await supabase
        .from("bot_pools")
        .select("*")
        .eq("token_id", tokenId)
        .single();

      if (!poolData) {
        // Create pool if doesn't exist
        const { data: newPool, error: createError } = await supabase
          .from("bot_pools")
          .insert({ token_id: tokenId, usdt_balance: 0 })
          .select()
          .single();
        
        if (!createError) poolData = newPool;
      }

      setPool(poolData);

      // Get market maker bots
      const { data: botsData } = await supabase
        .from("market_maker_bots")
        .select("*")
        .eq("token_id", tokenId)
        .order("bot_index", { ascending: true });

      setBots(botsData || []);

      // Get recent transactions
      if (poolData) {
        const { data: txData } = await supabase
          .from("bot_pool_transactions")
          .select("*")
          .eq("pool_id", poolData.id)
          .order("created_at", { ascending: false })
          .limit(20);

        setTransactions(txData || []);
      }

    } catch (error) {
      console.error("Error loading admin data:", error);
      toast({ title: "Error loading data", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleDeposit = async () => {
    const amount = parseFloat(depositAmount);
    if (!amount || amount <= 0) {
      toast({ title: "Enter valid amount", variant: "destructive" });
      return;
    }
    if (amount > userBalance) {
      toast({ title: "Insufficient balance", variant: "destructive" });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "deposit_pool", token_id: tokenId, amount }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Deposited $${amount.toFixed(2)} to pool` });
      setDepositAmount("");
      loadData();
    } catch (error: any) {
      toast({ title: error.message || "Deposit failed", variant: "destructive" });
    }
  };

  const handleWithdraw = async () => {
    const amount = parseFloat(withdrawAmount);
    if (!amount || amount <= 0) {
      toast({ title: "Enter valid amount", variant: "destructive" });
      return;
    }
    if (!pool || amount > pool.usdt_balance) {
      toast({ title: "Insufficient pool balance", variant: "destructive" });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "withdraw_pool", token_id: tokenId, amount }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Withdrew $${amount.toFixed(2)} from pool` });
      setWithdrawAmount("");
      loadData();
    } catch (error: any) {
      toast({ title: error.message || "Withdraw failed", variant: "destructive" });
    }
  };

  const handleAddBots = async () => {
    if (botsToAdd < 1 || botsToAdd > 10) {
      toast({ title: "Add 1-10 bots at a time", variant: "destructive" });
      return;
    }

    setAddingBots(true);
    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { action: "add_bots", token_id: tokenId, count: botsToAdd }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ title: `Added ${botsToAdd} new bot(s)` });
      loadData();
    } catch (error: any) {
      toast({ title: error.message || "Failed to add bots", variant: "destructive" });
    } finally {
      setAddingBots(false);
    }
  };

  const handleToggleBotFunding = async (botId: string, enabled: boolean) => {
    try {
      const { error } = await supabase
        .from("market_maker_bots")
        .update({ auto_funding_enabled: enabled })
        .eq("id", botId);

      if (error) throw error;
      loadData();
    } catch (error: any) {
      toast({ title: "Failed to update bot", variant: "destructive" });
    }
  };

  const handleUpdateBotThreshold = async (botId: string, threshold: number) => {
    try {
      const { error } = await supabase
        .from("market_maker_bots")
        .update({ min_usdt_threshold: threshold })
        .eq("id", botId);

      if (error) throw error;
    } catch (error: any) {
      toast({ title: "Failed to update threshold", variant: "destructive" });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <RefreshCw className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!token || !isOwner) {
    return null;
  }

  const activeBots = bots.filter(b => b.status === "active").length;
  const totalBotTokens = bots.reduce((sum, b) => sum + (b.token_balance || 0), 0);
  const totalBotUsdt = bots.reduce((sum, b) => sum + (b.usdt_balance || 0), 0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border p-4 flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/")}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-primary" />
            {token.symbol} Admin Panel
          </h1>
          <p className="text-xs text-muted-foreground">{token.name}</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-medium">${formatPrice(token.current_price)}</p>
          <p className="text-xs text-muted-foreground">Current Price</p>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-4xl mx-auto">
        {/* Token Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card className="bg-card/50">
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Total Supply</p>
              <p className="font-bold">{formatNumber(token.total_supply)}</p>
            </CardContent>
          </Card>
          <Card className="bg-card/50">
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Circulating</p>
              <p className="font-bold">{formatNumber(token.circulating_supply)}</p>
            </CardContent>
          </Card>
          <Card className="bg-card/50">
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Owner Reserve</p>
              <p className="font-bold">{formatNumber(token.owner_reserve || 0)}</p>
            </CardContent>
          </Card>
          <Card className="bg-card/50">
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">24h Volume</p>
              <p className="font-bold">${formatNumber(token.volume_24h || 0)}</p>
            </CardContent>
          </Card>
        </div>

        {/* Bot Pool Section */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-success" />
              Bot Liquidity Pool
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Pool Balance */}
            <div className="bg-muted/30 rounded-lg p-4 text-center">
              <p className="text-2xl font-bold text-success">
                ${formatNumber(pool?.usdt_balance || 0)}
              </p>
              <p className="text-xs text-muted-foreground">Available Balance</p>
              <div className="flex justify-center gap-4 mt-2 text-xs">
                <span className="text-success">+${formatNumber(pool?.total_deposited || 0)} deposited</span>
                <span className="text-danger">-${formatNumber(pool?.total_withdrawn || 0)} withdrawn</span>
              </div>
            </div>

            {/* Deposit/Withdraw Actions */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs">Deposit (Your Balance: ${formatNumber(userBalance)})</Label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    placeholder="Amount"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    className="flex-1"
                  />
                  <Button onClick={handleDeposit} size="sm" className="bg-success hover:bg-success/80">
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Withdraw to Wallet</Label>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    placeholder="Amount"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    className="flex-1"
                  />
                  <Button onClick={handleWithdraw} size="sm" variant="destructive">
                    <Minus className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Smart Bots Section */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-primary" />
                Smart Market Maker Bots
              </span>
              <span className="text-sm font-normal text-muted-foreground">
                {activeBots}/{bots.length} Active
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Bot Stats */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-muted/30 rounded-lg p-3 text-center">
                <p className="text-lg font-bold">{formatNumber(totalBotTokens)}</p>
                <p className="text-xs text-muted-foreground">Total Bot Tokens</p>
              </div>
              <div className="bg-muted/30 rounded-lg p-3 text-center">
                <p className="text-lg font-bold text-success">${formatNumber(totalBotUsdt)}</p>
                <p className="text-xs text-muted-foreground">Total Bot USDT</p>
              </div>
            </div>

            {/* Add More Bots */}
            <div className="flex items-center gap-2">
              <Label className="text-xs whitespace-nowrap">Add Bots:</Label>
              <Input
                type="number"
                min={1}
                max={10}
                value={botsToAdd}
                onChange={(e) => setBotsToAdd(parseInt(e.target.value) || 1)}
                className="w-20"
              />
              <Button onClick={handleAddBots} disabled={addingBots} size="sm">
                {addingBots ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Add
              </Button>
            </div>

            {/* Bot List */}
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {bots.map((bot) => (
                <div key={bot.id} className="flex items-center justify-between bg-muted/20 rounded-lg p-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${bot.status === "active" ? "bg-success" : "bg-danger"}`} />
                    <div>
                      <p className="text-sm font-medium">Bot #{bot.bot_index}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatNumber(bot.token_balance || 0)} tokens | ${formatNumber(bot.usdt_balance || 0)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">Auto-Fund</p>
                      <Switch
                        checked={bot.auto_funding_enabled}
                        onCheckedChange={(checked) => handleToggleBotFunding(bot.id, checked)}
                      />
                    </div>
                  </div>
                </div>
              ))}
              {bots.length === 0 && (
                <p className="text-center text-muted-foreground text-sm py-4">
                  No bots created yet. Add bots to start market making.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Recent Transactions */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Pool Transactions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {transactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between text-sm border-b border-border/50 pb-2">
                  <div className="flex items-center gap-2">
                    {tx.transaction_type === "deposit" ? (
                      <TrendingUp className="w-4 h-4 text-success" />
                    ) : tx.transaction_type === "withdraw" ? (
                      <TrendingDown className="w-4 h-4 text-danger" />
                    ) : (
                      <Bot className="w-4 h-4 text-primary" />
                    )}
                    <span className="capitalize">{tx.transaction_type}</span>
                  </div>
                  <span className={tx.transaction_type === "deposit" ? "text-success" : "text-danger"}>
                    {tx.transaction_type === "deposit" ? "+" : "-"}${formatNumber(tx.amount)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(tx.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
              {transactions.length === 0 && (
                <p className="text-center text-muted-foreground text-sm py-4">
                  No transactions yet
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default TokenAdmin;
