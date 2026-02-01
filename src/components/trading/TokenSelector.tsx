import React, { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ChevronDown, Search, Flame, Star, TrendingUp, Clock, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { TokenListItem } from "@/types/trading";

const formatNumber = (num: string | number) => {
  const value = typeof num === "string" ? parseFloat(num) : num;
  if (value >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(2)}K`;
  return value.toFixed(2);
};

const formatPrice = (price: number) => {
  if (price >= 1000) return price.toFixed(2);
  if (price >= 1) return price.toFixed(4);
  if (price >= 0.01) return price.toFixed(6);
  return price.toFixed(8);
};

type FilterTab = "hot" | "new" | "gainers" | "losers" | "volume";

interface TokenSelectorProps {
  selectedToken: TokenListItem | null;
  onSelectToken: (token: TokenListItem | null) => void;
  userId: string;
  onOpenChange?: (open: boolean) => void;
  externalOpen?: boolean;
}

export const TokenSelector = ({ selectedToken, onSelectToken, userId, onOpenChange, externalOpen }: TokenSelectorProps) => {
  const [tokens, setTokens] = useState<TokenListItem[]>([]);
  const [isOpenInternal, setIsOpenInternal] = useState(false);
  const isOpen = externalOpen !== undefined ? externalOpen : isOpenInternal;
  const setIsOpen = (open: boolean) => {
    setIsOpenInternal(open);
    onOpenChange?.(open);
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterTab>("hot");
  const defaultTokenSet = React.useRef(false);

  useEffect(() => {
    loadTokens();

    // Poll every 5 minutes - ultra low data usage for token list
    const pollInterval = setInterval(() => {
      loadTokens();
    }, 300000); // 5 minutes

    return () => {
      clearInterval(pollInterval);
    };
  }, []);

  const loadTokens = async () => {
    // OPTIMIZED: Select only needed columns - INCLUDE all 24h stats for real-time updates!
    const { data } = await supabase
      .from("tokens")
      .select("id, symbol, name, current_price, market_price, price_change_24h, volume_24h, market_cap, high_24h, low_24h, open_24h, creator_id, created_at")
      .order("created_at", { ascending: true });

    if (data && data.length > 0) {
      setTokens(data as TokenListItem[]);
      
      if (!selectedToken && !defaultTokenSet.current) {
        const savedTokenId = localStorage.getItem('nexus-selected-token');
        if (savedTokenId) {
          const savedToken = data.find(t => t.id === savedTokenId);
          if (savedToken) {
            onSelectToken(savedToken);
          } else {
            onSelectToken(data[0]);
          }
        } else {
          onSelectToken(data[0]);
        }
        defaultTokenSet.current = true;
      }
    }
  };

  const handleDeleteToken = async (e: React.MouseEvent, tokenToDelete: TokenListItem) => {
    e.stopPropagation();
    if (!confirm(`Delete ${tokenToDelete.symbol}? This will permanently delete ALL data (trades, orders, candles, holdings)`)) {
      return;
    }

    try {
      await supabase.from("trades").delete().eq("token_id", tokenToDelete.id);
      await supabase.from("orders").delete().eq("token_id", tokenToDelete.id);
      await supabase.from("candles").delete().eq("token_id", tokenToDelete.id);
      await supabase.from("holdings").delete().eq("token_id", tokenToDelete.id);
      await supabase.from("tokens").delete().eq("id", tokenToDelete.id);

      if (selectedToken?.id === tokenToDelete.id) {
        localStorage.removeItem('nexus-selected-token');
        onSelectToken(null);
        defaultTokenSet.current = false;
      }

      alert(`Token ${tokenToDelete.symbol} and all data permanently deleted!`);
    } catch (error) {
      const appError = error as { message?: string };
      alert("Delete failed: " + (appError.message || "Unknown error"));
    }
  };

  const handleSelectToken = (token: TokenListItem) => {
    onSelectToken(token);
    localStorage.setItem('nexus-selected-token', token.id);
    setIsOpen(false);
  };

  // Filter and sort tokens
  const getFilteredTokens = () => {
    let filtered = [...tokens];
    
    // Search filter
    if (searchQuery) {
      filtered = filtered.filter(t => 
        t.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    // Sort by filter
    switch (activeFilter) {
      case "hot":
        filtered.sort((a, b) => parseFloat(String(b.volume_24h || 0)) - parseFloat(String(a.volume_24h || 0)));
        break;
      case "new":
        filtered.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
        break;
      case "gainers":
        filtered.sort((a, b) => parseFloat(String(b.price_change_24h || 0)) - parseFloat(String(a.price_change_24h || 0)));
        break;
      case "losers":
        filtered.sort((a, b) => parseFloat(String(a.price_change_24h || 0)) - parseFloat(String(b.price_change_24h || 0)));
        break;
      case "volume":
        filtered.sort((a, b) => parseFloat(String(b.volume_24h || 0)) - parseFloat(String(a.volume_24h || 0)));
        break;
    }

    return filtered;
  };

  const filteredTokens = getFilteredTokens();

  const filterTabs = [
    { id: "hot" as FilterTab, label: "Hot", icon: Flame },
    { id: "new" as FilterTab, label: "New", icon: Clock },
    { id: "gainers" as FilterTab, label: "Gainers", icon: TrendingUp },
    { id: "losers" as FilterTab, label: "Losers", icon: TrendingUp },
    { id: "volume" as FilterTab, label: "Volume", icon: Star },
  ];

  return (
    <>
      <Button 
        variant="ghost" 
        size="sm" 
        className="gap-1 h-8 text-xs hover:bg-secondary/50"
        onClick={() => setIsOpen(true)}
      >
        {selectedToken ? (
          <>
            <span className="font-bold text-foreground">{selectedToken.symbol}</span>
            <span className="text-muted-foreground">/ USDT</span>
          </>
        ) : (
          "Select Token"
        )}
        <ChevronDown className="h-3 w-3 text-muted-foreground" />
      </Button>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-md h-[85vh] p-0 bg-[hsl(0,0%,8%)] border-border/50 flex flex-col">
          {/* Header */}
          <DialogHeader className="p-4 pb-0 shrink-0">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-lg font-bold text-foreground">Markets</DialogTitle>
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-8 w-8"
                onClick={() => setIsOpen(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </DialogHeader>

          {/* Search Bar */}
          <div className="px-4 py-3 shrink-0">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search trading pairs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 bg-[hsl(0,0%,12%)] border-border/30 h-10 text-sm"
              />
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="px-4 shrink-0">
            <div className="flex gap-1 overflow-x-auto pb-2 scrollbar-hide">
              {filterTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveFilter(tab.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                      isActive 
                        ? "bg-primary/20 text-primary" 
                        : "bg-[hsl(0,0%,14%)] text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icon className={`h-3 w-3 ${tab.id === "losers" ? "rotate-180" : ""}`} />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Spot / USDT Header */}
          <div className="px-4 py-2 flex items-center justify-between border-b border-border/30 shrink-0">
            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold text-foreground border-b-2 border-primary pb-1">Spot</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground bg-[hsl(0,0%,14%)] px-2 py-1 rounded">USDT</span>
            </div>
          </div>

          {/* Column Headers */}
          <div className="px-4 py-2 grid grid-cols-3 text-[10px] text-muted-foreground uppercase shrink-0">
            <span>Trading Pairs / Vol</span>
            <span className="text-right">Price</span>
            <span className="text-right">24H Change</span>
          </div>

          {/* Token List */}
          <ScrollArea className="flex-1 min-h-0">
            <div className="px-4 pb-4">
              {filteredTokens.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No tokens found
                </div>
              ) : (
                filteredTokens.map((token) => {
                  const price = parseFloat(String(token.market_price || token.current_price || 0));
                  const change = parseFloat(String(token.price_change_24h || 0));
                  const volume = parseFloat(String(token.volume_24h || 0));
                  const isPositive = change >= 0;
                  const isSelected = selectedToken?.id === token.id;

                  return (
                    <button
                      key={token.id}
                      onClick={() => handleSelectToken(token)}
                      className={`w-full grid grid-cols-3 items-center py-3 border-b border-border/20 hover:bg-[hsl(0,0%,12%)] transition-colors ${
                        isSelected ? "bg-primary/10" : ""
                      }`}
                    >
                      {/* Token Name & Volume */}
                      <div className="flex flex-col items-start gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm text-foreground">{token.symbol}</span>
                          <span className="text-muted-foreground text-xs">/ USDT</span>
                          <Flame className="h-3 w-3 text-orange-500" />
                          {token.creator_id === userId && (
                            <button
                              onClick={(e) => handleDeleteToken(e, token)}
                              className="text-xs text-red-500 hover:text-red-700 font-bold ml-1"
                            >
                              ×
                            </button>
                          )}
                        </div>
                        <span className="text-[10px] text-muted-foreground">
                          {formatNumber(volume)} USDT
                        </span>
                      </div>

                      {/* Price */}
                      <div className="flex flex-col items-end gap-0.5">
                        <span className={`font-semibold text-sm ${isPositive ? "text-[hsl(142,76%,36%)]" : "text-[hsl(0,84%,60%)]"}`}>
                          {formatPrice(price)}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          ≈ ${formatPrice(price)}
                        </span>
                      </div>

                      {/* 24H Change Badge */}
                      <div className="flex justify-end">
                        <span className={`px-2.5 py-1 rounded text-xs font-semibold min-w-[70px] text-center ${
                          isPositive 
                            ? "bg-[hsl(142,76%,36%)] text-white" 
                            : "bg-[hsl(0,84%,60%)] text-white"
                        }`}>
                          {isPositive ? "+" : ""}{change.toFixed(2)}%
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
};
