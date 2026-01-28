/**
 * Flash Crash Prevention & Order Validation Module
 * 
 * Implements:
 * 1. Price Band Validation - Reject orders >10% from market price
 * 2. Best Execution Rule - Execute at best available price
 * 3. Maximum Slippage Control - Limit market order impact to 5%
 */

// ============== PRICE SAFETY CONFIGURATION ==============
// IMPORTANT: Keep these values in sync with supabase/functions/trading-engine/index.ts
export const PRICE_SAFETY_CONFIG = {
  // Price band deviation limit (10% from last traded price)
  // Orders beyond this range are rejected to prevent flash crashes
  MAX_PRICE_DEVIATION: 0.10,
  
  // Maximum slippage for market orders (5%)
  // Single order cannot move price more than this amount
  MAX_MARKET_SLIPPAGE: 0.05,
  
  // Minimum price (prevent $0 or near-zero orders)
  MIN_PRICE: 0.00000001,
  
  // Warning threshold before rejection (8%)
  // Shows warning to user but still allows order
  WARNING_THRESHOLD: 0.08,
  
  // Gap threshold (2%) - used for order book density monitoring
  GAP_THRESHOLD: 0.02,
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

  // For BUY orders: price significantly BELOW market is the problem (flash crash)
  // For SELL orders: price significantly BELOW market is the problem (flash crash)
  // Both can cause flash crashes if too far below market
  
  if (absDeviation > PRICE_SAFETY_CONFIG.MAX_PRICE_DEVIATION) {
    const direction = deviation > 0 ? 'above' : 'below';
    const percentDeviation = (absDeviation * 100).toFixed(1);
    
    return {
      isValid: false,
      error: `Order price too far from market price (${percentDeviation}% ${direction}). Maximum allowed deviation is ${PRICE_SAFETY_CONFIG.MAX_PRICE_DEVIATION * 100}%`,
      deviation: absDeviation,
      suggestedPrice: side === 'buy' 
        ? marketPrice * (1 - PRICE_SAFETY_CONFIG.MAX_PRICE_DEVIATION * 0.5)
        : marketPrice * (1 + PRICE_SAFETY_CONFIG.MAX_PRICE_DEVIATION * 0.5),
    };
  }

  if (absDeviation > PRICE_SAFETY_CONFIG.WARNING_THRESHOLD) {
    const direction = deviation > 0 ? 'above' : 'below';
    return {
      isValid: true,
      warning: `Order price is ${(absDeviation * 100).toFixed(1)}% ${direction} market price`,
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
