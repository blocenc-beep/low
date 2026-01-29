-- Add high_24h and low_24h columns to tokens table
ALTER TABLE tokens 
ADD COLUMN IF NOT EXISTS high_24h NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS low_24h NUMERIC DEFAULT 0;

-- Initialize with current prices for existing tokens
UPDATE tokens SET 
  high_24h = COALESCE(current_price, 0), 
  low_24h = COALESCE(current_price, 0) 
WHERE high_24h = 0 OR high_24h IS NULL;

-- Update atomic_match_order function to track H/L on every trade
CREATE OR REPLACE FUNCTION public.atomic_match_order(p_token_id uuid, p_user_id uuid, p_side text, p_price numeric, p_amount numeric, p_order_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_remaining NUMERIC := p_amount;
  v_matched_amount NUMERIC := 0;
  v_total_cost NUMERIC := 0;
  v_exec_price NUMERIC;
  v_match_order RECORD;
  v_user_balance NUMERIC;
  v_user_holding NUMERIC;
  v_token RECORD;
  v_trade_count INTEGER := 0;
  v_price_move_percent NUMERIC;
  v_original_price NUMERIC;
  v_new_order_id BIGINT;
BEGIN
  -- Get token info
  SELECT * INTO v_token FROM tokens WHERE id = p_token_id;
  IF v_token IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Token not found');
  END IF;
  
  v_original_price := COALESCE(v_token.current_price, p_price);
  
  -- Get user's current balance/holdings
  IF p_side = 'buy' THEN
    SELECT COALESCE(balance, 0) INTO v_user_balance FROM profiles WHERE id = p_user_id;
    IF v_user_balance IS NULL THEN
      SELECT COALESCE(balance, 0) INTO v_user_balance FROM users WHERE id = p_user_id;
    END IF;
    
    -- Check if user can afford at least part of the order
    IF v_user_balance < (p_amount * p_price) * 0.01 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
    END IF;
  ELSE
    SELECT COALESCE(amount, 0) INTO v_user_holding 
    FROM holdings WHERE user_id = p_user_id AND token_id = p_token_id;
    
    IF v_user_holding < p_amount * 0.99 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient token balance');
    END IF;
  END IF;
  
  -- SWEEP MATCHING LOGIC
  IF p_side = 'buy' THEN
    -- Match against sell orders (lowest price first)
    FOR v_match_order IN 
      SELECT * FROM orders 
      WHERE token_id = p_token_id 
        AND side = 'sell' 
        AND status IN ('open', 'partial')
        AND (p_order_type = 'market' OR price <= p_price)
      ORDER BY price ASC, created_at ASC
      FOR UPDATE SKIP LOCKED
    LOOP
      EXIT WHEN v_remaining <= 0.00000001;
      
      DECLARE
        v_match_remaining NUMERIC;
        v_fill_amount NUMERIC;
        v_fill_price NUMERIC;
        v_fill_total NUMERIC;
      BEGIN
        v_match_remaining := v_match_order.amount - COALESCE(v_match_order.filled_amount, 0);
        IF v_match_remaining <= 0.00000001 THEN CONTINUE; END IF;
        
        v_fill_amount := LEAST(v_remaining, v_match_remaining);
        v_fill_price := v_match_order.price;
        v_fill_total := v_fill_amount * v_fill_price;
        
        -- SLIPPAGE PROTECTION: Check if this trade would move price >10%
        v_price_move_percent := ABS(v_fill_price - v_original_price) / NULLIF(v_original_price, 0) * 100;
        IF v_price_move_percent > 10 THEN
          EXIT; -- Stop matching, too much slippage
        END IF;
        
        -- Check buyer can afford this fill
        IF v_fill_total > v_user_balance THEN
          v_fill_amount := v_user_balance / v_fill_price;
          v_fill_total := v_fill_amount * v_fill_price;
          IF v_fill_amount < 0.00000001 THEN EXIT; END IF;
        END IF;
        
        -- ATOMIC: Insert trade (id auto-generated)
        INSERT INTO trades (token_id, buyer_id, seller_id, price, amount, total)
        VALUES (p_token_id, p_user_id, v_match_order.user_id, v_fill_price, v_fill_amount, v_fill_total);
        
        -- ATOMIC: Update seller order
        UPDATE orders SET 
          filled_amount = COALESCE(filled_amount, 0) + v_fill_amount,
          status = CASE WHEN COALESCE(filled_amount, 0) + v_fill_amount >= amount - 0.00000001 THEN 'filled' ELSE 'partial' END
        WHERE id = v_match_order.id;
        
        -- ATOMIC: Seller gets USD
        IF v_match_order.is_bot THEN
          UPDATE market_maker_bots SET usdt_balance = usdt_balance + v_fill_total
          WHERE token_id = p_token_id AND id = (SELECT id FROM market_maker_bots WHERE token_id = p_token_id LIMIT 1);
        ELSE
          UPDATE profiles SET balance = balance + v_fill_total WHERE id = v_match_order.user_id;
        END IF;
        
        -- ATOMIC: Buyer pays USD
        UPDATE profiles SET balance = balance - v_fill_total WHERE id = p_user_id;
        v_user_balance := v_user_balance - v_fill_total;
        
        -- ATOMIC: Buyer gets tokens
        INSERT INTO holdings (user_id, token_id, amount, buy_price)
        VALUES (p_user_id, p_token_id, v_fill_amount, v_fill_price)
        ON CONFLICT (user_id, token_id) DO UPDATE SET 
          amount = holdings.amount + v_fill_amount,
          buy_price = (holdings.amount * holdings.buy_price + v_fill_amount * v_fill_price) / (holdings.amount + v_fill_amount);
        
        -- ATOMIC: Update token price AND H/L tracking
        UPDATE tokens SET 
          current_price = v_fill_price,
          market_cap = v_fill_price * total_supply,
          volume_24h = COALESCE(volume_24h, 0) + v_fill_total,
          high_24h = GREATEST(COALESCE(high_24h, v_fill_price), v_fill_price),
          low_24h = LEAST(COALESCE(NULLIF(low_24h, 0), v_fill_price), v_fill_price)
        WHERE id = p_token_id;
        
        v_remaining := v_remaining - v_fill_amount;
        v_matched_amount := v_matched_amount + v_fill_amount;
        v_total_cost := v_total_cost + v_fill_total;
        v_exec_price := v_fill_price;
        v_trade_count := v_trade_count + 1;
      END;
    END LOOP;
  ELSE
    -- Match against buy orders (highest price first)
    FOR v_match_order IN 
      SELECT * FROM orders 
      WHERE token_id = p_token_id 
        AND side = 'buy' 
        AND status IN ('open', 'partial')
        AND (p_order_type = 'market' OR price >= p_price)
      ORDER BY price DESC, created_at ASC
      FOR UPDATE SKIP LOCKED
    LOOP
      EXIT WHEN v_remaining <= 0.00000001;
      
      DECLARE
        v_match_remaining NUMERIC;
        v_fill_amount NUMERIC;
        v_fill_price NUMERIC;
        v_fill_total NUMERIC;
      BEGIN
        v_match_remaining := v_match_order.amount - COALESCE(v_match_order.filled_amount, 0);
        IF v_match_remaining <= 0.00000001 THEN CONTINUE; END IF;
        
        v_fill_amount := LEAST(v_remaining, v_match_remaining);
        v_fill_price := v_match_order.price;
        v_fill_total := v_fill_amount * v_fill_price;
        
        -- SLIPPAGE PROTECTION
        v_price_move_percent := ABS(v_fill_price - v_original_price) / NULLIF(v_original_price, 0) * 100;
        IF v_price_move_percent > 10 THEN
          EXIT;
        END IF;
        
        -- Check seller has enough tokens
        IF v_fill_amount > v_user_holding THEN
          v_fill_amount := v_user_holding;
          v_fill_total := v_fill_amount * v_fill_price;
          IF v_fill_amount < 0.00000001 THEN EXIT; END IF;
        END IF;
        
        -- ATOMIC: Insert trade (id auto-generated)
        INSERT INTO trades (token_id, buyer_id, seller_id, price, amount, total)
        VALUES (p_token_id, v_match_order.user_id, p_user_id, v_fill_price, v_fill_amount, v_fill_total);
        
        -- ATOMIC: Update buyer order
        UPDATE orders SET 
          filled_amount = COALESCE(filled_amount, 0) + v_fill_amount,
          status = CASE WHEN COALESCE(filled_amount, 0) + v_fill_amount >= amount - 0.00000001 THEN 'filled' ELSE 'partial' END
        WHERE id = v_match_order.id;
        
        -- ATOMIC: Seller gets USD
        UPDATE profiles SET balance = balance + v_fill_total WHERE id = p_user_id;
        
        -- ATOMIC: Seller loses tokens
        UPDATE holdings SET amount = amount - v_fill_amount 
        WHERE user_id = p_user_id AND token_id = p_token_id;
        v_user_holding := v_user_holding - v_fill_amount;
        
        -- Delete holding if empty
        DELETE FROM holdings WHERE user_id = p_user_id AND token_id = p_token_id AND amount < 0.00000001;
        
        -- ATOMIC: Buyer gets tokens
        IF v_match_order.is_bot THEN
          UPDATE market_maker_bots SET token_balance = token_balance + v_fill_amount
          WHERE token_id = p_token_id AND id = (SELECT id FROM market_maker_bots WHERE token_id = p_token_id LIMIT 1);
        ELSE
          INSERT INTO holdings (user_id, token_id, amount, buy_price)
          VALUES (v_match_order.user_id, p_token_id, v_fill_amount, v_fill_price)
          ON CONFLICT (user_id, token_id) DO UPDATE SET 
            amount = holdings.amount + v_fill_amount,
            buy_price = (holdings.amount * holdings.buy_price + v_fill_amount * v_fill_price) / (holdings.amount + v_fill_amount);
        END IF;
        
        -- ATOMIC: Update token price AND H/L tracking
        UPDATE tokens SET 
          current_price = v_fill_price,
          market_cap = v_fill_price * total_supply,
          volume_24h = COALESCE(volume_24h, 0) + v_fill_total,
          high_24h = GREATEST(COALESCE(high_24h, v_fill_price), v_fill_price),
          low_24h = LEAST(COALESCE(NULLIF(low_24h, 0), v_fill_price), v_fill_price)
        WHERE id = p_token_id;
        
        v_remaining := v_remaining - v_fill_amount;
        v_matched_amount := v_matched_amount + v_fill_amount;
        v_total_cost := v_total_cost + v_fill_total;
        v_exec_price := v_fill_price;
        v_trade_count := v_trade_count + 1;
      END;
    END LOOP;
  END IF;
  
  -- If there's remaining amount and it's a limit order, place it in orderbook (id auto-generated)
  IF v_remaining > 0.00000001 AND p_order_type = 'limit' THEN
    INSERT INTO orders (user_id, token_id, side, order_type, price, amount, filled_amount, status)
    VALUES (p_user_id, p_token_id, p_side, p_order_type, p_price, p_amount, v_matched_amount, 
            CASE WHEN v_matched_amount > 0 THEN 'partial' ELSE 'open' END)
    RETURNING id INTO v_new_order_id;
  ELSIF v_matched_amount > 0 THEN
    -- Market order fully executed, create filled record (id auto-generated)
    INSERT INTO orders (user_id, token_id, side, order_type, price, amount, filled_amount, status)
    VALUES (p_user_id, p_token_id, p_side, p_order_type, v_exec_price, v_matched_amount, v_matched_amount, 'filled')
    RETURNING id INTO v_new_order_id;
  END IF;
  
  RETURN jsonb_build_object(
    'success', true,
    'order_id', v_new_order_id,
    'matched_amount', v_matched_amount,
    'remaining_amount', v_remaining,
    'total_cost', v_total_cost,
    'exec_price', v_exec_price,
    'trade_count', v_trade_count
  );
END;
$function$;

-- Also update the overloaded version with p_order_id parameter
CREATE OR REPLACE FUNCTION public.atomic_match_order(p_order_id uuid, p_token_id uuid, p_user_id uuid, p_side text, p_price numeric, p_amount numeric, p_order_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_remaining NUMERIC := p_amount;
  v_matched_amount NUMERIC := 0;
  v_total_cost NUMERIC := 0;
  v_exec_price NUMERIC;
  v_match_order RECORD;
  v_user_balance NUMERIC;
  v_user_holding NUMERIC;
  v_token RECORD;
  v_trade_count INTEGER := 0;
  v_price_move_percent NUMERIC;
  v_original_price NUMERIC;
BEGIN
  -- Get token info
  SELECT * INTO v_token FROM tokens WHERE id = p_token_id;
  IF v_token IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Token not found');
  END IF;
  
  v_original_price := COALESCE(v_token.current_price, p_price);
  
  -- Get user's current balance/holdings
  IF p_side = 'buy' THEN
    SELECT COALESCE(balance, 0) INTO v_user_balance FROM profiles WHERE id = p_user_id;
    IF v_user_balance IS NULL THEN
      SELECT COALESCE(balance, 0) INTO v_user_balance FROM users WHERE id = p_user_id;
    END IF;
    
    -- Check if user can afford at least part of the order
    IF v_user_balance < (p_amount * p_price) * 0.01 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient balance');
    END IF;
  ELSE
    SELECT COALESCE(amount, 0) INTO v_user_holding 
    FROM holdings WHERE user_id = p_user_id AND token_id = p_token_id;
    
    IF v_user_holding < p_amount * 0.99 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient token balance');
    END IF;
  END IF;
  
  -- SWEEP MATCHING LOGIC
  IF p_side = 'buy' THEN
    -- Match against sell orders (lowest price first)
    FOR v_match_order IN 
      SELECT * FROM orders 
      WHERE token_id = p_token_id 
        AND side = 'sell' 
        AND status IN ('open', 'partial')
        AND (p_order_type = 'market' OR price <= p_price)
      ORDER BY price ASC, created_at ASC
      FOR UPDATE SKIP LOCKED
    LOOP
      EXIT WHEN v_remaining <= 0.00000001;
      
      DECLARE
        v_match_remaining NUMERIC;
        v_fill_amount NUMERIC;
        v_fill_price NUMERIC;
        v_fill_total NUMERIC;
      BEGIN
        v_match_remaining := v_match_order.amount - COALESCE(v_match_order.filled_amount, 0);
        IF v_match_remaining <= 0.00000001 THEN CONTINUE; END IF;
        
        v_fill_amount := LEAST(v_remaining, v_match_remaining);
        v_fill_price := v_match_order.price;
        v_fill_total := v_fill_amount * v_fill_price;
        
        -- SLIPPAGE PROTECTION: Check if this trade would move price >10%
        v_price_move_percent := ABS(v_fill_price - v_original_price) / NULLIF(v_original_price, 0) * 100;
        IF v_price_move_percent > 10 THEN
          EXIT; -- Stop matching, too much slippage
        END IF;
        
        -- Check buyer can afford this fill
        IF v_fill_total > v_user_balance THEN
          v_fill_amount := v_user_balance / v_fill_price;
          v_fill_total := v_fill_amount * v_fill_price;
          IF v_fill_amount < 0.00000001 THEN EXIT; END IF;
        END IF;
        
        -- ATOMIC: Insert trade
        INSERT INTO trades (token_id, buyer_id, seller_id, price, amount, total)
        VALUES (p_token_id, p_user_id, v_match_order.user_id, v_fill_price, v_fill_amount, v_fill_total);
        
        -- ATOMIC: Update seller order
        UPDATE orders SET 
          filled_amount = COALESCE(filled_amount, 0) + v_fill_amount,
          status = CASE WHEN COALESCE(filled_amount, 0) + v_fill_amount >= amount - 0.00000001 THEN 'filled' ELSE 'partial' END
        WHERE id = v_match_order.id;
        
        -- ATOMIC: Seller gets USD
        IF v_match_order.is_bot THEN
          UPDATE market_maker_bots SET usdt_balance = usdt_balance + v_fill_total
          WHERE token_id = p_token_id AND id = (SELECT id FROM market_maker_bots WHERE token_id = p_token_id LIMIT 1);
        ELSE
          UPDATE profiles SET balance = balance + v_fill_total WHERE id = v_match_order.user_id;
        END IF;
        
        -- ATOMIC: Buyer pays USD
        UPDATE profiles SET balance = balance - v_fill_total WHERE id = p_user_id;
        v_user_balance := v_user_balance - v_fill_total;
        
        -- ATOMIC: Buyer gets tokens
        INSERT INTO holdings (user_id, token_id, amount, buy_price)
        VALUES (p_user_id, p_token_id, v_fill_amount, v_fill_price)
        ON CONFLICT (user_id, token_id) DO UPDATE SET 
          amount = holdings.amount + v_fill_amount,
          buy_price = (holdings.amount * holdings.buy_price + v_fill_amount * v_fill_price) / (holdings.amount + v_fill_amount);
        
        -- ATOMIC: Update token price AND H/L tracking
        UPDATE tokens SET 
          current_price = v_fill_price,
          market_cap = v_fill_price * total_supply,
          volume_24h = COALESCE(volume_24h, 0) + v_fill_total,
          high_24h = GREATEST(COALESCE(high_24h, v_fill_price), v_fill_price),
          low_24h = LEAST(COALESCE(NULLIF(low_24h, 0), v_fill_price), v_fill_price)
        WHERE id = p_token_id;
        
        v_remaining := v_remaining - v_fill_amount;
        v_matched_amount := v_matched_amount + v_fill_amount;
        v_total_cost := v_total_cost + v_fill_total;
        v_exec_price := v_fill_price;
        v_trade_count := v_trade_count + 1;
      END;
    END LOOP;
  ELSE
    -- Match against buy orders (highest price first)
    FOR v_match_order IN 
      SELECT * FROM orders 
      WHERE token_id = p_token_id 
        AND side = 'buy' 
        AND status IN ('open', 'partial')
        AND (p_order_type = 'market' OR price >= p_price)
      ORDER BY price DESC, created_at ASC
      FOR UPDATE SKIP LOCKED
    LOOP
      EXIT WHEN v_remaining <= 0.00000001;
      
      DECLARE
        v_match_remaining NUMERIC;
        v_fill_amount NUMERIC;
        v_fill_price NUMERIC;
        v_fill_total NUMERIC;
      BEGIN
        v_match_remaining := v_match_order.amount - COALESCE(v_match_order.filled_amount, 0);
        IF v_match_remaining <= 0.00000001 THEN CONTINUE; END IF;
        
        v_fill_amount := LEAST(v_remaining, v_match_remaining);
        v_fill_price := v_match_order.price;
        v_fill_total := v_fill_amount * v_fill_price;
        
        -- SLIPPAGE PROTECTION
        v_price_move_percent := ABS(v_fill_price - v_original_price) / NULLIF(v_original_price, 0) * 100;
        IF v_price_move_percent > 10 THEN
          EXIT;
        END IF;
        
        -- Check seller has enough tokens
        IF v_fill_amount > v_user_holding THEN
          v_fill_amount := v_user_holding;
          v_fill_total := v_fill_amount * v_fill_price;
          IF v_fill_amount < 0.00000001 THEN EXIT; END IF;
        END IF;
        
        -- ATOMIC: Insert trade
        INSERT INTO trades (token_id, buyer_id, seller_id, price, amount, total)
        VALUES (p_token_id, v_match_order.user_id, p_user_id, v_fill_price, v_fill_amount, v_fill_total);
        
        -- ATOMIC: Update buyer order
        UPDATE orders SET 
          filled_amount = COALESCE(filled_amount, 0) + v_fill_amount,
          status = CASE WHEN COALESCE(filled_amount, 0) + v_fill_amount >= amount - 0.00000001 THEN 'filled' ELSE 'partial' END
        WHERE id = v_match_order.id;
        
        -- ATOMIC: Seller gets USD
        UPDATE profiles SET balance = balance + v_fill_total WHERE id = p_user_id;
        
        -- ATOMIC: Seller loses tokens
        UPDATE holdings SET amount = amount - v_fill_amount 
        WHERE user_id = p_user_id AND token_id = p_token_id;
        v_user_holding := v_user_holding - v_fill_amount;
        
        -- Delete holding if empty
        DELETE FROM holdings WHERE user_id = p_user_id AND token_id = p_token_id AND amount < 0.00000001;
        
        -- ATOMIC: Buyer gets tokens
        IF v_match_order.is_bot THEN
          UPDATE market_maker_bots SET token_balance = token_balance + v_fill_amount
          WHERE token_id = p_token_id AND id = (SELECT id FROM market_maker_bots WHERE token_id = p_token_id LIMIT 1);
        ELSE
          INSERT INTO holdings (user_id, token_id, amount, buy_price)
          VALUES (v_match_order.user_id, p_token_id, v_fill_amount, v_fill_price)
          ON CONFLICT (user_id, token_id) DO UPDATE SET 
            amount = holdings.amount + v_fill_amount,
            buy_price = (holdings.amount * holdings.buy_price + v_fill_amount * v_fill_price) / (holdings.amount + v_fill_amount);
        END IF;
        
        -- ATOMIC: Update token price AND H/L tracking
        UPDATE tokens SET 
          current_price = v_fill_price,
          market_cap = v_fill_price * total_supply,
          volume_24h = COALESCE(volume_24h, 0) + v_fill_total,
          high_24h = GREATEST(COALESCE(high_24h, v_fill_price), v_fill_price),
          low_24h = LEAST(COALESCE(NULLIF(low_24h, 0), v_fill_price), v_fill_price)
        WHERE id = p_token_id;
        
        v_remaining := v_remaining - v_fill_amount;
        v_matched_amount := v_matched_amount + v_fill_amount;
        v_total_cost := v_total_cost + v_fill_total;
        v_exec_price := v_fill_price;
        v_trade_count := v_trade_count + 1;
      END;
    END LOOP;
  END IF;
  
  -- If there's remaining amount and it's a limit order, place it in orderbook
  IF v_remaining > 0.00000001 AND p_order_type = 'limit' THEN
    INSERT INTO orders (id, user_id, token_id, side, order_type, price, amount, filled_amount, status)
    VALUES (p_order_id, p_user_id, p_token_id, p_side, p_order_type, p_price, p_amount, v_matched_amount, 
            CASE WHEN v_matched_amount > 0 THEN 'partial' ELSE 'open' END);
  ELSIF v_matched_amount > 0 THEN
    -- Market order fully executed, create filled record
    INSERT INTO orders (id, user_id, token_id, side, order_type, price, amount, filled_amount, status)
    VALUES (p_order_id, p_user_id, p_token_id, p_side, p_order_type, v_exec_price, v_matched_amount, v_matched_amount, 'filled');
  END IF;
  
  RETURN jsonb_build_object(
    'success', true,
    'matched_amount', v_matched_amount,
    'remaining_amount', v_remaining,
    'total_cost', v_total_cost,
    'exec_price', v_exec_price,
    'trade_count', v_trade_count
  );
END;
$function$;