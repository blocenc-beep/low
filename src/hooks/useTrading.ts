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

    // Set up intervals for continuous trading with cost optimization
    const candleInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('candle-generator');
      } catch (error) {
        console.error('Error generating candles:', error);
      }
    }, 8000); // Every 8 seconds (optimized)

    const tradersInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('ai-traders');
      } catch (error) {
        console.error('Error running AI traders:', error);
      }
    }, 8000); // Every 8 seconds (batch trades)

    const engineInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('trading-engine');
      } catch (error) {
        console.error('Error running trading engine:', error);
      }
    }, 5000); // Every 5 seconds (optimized)

    const cleanupInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('cleanup-orders');
      } catch (error) {
        console.error('Error cleaning up orders:', error);
      }
    }, 300000); // Every 5 minutes

    // Reset 24h volume every 24 hours
    const volumeResetInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('reset-24h-volume');
      } catch (error) {
        console.error('Error resetting 24h volume:', error);
      }
    }, 86400000); // Every 24 hours

    // Launch pool processing every 10 seconds
    const launchPoolInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('launch-pool');
      } catch (error) {
        console.error('Error processing launch pool:', error);
      }
    }, 10000); // Every 10 seconds

    return () => {
      clearInterval(candleInterval);
      clearInterval(tradersInterval);
      clearInterval(engineInterval);
      clearInterval(cleanupInterval);
      clearInterval(volumeResetInterval);
      clearInterval(launchPoolInterval);
    };
  }, []);
};
