import { invokeEmpire } from "@/lib/empire-invoke";
import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { useParams, useSearchParams } from "@/lib/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, Crown, Shield, Timer, Clock, Upload, Check, Lock, ShieldCheck, Zap } from "lucide-react";
import { getSecurityBadgeIcon } from "@/lib/securityBadgeIcons";
import { CountdownTimer } from "@/components/CountdownTimer";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { CheckoutTheme2 } from "@/components/checkout/CheckoutTheme2";
import { useBackRedirectTrap } from "@/hooks/useBackRedirectTrap";
import { ExitIntentDialog } from "@/components/checkout/ExitIntentDialog";
import { useExitIntentPopup, applyDiscount, type ExitPopupConfig } from "@/hooks/useExitIntentPopup";
import expressPaymentImgAsset from "@/assets/express-payment.webp.asset.json";
const expressPaymentImg = expressPaymentImgAsset.url;
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Resolve stored uploads into temporary URLs usable by the public checkout.
// This supports both public and private Supabase Storage buckets.
const resolveCheckoutMediaUrl = async (value: string | null | undefined): Promise<string> => {
  if (!value || typeof value !== "string") return "";
  try {
    const parsed = new URL(value);
    const storageMarker = "/storage/v1/object/";
    const markerIndex = parsed.pathname.indexOf(storageMarker);
    if (markerIndex < 0) return value;
    const objectPart = parsed.pathname.slice(markerIndex + storageMarker.length);
    const uploadsPrefix = ["public/", "sign/", "authenticated/"].find((prefix) => objectPart.startsWith(prefix + "uploads/"));
    if (!uploadsPrefix) return value;
    const objectPath = decodeURIComponent(objectPart.slice(uploadsPrefix.length + "uploads/".length));
    const { data, error } = await supabase.storage.from("uploads").createSignedUrl(objectPath, 3600);
    if (error || !data?.signedUrl) {
      console.warn("Could not create signed checkout media URL:", error?.message);
      return value;
    }
    return data.signedUrl;
  } catch (error) {
    console.warn("Invalid checkout media URL:", error);
    return value;
  }
};

const resolveCheckoutMedia = async (checkoutData: any) => {
  const [bannerUrl, productImageUrl, logoUrl] = await Promise.all([
    resolveCheckoutMediaUrl(checkoutData.banner_url),
    resolveCheckoutMediaUrl(checkoutData.product_image_url),
    resolveCheckoutMediaUrl(checkoutData.logo_url),
  ]);
  return {
    ...checkoutData,
    banner_url: bannerUrl || checkoutData.banner_url,
    product_image_url: productImageUrl || checkoutData.product_image_url,
    logo_url: logoUrl || checkoutData.logo_url,
  };
};

interface OrderBump {
  id: string;
  name: string;
  description: string;
  value: number;
  icon?: string;
  price_trigger_active?: boolean;
  anchor_price?: number | null;
}

interface Upsell {
  id: string;
  title: string;
  product_url: string;
  condition: string;
  delay_seconds: number;
  active: boolean;
}

interface BackRedirect {
  id: string;
  redirect_url: string;
  active: boolean;
}

