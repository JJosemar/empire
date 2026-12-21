import { useState, useEffect, useRef, useMemo, useImperativeHandle, forwardRef } from "react";
import { useParams, useSearchParams } from "@/lib/navigation";
import { Check, Lock, User, Mail, Phone, Zap, Loader2, Copy, Info, Upload, ShieldCheck, Star, Clock, X, MessageCircle, Shield } from "lucide-react";
import { getSecurityBadgeIcon } from "@/lib/securityBadgeIcons";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SplashedPushNotifications, SplashedPushNotificationsHandle } from "@/components/ui/splashed-push-notifications";
import expressPaymentImgAsset from "@/assets/express-payment.webp.asset.json";
const expressPaymentImg = expressPaymentImgAsset.url;
import { loadStripe, Stripe as StripeJs } from "@stripe/stripe-js";
import { Elements, PaymentElement, AddressElement, useStripe, useElements } from "@stripe/react-stripe-js";

// Embedded Stripe form rendered inside Section 2 of CheckoutTheme2 for international checkouts.
// Exposes a `submit()` method via ref so the theme's main "Finalizar" button can trigger payment.
type IntlStripeFormHandle = { submit: () => Promise<void> };
const IntlStripeForm = forwardRef<IntlStripeFormHandle, {
  checkoutId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  selectedOffers: string[];
  trackingParams: Record<string, string | null>;
  onProcessing: (v: boolean) => void;
}>(function IntlStripeForm(props, ref) {
  const stripe = useStripe();
  const elements = useElements();

  useImperativeHandle(ref, () => ({
    submit: async () => {
      if (!stripe || !elements) {
        toast.error("Pagamento ainda a carregar, tente novamente.");
        return;
      }
      props.onProcessing(true);
      try {
        const { error: submitErr } = await elements.submit();
        if (submitErr) {
          toast.error(submitErr.message || "Falha na validação do pagamento");
          props.onProcessing(false);
          return;
        }
        const { data, error: fnError } = await supabase.functions.invoke("stripe-international-intent", {
          body: {
            checkoutId: props.checkoutId,
            customerName: props.customerName,
            customerEmail: props.customerEmail,
            customerPhone: props.customerPhone,
            selectedOffers: props.selectedOffers,
            trackingParams: props.trackingParams,
          },
        });
        if (fnError || !data?.clientSecret) {
          toast.error(data?.error || fnError?.message || "Erro ao iniciar pagamento");
          props.onProcessing(false);
          return;
        }
        const { error, paymentIntent } = await stripe.confirmPayment({
          elements,
          clientSecret: data.clientSecret,
          confirmParams: { return_url: `${window.location.origin}/payment-confirmation?tx=${data.transactionId}` },
          redirect: "if_required",
        });
        if (error) {
          toast.error(error.message || "Pagamento falhou");
          props.onProcessing(false);
          return;
        }
        if (paymentIntent && (paymentIntent.status === "succeeded" || paymentIntent.status === "processing")) {
          window.location.href = `/payment-confirmation?tx=${data.transactionId}`;
        } else {
          props.onProcessing(false);
        }
      } catch (e: any) {
        toast.error(e?.message || "Erro inesperado");
        props.onProcessing(false);
      }
    },
  }));

  return (
    <div className="space-y-4">
      <PaymentElement options={{ layout: "tabs" }} />
      <AddressElement options={{ mode: "billing", defaultValues: { name: props.customerName } as any }} />
    </div>
  );
});

interface Testimonial {
  id: string;
  name: string;
  text: string;
  rating: number;
  photo?: string;
  profession?: string;
}

interface PurchaseNotification {
  id: string;
  customer_name: string;
  notification_text: string;
  display_duration_seconds: number;
  interval_seconds: number;
}

interface Upsell {
  id: string;
  active: boolean;
  condition: string;
  product_url: string;
  delay_seconds: number;
  title: string;
}

interface CheckoutTheme2Props {
  checkout: any;
  offers?: any[];
  orderBumps?: any[];
  upsells?: Upsell[];
  testimonials?: Testimonial[];
  purchaseNotifications?: PurchaseNotification[];
  isMockup?: boolean;
  onPaymentComplete?: (data: { customerData: any; selectedOffers: string[]; totalAmount: number }) => void;
}

