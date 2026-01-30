/**
 * Tick Size Configuration
 * 
 * Enforces price increments to maintain a clean orderbook.
 * All prices must be multiples of the tick size.
 */

// Tick size: 0.0010 (4 decimal places, last digit always 0)
export const TICK_SIZE = 0.0010;
export const PRICE_DECIMALS = 4;

/**
 * Round a price to the nearest tick size
 * e.g., 10.9067 → 10.9070, 10.9063 → 10.9060
 */
export function roundToTick(price: number): number {
  if (price <= 0) return 0;
  return Math.round(price / TICK_SIZE) * TICK_SIZE;
}

/**
 * Round price down to nearest tick (for buy orders - more conservative)
 */
export function floorToTick(price: number): number {
  if (price <= 0) return 0;
  return Math.floor(price / TICK_SIZE) * TICK_SIZE;
}

/**
 * Round price up to nearest tick (for sell orders - more conservative)
 */
export function ceilToTick(price: number): number {
  if (price <= 0) return 0;
  return Math.ceil(price / TICK_SIZE) * TICK_SIZE;
}

/**
 * Check if a price is valid (on a tick boundary)
 */
export function isValidTickPrice(price: number): boolean {
  if (price <= 0) return false;
  const remainder = price % TICK_SIZE;
  // Allow for floating point precision issues
  return remainder < 0.0000001 || remainder > TICK_SIZE - 0.0000001;
}

/**
 * Format price for display with consistent tick-aligned decimals
 * Always shows 4 decimal places ending in 0
 */
export function formatTickPrice(price: number): string {
  const tickedPrice = roundToTick(price);
  return tickedPrice.toFixed(PRICE_DECIMALS);
}

/**
 * Get the next tick up
 */
export function nextTickUp(price: number): number {
  return roundToTick(price) + TICK_SIZE;
}

/**
 * Get the next tick down
 */
export function nextTickDown(price: number): number {
  return roundToTick(price) - TICK_SIZE;
}
