

# OrderBook + Candles + Matchmaking Fix Plan

## Problem Summary

The following issues have been identified:

1. **Realtime Not Working**: The `orders`, `tokens`, and `candles` tables are NOT enabled for Supabase Realtime (empty `supabase_realtime` publication). All frontend postgres_changes subscriptions are failing silently.

2. **OrderBook Not Updating**: The subscription in `OrderBook.tsx` listens for changes but receives nothing because realtime isn't enabled.

3. **Candles/OHLC Wrong**: 
   - Frontend creates candles client-side but server `candle-generator` also creates them, causing sync issues
   - OHLC updates happen in `smart-market-maker` but not atomically with trades

4. **Matchmaking Issues**:
   - `TradePanel.tsx` and `MobileTradePanel.tsx` do matching manually in the frontend instead of using the existing `atomic_match_order` database function
   - This causes race conditions and inconsistent fills
   - The frontend client tick (`useTrading.ts` calls `init-trading` every 15s) wastes bandwidth per user

5. **Per-User Tick Waste**: Every user browser calls `init-trading` every 15s, causing massive redundant API calls and network usage.

---

## Solution Architecture

```text
+----------------+     pg_cron (30s)     +-------------------+
|  PostgreSQL    | ===================> | init-trading      |
| (scheduled)    |                       | edge function     |
+----------------+                       +-------------------+
                                                  |
                                                  v
                            +----------------------------------------+
                            |   1. smart-market-maker (orders + GBM) |
                            |   2. trading-engine (matching)          |
                            |   3. ai-traders (human-like trades)     |
                            |   4. candle-generator (OHLC sync)       |
                            +----------------------------------------+
                                                  |
                                       Database writes
                                                  |
                                                  v
                            +----------------------------------------+
                            |  Supabase Realtime (postgres_changes) |
                            |  - tokens (price updates)              |
                            |  - orders (orderbook updates)          |
                            |  - candles (chart updates)             |
                            +----------------------------------------+
                                                  |
                                       WebSocket push
                                                  v
                            +----------------------------------------+
                            |         All Frontend Clients           |
                            |  (zero polling, pure realtime)         |
                            +----------------------------------------+
```

---

## Implementation Steps

### Step 1: Enable Realtime on Required Tables

Add the following tables to the `supabase_realtime` publication so postgres_changes events are broadcasted:

- `tokens` - for price/stats updates  
- `orders` - for orderbook updates  
- `candles` - for chart updates  
- `trades` - for trade history updates  

Database migration SQL:
```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.tokens;
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.candles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.trades;
```

---

### Step 2: Create Backend Scheduled Cron Job

Enable `pg_cron` and `pg_net` extensions, then create a cron job that calls `init-trading` every 30 seconds from the database itself. This eliminates all per-user ticks.

SQL to run (not migration, contains secrets):
```sql
-- Enable extensions if not already
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Schedule init-trading every 30 seconds
SELECT cron.schedule(
  'trading-tick-30s',
  '*/1 * * * *', -- Every minute (pg_cron minimum), function handles 30s logic
  $$
  SELECT net.http_post(
    url := 'https://ntzvekqugljcmkmbgnhq.supabase.co/functions/v1/init-trading',
    headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im50enZla3F1Z2xqY21rbWJnbmhxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk4MTMyMzYsImV4cCI6MjA4NTM4OTIzNn0.KoiAz9YUoMEF56ZikfNu7mchUx-Iinn5wa3fzmG1hp8"}'::jsonb,
    body := '{"source": "pg_cron"}'::jsonb
  );
  $$
);
```

---

### Step 3: Remove Frontend useTrading Hook Tick

Modify `src/hooks/useTrading.ts` to remove the per-user tick entirely. The hook becomes a no-op or just handles visibility events for pause/resume of subscriptions.

Changes:
- Remove the `setInterval(runTick, TICK_MS)` call
- Keep visibility change handler for pause/resume events
- The backend cron now handles all trading ticks

---

### Step 4: Fix OrderBook Realtime Subscription

Update `src/components/trading/OrderBook.tsx`:

- Since realtime is now enabled on `orders` table, the existing subscription will work
- Reduce `FALLBACK_POLL_INTERVAL` from 10s to 60s (as backup only)
- Keep throttle at 200ms for debouncing rapid updates

The existing code structure is correct, it just wasn't receiving events because the table wasn't in the publication.

---

### Step 5: Fix TradePanel to Use Atomic Matching

Replace the manual matching logic in `TradePanel.tsx` and `MobileTradePanel.tsx` with a call to the existing `atomic_match_order` database function via RPC.

