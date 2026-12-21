import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

interface ServerAccessState {
  is_admin: boolean;
  is_approved: boolean;
  has_active_plan: boolean;
  is_trial_active: boolean;
  trial_days_remaining: number;
  plan_days_remaining: number | null;
  has_access: boolean;
}

/**
 * Hook that periodically revalidates access status with the server (V11).
 * Use in sensitive components (admin pages, plan-gated features).
 */
export function useSecureAuth(intervalMs = 5 * 60 * 1000) {
  const { user } = useAuthContext();
  const [serverState, setServerState] = useState<ServerAccessState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setServerState(null);
      setLoading(false);
      return;
    }

    let mounted = true;

    const validate = async () => {
      try {
        const { data, error } = await supabase.rpc('get_user_access_status', {
          _user_id: user.id
        });
        if (!mounted) return;
        if (!error && data) {
          setServerState(data as unknown as ServerAccessState);
        }
      } catch {
        // Silently fail — keep last known state
      } finally {
        if (mounted) setLoading(false);
      }
    };

    validate();
    const interval = setInterval(validate, intervalMs);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [user?.id, intervalMs]);

  return { serverState, loading };
}
