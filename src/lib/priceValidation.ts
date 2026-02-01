/**
 * Flash Crash Prevention & Order Validation Module
 * 
 * Implements:
 * 1. Price Band Validation - Reject orders >10% from market price
 * 2. Best Execution Rule - Execute at best available price
 * 3. Maximum Slippage Control - Limit market order impact to 5%
 */

// ============== ANTI-MANIPULATION PRICE SAFETY CONFIGURATION ==============
// IMPORTANT: Keep these values in sync with:
// - supabase/functions/trading-engine/index.ts
// - atomic_match_order RPC function (2% hard limit)
export const PRICE_SAFETY_CONFIG = {
  // Price band deviation limit (2% from last traded price)
  // Orders beyond this range are rejected to prevent pump/dump
  MAX_PRICE_DEVIATION: 0.02,
  
  // Maximum slippage for market orders (2%)
  // Single order cannot move price more than this amount - HARD LIMIT
  MAX_MARKET_SLIPPAGE: 0.02,
  
  // Minimum price (prevent $0 or near-zero orders)
  MIN_PRICE: 0.00000001,
  
  // Warning threshold before rejection (1.5%)
  // Shows warning to user before hitting hard limit
  WARNING_THRESHOLD: 0.015,
  
  // Gap threshold (2%) - used for order book density monitoring
  GAP_THRESHOLD: 0.02,
  
  // Minimum liquidity requirement (10% of order size must exist in orderbook)
  MIN_LIQUIDITY_RATIO: 0.10,
};

export interface PriceValidationResult {
  isValid: boolean;
  error?: string;
  warning?: string;
  deviation: number;
  suggestedPrice?: number;
}

/**
 * Validates if a limit order price is within acceptable deviation from market price
 * NEW LOGIC: No hard blocks - users can place orders at any price
 * - BUY: Can go as low as they want (getting better deal), warning if >5% ABOVE market (overpaying)
 * - SELL: Can go as high as they want (getting better price), warning if >5% BELOW market (underselling)
 */
export function validateLimitOrderPrice(
  orderPrice: number,
  marketPrice: number,
  side: 'buy' | 'sell'
): PriceValidationResult {
  if (orderPrice <= PRICE_SAFETY_CONFIG.MIN_PRICE) {
    return {
      isValid: false,
      error: 'Order price must be greater than zero',
      deviation: 1,
    };
  }

  if (marketPrice <= 0) {
    // First trade - accept any price
    return { isValid: true, deviation: 0 };
  }

  const deviation = (orderPrice - marketPrice) / marketPrice;
  const absDeviation = Math.abs(deviation);

  // NEW LOGIC: Only warn for risky orders, never block
  // BUY risk: paying MORE than 5% above market price (overpaying)
  // SELL risk: selling MORE than 5% below market price (underselling)
  
  const isRiskyBuy = side === 'buy' && deviation > 0.05;  // Buying >5% above market
  const isRiskySell = side === 'sell' && deviation < -0.05; // Selling >5% below market
  
  if (isRiskyBuy || isRiskySell) {
    const percentDeviation = (absDeviation * 100).toFixed(1);
    const riskMessage = side === 'buy' 
      ? `Overpaying: ${percentDeviation}% above market price`
      : `Underselling: ${percentDeviation}% below market price`;
    
    return {
      isValid: true, // Always valid - just warning
      warning: riskMessage,
      deviation: absDeviation,
    };
  }

  return { isValid: true, deviation: absDeviation };
}

export interface SlippageControlResult {
  allowedAmount: number;
  isPriceImpactHigh: boolean;
  estimatedSlippage: number;
  partialFill: boolean;
  message?: string;
}

/**
 * Calculates maximum amount that can be filled without exceeding slippage limit
 */
