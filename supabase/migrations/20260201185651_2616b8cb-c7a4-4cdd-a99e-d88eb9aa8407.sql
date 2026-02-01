-- Fix atomic_match_order to properly exclude self-trades in cursor query
CREATE OR REPLACE FUNCTION public.atomic_match_order(p_token_id uuid, p_user_id uuid, p_side text, p_price numeric, p_amount numeric, p_order_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_matched_amount numeric := 0;
  v_total_cost numeric := 0;
  v_exec_price numeric := 0;
  v_user_balance numeric;
  v_user_holding numeric;
  v_order_record RECORD;
  v_fill_amount numeric;
  v_fill_cost numeric;
  v_new_filled numeric;
  v_order_status text;
  v_initial_price numeric;
  v_available_liquidity numeric := 0;
  
  -- ============ ANTI-MANIPULATION CONFIG ============
  v_max_price_impact numeric := 0.02;  -- HARD LIMIT: 2% max price movement per trade
  v_min_liquidity_ratio numeric := 0.10;  -- Must have 10% of order size available
  
  v_max_slippage_price numeric;
  v_min_slippage_price numeric;
  v_total_orderbook_depth numeric := 0;
  v_price_deviation numeric;
  
  -- CURSOR NOW EXCLUDES SELF-TRADES
  v_order_cursor CURSOR FOR
    SELECT o.id, o.price, o.amount, o.filled_amount, o.user_id, o.is_bot
    FROM orders o
    WHERE o.token_id = p_token_id
      AND o.side = CASE WHEN p_side = 'buy' THEN 'sell' ELSE 'buy' END
      AND o.status IN ('open', 'partial')
      AND o.user_id != p_user_id  -- CRITICAL: Prevent self-trading
      -- CRITICAL: Only match orders within 2% price band
      AND (
        (p_side = 'buy' AND o.price <= v_max_slippage_price) OR
        (p_side = 'sell' AND o.price >= v_min_slippage_price)
      )
    ORDER BY 
      CASE WHEN p_side = 'buy' THEN o.price ELSE -o.price END ASC,
      o.created_at ASC
    FOR UPDATE SKIP LOCKED;
BEGIN
  -- ==================== STEP 1: GET BASELINE PRICE ====================
  SELECT current_price INTO v_initial_price
  FROM tokens WHERE id = p_token_id;
  
  IF v_initial_price IS NULL OR v_initial_price <= 0 THEN
    v_initial_price := COALESCE(p_price, 0.01);
  END IF;
  
  -- ==================== STEP 2: CALCULATE 2% PRICE BOUNDS ====================
  v_max_slippage_price := v_initial_price * (1 + v_max_price_impact);
  v_min_slippage_price := v_initial_price * (1 - v_max_price_impact);
  
  -- ==================== STEP 3: CALCULATE AVAILABLE LIQUIDITY ====================
  IF p_side = 'buy' THEN
    SELECT COALESCE(SUM(amount - COALESCE(filled_amount, 0)), 0)
    INTO v_total_orderbook_depth
    FROM orders
    WHERE token_id = p_token_id
      AND side = 'sell'
      AND status IN ('open', 'partial')
      AND price <= v_max_slippage_price
      AND user_id != p_user_id;  -- Exclude self-trades
  ELSE
    SELECT COALESCE(SUM(amount - COALESCE(filled_amount, 0)), 0)
    INTO v_total_orderbook_depth
    FROM orders
    WHERE token_id = p_token_id
      AND side = 'buy'
      AND status IN ('open', 'partial')
      AND price >= v_min_slippage_price
      AND user_id != p_user_id;  -- Exclude self-trades
  END IF;
  
  -- ==================== STEP 4: LIQUIDITY GUARD ====================
  -- Reject if less than 10% of order size available within 2% band
  IF v_total_orderbook_depth < p_amount * v_min_liquidity_ratio THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Insufficient liquidity within 2% price range. Available: ' || ROUND(v_total_orderbook_depth, 4)::text || ' tokens. Use limit order.',
      'available_liquidity', v_total_orderbook_depth,
      'required_liquidity', p_amount * v_min_liquidity_ratio,
      'max_price_impact', (v_max_price_impact * 100)::text || '%',
      'price_bounds', jsonb_build_object(
        'min', v_min_slippage_price,
        'max', v_max_slippage_price,
        'current', v_initial_price
      )
    );
  END IF;
  
  -- ==================== STEP 5: VALIDATE USER BALANCE/HOLDINGS ====================
  IF p_side = 'buy' THEN
    SELECT COALESCE(balance, 0) INTO v_user_balance
    FROM profiles WHERE id = p_user_id;
    
    IF v_user_balance IS NULL OR v_user_balance < p_amount * v_initial_price * 0.01 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
    END IF;
  ELSE
    SELECT COALESCE(amount, 0) INTO v_user_holding
    FROM holdings WHERE user_id = p_user_id AND token_id = p_token_id;
    
    IF v_user_holding IS NULL OR v_user_holding < p_amount THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient token holdings');
    END IF;
  END IF;
  
  -- ==================== STEP 6: PROGRESSIVE MATCHING ====================
  -- Match orders within 2% price band only, EXCLUDING self-trades
  OPEN v_order_cursor;
  
  LOOP
    FETCH v_order_cursor INTO v_order_record;
    EXIT WHEN NOT FOUND;
    EXIT WHEN v_matched_amount >= p_amount;
    
    -- Double-check: Skip own orders (belt and suspenders)
    IF v_order_record.user_id = p_user_id THEN
      CONTINUE;
    END IF;
    
    -- Calculate fill amount
    v_fill_amount := LEAST(
      p_amount - v_matched_amount,
      v_order_record.amount - COALESCE(v_order_record.filled_amount, 0)
    );
    
    IF v_fill_amount <= 0 THEN
      CONTINUE;
    END IF;
    
    -- Check price impact would not exceed 2%
    v_price_deviation := ABS(v_order_record.price - v_initial_price) / v_initial_price;
    IF v_price_deviation > v_max_price_impact THEN
      -- Would exceed 2% limit, stop matching
      EXIT;
    END IF;
    
    v_fill_cost := v_fill_amount * v_order_record.price;
    v_matched_amount := v_matched_amount + v_fill_amount;
    v_total_cost := v_total_cost + v_fill_cost;
    v_exec_price := v_order_record.price;
    
    -- Update matched order
    v_new_filled := COALESCE(v_order_record.filled_amount, 0) + v_fill_amount;
    IF v_new_filled >= v_order_record.amount THEN
      v_order_status := 'filled';
    ELSE
      v_order_status := 'partial';
    END IF;
    
    UPDATE orders 
    SET filled_amount = v_new_filled, status = v_order_status
    WHERE id = v_order_record.id;
    
    -- Record the trade
    INSERT INTO trades (token_id, buyer_id, seller_id, price, amount, total)
    VALUES (
      p_token_id,
      CASE WHEN p_side = 'buy' THEN p_user_id ELSE v_order_record.user_id END,
      CASE WHEN p_side = 'sell' THEN p_user_id ELSE v_order_record.user_id END,
      v_order_record.price,
      v_fill_amount,
      v_fill_cost
    );
    
    -- Update counterparty balance/holdings
    IF p_side = 'buy' THEN
      -- Seller gets USDT
      UPDATE profiles SET balance = balance + v_fill_cost
      WHERE id = v_order_record.user_id;
      -- Reduce seller holdings
      UPDATE holdings SET amount = amount - v_fill_amount
      WHERE user_id = v_order_record.user_id AND token_id = p_token_id;
    ELSE
      -- Buyer loses USDT
      UPDATE profiles SET balance = balance - v_fill_cost
      WHERE id = v_order_record.user_id;
      -- Buyer gains tokens
      INSERT INTO holdings (user_id, token_id, amount)
      VALUES (v_order_record.user_id, p_token_id, v_fill_amount)
      ON CONFLICT (user_id, token_id) 
      DO UPDATE SET amount = holdings.amount + EXCLUDED.amount;
    END IF;
  END LOOP;
  
  CLOSE v_order_cursor;
  
  -- ==================== STEP 7: EXECUTE USER SIDE ====================
  IF v_matched_amount > 0 THEN
    IF p_side = 'buy' THEN
      -- Deduct buyer balance
      UPDATE profiles SET balance = balance - v_total_cost
      WHERE id = p_user_id;
      -- Add buyer holdings
      INSERT INTO holdings (user_id, token_id, amount, buy_price)
      VALUES (p_user_id, p_token_id, v_matched_amount, v_exec_price)
      ON CONFLICT (user_id, token_id) 
      DO UPDATE SET 
        amount = holdings.amount + EXCLUDED.amount,
        buy_price = EXCLUDED.buy_price;
    ELSE
      -- Add seller balance
      UPDATE profiles SET balance = balance + v_total_cost
      WHERE id = p_user_id;
      -- Reduce seller holdings
      UPDATE holdings SET amount = amount - v_matched_amount
      WHERE user_id = p_user_id AND token_id = p_token_id;
    END IF;
    
    -- Update token price
    UPDATE tokens 
    SET current_price = v_exec_price,
        volume_24h = COALESCE(volume_24h, 0) + v_total_cost
    WHERE id = p_token_id;
  END IF;
  
  -- ==================== STEP 8: HANDLE REMAINDER ====================
  -- For market orders, remainder is cancelled (partial fill protection)
  -- For limit orders, create an order for the remainder
  IF v_matched_amount < p_amount AND p_order_type = 'limit' THEN
    INSERT INTO orders (token_id, user_id, side, order_type, price, amount, filled_amount, status)
    VALUES (p_token_id, p_user_id, p_side, 'limit', p_price, p_amount - v_matched_amount, 0, 'open');
  END IF;
  
  RETURN jsonb_build_object(
    'success', true,
    'matched_amount', v_matched_amount,
    'total_cost', v_total_cost,
    'exec_price', v_exec_price,
    'cancelled_amount', CASE WHEN p_order_type = 'market' THEN p_amount - v_matched_amount ELSE 0 END,
    'order_placed', p_order_type = 'limit' AND v_matched_amount < p_amount,
    'price_impact_pct', CASE WHEN v_initial_price > 0 THEN ROUND((ABS(v_exec_price - v_initial_price) / v_initial_price * 100)::numeric, 4) ELSE 0 END,
    'protection_applied', '2% max slippage'
  );
END;
$function$;