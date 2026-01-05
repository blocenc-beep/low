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

    // Fast trading intervals for real-time orderbook activity
    const aiTradersInterval = setInterval(() => {
      supabase.functions.invoke('ai-traders').catch(console.error);
    }, 8000);

    const tradingEngineInterval = setInterval(() => {
      supabase.functions.invoke('trading-engine').catch(console.error);
    }, 5000);

    const candleGeneratorInterval = setInterval(() => {
      supabase.functions.invoke('candle-generator').catch(console.error);
    }, 10000);

    const cleanupOrdersInterval = setInterval(() => {
      supabase.functions.invoke('cleanup-orders').catch(console.error);
    }, 30000);

    const launchPoolInterval = setInterval(() => {
      supabase.functions.invoke('launch-pool').catch(console.error);
    }, 10000);

    return () => {
      clearInterval(aiTradersInterval);
      clearInterval(tradingEngineInterval);
      clearInterval(candleGeneratorInterval);
      clearInterval(cleanupOrdersInterval);
      clearInterval(launchPoolInterval);
    };
  }, []);
};