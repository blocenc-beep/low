// IndexedDB Cache for Client-Side Data Persistence
import { openDB, DBSchema, IDBPDatabase } from 'idb';

// Drawing types for chart
export interface ChartDrawing {
  id: string;
  type: 'cursor' | 'trendline' | 'horizontal' | 'ray' | 'fib' | 'text';
  points: { time: number | string; price: number }[];
  color: string;
  lineStyle?: number;
  text?: string;
}

// Trade marker types
export interface TradeMarkerData {
  id: number;
  time: number;
  type: 'buy' | 'sell';
  price: number;
  amount: number;
}

interface TradingDBSchema extends DBSchema {
  candles: {
    key: string; // token_id + timeframe + timestamp
    value: {
      token_id: string;
      timeframe: string;
      timestamp: string;
      open_price: number;
      high_price: number;
      low_price: number;
      close_price: number;
      volume: number;
      cached_at: number;
    };
    indexes: {
      'by-token-timeframe': [string, string];
    };
  };
  orderbook: {
    key: string; // token_id
    value: {
      token_id: string;
      bids: Array<{ price: number; amount: number; total: number }>;
      asks: Array<{ price: number; amount: number; total: number }>;
      last_price: number;
      cached_at: number;
    };
  };
  userSettings: {
    key: string;
    value: {
      key: string;
      value: unknown;
      updated_at: number;
    };
  };
  tokens: {
    key: string;
    value: {
      id: string;
      name: string;
      symbol: string;
      current_price: number;
      market_cap: number;
      cached_at: number;
    };
  };
  chartDrawings: {
    key: string; // token_id
    value: {
      token_id: string;
      drawings: ChartDrawing[];
      updated_at: number;
    };
  };
  tradeMarkers: {
    key: string; // `${userId}_${tokenId}`
    value: {
      user_id: string;
      token_id: string;
      markers: TradeMarkerData[];
      updated_at: number;
      synced_from_db: boolean; // true once initial sync from server is done
    };
  };
}

let dbInstance: IDBPDatabase<TradingDBSchema> | null = null;

const DB_NAME = 'nexus-trade-cache';
const DB_VERSION = 1;

export const getDB = async (): Promise<IDBPDatabase<TradingDBSchema>> => {
  if (dbInstance) return dbInstance;
  
  dbInstance = await openDB<TradingDBSchema>(DB_NAME, DB_VERSION + 1, {
    upgrade(db, oldVersion) {
      // Candles store
      if (!db.objectStoreNames.contains('candles')) {
        const candleStore = db.createObjectStore('candles', { keyPath: 'timestamp' });
        candleStore.createIndex('by-token-timeframe', ['token_id', 'timeframe']);
      }
      
      // Orderbook store
      if (!db.objectStoreNames.contains('orderbook')) {
        db.createObjectStore('orderbook', { keyPath: 'token_id' });
      }
      
      // User settings store
      if (!db.objectStoreNames.contains('userSettings')) {
        db.createObjectStore('userSettings', { keyPath: 'key' });
      }
      
      // Tokens store
      if (!db.objectStoreNames.contains('tokens')) {
        db.createObjectStore('tokens', { keyPath: 'id' });
      }
      
      // Chart drawings store (added in version 2)
      if (!db.objectStoreNames.contains('chartDrawings')) {
        db.createObjectStore('chartDrawings', { keyPath: 'token_id' });
      }
      
      // Trade markers store
      if (!db.objectStoreNames.contains('tradeMarkers')) {
        db.createObjectStore('tradeMarkers');
      }
    },
  });
  
  return dbInstance;
};

// ========== CANDLES ==========
export const cacheCandles = async (
  tokenId: string,
  timeframe: string,
  candles: Array<{
    timestamp: string;
    open_price: number;
    high_price: number;
    low_price: number;
    close_price: number;
    volume: number;
  }>
) => {
  const db = await getDB();
  const tx = db.transaction('candles', 'readwrite');
  const store = tx.objectStore('candles');
  
  const now = Date.now();
  
  for (const candle of candles) {
    await store.put({
      ...candle,
      token_id: tokenId,
      timeframe,
      cached_at: now,
    });
  }
  
  await tx.done;
};

export const getCachedCandles = async (
  tokenId: string,
  timeframe: string,
  limit = 500
): Promise<Array<{
  timestamp: string;
  open_price: number;
  high_price: number;
  low_price: number;
  close_price: number;
  volume: number;
}>> => {
  const db = await getDB();
  const tx = db.transaction('candles', 'readonly');
  const index = tx.objectStore('candles').index('by-token-timeframe');
  
  const candles = await index.getAll([tokenId, timeframe]);
  
  // Sort by timestamp descending and limit
  return candles
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, limit)
    .reverse()
    .map(({ token_id, timeframe, cached_at, ...rest }) => rest);
};

export const getLatestCachedCandleTimestamp = async (
  tokenId: string,
  timeframe: string
): Promise<string | null> => {
  const candles = await getCachedCandles(tokenId, timeframe, 1);
  return candles.length > 0 ? candles[candles.length - 1].timestamp : null;
};

