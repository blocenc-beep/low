// ============= Trading Types =============

import type { Database } from "@/integrations/supabase/types";

// Database row types
export type Token = Database["public"]["Tables"]["tokens"]["Row"];
export type Order = Database["public"]["Tables"]["orders"]["Row"];
export type Holding = Database["public"]["Tables"]["holdings"]["Row"];
export type Trade = Database["public"]["Tables"]["trades"]["Row"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

// Partial Token for list views (minimal columns query)
export interface TokenListItem {
  id: string;
  symbol: string;
  name: string;
  current_price: number | null;
  market_price?: number | null;
  price_change_24h: number | null;
  volume_24h: number | null;
  market_cap: number | null;
  created_at: string | null;
  logo_url?: string | null;
  creator_id?: string | null;
  high_24h?: number | null;
  low_24h?: number | null;
  open_24h?: number | null;
  total_supply?: number | null;
  circulating_supply?: number | null;
  owner_reserve?: number | null;
  // Optional fields for admin modals
  bot_initial_liquidity_usdt?: number | null;
  bot_token_allocation_percent?: number | null;
}

// Extended Token with optional fields for UI state
export interface TokenWithUI extends Token {
  isNew?: boolean;
  priceChange?: number;
}

// Holding with embedded token data
export interface HoldingWithToken extends Holding {
  tokens?: Token | null;
}

// Processed holding for UI
export interface ProcessedHolding {
  amount: number;
  buy_price: number;
  token?: Token | null;
}

// Holdings map by token_id
export type HoldingsMap = Record<string, ProcessedHolding>;

// Order for OrderBook component
export interface OrderBookOrder {
  id: number;
  price: number;
  amount: number;
  side: "buy" | "sell";
  user_id: string;
}

// Grouped order for display
export interface GroupedOrder {
  price: number;
  amount: number;
  total: number;
  orders: OrderBookOrder[];
}

// Profit/Loss calculation
export interface ProfitLoss {
  amount: number;
  percent: number;
}

// 24h Stats
export interface Stats24h {
  change: number;
  high: number;
  low: number;
}

// Session from Supabase Auth
export interface AuthSession {
  user: {
    id: string;
    email?: string;
    created_at: string;
  };
}

// Error with message property
export interface AppError {
  message: string;
  code?: string;
}

// Function type utilities
export type AnyFunction = (...args: unknown[]) => unknown;

// Debounce function types
export type DebouncedFunction<T extends AnyFunction> = {
  (...args: Parameters<T>): void;
  immediate: (...args: Parameters<T>) => void;
  cancel: () => void;
};

// IndexedDB types
export interface CachedCandle {
  token_id: string;
  timeframe: string;
  timestamp: string;
  open_price: number;
  high_price: number;
  low_price: number;
  close_price: number;
  volume: number;
  cached_at: number;
}

export interface CachedOrderbook {
  token_id: string;
  bids: Array<{ price: number; amount: number; total: number }>;
  asks: Array<{ price: number; amount: number; total: number }>;
  last_price: number;
  cached_at: number;
}

export interface CachedToken {
  id: string;
  name: string;
  symbol: string;
  current_price: number;
  market_cap: number;
  cached_at: number;
}

export interface UserSetting {
  key: string;
  value: unknown;
  updated_at: number;
}

// Event detail types
export interface TradeCompletedEventDetail {
  userId?: string;
  tokenId?: string;
  price?: number;
  amount?: number;
}

export interface OrderbookPriceClickEventDetail {
  price: number;
}

// Component prop types
export interface TokenSelectorToken {
  id: string;
  name: string;
  symbol: string;
  current_price: number | null;
  market_cap: number | null;
  price_change_24h: number | null;
  logo_url: string | null;
  volume_24h: number | null;
}

// Realtime payload types
export interface TokenRealtimePayload {
  new: {
    id: string;
    current_price: number | null;
    market_price: number | null;
    market_cap: number | null;
    volume_24h: number | null;
    price_change_24h: number | null;
    high_24h: number | null;
    low_24h: number | null;
  };
}

export interface CandleRealtimePayload {
  new: {
    timestamp: string;
    open_price: number;
    high_price: number;
    low_price: number;
    close_price: number;
    volume: number;
    timeframe: string;
    token_id: string;
  };
}

export interface OrderRealtimePayload {
  new: {
    id: number;
    user_id: string;
    token_id: string;
    side: string;
    order_type: string;
    price: number | null;
    amount: number;
    filled_amount: number | null;
    status: string | null;
    created_at: string | null;
    is_bot: boolean | null;
  };
}

// Crosshair move params for lightweight-charts
export interface CrosshairMoveParam {
  time?: number;
  seriesData?: Map<unknown, { open: number; high: number; low: number; close: number }>;
}

// Trade marker for chart display (Binance-style B/S markers)
export interface TradeMarker {
  id: number;           // trade id
  time: number;         // timestamp in seconds
  type: 'buy' | 'sell';
  price: number;
  amount: number;
}

// User trade completed event detail
export interface UserTradeCompletedEventDetail {
  tokenId: string;
  type: 'buy' | 'sell';
  price: number;
  amount: number;
  timestamp: number;
  tradeId?: number;
}
