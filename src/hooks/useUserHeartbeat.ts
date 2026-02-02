import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

const HEARTBEAT_INTERVAL = 30000; // 30 seconds

/**
 * Hook to track user activity by sending heartbeat updates to the database.
 * This allows the system to know which users are currently online/active.
 */
export const useUserHeartbeat = () => {
  const intervalRef = useRef<number | null>(null);
  const lastHeartbeatRef = useRef<number>(0);

  useEffect(() => {
    const sendHeartbeat = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        // Debounce: Don't send if last heartbeat was less than 25 seconds ago
        const now = Date.now();
        if (now - lastHeartbeatRef.current < 25000) return;
        lastHeartbeatRef.current = now;

        await supabase
          .from('profiles')
          .update({ last_active_at: new Date().toISOString() })
          .eq('id', user.id);
      } catch (error) {
        // Silent fail - don't log to avoid console spam
      }
    };

    // Send initial heartbeat
    sendHeartbeat();

    // Set up interval
    intervalRef.current = window.setInterval(sendHeartbeat, HEARTBEAT_INTERVAL);

    // Also send heartbeat on user activity (throttled)
    const handleActivity = () => {
      const now = Date.now();
      if (now - lastHeartbeatRef.current > 10000) {
        sendHeartbeat();
      }
    };

    // Listen to common user interactions
    window.addEventListener('click', handleActivity);
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('scroll', handleActivity);
    window.addEventListener('touchstart', handleActivity);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      window.removeEventListener('click', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('scroll', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
    };
  }, []);
};
