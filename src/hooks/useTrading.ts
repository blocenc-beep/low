import { useEffect } from "react";

// Backend-scheduled tick architecture:
// Trading pipeline now runs via pg_cron every minute (server-side).
// This hook only handles visibility events for pausing/resuming realtime subscriptions.
// Zero per-user API ticks = massive network reduction.

export const useTrading = () => {
  useEffect(() => {
    // Pause heavy UI subscriptions when tab is hidden
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        window.dispatchEvent(new Event("pause-subscriptions"));
        return;
      }
      window.dispatchEvent(new Event("resume-subscriptions"));
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);
};
