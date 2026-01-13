import { memo, useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatPrice, formatNumber } from "@/lib/formatNumber";
import { FixedSizeList as List } from 'react-window';
import { cacheOrderbook, getCachedOrderbook } from "@/lib/indexedDB";

interface OrderLevel {
  price: number;
  amount: number;
  total: number;
  percent: number;
}

interface VirtualizedOrderBookProps {
  token: any;
  onPriceClick?: (price: number) => void;
}

const POLLING_INTERVAL = 5000; // 5 seconds
const THROTTLE_MS = 300; // Throttle UI updates

// Memoized row component
const OrderRow = memo(({ 
  data, 
  index, 
  style 
}: { 
  data: { orders: OrderLevel[]; type: 'bid' | 'ask'; onPriceClick?: (price: number) => void }; 
  index: number; 
  style: React.CSSProperties;
}) => {
  const order = data.orders[index];
  if (!order) return null;
  
  const isBid = data.type === 'bid';
  const bgColor = isBid ? 'bg-success/10' : 'bg-destructive/10';
  const textColor = isBid ? 'text-success' : 'text-destructive';
  
  return (
    <div 
      style={style}
      className={`flex items-center text-xs cursor-pointer hover:bg-accent/20 transition-colors relative`}
      onClick={() => data.onPriceClick?.(order.price)}
    >
      {/* Depth bar */}
      <div 
        className={`absolute inset-y-0 ${isBid ? 'right-0' : 'left-0'} ${bgColor} opacity-40`}
        style={{ width: `${Math.min(order.percent, 100)}%` }}
      />
      
      <span className={`flex-1 text-right z-10 px-1 ${textColor} font-mono`}>
        {formatPrice(order.price)}
      </span>
      <span className="flex-1 text-right z-10 px-1 font-mono text-foreground/80">
        {formatNumber(order.amount)}
      </span>
      <span className="flex-1 text-right z-10 px-1 font-mono text-muted-foreground">
        {formatNumber(order.total)}
      </span>
    </div>
  );
});

OrderRow.displayName = 'OrderRow';

