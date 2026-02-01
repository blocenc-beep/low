import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface AtomicTradeParams {
  tokenId: string;
  userId: string;
  side: "buy" | "sell";
  orderType: "market" | "limit";
  price: number;
  amount: number;
  tokenSymbol: string;
}

interface AtomicTradeResult {
  success: boolean;
  matchedAmount?: number;
  remainingAmount?: number;
  totalCost?: number;
  execPrice?: number;
  tradeCount?: number;
  error?: string;
}

/**
 * Hook for executing trades using the atomic_match_order database function.
 * This ensures race-condition-free order matching with proper slippage protection.
 */
export const useAtomicTrade = () => {
  const [isLoading, setIsLoading] = useState(false);

  const executeTrade = useCallback(async ({
    tokenId,
    userId,
    side,
    orderType,
    price,
    amount,
    tokenSymbol,
  }: AtomicTradeParams): Promise<AtomicTradeResult> => {
    setIsLoading(true);

    try {
      // Call the atomic matching function
      const { data, error } = await supabase.rpc("atomic_match_order", {
        p_token_id: tokenId,
        p_user_id: userId,
        p_side: side,
        p_price: price,
        p_amount: amount,
        p_order_type: orderType,
      });

      if (error) {
        console.error("[AtomicTrade] RPC error:", error);
        toast.error(error.message || "Trade failed");
        return { success: false, error: error.message };
      }

      // Parse result from JSONB
      const result = data as {
        success: boolean;
        matched_amount?: number;
        remaining_amount?: number;
        total_cost?: number;
        exec_price?: number;
        trade_count?: number;
        error?: string;
        order_id?: number;
      };

      if (!result.success) {
        toast.error(result.error || "Trade failed");
        return { success: false, error: result.error };
      }

      // Show success message
      const matchedAmount = result.matched_amount || 0;
      const execPrice = result.exec_price || price;
      const totalCost = result.total_cost || 0;
      const tradeCount = result.trade_count || 0;

      if (orderType === "market") {
        if (matchedAmount > 0) {
          toast.success(
            `${side === "buy" ? "Bought" : "Sold"} ${matchedAmount.toFixed(4)} ${tokenSymbol} @ $${execPrice.toFixed(8)}`
          );
        } else {
          toast.warning("No orders available to match");
        }
      } else {
        // Limit order
        if (matchedAmount > 0 && result.remaining_amount && result.remaining_amount > 0.00000001) {
          toast.success(
            `Partially filled ${matchedAmount.toFixed(4)} ${tokenSymbol}, remaining ${result.remaining_amount.toFixed(4)} placed in orderbook`
          );
        } else if (matchedAmount > 0) {
          toast.success(
            `${side === "buy" ? "Bought" : "Sold"} ${matchedAmount.toFixed(4)} ${tokenSymbol} @ $${execPrice.toFixed(8)}`
          );
        } else {
          toast.success(`Limit ${side} order placed @ $${price.toFixed(8)}`);
        }
      }

      // Dispatch trade-completed event for UI refresh
      window.dispatchEvent(
        new CustomEvent("trade-completed", {
          detail: { userId, tokenId },
        })
      );

      return {
        success: true,
        matchedAmount,
        remainingAmount: result.remaining_amount,
        totalCost,
        execPrice,
        tradeCount,
      };
    } catch (err) {
      console.error("[AtomicTrade] Exception:", err);
      const errorMessage = err instanceof Error ? err.message : "Trade failed";
      toast.error(errorMessage);
      return { success: false, error: errorMessage };
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { executeTrade, isLoading };
};
