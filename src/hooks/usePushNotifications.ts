import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

// VAPID public key — must match the one in send-push-notification edge function
const VAPID_PUBLIC_KEY = 'BNuxOyGaZytgesQELSiNciFSeM79YO8d-EGwZP0S0Z2dOEnfocf-XQHKDE1FVX68kt-LSEqriYbfngi3dVMt28k';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export type PushPermission = 'default' | 'granted' | 'denied' | 'unsupported';

interface UsePushNotificationsReturn {
  isSupported: boolean;
  isSubscribed: boolean;
  permission: PushPermission;
  isLoading: boolean;
  subscribe: () => Promise<boolean>;
  unsubscribe: () => Promise<boolean>;
  checkSubscription: () => Promise<void>;
}

export function usePushNotifications(): UsePushNotificationsReturn {
  const { user } = useAuth();
  const [isSupported, setIsSupported] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [permission, setPermission] = useState<PushPermission>('default');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    setIsSupported(supported);
    if (supported) {
      setPermission(Notification.permission as PushPermission);
    } else {
      setPermission('unsupported');
    }
  }, []);

  const checkSubscription = useCallback(async () => {
    if (!isSupported || !user?.id) return;
    try {
      const registration = await navigator.serviceWorker.getRegistration('/sw.js');
      if (!registration) { setIsSubscribed(false); return; }
      const subscription = await (registration as any).pushManager.getSubscription();
      if (!subscription) { setIsSubscribed(false); return; }

      const { data } = await supabase
        .from('push_subscriptions')
        .select('id')
        .eq('user_id', user.id)
        .eq('endpoint', subscription.endpoint)
        .maybeSingle();
      setIsSubscribed(!!data);
    } catch (err) {
      console.error('Error checking subscription:', err);
      setIsSubscribed(false);
    }
  }, [isSupported, user?.id]);

  useEffect(() => {
    if (user?.id && isSupported) { checkSubscription(); }
  }, [user?.id, isSupported, checkSubscription]);

  const subscribe = useCallback(async (): Promise<boolean> => {
    if (!isSupported || !user?.id) {
      console.error('Push not supported or user not logged in');
      return false;
    }

    setIsLoading(true);
    try {
      // 1. Request permission
      const perm = await Notification.requestPermission();
      setPermission(perm as PushPermission);
      if (perm !== 'granted') {
        console.warn('Push permission not granted:', perm);
        return false;
      }

      // 2. Register service worker
      let registration = await navigator.serviceWorker.getRegistration('/sw.js');
      if (!registration) {
        registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      }

      // 3. Wait for SW to be fully active
      await navigator.serviceWorker.ready;

      // 4. Get or create push subscription — force re-subscribe if key changed
      let subscription = await (registration as any).pushManager.getSubscription();
      if (subscription) {
        // Unsubscribe old subscription to force new one with current VAPID key
        try {
          await subscription.unsubscribe();
        } catch (_) { /* ignore */ }
        subscription = null;
      }
      subscription = await (registration as any).pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });

      const subscriptionJson = subscription.toJSON();
      const p256dh = subscriptionJson.keys?.p256dh || '';
      const auth = subscriptionJson.keys?.auth || '';

      if (!p256dh || !auth) {
        console.error('Missing p256dh or auth keys from subscription');
        return false;
      }

      // 5. Register via backend edge function (handles upsert with service role)
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Sessão expirada. Faça login novamente.');
      }

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/register-push-subscription`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`,
            'apikey': import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({
            endpoint: subscription.endpoint,
            p256dh,
            auth,
            user_agent: navigator.userAgent,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Falha ao registar subscrição no servidor.');
      }

      console.log(`✅ Push subscription ${result.action} via backend`);
      
      // Verify persistence in backend before confirming
      await checkSubscription();
      if (!isSubscribed) {
        // Double-check: re-read from DB
        const { data } = await supabase
          .from('push_subscriptions')
          .select('id')
          .eq('user_id', user.id)
          .eq('endpoint', subscription.endpoint)
          .maybeSingle();
        setIsSubscribed(!!data);
        if (!data) {
          throw new Error('Subscrição não foi persistida no servidor. Tente novamente.');
        }
      }
      return true;
    } catch (err: any) {
      console.error('Error subscribing to push:', err?.message || err);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [isSupported, user?.id]);

  const unsubscribe = useCallback(async (): Promise<boolean> => {
    if (!isSupported || !user?.id) return false;

    setIsLoading(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration('/sw.js');
      if (registration) {
        const subscription = await (registration as any).pushManager.getSubscription();
        if (subscription) {
          await supabase
            .from('push_subscriptions')
            .delete()
            .eq('user_id', user.id)
            .eq('endpoint', subscription.endpoint);
          await subscription.unsubscribe();
        }
      }
      setIsSubscribed(false);
      return true;
    } catch (err: any) {
      console.error('Error unsubscribing from push:', err);
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [isSupported, user?.id]);

  return {
    isSupported, isSubscribed, permission, isLoading,
    subscribe, unsubscribe, checkSubscription,
  };
}
