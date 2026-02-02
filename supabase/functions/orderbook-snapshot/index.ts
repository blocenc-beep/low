import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// In-memory cache with 5 second TTL
const cache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL_MS = 5000; // 5 seconds

interface OrderRow {
  id: number;
  price: number | null;
  amount: number;
  filled_amount: number | null;
  side: string;
  user_id: string | null;
}

interface GroupedOrder {
  price: number;
  amount: number;
  total: number;
}

function groupOrders(orders: OrderRow[], side: "buy" | "sell", midPrice: number): GroupedOrder[] {
  const groups = new Map<number, { amount: number; total: number }>();
  
  // WIDER FILTER: Show orders within 5% of mid price (was 3%)
  // This ensures more bot orders are visible
  const minPrice = midPrice * 0.95;
  const maxPrice = midPrice * 1.05;

  for (const order of orders) {
    if (order.side !== side) continue;
    const price = parseFloat(String(order.price || 0));
    const remaining = parseFloat(String(order.amount)) - parseFloat(String(order.filled_amount || 0));
    
    if (remaining <= 0.00000001 || price <= 0) continue;
    
    // Skip orders too far from current price
    if (price < minPrice || price > maxPrice) continue;
    
    const roundedPrice = Math.round(price * 100000000) / 100000000;
    const existing = groups.get(roundedPrice) || { amount: 0, total: 0 };
    existing.amount += remaining;
    existing.total += price * remaining;
    groups.set(roundedPrice, existing);
  }

  const result = Array.from(groups.entries()).map(([price, data]) => ({
    price,
    amount: data.amount,
    total: data.total,
  }));

  // Buy: descending (highest first), Sell: ascending (lowest first)
  if (side === "buy") {
    result.sort((a, b) => b.price - a.price);
  } else {
    result.sort((a, b) => a.price - b.price);
  }

  return result.slice(0, 8); // Show 8 price levels per side (was 5)
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const tokenId = url.searchParams.get("tokenId");

    if (!tokenId) {
      return new Response(
        JSON.stringify({ error: "tokenId is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Check cache first
    const cached = cache.get(tokenId);
    const now = Date.now();
    
    if (cached && now - cached.timestamp < CACHE_TTL_MS) {
      console.log(`[orderbook-snapshot] Cache HIT for ${tokenId}`);
      return new Response(
        JSON.stringify(cached.data),
        { headers: { ...corsHeaders, "Content-Type": "application/json", "X-Cache": "HIT" } }
      );
    }

    console.log(`[orderbook-snapshot] Cache MISS for ${tokenId}, fetching from DB`);

    // Create Supabase client
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Fetch orders and token data in parallel
    // Increase limit to get more orders for better orderbook depth
    const [ordersResult, tokenResult] = await Promise.all([
      supabase
        .from("orders")
        .select("id, price, amount, filled_amount, side, user_id")
        .eq("token_id", tokenId)
        .in("status", ["open", "partial"])
        .limit(500),
      supabase
        .from("tokens")
        .select("current_price, market_price")
        .eq("id", tokenId)
        .single(),
    ]);

    if (ordersResult.error) {
      console.error("[orderbook-snapshot] Orders error:", ordersResult.error);
      return new Response(
        JSON.stringify({ error: "Failed to fetch orders" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const orders = ordersResult.data || [];
    
    // Get mid price first for filtering
    const midPrice = parseFloat(
      String(tokenResult.data?.current_price || tokenResult.data?.market_price || 0)
    );
    
    const buyOrders = groupOrders(orders, "buy", midPrice);
    const sellOrders = groupOrders(orders, "sell", midPrice);

    // Calculate totals
    const totalBuy = buyOrders.reduce((sum, o) => sum + o.total, 0);
    const totalSell = sellOrders.reduce((sum, o) => sum + o.total, 0);
    const total = totalBuy + totalSell;

    const lastPrice = midPrice;

    const responseData = {
      buyOrders,
      sellOrders,
      lastPrice,
      buyPercent: total > 0 ? Math.round((totalBuy / total) * 100) : 50,
      sellPercent: total > 0 ? Math.round((totalSell / total) * 100) : 50,
      timestamp: now,
    };

    // Store in cache
    cache.set(tokenId, { data: responseData, timestamp: now });

    // Cleanup old cache entries (keep max 100)
    if (cache.size > 100) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }

    return new Response(
      JSON.stringify(responseData),
      { headers: { ...corsHeaders, "Content-Type": "application/json", "X-Cache": "MISS" } }
    );
  } catch (error) {
    console.error("[orderbook-snapshot] Error:", error);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
