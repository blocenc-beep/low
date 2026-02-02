import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/formatNumber";
import { 
  Search, 
  Edit2, 
  Save, 
  X, 
  Coins,
  RefreshCw,
  TrendingUp,
  Settings,
  Sliders
} from "lucide-react";
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Slider } from "@/components/ui/slider";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface LiquidityConfig {
  orderBookLiquidity?: number;
  volatilityBuffer?: number;
  minimumSpread?: number;
  maxPriceImpact?: number;
  [key: string]: unknown;
}

interface Token {
  id: string;
  name: string;
  symbol: string;
  current_price: number | null;
  market_cap: number | null;
  volume_24h: number | null;
  circulating_supply: number;
  total_supply: number;
  status: string | null;
  logo_url: string | null;
  algorithm_config: unknown;
}

export const TokensTab = () => {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedToken, setSelectedToken] = useState<Token | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  
  const [editData, setEditData] = useState({
    name: "",
    symbol: "",
    current_price: 0,
  });
  
  const [liquidityConfig, setLiquidityConfig] = useState<LiquidityConfig>({
    orderBookLiquidity: 50,
    volatilityBuffer: 1,
    minimumSpread: 0.5,
    maxPriceImpact: 2,
  });

  useEffect(() => {
    loadTokens();
  }, []);

  const loadTokens = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("tokens")
        .select("*")
        .order("market_cap", { ascending: false });

      if (error) throw error;
      setTokens(data || []);
    } catch (error) {
      console.error("Error loading tokens:", error);
      toast.error("Failed to load tokens");
    } finally {
      setLoading(false);
    }
  };

  const openTokenDetail = (token: Token) => {
    setSelectedToken(token);
    setEditData({
      name: token.name,
      symbol: token.symbol,
      current_price: token.current_price || 0,
    });
    
    const config = token.algorithm_config as LiquidityConfig | null;
    setLiquidityConfig({
      orderBookLiquidity: config?.orderBookLiquidity ?? 50,
      volatilityBuffer: config?.volatilityBuffer ?? 1,
      minimumSpread: config?.minimumSpread ?? 0.5,
      maxPriceImpact: config?.maxPriceImpact ?? 2,
    });
    setEditMode(false);
  };

  const handleSave = async () => {
    if (!selectedToken) return;
    setSaving(true);

    try {
      // Merge new liquidityConfig with existing algorithm_config to preserve market_state, algorithm_version, etc.
      const mergedConfig = {
        ...((selectedToken.algorithm_config as Record<string, unknown>) || {}),
        ...liquidityConfig,
      };
      
      const { error } = await supabase
        .from("tokens")
        .update({
          name: editData.name,
          symbol: editData.symbol.toUpperCase(),
          current_price: editData.current_price,
          algorithm_config: JSON.parse(JSON.stringify(mergedConfig)),
        })
        .eq("id", selectedToken.id);

      if (error) throw error;

      toast.success("Token updated successfully");
      setEditMode(false);
      loadTokens();
      
      setSelectedToken({
        ...selectedToken,
        ...editData,
        algorithm_config: liquidityConfig,
      });
    } catch (error) {
      console.error("Error updating token:", error);
      toast.error("Failed to update token");
    } finally {
      setSaving(false);
    }
  };

  const filteredTokens = tokens.filter(t => 
    !search || 
    t.name.toLowerCase().includes(search.toLowerCase()) ||
    t.symbol.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-3 border-b border-border">
        <div className="flex items-center gap-2 mb-3">
          <Coins className="w-4 h-4 text-primary" />
          <span className="font-medium text-sm">Token Management ({tokens.length})</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 ml-auto"
            onClick={loadTokens}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            placeholder="Search tokens..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      {/* Token List */}
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-2">
          {loading ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              Loading...
            </div>
          ) : filteredTokens.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No tokens found
            </div>
          ) : (
            filteredTokens.map((token) => (
              <button
                key={token.id}
                onClick={() => openTokenDetail(token)}
                className="w-full p-3 rounded-lg bg-card border border-border hover:border-primary/50 transition-colors text-left"
              >
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    {token.logo_url ? (
                      <img src={token.logo_url} className="w-8 h-8 rounded-full object-cover" />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                        <Coins className="w-4 h-4 text-primary" />
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-medium">{token.symbol}</div>
                      <div className="text-xs text-muted-foreground truncate max-w-[150px]">
                        {token.name}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-primary">
                      ${formatNumber(token.current_price || 0, 4)}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Vol: ${formatNumber(token.volume_24h || 0, 0)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                    token.status === 'active' 
                      ? 'bg-success/20 text-success' 
                      : 'bg-muted text-muted-foreground'
                  }`}>
                    {token.status || 'unknown'}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    MCap: ${formatNumber(token.market_cap || 0, 0)}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </ScrollArea>

      {/* Token Detail Modal */}
      <Dialog open={!!selectedToken} onOpenChange={(open) => !open && setSelectedToken(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Coins className="w-4 h-4" />
              Token Settings
              {!editMode && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 ml-auto"
                  onClick={() => setEditMode(true)}
                >
                  <Edit2 className="w-3.5 h-3.5 mr-1" />
                  Edit
                </Button>
              )}
            </DialogTitle>
          </DialogHeader>

          {selectedToken && (
            <div className="space-y-4">
              {/* Token Info */}
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                {selectedToken.logo_url ? (
                  <img src={selectedToken.logo_url} className="w-12 h-12 rounded-full object-cover" />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center">
                    <Coins className="w-6 h-6 text-primary" />
                  </div>
                )}
                <div className="flex-1">
                  <div className="text-sm font-medium">{selectedToken.symbol}</div>
                  <div className="text-xs text-muted-foreground">{selectedToken.name}</div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-primary">
                    ${formatNumber(selectedToken.current_price || 0, 4)}
                  </div>
                </div>
              </div>

              {/* Editable Fields */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Name</label>
                  {editMode ? (
                    <Input
                      value={editData.name}
                      onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                      className="h-9"
                    />
                  ) : (
                    <div className="text-sm p-2 bg-muted/30 rounded">{selectedToken.name}</div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">Symbol</label>
                    {editMode ? (
                      <Input
                        value={editData.symbol}
                        onChange={(e) => setEditData({ ...editData, symbol: e.target.value })}
                        className="h-9 uppercase"
                      />
                    ) : (
                      <div className="text-sm p-2 bg-muted/30 rounded">{selectedToken.symbol}</div>
                    )}
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" /> Price
                    </label>
                    {editMode ? (
                      <Input
                        type="number"
                        step="0.0001"
                        value={editData.current_price}
                        onChange={(e) => setEditData({ ...editData, current_price: parseFloat(e.target.value) || 0 })}
                        className="h-9"
                      />
                    ) : (
                      <div className="text-sm p-2 bg-muted/30 rounded font-semibold text-primary">
                        ${formatNumber(selectedToken.current_price || 0, 4)}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Liquidity Controls */}
              <div className="p-3 rounded-lg bg-primary/5 border border-primary/10">
                <div className="flex items-center gap-2 mb-3">
                  <Sliders className="w-4 h-4 text-primary" />
                  <span className="text-sm font-medium">Liquidity Controls</span>
                </div>

                <div className="space-y-4">
                  {/* Order Book Liquidity */}
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Order Book Liquidity</span>
                      <span className="font-medium">{liquidityConfig.orderBookLiquidity}%</span>
                    </div>
                    {editMode ? (
                      <Slider
                        value={[liquidityConfig.orderBookLiquidity || 50]}
                        onValueChange={([v]) => setLiquidityConfig({ ...liquidityConfig, orderBookLiquidity: v })}
                        min={10}
                        max={100}
                        step={5}
                        className="w-full"
                      />
                    ) : (
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${liquidityConfig.orderBookLiquidity || 50}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Volatility Buffer */}
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Volatility Buffer</span>
                      <span className="font-medium">{liquidityConfig.volatilityBuffer}%</span>
                    </div>
                    {editMode ? (
                      <Slider
                        value={[liquidityConfig.volatilityBuffer || 1]}
                        onValueChange={([v]) => setLiquidityConfig({ ...liquidityConfig, volatilityBuffer: v })}
                        min={0.1}
                        max={5}
                        step={0.1}
                        className="w-full"
                      />
                    ) : (
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-yellow-500 rounded-full"
                          style={{ width: `${((liquidityConfig.volatilityBuffer || 1) / 5) * 100}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Minimum Spread */}
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Minimum Spread</span>
                      <span className="font-medium">{liquidityConfig.minimumSpread}%</span>
                    </div>
                    {editMode ? (
                      <Slider
                        value={[liquidityConfig.minimumSpread || 0.5]}
                        onValueChange={([v]) => setLiquidityConfig({ ...liquidityConfig, minimumSpread: v })}
                        min={0.1}
                        max={2}
                        step={0.1}
                        className="w-full"
                      />
                    ) : (
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-blue-500 rounded-full"
                          style={{ width: `${((liquidityConfig.minimumSpread || 0.5) / 2) * 100}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Max Price Impact */}
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground">Max Price Impact</span>
                      <span className="font-medium">{liquidityConfig.maxPriceImpact}%</span>
                    </div>
                    {editMode ? (
                      <Slider
                        value={[liquidityConfig.maxPriceImpact || 2]}
                        onValueChange={([v]) => setLiquidityConfig({ ...liquidityConfig, maxPriceImpact: v })}
                        min={1}
                        max={10}
                        step={0.5}
                        className="w-full"
                      />
                    ) : (
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-destructive rounded-full"
                          style={{ width: `${((liquidityConfig.maxPriceImpact || 2) / 10) * 100}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Stats (Read Only) */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded bg-muted/30">
                  <span className="text-muted-foreground">Market Cap</span>
                  <div className="font-medium">${formatNumber(selectedToken.market_cap || 0, 0)}</div>
                </div>
                <div className="p-2 rounded bg-muted/30">
                  <span className="text-muted-foreground">24h Volume</span>
                  <div className="font-medium">${formatNumber(selectedToken.volume_24h || 0, 0)}</div>
                </div>
                <div className="p-2 rounded bg-muted/30">
                  <span className="text-muted-foreground">Circulating</span>
                  <div className="font-medium">{formatNumber(selectedToken.circulating_supply, 0)}</div>
                </div>
                <div className="p-2 rounded bg-muted/30">
                  <span className="text-muted-foreground">Total Supply</span>
                  <div className="font-medium">{formatNumber(selectedToken.total_supply, 0)}</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 sticky bottom-0 bg-background pt-2">
                {editMode ? (
                  <>
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => setEditMode(false)}
                    >
                      <X className="w-4 h-4 mr-1" />
                      Cancel
                    </Button>
                    <Button
                      className="flex-1"
                      onClick={handleSave}
                      disabled={saving}
                    >
                      <Save className="w-4 h-4 mr-1" />
                      {saving ? "Saving..." : "Save"}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => setSelectedToken(null)}
                  >
                    Close
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
