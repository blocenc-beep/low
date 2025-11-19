import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export const useTrading = () => {
  useEffect(() => {
    // Initialize trading system
    const initTrading = async () => {
      try {
        await supabase.functions.invoke('init-trading');
      } catch (error) {
        console.error('Error initializing trading:', error);
      }
    };

    initTrading();

    // Set up intervals for continuous trading
    const candleInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('candle-generator');
      } catch (error) {
        console.error('Error generating candles:', error);
      }
    }, 5000); // Every 5 seconds

    const tradersInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('ai-traders');
      } catch (error) {
        console.error('Error running AI traders:', error);
      }
    }, 10000); // Every 10 seconds

    const engineInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('trading-engine');
      } catch (error) {
        console.error('Error running trading engine:', error);
      }
    }, 3000); // Every 3 seconds

    return () => {
      clearInterval(candleInterval);
      clearInterval(tradersInterval);
      clearInterval(engineInterval);
    };
  }, []);
};
