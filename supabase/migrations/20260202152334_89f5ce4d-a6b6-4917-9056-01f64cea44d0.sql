-- Insert default market stability settings
INSERT INTO public.admin_settings (setting_key, setting_value, description) VALUES
('market_stability', 
 '{"maxPriceImpactPercent": 2, "minSpreadPercent": 0.3, "flashLiquidityEnabled": true, "botInventoryPoolId": null, "orderBookThickeningEnabled": true, "partialFillMode": true}',
 'Market stability controls: max slippage, min spread, flash liquidity settings')
ON CONFLICT (setting_key) DO UPDATE SET 
  setting_value = EXCLUDED.setting_value,
  updated_at = now();

-- Create function for flash liquidity injection
CREATE OR REPLACE FUNCTION public.inject_flash_liquidity(
  p_token_id UUID,
  p_side TEXT,
  p_target_price NUMERIC,
  p_amount NUMERIC,
  p_max_impact_percent NUMERIC DEFAULT 0.02
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_current_price NUMERIC;
  v_min_price NUMERIC;
  v_max_price NUMERIC;
  v_pool_balance NUMERIC;
  v_pool_token_balance NUMERIC;
  v_injection_orders JSONB := '[]'::JSONB;
  v_levels_count INT := 5;
  v_level_amount NUMERIC;
  v_level_price NUMERIC;
  i INT;
BEGIN
  -- Get current token price
  SELECT current_price INTO v_current_price FROM tokens WHERE id = p_token_id;
  
  IF v_current_price IS NULL OR v_current_price <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid token price');
  END IF;
  
  -- Calculate price bounds
  v_min_price := v_current_price * (1 - p_max_impact_percent);
  v_max_price := v_current_price * (1 + p_max_impact_percent);
  
  -- Get bot pool balance
  SELECT usdt_balance, token_balance INTO v_pool_balance, v_pool_token_balance
  FROM bot_pools WHERE token_id = p_token_id;
  
  IF v_pool_balance IS NULL THEN
    v_pool_balance := 0;
    v_pool_token_balance := 0;
  END IF;
  
  -- Calculate injection amount per level
  v_level_amount := p_amount / v_levels_count;
  
  -- Create flash liquidity orders
  FOR i IN 1..v_levels_count LOOP
    IF p_side = 'buy' THEN
      -- Need sell orders to absorb buy pressure
      v_level_price := v_current_price * (1 + (i * 0.002)); -- 0.2% increments
      
      IF v_pool_token_balance >= v_level_amount THEN
        INSERT INTO orders (token_id, user_id, side, order_type, price, amount, filled_amount, status, is_bot)
        VALUES (
          p_token_id,
          '00000000-0001-0000-0000-000000000001',
          'sell',
          'limit',
          LEAST(v_level_price, v_max_price),
          v_level_amount,
          0,
          'open',
          true
        );
        
        v_pool_token_balance := v_pool_token_balance - v_level_amount;
        v_injection_orders := v_injection_orders || jsonb_build_object(
          'side', 'sell',
          'price', LEAST(v_level_price, v_max_price),
          'amount', v_level_amount
        );
      END IF;
    ELSE
      -- Need buy orders to absorb sell pressure
      v_level_price := v_current_price * (1 - (i * 0.002));
      
      IF v_pool_balance >= v_level_amount * v_level_price THEN
        INSERT INTO orders (token_id, user_id, side, order_type, price, amount, filled_amount, status, is_bot)
        VALUES (
          p_token_id,
          '00000000-0001-0000-0000-000000000001',
          'buy',
          'limit',
          GREATEST(v_level_price, v_min_price),
          v_level_amount,
          0,
          'open',
          true
        );
        
        v_pool_balance := v_pool_balance - (v_level_amount * v_level_price);
        v_injection_orders := v_injection_orders || jsonb_build_object(
          'side', 'buy',
          'price', GREATEST(v_level_price, v_min_price),
          'amount', v_level_amount
        );
      END IF;
    END IF;
  END LOOP;
  
  RETURN jsonb_build_object(
    'success', true,
    'injected_orders', v_injection_orders,
    'remaining_usdt', v_pool_balance,
    'remaining_tokens', v_pool_token_balance
  );
END;
$$;

-- Create function to check and apply slippage protection
CREATE OR REPLACE FUNCTION public.apply_slippage_protection(
  p_token_id UUID,
  p_user_id UUID,
  p_side TEXT,
  p_amount NUMERIC,
  p_price NUMERIC,
  p_max_impact_percent NUMERIC DEFAULT 0.02
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_current_price NUMERIC;
  v_max_allowed_price NUMERIC;
  v_min_allowed_price NUMERIC;
  v_available_liquidity NUMERIC := 0;
  v_fillable_amount NUMERIC := 0;
  v_order_record RECORD;
  v_cumulative_amount NUMERIC := 0;
  v_last_price NUMERIC;
BEGIN
  -- Get current token price
  SELECT current_price INTO v_current_price FROM tokens WHERE id = p_token_id;
  
  IF v_current_price IS NULL OR v_current_price <= 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Invalid token price',
      'fillable_amount', 0
    );
  END IF;
  
  -- Calculate slippage bounds
  v_max_allowed_price := v_current_price * (1 + p_max_impact_percent);
  v_min_allowed_price := v_current_price * (1 - p_max_impact_percent);
  v_last_price := v_current_price;
  
  -- Calculate available liquidity within slippage bounds
  FOR v_order_record IN
    SELECT o.price, (o.amount - COALESCE(o.filled_amount, 0)) as remaining
    FROM orders o
    WHERE o.token_id = p_token_id
      AND o.side = CASE WHEN p_side = 'buy' THEN 'sell' ELSE 'buy' END
      AND o.status IN ('open', 'partial')
      AND o.user_id != p_user_id
      AND (
        (p_side = 'buy' AND o.price <= v_max_allowed_price) OR
        (p_side = 'sell' AND o.price >= v_min_allowed_price)
      )
    ORDER BY 
      CASE WHEN p_side = 'buy' THEN o.price ELSE -o.price END ASC
  LOOP
    EXIT WHEN v_cumulative_amount >= p_amount;
    
    -- Check if this order exceeds slippage limit
    IF p_side = 'buy' AND v_order_record.price > v_max_allowed_price THEN
      EXIT;
    END IF;
    IF p_side = 'sell' AND v_order_record.price < v_min_allowed_price THEN
      EXIT;
    END IF;
    
    v_cumulative_amount := v_cumulative_amount + v_order_record.remaining;
    v_last_price := v_order_record.price;
  END LOOP;
  
  v_fillable_amount := LEAST(v_cumulative_amount, p_amount);
  
  RETURN jsonb_build_object(
    'success', true,
    'fillable_amount', v_fillable_amount,
    'cancelled_amount', GREATEST(0, p_amount - v_fillable_amount),
    'max_slippage_price', CASE WHEN p_side = 'buy' THEN v_max_allowed_price ELSE v_min_allowed_price END,
    'estimated_fill_price', v_last_price,
    'slippage_percent', ABS(v_last_price - v_current_price) / v_current_price * 100,
    'partial_fill', v_fillable_amount < p_amount
  );
END;
$$;