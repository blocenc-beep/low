import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

// FASTER MATCHING: 15 second tick for quicker order execution
const TICK_MS = 15_000;

export const useTrading = () => {
  const initialized = useRef(false);
  const tickInFlight = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const runTick = async () => {
      if (tickInFlight.current) return;
      if (document.visibilityState === "hidden") return;

      tickInFlight.current = true;
      try {
        await supabase.functions.invoke("init-trading");
      } catch (err) {
        console.error("[Trading Tick] init-trading failed:", err);
      } finally {
        tickInFlight.current = false;
      }
    };

    // First tick immediately
    runTick();

    // Keep the simulation alive while the app is open
    const interval = window.setInterval(runTick, TICK_MS);

    // Pause heavy UI subscriptions when tab is hidden
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        window.dispatchEvent(new Event("pause-subscriptions"));
        return;
      }

      window.dispatchEvent(new Event("resume-subscriptions"));
      runTick();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);
};
