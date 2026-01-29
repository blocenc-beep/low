// Format numbers to K/M/B/T format
export const formatNumber = (num: number, decimals: number = 2): string => {
  if (num === 0) return "0";
  
  const absNum = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  
  if (absNum >= 1_000_000_000_000) {
    return sign + (absNum / 1_000_000_000_000).toFixed(decimals) + "T";
  }
  if (absNum >= 1_000_000_000) {
    return sign + (absNum / 1_000_000_000).toFixed(decimals) + "B";
  }
  if (absNum >= 1_000_000) {
    return sign + (absNum / 1_000_000).toFixed(decimals) + "M";
  }
  // Only use K suffix for 100K and above
  if (absNum >= 100_000) {
    return sign + (absNum / 1_000).toFixed(decimals) + "K";
  }
  // Below 100K: show raw number with comma separators
  if (absNum >= 1_000) {
    return sign + absNum.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }
  
  return sign + absNum.toFixed(decimals);
};

// Format price with appropriate decimals
export const formatPrice = (price: number): string => {
  if (price === 0) return "0.00";
  
  const absPrice = Math.abs(price);
  
  // Price > $1,000: 2 decimal places (e.g., BTC $95,450.50)
  if (absPrice > 1000) {
    return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  
  // Price $1 - $1,000: 4 decimal places (e.g., ETH $2,500.1234)
  if (absPrice >= 1) {
    return price.toFixed(4);
  }
  
  // Price $0.1 - $1: 6 decimal places (e.g., ADA $0.456789)
  if (absPrice >= 0.1) {
    return price.toFixed(6);
  }
  
  // Price < $0.1 (Meme Coins): 8-10 decimal places
  if (absPrice >= 0.00000001) {
    return price.toFixed(10);
  }
  
  // Very small prices: exponential notation
  return price.toExponential(2);
};

// Format supply/amount with K/M/B/T
export const formatSupply = (supply: number): string => {
  return formatNumber(supply, 2);
};

// Parse formatted number back to raw number
export const parseFormattedNumber = (value: string): number => {
  const cleaned = value.replace(/,/g, "").toUpperCase();
  
  if (cleaned.endsWith("T")) {
    return parseFloat(cleaned.slice(0, -1)) * 1_000_000_000_000;
  }
  if (cleaned.endsWith("B")) {
    return parseFloat(cleaned.slice(0, -1)) * 1_000_000_000;
  }
  if (cleaned.endsWith("M")) {
    return parseFloat(cleaned.slice(0, -1)) * 1_000_000;
  }
  if (cleaned.endsWith("K")) {
    return parseFloat(cleaned.slice(0, -1)) * 1_000;
  }
  
  return parseFloat(cleaned) || 0;
};

// Human-like bot names
export const BOT_NAMES = [
  "alex_69", "moonboy420", "crypto_king", "jessica_trades", "diamond_hands",
  "whale_hunter", "degen_master", "pump_it_up", "hodl_forever", "satoshi_fan",
  "eth_maxi", "solana_lover", "pepe_believer", "shiba_army", "doge_to_moon",
  "trading_pro", "yolo_trader", "chad_investor", "lambo_soon", "ngmi_maybe",
  "wagmi_always", "rekt_again", "paper_hands", "green_candle", "red_dildo",
  "bull_run", "bear_trap", "liquidated", "margin_call", "leverage_king",
  "spot_only", "futures_degen", "perps_master", "long_btc", "short_eth",
  "ape_in", "fomo_buyer", "panic_seller", "swing_trader", "scalper_pro",
  "position_trader", "day_trader", "night_owl", "early_bird", "asian_session",
  "london_open", "nyse_close", "btc_maximalist", "altcoin_hunter", "gem_finder",
  "100x_hunter", "rugpull_survivor", "presale_king", "launchpad_sniper", "bot_destroyer",
  "whale_watcher", "volume_tracker", "chart_wizard", "ta_master", "fa_believer",
  "news_trader", "event_trader", "arb_hunter", "dex_sniper", "cex_lover",
  "binance_user", "kucoin_fan", "okx_trader", "bybit_degen", "mexc_explorer",
  "coinbase_normie", "kraken_pro", "ftx_survivor", "luna_refugee", "terra_victim",
  "celsius_loser", "voyager_bagholder", "3ac_hater", "sbf_enemy", "cz_follower",
  "vitalik_simp", "charles_believer", "do_kwon_victim", "su_zhu_hater", "kyle_davies_enemy",
  "michael_saylor", "elon_follower", "cathie_wood", "warren_buffett", "ray_dalio",
  "peter_schiff", "max_keiser", "anthony_pomp", "raoul_pal", "mike_novogratz"
];

// Generate random bot username
export const generateBotUsername = (index: number): string => {
  const baseName = BOT_NAMES[index % BOT_NAMES.length];
  const suffix = Math.floor(index / BOT_NAMES.length);
  return suffix > 0 ? `${baseName}${suffix}` : baseName;
};

// Random avatar URL
export const getAvatarUrl = (seed: string): string => {
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}`;
};