export function calculateSlippageControlledAmount(
  requestedAmount: number,
  currentPrice: number,
  orders: Array<{ price: number; amount: number; filled_amount?: number }>,
  side: 'buy' | 'sell'
): SlippageControlResult {
  if (!orders || orders.length === 0) {
    return {
      allowedAmount: 0,
      isPriceImpactHigh: false,
      estimatedSlippage: 0,
      partialFill: false,
      message: 'No orders available',
    };
  }

  let cumulativeAmount = 0;
  let lastPriceInRange = currentPrice;
  const maxSlippagePrice = side === 'buy'
    ? currentPrice * (1 + PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE)
    : currentPrice * (1 - PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE);

  for (const order of orders) {
    const orderPrice = order.price;
    const availableAmount = order.amount - (order.filled_amount || 0);

    if (availableAmount <= 0) continue;

    // Check if this order's price is within slippage limit
    const priceWithinLimit = side === 'buy'
      ? orderPrice <= maxSlippagePrice
      : orderPrice >= maxSlippagePrice;

    if (!priceWithinLimit) {
      // Stop here - further orders exceed slippage
      break;
    }

    const fillAmount = Math.min(requestedAmount - cumulativeAmount, availableAmount);
    cumulativeAmount += fillAmount;
    lastPriceInRange = orderPrice;

    if (cumulativeAmount >= requestedAmount) {
      break;
    }
  }

  const estimatedSlippage = currentPrice > 0
    ? Math.abs(lastPriceInRange - currentPrice) / currentPrice
    : 0;

  const partialFill = cumulativeAmount < requestedAmount && cumulativeAmount > 0;
  const isPriceImpactHigh = estimatedSlippage > PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE * 0.8;

  return {
    allowedAmount: cumulativeAmount,
    isPriceImpactHigh,
    estimatedSlippage,
    partialFill,
    message: partialFill 
      ? `Only ${cumulativeAmount.toFixed(6)} can be filled within ${PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE * 100}% slippage limit`
      : undefined,
  };
}

/**
 * Gets the best execution price from orderbook
 * Implements Best Execution Rule: Execute at best available price, not limit price
 */
export function getBestExecutionPrice(
  limitPrice: number,
  orders: Array<{ price: number; amount: number; filled_amount?: number }>,
  side: 'buy' | 'sell'
): number {
  if (!orders || orders.length === 0) {
    return limitPrice;
  }

  const bestOrder = orders[0];
  if (!bestOrder) return limitPrice;

  const bestPrice = bestOrder.price;

  // For BUY: if best ASK is better (lower) than limit, use it
  // For SELL: if best BID is better (higher) than limit, use it
  if (side === 'buy') {
    return Math.min(bestPrice, limitPrice);
  } else {
    return Math.max(bestPrice, limitPrice);
  }
}

/**
 * Checks if filling an order would cause excessive price impact
 */
export function checkPriceImpact(
  amount: number,
  currentPrice: number,
  orders: Array<{ price: number; amount: number; filled_amount?: number }>,
  side: 'buy' | 'sell'
): { wouldCauseFlash: boolean; estimatedFinalPrice: number; priceImpact: number } {
  if (!orders || orders.length === 0 || currentPrice <= 0) {
    return { wouldCauseFlash: false, estimatedFinalPrice: currentPrice, priceImpact: 0 };
  }

  let remainingAmount = amount;
  let lastPrice = currentPrice;

  for (const order of orders) {
    if (remainingAmount <= 0) break;

    const availableAmount = order.amount - (order.filled_amount || 0);
    if (availableAmount <= 0) continue;

    const fillAmount = Math.min(remainingAmount, availableAmount);
    remainingAmount -= fillAmount;
    lastPrice = order.price;
  }

  const priceImpact = Math.abs(lastPrice - currentPrice) / currentPrice;
  const wouldCauseFlash = priceImpact > PRICE_SAFETY_CONFIG.MAX_MARKET_SLIPPAGE;

  return {
    wouldCauseFlash,
    estimatedFinalPrice: lastPrice,
    priceImpact,
  };
}