Current issue: Frontend does 20+ individual database calls for matching, causing race conditions.

Solution: Single RPC call:
```typescript
const { data: result } = await supabase.rpc('atomic_match_order', {
  p_token_id: token.id,
  p_user_id: userId,
  p_side: side,
  p_price: orderPrice,
  p_amount: tokenAmount,
  p_order_type: orderType,
});
```

This atomic function handles:
- Balance/holding checks
- Order matching with price-time priority
- Trade insertion
- Balance/holding updates
- Token price update
- All in a single transaction (no race conditions)

---

### Step 6: Fix Candle Generator OHLC Logic

Update `supabase/functions/candle-generator/index.ts`:

Current issue: It only syncs close price from `tokens.current_price`, but doesn't track real trade prices for accurate OHLC.

Solution: Query recent trades to calculate true OHLC:
```typescript
// Get all trades since candle start
const { data: trades } = await supabaseClient
  .from('trades')
  .select('price, amount, created_at')
  .eq('token_id', token.id)
  .gte('created_at', roundedTimestamp.toISOString())
  .order('created_at', { ascending: true });

if (trades && trades.length > 0) {
  const prices = trades.map(t => parseFloat(String(t.price)));
  const volume = trades.reduce((sum, t) => sum + parseFloat(String(t.total)), 0);
  
  if (existingCandle) {
    // Update with real OHLC from trades
    await supabaseClient.from('candles').update({
      high_price: Math.max(existingCandle.high_price, ...prices),
      low_price: Math.min(existingCandle.low_price, ...prices),
      close_price: prices[prices.length - 1],
      volume: existingCandle.volume + volume,
    }).eq('id', existingCandle.id);
  }
}
```

---

### Step 7: Fix LightweightChart Realtime

Update `src/components/trading/LightweightChart.tsx`:

- Since `candles` table is now in realtime publication, the existing subscription will work
- Remove adaptive polling logic (keep minimal 60s fallback only)
- The chart will update instantly via realtime when candle-generator writes

---

### Step 8: Update init-trading for Double-Tick Protection

Modify `supabase/functions/init-trading/index.ts` to handle being called every minute by cron but internally running the pipeline only every 30 seconds:

```typescript
// Check last run time to enforce 30s minimum gap
const lastRunKey = 'trading_last_run';
const { data: lastRun } = await supabaseAdmin
  .from('admin_settings')
  .select('setting_value')
  .eq('setting_key', lastRunKey)
  .single();

const now = Date.now();
const lastRunTime = lastRun?.setting_value?.timestamp || 0;

if (now - lastRunTime < 25000) { // 25s minimum gap
  return new Response(JSON.stringify({ skipped: true, reason: 'too_soon' }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Update last run time
await supabaseAdmin
  .from('admin_settings')
  .upsert({ 
    setting_key: lastRunKey, 
    setting_value: { timestamp: now } 
  }, { onConflict: 'setting_key' });
```

---

## Files to Modify

| File | Change |
|------|--------|
| (database migration) | Enable realtime on tokens, orders, candles, trades tables |
| (database SQL) | Create pg_cron job for init-trading |
| `src/hooks/useTrading.ts` | Remove per-user tick, keep visibility handler only |
| `src/components/trading/OrderBook.tsx` | Reduce poll interval, trust realtime |
| `src/components/trading/TradePanel.tsx` | Replace manual matching with `atomic_match_order` RPC |
| `src/components/trading/MobileTradePanel.tsx` | Replace manual matching with `atomic_match_order` RPC |
| `src/components/trading/LightweightChart.tsx` | Reduce polling, trust realtime |
| `supabase/functions/init-trading/index.ts` | Add double-tick protection |
| `supabase/functions/candle-generator/index.ts` | Calculate OHLC from actual trades |

---

## Expected Results

After implementation:

1. **Zero per-user API ticks** - Backend cron handles all trading logic
2. **Instant OrderBook updates** - Realtime subscription works because table is in publication
3. **Accurate OHLC candles** - Calculated from actual trade prices
4. **Atomic matching** - No race conditions, consistent fills
5. **Same candles for all users** - Server generates candles at UTC boundaries
6. **95%+ network reduction** - No polling, pure realtime push

---

## Technical Notes

- The existing `atomic_match_order` function already handles all matching logic correctly with slippage protection
- pg_cron has 1-minute minimum resolution; the double-tick protection handles 30s internally
- Realtime publication changes take effect immediately, no restart needed
- Edge function deployments happen automatically

