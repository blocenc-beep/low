// Trade Markers Hook - Manages Buy/Sell markers on chart
// Uses IndexedDB for client-side persistence

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { 
  getTradeMarkers, 
  saveTradeMarkers, 
  addTradeMarker,
  TradeMarkerData 
} from '@/lib/indexedDB';
import type { UserTradeCompletedEventDetail } from '@/types/trading';

interface ChartMarker {
  time: number;
  position: 'belowBar' | 'aboveBar';
  color: string;
  shape: 'circle';
  text: string;
  size: number;
}

interface UseTradeMarkersResult {
  markers: ChartMarker[];
  isLoading: boolean;
  refreshMarkers: () => Promise<void>;
}

export const useTradeMarkers = (
  tokenId: string | undefined,
  userId: string | undefined
): UseTradeMarkersResult => {
  const [markers, setMarkers] = useState<ChartMarker[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const isSyncingRef = useRef(false);

  // Convert TradeMarkerData to lightweight-charts marker format
  const toChartMarkers = useCallback((data: TradeMarkerData[]): ChartMarker[] => {
    return data
      .sort((a, b) => a.time - b.time)
      .slice(-100) // Limit to last 100 markers
      .map(m => ({
        time: m.time,
        position: m.type === 'buy' ? 'belowBar' : 'aboveBar',
        color: m.type === 'buy' ? '#00C853' : '#FF1744',
        shape: 'circle' as const,
        text: m.type === 'buy' ? 'B' : 'S',
        size: 1.5,
      }));
  }, []);

  // Sync markers from database (one-time)
  const syncFromDatabase = useCallback(async () => {
    if (!tokenId || !userId || isSyncingRef.current) return;
    
    isSyncingRef.current = true;
    setIsLoading(true);

    try {
      // Fetch user's trades for this token from Supabase
      const { data: trades, error } = await supabase
        .from('trades')
        .select('id, created_at, price, amount, buyer_id, seller_id')
        .eq('token_id', tokenId)
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
        .order('created_at', { ascending: true })
        .limit(100);

      if (error) {
        console.error('Failed to fetch trades:', error);
        return;
      }

      // Convert trades to markers
      const markerData: TradeMarkerData[] = (trades || []).map(trade => ({
        id: trade.id,
        time: Math.floor(new Date(trade.created_at).getTime() / 1000),
        type: trade.buyer_id === userId ? 'buy' : 'sell',
        price: parseFloat(String(trade.price)),
        amount: parseFloat(String(trade.amount)),
      }));

      // Save to IndexedDB with sync flag
      await saveTradeMarkers(userId, tokenId, markerData, true);

      // Update state
      setMarkers(toChartMarkers(markerData));
    } catch (err) {
      console.error('Sync trade markers error:', err);
    } finally {
      setIsLoading(false);
      isSyncingRef.current = false;
    }
  }, [tokenId, userId, toChartMarkers]);

  // Load markers from IndexedDB
  const loadMarkers = useCallback(async () => {
    if (!tokenId || !userId) {
      setMarkers([]);
      return;
    }

    try {
      const cached = await getTradeMarkers(userId, tokenId);

      if (cached && cached.syncedFromDb) {
        // Already synced, use cached data
        setMarkers(toChartMarkers(cached.markers));
      } else {
        // First time or not synced - fetch from database
        await syncFromDatabase();
      }
    } catch (err) {
      console.error('Load trade markers error:', err);
    }
  }, [tokenId, userId, toChartMarkers, syncFromDatabase]);

  // Handle new trade event (realtime)
  const handleNewTrade = useCallback(async (event: CustomEvent<UserTradeCompletedEventDetail>) => {
    const detail = event.detail;
    
    if (!userId || detail.tokenId !== tokenId) return;

    const newMarker: TradeMarkerData = {
      id: detail.tradeId || Date.now(),
      time: Math.floor(detail.timestamp),
      type: detail.type,
      price: detail.price,
      amount: detail.amount,
    };

    // Add to IndexedDB
    await addTradeMarker(userId, tokenId, newMarker);

    // Update state
    setMarkers(prev => {
      const newChartMarker: ChartMarker = {
        time: newMarker.time,
        position: newMarker.type === 'buy' ? 'belowBar' : 'aboveBar',
        color: newMarker.type === 'buy' ? '#00C853' : '#FF1744',
        shape: 'circle',
        text: newMarker.type === 'buy' ? 'B' : 'S',
        size: 1.5,
      };
      const updated = [...prev, newChartMarker];
      return updated.slice(-100);
    });
  }, [userId, tokenId]);

  // Load on mount and when token/user changes
  useEffect(() => {
    loadMarkers();
  }, [loadMarkers]);

  // Listen for new trade events
  useEffect(() => {
    window.addEventListener('user-trade-completed', handleNewTrade as EventListener);
    return () => {
      window.removeEventListener('user-trade-completed', handleNewTrade as EventListener);
    };
  }, [handleNewTrade]);

  return {
    markers,
    isLoading,
    refreshMarkers: loadMarkers,
  };
};