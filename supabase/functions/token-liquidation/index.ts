import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface TokenCollateralLock {
  id: string;
  user_id: string;
  loan_id: string;
  token_id: string;
  token_amount: number;
  locked_price: number;
  current_value: number;
  status: string;
}

interface Loan {
  id: string;
  user_id: string;
  amount: number;
  total_repayment: number;
  collateral_type: string;
  collateral_token_id: string;
  collateral_token_amount: number;
  collateral_locked_price: number;
  health_factor: number;
  liquidation_price: number;
  status: string;
  interest_rate: number;
  created_at: string;
}

interface Token {
  id: string;
  current_price: number;
  symbol: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    console.log('[Token-Liquidation] Starting liquidation check...');

    // Fetch all active token-backed loans
    const { data: tokenLoans, error: loansError } = await supabase
      .from('loans')
      .select('*')
      .eq('status', 'active')
      .eq('collateral_type', 'token')
      .not('collateral_token_id', 'is', null);

    if (loansError) {
      console.error('[Token-Liquidation] Error fetching loans:', loansError);
      throw loansError;
    }

    console.log(`[Token-Liquidation] Found ${tokenLoans?.length || 0} token-backed loans`);

    if (!tokenLoans || tokenLoans.length === 0) {
      return new Response(JSON.stringify({
        success: true,
        message: 'No token-backed loans to check',
        liquidatedCount: 0,
        timestamp: new Date().toISOString()
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get unique token IDs
    const tokenIds = [...new Set(tokenLoans.map((l: Loan) => l.collateral_token_id))];

    // Fetch current token prices
    const { data: tokens, error: tokensError } = await supabase
      .from('tokens')
      .select('id, current_price, symbol')
      .in('id', tokenIds);

    if (tokensError) {
      console.error('[Token-Liquidation] Error fetching tokens:', tokensError);
      throw tokensError;
    }

    const tokenPrices: Record<string, { price: number; symbol: string }> = {};
    tokens?.forEach((t: Token) => {
      tokenPrices[t.id] = { price: t.current_price || 0, symbol: t.symbol };
    });

    let liquidatedCount = 0;
    let totalLiquidatedValue = 0;
    const LTV_RATIO = 0.65; // 65% LTV for tokens

    for (const loan of tokenLoans as Loan[]) {
      const tokenData = tokenPrices[loan.collateral_token_id];
      if (!tokenData) continue;

      const currentPrice = tokenData.price;
      const collateralValue = loan.collateral_token_amount * currentPrice;
      
      // Calculate accrued interest
      const daysSinceLoan = (Date.now() - new Date(loan.created_at).getTime()) / (1000 * 60 * 60 * 24);
      const dailyRate = loan.interest_rate / 365 / 100;
      const accruedInterest = loan.amount * dailyRate * daysSinceLoan;
      const totalOwed = loan.amount + accruedInterest;

      // Health Factor = (Collateral Value × LTV) / Total Owed
      const healthFactor = totalOwed > 0 ? (collateralValue * LTV_RATIO) / totalOwed : 999;
      
      // Liquidation price = Price at which health factor becomes 1.0
      const liquidationPrice = totalOwed / (loan.collateral_token_amount * LTV_RATIO);

      console.log(`[Token-Liquidation] Loan ${loan.id}: Health=${healthFactor.toFixed(2)}, Collateral=$${collateralValue.toFixed(2)}, Owed=$${totalOwed.toFixed(2)}`);

      // Update health factor and liquidation price
      await supabase
        .from('loans')
        .update({ 
          health_factor: healthFactor,
          liquidation_price: liquidationPrice
        })
        .eq('id', loan.id);

      // Update token collateral current value
      await supabase
        .from('token_collateral_locks')
        .update({ current_value: collateralValue })
        .eq('loan_id', loan.id);

      // LIQUIDATE if health factor < 1.0
      if (healthFactor < 1.0) {
        console.log(`[Token-Liquidation] LIQUIDATING loan ${loan.id} - Health factor ${healthFactor.toFixed(3)} < 1.0`);

        // Mark loan as defaulted
        await supabase
          .from('loans')
          .update({ 
            status: 'defaulted',
            collateral_status: 'liquidated'
          })
          .eq('id', loan.id);

        // Mark token collateral as liquidated
        await supabase
          .from('token_collateral_locks')
          .update({ status: 'liquidated' })
          .eq('loan_id', loan.id);

        // Get the savings pool
        const { data: pool } = await supabase
          .from('savings_pool')
          .select('*')
          .single();

        if (pool) {
          // Add liquidated collateral value to pool and track interest earned
          const interestEarned = accruedInterest;
          await supabase
            .from('savings_pool')
            .update({ 
              total_deposits: (pool.total_deposits || 0) + collateralValue,
              total_loans: Math.max(0, (pool.total_loans || 0) - loan.amount),
              total_interest_earned: (pool.total_interest_earned || 0) + interestEarned
            })
            .eq('id', pool.id);
        }

        liquidatedCount++;
        totalLiquidatedValue += collateralValue;
        
        console.log(`[Token-Liquidation] Seized ${loan.collateral_token_amount} ${tokenData.symbol} worth $${collateralValue.toFixed(2)}`);
      }
    }

    const result = {
      success: true,
      message: `Processed ${tokenLoans.length} token-backed loans`,
      liquidatedCount,
      totalLiquidatedValue,
      timestamp: new Date().toISOString()
    };

    console.log('[Token-Liquidation] Complete:', result);

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('[Token-Liquidation] Error:', errorMessage);
    return new Response(JSON.stringify({ 
      success: false, 
      error: errorMessage 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
