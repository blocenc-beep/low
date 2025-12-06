import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Human-like bot names
const BOT_NAMES = [
  "alex_69", "moonboy420", "crypto_king", "jessica_trades", "whale_hunter",
  "diamond_hands", "paper_hands_pete", "satoshi_fan", "eth_maxi", "sol_lover",
  "degen_trader", "chad_pumps", "wojak_sad", "pepe_holder", "lambo_soon",
  "rekt_again", "buy_high_sell_low", "fomo_king", "hodl_master", "ape_in",
  "rugged_again", "pump_it", "dump_it", "to_the_moon", "ngmi_andy",
  "wagmi_warrior", "ser_please", "anon_trader", "based_chad", "cringe_seller",
  "alpha_hunter", "beta_tester", "gamma_squeeze", "delta_neutral", "theta_gang",
  "vega_vibes", "rho_trader", "options_degen", "futures_pro", "spot_only",
  "margin_call", "liquidated_joe", "leverage_larry", "stop_loss_steve", "take_profit_tim",
  "dca_dan", "swing_trader_sam", "scalper_sarah", "position_trader", "day_trader_dave",
  "night_owl_trader", "early_bird", "late_entry", "perfect_timing", "always_late",
  "never_sells", "always_sells", "paper_portfolio", "real_gains", "fake_pnl",
  "trust_me_bro", "source_needed", "do_research", "not_financial_advice", "dyor_andy"
];

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    // Trade on all tokens (both launch pool and listed)
    const { data: tokens } = await supabaseClient
      .from('tokens')
      .select('*');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Create 600 bot traders if they don't exist
    const { data: existingBots } = await supabaseClient
      .from('users')
      .select('id, wallet_address, balance')
      .like('wallet_address', 'bot-wallet-%');

    const botCount = existingBots?.length || 0;
    if (botCount < 600) {
      const botsToCreate = [];
      for (let i = botCount; i < 600; i++) {
        const nameIndex = i % BOT_NAMES.length;
        const suffix = Math.floor(i / BOT_NAMES.length);
        const username = suffix > 0 ? `${BOT_NAMES[nameIndex]}${suffix}` : BOT_NAMES[nameIndex];
        
        botsToCreate.push({
          wallet_address: `bot-wallet-${username}-${i}`,
          balance: Math.random() * 199200 + 800, // $800 - $200,000
        });
      }
      await supabaseClient.from('users').insert(botsToCreate);
    }

    const { data: botUsers } = await supabaseClient
      .from('users')
      .select('*')
      .like('wallet_address', 'bot-wallet-%');

    if (!botUsers || botUsers.length === 0) {
      return new Response(JSON.stringify({ error: 'No bot users found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // BATCH ALL OPERATIONS
    const tradesInserts: any[] = [];
    const tokenUpdates: any[] = [];
    const orderInserts: any[] = [];
    const orderCancels: string[] = [];
    const holdingsUpdates: any[] = [];
    const balanceUpdates: any[] = [];

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      const isLaunchPool = token.launch_pool_active && token.status !== 'listed';
      
      // Get bot holdings for this token
      const { data: botHoldings } = await supabaseClient
        .from('holdings')
        .select('*')
        .eq('token_id', token.id)
        .in('user_id', botUsers.map(b => b.id));

      const holdingsMap = new Map();
      if (botHoldings) {
        botHoldings.forEach(h => {
          holdingsMap.set(h.user_id, {
            amount: parseFloat(String(h.amount)),
            buy_price: parseFloat(String(h.buy_price || 0)),
            id: h.id,
          });
        });
      }

      // Create 3-12 trades per cycle (constant movement)
      const tradeCount = Math.floor(Math.random() * 10) + 3;
      
      for (let t = 0; t < tradeCount; t++) {
        const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
        const botBalance = parseFloat(String(bot.balance || 0));
        const holding = holdingsMap.get(bot.id);
        
        const canSell = holding && holding.amount > 0.001;
        const canBuy = botBalance > currentPrice * 10; // Min $10 equivalent
        
        if (!canBuy && !canSell) continue;

        let side: 'buy' | 'sell';
        
        // Human-like decision making
        if (canSell && canBuy) {
          if (holding) {
            const profitPercent = ((currentPrice - holding.buy_price) / holding.buy_price) * 100;
            // FOMO buy on green candles, panic sell on red
            const randomBehavior = Math.random();
            
            if (profitPercent > 15 && randomBehavior < 0.7) {
              side = 'sell'; // Take profit
            } else if (profitPercent < -10 && randomBehavior < 0.5) {
              side = 'sell'; // Cut loss
            } else if (profitPercent > 5 && randomBehavior < 0.3) {
              side = 'buy'; // FOMO more
            } else {
              side = Math.random() > 0.5 ? 'buy' : 'sell';
            }
          } else {
            side = Math.random() > 0.4 ? 'buy' : 'sell'; // Slight buy bias
          }
        } else if (canBuy) {
          side = 'buy';
        } else {
          side = 'sell';
        }

        // Price movement 0.05% - 0.3% (more realistic)
        const priceChange = Math.random() * 0.0025 + 0.0005;
        const newPrice = side === 'buy' 
          ? currentPrice * (1 + priceChange)
          : currentPrice * (1 - priceChange);
        
        // Random amount with some "degen" numbers
        const degenNumbers = [69, 420, 1337, 42069, 69420];
        const useDegenNumber = Math.random() < 0.1;
        
        let amount: number;
        if (useDegenNumber) {
          amount = degenNumbers[Math.floor(Math.random() * degenNumbers.length)] / 1000;
        } else {
          const maxBuyAmount = Math.min(botBalance / newPrice * 0.3, 100);
          const maxSellAmount = holding ? Math.min(holding.amount * 0.5, 50) : 0;
          amount = side === 'buy' 
            ? Math.random() * maxBuyAmount + 0.1
            : Math.random() * maxSellAmount + 0.1;
        }

        // Min $100 value for bot orders
        const minAmount = 100 / newPrice;
        amount = Math.max(amount, minAmount);
        
        const total = newPrice * amount;

        if (side === 'buy' && botBalance < total) continue;
        if (side === 'sell' && (!holding || holding.amount < amount)) continue;

        tradesInserts.push({
          token_id: token.id,
          buyer_id: side === 'buy' ? bot.id : null,
          seller_id: side === 'sell' ? bot.id : null,
          price: newPrice,
          amount,
          total,
        });

        // Update bot balance
        const newBalance = side === 'buy' ? botBalance - total : botBalance + total;
        balanceUpdates.push({ id: bot.id, balance: newBalance });

        // Update holdings
        if (side === 'buy') {
          const newAmount = (holding?.amount || 0) + amount;
          const newAvgPrice = holding 
            ? ((holding.amount * holding.buy_price) + (amount * newPrice)) / newAmount
            : newPrice;
          
          holdingsUpdates.push({
            user_id: bot.id,
            token_id: token.id,
            amount: newAmount,
            buy_price: newAvgPrice,
            existing_id: holding?.id,
          });
          
          // Update local map
          holdingsMap.set(bot.id, { amount: newAmount, buy_price: newAvgPrice, id: holding?.id });
        } else {
          const newAmount = (holding?.amount || 0) - amount;
          if (newAmount > 0.00000001) {
            holdingsUpdates.push({
              user_id: bot.id,
              token_id: token.id,
              amount: newAmount,
              buy_price: holding?.buy_price || newPrice,
              existing_id: holding?.id,
            });
            holdingsMap.set(bot.id, { amount: newAmount, buy_price: holding?.buy_price, id: holding?.id });
          } else if (holding?.id) {
            holdingsUpdates.push({ delete_id: holding.id });
            holdingsMap.delete(bot.id);
          }
        }

        // Update token price
        const totalSupply = parseFloat(String(token.total_supply || 0));
        const marketCap = newPrice * totalSupply;

        tokenUpdates.push({
          id: token.id,
          current_price: newPrice,
          market_cap: marketCap,
          volume_24h: parseFloat(String(token.volume_24h || 0)) + total,
        });
      }

      // Maintain 80-150 limit orders per token (always visible)
      const { data: existingOrders } = await supabaseClient
        .from('orders')
        .select('id, price')
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .eq('status', 'open');

      const existingOrderCount = existingOrders?.length || 0;

      // Cancel some random orders (15% chance per cycle for natural movement)
      if (existingOrders && existingOrders.length > 30 && Math.random() < 0.15) {
        const ordersToCancel = existingOrders
          .sort(() => Math.random() - 0.5)
          .slice(0, Math.floor(Math.random() * 10) + 5);
        orderCancels.push(...ordersToCancel.map(o => o.id));
      }
      
      // Always maintain 80-150 orders
      const targetOrders = 100;
      if (existingOrderCount < 80) {
        const ordersToCreate = Math.min(50, targetOrders - existingOrderCount + 20);
        
        for (let i = 0; i < ordersToCreate; i++) {
          const bot = botUsers[Math.floor(Math.random() * botUsers.length)];
          const side = Math.random() > 0.5 ? 'buy' : 'sell';
          
          // Create realistic spread
          const spreadType = Math.random();
          let spread: number;
          
          if (spreadType < 0.5) {
            spread = Math.random() * 0.005 + 0.001; // 0.1% - 0.6% (tight)
          } else if (spreadType < 0.8) {
            spread = Math.random() * 0.015 + 0.005; // 0.5% - 2% (medium)
          } else {
            spread = Math.random() * 0.03 + 0.02; // 2% - 5% (wide)
          }
          
          const orderPrice = side === 'buy' 
            ? currentPrice * (1 - spread)
            : currentPrice * (1 + spread);
          
          // Min $100 value for bot orders
          const minAmount = 100 / orderPrice;
          const amount = Math.max(Math.random() * 5 + 0.5, minAmount);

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
      // Update with latest price for each token
      const latestUpdates = new Map();
      tokenUpdates.forEach(update => {
        latestUpdates.set(update.id, update);
      });
      
      for (const [id, update] of latestUpdates) {
        await supabaseClient
          .from('tokens')
          .update({
            current_price: update.current_price,
            market_cap: update.market_cap,
            volume_24h: update.volume_24h,
          })
          .eq('id', id);
      }
    }

    if (balanceUpdates.length > 0) {
      // Update with latest balance for each bot
      const latestBalances = new Map();
      balanceUpdates.forEach(update => {
        latestBalances.set(update.id, update.balance);
      });
      
      for (const [id, balance] of latestBalances) {
        await supabaseClient.from('users').update({ balance }).eq('id', id);
      }
    }

    if (holdingsUpdates.length > 0) {
      for (const update of holdingsUpdates) {
        if (update.delete_id) {
          await supabaseClient.from('holdings').delete().eq('id', update.delete_id);
        } else if (update.existing_id) {
          await supabaseClient
            .from('holdings')
            .update({ amount: update.amount, buy_price: update.buy_price })
            .eq('id', update.existing_id);
        } else {
          await supabaseClient.from('holdings').upsert({
            user_id: update.user_id,
            token_id: update.token_id,
            amount: update.amount,
            buy_price: update.buy_price,
          }, { onConflict: 'user_id,token_id' });
        }
      }
    }

    if (orderCancels.length > 0) {
      await supabaseClient.from('orders').delete().in('id', orderCancels);
    }

    if (orderInserts.length > 0) {
      await supabaseClient.from('orders').insert(orderInserts);
    }

    return new Response(
      JSON.stringify({ 
        success: true,
        trades: tradesInserts.length,
        orders: orderInserts.length,
        cancelled: orderCancels.length,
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