// ========== ORDERBOOK ==========
export const cacheOrderbook = async (
  tokenId: string,
  bids: Array<{ price: number; amount: number; total: number }>,
  asks: Array<{ price: number; amount: number; total: number }>,
  lastPrice: number
) => {
  const db = await getDB();
  await db.put('orderbook', {
    token_id: tokenId,
    bids,
    asks,
    last_price: lastPrice,
    cached_at: Date.now(),
  });
};

export const getCachedOrderbook = async (tokenId: string) => {
  const db = await getDB();
  const data = await db.get('orderbook', tokenId);
  
  if (!data) return null;
  
  // Only return if cached within last 30 seconds
  if (Date.now() - data.cached_at > 30000) return null;
  
  return {
    bids: data.bids,
    asks: data.asks,
    last_price: data.last_price,
  };
};

// ========== USER SETTINGS ==========
export const saveSetting = async (key: string, value: unknown) => {
  const db = await getDB();
  await db.put('userSettings', {
    key,
    value,
    updated_at: Date.now(),
  });
};

export const getSetting = async <T>(key: string, defaultValue: T): Promise<T> => {
  const db = await getDB();
  const data = await db.get('userSettings', key);
  return data ? (data.value as T) : defaultValue;
};

// ========== TOKENS ==========
export const cacheTokens = async (tokens: Array<{
  id: string;
  name: string;
  symbol: string;
  current_price: number;
  market_cap: number;
}>) => {
  const db = await getDB();
  const tx = db.transaction('tokens', 'readwrite');
  const store = tx.objectStore('tokens');
  
  const now = Date.now();
  
  for (const token of tokens) {
    await store.put({
      ...token,
      cached_at: now,
    });
  }
  
  await tx.done;
};

export const getCachedTokens = async () => {
  const db = await getDB();
  const tokens = await db.getAll('tokens');
  
  // Only return if cached within last 60 seconds
  const validTokens = tokens.filter(t => Date.now() - t.cached_at < 60000);
  
  return validTokens.map(({ cached_at, ...rest }) => rest);
};

// ========== CHART DRAWINGS ==========
export const saveChartDrawings = async (tokenId: string, drawings: ChartDrawing[]) => {
  const db = await getDB();
  await db.put('chartDrawings', {
    token_id: tokenId,
    drawings,
    updated_at: Date.now(),
  });
};

export const getChartDrawings = async (tokenId: string): Promise<ChartDrawing[]> => {
  const db = await getDB();
  const data = await db.get('chartDrawings', tokenId);
  return data?.drawings || [];
};

export const clearChartDrawings = async (tokenId: string) => {
  const db = await getDB();
  await db.delete('chartDrawings', tokenId);
};

// ========== TRADE MARKERS ==========
const getMarkerKey = (userId: string, tokenId: string) => `${userId}_${tokenId}`;

export const saveTradeMarkers = async (
  userId: string,
  tokenId: string,
  markers: TradeMarkerData[],
  syncedFromDb = false
) => {
  const db = await getDB();
  const key = getMarkerKey(userId, tokenId);
  await db.put('tradeMarkers', {
    user_id: userId,
    token_id: tokenId,
    markers: markers.slice(-100), // Keep max 100 markers
    updated_at: Date.now(),
    synced_from_db: syncedFromDb,
  }, key);
};

export const getTradeMarkers = async (
  userId: string,
  tokenId: string
): Promise<{ markers: TradeMarkerData[]; syncedFromDb: boolean } | null> => {
  const db = await getDB();
  const key = getMarkerKey(userId, tokenId);
  const data = await db.get('tradeMarkers', key);
  
  if (!data) return null;
  
  return {
    markers: data.markers || [],
    syncedFromDb: data.synced_from_db || false,
  };
};

export const addTradeMarker = async (
  userId: string,
  tokenId: string,
  marker: TradeMarkerData
) => {
  const existing = await getTradeMarkers(userId, tokenId);
  const markers = existing?.markers || [];
  
  // Avoid duplicates
  if (!markers.some(m => m.id === marker.id)) {
    markers.push(marker);
    await saveTradeMarkers(userId, tokenId, markers, existing?.syncedFromDb || false);
  }
};

export const clearTradeMarkers = async (userId: string, tokenId: string) => {
  const db = await getDB();
  const key = getMarkerKey(userId, tokenId);
  await db.delete('tradeMarkers', key);
};

// ========== CLEANUP ==========
export const cleanupOldCache = async () => {
  const db = await getDB();
  
  // Clean candles older than 24 hours
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  
  const tx = db.transaction('candles', 'readwrite');
  const store = tx.objectStore('candles');
  
  let cursor = await store.openCursor();
  while (cursor) {
    if (cursor.value.cached_at < oneDayAgo) {
      await cursor.delete();
    }
    cursor = await cursor.continue();
  }
  
  await tx.done;
};