export const VirtualizedOrderBook = memo(({ token, onPriceClick }: VirtualizedOrderBookProps) => {
  const [bids, setBids] = useState<OrderLevel[]>([]);
  const [asks, setAsks] = useState<OrderLevel[]>([]);
  const [lastPrice, setLastPrice] = useState(0);
  const [priceChange, setPriceChange] = useState<'up' | 'down' | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const lastUpdateRef = useRef(0);
  const previousPriceRef = useRef(0);
  const isPausedRef = useRef(false);
  
  // Process orders into levels
  const processOrders = useCallback((orders: any[], side: 'buy' | 'sell'): OrderLevel[] => {
    if (!orders || orders.length === 0) return [];
    
    // Group by price
    const grouped = orders.reduce((acc, order) => {
      const price = parseFloat(String(order.price));
      const amount = parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0));
      if (amount <= 0.00000001) return acc;
      
      if (!acc[price]) {
        acc[price] = { price, amount: 0, total: 0 };
      }
      acc[price].amount += amount;
      acc[price].total = acc[price].price * acc[price].amount;
      return acc;
    }, {} as Record<number, OrderLevel>);
    
    const levels = Object.values(grouped);
    
    // Sort: bids descending, asks ascending
    levels.sort((a, b) => side === 'buy' ? b.price - a.price : a.price - b.price);
    
    // Calculate max for percentage
    const maxTotal = Math.max(...levels.map(l => l.total), 1);
    levels.forEach(l => {
      l.percent = (l.total / maxTotal) * 100;
    });
    
    return levels.slice(0, 15); // Max 15 levels each side
  }, []);

  // Load from IndexedDB first, then fetch delta
  const loadOrders = useCallback(async () => {
    if (!token?.id || isPausedRef.current) return;
    
    const now = Date.now();
    if (now - lastUpdateRef.current < THROTTLE_MS) return;
    lastUpdateRef.current = now;
    
    try {
      // Try cache first for instant display
      if (isLoading) {
        const cached = await getCachedOrderbook(token.id);
        if (cached) {
          setBids(cached.bids.map(b => ({ ...b, percent: 0 })));
          setAsks(cached.asks.map(a => ({ ...a, percent: 0 })));
          setLastPrice(cached.last_price);
          setIsLoading(false);
        }
      }
      
      // Fetch fresh data
      const [buyRes, sellRes, priceRes] = await Promise.all([
        supabase
          .from('orders')
          .select('price, amount, filled_amount')
          .eq('token_id', token.id)
          .eq('side', 'buy')
          .in('status', ['open', 'partial'])
          .order('price', { ascending: false })
          .limit(50),
        supabase
          .from('orders')
          .select('price, amount, filled_amount')
          .eq('token_id', token.id)
          .eq('side', 'sell')
          .in('status', ['open', 'partial'])
          .order('price', { ascending: true })
          .limit(50),
        supabase
          .from('tokens')
          .select('current_price')
          .eq('id', token.id)
          .single(),
      ]);
      
      const newBids = processOrders(buyRes.data || [], 'buy');
      const newAsks = processOrders(sellRes.data || [], 'sell');
      const newPrice = priceRes.data ? parseFloat(String(priceRes.data.current_price)) : 0;
      
      setBids(newBids);
      setAsks(newAsks);
      
      // Price change animation
      if (previousPriceRef.current !== 0 && newPrice !== previousPriceRef.current) {
        setPriceChange(newPrice > previousPriceRef.current ? 'up' : 'down');
        setTimeout(() => setPriceChange(null), 500);
      }
      previousPriceRef.current = newPrice;
      setLastPrice(newPrice);
      setIsLoading(false);
      
      // Cache for next load
      await cacheOrderbook(token.id, newBids, newAsks, newPrice);
    } catch (error) {
      console.error('OrderBook load error:', error);
    }
  }, [token?.id, processOrders, isLoading]);

  // Visibility-based pause
  useEffect(() => {
    const handlePause = () => { isPausedRef.current = true; };
    const handleResume = () => { 
      isPausedRef.current = false; 
      loadOrders();
    };
    
    window.addEventListener('pause-subscriptions', handlePause);
    window.addEventListener('resume-subscriptions', handleResume);
    
    return () => {
      window.removeEventListener('pause-subscriptions', handlePause);
      window.removeEventListener('resume-subscriptions', handleResume);
    };
  }, [loadOrders]);

  // Polling with longer interval
  useEffect(() => {
    if (!token?.id) return;
    
    loadOrders();
    const interval = setInterval(loadOrders, POLLING_INTERVAL);
    
    // Realtime subscription for delta updates only
    const channel = supabase
      .channel(`orderbook:${token.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'orders',
        filter: `token_id=eq.${token.id}`,
      }, () => {
        // Debounced refresh
        if (Date.now() - lastUpdateRef.current > THROTTLE_MS) {
          loadOrders();
        }
      })
      .subscribe();
    
    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [token?.id, loadOrders]);

  if (isLoading && bids.length === 0 && asks.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
        Loading orderbook...
      </div>
    );
  }

  const rowHeight = 24;
  const listHeight = Math.min(180, Math.max(bids.length, asks.length) * rowHeight);

  return (
    <div className="h-full flex flex-col text-xs">
      {/* Header */}
      <div className="flex items-center text-muted-foreground text-[10px] py-1 border-b border-border/30">
        <span className="flex-1 text-right px-1">Price</span>
        <span className="flex-1 text-right px-1">Amount</span>
        <span className="flex-1 text-right px-1">Total</span>
      </div>
      
      {/* Asks (reversed for display) */}
      <div className="flex-1 overflow-hidden">
        {asks.length > 0 ? (
          <List
            height={listHeight}
            itemCount={asks.length}
            itemSize={rowHeight}
            width="100%"
            itemData={{ orders: [...asks].reverse(), type: 'ask' as const, onPriceClick }}
          >
            {OrderRow}
          </List>
        ) : (
          <div className="h-20 flex items-center justify-center text-muted-foreground">
            No asks
          </div>
        )}
      </div>
      
      {/* Spread / Last Price */}
      <div className={`py-2 text-center font-bold transition-colors duration-300 ${
        priceChange === 'up' ? 'text-success bg-success/10' : 
        priceChange === 'down' ? 'text-destructive bg-destructive/10' : 
        'text-foreground'
      }`}>
        ${formatPrice(lastPrice)}
        {bids.length > 0 && asks.length > 0 && (
          <span className="text-[10px] text-muted-foreground ml-2">
            Spread: {((asks[0]?.price - bids[0]?.price) / bids[0]?.price * 100).toFixed(2)}%
          </span>
        )}
      </div>
      
      {/* Bids */}
      <div className="flex-1 overflow-hidden">
        {bids.length > 0 ? (
          <List
            height={listHeight}
            itemCount={bids.length}
            itemSize={rowHeight}
            width="100%"
            itemData={{ orders: bids, type: 'bid' as const, onPriceClick }}
          >
            {OrderRow}
          </List>
        ) : (
          <div className="h-20 flex items-center justify-center text-muted-foreground">
            No bids
          </div>
        )}
      </div>
    </div>
  );
});

VirtualizedOrderBook.displayName = 'VirtualizedOrderBook';
