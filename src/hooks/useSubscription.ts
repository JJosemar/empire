import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

interface SubscriptionPlan {
  id: string;
  name: string;
  description: string | null;
  price: number;
  duration_days: number;
  features: string[];
  payment_entity: string | null;
  payment_reference: string | null;
}

interface UserSubscription {
  id: string;
  user_id: string;
  plan_id: string | null;
  status: 'pending' | 'active' | 'expired' | 'cancelled';
  starts_at: string | null;
  expires_at: string | null;
  payment_proof_url: string | null;
  admin_notes: string | null;
  created_at: string;
  plan?: SubscriptionPlan;
}

export function useSubscription() {
  const { user } = useAuthContext();
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasActivePlan, setHasActivePlan] = useState<boolean | null>(null);
  const [daysRemaining, setDaysRemaining] = useState<number | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const loadSubscriptionData = useCallback(async (userId: string, skipForAdmin: boolean) => {
    if (skipForAdmin) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      // Load available plans
      const { data: plansData, error: plansError } = await supabase
        .from('subscription_plans')
        .select('*')
        .eq('active', true)
        .order('price', { ascending: true });

      if (plansError) throw plansError;
      
      // Parse features from JSONB
      const parsedPlans = (plansData || []).map(plan => ({
        ...plan,
        features: Array.isArray(plan.features) ? plan.features : []
      })) as SubscriptionPlan[];
      
      setPlans(parsedPlans);

      // Load user's active subscription
      const { data: subData, error: subError } = await supabase
        .from('user_subscriptions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (subError) throw subError;

      if (subData) {
        // Check if subscription is active and not expired
        const isActive = subData.status === 'active' && 
          subData.expires_at !== null && 
          new Date(subData.expires_at) > new Date();
        
        setHasActivePlan(isActive);
        
        if (isActive && subData.expires_at) {
          const now = new Date();
          const expiry = new Date(subData.expires_at);
          const days = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          setDaysRemaining(days);
        } else {
          setDaysRemaining(null);
        }

        // Get plan details if available
        if (subData.plan_id) {
          const plan = parsedPlans.find(p => p.id === subData.plan_id);
          setSubscription({ ...subData, plan } as UserSubscription);
        } else {
          setSubscription(subData as UserSubscription);
        }
      } else {
        setSubscription(null);
        setHasActivePlan(false);
        setDaysRemaining(null);
      }
    } catch (error) {
      console.error('Error loading subscription data:', error);
      setHasActivePlan(false);
    } finally {
      setLoading(false);
    }
  }, []);

  // Main effect - check admin status and load data
  useEffect(() => {
    if (!user) {
      setLoading(false);
      setHasActivePlan(null);
      setIsAdmin(false);
      return;
    }

    const initializeSubscription = async () => {
      // Check admin status first
      try {
        const { data: isAdminResult, error } = await supabase.rpc('has_role', {
          _user_id: user.id,
          _role: 'admin'
        });

        if (!error && isAdminResult === true) {
          // Admins have full access - no plan needed
          setIsAdmin(true);
          setHasActivePlan(true);
          setDaysRemaining(null);
          setLoading(false);
          return;
        }
      } catch (err) {
        console.error('Error checking admin role:', err);
      }

      // Not an admin - load subscription data
      setIsAdmin(false);
      await loadSubscriptionData(user.id, false);
    };

    initializeSubscription();
  }, [user, loadSubscriptionData]);

  // Real-time subscription for updates (only for non-admins)
  useEffect(() => {
    if (!user || isAdmin) return;

    const channel = supabase
      .channel('user-subscription-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_subscriptions',
          filter: `user_id=eq.${user.id}`
        },
        () => {
          loadSubscriptionData(user.id, false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, isAdmin, loadSubscriptionData]);

  const createSubscription = async (planId: string, paymentProofUrl: string) => {
    if (!user) return { success: false, error: 'User not authenticated' };

    try {
      const { data, error } = await supabase
        .from('user_subscriptions')
        .insert({
          user_id: user.id,
          plan_id: planId,
          status: 'pending',
          payment_proof_url: paymentProofUrl,
        })
        .select()
        .single();

      if (error) throw error;

      await loadSubscriptionData(user.id, false);
      return { success: true, data };
    } catch (error: any) {
      console.error('Error creating subscription:', error);
      return { success: false, error: error.message };
    }
  };

  const refetch = useCallback(() => {
    if (user && !isAdmin) {
      loadSubscriptionData(user.id, false);
    }
  }, [user, isAdmin, loadSubscriptionData]);

  return {
    subscription,
    plans,
    loading,
    hasActivePlan,
    daysRemaining,
    isAdmin,
    createSubscription,
    refetch,
  };
}
