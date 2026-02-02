import { formatNumber } from "@/lib/formatNumber";
import { Globe, ExternalLink, TrendingUp, TrendingDown, Coins, BarChart3, Award, CircleDollarSign, Users, Clock } from "lucide-react";
import type { TokenListItem } from "@/types/trading";
import { cn } from "@/lib/utils";

interface CoinInfoPanelProps {
  token: TokenListItem;
}

export const CoinInfoPanel = ({ token }: CoinInfoPanelProps) => {
  const priceChange = Number(token.price_change_24h || 0);
  const isPositive = priceChange >= 0;
  
  // Calculate ATH (using high_24h as proxy for now)
  const ath = Number(token.high_24h || token.current_price || 0);
  
  // Sample description based on token symbol
  const getDescription = () => {
    if (token.symbol === 'BTC') {
      return "Bitcoin is the world's first cryptocurrency designed to operate decentralized over a blockchain. Unlike traditional currencies, it can be used as a store of value and for making digital payments without a central authority like a bank or a financial institution.";
    }
    if (token.symbol === 'TON') {
      return "TON (The Open Network) is a decentralized and open internet platform made up of several components. These include TON Blockchain, TON DNS, TON Storage, and TON Sites. TON Blockchain is designed to handle millions of transactions per second.";
    }
    return `${token.name} is a digital asset traded on this exchange. View the chart for price history and market data.`;
  };

  const stats = [
    { 
      label: "Market Cap", 
      value: `$${formatNumber(token.market_cap || 0)}`,
      icon: CircleDollarSign 
    },
    { 
      label: "Circulating Supply", 
      value: formatNumber(token.circulating_supply || 0),
      icon: Coins 
    },
    { 
      label: "Total Supply", 
      value: formatNumber(token.total_supply || 0),
      icon: BarChart3 
    },
    { 
      label: "24h Volume", 
      value: `$${formatNumber(token.volume_24h || 0)}`,
      icon: TrendingUp 
    },
    { 
      label: "24h High", 
      value: `$${formatNumber(token.high_24h || 0)}`,
      icon: TrendingUp 
    },
    { 
      label: "24h Low", 
      value: `$${formatNumber(token.low_24h || 0)}`,
      icon: TrendingDown 
    },
    { 
      label: "ATH", 
      value: `$${formatNumber(ath)}`,
      icon: Award 
    },
  ];

  return (
    <div className="h-full overflow-y-auto bg-background">
      <div className="p-4 space-y-6">
        {/* Token Header */}
        <div className="flex items-center gap-3">
          {token.logo_url ? (
            <img 
              src={token.logo_url} 
              alt={token.symbol} 
              className="w-12 h-12 rounded-full object-cover border-2 border-primary/20"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-lg">
              {token.symbol.charAt(0)}
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <span className="text-primary font-bold text-lg">{token.symbol}</span>
              <span className="text-foreground">{token.name}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold tabular-nums">${formatNumber(token.current_price || 0)}</span>
              <span className={cn(
                "text-sm font-medium px-1.5 py-0.5 rounded",
                isPositive ? "text-success bg-success/10" : "text-danger bg-danger/10"
              )}>
                {isPositive ? '+' : ''}{priceChange.toFixed(2)}%
              </span>
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div 
                key={stat.label}
                className="bg-card/50 border border-border rounded-lg p-3 hover:bg-card/80 transition-colors"
              >
                <div className="flex items-center gap-2 mb-1">
                  <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">{stat.label}</span>
                </div>
                <span className="text-sm font-semibold text-foreground tabular-nums">{stat.value}</span>
              </div>
            );
          })}
        </div>

        {/* About Section */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Globe className="w-4 h-4 text-primary" />
            What is {token.name}?
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {getDescription()}
          </p>
        </div>

        {/* Links Section (placeholder for future) */}
        <div className="space-y-2">
          <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Resources</h4>
          <div className="flex flex-wrap gap-2">
            <a 
              href="#" 
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary/50 hover:bg-secondary text-xs font-medium text-foreground transition-colors"
            >
              <Globe className="w-3 h-3" />
              Website
              <ExternalLink className="w-2.5 h-2.5 text-muted-foreground" />
            </a>
            <a 
              href="#" 
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary/50 hover:bg-secondary text-xs font-medium text-foreground transition-colors"
            >
              <BarChart3 className="w-3 h-3" />
              Explorer
              <ExternalLink className="w-2.5 h-2.5 text-muted-foreground" />
            </a>
          </div>
        </div>

        {/* Token Created Info */}
        <div className="pt-3 border-t border-border">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="w-3 h-3" />
            <span>Listed on {new Date(token.created_at || Date.now()).toLocaleDateString()}</span>
          </div>
        </div>

        {/* Disclaimer */}
        <p className="text-[10px] text-muted-foreground/60 leading-relaxed">
          The information on this page may have been obtained from third parties. It does not necessarily reflect the views or opinions of this platform and does not constitute investment advice.
        </p>
      </div>
    </div>
  );
};
