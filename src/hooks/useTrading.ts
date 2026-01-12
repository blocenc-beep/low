import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

// Trading system runs with client-side intervals for fast real-time trading
export const useTrading = () => {
  const initialized = useRef(false);
  
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    
    // One-time initialization
    supabase.functions.invoke('init-trading').catch(err => {
      console.error('Error initializing trading:', err);
    });

    // Optimized intervals - reduced frequency for cost savings
    const aiTradersInterval = setInterval(() => {
      supabase.functions.invoke('ai-traders').catch(console.error);
    }, 15000); // 15 seconds (was 8)

    const tradingEngineInterval = setInterval(() => {
      supabase.functions.invoke('trading-engine').catch(console.error);
    }, 10000); // 10 seconds (was 5)

    const candleGeneratorInterval = setInterval(() => {
      supabase.functions.invoke('candle-generator').catch(console.error);
    }, 30000); // 30 seconds (was 10)

    const cleanupOrdersInterval = setInterval(() => {
      supabase.functions.invoke('cleanup-orders').catch(console.error);
    }, 60000); // 60 seconds (was 30)

    return () => {
      clearInterval(aiTradersInterval);
      clearInterval(tradingEngineInterval);
      clearInterval(candleGeneratorInterval);
      clearInterval(cleanupOrdersInterval);
    };
  }, []);
};