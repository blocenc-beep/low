import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

// EXTREME COST OPTIMIZATION: 
// All recurring edge function calls removed from client-side
// Server-side pg_cron handles all background tasks
// This reduces edge function calls from ~73/min to ~4/min

export const useTrading = () => {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    // ONE-TIME initialization only - no recurring intervals
    // All background tasks run server-side via pg_cron
    supabase.functions.invoke('init-trading').catch(console.error);
    
    // NO MORE CLIENT-SIDE INTERVALS
    // Server-side pg_cron handles:
    // - ai-traders: every 2 minutes (cron)
    // - trading-engine: every 2 minutes (cron)
    // - candle-generator: every 3 minutes (cron)
    // - cleanup-orders: every 5 minutes (cron)
    // - chat-archive: hourly (cron)

    return () => {
      // No cleanup needed - no intervals
    };
  }, []);
};
