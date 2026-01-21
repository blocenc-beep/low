import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface MarketMakerBot {
  id: string;
  token_id: string;
  bot_index: number;
  token_balance: number;
  usdt_balance: number;
  inventory_ratio: number;
  status: string;
  last_trade_at: string | null;
  defensive_mode: boolean;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    // Get all active tokens
    const { data: tokens } = await supabase.from('tokens').select('*').eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No active tokens' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalOrdersPlaced = 0;
    let washTradesExecuted = 0;

    for (const token of tokens) {
      // Get market maker bots for this token
      const { data: bots } = await supabase
        .from('market_maker_bots')
        .select('*')
        .eq('token_id', token.id)
        .eq('status', 'active');
      
      if (!bots || bots.length === 0) continue;

      const currentPrice = parseFloat(String(token.current_price || 0.01));
      const midPrice = currentPrice;

      // GET TOKEN-SPECIFIC ALGORITHM CONFIG
      const algoConfig = (token.algorithm_config as any) || {};
      const spreadMultiplier = algoConfig.spread_multiplier || 1.0;
      const volatilityFactor = algoConfig.volatility_factor || 1.0;
      const botAggression = algoConfig.bot_aggression || 1.0;
      const liquidityDepth = algoConfig.liquidity_depth || 1.0;
      const trendBias = algoConfig.trend_bias || 0;
      
      // Use token-specific order levels or defaults
      const customLevels = algoConfig.order_levels || null;

      // Check last trade time for wash trading
      const washInterval = (algoConfig.wash_trade_interval || 30) * 1000;
      const { data: lastTrade } = await supabase
        .from('trades')
        .select('created_at')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      const lastTradeTime = lastTrade ? new Date(lastTrade.created_at).getTime() : 0;
      const timeSinceLastTrade = Date.now() - lastTradeTime;
      const needsWashTrade = timeSinceLastTrade > washInterval;

      // Clear old bot orders first
      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      // PYRAMID STRATEGY with TOKEN-SPECIFIC LEVELS
      const defaultLevels = [
        { spread: 0.002, sizePercent: 0.05, label: 'tight' },
        { spread: 0.005, sizePercent: 0.10, label: 'near' },
        { spread: 0.01, sizePercent: 0.15, label: 'mid' },
        { spread: 0.02, sizePercent: 0.25, label: 'far' },
        { spread: 0.05, sizePercent: 0.45, label: 'wall' },
      ];
      
      const orderLevels = customLevels || defaultLevels;

      for (const bot of bots as MarketMakerBot[]) {
        const tokenBalance = parseFloat(String(bot.token_balance));
        const usdtBalance = parseFloat(String(bot.usdt_balance));
        
        if (tokenBalance < 0.01 && usdtBalance < 1) continue;

        // Calculate inventory ratio
        const tokenValue = tokenBalance * midPrice;
        const totalValue = tokenValue + usdtBalance;
        const inventoryRatio = totalValue > 0 ? tokenValue / totalValue : 0.5;

        // Check for defensive mode (lost >30% in 1 minute)
        const isDefensive = bot.defensive_mode;

        // Determine spread based on mode AND token-specific config
        const baseSpread = isDefensive ? 0.03 : 0.005;
        const tokenSpread = baseSpread * spreadMultiplier;

        for (const level of orderLevels) {
          // INVENTORY BALANCING with trend bias
          let buyPriceAdjust = trendBias * 0.002;
          let sellPriceAdjust = -trendBias * 0.002;
          
          if (inventoryRatio > 0.6) {
            sellPriceAdjust -= 0.002 * (inventoryRatio - 0.5);
          } else if (inventoryRatio < 0.4) {
            buyPriceAdjust += 0.002 * (0.5 - inventoryRatio);
          }

          // Apply token-specific multipliers
          const actualSpread = (isDefensive ? level.spread * 2 : level.spread) * spreadMultiplier;
          const actualSize = (isDefensive ? level.sizePercent * 0.5 : level.sizePercent) * liquidityDepth * botAggression;

          // BUY ORDER (BID)
          const buyPrice = midPrice * (1 - actualSpread + buyPriceAdjust);
          const buyAmount = (usdtBalance * actualSize) / buyPrice;
          
          if (buyAmount >= 0.01 && usdtBalance >= buyAmount * buyPrice) {
            await supabase.from('orders').insert({
              user_id: bot.id,
              token_id: token.id,
              side: 'buy',
              order_type: 'limit',
              price: buyPrice,
              amount: buyAmount,
              is_bot: true,
              status: 'open',
            });
            totalOrdersPlaced++;
          }

          // SELL ORDER (ASK)
          const sellPrice = midPrice * (1 + actualSpread + sellPriceAdjust);
          const sellAmount = tokenBalance * actualSize;
          
          if (sellAmount >= 0.01 && tokenBalance >= sellAmount) {
            await supabase.from('orders').insert({
              user_id: bot.id,
              token_id: token.id,
              side: 'sell',
              order_type: 'limit',
              price: sellPrice,
              amount: sellAmount,
              is_bot: true,
              status: 'open',
            });
            totalOrdersPlaced++;
          }
        }

        // Update inventory ratio in DB
        await supabase
          .from('market_maker_bots')
          .update({ inventory_ratio: inventoryRatio })
          .eq('id', bot.id);
      }

      // CONTROLLED WASH TRADING (if no real trades for 30s)
      if (needsWashTrade && bots.length >= 2) {
        const bot1 = bots[0] as MarketMakerBot;
        const bot2 = bots[1] as MarketMakerBot;
        
        // Small wash trade amount (0.1-1% of average balance)
        const washAmount = Math.min(
          parseFloat(String(bot1.token_balance)) * 0.005,
          parseFloat(String(bot2.usdt_balance)) / midPrice * 0.005
        );
        
        if (washAmount >= 0.01) {
          // Slight random price variation to create natural movement
          const washPrice = midPrice * (1 + (Math.random() - 0.5) * 0.002);
          
          // Insert wash trade
          await supabase.from('trades').insert({
            token_id: token.id,
            buyer_id: bot1.id,
            seller_id: bot2.id,
            price: washPrice,
            amount: washAmount,
            total: washAmount * washPrice,
          });

          // Update token price
          await supabase
            .from('tokens')
            .update({ 
              current_price: washPrice,
              volume_24h: parseFloat(String(token.volume_24h || 0)) + washAmount * washPrice,
            })
            .eq('id', token.id);

          // Transfer between bots
          await supabase
            .from('market_maker_bots')
            .update({ 
              token_balance: parseFloat(String(bot1.token_balance)) + washAmount,
              usdt_balance: parseFloat(String(bot1.usdt_balance)) - washAmount * washPrice,
            })
            .eq('id', bot1.id);

          await supabase
            .from('market_maker_bots')
            .update({ 
              token_balance: parseFloat(String(bot2.token_balance)) - washAmount,
              usdt_balance: parseFloat(String(bot2.usdt_balance)) + washAmount * washPrice,
            })
            .eq('id', bot2.id);

          washTradesExecuted++;
        }
      }

      // ANTI-DRAIN: Check for rapid losses
      const oneMinuteAgo = new Date(Date.now() - 60000).toISOString();
      const { data: recentTrades } = await supabase
        .from('trades')
        .select('*')
        .eq('token_id', token.id)
        .gte('created_at', oneMinuteAgo);

      if (recentTrades && recentTrades.length > 0) {
        for (const bot of bots as MarketMakerBot[]) {
          const botSells = recentTrades.filter(t => t.seller_id === bot.id);
          const totalSold = botSells.reduce((sum, t) => sum + parseFloat(String(t.amount)), 0);
          
          const tokenBalance = parseFloat(String(bot.token_balance));
          const lossPercent = tokenBalance > 0 ? totalSold / (tokenBalance + totalSold) : 0;
          
          if (lossPercent > 0.3) {
            // Switch to defensive mode
            await supabase
              .from('market_maker_bots')
              .update({ defensive_mode: true })
              .eq('id', bot.id);
          } else if (bot.defensive_mode && lossPercent < 0.1) {
            // Exit defensive mode
            await supabase
              .from('market_maker_bots')
              .update({ defensive_mode: false })
              .eq('id', bot.id);
          }
        }
      }
    }

    console.log(`[Smart MM] Placed ${totalOrdersPlaced} orders, ${washTradesExecuted} wash trades`);

    return new Response(JSON.stringify({ 
      success: true, 
      orders_placed: totalOrdersPlaced,
      wash_trades: washTradesExecuted,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Smart MM] Error:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
