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
    // Delete filled/cancelled orders older than 1 hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    
    await supabaseClient
      .from('orders')
      .delete()
      .in('status', ['filled', 'cancelled'])
      .lt('created_at', oneHourAgo);

    // For each token, keep only last 200 open orders
    const { data: tokens } = await supabaseClient.from('tokens').select('id');
    
    if (tokens) {
      for (const token of tokens) {
        const { data: openOrders } = await supabaseClient
          .from('orders')
          .select('id')
          .eq('token_id', token.id)
          .eq('status', 'open')
          .order('created_at', { ascending: false })
          .range(200, 1000);

        if (openOrders && openOrders.length > 0) {
          const idsToDelete = openOrders.map(o => o.id);
          await supabaseClient
            .from('orders')
            .delete()
            .in('id', idsToDelete);
        }
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error cleaning orders:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
