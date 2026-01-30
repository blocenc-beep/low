import { useState, useEffect, useCallback } from "react";

interface Candle {
  timestamp: string;
  open_price: number;
  high_price: number;
  low_price: number;
  close_price: number;
  volume: number;
}

export interface ClientStats24h {
  high: number;
  low: number;
  change: number;        // Percentage
  openPrice: number;     // 24h ago price
  volume: number;        // 24h volume
  isLoaded: boolean;     // Whether stats have been calculated
}

const DEFAULT_STATS: ClientStats24h = {
  high: 0,
  low: 0,
  change: 0,
  openPrice: 0,
  volume: 0,
  isLoaded: false,
};

/**
 * Calculate 24h stats from candle data
 * This runs client-side using already-loaded chart candles
 * No extra server calls needed!
 */
function calculate24hStats(candles: Candle[], currentPrice: number): ClientStats24h {
  if (!candles || candles.length === 0) {
    return { 
      high: currentPrice, 
      low: currentPrice, 
      change: 0, 
      openPrice: currentPrice, 
      volume: 0,
      isLoaded: true 
    };
  }

  const now = Date.now();
  const h24Ago = now - 24 * 60 * 60 * 1000;

  // Filter candles within last 24h
  const recent = candles.filter(c => 
    new Date(c.timestamp).getTime() >= h24Ago
  );

  if (recent.length === 0) {
    // Use all available candles if none within 24h
    const allHigh = Math.max(...candles.map(c => c.high_price));
    const allLow = Math.min(...candles.map(c => c.low_price));
    return { 
      high: allHigh > 0 ? allHigh : currentPrice, 
      low: allLow > 0 ? allLow : currentPrice, 
      change: 0, 
      openPrice: currentPrice, 
      volume: 0,
      isLoaded: true 
    };
  }

  const high = Math.max(...recent.map(c => c.high_price));
  const low = Math.min(...recent.map(c => c.low_price));
  const openPrice = recent[0].open_price;
  const volume = recent.reduce((sum, c) => sum + (c.volume || 0), 0);
  const change = openPrice > 0 ? ((currentPrice - openPrice) / openPrice) * 100 : 0;

  return { 
    high: high > 0 ? high : currentPrice, 
    low: low > 0 ? low : currentPrice, 
    change, 
    openPrice, 
    volume,
    isLoaded: true 
  };
}

/**
 * Hook to get client-side calculated 24h stats
 * Listens for candle data from TradingChart component via CustomEvent
 * 
 * Benefits:
 * - Zero extra server calls
 * - Real-time accuracy (instant updates)
 * - No DB subscription needed for stats
 */
export const useClientStats = (tokenId: string | undefined): ClientStats24h => {
  const [stats, setStats] = useState<ClientStats24h>(DEFAULT_STATS);

  const handleCandlesLoaded = useCallback((e: CustomEvent) => {
    if (!tokenId || e.detail?.tokenId !== tokenId) return;

    const { candles, currentPrice } = e.detail;
    const calculatedStats = calculate24hStats(candles, currentPrice);
    setStats(calculatedStats);
  }, [tokenId]);

  // Listen for candle data from TradingChart
  useEffect(() => {
    if (!tokenId) {
      setStats(DEFAULT_STATS);
      return;
    }

    // Add event listener
    window.addEventListener('candles-loaded', handleCandlesLoaded as EventListener);

    return () => {
      window.removeEventListener('candles-loaded', handleCandlesLoaded as EventListener);
    };
  }, [tokenId, handleCandlesLoaded]);

  // Reset stats when token changes
  useEffect(() => {
    setStats(DEFAULT_STATS);
  }, [tokenId]);

  return stats;
};

// Export the calculation function for direct use if needed
export { calculate24hStats };
