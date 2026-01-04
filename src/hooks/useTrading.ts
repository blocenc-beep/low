import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

// Trading system now runs server-side via pg_cron jobs
// This hook only initializes once - no client-side intervals to save bandwidth
export const useTrading = () => {
  const initialized = useRef(false);
  
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    
    // One-time initialization only
    supabase.functions.invoke('init-trading').catch(err => {
      console.error('Error initializing trading:', err);
    });
  }, []);
};
