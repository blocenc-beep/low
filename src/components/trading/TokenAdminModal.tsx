import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { X, Bot, Plus, RefreshCw, Wallet, DollarSign, Coins } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { formatNumber } from "@/lib/formatNumber";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { TokenListItem } from "@/types/trading";

interface TokenAdminModalProps {
  open: boolean;
  onClose: () => void;
  token: TokenListItem | null;
}

interface BotInfo {
  id: string;
  bot_index: number;
  token_balance: number;
  usdt_balance: number;
  status: string;
  last_trade_at: string | null;
}

export const TokenAdminModal = ({ open, onClose, token }: TokenAdminModalProps) => {
  const [loading, setLoading] = useState(true);
  const [bots, setBots] = useState<BotInfo[]>([]);
  const [userBalance, setUserBalance] = useState(0);
  const [userTokenHolding, setUserTokenHolding] = useState(0);
  
  // Fund bot form
  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);
  const [fundUsdAmount, setFundUsdAmount] = useState("");
  const [fundTokenAmount, setFundTokenAmount] = useState("");
  
  // Fund ALL bots form
  const [fundAllUsd, setFundAllUsd] = useState("");
  const [fundAllToken, setFundAllToken] = useState("");
  const [fundingAll, setFundingAll] = useState(false);
  
  // Create new bot form
  const [showCreateBot, setShowCreateBot] = useState(false);
  const [newBotUsd, setNewBotUsd] = useState("");
  const [newBotToken, setNewBotToken] = useState("");

  const loadData = useCallback(async () => {
    if (!token?.id) return;
    
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get user USD balance
      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("id", user.id)
        .single();
      if (profile) setUserBalance(profile.balance || 0);

      // Get user token holding
      const { data: holding } = await supabase
        .from("holdings")
        .select("amount")
        .eq("user_id", user.id)
        .eq("token_id", token.id)
        .maybeSingle();
      setUserTokenHolding(holding?.amount || 0);

      // Get bots for this token
      const { data: botData } = await supabase
        .from("market_maker_bots")
        .select("id, bot_index, token_balance, usdt_balance, status, last_trade_at")
        .eq("token_id", token.id)
        .order("bot_index", { ascending: true });
      
      setBots(botData || []);
    } catch (error) {
      console.error("Error loading admin data:", error);
    } finally {
      setLoading(false);
    }
  }, [token?.id]);

  useEffect(() => {
    if (!open || !token?.id) return;
    loadData();
  }, [open, token?.id, loadData]);

  const handleFundBot = async () => {
    if (!selectedBotId) return;
    
    const usdAmount = parseFloat(fundUsdAmount) || 0;
    const tokenAmount = parseFloat(fundTokenAmount) || 0;
    
    if (usdAmount <= 0 && tokenAmount <= 0) {
      toast({ title: "Enter USD or token amount", variant: "destructive" });
      return;
    }
    
    if (usdAmount > userBalance) {
      toast({ title: "Insufficient USD balance", variant: "destructive" });
      return;
    }
    
    if (tokenAmount > userTokenHolding) {
      toast({ title: "Insufficient token balance", variant: "destructive" });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { 
          action: "fund_bot_from_owner", 
          token_id: token?.id, 
          bot_id: selectedBotId,
          usd_amount: usdAmount,
          token_amount: tokenAmount
        }
      });
      
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ 
        title: "Bot funded successfully",
        description: `${usdAmount > 0 ? `$${usdAmount.toFixed(2)} USD` : ''} ${tokenAmount > 0 ? `${tokenAmount} ${token?.symbol}` : ''}`
      });
      
      setFundUsdAmount("");
      setFundTokenAmount("");
      setSelectedBotId(null);
      loadData();
    } catch (error) {
      const appError = error as { message?: string };
      toast({ title: appError.message || "Failed to fund bot", variant: "destructive" });
    }
  };

  const handleFundAllBots = async () => {
    if (bots.length === 0) {
      toast({ title: "No bots to fund", variant: "destructive" });
      return;
    }

    const usdAmount = parseFloat(fundAllUsd) || 0;
    const tokenAmount = parseFloat(fundAllToken) || 0;
    
    if (usdAmount <= 0 && tokenAmount <= 0) {
      toast({ title: "Enter USD or token amount", variant: "destructive" });
      return;
    }
    
    if (usdAmount > userBalance) {
      toast({ title: "Insufficient USD balance", variant: "destructive" });
      return;
    }
    
    if (tokenAmount > userTokenHolding) {
      toast({ title: "Insufficient token balance", variant: "destructive" });
      return;
    }

    setFundingAll(true);
    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { 
          action: "fund_all_bots", 
          token_id: token?.id,
          usd_amount: usdAmount,
          token_amount: tokenAmount
        }
      });
      
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ 
        title: "All bots funded!",
        description: `Distributed ${usdAmount > 0 ? `$${usdAmount.toFixed(2)} USD` : ''} ${tokenAmount > 0 ? `${tokenAmount} ${token?.symbol}` : ''} to ${bots.length} bots`
      });
      
      setFundAllUsd("");
      setFundAllToken("");
      loadData();
    } catch (error) {
      const appError = error as { message?: string };
      toast({ title: appError.message || "Failed to fund bots", variant: "destructive" });
    } finally {
      setFundingAll(false);
    }
  };

  const handleCreateBot = async () => {
    const usdAmount = parseFloat(newBotUsd) || 0;
    const tokenAmount = parseFloat(newBotToken) || 0;
    
    if (usdAmount <= 0 && tokenAmount <= 0) {
      toast({ title: "Enter USD or token amount for new bot", variant: "destructive" });
      return;
    }
    
    if (usdAmount > userBalance) {
      toast({ title: "Insufficient USD balance", variant: "destructive" });
      return;
    }
    
    if (tokenAmount > userTokenHolding) {
      toast({ title: "Insufficient token balance", variant: "destructive" });
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke("token-admin", {
        body: { 
          action: "create_bot_with_liquidity", 
          token_id: token?.id,
          usd_amount: usdAmount,
          token_amount: tokenAmount
        }
      });
      
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({ 
        title: "New bot created!",
        description: `Bot funded with ${usdAmount > 0 ? `$${usdAmount.toFixed(2)}` : ''} ${tokenAmount > 0 ? `${tokenAmount} ${token?.symbol}` : ''}`
      });
      
      setNewBotUsd("");
      setNewBotToken("");
      setShowCreateBot(false);
      loadData();
    } catch (error) {
      const appError = error as { message?: string };
      toast({ title: appError.message || "Failed to create bot", variant: "destructive" });
    }
  };

  if (!open) return null;

  const totalBotUsd = bots.reduce((sum, b) => sum + (b.usdt_balance || 0), 0);
  const totalBotTokens = bots.reduce((sum, b) => sum + (b.token_balance || 0), 0);
  const activeBots = bots.filter(b => b.status === 'active').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      
      {/* Modal */}
      <div className="relative w-full max-w-md mx-4 bg-gradient-to-b from-card to-background border border-border rounded-2xl shadow-2xl max-h-[85vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border bg-secondary/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
              <Bot className="w-5 h-5 text-primary" />
            </div>
            <div>
              <span className="font-bold text-lg">{token?.symbol}</span>
              <span className="text-muted-foreground ml-1.5 text-sm">Bot Manager</span>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-secondary rounded-xl transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <ScrollArea className="h-[calc(85vh-80px)]">
          <div className="p-4 space-y-4">
            {loading ? (
              <div className="flex justify-center py-12">
                <RefreshCw className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : (
              <>
                {/* Your Balances */}
                <div className="bg-gradient-to-br from-primary/10 to-primary/5 rounded-xl p-4 border border-primary/20">
                  <p className="text-xs text-muted-foreground mb-3">Your Available Balances</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-background/50 rounded-lg p-3 border border-success/20">
                      <div className="flex items-center gap-2 mb-1">
                        <DollarSign className="w-4 h-4 text-success" />
                        <span className="text-xs text-muted-foreground">USD</span>
                      </div>
                      <p className="text-xl font-bold text-success">${formatNumber(userBalance)}</p>
                    </div>
                    <div className="bg-background/50 rounded-lg p-3 border border-blue-500/20">
                      <div className="flex items-center gap-2 mb-1">
                        <Coins className="w-4 h-4 text-blue-400" />
                        <span className="text-xs text-muted-foreground">{token?.symbol}</span>
                      </div>
                      <p className="text-xl font-bold text-blue-400">{formatNumber(userTokenHolding)}</p>
                    </div>
                  </div>
                </div>

                {/* Bot Summary */}
                <div className="bg-secondary/20 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Bot className="w-5 h-5 text-primary" />
                      <span className="font-medium">Bot Fleet</span>
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {activeBots}/{bots.length} active
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-center">
                    <div className="bg-background/40 rounded-lg p-2">
                      <p className="text-lg font-bold text-success">${formatNumber(totalBotUsd)}</p>
                      <p className="text-[10px] text-muted-foreground">Total Bot USD</p>
                    </div>
                    <div className="bg-background/40 rounded-lg p-2">
                      <p className="text-lg font-bold text-blue-400">{formatNumber(totalBotTokens)}</p>
                      <p className="text-[10px] text-muted-foreground">Total Bot {token?.symbol}</p>
                    </div>
                  </div>
                </div>

                {/* Fund ALL Bots Section */}
                {bots.length > 0 && (
                  <div className="bg-gradient-to-br from-amber-500/10 to-orange-500/10 border border-amber-500/30 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Wallet className="w-5 h-5 text-amber-400" />
                        <span className="font-medium text-amber-300">Fund All Bots</span>
                      </div>
                      <span className="text-xs text-muted-foreground bg-background/50 px-2 py-1 rounded-full">
                        ÷{bots.length} bots
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Amount will be equally distributed to all {bots.length} bots
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="text-xs text-success mb-1 block">USD (Total)</Label>
                        <Input
                          type="number"
                          placeholder="0.00"
                          value={fundAllUsd}
                          onChange={(e) => setFundAllUsd(e.target.value)}
                          className="h-9 bg-background/50 border-success/30 text-sm"
                        />
                        {fundAllUsd && bots.length > 0 && (
                          <p className="text-[10px] text-success/70 mt-1">
                            = ${(parseFloat(fundAllUsd) / bots.length).toFixed(2)} per bot
                          </p>
                        )}
                      </div>
                      <div>
                        <Label className="text-xs text-blue-400 mb-1 block">{token?.symbol} (Total)</Label>
                        <Input
                          type="number"
                          placeholder="0"
                          value={fundAllToken}
                          onChange={(e) => setFundAllToken(e.target.value)}
                          className="h-9 bg-background/50 border-blue-500/30 text-sm"
                        />
                        {fundAllToken && bots.length > 0 && (
                          <p className="text-[10px] text-blue-400/70 mt-1">
                            = {(parseFloat(fundAllToken) / bots.length).toFixed(4)} per bot
                          </p>
                        )}
                      </div>
                    </div>
                    <Button 
                      onClick={handleFundAllBots} 
                      disabled={fundingAll}
                      className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600"
                    >
                      {fundingAll ? (
                        <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Wallet className="w-4 h-4 mr-2" />
                      )}
                      Fund All {bots.length} Bots
                    </Button>
                  </div>
                )}

                {/* Bot List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <p className="text-sm font-medium">Bots ({bots.length})</p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowCreateBot(!showCreateBot)}
                      className="h-7 text-xs"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      New Bot
                    </Button>
                  </div>

                  {/* Create New Bot Form */}
                  {showCreateBot && (
                    <div className="bg-primary/10 border border-primary/30 rounded-xl p-4 space-y-3">
                      <p className="text-sm font-medium flex items-center gap-2">
                        <Plus className="w-4 h-4 text-primary" />
                        Create New Bot
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label className="text-xs text-muted-foreground mb-1 block">USD Amount</Label>
                          <Input
                            type="number"
                            placeholder="0.00"
                            value={newBotUsd}
                            onChange={(e) => setNewBotUsd(e.target.value)}
                            className="h-9 bg-background/50 text-sm"
                          />
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground mb-1 block">{token?.symbol} Amount</Label>
                          <Input
                            type="number"
                            placeholder="0"
                            value={newBotToken}
                            onChange={(e) => setNewBotToken(e.target.value)}
                            className="h-9 bg-background/50 text-sm"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button onClick={handleCreateBot} size="sm" className="flex-1">
                          Create Bot
                        </Button>
                        <Button onClick={() => setShowCreateBot(false)} size="sm" variant="outline">
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Bot Cards */}
                  {bots.length > 0 ? (
                    bots.map((bot) => (
                      <div 
                        key={bot.id} 
                        className={`bg-secondary/20 border rounded-xl p-3 transition-all ${
                          selectedBotId === bot.id 
                            ? 'border-primary bg-primary/5' 
                            : 'border-border hover:border-primary/50'
                        }`}
                      >
                        <div 
                          className="flex items-center justify-between cursor-pointer"
                          onClick={() => setSelectedBotId(selectedBotId === bot.id ? null : bot.id)}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                              bot.status === 'active' ? 'bg-success/20' : 'bg-secondary'
                            }`}>
                              <Bot className={`w-5 h-5 ${bot.status === 'active' ? 'text-success' : 'text-muted-foreground'}`} />
                            </div>
                            <div>
                              <p className="font-medium">Bot #{bot.bot_index}</p>
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <span className={bot.status === 'active' ? 'text-success' : ''}>
                                  {bot.status === 'active' ? '● Active' : '○ Idle'}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-mono text-success">${formatNumber(bot.usdt_balance || 0)}</p>
                            <p className="text-xs text-blue-400">{formatNumber(bot.token_balance || 0)} {token?.symbol}</p>
                          </div>
                        </div>

                        {/* Expanded Fund Form */}
                        {selectedBotId === bot.id && (
                          <div className="mt-3 pt-3 border-t border-border space-y-3">
                            <p className="text-xs text-muted-foreground">Add liquidity to this bot from your balance:</p>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <Label className="text-xs text-success mb-1 block">USD</Label>
                                <Input
                                  type="number"
                                  placeholder="0.00"
                                  value={fundUsdAmount}
                                  onChange={(e) => setFundUsdAmount(e.target.value)}
                                  className="h-9 bg-background/50 border-success/30 text-sm"
                                />
                              </div>
                              <div>
                                <Label className="text-xs text-blue-400 mb-1 block">{token?.symbol}</Label>
                                <Input
                                  type="number"
                                  placeholder="0"
                                  value={fundTokenAmount}
                                  onChange={(e) => setFundTokenAmount(e.target.value)}
                                  className="h-9 bg-background/50 border-blue-500/30 text-sm"
                                />
                              </div>
                            </div>
                            <Button onClick={handleFundBot} size="sm" className="w-full">
                              <Wallet className="w-4 h-4 mr-2" />
                              Fund Bot
                            </Button>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-muted-foreground bg-secondary/10 rounded-xl">
                      <Bot className="w-10 h-10 mx-auto mb-2 opacity-30" />
                      <p className="text-sm">No bots yet</p>
                      <p className="text-xs">Create your first bot above</p>
                    </div>
                  )}
                </div>

                {/* Info Note */}
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3 text-xs text-blue-300">
                  <p className="font-medium mb-1">💡 Smart Bot Behavior</p>
                  <p className="text-blue-300/80">
                    Bots will gradually use the liquidity you provide. They won't make sudden large trades - 
                    instead they'll place small orders over time to maintain smooth price movement.
                  </p>
                </div>
              </>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
};
