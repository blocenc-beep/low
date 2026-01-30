import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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
    // Get all tokens
    const { data: tokens } = await supabaseClient.from('tokens').select('*');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // For each token, reset 24h stats at midnight
    // open_24h = current_price (baseline for new day's percentage calculation)
    // price_change_24h = 0 (will be updated by trading-engine as trades happen)
    const updates = [];
    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0));

      updates.push({
        id: token.id,
        open_24h: currentPrice,      // NEW: Set opening price for the new day
        price_change_24h: 0,         // Reset to 0, trading-engine will update
        volume_24h: 0,               // Reset volume to zero
        high_24h: currentPrice,      // Reset high to current price
        low_24h: currentPrice,       // Reset low to current price
      });
    }

    // Batch update all tokens
    for (const update of updates) {
      await supabaseClient
        .from('tokens')
        .update({
          open_24h: update.open_24h,
          price_change_24h: update.price_change_24h,
          volume_24h: update.volume_24h,
          high_24h: update.high_24h,
          low_24h: update.low_24h,
        })
        .eq('id', update.id);
    }

    return new Response(
      JSON.stringify({ 
        success: true,
        updated: updates.length,
        message: '24h volume reset and price change calculated',
      }), 
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Error resetting 24h volume:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), 
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