export const CheckoutTheme2 = ({ checkout, offers = [], orderBumps = [], upsells = [], testimonials = [], purchaseNotifications = [], isMockup = false, onPaymentComplete }: CheckoutTheme2Props) => {
  const isInternational = !!checkout?.is_international;
  const baseCurrency = (checkout?.stripe_currency || 'USD').toUpperCase();
  const intlPrice = Number(checkout?.stripe_price || 0);
  const autoCurrencyConversion = !!checkout?.auto_currency_conversion;

  // Display currency state — defaults to base. May change after geo detection.
  const [displayCurrency, setDisplayCurrency] = useState<string>(baseCurrency);
  const [displayRate, setDisplayRate] = useState<number>(1); // base -> display

  // Country code -> ISO currency mapping (most common). Fallback to base.
  const COUNTRY_TO_CURRENCY: Record<string, string> = {
    US: 'USD', CA: 'CAD', GB: 'GBP', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CN: 'CNY',
    BR: 'BRL', MX: 'MXN', AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', UY: 'UYU',
    PT: 'EUR', ES: 'EUR', FR: 'EUR', DE: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR',
    IE: 'EUR', AT: 'EUR', GR: 'EUR', FI: 'EUR', LU: 'EUR',
    CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', HU: 'HUF',
    RO: 'RON', BG: 'BGN', TR: 'TRY', RU: 'RUB', UA: 'UAH',
    ZA: 'ZAR', NG: 'NGN', EG: 'EGP', MA: 'MAD', KE: 'KES', GH: 'GHS',
    AE: 'AED', SA: 'SAR', IL: 'ILS', IN: 'INR', PK: 'PKR', BD: 'BDT',
    SG: 'SGD', HK: 'HKD', TW: 'TWD', KR: 'KRW', TH: 'THB', VN: 'VND', ID: 'IDR',
    PH: 'PHP', MY: 'MYR', AO: 'AOA', MZ: 'MZN', CV: 'CVE',
  };

  useEffect(() => {
    if (!isInternational || !autoCurrencyConversion || isMockup) return;
    let cancelled = false;

    (async () => {
      try {
        // 1) Detect visitor country via free IP geo (no key required).
        let country: string | null = null;
        try {
          const geoRes = await fetch('https://ipapi.co/json/', { cache: 'no-store' });
          if (geoRes.ok) {
            const geo = await geoRes.json();
            country = (geo?.country_code || geo?.country || '').toString().toUpperCase() || null;
          }
        } catch (_) {}

        // 2) Fallback: derive country from browser locale (e.g. "pt-BR" -> "BR").
        if (!country) {
          const loc = (navigator.language || 'en-US').split('-');
          country = (loc[1] || '').toUpperCase() || null;
        }

        const target = (country && COUNTRY_TO_CURRENCY[country]) || baseCurrency;
        if (!target || target === baseCurrency) return;

        // 3) Fetch FX rate base -> target (free, no key).
        const fxRes = await fetch(`https://open.er-api.com/v6/latest/${baseCurrency}`, { cache: 'no-store' });
        if (!fxRes.ok) return;
        const fx = await fxRes.json();
        const rate = fx?.rates?.[target];
        if (!rate || typeof rate !== 'number') return;

        if (!cancelled) {
          setDisplayCurrency(target);
          setDisplayRate(rate);
        }
      } catch (e) {
        console.warn('Auto currency conversion failed:', e);
      }
    })();

    return () => { cancelled = true; };
  }, [isInternational, autoCurrencyConversion, baseCurrency, isMockup]);

  // Load Stripe publishable key for the embedded international form
  useEffect(() => {
    if (!isInternational || isMockup || !checkout?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("stripe-international-intent", {
          body: { checkoutId: checkout.id, keyOnly: true },
        });
        if (cancelled || error || !data?.publishableKey) return;
        setStripePromise(loadStripe(data.publishableKey));
        setStripeReady(true);
      } catch (e) {
        console.warn("Falha a carregar Stripe:", e);
      }
    })();
    return () => { cancelled = true; };
  }, [isInternational, isMockup, checkout?.id]);


  const intlCurrency = displayCurrency;
  const formatIntl = (v: number) => {
    if (!Number.isFinite(v)) return `${displayCurrency} 0.00`;
    const converted = v * displayRate;
    try {
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: displayCurrency, currencyDisplay: 'code', minimumFractionDigits: 2 }).format(converted);
    } catch {
      return `${displayCurrency} ${converted.toFixed(2)}`;
    }
  };
  const [searchParams] = useSearchParams();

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
    try { sessionStorage.setItem('empire_tracking', JSON.stringify(captured)); } catch (_) {}
    console.log('📊 CheckoutTheme2 immediate tracking capture:', captured);
  }

  // Helper: read cookie by name
  const getCookie = (name: string): string | null => {
    const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : null;
  };

  // Helper: read tracking param with priority: initialRef > sessionStorage > cookies > URL
  const getUtmParam = (param: string): string | null => {
    const fromRef = initialTrackingRef.current?.[param];
    if (fromRef) return fromRef;
    try {
      const stored = JSON.parse(sessionStorage.getItem('empire_tracking') || '{}');
      if (stored[param]) return stored[param];
    } catch (_) {}
    const fromCookie = getCookie(`utmify_${param}`) || getCookie(`__utmify_${param}`);
    if (fromCookie) return fromCookie;
    const fromUrl = new URLSearchParams(window.location.search).get(param);
    if (fromUrl) return fromUrl;
    return null;
  };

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
    const fbclid = getUtmParam('fbclid');
    if (fbclid) params.fbclid = fbclid;
    const hasAny = Object.values(params).some(v => v !== null && v !== undefined);
    if (!hasAny) {
      params.utm_source = 'direct';
    }
    console.log('📊 CheckoutTheme2 tracking params:', params);
    return params;
  };
  // Cores configuráveis
  const highlightColor = checkout?.color_highlight || '#F97316';
  const buttonColor = checkout?.color_button || '#F97316';
  
  const [selectedOffers, setSelectedOffers] = useState<string[]>([]);
  const [lastTransactionId, setLastTransactionId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [stripePromise, setStripePromise] = useState<Promise<StripeJs | null> | null>(null);
  const [stripeReady, setStripeReady] = useState(false);
  const intlFormRef = useRef<IntlStripeFormHandle>(null);
  const [currentStep, setCurrentStep] = useState<'form' | 'payment'>('form');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(10 * 60);
  const [paymentTimerStarted, setPaymentTimerStarted] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [canUpload, setCanUpload] = useState(false);
  const [uploadDelay, setUploadDelay] = useState(0);
  const [hasTransparency, setHasTransparency] = useState<boolean | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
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
  const { checkoutId } = useParams();

  // Purchase Notifications state
  const splashedNotifRef = useRef<SplashedPushNotificationsHandle>(null);
  const notificationIndexRef = useRef(0);

  // Urgency timer state
  const [urgencyTimeLeft, setUrgencyTimeLeft] = useState(0);

  // Initialize urgency timer
  useEffect(() => {
    if (checkout?.urgency_active && checkout?.urgency_minutes) {
      setUrgencyTimeLeft(checkout.urgency_minutes * 60);
    }
  }, [checkout?.urgency_active, checkout?.urgency_minutes]);

  // Urgency countdown
  useEffect(() => {
    if (!checkout?.urgency_active || urgencyTimeLeft <= 0) return;

    const timer = setInterval(() => {
      setUrgencyTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [checkout?.urgency_active, urgencyTimeLeft > 0]);

  // Purchase notifications cycle using SplashedPushNotifications
  useEffect(() => {
    if (!purchaseNotifications || purchaseNotifications.length === 0) return;

    const showNextNotification = () => {
      const notification = purchaseNotifications[notificationIndexRef.current];
      splashedNotifRef.current?.createNotification(
        'success',
        notification.customer_name,
        notification.notification_text
      );
      notificationIndexRef.current = (notificationIndexRef.current + 1) % purchaseNotifications.length;
    };

    // Initial delay before first notification
    const initialDelay = setTimeout(() => {
      showNextNotification();
    }, 3000);

    // Set up interval for subsequent notifications
    const interval = setInterval(() => {
      showNextNotification();
    }, (purchaseNotifications[0]?.interval_seconds || 30) * 1000);

    return () => {
      clearTimeout(initialDelay);
      clearInterval(interval);
    };
  }, [purchaseNotifications]);

  const formatUrgencyTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Customer data state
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
    }
  }, [checkout]);

  // Payment data state
  const [paymentData, setPaymentData] = useState({
    entity: "",
    reference: "",
    totalAmount: 0
  });

  // Scroll to top when entering payment step
  useEffect(() => {
    if (currentStep === 'payment') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentStep]);

  // Timer para a etapa de pagamento - baseado em timestamp
  useEffect(() => {
    if (currentStep !== 'payment' || !checkout?.id) return;
    
    const timerStorageKey = `checkout_theme2_timer_${checkout.id}`;
    const timerDuration = checkout?.cronometro_segundos || 600;
    
    // Inicializar ou recuperar timer
    if (!paymentTimerStarted) {
      const stored = sessionStorage.getItem(timerStorageKey);
      if (stored) {
        const { startTime, duration } = JSON.parse(stored);
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const remaining = duration - elapsed;
        if (remaining > 0) {
          setTimeLeft(remaining);
        } else {
          setTimeLeft(0);
          sessionStorage.removeItem(timerStorageKey);
        }
      } else {
        // Criar novo timer
        sessionStorage.setItem(timerStorageKey, JSON.stringify({
          startTime: Date.now(),
          duration: timerDuration
        }));
        setTimeLeft(timerDuration);
      }
      setPaymentTimerStarted(true);
    }
    
    const timer = setInterval(() => {
      const stored = sessionStorage.getItem(timerStorageKey);
      if (stored) {
        const { startTime, duration } = JSON.parse(stored);
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const remaining = duration - elapsed;
        if (remaining > 0) {
          setTimeLeft(remaining);
        } else {
          setTimeLeft(0);
          sessionStorage.removeItem(timerStorageKey);
          clearInterval(timer);
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [currentStep, checkout?.id, checkout?.cronometro_segundos, paymentTimerStarted]);

  // Delay para liberar o botão de upload - baseado em timestamp
  useEffect(() => {
    if (currentStep !== 'payment' || !checkout?.id) return;
    
    const delayStorageKey = `checkout_theme2_delay_${checkout.id}`;
    
    // Reset upload state when entering payment step
    setCanUpload(false);
    
    // Get delay from checkout config (default 15 seconds)
    // Se delay_botao_ms === 0, liberar upload imediatamente
    const delayMs = checkout?.delay_botao_ms ?? 15000;
    if (delayMs === 0) {
      setUploadDelay(0);
      setCanUpload(true);
      return;
    }
    
    const delaySeconds = Math.ceil(delayMs / 1000);
    
    // Verificar se existe delay guardado
    const stored = sessionStorage.getItem(delayStorageKey);
    if (stored) {
      const { startTime, duration } = JSON.parse(stored);
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remaining = duration - elapsed;
      if (remaining > 0) {
        setUploadDelay(remaining);
      } else {
        setUploadDelay(0);
        setCanUpload(true);
        sessionStorage.removeItem(delayStorageKey);
        return;
      }
    } else {
      // Criar novo delay
      sessionStorage.setItem(delayStorageKey, JSON.stringify({
        startTime: Date.now(),
        duration: delaySeconds
      }));
      setUploadDelay(delaySeconds);
    }
    
    delayIntervalRef.current = setInterval(() => {
      const storedDelay = sessionStorage.getItem(delayStorageKey);
      if (storedDelay) {
        const { startTime, duration } = JSON.parse(storedDelay);
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const remaining = duration - elapsed;
        if (remaining > 0) {
          setUploadDelay(remaining);
        } else {
          setUploadDelay(0);
          setCanUpload(true);
          sessionStorage.removeItem(delayStorageKey);
          if (delayIntervalRef.current) {
            clearInterval(delayIntervalRef.current);
          }
        }
      }
    }, 1000);

    return () => {
      if (delayIntervalRef.current) {
        clearInterval(delayIntervalRef.current);
      }
    };
  }, [currentStep, checkout?.id, checkout?.delay_botao_ms]);

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    toast.success("Copiado com sucesso!");
    setTimeout(() => setCopiedField(null), 2000);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return {
      minutes: mins.toString().padStart(2, '0'),
      seconds: secs.toString().padStart(2, '0')
    };
  };

  const time = formatTime(timeLeft);

  const toggleOffer = (offerId: string) => {
    setSelectedOffers(prev => 
      prev.includes(offerId) 
        ? prev.filter(id => id !== offerId)
        : [...prev, offerId]
    );
  };

  const productPrice = checkout?.price || 0;
  const basePrice = isInternational ? intlPrice : productPrice;
  const productName = checkout?.name || "Produto";

  const formatCheckoutPrice = (value: number) => {
    if (isInternational) return formatIntl(value);
    return `${value.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} kz`;
  };

  // Use real orderBumps from props, fallback to empty for non-mockup
  const displayOffers = isMockup && orderBumps.length === 0 ? [
    { id: "1", name: "Acesso Vitalício", value: 5.90, anchor_price: 11.80 },
    { id: "2", name: "Oferta Especial", value: 5.90, anchor_price: 11.80 },
  ] : orderBumps;

  // Calculate total with selected offers
  const calculateTotal = () => {
    const bumpsTotal = displayOffers
      .filter(bump => selectedOffers.includes(bump.id))
      .reduce((sum, bump) => sum + (bump.value || 0), 0);
    return basePrice + bumpsTotal;
  };

  const totalAmount = calculateTotal();

  // Validate form data
  const validateForm = () => {
    const showEmail = checkout?.show_email_field !== false;
    // No internacional, telefone nunca é obrigatório (Stripe basta nome + email)
    const showPhone = !isInternational && checkout?.show_phone_field !== false;

    if (!customerData.name.trim()) {
      toast.error("Por favor, preencha o nome completo");
      return false;
    }

    // No internacional o e-mail é sempre obrigatório (Stripe precisa para recibo)
    if ((isInternational || showEmail) && !customerData.email.trim()) {
      toast.error("Por favor, preencha o e-mail");
      return false;
    }

    if ((isInternational || showEmail) && customerData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerData.email)) {
      toast.error("Por favor, insira um e-mail válido");
      return false;
    }

    if (showPhone && !customerData.phone.trim()) {
      toast.error("Por favor, preencha o número de telefone");
      return false;
    }

    if (showPhone && customerData.phone && !/^9[0-9]{8}$/.test(customerData.phone)) {
      toast.error("O número deve começar com 9 e ter 9 dígitos");
      return false;
    }

    return true;
  };

  // Handle form submission
  const handleSubmit = async () => {
    if (isMockup) {
      setCurrentStep('payment');
      setTimeLeft(10 * 60);
      return;
    }

    if (!validateForm()) return;

    // 🌍 Internacional: delega para o Stripe Elements embutido na Seção 2
    if (isInternational) {
      if (!intlFormRef.current) {
        toast.error("Formulário de pagamento ainda a carregar...");
        return;
      }
      await intlFormRef.current.submit();
      return;
    }

    setIsProcessing(true);

    try {
      // Simulate processing delay
      await new Promise(resolve => setTimeout(resolve, 2000));

      const emailValue = checkout?.show_email_field !== false ? customerData.email : 'nao-informado@checkout.local';
      const phoneValue = checkout?.show_phone_field !== false ? customerData.phone : '900000000';

      const trackingParams = buildTrackingParams();
      const hasTracking = true;

      // Check if Empire Pay is active - use redirect flow
      if (checkout?.use_empire_pay) {
        console.log("🏦 Empire Pay active - calling edge function to create transaction and get form data");
        
        const { data: empireData, error: empireError } = await supabase.functions.invoke('empire-pay', {
          body: { 
            amount: totalAmount, 
            checkoutId: checkout.id,
            customerName: customerData.name,
            customerEmail: emailValue,
            customerPhone: phoneValue,
            selectedOffers: selectedOffers,
            trackingParams: hasTracking ? trackingParams : undefined
          }
        });

        if (empireError || !empireData?.success) {
          console.error("❌ Empire Pay error:", empireError);
          toast.error("Não foi possível conectar ao gateway de pagamento.");
          setIsProcessing(false);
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

      // Process payment via edge function (bypasses RLS)
      const { data: paymentResult, error: paymentError } = await supabase.functions.invoke('process-payment', {
        body: {
          checkoutId: checkout.id,
          customerName: customerData.name,
          customerEmail: emailValue,
          customerPhone: phoneValue,
          amount: totalAmount,
          selectedOffers: selectedOffers,
          source: 'checkout_2',
          ...(hasTracking ? { trackingParams: trackingParams } : {})
        }
      });

      if (paymentError || !paymentResult?.success) {
        console.error("Error processing payment:", paymentError || paymentResult?.error);
        toast.error("Erro ao processar. Tente novamente.");
        setIsProcessing(false);
        return;
      }

      console.log(`✅ Payment processed via ${paymentResult.gateway}`);
      setLastTransactionId(paymentResult.transactionId);

      setPaymentData({
        entity: paymentResult.entity,
        reference: paymentResult.reference,
        totalAmount: totalAmount
      });

      // Call onPaymentComplete callback if provided
      if (onPaymentComplete) {
        onPaymentComplete({
          customerData,
          selectedOffers,
          totalAmount
        });
      }

      // Move to payment step
      setCurrentStep('payment');
      setTimeLeft(checkout?.cronometro_segundos || 600);

    } catch (error) {
      console.error("Error in checkout process:", error);
      toast.error("Erro inesperado. Tente novamente.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle file upload with validation
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type based on accepted_file_types
    const acceptedType = checkout?.accepted_file_types || 'both';
    const pdfTypes = ['application/pdf'];
    const imageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    
    let validTypes: string[] = [];
    let errorMessage = '';
    
    if (acceptedType === 'pdf') {
      validTypes = pdfTypes;
      errorMessage = "Formato inválido. Apenas PDF é aceite.";
    } else if (acceptedType === 'image') {
      validTypes = imageTypes;
      errorMessage = "Formato inválido. Apenas imagem (JPG, PNG, WebP) é aceite.";
    } else {
      validTypes = [...pdfTypes, ...imageTypes];
      errorMessage = "Formato inválido. Use PDF ou imagem (JPG, PNG, WebP).";
    }
    
    if (!validTypes.includes(file.type)) {
      toast.error(errorMessage);
      return;
    }
    
    const isPDF = file.type === 'application/pdf';

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Arquivo muito grande. Máximo 10MB.");
      return;
    }

    setIsValidating(true);
    setIsUploading(true);

    try {
      // 1. Upload file to storage
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `receipts/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('uploads')
        .upload(filePath, file);

      if (uploadError) {
        console.error("Upload error:", uploadError);
        toast.error("Erro ao enviar arquivo. Tente novamente.");
        return;
      }

      // 2. Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('uploads')
        .getPublicUrl(filePath);

      // 3. Call edge function for validation
      const functionName = isPDF ? 'validate-receipt' : 'validate-receipt-ai';
      const emailValue = checkout?.show_email_field !== false ? customerData.email : 'nao-informado@checkout.local';
      const phoneValue = checkout?.show_phone_field !== false ? customerData.phone : '900000000';

      // Determine validation parameters based on payment method
      const isExpressPayment = selectedPaymentMethod === 'express';
      const validationReference = isExpressPayment 
        ? (checkout?.whatsapp?.replace(/\s/g, '') || '')  // For Express: use phone number
        : displayReference.replace(/\s/g, '');             // For Reference: use bank reference
      const validationEntity = isExpressPayment 
        ? 'EXPRESS'  // Special marker for Express payments
        : displayEntity;

      console.log(`📤 Sending validation request for ${isExpressPayment ? 'EXPRESS' : 'REFERENCE'} payment`);
      console.log(`   Expected Reference/Phone: ${validationReference}`);
      console.log(`   Expected Entity: ${validationEntity}`);

      const { data: validationData, error: validationError } = await supabase.functions.invoke(functionName, {
        body: {
          fileUrl: publicUrl,
          expectedAmount: paymentData.totalAmount || totalAmount,
          expectedReference: validationReference,
          expectedEntity: validationEntity,
          paymentMethod: selectedPaymentMethod,
          checkoutId: checkout?.id,
          customerName: customerData.name,
          customerEmail: emailValue,
          customerPhone: phoneValue,
          selectedOffers: selectedOffers.map(offerId => {
            const bump = displayOffers.find(b => b.id === offerId);
            return { id: offerId, name: bump?.name, value: bump?.value };
          })
        }
      });

      if (validationError) {
        console.error("Validation error:", validationError);
        toast.error("Erro na validação. Tente novamente.");
        return;
      }

      if (!validationData.valid) {
        toast.error("O comprovativo não corresponde aos dados do pagamento. Verifique e tente novamente.");
        return;
      }

      // 4. Success! Receipt is valid (could be new or duplicate)
      // Both cases show success to customer, but duplicate doesn't create new sale
      if (validationData.isDuplicate) {
        console.log("ℹ️ Duplicate receipt - showing success but no new sale recorded");
      }
      
      toast.success("Pagamento validado com sucesso! ✅");

      // ⚡ CRITICAL: Trigger integrations from frontend BEFORE redirect
      // This replaces the server-side calls that were timing out in validate-receipt-ai
      if (validationData.receiptId && lastTransactionId) {
        console.log("📤 Triggering purchase_confirmed webhook + Facebook CAPI:", validationData.receiptId, "with transactionId:", lastTransactionId);
        
        const eventId = `${checkout.id}_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        const eventSourceUrl = window.location.href;
        
        // Get Facebook browser cookies for matching
        const getCookie = (name: string) => {
          const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
          return match ? match[2] : undefined;
        };
        
        try {
          // Run webhook + Facebook CAPI in parallel, AWAIT both before redirect
          await Promise.allSettled([
            supabase.functions.invoke('notify-webhook', {
              body: {
                receiptId: validationData.receiptId,
                transactionId: lastTransactionId,
                eventType: 'purchase_confirmed'
              }
            }).then(res => {
              console.log("✅ notify-webhook (purchase_confirmed) completed:", res.data);
            }),
            supabase.functions.invoke('send-facebook-conversion', {
              body: {
                receiptId: validationData.receiptId,
                eventId,
                eventSourceUrl,
                clientUserAgent: navigator.userAgent,
                fbp: getCookie('_fbp'),
                fbc: getCookie('_fbc'),
              }
            }).then(res => {
              console.log("✅ Facebook CAPI completed:", res.data);
            }),
          ]);
        } catch (err) {
          console.error("⚠️ Integration calls error (non-blocking):", err);
        }
      }
      
      // Check for active upsells first
      const activeUpsell = upsells.find(u => u.active && u.condition === 'after_payment');
      
      if (activeUpsell) {
        setTimeout(() => {
          window.location.href = activeUpsell.product_url;
        }, (activeUpsell.delay_seconds || 0) * 1000);
      } else if (checkout?.delivery_link) {
        // No upsell, redirect to delivery link
        setTimeout(() => {
          const url = checkout.delivery_link.startsWith('http://') || checkout.delivery_link.startsWith('https://') 
            ? checkout.delivery_link 
            : `https://${checkout.delivery_link}`;
          window.location.href = url;
        }, 1500);
      }

    } catch (error) {
      console.error("Unexpected error:", error);
      toast.error("Erro inesperado. Tente novamente.");
    } finally {
      setIsValidating(false);
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Format reference for display (123 456 789)
  const formatReference = (ref: string) => {
    if (!ref) return "";
    const cleaned = ref.replace(/\s/g, '');
    return cleaned.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
  };

  const displayEntity = paymentData.entity || checkout?.payment_entity || "10116";
  const displayReference = paymentData.reference || checkout?.payment_reference || "123456789";
  const displayTotal = paymentData.totalAmount || totalAmount;

  // Etapa de Pagamento (Segunda etapa)
  if (currentStep === 'payment') {
    return (
      <div className="min-h-screen bg-white font-['Inter',sans-serif] relative overflow-hidden">
        {/* Overlay de Validação */}
        {isValidating && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center">
            <div className="bg-white rounded-2xl p-8 shadow-2xl max-w-sm mx-4 text-center animate-in fade-in-0 zoom-in-95 duration-300">
              <div className="relative mb-6">
                <div 
                  className="w-12 h-12 mx-auto rounded-full animate-spin"
                  style={{ 
                    border: '3px solid #e5e7eb',
                    borderTopColor: highlightColor,
                    animationDuration: '0.8s'
                  }}
                />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">Validando Pagamento</h3>
              <p className="text-gray-600">
                Estamos verificando o seu comprovativo. Aguarde...
              </p>
            </div>
          </div>
        )}

        {/* Detalhes decorativos suaves no fundo */}
        <div className="absolute top-0 right-0 w-72 h-72 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3" style={{ backgroundColor: `${highlightColor}26` }}></div>
        <div className="absolute top-1/4 left-0 w-48 h-48 rounded-full blur-2xl -translate-x-1/2" style={{ backgroundColor: `${highlightColor}1a` }}></div>
        <div className="absolute bottom-0 right-0 w-64 h-64 rounded-full blur-3xl translate-y-1/3 translate-x-1/4" style={{ backgroundColor: `${highlightColor}1f` }}></div>
        <div className="absolute bottom-1/3 left-0 w-56 h-56 rounded-full blur-2xl -translate-x-1/3" style={{ backgroundColor: `${highlightColor}14` }}></div>
        
        <div className="max-w-md mx-auto px-4 py-8 relative z-10">
          {/* Card Principal */}
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
            <div className="p-6">
              {/* Header */}
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg shadow-green-500/30">
                  <Check className="w-8 h-8 text-white" />
                </div>
                <h1 className="text-xl font-bold text-gray-900">
                  {selectedPaymentMethod === 'express' ? 'Dados para transferência!' : 'Referência gerada com sucesso!'}
                </h1>
                <p className="text-sm text-gray-500 mt-2">
                  {selectedPaymentMethod === 'express' 
                    ? 'Faça uma transferência para a conta abaixo.'
                    : 'Use os dados abaixo para realizar o pagamento em qualquer terminal Multicaixa.'}
                </p>
              </div>

              {/* Timer */}
              <div className="mb-6">
                <div className="flex items-center justify-center gap-3 mb-3">
                  <span className="text-sm text-gray-600">Tempo para o pagamento:</span>
                  <div className="flex items-center gap-1">
                    <span className="text-white font-mono font-bold w-7 h-7 flex items-center justify-center rounded text-sm" style={{ backgroundColor: highlightColor }}>
                      {time.minutes[0]}
                    </span>
                    <span className="text-white font-mono font-bold w-7 h-7 flex items-center justify-center rounded text-sm" style={{ backgroundColor: highlightColor }}>
                      {time.minutes[1]}
                    </span>
                    <span className="text-gray-400 font-bold mx-0.5">:</span>
                    <span className="text-white font-mono font-bold w-7 h-7 flex items-center justify-center rounded text-sm" style={{ backgroundColor: highlightColor }}>
                      {time.seconds[0]}
                    </span>
                    <span className="text-white font-mono font-bold w-7 h-7 flex items-center justify-center rounded text-sm" style={{ backgroundColor: highlightColor }}>
                      {time.seconds[1]}
                    </span>
                  </div>
                </div>
                {/* Barra de progresso regressiva */}
                <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div 
                    className="h-full rounded-full transition-all duration-1000 ease-linear"
                    style={{ width: `${(timeLeft / (checkout?.cronometro_segundos || 600)) * 100}%`, backgroundColor: highlightColor }}
                  />
                </div>
              </div>

              {/* Dados de Pagamento */}
              <div className="space-y-3 mb-6">
                {selectedPaymentMethod === 'express' ? (
                  <>
                    {/* Número da Conta (Express) */}
                    <div className="bg-gray-100 rounded-xl p-4 border-l-4 relative" style={{ borderLeftColor: highlightColor }}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-gray-500">Número da Conta:</span>
                        <button 
                          onClick={() => handleCopy(checkout?.whatsapp || '', "account")}
                          className="flex items-center gap-1.5 transition-colors"
                          style={{ color: highlightColor }}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span className="text-xs font-medium">{copiedField === "account" ? "Copiado!" : "Copiar"}</span>
                        </button>
                      </div>
                      <p className="text-xl font-bold text-gray-900 font-mono tracking-wide">{checkout?.whatsapp || 'Não configurado'}</p>
                    </div>

                    {/* Valor */}
                    <div className="bg-gray-100 rounded-xl p-4 border-l-4 relative" style={{ borderLeftColor: highlightColor }}>
                      <span className="text-xs text-gray-500">Valor a transferir:</span>
                      <p className="text-xl font-bold font-mono tracking-wide" style={{ color: highlightColor }}>
                        {displayTotal.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} kz
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Entidade */}
                    <div className="bg-gray-100 rounded-xl p-4 border-l-4 relative" style={{ borderLeftColor: highlightColor }}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-gray-500">Entidade de pagamento:</span>
                        <button 
                          onClick={() => handleCopy(displayEntity, "entity")}
                          className="flex items-center gap-1.5 transition-colors"
                          style={{ color: highlightColor }}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span className="text-xs font-medium">{copiedField === "entity" ? "Copiado!" : "Copiar"}</span>
                        </button>
                      </div>
                      <p className="text-xl font-bold text-gray-900 font-mono tracking-wide">{displayEntity}</p>
                    </div>

                    {/* Referência */}
                    <div className="bg-gray-100 rounded-xl p-4 border-l-4 relative" style={{ borderLeftColor: highlightColor }}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-gray-500">Referência de pagamento:</span>
                        <button 
                          onClick={() => handleCopy(displayReference.replace(/\s/g, ''), "reference")}
                          className="flex items-center gap-1.5 transition-colors"
                          style={{ color: highlightColor }}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span className="text-xs font-medium">{copiedField === "reference" ? "Copiado!" : "Copiar"}</span>
                        </button>
                      </div>
                      <p className="text-xl font-bold text-gray-900 font-mono tracking-wide">{formatReference(displayReference)}</p>
                    </div>

                    {/* Valor */}
                    <div className="bg-gray-100 rounded-xl p-4 border-l-4 relative" style={{ borderLeftColor: highlightColor }}>
                      <span className="text-xs text-gray-500">Valor a pagar:</span>
                      <p className="text-xl font-bold font-mono tracking-wide" style={{ color: highlightColor }}>
                        {displayTotal.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} kz
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Instruções */}
              <div className="mb-6">
                <h4 className="text-sm font-semibold text-gray-900 mb-3">Como pagar:</h4>
                <div className="space-y-2">
                  {selectedPaymentMethod === 'express' ? (
                    [
                      { text: "Acesse o aplicativo (Multicaixa Express)" },
                      { text: <>Selecione <strong>"Transferências Express"</strong></> },
                      { text: <>Insira o número da conta: <strong>{checkout?.whatsapp || 'N/A'}</strong></> },
                      { text: <>Confirme o valor: <strong style={{ color: highlightColor }}>{displayTotal.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} kz</strong></> },
                      { text: "Efetue a transferência e guarde o comprovativo" }
                    ].map((step, index) => (
                      <div key={index} className="flex items-start gap-3">
                        <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs text-white font-bold flex-shrink-0" style={{ backgroundColor: highlightColor }}>
                          {index + 1}
                        </div>
                        <p className="text-sm text-gray-600 pt-0.5">{step.text}</p>
                      </div>
                    ))
                  ) : (
                    [
                      { text: "Acesse sua aplicação de pagamentos (Multicaixa Express, BAI etc.)" },
                      { text: <>Selecione <strong>"Pagamento por Referência"</strong></> },
                      { text: <>Insira a Entidade: <strong>{displayEntity}</strong></> },
                      { text: <>Insira a Referência: <strong>{formatReference(displayReference)}</strong></> },
                      { text: <>Confirme o valor: <strong style={{ color: highlightColor }}>{displayTotal.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} kz</strong></> },
                      { text: "Efetue o pagamento e guarde o comprovativo" }
                    ].map((step, index) => (
                      <div key={index} className="flex items-start gap-3">
                        <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs text-white font-bold flex-shrink-0" style={{ backgroundColor: highlightColor }}>
                          {index + 1}
                        </div>
                        <p className="text-sm text-gray-600 pt-0.5">{step.text}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Aviso e Upload */}
              {(
                <>
                  {/* Aviso sobre comprovativo */}
                  <div 
                    className="rounded-xl p-4 border mb-4"
                    style={{ 
                      backgroundColor: `${highlightColor}15`, 
                      borderColor: `${highlightColor}30` 
                    }}
                  >
                    <div className="flex items-start gap-2">
                      <Info className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: highlightColor }} />
                      <span className="text-sm" style={{ color: highlightColor }}>
                        Após efetuar o pagamento, anexe o comprovativo abaixo para liberar o seu acesso imediatamente.
                      </span>
                    </div>
                  </div>

                  {/* Hidden file input */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={
                      checkout?.accepted_file_types === 'pdf' ? 'application/pdf' :
                      checkout?.accepted_file_types === 'image' ? 'image/jpeg,image/jpg,image/png,image/webp' :
                      'application/pdf,image/jpeg,image/jpg,image/png,image/webp'
                    }
                    onClick={(e) => { (e.target as HTMLInputElement).value = ''; }}
                    onChange={handleFileUpload}
                    className="hidden"
                    disabled={!canUpload}
                  />

                  {/* Botão Enviar Comprovativo */}
                  <button 
                    onClick={() => canUpload && fileInputRef.current?.click()}
                    disabled={isUploading || !canUpload}
                    className={`w-full font-semibold py-4 px-6 rounded-xl flex items-center justify-center gap-3 transition-all duration-300 ${
                      canUpload 
                        ? 'bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white shadow-lg shadow-green-500/30 hover:shadow-xl hover:shadow-green-500/40 hover:-translate-y-0.5 cursor-pointer' 
                        : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    } disabled:opacity-70 disabled:cursor-not-allowed`}
                  >
                    {canUpload ? (
                      <>
                        <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
                          {isUploading ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <Upload className="w-5 h-5" />
                          )}
                        </div>
                        <div className="text-left">
                          <span className="block text-base">{isUploading ? "Enviando..." : "Enviar Comprovativo"}</span>
                          <span className="block text-xs text-white/80 font-normal">
                            {checkout?.accepted_file_types === 'pdf' ? 'Apenas PDF' :
                             checkout?.accepted_file_types === 'image' ? 'Apenas Imagem' :
                             'PDF ou Imagem'}
                          </span>
                        </div>
                      </>
                    ) : (
                      <span className="text-center">
                        Efetue o seu pagamento para liberar anexar o Comprovativo
                      </span>
                    )}
                  </button>
                </>
              )}

              {/* Badge de Segurança */}
              <div className="flex items-center justify-center gap-1.5 mt-4">
                <ShieldCheck className="w-4 h-4 text-green-500" />
                <span className="text-xs text-gray-500">Ambiente Criptografado e Seguro</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Etapa do Formulário (Primeira etapa)
  return (
    <div className="min-h-screen bg-[#f5f5f5] font-['Inter',sans-serif] relative">
      {/* Splashed Push Notifications Component */}
      <SplashedPushNotifications ref={splashedNotifRef} />

      {/* Security Badge - Top Bar */}
      {checkout?.security_badge_active && (
        <div 
          className="flex items-center justify-center gap-2 py-3 px-4 w-full"
          style={{ backgroundColor: checkout.security_badge_color || '#22c55e' }}
        >
          {(() => { const BadgeIcon = getSecurityBadgeIcon(checkout?.security_badge_icon); return <BadgeIcon className="w-4 h-4 text-white" />; })()}
          <span className="text-white font-semibold uppercase text-xs tracking-wide">
            {checkout.security_badge_text || 'Compra 100% Segura'}
          </span>
        </div>
      )}

      {/* Urgency Timer */}
      {checkout?.urgency_active && urgencyTimeLeft > 0 && (
        <div className="flex justify-center py-3">
          <div className="bg-[#EF5350] rounded-full py-2 px-5 flex items-center gap-2 shadow-md">
            <div className="relative">
              <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center">
                <Clock className="w-3.5 h-3.5 text-white" />
              </div>
              <div className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-yellow-300 rounded-full animate-ping" />
            </div>
            <span className="text-white text-sm font-medium">
              {checkout.urgency_message || 'Oferta expira em:'} 
              <span className="font-bold ml-1">{formatUrgencyTime(urgencyTimeLeft)}</span>
            </span>
          </div>
        </div>
      )}

      <div className="max-w-md mx-auto px-4 py-6 pb-8">
        
        {/* Banner do checkout */}
        {checkout?.banner_url && (
          <div className="w-full mb-4 rounded-2xl overflow-hidden shadow-sm">
            <img 
              src={checkout.banner_url} 
              alt="Banner" 
              className="w-full h-auto object-cover"
            />
          </div>
        )}
        
        {/* Header - Resumo da Compra */}
        <div className="bg-white rounded-2xl p-4 mb-4 border border-gray-200 shadow-sm">
          <h2 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-3">Resumo da Compra</h2>
          <div className="flex items-center gap-3">
            <div className={`w-16 h-16 flex items-center justify-center overflow-hidden ${hasTransparency === false ? 'rounded-xl border border-gray-200' : ''}`}>
              {(checkout?.product_image_url || checkout?.logo_url) ? (
                <img 
                  ref={productImageRef}
                  src={checkout.product_image_url || checkout.logo_url} 
                  alt={productName} 
                  className={hasTransparency === false ? "w-full h-full object-cover" : "max-w-full max-h-full object-contain"}
                  crossOrigin="anonymous"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    const isTransparent = checkImageTransparency(img);
                    setHasTransparency(isTransparent);
                  }}
                />
              ) : (
                <div className="w-full h-full bg-gray-100 rounded-xl flex items-center justify-center border border-gray-200">
                  <span className="text-gray-400 text-xs font-medium text-center px-1">Imagem</span>
                </div>
              )}
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-gray-900 text-base leading-tight">{productName}</h3>
              <div className="flex items-center gap-1.5 mt-1">
                <Check className="w-3.5 h-3.5 text-green-500" />
                <span className="text-xs text-gray-500">Entrega instantânea</span>
              </div>
              <p className="text-xl font-bold mt-1" style={{ color: highlightColor }}>
                {formatCheckoutPrice(basePrice)}
              </p>
            </div>
          </div>
        </div>

        {/* Seção 1 - Identificação */}
        <div className="bg-white rounded-2xl p-4 mb-4 border border-gray-200 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 rounded-full flex items-center justify-center text-white font-bold text-xs" style={{ backgroundColor: highlightColor }}>
              1
            </div>
            <span className="font-semibold text-gray-900">Identificação</span>
          </div>
          
          <div className="space-y-3">
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input 
                type="text" 
                placeholder="Nome completo"
                value={customerData.name}
                onChange={(e) => setCustomerData(prev => ({ ...prev, name: e.target.value }))}
                className="w-full bg-white border border-gray-200 rounded-xl pl-11 pr-4 py-3 text-gray-900 placeholder-gray-400 focus:outline-none transition-all"
                style={{ '--tw-ring-color': highlightColor } as React.CSSProperties}
                onFocus={(e) => { e.target.style.borderColor = highlightColor; e.target.style.boxShadow = `0 0 0 1px ${highlightColor}`; }}
                onBlur={(e) => { e.target.style.borderColor = '#e5e7eb'; e.target.style.boxShadow = 'none'; }}
              />
            </div>
            {checkout?.show_email_field !== false && (
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input 
                  type="email" 
                  placeholder="Seu E-mail"
                  value={customerData.email}
                  onChange={(e) => setCustomerData(prev => ({ ...prev, email: e.target.value }))}
                  className="w-full bg-white border border-gray-200 rounded-xl pl-11 pr-4 py-3 text-gray-900 placeholder-gray-400 focus:outline-none transition-all"
                  onFocus={(e) => { e.target.style.borderColor = highlightColor; e.target.style.boxShadow = `0 0 0 1px ${highlightColor}`; }}
                  onBlur={(e) => { e.target.style.borderColor = '#e5e7eb'; e.target.style.boxShadow = 'none'; }}
                />
              </div>
            )}
            {checkout?.show_phone_field !== false && (
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input 
                  type="tel" 
                  placeholder="Número de telefone"
                  value={customerData.phone}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, '').slice(0, 9);
                    setCustomerData(prev => ({ ...prev, phone: value }));
                  }}
                  maxLength={9}
                  className="w-full bg-white border border-gray-200 rounded-xl pl-11 pr-4 py-3 text-gray-900 placeholder-gray-400 focus:outline-none transition-all"
                  onFocus={(e) => { e.target.style.borderColor = highlightColor; e.target.style.boxShadow = `0 0 0 1px ${highlightColor}`; }}
                  onBlur={(e) => { e.target.style.borderColor = '#e5e7eb'; e.target.style.boxShadow = 'none'; }}
                />
              </div>
            )}
          </div>
        </div>

        {/* Seção 2 - Pagamento */}
        <div className="bg-white rounded-2xl p-4 mb-4 border border-gray-200 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 rounded-full flex items-center justify-center text-white font-bold text-xs" style={{ backgroundColor: highlightColor }}>
              2
            </div>
            <span className="font-semibold text-gray-900">Pagamento</span>
          </div>
          
          {isInternational ? (
            <div className="space-y-3">
              <div
                className="flex items-center gap-3 rounded-xl p-3"
                style={{
                  backgroundColor: 'rgb(249 250 251)',
                  border: `1.5px solid ${highlightColor}`,
                  boxShadow: `0 2px 8px ${highlightColor}15`,
                }}
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white text-xl">
                  🌍
                </div>
                <div className="flex-1">
                  <span className="text-sm font-semibold text-gray-800">
                    Cartão internacional · {intlCurrency}
                  </span>
                  <p className="text-xs text-gray-500">
                    Visa, Mastercard, Apple Pay e Google Pay via Stripe
                  </p>
                </div>
                <Check className="w-5 h-5 text-green-500" />
              </div>

              {isMockup ? (
                <div className="rounded-xl border border-gray-200 p-4 text-xs text-gray-400 text-center">
                  Pré-visualização — formulário Stripe aparecerá aqui
                </div>
              ) : !stripeReady || !stripePromise ? (
                <div className="flex items-center justify-center py-6 text-gray-400 text-sm">
                  <Loader2 className="w-4 h-4 animate-spin mr-2" /> A carregar pagamento seguro...
                </div>
              ) : (
                <Elements
                  stripe={stripePromise}
                  options={{
                    mode: 'payment',
                    amount: Math.round(totalAmount * 100),
                    currency: (checkout?.stripe_currency || 'USD').toLowerCase(),
                    appearance: {
                      theme: 'stripe',
                      variables: { colorPrimary: highlightColor, borderRadius: '10px' },
                    },
                  }}
                >
                  <IntlStripeForm
                    ref={intlFormRef}
                    checkoutId={checkout.id}
                    customerName={customerData.name}
                    customerEmail={customerData.email}
                    customerPhone={customerData.phone}
                    selectedOffers={selectedOffers}
                    trackingParams={buildTrackingParams()}
                    onProcessing={setIsProcessing}
                  />
                </Elements>
              )}
            </div>
          ) : (
          <>
            {!selectedPaymentMethod && (
              <p className="text-xs text-gray-400 mb-3">
                Selecione um método de pagamento abaixo.
              </p>
            )}
              
              <div className="space-y-3">
                {(checkout?.payment_method === 'reference' || checkout?.payment_method === 'both' || !checkout?.payment_method) && (
                <div 
                  onClick={() => setSelectedPaymentMethod('reference')}
                  className="flex items-center gap-3 rounded-xl p-3 cursor-pointer transition-all"
                  style={{ 
                    backgroundColor: selectedPaymentMethod === 'reference' ? 'rgb(249 250 251)' : 'white',
                    border: selectedPaymentMethod === 'reference' ? `1.5px solid ${highlightColor}` : '1px solid #e8e8e8',
                    boxShadow: selectedPaymentMethod === 'reference' ? `0 2px 8px ${highlightColor}15` : '0 1px 3px rgba(0,0,0,0.04)'
                  }}
                >
                  <div className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center">
                    <img src="https://noticiasangola.free.nf/wp-content/uploads/2025/04/REFNew.png" alt="Referência Bancária" className="w-full h-full object-contain" />
                  </div>
                  <div className="flex-1">
                    <span className="text-sm font-medium text-gray-700">Referência Bancária</span>
                    <p className="text-xs text-gray-400">Transferência via Referências</p>
                  </div>
                  <div className="w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0" style={{ borderColor: selectedPaymentMethod === 'reference' ? highlightColor : '#d1d5db', backgroundColor: selectedPaymentMethod === 'reference' ? highlightColor : 'transparent' }}>
                    {selectedPaymentMethod === 'reference' && <Check className="w-3 h-3 text-white" />}
                  </div>
                </div>
                )}

                {(checkout?.payment_method === 'express' || checkout?.payment_method === 'both' || !checkout?.payment_method) && (
                <div 
                  onClick={() => setSelectedPaymentMethod('express')}
                  className="flex items-center gap-3 rounded-xl p-3 cursor-pointer transition-all"
                  style={{ 
                    backgroundColor: selectedPaymentMethod === 'express' ? 'rgb(249 250 251)' : 'white',
                    border: selectedPaymentMethod === 'express' ? `1.5px solid ${highlightColor}` : '1px solid #e8e8e8',
                    boxShadow: selectedPaymentMethod === 'express' ? `0 2px 8px ${highlightColor}15` : '0 1px 3px rgba(0,0,0,0.04)'
                  }}
                >
                  <div className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center">
                    <img src={expressPaymentImg} alt="Pagamento Express" className="w-full h-full object-contain" />
                  </div>
                  <div className="flex-1">
                    <span className="text-sm font-medium text-gray-700">Pagamento Express</span>
                    <p className="text-xs text-gray-400">Pague via Multicaixa Express</p>
                  </div>
                  <div className="w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0" style={{ borderColor: selectedPaymentMethod === 'express' ? highlightColor : '#d1d5db', backgroundColor: selectedPaymentMethod === 'express' ? highlightColor : 'transparent' }}>
                    {selectedPaymentMethod === 'express' && <Check className="w-3 h-3 text-white" />}
                  </div>
                </div>
                )}
              </div>
              
              {selectedPaymentMethod === 'express' && (
                <div className="mt-3 p-4 rounded-lg" style={{ backgroundColor: `${highlightColor}10`, border: `1px solid ${highlightColor}30` }}>
                  <p className="text-sm font-semibold text-gray-900 mb-1">Pagamento por Express</p>
                  <p className="text-xs text-gray-600">Pagamento Rápido e Seguro via Multicaixa Express</p>
                </div>
              )}
              
              {selectedPaymentMethod === 'reference' && (
                <div className="mt-3 p-4 rounded-lg" style={{ backgroundColor: `${highlightColor}10`, border: `1px solid ${highlightColor}30` }}>
                  <p className="text-sm font-semibold text-gray-900 mb-1">Pagamento por Referência Bancária</p>
                  <p className="text-xs text-gray-600">Você receberá uma referência para o pagamento</p>
                </div>
              )}
            </>
          )}
          
        </div>

        {/* Seção 3 - Ofertas */}
        {displayOffers.length > 0 && (
        <div className="bg-white rounded-2xl p-4 pb-8 mb-4 border border-gray-200 shadow-sm">
            <div className="flex items-center gap-1 mb-4">
              <span className="text-sm font-semibold" style={{ color: highlightColor }}>
                {displayOffers.length} {displayOffers.length === 1 ? 'Oferta Disponível' : 'Ofertas Disponíveis'}
              </span>
              <span className="text-sm font-semibold text-gray-700">para você:</span>
            </div>
            
            <div className="space-y-6">
              {displayOffers.map((offer: any) => (
                <div key={offer.id} className="relative mb-4">
                  {/* Order bump card */}
                  <div 
                    className={`bg-white rounded-xl p-4 pb-6 border-2 border-dashed transition-all ${
                      selectedOffers.includes(offer.id) 
                        ? 'border-[#22C55E] bg-green-50' 
                        : ''
                    }`}
                    style={!selectedOffers.includes(offer.id) ? { borderColor: highlightColor } : {}}
                  >
                    {/* Imagem + Info do produto */}
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full overflow-hidden flex-shrink-0">
                        {(offer.icon && offer.icon.startsWith('http')) ? (
                          <img src={offer.icon} alt={offer.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white text-xs font-medium">
                            {offer.icon || "✨"}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-gray-900 text-sm leading-tight">{offer.name}</h4>
                        {offer.description && (
                          <p className="text-xs text-gray-500 mt-0.5 leading-snug">{offer.description}</p>
                        )}
                        <div className="flex flex-col mt-0.5">
                          {offer.anchor_price && (
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-red-500 line-through font-bold">
                                {formatCheckoutPrice(offer.anchor_price)}
                              </span>
                              <span className="text-xs text-gray-600 font-bold">por apenas</span>
                            </div>
                          )}
                          <span 
                            className="text-sm font-bold"
                            style={{ color: selectedOffers.includes(offer.id) ? '#22C55E' : highlightColor }}
                          >
                            {offer.anchor_price ? '' : '+ '}{formatCheckoutPrice(offer.value || offer.price || 0)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  {/* Botão posicionado SOBRE a borda inferior tracejada */}
                  <div className="absolute bottom-0 left-0 right-0 translate-y-1/2 flex justify-center z-10">
                    <button 
                      onClick={() => toggleOffer(offer.id)}
                      className="flex items-center gap-2 text-white font-bold px-4 py-2 rounded-lg text-sm shadow-md hover:shadow-lg transition-all whitespace-nowrap hover:opacity-90"
                      style={{ backgroundColor: selectedOffers.includes(offer.id) ? '#22C55E' : highlightColor }}
                    >
                      <div className={`w-4 h-4 rounded border-2 border-white flex items-center justify-center ${
                        selectedOffers.includes(offer.id) ? 'bg-white' : ''
                      }`}>
                        {selectedOffers.includes(offer.id) && (
                          <Check className="w-3 h-3 text-[#22C55E]" />
                        )}
                      </div>
                      PEGAR OFERTA
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Testimonials Section */}
        {testimonials && testimonials.length > 0 && (
          <div className="bg-white rounded-2xl p-4 mb-4 border border-gray-200 shadow-sm">
            <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <MessageCircle className="w-4 h-4" style={{ color: highlightColor }} />
              O que nossos clientes dizem
            </h3>
            <div className="space-y-4">
              {testimonials.map((testimonial) => (
                <div key={testimonial.id} className="border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-gray-200 flex-shrink-0">
                      {testimonial.photo ? (
                        <img src={testimonial.photo} alt={testimonial.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-500 text-sm font-bold">
                          {testimonial.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-sm text-gray-900">{testimonial.name}</span>
                        {testimonial.profession && (
                          <span className="text-xs text-gray-400">• {testimonial.profession}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 mb-1">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3 h-3 ${i < testimonial.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`}
                          />
                        ))}
                      </div>
                      <p className="text-xs text-gray-600 leading-relaxed">"{testimonial.text}"</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Valor Total */}
        <div className="bg-white rounded-xl border border-gray-200 border-t-2 p-4 flex justify-between items-center" style={{ borderTopColor: highlightColor }}>
          <span className="text-gray-600 font-medium">Valor Total</span>
          <span className="font-bold text-xl" style={{ color: highlightColor }}>
            {formatCheckoutPrice(totalAmount)}
          </span>
        </div>

        {/* Botão Finalizar */}
        <button 
          onClick={handleSubmit}
          disabled={
            isProcessing ||
            !customerData.name.trim() ||
            ((isInternational || checkout?.show_email_field !== false) && !customerData.email.trim()) ||
            (!isInternational && checkout?.show_phone_field !== false && !customerData.phone.trim()) ||
            (!isInternational && !selectedPaymentMethod)
          }
          className="w-full text-white font-bold py-4 rounded-xl text-base transition-colors shadow-lg mt-4 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 hover:opacity-90"
          style={{ backgroundColor: isInternational ? '#4f46e5' : buttonColor }}
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Processando...
            </>
          ) : isInternational ? (
            <>🌍 Pagar com cartão internacional ({formatCheckoutPrice(totalAmount)})</>
          ) : (
            checkout?.button_text && checkout.button_text !== 'Gerar referência de pagamento'
              ? checkout.button_text
              : (!selectedPaymentMethod || selectedPaymentMethod === 'reference' ? 'Gerar referência de pagamento' : 'Pagar via Multicaixa Express')
          )}
        </button>
        
        <p className="text-xs text-gray-400 text-center mt-3 px-4">
          Ao finalizar a compra, nós garantimos a sua segurança conforme os nossos Termos e Política de Privacidade.
        </p>

        {/* Badge de Segurança */}
        <div className="flex items-center justify-center gap-2 mt-6 bg-green-50 rounded-full py-2 px-4 mx-auto w-fit border border-green-200">
          <Lock className="w-4 h-4 text-green-600" />
          <span className="text-sm font-medium text-green-700">Pagamento 100% Seguro</span>
        </div>
      </div>
    </div>
  );
};

export default CheckoutTheme2;
