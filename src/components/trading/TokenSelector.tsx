import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const TokenSelector = ({ selectedToken, onSelectToken, userId }: any) => {
  const [tokens, setTokens] = useState<any[]>([]);
  const [hasInitialized, setHasInitialized] = useState(false);

  useEffect(() => {
    loadTokens();

    const channel = supabase
      .channel("tokens-list")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "tokens",
      }, () => {
        loadTokens();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const loadTokens = async () => {
    const { data } = await supabase
      .from("tokens")
      .select("*")
      .order("created_at", { ascending: false });

    if (data && data.length > 0) {
      setTokens(data);
      
      // Only auto-select first token on initial load
      if (!selectedToken && !hasInitialized) {
        onSelectToken(data[0]);
        setHasInitialized(true);
      }
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1 h-8 text-xs">
          {selectedToken ? (
            <>
              <span className="font-semibold">{selectedToken.symbol}</span>
              <span className="text-muted-foreground">/ USDT</span>
            </>
          ) : (
            "Select Token"
          )}
          <ChevronDown className="h-3 w-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64 max-h-96 overflow-y-auto">
        {tokens.map((token) => (
          <DropdownMenuItem
            key={token.id}
            onClick={() => onSelectToken(token)}
            className="flex justify-between cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span className="font-medium">{token.symbol}/USDT</span>
              {token.creator_id === userId && (
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (confirm(`Delete ${token.symbol}?`)) {
                      await supabase.from("tokens").delete().eq("id", token.id);
                    }
                  }}
                  className="text-xs text-red-500 hover:text-red-700"
                >
                  ×
                </button>
              )}
            </div>
            <span className={parseFloat(token.price_change_24h) >= 0 ? "text-success" : "text-danger"}>
              {parseFloat(token.price_change_24h).toFixed(2)}%
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
