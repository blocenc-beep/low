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

    // IMMORTAL CANDLE SYSTEM: 12-second heartbeat to ensure candles never freeze
    const candleInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('candle-generator');
      } catch (error) {
        console.error('Error generating candles:', error);
      }
    }, 12000); // Every 12 seconds (immortal candle heartbeat)

    // AI bots with adaptive personalities - every 10 seconds
    const tradersInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('ai-traders');
      } catch (error) {
        console.error('Error running AI traders:', error);
      }
    }, 10000); // Every 10 seconds (250 bots with personalities)

    // Trading engine matches orders - every 6 seconds for responsive fills
    const engineInterval = setInterval(async () => {
      try {
        await supabase.functions.invoke('trading-engine');
      } catch (error) {
        console.error('Error running trading engine:', error);
      }
    }, 6000); // Every 6 seconds (optimized matching)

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

    return () => {
      clearInterval(candleInterval);
      clearInterval(tradersInterval);
      clearInterval(engineInterval);
      clearInterval(cleanupInterval);
      clearInterval(volumeResetInterval);
    };
  }, []);
};
