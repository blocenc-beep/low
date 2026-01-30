import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log('[Auto-Liquidation] Starting check for defaulted loans...');

    // Find all active loans past their repayment date
    const now = new Date().toISOString();
    const { data: defaultedLoans, error: loansError } = await supabase
      .from('loans')
      .select('*')
      .eq('status', 'active')
      .lt('repayment_date', now);

    if (loansError) {
      console.error('[Auto-Liquidation] Error fetching loans:', loansError);
      throw loansError;
    }

    console.log(`[Auto-Liquidation] Found ${defaultedLoans?.length || 0} defaulted loans`);

    let liquidatedCount = 0;
    let totalLiquidated = 0;

    for (const loan of defaultedLoans || []) {
      console.log(`[Auto-Liquidation] Processing loan ${loan.id} for user ${loan.user_id}`);
      
      const collateralAmount = loan.collateral_amount || 0;
      if (collateralAmount <= 0) {
        console.log(`[Auto-Liquidation] No collateral for loan ${loan.id}, skipping`);
        continue;
      }

      // Update loan status to defaulted
      const { error: loanUpdateError } = await supabase
        .from('loans')
        .update({ 
          status: 'defaulted',
          collateral_status: 'liquidated'
        })
        .eq('id', loan.id);

      if (loanUpdateError) {
        console.error(`[Auto-Liquidation] Failed to update loan ${loan.id}:`, loanUpdateError);
        continue;
      }

      // Update collateral lock status
      const { error: collateralError } = await supabase
        .from('collateral_locks')
        .update({ status: 'liquidated' })
        .eq('loan_id', loan.id);

      if (collateralError) {
        console.error(`[Auto-Liquidation] Failed to update collateral for loan ${loan.id}:`, collateralError);
      }

      // Add collateral to the savings pool
      const { data: pool } = await supabase
        .from('savings_pool')
        .select('*')
        .single();

      if (pool) {
        await supabase
          .from('savings_pool')
          .update({ 
            total_deposits: (pool.total_deposits || 0) + collateralAmount,
            total_loans: Math.max(0, (pool.total_loans || 0) - loan.amount)
          })
          .eq('id', pool.id);
      }

      liquidatedCount++;
      totalLiquidated += collateralAmount;
      
      console.log(`[Auto-Liquidation] Liquidated $${collateralAmount} from loan ${loan.id}`);
    }

    const result = {
      success: true,
      message: `Processed ${defaultedLoans?.length || 0} defaulted loans`,
      liquidatedCount,
      totalLiquidated,
      timestamp: now
    };

    console.log('[Auto-Liquidation] Complete:', result);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('[Auto-Liquidation] Error:', errorMessage);
    return new Response(JSON.stringify({ 
      success: false, 
      error: errorMessage 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
