import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Bot personality types
const BOT_PERSONALITIES = {
  degen: { risk: 0.8, tradeFreq: 0.4, spreadTight: 0.3, spreadWide: 0.08 },
  scalper: { risk: 0.3, tradeFreq: 0.5, spreadTight: 0.005, spreadWide: 0.02 },
  swing: { risk: 0.5, tradeFreq: 0.2, spreadTight: 0.02, spreadWide: 0.05 },
  whale: { risk: 0.9, tradeFreq: 0.15, spreadTight: 0.015, spreadWide: 0.04 }
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    const { data: tokens } = await supabaseClient.from('tokens').select('*');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ error: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 404,
      });
    }

    // Create 250 bots with different personalities
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id, wallet_address')
      .like('wallet_address', 'bot-%');

    const botCount = existingBots?.length || 0;
    if (botCount < 250) {
      const botsToCreate = [];
      for (let i = botCount; i < 250; i++) {
        let personality;
        if (i < 100) personality = 'degen';
        else if (i < 180) personality = 'scalper';
        else if (i < 230) personality = 'swing';
        else personality = 'whale';
        
        botsToCreate.push({
          wallet_address: `bot-${personality}-${i}`,
          balance: personality === 'whale' ? 5000000 : personality === 'degen' ? 500000 : 1000000,
        });
      }
      if (botsToCreate.length > 0) {
        await supabaseClient.from('users').insert(botsToCreate);
      }
    }

    const { data: botUsers } = await supabaseClient
      .from('users')
      .select('*')
      .like('wallet_address', 'bot-%');

    if (!botUsers || botUsers.length === 0) {
      return new Response(JSON.stringify({ error: 'No bot users found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 404,
      });
    }

    // BATCH ALL OPERATIONS
    const tradesInserts = [];
    const tokenUpdates = [];
    const orderInserts = [];

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price));
      const marketCap = parseFloat(String(token.market_cap || 0));
      const volume24h = parseFloat(String(token.volume_24h || 0));
      const totalSupply = parseFloat(String(token.total_supply || 0));
      
      // Adaptive sizing based on market cap
      const getTradeSize = (personality: string) => {
        const baseMultiplier = marketCap < 100000 ? 0.5 : 
                              marketCap < 1000000 ? 1 : 
                              marketCap < 10000000 ? 2 : 5;
        
        if (personality.includes('whale')) return (Math.random() * 50000 + 10000) * baseMultiplier;
        if (personality.includes('degen')) return (Math.random() * 5000 + 500) * baseMultiplier;
        if (personality.includes('scalper')) return (Math.random() * 1000 + 100) * baseMultiplier;
        return (Math.random() * 2000 + 200) * baseMultiplier;
      };

      // Market orders - adaptive execution
      for (const bot of botUsers) {
        const walletAddr = bot.wallet_address as string;
        const personalityType = walletAddr.includes('degen') ? 'degen' :
                                walletAddr.includes('scalper') ? 'scalper' :
                                walletAddr.includes('whale') ? 'whale' : 'swing';
        const personality = BOT_PERSONALITIES[personalityType];

        if (Math.random() < personality.tradeFreq) {
          const side = Math.random() > 0.5 ? 'buy' : 'sell';
          
          // Price movement based on personality and market conditions
          const volatility = volume24h > marketCap * 0.1 ? 1.5 : 1;
          const priceChange = (Math.random() * 0.007 + 0.002) * volatility * personality.risk;
          const newPrice = side === 'buy' 
            ? currentPrice * (1 + priceChange)
            : currentPrice * (1 - priceChange);
          
          const tradeUsdValue = getTradeSize(personalityType);
          const amount = tradeUsdValue / newPrice;

          tradesInserts.push({
            token_id: token.id,
            buyer_id: side === 'buy' ? bot.id : null,
            seller_id: side === 'sell' ? bot.id : null,
            price: newPrice,
            amount,
            total: tradeUsdValue,
          });

          const newMarketCap = newPrice * totalSupply;
          tokenUpdates.push({
            id: token.id,
            current_price: newPrice,
            market_cap: newMarketCap,
            volume_24h: volume24h + tradeUsdValue,
          });
        }
      }

      // Check current bot orders
      const { data: existingOrders } = await supabaseClient
        .from('orders')
        .select('id')
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open');

      const existingOrderCount = existingOrders?.length || 0;
      
      // Maintain realistic depth - scale with market cap
      const targetOrders = Math.min(200, Math.max(50, Math.floor(marketCap / 50000)));
      
      if (existingOrderCount < targetOrders) {
        const ordersToCreate = Math.min(50, targetOrders - existingOrderCount);
        
        for (let i = 0; i < ordersToCreate; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const walletAddr = bot.wallet_address as string;
          const personalityType = walletAddr.includes('degen') ? 'degen' :
                                  walletAddr.includes('scalper') ? 'scalper' :
                                  walletAddr.includes('whale') ? 'whale' : 'swing';
          const personality = BOT_PERSONALITIES[personalityType];
          
          const side = i < ordersToCreate / 2 ? 'buy' : 'sell';
          
          const spreadType = Math.random() < 0.6 ? 'tight' : 'wide';
          const spread = spreadType === 'tight' 
            ? Math.random() * personality.spreadTight + 0.002
            : Math.random() * personality.spreadWide + 0.01;
          
          const orderPrice = side === 'buy' 
            ? currentPrice * (1 - spread)
            : currentPrice * (1 + spread);
          
          const orderUsdValue = getTradeSize(personalityType) * (Math.random() * 0.5 + 0.3);
          const amount = orderUsdValue / orderPrice;

          orderInserts.push({
            user_id: bot.id,
            token_id: token.id,
            order_type: 'limit',
            side,
            price: orderPrice,
            amount,
            is_bot: true,
          });
        }
      }
    }

    // EXECUTE ALL BATCHED OPERATIONS
    if (tradesInserts.length > 0) {
      await supabaseClient.from('trades').insert(tradesInserts);
    }

    if (tokenUpdates.length > 0) {
      for (const update of tokenUpdates) {
        await supabaseClient
          .from('tokens')
          .update({
            current_price: update.current_price,
            market_cap: update.market_cap,
            volume_24h: update.volume_24h,
          })
          .eq('id', update.id);
      }
    }

    if (orderInserts.length > 0) {
      await supabaseClient.from('orders').insert(orderInserts);
    }

    return new Response(
      JSON.stringify({ 
        success: true,
        trades: tradesInserts.length,
        orders: orderInserts.length,
        bots: botUsers.length,
      }), 
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Error in AI traders:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), 
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
