import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";


interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isApproved: boolean | null;
  hasActivePlan: boolean | null;
  planDaysRemaining: number | null;
  isAdmin: boolean;
  trialDaysRemaining: number | null;
  isTrialActive: boolean | null;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [isApproved, setIsApproved] = useState<boolean | null>(null);
  const [hasActivePlan, setHasActivePlan] = useState<boolean | null>(null);
  const [planDaysRemaining, setPlanDaysRemaining] = useState<number | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [trialDaysRemaining, setTrialDaysRemaining] = useState<number | null>(null);
  const [isTrialActive, setIsTrialActive] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!mounted) return;
        setSession(session);
        setUser(session?.user ?? null);
        
        if (!session?.user) {
          setIsApproved(null);
          setHasActivePlan(null);
          setPlanDaysRemaining(null);
          setIsAdmin(false);
          setTrialDaysRemaining(null);
          setIsTrialActive(null);
          setLoading(false);
        }
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      setSession(session);
      setUser(session?.user ?? null);
      
      if (!session?.user) {
        setIsApproved(null);
        setHasActivePlan(null);
        setPlanDaysRemaining(null);
        setIsAdmin(false);
        setTrialDaysRemaining(null);
        setIsTrialActive(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Use server-side RPC to calculate access status (V4 fix)
  useEffect(() => {
    let mounted = true;

    const loadAccessStatus = async () => {
      if (!user) return;

      try {
        const { data, error } = await supabase.rpc('get_user_access_status', {
          _user_id: user.id
        });

        if (!mounted) return;

        if (error || !data) {
          console.error('Error checking access status:', error);
          setIsApproved(false);
          setHasActivePlan(false);
          setIsAdmin(false);
          setTrialDaysRemaining(null);
          setIsTrialActive(null);
          setLoading(false);
          return;
        }

        // All access logic calculated on the server
        const accessData = data as Record<string, unknown>;
        setIsAdmin(accessData["is_admin"] as boolean);
        setIsApproved(accessData["is_approved"] as boolean);
        setHasActivePlan(accessData["has_active_plan"] as boolean);
        setIsTrialActive(accessData["is_trial_active"] as boolean);
        setTrialDaysRemaining(accessData["trial_days_remaining"] as number | null);
        setPlanDaysRemaining(accessData["plan_days_remaining"] as number | null);
      } catch (error) {
        console.error('Error checking access status:', error);
        if (mounted) {
          setIsApproved(false);
          setHasActivePlan(false);
          setIsAdmin(false);
          setTrialDaysRemaining(null);
          setIsTrialActive(null);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    if (user) {
      loadAccessStatus();
    }
  }, [user?.id]);

  // Real-time subscription updates
  useEffect(() => {
    if (!user || isAdmin) return;

    const channel = supabase
      .channel(`auth-subscription-updates:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_subscriptions',
          filter: `user_id=eq.${user.id}`
        },
        async (payload) => {
          // Validate payload belongs to this user (V10)
          const newData = payload.new as any;
          if (newData && newData.user_id !== user.id) {
            console.warn('Received payload for different user — ignored');
            return;
          }

          if (newData) {
            const isActive = newData.status === 'active' && 
              newData.expires_at && 
              new Date(newData.expires_at) > new Date();
            
            setHasActivePlan(isActive);

            if (isActive && newData.expires_at) {
              const now = new Date();
              const expiry = new Date(newData.expires_at);
              const days = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
              setPlanDaysRemaining(days);
            } else {
              setPlanDaysRemaining(null);
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, isAdmin]);

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setIsApproved(null);
    setHasActivePlan(null);
    setPlanDaysRemaining(null);
    setIsAdmin(false);
    setTrialDaysRemaining(null);
    setIsTrialActive(null);
  };


  return (
    <AuthContext.Provider value={{ 
      user, 
      session, 
      loading, 
      isApproved, 
      hasActivePlan, 
      planDaysRemaining,
      isAdmin,
      trialDaysRemaining,
      isTrialActive,
      signOut 
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuthContext must be used within an AuthProvider');
  }
  return context;
}