const PublicCheckout = () => {
  const { checkoutId } = useParams();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  
  // ===== IMMEDIATE TRACKING CAPTURE (before any async work) =====
  const initialTrackingRef = useRef<Record<string, string | null> | null>(null);
  if (!initialTrackingRef.current) {
    const urlParams = new URLSearchParams(window.location.search);
    const captured: Record<string, string | null> = {};
    const trackingKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'src', 'sck', 'fbclid'];
    trackingKeys.forEach(k => { captured[k] = urlParams.get(k); });
    // Auto-detect Facebook traffic
    const hasFbclid = !!captured.fbclid;
    const referrer = document.referrer || '';
    const isFacebookReferrer = /facebook\.com|fb\.com/i.test(referrer);
    if (hasFbclid && !captured.utm_source) {
      captured.utm_source = 'fb';
      captured.utm_medium = captured.utm_medium || 'paid';
    } else if (!captured.utm_source && isFacebookReferrer) {
      captured.utm_source = 'fb';
      captured.utm_medium = captured.utm_medium || 'organic';
    }
    initialTrackingRef.current = captured;
    // Persist to sessionStorage
    try { sessionStorage.setItem('empire_tracking', JSON.stringify(captured)); } catch (_) {}
    console.log('📊 Immediate tracking capture:', captured);
  }

  // Check for AutoCheckout mode
  const isAutoCheckout = searchParams.get('auto') === 'true';
  const autoCheckoutTriggered = useRef(false);
  
  const [checkout, setCheckout] = useState<any>(null);
  const [currentOffer, setCurrentOffer] = useState<any>(null);
  const [orderBumps, setOrderBumps] = useState<OrderBump[]>([]);
  const [upsells, setUpsells] = useState<Upsell[]>([]);
  const [backRedirect, setBackRedirect] = useState<BackRedirect | null>(null);
  const [exitPopup, setExitPopup] = useState<ExitPopupConfig | null>(null);
  const [originalPrice, setOriginalPrice] = useState<number | null>(null);
  const [selectedBumps, setSelectedBumps] = useState<string[]>([]);
  const [showPayment, setShowPayment] = useState(false);
  const [loading, setLoading] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [buttonDelayRemaining, setButtonDelayRemaining] = useState(0);
  const [showEbookDownloadDialog, setShowEbookDownloadDialog] = useState(false);
  const [testimonials, setTestimonials] = useState<any[]>([]);
  const [purchaseNotifications, setPurchaseNotifications] = useState<any[]>([]);
  const [currentNotification, setCurrentNotification] = useState<any | null>(null);
  const [showNotification, setShowNotification] = useState(false);
  const [isNotificationExiting, setIsNotificationExiting] = useState(false);
  const [customerData, setCustomerData] = useState({
    name: "",
    email: "",
    phone: ""
  });
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'express' | 'reference' | null>(null);
  
  // Auto-select payment method
  useEffect(() => {
    if (checkout) {
      if (checkout.payment_method === 'express') {
        setSelectedPaymentMethod('express');
      } else if (checkout.payment_method === 'reference') {
        setSelectedPaymentMethod('reference');
      }
      // When 'both' methods are available, don't auto-select - let user choose
    }
  }, [checkout]);
  const [paymentData, setPaymentData] = useState({
    entity: "",
    reference: "",
    totalAmount: 0
  });
  const [canUpload, setCanUpload] = useState(false);
  const [pixels, setPixels] = useState<any[]>([]);
  const [isValidating, setIsValidating] = useState(false);
  const [hasTransparency, setHasTransparency] = useState<boolean | null>(null);
  const pixelsLoadedRef = useRef(false);
  const pixelsRef = useRef<any[]>([]);
  const timerIntervalRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const delayIntervalRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const productImageRef = useRef<HTMLImageElement>(null);

  // Detectar se a imagem tem transparência
  const checkImageTransparency = (img: HTMLImageElement) => {
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      
      canvas.width = Math.min(img.naturalWidth, 100);
      canvas.height = Math.min(img.naturalHeight, 100);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 255) return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    loadCheckout();
  }, [checkoutId, searchParams]);

  // BackRedirect (PC/Mobile): qualquer tentativa de "voltar" deve redirecionar.
  const backRedirectUrl = (() => {
    if (!backRedirect?.redirect_url) return null;
    const baseUrl = backRedirect.redirect_url.trim();
    const currentParams = window.location.search.replace("?", "");
    const separator = baseUrl.includes("?") ? "&" : "?";
    return currentParams ? `${baseUrl}${separator}${currentParams}` : baseUrl;
  })();

  // Se o popup de saída estiver activo, ele é prioritário — só aplicamos o BackRedirect "duro"
  // quando NÃO há popup. Caso contrário, o BackRedirect é executado pelo callback onDecline.
  const hasExitPopup = !!exitPopup;
  useBackRedirectTrap(hasExitPopup ? null : backRedirectUrl);

  // Pop-up de saída com desconto
  const exitPopupController = useExitIntentPopup({
    config: exitPopup,
    enabled: hasExitPopup && !showPayment,
    onDecline: () => {
      // Após o utilizador recusar, executar o BackRedirect (se configurado)
      if (exitPopup?.redirect_after_decline && backRedirectUrl) {
        window.location.replace(backRedirectUrl);
      }
    },
  });

  // Aplicar o desconto ao preço quando aceite + notificar o dono do checkout
  const notifiedAcceptRef = useRef(false);
  useEffect(() => {
    if (!exitPopupController.discountAccepted || !exitPopup || !checkout) return;

    setCheckout((prev: any) => {
      if (!prev) return prev;
      const base = originalPrice ?? prev.price;
      if (originalPrice === null) setOriginalPrice(prev.price);
      const newPrice = applyDiscount(base, exitPopup.discount_type, exitPopup.discount_value);
      if (newPrice === prev.price) return prev;
      return { ...prev, price: newPrice };
    });

    // Disparar notificação in-app uma única vez por sessão
    const notifKey = `exit_popup_notified_${exitPopup.checkout_id}`;
    if (!notifiedAcceptRef.current && sessionStorage.getItem(notifKey) !== "true") {
      notifiedAcceptRef.current = true;
      sessionStorage.setItem(notifKey, "true");

      const base = originalPrice ?? checkout.price;
      const newPrice = applyDiscount(base, exitPopup.discount_type, exitPopup.discount_value);
      const discountLabel = exitPopup.discount_type === "percentage"
        ? `${exitPopup.discount_value}%`
        : `${exitPopup.discount_value.toLocaleString('pt-BR')} kz`;

      invokeEmpire("create-notification", {
        body: {
          userId: checkout.user_id,
          type: "system",
          priority: "success",
          title: "🎁 Cliente aceitou o desconto",
          message: `Um visitante aceitou o desconto de ${discountLabel} no checkout "${checkout.name}".`,
          data: {
            checkout_id: checkout.id,
            checkout_name: checkout.name,
            discount_type: exitPopup.discount_type,
            discount_value: exitPopup.discount_value,
            original_price: base,
            new_price: newPrice,
            source: "exit_popup",
          },
        },
      }).catch((err) => console.error("Failed to send exit popup notification:", err));
    }
  }, [exitPopupController.discountAccepted, exitPopup, checkout?.id]);

  const loadCheckout = async () => {
    try {
      // Inject UTMify script EARLY (before any fetch) so cookies are set before user submits
      if (!document.querySelector('script[src*="utmify.com.br"]')) {
        const script = document.createElement('script');
        script.src = 'https://cdn.utmify.com.br/scripts/utms/latest.js';
        script.async = true;
        document.head.appendChild(script);
        console.log("📦 UTMify tracking script injected (early)");
      }

      let query = supabase
        .from("public_checkout_view")
        .select("*");

      const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(checkoutId || '');
      
      if (isUUID) {
        query = query.eq("id", checkoutId);
      } else {
        query = query.eq("url_slug", checkoutId);
      }

      const { data, error } = await query.maybeSingle();

      if (error) throw error;

      if (!data) {
        toast({
          title: "Checkout não encontrado",
          description: "Este checkout não existe ou foi removido",
          variant: "destructive",
        });
        return;
      }

      // Resolve Storage URLs before rendering so private uploads also appear in checkout.
      const checkoutWithMedia = await resolveCheckoutMedia(data);

      // Migração: se product_type é whatsapp mas whatsapp está vazio e delivery_link tem valor, usar delivery_link
      if (checkoutWithMedia.product_type === 'whatsapp' && !checkoutWithMedia.whatsapp && checkoutWithMedia.delivery_link) {
        checkoutWithMedia.whatsapp = checkoutWithMedia.delivery_link;
      }

      setCheckout(checkoutWithMedia);
      
      // Check if there's an offer parameter in the URL
      const offerId = searchParams.get('offer');
      let finalPrice = data.price;
      let offerData = null;
      
      if (offerId) {
        const { data: offer, error: offerError } = await supabase
          .from("offers")
          .select("*")
          .eq("id", offerId)
          .eq("checkout_id", data.id)
          .maybeSingle();
        
        if (offerError) {
          console.error("Error loading offer:", offerError);
        } else if (offer) {
          offerData = offer;
          finalPrice = offer.price;
          setCurrentOffer(offer);
          // Update checkout price with offer price
          setCheckout({ ...checkoutWithMedia, price: offer.price });
        }
      }
      
      // Register checkout access with UTM source (use initial capture for Facebook detection)
      const capturedUtmSource = initialTrackingRef.current?.utm_source || null;
      
      await supabase.from("checkout_accesses").insert({
        checkout_id: data.id,
        user_agent: navigator.userAgent,
        referrer: document.referrer || null,
        utm_source: capturedUtmSource
      });
      
      // Load OrderBumps from Funil
      const { data: bumpsData } = await supabase
        .from("public_orderbumps" as any)
        .select("*")
        .eq("checkout_id", data.id)
        .order("display_order", { ascending: true });
      
      if (bumpsData) {
        const bumpsWithMedia = await Promise.all(
          bumpsData.map(async (bump: any) => ({
            ...bump,
            icon: await resolveCheckoutMediaUrl(bump.icon) || bump.icon,
          }))
        );
        setOrderBumps(bumpsWithMedia as any);
      }

      // Load Upsells
      const { data: upsellsData } = await supabase
        .from("upsells")
        .select("*")
        .eq("checkout_id", data.id)
        .eq("active", true)
        .order("display_order", { ascending: true });
      
      if (upsellsData) {
        setUpsells(upsellsData);
      }

      // Load BackRedirect (tabela backredirects com fallback para checkout.back_redirect_url)
      const { data: backRedirectData } = await supabase
        .from("backredirects")
        .select("*")
        .eq("checkout_id", data.id)
        .eq("active", true)
        .maybeSingle();
      
      if (backRedirectData) {
        setBackRedirect(backRedirectData);
      }

      // Load Exit Intent Popup (pop-up de retenção com desconto)
      const { data: exitPopupData } = await supabase
        .from("public_exit_popups" as any)
        .select("*")
        .eq("checkout_id", data.id)
        .maybeSingle();

      if (exitPopupData) {
        const popupWithMedia = {
          ...exitPopupData,
          image_url: await resolveCheckoutMediaUrl(exitPopupData.image_url) || exitPopupData.image_url,
        };
        setExitPopup(popupWithMedia as unknown as ExitPopupConfig);
      }

      // Load Testimonials
      const { data: testimonialsData } = await supabase
        .from("testimonials")
        .select("*")
        .eq("checkout_id", data.id)
        .eq("active", true)
        .order("display_order", { ascending: true });
      
      if (testimonialsData) {
        const testimonialsWithMedia = await Promise.all(
          testimonialsData.map(async (testimonial: any) => ({
            ...testimonial,
            photo: await resolveCheckoutMediaUrl(testimonial.photo) || testimonial.photo,
          }))
        );
        setTestimonials(testimonialsWithMedia);
      }

      // Load Purchase Notifications
      const { data: notificationsData } = await supabase
        .from("public_purchase_notifications")
        .select("*")
        .eq("checkout_id", data.id);
      
      if (notificationsData && notificationsData.length > 0) {
        setPurchaseNotifications(notificationsData);
        startNotificationCycle(notificationsData);
      }

      // Load integrations and wait for pixels to be initialized
      await loadIntegrations(data.user_id, data.id);

      // Wait for pixels and track InitiateCheckout
      waitForPixels().then(() => {
        console.log("🚀 Tracking InitiateCheckout event");
        console.log("   - Pixels ready:", pixelsRef.current.length);
        console.log("   - Checkout:", data.name);
        console.log("   - Value:", finalPrice);
        
        if (offerData) {
          console.log("   - Offer:", offerData.name);
        }
        
        trackFacebookEvent('InitiateCheckout', {
          content_name: offerData ? `${data.name} - ${offerData.name}` : data.name,
          content_ids: [data.id],
          value: finalPrice || 0,
          currency: 'AOA'
        });
      });

      // AutoCheckout: trigger automatic payment if enabled and ?auto=true
      if (isAutoCheckout && data.autocheckout_enabled && !autoCheckoutTriggered.current) {
        autoCheckoutTriggered.current = true;
        console.log("⚡ AutoCheckout ativado - indo direto para pagamento");
        
        // Generate automatic customer data
        const autoCustomerData = {
          name: "Cliente AutoCheckout",
          email: `auto_${Date.now()}@checkout.local`,
          phone: "900000000"
        };
        
        setCustomerData(autoCustomerData);
        
        // IMMEDIATELY show payment screen and trigger payment (no delay)
        triggerAutoPayment(data, autoCustomerData);
      }
    } catch (error: any) {
      console.error("Error loading checkout:", error);
      toast({
        title: "Erro ao carregar checkout",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const loadIntegrations = async (userId: string, checkoutId: string) => {
    try {
      console.log("🔄 Loading integrations for user:", userId, "checkout:", checkoutId);
      
      // Load Facebook Pixels for this checkout or global
      const { data: pixelsData, error: pixelsError } = await supabase
        .from("public_facebook_pixels")
        .select("*")
        .eq("user_id", userId);
      
      if (pixelsError) {
        console.error("❌ Error loading pixels:", pixelsError);
      }

      console.log("📦 ALL pixels from database:", pixelsData);
      console.log("📍 Current checkout ID:", checkoutId);

      if (pixelsData && pixelsData.length > 0) {
        // Filter pixels for this specific checkout or global ones (no checkout_id)
        const relevantPixels = pixelsData.filter(pixel => {
          const isGlobal = !pixel.checkout_id || pixel.checkout_id === null;
          const isForThisCheckout = pixel.checkout_id === checkoutId;
          
          console.log(`🔍 Pixel Analysis:`, {
            pixel_id: pixel.pixel_id,
            pixel_id_trimmed: pixel.pixel_id.trim(),
            has_spaces: pixel.pixel_id !== pixel.pixel_id.trim(),
            checkout_id: pixel.checkout_id,
            isGlobal,
            isForThisCheckout,
            willBeUsed: isGlobal || isForThisCheckout
          });
          
          return isGlobal || isForThisCheckout;
        });
        
        console.log("🎯 Relevant pixels for this checkout:", relevantPixels);
        console.log(`✅ Found ${relevantPixels.length} pixel(s) to initialize`);
        
        if (relevantPixels.length > 0) {
          pixelsRef.current = relevantPixels;
          setPixels(relevantPixels);
          await initializeFacebookPixels(relevantPixels);
          console.log("✅ Pixels initialization completed");
        } else {
          console.warn("⚠️ No relevant pixels found for this checkout!");
          console.warn("💡 Tip: Set checkout_id to NULL in database to make pixels global");
        }
      } else {
        console.log("⚠️ No active pixels found for this user");
      }

      // Log UTMIFY integration status and inject tracking script
      const { data: utmifyData } = await supabase
        .from("utmify_integration")
        .select("connected")
        .eq("user_id", userId)
        .eq("connected", true)
        .maybeSingle();
      
      if (utmifyData) {
        console.log("✅ UTMIFY integration active - tracking script should already be injected");
      } else {
        console.log("ℹ️ No UTMIFY integration configured");
      }
    } catch (error: any) {
      console.error("❌ Error loading integrations:", error);
    }
  };


  // Helper function to initialize all pixels after fbq is ready
  const initializeAllPixels = (pixelsList: any[]) => {
    const fbq = (window as any).fbq;
    if (typeof fbq !== 'function') {
      console.error('❌ fbq not available');
      return;
    }

    pixelsList.forEach((pixel, index) => {
      try {
        const trimmedPixelId = pixel.pixel_id.trim();
        const isPrimary = index === 0;
        
        console.log(`🎯 Initializing pixel ${index + 1}/${pixelsList.length}:`, {
          pixelId: trimmedPixelId,
          isPrimary,
          hasAccessToken: !!pixel.access_token
        });
        
        // Initialize pixel
        fbq('init', trimmedPixelId);
        console.log(`✅ Pixel ${trimmedPixelId} initialized`);
        
        // Track PageView
        if (isPrimary) {
          fbq('track', 'PageView');
          console.log(`📊 PageView tracked on primary pixel ${trimmedPixelId}`);
        } else {
          fbq('trackSingle', trimmedPixelId, 'PageView');
          console.log(`📊 PageView tracked on pixel ${trimmedPixelId}`);
        }
        
        // Add noscript pixel
        const noscript = document.createElement('noscript');
        noscript.innerHTML = `<img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=${trimmedPixelId}&ev=PageView&noscript=1" />`;
        document.body.appendChild(noscript);
      } catch (error) {
        console.error('❌ Error initializing pixel:', pixel.pixel_id, error);
      }
    });

    // Update refs
    pixelsRef.current = pixelsList;
    pixelsLoadedRef.current = true;
    console.log('🎉 All pixels loaded and ready');
  };

  const initializeFacebookPixels = async (pixelsList: any[]) => {
    if (pixelsList.length === 0) {
      console.log('No Facebook Pixels to load');
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      // Check if already loaded
      if ((window as any).fbq && (window as any).fbq.callMethod) {
        console.log('✅ Facebook Pixel already loaded, initializing pixels...');
        initializeAllPixels(pixelsList);
        resolve();
        return;
      }

      // Official Facebook Pixel base code
      (function(f: any, b: any, e: any, v: any, n?: any, t?: any, s?: any) {
        if (f.fbq) return;
        n = f.fbq = function() {
          n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
        };
        if (!f._fbq) f._fbq = n;
        n.push = n;
        n.loaded = true;
        n.version = '2.0';
        n.queue = [];
        t = b.createElement(e);
        t.async = true;
        t.src = v;
        t.onload = () => {
          console.log('✅ Facebook fbevents.js script loaded');
          // OPTIMIZED: Removed 300ms delay - initialize immediately
          initializeAllPixels(pixelsList);
          resolve();
        };
        t.onerror = () => {
          console.error('❌ Failed to load Facebook script');
          resolve();
        };
        s = b.getElementsByTagName(e)[0];
        s.parentNode.insertBefore(t, s);
      })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    });
  };

  const isFbqReady = () => {
    const fbq = (window as any).fbq;
    // Check if real Facebook script is loaded (callMethod is the key indicator)
    return typeof fbq === 'function' && fbq.callMethod;
  };

  // OPTIMIZED: Reduced polling interval from 100ms to 10ms, added timeout
  const waitForPixels = (): Promise<void> => {
    return new Promise((resolve) => {
      const startTime = performance.now();
      const maxWait = 3000; // max 3 seconds
      
      const check = () => {
        if (pixelsLoadedRef.current && pixelsRef.current.length > 0 && isFbqReady()) {
          console.log(`⚡ Pixels ready in ${(performance.now() - startTime).toFixed(0)}ms`);
          resolve();
        } else if (performance.now() - startTime > maxWait) {
          console.warn('⚠️ Timeout waiting for pixels after 3s');
          resolve(); // resolve anyway after timeout
        } else {
          setTimeout(check, 10); // OPTIMIZED: 10ms instead of 100ms
        }
      };
      check();
    });
  };

  const trackFacebookEvent = (eventName: string, data?: any, eventId?: string) => {
    // Diagnostic log
    console.log("🔍 fbq state check:", {
      exists: typeof (window as any).fbq === 'function',
      loaded: (window as any).fbq?.loaded,
      hasCallMethod: !!(window as any).fbq?.callMethod,
      version: (window as any).fbq?.version,
      queueLength: (window as any).fbq?.queue?.length,
      pixelsInitialized: pixelsLoadedRef.current,
      pixelsCount: pixelsRef.current.length
    });
    
    if (typeof window === 'undefined' || !isFbqReady()) {
      console.warn('⚠️ Facebook Pixel not loaded, skipping event:', eventName);
      return;
    }
    
    if (!pixelsLoadedRef.current || pixelsRef.current.length === 0) {
      console.warn('⚠️ Facebook Pixels not initialized yet, skipping event:', eventName);
      return;
    }
    
    try {
      // Add event_id if provided (for server-side deduplication)
      const eventData = eventId ? { ...data, eventID: eventId } : data;
      
      // Track event on all pixels
      console.log(`📊 Tracking ${eventName} on ${pixelsRef.current.length} pixel(s)`, eventData);
      (window as any).fbq('track', eventName, eventData);
    } catch (error) {
      console.error('❌ Error tracking Facebook event:', error);
    }
  };

  // Helper: ler cookie por nome
  const getCookie = (name: string): string | null => {
    const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : null;
  };

  // Helper: read tracking param with priority: initialRef > sessionStorage > cookies > URL
  const getUtmParam = (param: string): string | null => {
    // 1. From initial capture ref (most reliable)
    const fromRef = initialTrackingRef.current?.[param];
    if (fromRef) return fromRef;
    // 2. From sessionStorage (survives re-renders)
    try {
      const stored = JSON.parse(sessionStorage.getItem('empire_tracking') || '{}');
      if (stored[param]) return stored[param];
    } catch (_) {}
    // 3. From UTMify cookies
    const fromCookie = getCookie(`utmify_${param}`) || getCookie(`__utmify_${param}`);
    if (fromCookie) return fromCookie;
    // 4. From current URL (fallback)
    const fromUrl = new URLSearchParams(window.location.search).get(param);
    if (fromUrl) return fromUrl;
    return null;
  };

  // Helper centralizado: constrói tracking params com fallback "direct"
  const buildTrackingParams = () => {
    const params: Record<string, string | null> = {
      src: getUtmParam('src'),
      sck: getUtmParam('sck'),
      utm_source: getUtmParam('utm_source'),
      utm_campaign: getUtmParam('utm_campaign'),
      utm_medium: getUtmParam('utm_medium'),
      utm_content: getUtmParam('utm_content'),
      utm_term: getUtmParam('utm_term'),
    };
    // Include fbclid if present
    const fbclid = getUtmParam('fbclid');
    if (fbclid) params.fbclid = fbclid;
    const hasAny = Object.values(params).some(v => v !== null && v !== undefined);
    if (!hasAny) {
      params.utm_source = 'direct';
    }
    console.log('📊 buildTrackingParams:', params);
    return params;
  };

  const toggleOrderBump = (bumpId: string) => {
    setSelectedBumps(prev => 
      prev.includes(bumpId) 
        ? prev.filter(id => id !== bumpId)
        : [...prev, bumpId]
    );
  };

  const calculateTotal = () => {
    if (!checkout) return 0;
    
    const basePrice = checkout.price || 0;
    const bumpsTotal = orderBumps
      .filter(bump => selectedBumps.includes(bump.id))
      .reduce((sum, bump) => sum + bump.value, 0);
    
    return basePrice + bumpsTotal;
  };

  const generateReference = () => {
    return Math.floor(Math.random() * 900000000) + 100000000;
  };

  // AutoCheckout: Function to trigger payment automatically
  const triggerAutoPayment = async (checkoutData: any, autoData: { name: string; email: string; phone: string }) => {
    console.log("⚡ Iniciando AutoPayment...");
    
    // Show payment screen IMMEDIATELY - no delays
    setShowPayment(true);
    setLoading(true);

    const reference = generateReference();
    const totalAmount = checkoutData.price || 0;

    // Verificar se entidade e referência estão configuradas (skip para Express)
    const isExpressMethod = checkoutData.payment_method === 'express';
    if (!isExpressMethod && (!checkoutData.payment_entity || !checkoutData.payment_reference)) {
      toast({
        title: "Checkout não configurado",
        description: "Este checkout não tem dados de pagamento configurados. Contacte o vendedor.",
        variant: "destructive"
      });
      setLoading(false);
      return;
    }

    setPaymentData({
      entity: isExpressMethod && !checkoutData.payment_entity ? 'EXPRESS' : checkoutData.payment_entity,
      reference: isExpressMethod && !checkoutData.payment_reference ? (checkoutData.whatsapp || '000000000') : checkoutData.payment_reference,
      totalAmount
    });

    // Create transaction record with autocheckout source
    try {
      // Capture UTM params from URL
      const trackingParams = buildTrackingParams();
      const hasUtms = true; // buildTrackingParams always returns at least utm_source=direct

      const { data: transactionData, error } = await supabase
        .from("transactions")
        .insert({
          checkout_id: checkoutData.id,
          customer_name: autoData.name,
          customer_email: autoData.email,
          customer_phone: autoData.phone,
          amount: totalAmount,
          method: "express",
          status: "pending",
          selected_offers: [],
          source: "autocheckout",
          ...(hasUtms ? { tracking_params: trackingParams } : {})
        } as any)
        .select()
        .single();

      if (error) {
        console.error("Error creating autocheckout transaction:", error);
      }

      // Trigger webhook for purchase_created
      if (transactionData) {
        console.log("📤 Triggering purchase_created webhook for autocheckout:", transactionData.id);
        invokeEmpire('notify-webhook', {
          body: { 
            transactionId: transactionData.id,
            eventType: 'purchase_created'
          }
        }).catch(err => console.error("Webhook error:", err));
      }
    } catch (error: any) {
      console.error("❌ Unexpected error in autocheckout flow:", error);
    }

    setShowPayment(true);
    setLoading(false);
    setCanUpload(false);
    
    // Scroll handled by useEffect on showPayment
    
    // Track AddPaymentInfo event
    console.log("💳 [AutoCheckout] Tracking AddPaymentInfo event");
    trackFacebookEvent('AddPaymentInfo', {
      content_name: checkoutData.name,
      content_ids: [checkoutData.id],
      value: totalAmount,
      currency: 'AOA'
    });
    
    // Start countdown timer
    setTimeRemaining(checkoutData.cronometro_segundos || 900);
    
    // Start button delay for upload
    setButtonDelayRemaining(checkoutData.delay_botao_ms || 60000);
    
    console.log("✅ AutoCheckout completo - tela de pagamento exibida");
  };

  // Pagamento internacional via Stripe (cartão)
  const handleStripePayment = async () => {
    if (!checkout) return;
    const showEmail = checkout?.show_email_field !== false;
    if (!customerData.name) {
      toast({ title: "Dados obrigatórios", description: "Preencha o nome", variant: "destructive" });
      return;
    }
    if (showEmail && !customerData.email) {
      toast({ title: "E-mail obrigatório", description: "O Stripe precisa do e-mail para o recibo.", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const trackingParams = buildTrackingParams();
      const params = new URLSearchParams();
      if (selectedBumps?.length) params.set('offers', selectedBumps.join(','));
      Object.entries(trackingParams || {}).forEach(([k, v]) => {
        if (v != null && v !== '') params.set(k, String(v));
      });
      const qs = params.toString();
      window.location.href = `/checkout/${checkout.id}/international${qs ? `?${qs}` : ''}`;
    } catch (e: any) {
      console.error('Stripe handler error:', e);
      toast({ title: "Erro", description: e.message, variant: "destructive" });
      setLoading(false);
    }
  };

  const handlePayment = async () => {
    // Validate required fields based on checkout settings
    const showEmail = checkout?.show_email_field !== false;
    const showPhone = checkout?.show_phone_field !== false;
    
    if (!customerData.name) {
      toast({
        title: "Dados obrigatórios",
        description: "Preencha o nome",
        variant: "destructive"
      });
      return;
    }
    
    if (showEmail && !customerData.email) {
      toast({
        title: "Dados obrigatórios",
        description: "Preencha o e-mail",
        variant: "destructive"
      });
      return;
    }
    
    if (showPhone && !customerData.phone) {
      toast({
        title: "Dados obrigatórios",
        description: "Preencha o telefone",
        variant: "destructive"
      });
      return;
    }

    // Validate phone (skip for autocheckout placeholder or if phone field is hidden)
    if (showPhone && !isAutoCheckout && !/^9[0-9]{8}$/.test(customerData.phone)) {
      toast({
        title: "Telefone inválido",
        description: "O número deve começar com 9 e ter 9 dígitos",
        variant: "destructive"
      });
      return;
    }

    setLoading(true);

    await new Promise(resolve => setTimeout(resolve, 2000));

    const totalAmount = calculateTotal();

    // Use default values for hidden fields
    const emailValue = checkout?.show_email_field !== false ? customerData.email : 'nao-informado@checkout.local';
    const phoneValue = checkout?.show_phone_field !== false ? customerData.phone : '900000000';

    // Try to process payment with gateway fallback logic
    try {
      console.log("🔄 Processing payment with gateway fallback...");
      
      const processUtmParams = buildTrackingParams();
      const hasProcessUtms = true;

      // Check if Empire Pay is active - use redirect flow
      if (checkout.use_empire_pay) {
        console.log("🏦 Empire Pay active - calling edge function to create transaction and get form data");
        
        // Call empire-pay edge function which creates the transaction server-side
        const { data: empireData, error: empireError } = await invokeEmpire('empire-pay', {
          body: { 
            amount: totalAmount, 
            checkoutId: checkout.id,
            customerName: customerData.name,
            customerEmail: emailValue,
            customerPhone: phoneValue,
            selectedOffers: selectedBumps,
            trackingParams: hasProcessUtms ? processUtmParams : undefined
          }
        });

        if (empireError || !empireData?.success) {
          console.error("❌ Empire Pay error:", empireError);
          toast({ title: "Erro", description: "Não foi possível conectar ao gateway de pagamento.", variant: "destructive" });
          setLoading(false);
          return;
        }

        // Create hidden form and submit (POST redirect to DudeAngola)
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = empireData.action;
        Object.entries(empireData.formData).forEach(([key, value]) => {
          const input = document.createElement('input');
          input.type = 'hidden';
          input.name = key;
          input.value = String(value);
          form.appendChild(input);
        });
        document.body.appendChild(form);
        form.submit();
        return; // Page will redirect
      }

      const { data: paymentResult, error: paymentError } = await invokeEmpire('process-payment', {
        body: {
          checkoutId: checkout.id,
          customerName: customerData.name,
          customerEmail: emailValue,
          customerPhone: phoneValue,
          amount: totalAmount,
          selectedOffers: selectedBumps,
          source: 'manual',
          ...(hasProcessUtms ? { trackingParams: processUtmParams } : {})
        }
      });

      if (paymentError) {
        console.error("❌ Payment processing error:", paymentError);
        // Fallback to default payment data from checkout
        const isExpressFallback = selectedPaymentMethod === 'express';
        if (checkout.payment_entity && checkout.payment_reference || isExpressFallback) {
          console.log("📋 Using fallback: checkout default payment data");
          setPaymentData({
            entity: checkout.payment_entity || (isExpressFallback ? 'EXPRESS' : ''),
            reference: checkout.payment_reference || (isExpressFallback ? (checkout.whatsapp || '000000000') : ''),
            totalAmount
          });
          
          // Create transaction via edge function (bypasses RLS)
          const utmParams = buildTrackingParams();
          const { data: fallbackTx } = await invokeEmpire('process-payment', {
            body: {
              checkoutId: checkout.id,
              customerName: customerData.name,
              customerEmail: emailValue,
              customerPhone: phoneValue,
              amount: totalAmount,
              selectedOffers: selectedBumps,
              source: 'manual',
              trackingParams: utmParams
            }
          });
          // Webhook is already triggered inside the edge function
        } else {
          toast({
            title: "Erro no pagamento",
            description: "Não foi possível processar o pagamento. Tente novamente.",
            variant: "destructive"
          });
          setLoading(false);
          return;
        }
      } else if (paymentResult?.success) {
        console.log(`✅ Payment processed via ${paymentResult.gateway}${paymentResult.usedFallback ? ' (fallback)' : ''}`);
        
        // Show notification if fallback was used
        if (paymentResult.usedFallback) {
          console.log("⚠️ Primary gateway failed, used fallback gateway");
        }
        
        setPaymentData({
          entity: paymentResult.entity,
          reference: paymentResult.reference,
          totalAmount
        });
      } else {
        // No gateway succeeded, use checkout defaults
        console.log("📋 No gateway configured, using checkout default payment data");
        
        const isExpressDefault = selectedPaymentMethod === 'express';
        if (!isExpressDefault && (!checkout.payment_entity || !checkout.payment_reference)) {
          toast({
            title: "Checkout não configurado",
            description: "Este checkout não tem dados de pagamento configurados. Contacte o vendedor.",
            variant: "destructive"
          });
          setLoading(false);
          return;
        }

        setPaymentData({
          entity: checkout.payment_entity || (isExpressDefault ? 'EXPRESS' : ''),
          reference: checkout.payment_reference || (isExpressDefault ? (checkout.whatsapp || '000000000') : ''),
          totalAmount
        });
        
        // Create transaction via edge function (bypasses RLS)
        const utmParams2 = buildTrackingParams();
        const { data: fallbackTx2 } = await invokeEmpire('process-payment', {
          body: {
            checkoutId: checkout.id,
            customerName: customerData.name,
            customerEmail: emailValue,
            customerPhone: phoneValue,
            amount: totalAmount,
            selectedOffers: selectedBumps,
            source: 'manual',
            trackingParams: utmParams2
          }
        });
        // Webhook is already triggered inside the edge function
      }

      // UTMify waiting_payment is now handled by notify-webhook (no duplicate frontend call)
    } catch (error: any) {
      console.error("❌ Unexpected error in payment flow:", error);
      
      // Ultimate fallback - use checkout default data
      const isExpressCatch = selectedPaymentMethod === 'express';
      if (checkout.payment_entity && checkout.payment_reference || isExpressCatch) {
        setPaymentData({
          entity: checkout.payment_entity || (isExpressCatch ? 'EXPRESS' : ''),
          reference: checkout.payment_reference || (isExpressCatch ? (checkout.whatsapp || '000000000') : ''),
          totalAmount
        });
      } else {
        toast({
          title: "Erro ao processar pagamento",
          description: "Por favor, tente novamente.",
          variant: "destructive"
        });
        setLoading(false);
        return;
      }
    }

    setShowPayment(true);
    setLoading(false);
    setCanUpload(false);
    
    // Scroll handled by useEffect on showPayment
    
    // Track AddPaymentInfo event
    console.log("💳 Tracking AddPaymentInfo event");
    console.log("   - Total Amount:", totalAmount);
    trackFacebookEvent('AddPaymentInfo', {
      content_name: checkout.name,
      content_ids: [checkout.id],
      value: totalAmount,
      currency: 'AOA'
    });
    
    // Start countdown timer - usar timestamp para persistência
    const timerDuration = checkout.cronometro_segundos || 900;
    const timerStorageKey = `checkout_timer_${checkout.id}`;
    sessionStorage.setItem(timerStorageKey, JSON.stringify({
      startTime: Date.now(),
      duration: timerDuration
    }));
    setTimeRemaining(timerDuration);
    
    // Start button delay for upload - se delay=0, liberar imediatamente
    const rawDelay = checkout.delay_botao_ms ?? 60000;
    if (rawDelay === 0) {
      setButtonDelayRemaining(0);
      setCanUpload(true);
    } else {
      const delayDuration = Math.ceil(rawDelay / 1000);
      const delayStorageKey = `checkout_delay_${checkout.id}`;
      sessionStorage.setItem(delayStorageKey, JSON.stringify({
        startTime: Date.now(),
        duration: delayDuration
      }));
      setButtonDelayRemaining(delayDuration * 1000);
    }

    console.log("Checkout accessed:", {
      checkoutId,
      selectedBumps,
      totalAmount
    });
  };
  
  // Scroll to top when entering payment step
  useEffect(() => {
    if (showPayment) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, [showPayment]);

  // Timer countdown effect - baseado em timestamp
  useEffect(() => {
    if (!showPayment || !checkout?.id) return;
    
    const timerStorageKey = `checkout_timer_${checkout.id}`;
    
    // Verificar se existe timer guardado
    const stored = sessionStorage.getItem(timerStorageKey);
    if (stored) {
      const { startTime, duration } = JSON.parse(stored);
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remaining = duration - elapsed;
      if (remaining > 0) {
        setTimeRemaining(remaining);
      } else {
        setTimeRemaining(0);
        sessionStorage.removeItem(timerStorageKey);
        return;
      }
    }
    
    timerIntervalRef.current = setInterval(() => {
      const stored = sessionStorage.getItem(timerStorageKey);
      if (stored) {
        const { startTime, duration } = JSON.parse(stored);
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const remaining = duration - elapsed;
        if (remaining > 0) {
          setTimeRemaining(remaining);
        } else {
          setTimeRemaining(0);
          sessionStorage.removeItem(timerStorageKey);
          if (timerIntervalRef.current) {
            clearInterval(timerIntervalRef.current);
          }
        }
      }
    }, 1000);
    
    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
    };
  }, [showPayment, checkout?.id]);
  
  // Button delay countdown effect - baseado em timestamp
  useEffect(() => {
    if (!showPayment || !checkout?.id) return;
    
    const delayStorageKey = `checkout_delay_${checkout.id}`;
    
    // Verificar se existe delay guardado
    const stored = sessionStorage.getItem(delayStorageKey);
    if (stored) {
      const { startTime, duration } = JSON.parse(stored);
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remaining = duration - elapsed;
      if (remaining > 0) {
        setButtonDelayRemaining(remaining * 1000);
      } else {
        setButtonDelayRemaining(0);
        setCanUpload(true);
        sessionStorage.removeItem(delayStorageKey);
        return;
      }
    }
    
    delayIntervalRef.current = setInterval(() => {
      const stored = sessionStorage.getItem(delayStorageKey);
      if (stored) {
        const { startTime, duration } = JSON.parse(stored);
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const remaining = duration - elapsed;
        if (remaining > 0) {
          setButtonDelayRemaining(remaining * 1000);
        } else {
          setButtonDelayRemaining(0);
          setCanUpload(true);
          sessionStorage.removeItem(delayStorageKey);
          if (delayIntervalRef.current) {
            clearInterval(delayIntervalRef.current);
          }
        }
      }
    }, 100);
    
    return () => {
      if (delayIntervalRef.current) {
        clearInterval(delayIntervalRef.current);
      }
    };
  }, [showPayment, checkout?.id]);
  
  // Purchase notifications cycle
  const notificationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  const startNotificationCycle = (notifications: any[]) => {
    if (!notifications || notifications.length === 0) return;
    
    const showRandomNotification = () => {
      // Pick a random notification
      const randomNotification = notifications[Math.floor(Math.random() * notifications.length)];
      
      setCurrentNotification(randomNotification);
      setShowNotification(true);
      setIsNotificationExiting(false);
      
      // Start fade out animation before hiding
      setTimeout(() => {
        setIsNotificationExiting(true);
      }, (randomNotification.display_duration_seconds * 1000) - 500); // Start fade out 500ms before hiding
      
      // Hide notification after display duration
      setTimeout(() => {
        setShowNotification(false);
        setIsNotificationExiting(false);
      }, randomNotification.display_duration_seconds * 1000);
      
      // Schedule next notification
      notificationTimeoutRef.current = setTimeout(() => {
        showRandomNotification();
      }, (randomNotification.display_duration_seconds + randomNotification.interval_seconds) * 1000);
    };
    
    // Start the first notification after a short delay
    setTimeout(() => {
      showRandomNotification();
    }, 3000);
  };
  
  // Cleanup notification timers on unmount
  useEffect(() => {
    return () => {
      if (notificationTimeoutRef.current) {
        clearTimeout(notificationTimeoutRef.current);
      }
    };
  }, []);
  
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };
  
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type (PDF and images)
    const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      toast({
        title: "Formato inválido",
        description: "Por favor, envie um PDF ou imagem (JPG, PNG ou WebP).",
        variant: "destructive",
      });
      return;
    }
    
    const isPDF = file.type === 'application/pdf';

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      toast({
        title: "Arquivo muito grande",
        description: "O arquivo deve ter no máximo 10MB.",
        variant: "destructive",
      });
      return;
    }

    setIsValidating(true);

    try {
      // Upload receipt to storage
      const extensionByType: Record<string, string> = {
        'application/pdf': 'pdf',
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
      };
      const fileExt = extensionByType[file.type];
      if (!fileExt) throw new Error('Formato de ficheiro não suportado');
      const filePath = 'receipts/' + crypto.randomUUID() + '.' + fileExt;

      console.log("📤 Uploading receipt...");
      const { error: uploadError, data } = await supabase.storage
        .from('uploads')
        .upload(filePath, file, { contentType: file.type, cacheControl: '3600', upsert: false });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('uploads')
        .getPublicUrl(filePath);

      console.log("✅ Receipt uploaded:", publicUrl);

      // Validate receipt using Adobe API for PDFs, Lovable AI for images
      const functionName = isPDF ? 'validate-receipt' : 'validate-receipt-ai';
      console.log(`🔍 Validating receipt with ${isPDF ? 'Adobe API' : 'Lovable AI'}...`);
      // Determine validation parameters based on payment method
      const isExpressPayment = selectedPaymentMethod === 'express';
      const validationReference = isExpressPayment 
        ? (checkout?.whatsapp?.replace(/\s/g, '') || '')  // For Express: use phone number
        : paymentData.reference;                           // For Reference: use bank reference
      const validationEntity = isExpressPayment 
        ? 'EXPRESS'  // Special marker for Express payments
        : paymentData.entity;

      console.log(`📤 Sending validation request for ${isExpressPayment ? 'EXPRESS' : 'REFERENCE'} payment`);
      console.log(`   Expected Reference/Phone: ${validationReference}`);
      console.log(`   Expected Entity: ${validationEntity}`);

      const { data: validationData, error: validationError } = await invokeEmpire(functionName, {
        body: {
          fileUrl: publicUrl,
          expectedAmount: paymentData.totalAmount,
          expectedReference: validationReference,
          expectedEntity: validationEntity,
          paymentMethod: selectedPaymentMethod,
          checkoutId: checkout.id,
          customerName: customerData.name,
          customerEmail: customerData.email,
          customerPhone: customerData.phone,
          selectedOffers: selectedBumps.map(bumpId => {
            const bump = orderBumps.find(b => b.id === bumpId);
            return {
              id: bumpId,
              name: bump?.name,
              value: bump?.value
            };
          })
        }
      });

      if (validationError) {
        console.error("❌ Validation error:", validationError);
        setIsValidating(false);
        
        // Check for specific error types
        if (validationError.message?.includes('Rate limit')) {
          toast({
            title: "Limite de requisições atingido",
            description: "Por favor, aguarde alguns minutos e tente novamente.",
            variant: "destructive",
          });
        } else if (validationError.message?.includes('credits')) {
          toast({
            title: "Créditos esgotados",
            description: "Entre em contato com o suporte para adicionar mais créditos.",
            variant: "destructive",
          });
        } else {
          toast({
            title: "Erro na validação",
            description: "Não foi possível validar o comprovativo. Tente novamente.",
            variant: "destructive",
          });
        }
        return;
      }

      console.log("✅ Validation result:", validationData);

      if (!validationData.valid) {
        setIsValidating(false);

        toast({
          title: "❌ Pagamento não validado",
          description: "O comprovativo enviado não corresponde aos dados do pagamento. Por favor, verifique o comprovativo e tente novamente.",
          variant: "destructive",
        });
        return;
      }

      // Receipt created by the edge function
      setIsValidating(false);

      // Generate unique event_id for deduplication between client and server events
      const eventId = `${checkout.id}_${Date.now()}_${Math.random().toString(36).substring(7)}`;

      // Track Facebook Purchase event (client-side)
      console.log("🎉 Tracking Purchase event (client-side)");
      console.log("   - Product:", checkout.name);
      console.log("   - Value:", paymentData.totalAmount);
      console.log("   - Items:", 1 + selectedBumps.length);
      console.log("   - Event ID:", eventId);
      trackFacebookEvent('Purchase', {
        content_name: checkout.name,
        content_ids: [checkout.id],
        value: paymentData.totalAmount,
        currency: 'AOA',
        num_items: 1 + selectedBumps.length
      }, eventId);

      // Send server-side conversion event to Facebook Conversions API
      console.log("🚀 Sending Purchase to Facebook Conversions API (server-side)...");
      try {
        const { error: conversionError } = await invokeEmpire('send-facebook-conversion', {
          body: { 
            receiptId: validationData.receiptId,
            eventId: eventId,
            eventSourceUrl: window.location.href
          }
        });

        if (conversionError) {
          console.error("⚠️ Error sending Facebook conversion:", conversionError);
        } else {
          console.log("✅ Facebook Conversions API event sent successfully");
        }
      } catch (err) {
        console.error("⚠️ Exception sending Facebook conversion:", err);
      }

      // Trigger webhook notification via edge function
      // Resolve transactionId for UTMify correlation
      let resolvedTxId: string | undefined;
      try {
        const { data: matchTx } = await supabase
          .from('transactions')
          .select('id')
          .eq('checkout_id', checkout.id)
          .eq('customer_phone', customerData.phone)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (matchTx) resolvedTxId = matchTx.id;
      } catch (_) {}
      
      await invokeEmpire('notify-webhook', {
        body: { 
          receiptId: validationData.receiptId,
          eventType: 'purchase_confirmed',
          ...(resolvedTxId ? { transactionId: resolvedTxId } : {})
        }
      });

      // UTMify "paid" event é enviado server-side pelo notify-webhook (evita duplicação)
      toast({
        title: "✅ Pagamento aprovado!",
        description: "Seu comprovativo foi validado com sucesso.",
      });

      // Check for active upsells first
      const activeUpsell = upsells.find(u => u.active && u.condition === 'after_payment');
      
      if (activeUpsell) {
        setTimeout(() => {
          window.location.href = activeUpsell.product_url;
        }, (activeUpsell.delay_seconds || 0) * 1000);
        return;
      }

      // If no upsell, deliver product based on type
      // WhatsApp delivery - use wa.me instead of api.whatsapp.com (more reliable)
      if (checkout.product_type === 'whatsapp') {
        if (checkout.whatsapp) {
          let whatsappNumber = checkout.whatsapp.replace(/\D/g, '');
          
          // Add country code 244 if not present
          if (!whatsappNumber.startsWith('244')) {
            whatsappNumber = '244' + whatsappNumber;
          }
          
          const message = `Olá! Meu pagamento foi aprovado. Nome: ${customerData.name}, Valor: ${formatCurrency(paymentData.totalAmount)}, Produto: ${checkout.name}. ✅`;
          const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
          
          // Direct redirect to avoid popup blocking
          window.location.href = whatsappUrl;
          
          toast({
            title: "Redirecionando para WhatsApp",
            description: "Aguarde...",
          });
        } else {
          console.error('❌ WhatsApp number not configured');
          toast({
            title: "Erro",
            description: "Número do WhatsApp não configurado",
            variant: "destructive",
          });
        }
        return;
      }
      
      // For ebook, show dialog FIRST, then download
      if (checkout.product_type === 'ebook') {
        console.log('🎯 EBOOK TYPE DETECTED - SHOWING DIALOG FIRST');
        setShowEbookDownloadDialog(true);
        
        setTimeout(() => {
          if (checkout.delivery_link) {
            console.log('📥 Starting ebook download...');
            fetch(checkout.delivery_link)
              .then(response => response.blob())
              .then(blob => {
                const url = window.URL.createObjectURL(blob);
                
                const link = document.createElement('a');
                link.href = url;
                link.download = `ebook-${checkout.name}.pdf`;
                document.body.appendChild(link);
                link.click();
                
                // Cleanup
                window.URL.revokeObjectURL(url);
                document.body.removeChild(link);
                console.log('✅ Download initiated');
              })
              .catch(error => {
                console.error('Error downloading ebook:', error);
              });
          }
        }, 1000);
        return;
      }
      
      setTimeout(() => {
        // Link delivery - redirect to URL
        if (checkout.product_type === 'link') {
          if (checkout.delivery_link) {
            const url = checkout.delivery_link.startsWith('http://') || checkout.delivery_link.startsWith('https://') 
              ? checkout.delivery_link 
              : `https://${checkout.delivery_link}`;
            window.location.href = url;
          } else {
            console.error('❌ Delivery link not configured');
            toast({
              title: "Erro",
              description: "Link de entrega não configurado",
              variant: "destructive",
            });
          }
        } else {
          console.error('❌ Unknown product type:', checkout.product_type);
          toast({
            title: "Aviso",
            description: "Tipo de produto não reconhecido. Entre em contato com o vendedor.",
            variant: "destructive",
          });
        }
      }, 1500);
    } catch (error: any) {
      console.error('Error uploading receipt:', error);
      setIsValidating(false);
      toast({
        title: "Erro ao enviar",
        description: error.message,
        variant: "destructive",
      });
    }
  };
  
  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Copiado!",
      description: `${label} copiado para a área de transferência`,
    });
  };
  
  const formatCurrency = (value: number) => {
    return `${value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} kz`;
  };

  if (!checkout) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #fdfcfb 0%, #e2d1c3 100%)' }}>
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-4" style={{ color: '#FFD700' }} />
          <p style={{ color: '#1a1a1a' }}>Carregando checkout...</p>
        </div>
      </div>
    );
  }

  // Componente do popup (renderizado em ambos os temas via portal)
  const exitPopupNode = exitPopup ? (
    <ExitIntentDialog
      open={exitPopupController.isOpen}
      config={exitPopup}
      onAccept={exitPopupController.acceptDiscount}
      onDecline={exitPopupController.declinePopup}
    />
  ) : null;

  // Render Checkout 2.0 theme if selected
  if (checkout.checkout_theme === 'checkout_2' || (checkout as any).is_international) {
    return (
      <>
        <CheckoutTheme2 
          checkout={checkout} 
          orderBumps={orderBumps}
          upsells={upsells}
          testimonials={testimonials}
          purchaseNotifications={purchaseNotifications}
          isMockup={false} 
        />
        {exitPopupNode}
      </>
    );
  }

  const primaryColor = checkout.color_highlight || '#FFD700';
  const buttonColor = checkout.color_button || '#FFD700';
  const bgColor = checkout.color_background || '#fdfcfb';
  const textColor = checkout.color_text || '#1a1a1a';

  if (showPayment) {
    return (
      <>
      <div className="flex flex-col items-center p-6 min-h-screen" style={{ background: `linear-gradient(135deg, ${bgColor} 0%, #e2d1c3 100%)` }}>
        {/* Validation Overlay */}
        {isValidating && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="bg-white rounded-2xl p-8 shadow-2xl max-w-sm mx-4 text-center">
              <div className="mb-4 flex justify-center">
                <Loader2 className="w-16 h-16 animate-spin" style={{ color: primaryColor }} />
              </div>
              <h3 className="text-2xl font-bold mb-2" style={{ color: primaryColor }}>
                Analisando seu comprovativo...
              </h3>
              <p className="text-gray-600">
                Estamos validando os dados do seu pagamento. Por favor, aguarde.
              </p>
            </div>
          </div>
        )}

        <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl" style={{ color: textColor }}>
          {/* Header */}
          <div className="p-8 border-b text-center" style={{ borderColor: `${primaryColor}20` }}>
            <div className="flex justify-center mb-4">
              <Timer className="w-16 h-16" style={{ color: primaryColor }} />
            </div>
            <h1 className="text-3xl font-bold mb-2" style={{ color: primaryColor }}>
              Pagamento Pendente
            </h1>
            <p className="text-base" style={{ color: textColor }}>
              {selectedPaymentMethod === 'express' 
                ? 'Faça uma transferência para a conta abaixo.'
                : <>Use esta referência para pagar em qualquer terminal <span className="font-semibold">Multicaixa</span>.</>
              }
            </p>
          </div>

          {/* Timer */}
          <div className="p-8 space-y-6">
            <div className="flex flex-col items-center p-4 rounded-lg border" style={{ backgroundColor: `${primaryColor}10`, borderColor: `${primaryColor}40` }}>
              <span className="text-sm font-medium uppercase" style={{ color: textColor }}>
                Tempo Restante para Pagamento
              </span>
              <div className="flex items-center mt-2">
                <Timer className="w-6 h-6 mr-2" style={{ color: primaryColor }} />
                <span className="text-3xl font-extrabold" style={{ color: primaryColor }}>
                  {formatTime(timeRemaining)}
                </span>
              </div>
            </div>

            {/* Valor a Pagar */}
            <div className="flex justify-between items-center pb-4 border-b border-dashed">
              <span className="text-xl" style={{ color: textColor }}>Valor a pagar</span>
              <span className="text-3xl font-extrabold" style={{ color: primaryColor }}>
                {formatCurrency(paymentData.totalAmount)}
              </span>
            </div>

            {selectedPaymentMethod === 'express' ? (
              <>
                {/* Número da Conta (Express) */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 rounded-lg" style={{ backgroundColor: `${textColor}05` }}>
                  <div className="mb-2 sm:mb-0">
                    <span className="text-sm font-medium block" style={{ color: textColor }}>Número da Conta</span>
                    <span className="text-2xl font-bold select-all" style={{ color: textColor }}>
                      {checkout?.whatsapp || 'Não configurado'}
                    </span>
                  </div>
                  <button
                    onClick={() => copyToClipboard(checkout?.whatsapp || '', "Conta")}
                    className="px-4 py-2 rounded-lg font-semibold text-sm shadow-md transition-all duration-200 hover:opacity-90 active:scale-95 w-full sm:w-auto"
                    style={{ backgroundColor: primaryColor, color: '#000' }}
                  >
                    Copiar
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Entidade (Referência) */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 rounded-lg" style={{ backgroundColor: `${textColor}05` }}>
                  <div className="mb-2 sm:mb-0">
                    <span className="text-sm font-medium block" style={{ color: textColor }}>Entidade de Pagamento</span>
                    <span className="text-2xl font-bold select-all" style={{ color: textColor }}>
                      {paymentData.entity}
                    </span>
                  </div>
                  <button
                    onClick={() => copyToClipboard(paymentData.entity, "Entidade")}
                    className="px-4 py-2 rounded-lg font-semibold text-sm shadow-md transition-all duration-200 hover:opacity-90 active:scale-95 w-full sm:w-auto"
                    style={{ backgroundColor: primaryColor, color: '#000' }}
                  >
                    Copiar
                  </button>
                </div>

                {/* Referência */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 rounded-lg" style={{ backgroundColor: `${textColor}05` }}>
                  <div className="mb-2 sm:mb-0">
                    <span className="text-sm font-medium block" style={{ color: textColor }}>Referência de Pagamento</span>
                    <span className="text-2xl font-bold select-all" style={{ color: textColor }}>
                      {paymentData.reference}
                    </span>
                  </div>
                  <button
                    onClick={() => copyToClipboard(paymentData.reference, "Referência")}
                    className="px-4 py-2 rounded-lg font-semibold text-sm shadow-md transition-all duration-200 hover:opacity-90 active:scale-95 w-full sm:w-auto"
                    style={{ backgroundColor: primaryColor, color: '#000' }}
                  >
                    Copiar
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Instruções */}
          <div className="p-8" style={{ backgroundColor: `${primaryColor}05` }}>
            <h2 className="text-xl font-bold mb-3" style={{ color: textColor }}>
              Como autorizar o pagamento:
            </h2>
            {selectedPaymentMethod === 'express' ? (
              <ol className="space-y-2 list-decimal pl-5" style={{ color: textColor }}>
                <li>Acesse o aplicativo (Multicaixa Express)</li>
                <li>Selecione "Transferências Express"</li>
                <li>Insira o número da conta: <span className="font-extrabold">{checkout?.whatsapp || 'N/A'}</span></li>
                <li>Confirme o valor: <span className="font-extrabold" style={{ color: primaryColor }}>{formatCurrency(paymentData.totalAmount)}</span></li>
                <li>Efetue a transferência e guarde o comprovativo</li>
              </ol>
            ) : (
              <ol className="space-y-2 list-decimal pl-5" style={{ color: textColor }}>
                <li>Acesse sua aplicação de pagamentos (Multicaixa Express, BAI etc.)</li>
                <li>Selecione "Pagamento por Referência"</li>
                <li>Insira a Entidade: <span className="font-extrabold">{paymentData.entity}</span></li>
                <li>Insira a Referência: <span className="font-extrabold">{paymentData.reference}</span></li>
                <li>Confirme o valor: <span className="font-extrabold" style={{ color: primaryColor }}>{formatCurrency(paymentData.totalAmount)}</span></li>
                <li>Efetue o pagamento e guarde o comprovativo</li>
              </ol>
            )}
          </div>

          {/* Upload de Comprovativo */}
          {(
            <div className="p-8 border-t" style={{ borderColor: `${primaryColor}20` }}>
              <p className="text-sm mb-4 p-4 rounded-md border-l-4" style={{ backgroundColor: `${primaryColor}15`, borderColor: primaryColor, color: textColor }}>
                Após efetuar o pagamento, anexe o comprovativo clicando no botão abaixo para liberar o seu acesso imediatamente.
              </p>

              <label
                htmlFor="file-upload"
                className={`block w-full text-center px-4 py-3 rounded-lg font-semibold transition-all duration-300 ${canUpload ? 'cursor-pointer hover:opacity-90' : 'cursor-not-allowed'}`}
                style={{
                  backgroundColor: canUpload ? buttonColor : '#d1d5db',
                  color: '#fff'
                }}
              >
                {canUpload ? `✔️ Enviar Comprovativo (${
                  checkout.accepted_file_types === 'pdf' ? 'Apenas PDF' :
                  checkout.accepted_file_types === 'image' ? 'Apenas Imagem' :
                  'PDF ou Imagem'
                })` : 'Efetue o seu pagamento para liberar anexar o Comprovativo...'}
              </label>

              <input
                type="file"
                id="file-upload"
                className="hidden"
                disabled={!canUpload}
                accept={
                  checkout.accepted_file_types === 'pdf' ? 'application/pdf' :
                  checkout.accepted_file_types === 'image' ? 'image/jpeg,image/jpg,image/png,image/webp' :
                  'application/pdf,image/jpeg,image/jpg,image/png,image/webp'
                }
                onClick={(e) => { (e.target as HTMLInputElement).value = ''; }}
                onChange={handleFileUpload}
              />
            </div>
          )}

          {/* Footer */}
          <div className="p-4 text-center text-xs border-t" style={{ backgroundColor: `${textColor}05`, borderColor: `${primaryColor}20`, color: `${textColor}80` }}>
            Tecnologia fornecida pela <span className="font-semibold">EMIS</span> - 100% Seguro
          </div>
        </div>
      </div>
      {exitPopupNode}
      </>
    );
  }

  return (
    <>
    <div className="flex flex-col min-h-screen" style={{ background: `linear-gradient(135deg, ${bgColor} 0%, #e2d1c3 100%)` }}>
      {/* Selo de Segurança no topo (colado na borda superior) */}
      {checkout.security_badge_active && (
        <div 
          className="flex items-center justify-center gap-2 py-3 px-4 w-full"
          style={{ backgroundColor: checkout.security_badge_color || '#22c55e' }}
        >
          {(() => { const BadgeIcon = getSecurityBadgeIcon(checkout.security_badge_icon); return <BadgeIcon className="w-5 h-5 text-white" />; })()}
          <span className="text-white font-semibold uppercase text-sm tracking-wide">
            {checkout.security_badge_text || 'Compra 100% Segura'}
          </span>
        </div>
      )}

      {/* Timer de Urgência - abaixo do selo, acima do card */}
      {checkout.urgency_active && (
        <div className="flex items-center justify-center py-3 px-4 w-full">
          <CountdownTimer 
            initialMinutes={checkout.urgency_minutes || 15} 
            message={checkout.urgency_message || 'Oferta expira em:'}
          />
        </div>
      )}

      <div className="flex flex-col items-center pt-3 px-6 pb-6 flex-1">
        <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl" style={{
        border: `1px solid ${primaryColor}20`,
        boxShadow: '0 10px 40px rgba(0, 0, 0, 0.12)'
      }}>
        {/* Banner */}
        {checkout.banner_url && (
          <div className="w-full overflow-hidden">
            <img 
              src={checkout.banner_url} 
              alt="Banner" 
              className="w-full h-auto object-cover"
              style={{ maxHeight: '300px' }}
            />
          </div>
        )}

        {/* Produto */}
        <div className="p-5 border-b" style={{ background: `linear-gradient(to right, ${primaryColor}15, ${primaryColor}05)`, borderColor: `${primaryColor}30` }}>
          <p className="text-sm tracking-wide mb-3" style={{ color: textColor }}>
            VOCÊ ESTÁ ADQUIRINDO:
          </p>
          <div className="flex items-center gap-4">
            {(checkout.product_image_url || checkout.logo_url) ? (
              <div className={`flex items-center justify-center overflow-hidden flex-shrink-0 ${hasTransparency === false ? 'h-16 w-16 rounded border border-gray-200' : ''}`}>
                <img 
                  ref={productImageRef}
                  src={checkout.product_image_url || checkout.logo_url} 
                  alt="Logo" 
                  className={hasTransparency === false ? "w-full h-full object-cover" : "h-16 w-auto max-w-[80px] object-contain drop-shadow-md"}
                  crossOrigin="anonymous"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    const isTransparent = checkImageTransparency(img);
                    setHasTransparency(isTransparent);
                  }}
                />
              </div>
            ) : (
              <div className="h-16 w-16 rounded flex items-center justify-center flex-shrink-0" style={{ backgroundColor: primaryColor }}>
                <Crown className="w-8 h-8" style={{ color: '#000' }} />
              </div>
            )}
            <div className="flex-1">
              <p className="font-extrabold text-2xl leading-tight" style={{ color: primaryColor }}>
                {checkout.name}
              </p>
              <p className="font-extrabold text-xl leading-tight flex items-center gap-2" style={{ color: primaryColor }}>
                {originalPrice !== null && originalPrice > checkout.price && (
                  <span className="text-sm line-through opacity-60 font-semibold">
                    {formatCurrency(originalPrice)}
                  </span>
                )}
                {formatCurrency(checkout.price)}
              </p>
            </div>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={(e) => { e.preventDefault(); handlePayment(); }} className="p-6 space-y-6">
          {/* Dados Pessoais */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-4">
              <div className="flex items-center justify-center w-7 h-7 rounded-full font-bold text-xs" style={{ backgroundColor: primaryColor, color: '#fff' }}>
                1
              </div>
              <h2 className="font-bold text-lg" style={{ color: textColor }}>Dados Pessoais</h2>
            </div>
            
            <div className="space-y-3">
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                </div>
                <Input
                  type="text"
                  placeholder="Nome Completo"
                  required
                  value={customerData.name}
                  onChange={(e) => setCustomerData({...customerData, name: e.target.value})}
                  className="pl-11 h-12 rounded-lg border border-gray-200 focus:border-2 transition-all"
                  style={{ 
                    backgroundColor: '#fff',
                    color: textColor,
                    borderColor: '#e5e7eb'
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = primaryColor;
                    e.target.style.boxShadow = `0 0 0 3px ${primaryColor}20`;
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = '#e5e7eb';
                    e.target.style.boxShadow = 'none';
                  }}
                />
              </div>

              {/* Campo Email - condicional */}
              {checkout?.show_email_field !== false && (
                <div className="relative">
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <Input
                    type="email"
                    placeholder="Seu E-mail"
                    required
                    value={customerData.email}
                    onChange={(e) => setCustomerData({...customerData, email: e.target.value})}
                    className="pl-11 h-12 rounded-lg border border-gray-200 focus:border-2 transition-all"
                    style={{ 
                      backgroundColor: '#fff',
                      color: textColor,
                      borderColor: '#e5e7eb'
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = primaryColor;
                      e.target.style.boxShadow = `0 0 0 3px ${primaryColor}20`;
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#e5e7eb';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </div>
              )}

              {/* Campo Telefone - condicional */}
              {checkout?.show_phone_field !== false && (
                <div className="relative">
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                    </svg>
                  </div>
                  <Input
                    type="tel"
                    placeholder="9xxxxxxxx"
                    required
                    maxLength={9}
                    pattern="[9][0-9]{8}"
                    value={customerData.phone}
                    onChange={(e) => setCustomerData({...customerData, phone: e.target.value})}
                    className="pl-11 h-12 rounded-lg border border-gray-200 focus:border-2 transition-all"
                    style={{ 
                      backgroundColor: '#fff',
                      color: textColor,
                      borderColor: '#e5e7eb'
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = primaryColor;
                      e.target.style.boxShadow = `0 0 0 3px ${primaryColor}20`;
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#e5e7eb';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Pagamento */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-3">
              <div className="flex items-center justify-center w-7 h-7 rounded-full font-bold text-xs" style={{ backgroundColor: primaryColor, color: '#fff' }}>
                2
              </div>
              <h2 className="font-bold text-lg" style={{ color: textColor }}>Dados de Pagamento</h2>
            </div>
            
            {!selectedPaymentMethod && (
              <p className="text-xs text-gray-400 mb-3">
                Selecione um método de pagamento abaixo.
              </p>
            )}
            
            <>
                {/* Cards de seleção lado a lado */}
                <div className={`grid gap-3 ${(checkout.payment_method === 'both' || !checkout.payment_method) ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {/* Opção Referência */}
                  {(checkout.payment_method === 'reference' || checkout.payment_method === 'both' || !checkout.payment_method) && (
                  <div 
                    onClick={() => setSelectedPaymentMethod('reference')}
                    className="p-4 rounded-xl flex flex-col items-center gap-2 cursor-pointer transition-all"
                    style={{ 
                      backgroundColor: '#fff',
                      border: selectedPaymentMethod === 'reference' ? `1.5px solid ${primaryColor}` : '1px solid #e8e8e8',
                      boxShadow: selectedPaymentMethod === 'reference' ? `0 2px 8px ${primaryColor}15` : '0 1px 3px rgba(0,0,0,0.04)'
                    }}
                  >
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-blue-50 flex items-center justify-center">
                      <img 
                        src="https://noticiasangola.free.nf/wp-content/uploads/2025/04/REFNew.png" 
                        alt="Referência" 
                        className="w-10 h-10 object-contain"
                      />
                    </div>
                    <span className="text-sm font-medium" style={{ color: '#1a1a1a' }}>Referência</span>
                  </div>
                  )}

                  {/* Opção Express */}
                  {(checkout.payment_method === 'express' || checkout.payment_method === 'both' || !checkout.payment_method) && (
                  <div 
                    onClick={() => setSelectedPaymentMethod('express')}
                    className="p-4 rounded-xl flex flex-col items-center gap-2 cursor-pointer transition-all"
                    style={{ 
                      backgroundColor: '#fff',
                      border: selectedPaymentMethod === 'express' ? `1.5px solid ${primaryColor}` : '1px solid #e8e8e8',
                      boxShadow: selectedPaymentMethod === 'express' ? `0 2px 8px ${primaryColor}15` : '0 1px 3px rgba(0,0,0,0.04)'
                    }}
                  >
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-orange-50 flex items-center justify-center">
                      <img 
                        src={expressPaymentImg} 
                        alt="Express" 
                        className="w-10 h-10 object-contain"
                      />
                    </div>
                    <span className="text-sm font-medium" style={{ color: '#1a1a1a' }}>Express</span>
                  </div>
                  )}
                </div>

                {/* Descrição do método selecionado */}
                {selectedPaymentMethod && (
                  <div 
                    className="flex items-start gap-2 p-3 rounded-lg"
                    style={{ backgroundColor: `${primaryColor}08`, borderLeft: `3px solid ${primaryColor}` }}
                  >
                    <Zap className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: primaryColor }} />
                    <div className="flex-1">
                      <p className="text-sm font-semibold" style={{ color: primaryColor }}>
                        {selectedPaymentMethod === 'express' ? 'Pagamento por Express' : 'Pagamento por Referência Bancária'}
                      </p>
                      <p className="text-xs" style={{ color: '#666' }}>
                        {selectedPaymentMethod === 'express' 
                          ? 'Pagamento Rápido e Seguro via Multicaixa Express'
                          : 'Você receberá uma referência para o pagamento'}
                      </p>
                    </div>
                  </div>
                )}
              </>
            
          </div>

          {/* OrderBumps */}
          {orderBumps.length > 0 && (
            <div className="space-y-3">
              <div className="space-y-1 mb-4">
                <h3 className="text-base font-bold uppercase" style={{ color: '#1a1a1a' }}>
                  APROVEITE ESTAS OFERTAS ESPECIAIS
                </h3>
                <p className="text-xs" style={{ color: '#666' }}>
                  75% dos clientes adicionam este item
                </p>
              </div>
              
              <div className="space-y-3">
                {orderBumps.map((bump) => (
                  <label 
                    key={bump.id} 
                    className="block cursor-pointer transition-all duration-200" 
                    style={{ 
                      border: `2px dashed ${selectedBumps.includes(bump.id) ? primaryColor : '#d1d5db'}`,
                      backgroundColor: '#fff',
                      borderRadius: '12px',
                      padding: '16px'
                    }}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={selectedBumps.includes(bump.id)}
                        onChange={() => toggleOrderBump(bump.id)}
                        className="mt-1 w-5 h-5 flex-shrink-0 cursor-pointer border-2 rounded"
                        style={{ accentColor: primaryColor }}
                      />
                      
                      <div className="w-14 h-14 flex-shrink-0 rounded-lg flex items-center justify-center overflow-hidden">
                        {bump.icon ? (
                          <img 
                            src={bump.icon} 
                            alt={bump.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Shield className="w-8 h-8" style={{ color: primaryColor }} />
                        )}
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-base leading-tight mb-1" style={{ color: '#1a1a1a' }}>
                          {bump.name}
                        </p>
                        <p className="text-sm leading-relaxed mb-2" style={{ color: '#666' }}>
                          {bump.description}
                        </p>
                        {bump.price_trigger_active && bump.anchor_price ? (
                          <p className="font-bold text-base">
                            <span style={{ color: '#ef4444', textDecoration: 'line-through' }}>
                              {formatCurrency(bump.anchor_price)}
                            </span>
                            <span style={{ color: '#666' }}> por apenas </span>
                            <span style={{ color: primaryColor }}>
                              {formatCurrency(bump.value)}
                            </span>
                          </p>
                        ) : (
                          <p className="font-bold text-base" style={{ color: primaryColor }}>
                            +{formatCurrency(bump.value)}
                          </p>
                        )}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Total */}
          <div className="p-4 rounded-xl" style={{ 
            backgroundColor: `${primaryColor}08`,
            border: `2px solid ${primaryColor}30`
          }}>
            <div className="flex justify-between items-center">
              <span className="font-bold text-lg" style={{ color: textColor }}>Valor Total</span>
              <span className="font-extrabold text-2xl" style={{ color: primaryColor }}>{formatCurrency(calculateTotal())}</span>
            </div>
          </div>

          {/* Botão */}
          <button
            type="submit"
            disabled={loading || !customerData.name.trim() || (checkout?.show_email_field !== false && !customerData.email.trim()) || (checkout?.show_phone_field !== false && !customerData.phone.trim()) || !selectedPaymentMethod}
            className="w-full py-4 rounded-xl shadow-xl font-bold text-base transition-all hover:shadow-2xl hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: `linear-gradient(135deg, ${buttonColor}, ${buttonColor}DD)`,
              color: '#fff'
            }}
          >
            {loading ? (
              <span className="flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                Processando...
              </span>
            ) : (
              checkout.button_text && checkout.button_text !== 'Gerar referência de pagamento' 
                ? checkout.button_text 
                : (!selectedPaymentMethod || selectedPaymentMethod === 'reference' ? 'Gerar referência de pagamento' : 'Pagar via Multicaixa Express')
            )}
          </button>

          {/* Stripe — Pagamento internacional (cartão) */}
          {checkout.stripe_enabled && checkout.stripe_price && (
            <>
              <div className="flex items-center gap-3 my-2">
                <div className="flex-1 h-px" style={{ backgroundColor: `${primaryColor}30` }} />
                <span className="text-xs uppercase tracking-wider" style={{ color: `${textColor}80` }}>ou</span>
                <div className="flex-1 h-px" style={{ backgroundColor: `${primaryColor}30` }} />
              </div>
              <button
                type="button"
                onClick={() => {
                  const offers = selectedBumps.length ? `?offers=${selectedBumps.join(",")}` : "";
                  window.location.href = `/checkout/${checkout.id}/international${offers}`;
                }}
                className="w-full py-4 rounded-xl shadow-lg font-bold text-base transition-all hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2"
                style={{ background: 'linear-gradient(135deg, #635bff, #4f46e5)', color: '#fff' }}
              >
                🌍 Pagar com cartão internacional ({checkout.stripe_currency} {Number(checkout.stripe_price).toFixed(2)})
              </button>
              <p className="text-center text-xs" style={{ color: `${textColor}70` }}>
                Visa · Mastercard · Amex · Apple Pay · Google Pay · Link
              </p>
            </>
          )}
        </form>

        {/* Footer */}
        <div className="text-center text-xs p-3 border-t" style={{ color: `${textColor}70`, borderColor: `${primaryColor}20` }}>
          {checkout.product_image_url ? (
            <img src={checkout.product_image_url} alt="Imagem do Produto" className="h-5 mx-auto mb-2 opacity-80" />
          ) : checkout.logo_url ? (
            <img src={checkout.logo_url} alt="Logo" className="h-5 mx-auto mb-2 opacity-80" />
          ) : null}
          <p>Ao finalizar a compra, nós garantimos a sua segurança conforme os nossos Termos e Política de Privacidade.</p>
        </div>
      </div>

      {/* Seção de Depoimentos - Nova seção separada */}
      {testimonials.length > 0 && (
        <div 
          className="w-full max-w-md mx-auto mt-8 p-8 rounded-3xl shadow-2xl"
          style={{ backgroundColor: bgColor }}
        >
          <h2 
            className="text-2xl font-bold text-center mb-8"
            style={{ color: primaryColor }}
          >
            Feedback dos nossos clientes:
          </h2>
          
          <div className="space-y-6">
            {testimonials.map((testimonial) => (
              <div
                key={testimonial.id}
                className="bg-white rounded-2xl p-6 shadow-lg"
                style={{ 
                  borderLeft: `4px solid ${primaryColor}`
                }}
              >
                {/* Foto do Cliente */}
                <div className="flex justify-center mb-4">
                  <div 
                    className="w-20 h-20 rounded-full border-4 shadow-xl flex items-center justify-center overflow-hidden"
                    style={{ 
                      borderColor: primaryColor,
                      backgroundColor: `${primaryColor}20`
                    }}
                  >
                    {testimonial.photo ? (
                      <img 
                        src={testimonial.photo} 
                        alt={testimonial.name} 
                        className="w-full h-full object-cover" 
                      />
                    ) : (
                      <span 
                        className="text-3xl font-bold"
                        style={{ color: primaryColor }}
                      >
                        {testimonial.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                </div>
                
                {/* Estrelas */}
                <div className="flex justify-center gap-1 mb-4">
                  {[...Array(testimonial.rating)].map((_, i) => (
                    <svg 
                      key={i} 
                      xmlns="http://www.w3.org/2000/svg" 
                      width="20" 
                      height="20" 
                      viewBox="0 0 24 24" 
                      fill="#f97316"
                      stroke="#f97316" 
                      strokeWidth="2" 
                      strokeLinecap="round" 
                      strokeLinejoin="round"
                    >
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                    </svg>
                  ))}
                </div>
                
                {/* Texto do Depoimento */}
                <p 
                  className="text-sm text-center mb-6 italic leading-relaxed"
                  style={{ color: `${textColor}dd` }}
                >
                  "{testimonial.text}"
                </p>
                
                {/* Nome e Profissão */}
                <div className="flex justify-center">
                  <div 
                    className="rounded-full py-2 px-6 inline-block"
                    style={{ 
                      backgroundColor: primaryColor,
                      color: '#fff'
                    }}
                  >
                    <p className="font-bold text-sm">{testimonial.name}</p>
                    {testimonial.profession && (
                      <p className="text-xs opacity-90">{testimonial.profession}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Security Icons */}
      <div className="flex items-center justify-center gap-6 py-6 mt-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5" style={{ color: primaryColor }} />
          <span className="text-sm font-medium" style={{ color: textColor }}>
            Pagamento Seguro
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5" style={{ color: primaryColor }} />
          <span className="text-sm font-medium" style={{ color: textColor }}>
            Dados Protegidos
          </span>
        </div>
      </div>

      {/* Ebook Download Success Dialog - Custom Overlay */}
      {showEbookDownloadDialog && (
        <div 
          className="fixed inset-0 z-[99999] flex items-center justify-center"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)'
          }}
          onClick={() => setShowEbookDownloadDialog(false)}
        >
          <div 
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 p-8 animate-in zoom-in duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center">
              <div className="mx-auto w-24 h-24 rounded-full bg-green-100 flex items-center justify-center mb-6 animate-bounce">
                <Check className="w-12 h-12 text-green-600" strokeWidth={3} />
              </div>
              <h2 className="text-3xl font-bold mb-4 text-gray-900">
                Download Iniciado!
              </h2>
              <p className="text-lg text-gray-600 mb-8">
                O download do seu produto já foi iniciado. Verifique a pasta de downloads do seu navegador.
              </p>
              <button
                onClick={() => setShowEbookDownloadDialog(false)}
                className="w-full py-4 rounded-xl text-white font-bold text-lg shadow-lg hover:shadow-xl transition-all"
                style={{ 
                  backgroundColor: checkout?.color_button || '#10b981',
                  transform: 'translateY(0)',
                }}
                onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
                onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Purchase Notification Popup */}
      {showNotification && currentNotification && (
        <div 
          className={`fixed bottom-6 left-6 z-50 transition-all duration-500 ${
            isNotificationExiting 
              ? 'opacity-0 translate-x-[-20px]' 
              : 'opacity-100 translate-x-0 animate-in slide-in-from-left'
          }`}
          style={{
            maxWidth: '450px',
          }}
        >
          <div 
            className="rounded-lg shadow-lg px-4 py-2.5 flex items-center gap-3 border backdrop-blur-sm"
            style={{
              backgroundColor: `${bgColor}f5`,
              borderColor: `${primaryColor}40`,
            }}
          >
            <div 
              className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              <Check className="w-5 h-5 text-white" strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <p 
                className="font-semibold text-sm leading-tight"
                style={{ color: textColor }}
              >
                {currentNotification.customer_name}
              </p>
              <p 
                className="text-xs leading-tight mt-0.5"
                style={{ color: `${textColor}cc` }}
              >
                {currentNotification.notification_text}
              </p>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
    {exitPopupNode}
    </>
  );
};

export default PublicCheckout;
export const Route = createFileRoute("/checkout/$checkoutId")({
  ssr: false,
  head: () => ({ meta: [{ title: "Checkout | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Checkout | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: PublicCheckout,
});
