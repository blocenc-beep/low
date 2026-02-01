import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get user from auth header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userId = user.id;
    const body = await req.json();
    const { token_id, amount } = body;

    console.log(`[PreMarket Buy] User: ${userId}, Token: ${token_id}, Amount: ${amount}`);

    if (!token_id || !amount || amount <= 0) {
      return new Response(JSON.stringify({ error: 'Invalid parameters' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get token data
    const { data: tokenData, error: tokenError } = await supabase
      .from('tokens')
      .select('*')
      .eq('id', token_id)
      .single();

    if (tokenError || !tokenData) {
      return new Response(JSON.stringify({ error: 'Token not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify token is in premarket status
    if (tokenData.status !== 'premarket') {
      return new Response(JSON.stringify({ error: 'Token is not in pre-market phase' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const premarketPrice = parseFloat(String(tokenData.premarket_price || 0));
    const premarketAmount = parseFloat(String(tokenData.premarket_amount || 0));
    const premarketSold = parseFloat(String(tokenData.premarket_sold || 0));

    if (premarketPrice <= 0 || premarketAmount <= 0) {
      return new Response(JSON.stringify({ error: 'Pre-market not configured' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check available amount
    const available = premarketAmount - premarketSold;
    if (amount > available) {
      return new Response(JSON.stringify({ error: `Only ${available.toFixed(2)} tokens available` }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Check if premarket has ended
    if (tokenData.premarket_end_date) {
      const endDate = new Date(tokenData.premarket_end_date);
      if (endDate < new Date()) {
        return new Response(JSON.stringify({ error: 'Pre-market period has ended' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // Calculate total cost
    const totalCost = amount * premarketPrice;

    // Get user balance
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('balance')
      .eq('id', userId)
      .single();

    if (profileError || !profile) {
      return new Response(JSON.stringify({ error: 'User profile not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userBalance = parseFloat(String(profile.balance || 0));
    if (userBalance < totalCost) {
      return new Response(JSON.stringify({ error: 'Insufficient balance' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // === ATOMIC OPERATIONS ===

    // 1. Deduct USDT from user
    const { error: balanceError } = await supabase
      .from('profiles')
      .update({ balance: userBalance - totalCost })
      .eq('id', userId);

    if (balanceError) {
      console.error('[PreMarket Buy] Balance update error:', balanceError);
      throw new Error('Failed to deduct balance');
    }

    // 2. Add tokens to user holdings
    const { data: existingHolding } = await supabase
      .from('holdings')
      .select('amount, buy_price')
      .eq('user_id', userId)
      .eq('token_id', token_id)
      .maybeSingle();

    if (existingHolding) {
      // Update existing holding with weighted average price
      const existingAmount = parseFloat(String(existingHolding.amount || 0));
      const existingBuyPrice = parseFloat(String(existingHolding.buy_price || 0));
      const newAmount = existingAmount + amount;
      const newBuyPrice = (existingAmount * existingBuyPrice + amount * premarketPrice) / newAmount;

      await supabase
        .from('holdings')
        .update({ 
          amount: newAmount, 
          buy_price: newBuyPrice,
          updated_at: new Date().toISOString()
        })
        .eq('user_id', userId)
        .eq('token_id', token_id);
    } else {
      // Create new holding
      await supabase
        .from('holdings')
        .insert({
          user_id: userId,
          token_id: token_id,
          amount: amount,
          buy_price: premarketPrice
        });
    }

    // 3. Update premarket_sold counter
    const newSoldAmount = premarketSold + amount;
    const updateData: Record<string, unknown> = {
      premarket_sold: newSoldAmount
    };

    // 4. Check if pre-market is complete
    if (newSoldAmount >= premarketAmount) {
      updateData.status = 'active';
      updateData.current_price = premarketPrice;
      updateData.market_cap = premarketPrice * parseFloat(String(tokenData.total_supply || 0));
      console.log(`[PreMarket Buy] Token ${token_id} pre-market complete, activating for trading`);
    }

    await supabase
      .from('tokens')
      .update(updateData)
      .eq('id', token_id);

    // 5. Give funds to token creator
    const { data: creatorProfile } = await supabase
      .from('profiles')
      .select('balance')
      .eq('id', tokenData.creator_id)
      .single();

    if (creatorProfile) {
      await supabase
        .from('profiles')
        .update({ balance: parseFloat(String(creatorProfile.balance || 0)) + totalCost })
        .eq('id', tokenData.creator_id);
    }

    console.log(`[PreMarket Buy] Success: User ${userId} bought ${amount} ${tokenData.symbol} for $${totalCost}`);

    return new Response(JSON.stringify({ 
      success: true, 
      bought: amount,
      total_cost: totalCost,
      new_sold: newSoldAmount,
      is_complete: newSoldAmount >= premarketAmount
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    console.error('[PreMarket Buy] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
