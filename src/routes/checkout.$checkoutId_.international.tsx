import { invokeEmpire } from "@/lib/empire-invoke";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { findCountryByCode } from "@/lib/countries";
import { useParams, useNavigate, useSearchParams } from "@/lib/navigation";
import { supabase } from "@/integrations/supabase/client";
import { loadStripe, Stripe as StripeJs } from "@stripe/stripe-js";
import { Elements, PaymentElement, useStripe, useElements, AddressElement, LinkAuthenticationElement } from "@stripe/react-stripe-js";
import { Loader2, Lock, ShieldCheck, Globe, ArrowLeft, CreditCard, ArrowRight, User, Mail, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

type Lang = "pt" | "en" | "es";

const T: Record<Lang, Record<string, string>> = {
  pt: {
    title: "Pagamento Internacional",
    subtitle: "Pague com cartão internacional em segundos",
    summary: "Resumo da compra",
    secureBy: "Pagamentos protegidos por Stripe",
    payNow: "Pagar agora",
    processing: "A processar pagamento...",
    contact: "Contacto",
    paymentDetails: "Detalhes do pagamento",
    billing: "Endereço de cobrança",
    back: "Voltar",
    success: "Pagamento aprovado!",
    redirecting: "A redirecionar...",
    error: "Falha no pagamento",
    poweredBy: "Powered by",
    accepts: "Aceitamos Visa, Mastercard, American Express, Apple Pay, Google Pay e Link",
    total: "Total",
    secure: "Pagamento 100% Seguro",
    sslEncrypted: "Encriptação SSL de 256 bits",
    moneyBack: "Garantia de reembolso em caso de fraude",
    instantDelivery: "Entrega instantânea",
    yourInfo: "Os seus dados",
    fullName: "Nome completo",
    fullNamePh: "O seu nome completo",
    emailAddr: "Email para recibo",
    emailPh: "exemplo@email.com",
    phoneNum: "WhatsApp",
    phonePh: "Número",
    step1: "Os seus dados",
    step2: "Pagamento",
    continueToPayment: "Continuar para pagamento",
    requiredField: "Campo obrigatório",
    invalidEmail: "Email inválido",
    invalidPhone: "Número inválido",
  },
  en: {
    title: "International Payment",
    subtitle: "Pay with international card in seconds",
    summary: "Order summary",
    secureBy: "Payments secured by Stripe",
    payNow: "Pay now",
    processing: "Processing payment...",
    contact: "Contact",
    paymentDetails: "Payment details",
    billing: "Billing address",
    back: "Back",
    success: "Payment approved!",
    redirecting: "Redirecting...",
    error: "Payment failed",
    poweredBy: "Powered by",
    accepts: "We accept Visa, Mastercard, American Express, Apple Pay, Google Pay and Link",
    total: "Total",
    secure: "100% Secure Payment",
    sslEncrypted: "256-bit SSL encryption",
    moneyBack: "Money-back guarantee on fraud",
    instantDelivery: "Instant delivery",
    yourInfo: "Your details",
    fullName: "Full name",
    fullNamePh: "Your full name",
    emailAddr: "Email for receipt",
    emailPh: "example@email.com",
    phoneNum: "WhatsApp",
    phonePh: "Number",
    step1: "Your details",
    step2: "Payment",
    continueToPayment: "Continue to payment",
    requiredField: "Required field",
    invalidEmail: "Invalid email",
    invalidPhone: "Invalid number",
  },
  es: {
    title: "Pago Internacional",
    subtitle: "Paga con tarjeta internacional en segundos",
    summary: "Resumen de compra",
    secureBy: "Pagos protegidos por Stripe",
    payNow: "Pagar ahora",
    processing: "Procesando pago...",
    contact: "Contacto",
    paymentDetails: "Detalles de pago",
    billing: "Dirección de facturación",
    back: "Volver",
    success: "¡Pago aprobado!",
    redirecting: "Redirigiendo...",
    error: "Pago fallido",
    poweredBy: "Powered by",
    accepts: "Aceptamos Visa, Mastercard, American Express, Apple Pay, Google Pay y Link",
    total: "Total",
    secure: "Pago 100% Seguro",
    sslEncrypted: "Cifrado SSL de 256 bits",
    moneyBack: "Garantía de reembolso por fraude",
    instantDelivery: "Entrega instantánea",
    yourInfo: "Tus datos",
    fullName: "Nombre completo",
    fullNamePh: "Tu nombre completo",
    emailAddr: "Correo para recibo",
    emailPh: "ejemplo@email.com",
    phoneNum: "WhatsApp",
    phonePh: "Número",
    step1: "Tus datos",
    step2: "Pago",
    continueToPayment: "Continuar al pago",
    requiredField: "Campo obligatorio",
    invalidEmail: "Correo inválido",
    invalidPhone: "Número inválido",
  },
};

function detectLang(): Lang {
  const stored = localStorage.getItem("intl_lang") as Lang | null;
  if (stored && ["pt", "en", "es"].includes(stored)) return stored;
  const nav = navigator.language.toLowerCase();
  if (nav.startsWith("en")) return "en";
  if (nav.startsWith("es")) return "es";
  return "pt";
}

const LangBadge = ({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) => (
  <div className="flex items-center gap-1 bg-white/10 backdrop-blur rounded-full p-1 border border-white/20">
    <Globe className="w-3.5 h-3.5 ml-2 text-white/70" />
    {(["pt", "en", "es"] as Lang[]).map((l) => (
      <button
        key={l}
        onClick={() => { setLang(l); localStorage.setItem("intl_lang", l); }}
        className={`px-2.5 py-1 text-xs font-semibold rounded-full transition ${
          lang === l ? "bg-white text-slate-900" : "text-white/80 hover:text-white"
        }`}
      >
        {l.toUpperCase()}
      </button>
    ))}
  </div>
);

interface CustomerData {
  name: string;
  email: string;
  countryCode: string;
  phone: string;        // local digits
  fullPhone: string;    // dial + phone
}

const DetailsForm = ({ t, initial, onNext }: { t: Record<string, string>; initial: CustomerData; onNext: (d: CustomerData) => void }) => {
  const [name, setName] = useState(initial.name);
  const [email, setEmail] = useState(initial.email);
  const [countryCode, setCountryCode] = useState(initial.countryCode || "US");
  const [phone, setPhone] = useState(initial.phone);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs["name"] = t["requiredField"];
    if (!email.trim()) errs["email"] = t["requiredField"];
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs["email"] = t["invalidEmail"];
    const digits = phone.replace(/\D/g, "");
    if (!digits) errs["phone"] = t["requiredField"];
    else if (digits.length < 5) errs["phone"] = t["invalidPhone"];
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const country = findCountryByCode(countryCode);
    onNext({
      name: name.trim(),
      email: email.trim(),
      countryCode,
      phone: digits,
      fullPhone: `${country?.dialCode || ""}${digits}`,
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label className="text-sm font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
          <User className="w-3.5 h-3.5" /> {t["fullName"]}
        </label>
        <Input
          type="text"
          placeholder={t["fullNamePh"]}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={200}
          autoComplete="name"
          aria-invalid={!!errors["name"]}
        />
        {errors["name"] && <p className="text-xs text-red-600 mt-1">{errors["name"]}</p>}
      </div>

      <div>
        <label className="text-sm font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
          <Mail className="w-3.5 h-3.5" /> {t["emailAddr"]}
        </label>
        <Input
          type="email"
          placeholder={t["emailPh"]}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          maxLength={255}
          autoComplete="email"
          aria-invalid={!!errors["email"]}
        />
        {errors["email"] && <p className="text-xs text-red-600 mt-1">{errors["email"]}</p>}
      </div>

      <div>
        <label className="text-sm font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
          <MessageCircle className="w-3.5 h-3.5" /> {t["phoneNum"]}
        </label>
        <PhoneInput
          value={phone}
          onChange={setPhone}
          countryCode={countryCode}
          onCountryChange={setCountryCode}
          placeholder={t["phonePh"]}
        />
        {errors["phone"] && <p className="text-xs text-red-600 mt-1">{errors["phone"]}</p>}
      </div>

      <Button
        type="submit"
        className="w-full h-14 text-base font-bold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 shadow-lg shadow-indigo-500/30"
      >
        {t["continueToPayment"]} <ArrowRight className="w-4 h-4 ml-2" />
      </Button>
    </form>
  );
};

const PayForm = ({ t, amount, currency, transactionId, customer, onSuccess }: { t: Record<string, string>; amount: number; currency: string; transactionId: string; customer: CustomerData; onSuccess: () => void }) => {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      await invokeEmpire("stripe-update-tx-customer", {
        body: {
          transactionId,
          customerName: customer.name,
          customerEmail: customer.email,
          customerPhone: customer.fullPhone,
        },
      });
    } catch (err) {
      console.warn("Failed to attach customer info", err);
    }

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/payment-confirmation` },
      redirect: "if_required",
    });
    if (error) {
      setErrorMsg(error.message || t["error"]);
      toast({ title: t["error"], description: error.message, variant: "destructive" });
      setSubmitting(false);
      return;
    }
    if (paymentIntent && (paymentIntent.status === "succeeded" || paymentIntent.status === "processing")) {
      onSuccess();
    } else {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm space-y-1">
        <p className="font-semibold text-slate-800 truncate">{customer.name}</p>
        <p className="text-slate-600 truncate">{customer.email}</p>
        <p className="text-slate-600">{customer.fullPhone}</p>
      </div>

      <div>
        <label className="text-sm font-semibold text-slate-700 mb-2 block">{t["contact"]}</label>
        <LinkAuthenticationElement options={{ defaultValues: { email: customer.email } }} />
      </div>
      <div>
        <label className="text-sm font-semibold text-slate-700 mb-2 block">{t["paymentDetails"]}</label>
        <PaymentElement options={{ layout: "tabs" }} />
      </div>
      <div>
        <label className="text-sm font-semibold text-slate-700 mb-2 block">{t["billing"]}</label>
        <AddressElement options={{ mode: "billing", defaultValues: { name: customer.name } }} />
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{errorMsg}</div>
      )}

      <Button
        type="submit"
        disabled={!stripe || submitting}
        className="w-full h-14 text-base font-bold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 shadow-lg shadow-indigo-500/30"
      >
        {submitting ? (
          <><Loader2 className="w-5 h-5 mr-2 animate-spin" /> {t["processing"]}</>
        ) : (
          <><Lock className="w-4 h-4 mr-2" /> {t["payNow"]} · {currency} {amount.toFixed(2)}</>
        )}
      </Button>

      <p className="text-xs text-slate-500 text-center flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5" /> {t["secureBy"]}
      </p>
    </form>
  );
};

export default function InternationalCheckout() {
  const { checkoutId } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [lang, setLang] = useState<Lang>(detectLang);
  const t = T[lang];

  const [loading, setLoading] = useState(true);
  const [stripePromise, setStripePromise] = useState<Promise<StripeJs | null> | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [intentMeta, setIntentMeta] = useState<{ amount: number; currency: string; productName: string; productImage?: string; transactionId: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [detectedCountry, setDetectedCountry] = useState<string>("US");
  const [customer, setCustomer] = useState<CustomerData | null>(null);

  // Detect visitor country for default phone country code
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch("https://ipapi.co/json/");
        const j = await r.json();
        const cc = (j?.country_code || j?.country || "").toString().toUpperCase();
        if (cc && /^[A-Z]{2}$/.test(cc)) { setDetectedCountry(cc); return; }
      } catch {}
      const loc = navigator.language.split("-");
      const cc = (loc[1] || "").toUpperCase();
      if (cc && /^[A-Z]{2}$/.test(cc)) setDetectedCountry(cc);
    })();
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        const offers = search.get("offers")?.split(",").filter(Boolean) || [];
        const trackingParams: Record<string, string> = {};
        ["utm_source","utm_medium","utm_campaign","utm_term","utm_content","fbclid","gclid"].forEach(k => {
          const v = search.get(k); if (v) trackingParams[k] = v;
        });
        const { data, error: fnError } = await invokeEmpire("stripe-international-intent", {
          body: { checkoutId, selectedOffers: offers, trackingParams: Object.keys(trackingParams).length ? trackingParams : undefined },
        });
        if (fnError || !data?.clientSecret) {
          setError(data?.error || fnError?.message || "Failed to start payment");
          setLoading(false);
          return;
        }
        setStripePromise(loadStripe(data.publishableKey));
        setClientSecret(data.clientSecret);
        setIntentMeta({ amount: data.amount, currency: data.currency, productName: data.productName, productImage: data.productImage, transactionId: data.transactionId });
        setLoading(false);
      } catch (e: any) {
        setError(e.message);
        setLoading(false);
      }
    };
    init();
  }, [checkoutId]);

  const elementsOptions = useMemo(() => clientSecret ? ({
    clientSecret,
    locale: lang as any,
    appearance: {
      theme: "stripe" as const,
      variables: {
        colorPrimary: "#6366f1",
        colorBackground: "#ffffff",
        colorText: "#1e293b",
        borderRadius: "10px",
        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
      },
    },
  }) : null, [clientSecret, lang]);

  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center p-4">
        <Card className="max-w-md w-full p-10 text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-emerald-100 flex items-center justify-center">
            <ShieldCheck className="w-12 h-12 text-emerald-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-2">{t["success"]}</h2>
          <p className="text-slate-600 mb-6">{t["redirecting"]}</p>
          <Loader2 className="w-6 h-6 mx-auto animate-spin text-slate-400" />
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
      {/* Top bar */}
      <header className="border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <button
            onClick={() => navigate(`/checkout/${checkoutId}`)}
            className="flex items-center gap-2 text-white/80 hover:text-white text-sm transition"
          >
            <ArrowLeft className="w-4 h-4" /> {t["back"]}
          </button>
          <div className="flex items-center gap-2 text-white/90 font-semibold">
            <CreditCard className="w-5 h-5" /> {t["title"]}
          </div>
          <LangBadge lang={lang} setLang={setLang} />
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8 lg:py-12">
        <div className="grid lg:grid-cols-5 gap-6 lg:gap-10">
          {/* LEFT: Order Summary */}
          <aside className="lg:col-span-2 space-y-4">
            <div className="bg-white/5 backdrop-blur rounded-2xl p-6 border border-white/10">
              <p className="text-xs uppercase tracking-widest text-white/50 mb-4">{t["summary"]}</p>
              {intentMeta && (
                <>
                  <div className="flex gap-4 mb-6">
                    {intentMeta.productImage ? (
                      <img src={intentMeta.productImage} alt="" className="w-20 h-20 rounded-xl object-cover" />
                    ) : (
                      <div className="w-20 h-20 rounded-xl bg-white/10 flex items-center justify-center text-white/40 text-xs">IMG</div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-white truncate">{intentMeta.productName}</h3>
                      <p className="text-xs text-emerald-400 mt-1 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> {t["instantDelivery"]}
                      </p>
                    </div>
                  </div>
                  <div className="border-t border-white/10 pt-4 flex items-center justify-between">
                    <span className="text-white/70">{t["total"]}</span>
                    <span className="text-2xl font-bold text-white">
                      {intentMeta.currency} {intentMeta.amount.toFixed(2)}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="bg-white/5 backdrop-blur rounded-2xl p-5 border border-white/10 space-y-3">
              <div className="flex items-start gap-3">
                <Lock className="w-4 h-4 text-emerald-400 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-white">{t["secure"]}</p>
                  <p className="text-xs text-white/60">{t["sslEncrypted"]}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-emerald-400 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-white">{t["moneyBack"]}</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3 opacity-70">
              {/* Card brand badges (text fallback) */}
              <span className="text-xs text-white/60">VISA</span>
              <span className="text-xs text-white/60">•</span>
              <span className="text-xs text-white/60">Mastercard</span>
              <span className="text-xs text-white/60">•</span>
              <span className="text-xs text-white/60">AMEX</span>
              <span className="text-xs text-white/60">•</span>
              <span className="text-xs text-white/60"> Pay</span>
              <span className="text-xs text-white/60">•</span>
              <span className="text-xs text-white/60">G Pay</span>
            </div>
          </aside>

          {/* RIGHT: Payment form */}
          <section className="lg:col-span-3">
            <Card className="p-6 lg:p-8 shadow-2xl">
              {/* Step indicator */}
              <div className="flex items-center gap-3 mb-6">
                <div className={`flex items-center gap-2 ${step === 1 ? "text-indigo-600" : "text-emerald-600"}`}>
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${step === 1 ? "bg-indigo-600 text-white" : "bg-emerald-600 text-white"}`}>
                    {step === 1 ? "1" : "✓"}
                  </div>
                  <span className="text-sm font-semibold">{t["step1"]}</span>
                </div>
                <div className="flex-1 h-px bg-slate-200" />
                <div className={`flex items-center gap-2 ${step === 2 ? "text-indigo-600" : "text-slate-400"}`}>
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${step === 2 ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-500"}`}>
                    2
                  </div>
                  <span className="text-sm font-semibold">{t["step2"]}</span>
                </div>
              </div>

              {loading && (
                <div className="py-20 flex flex-col items-center justify-center text-slate-500">
                  <Loader2 className="w-8 h-8 animate-spin mb-3" />
                  <p className="text-sm">{t["processing"]}</p>
                </div>
              )}

              {error && !loading && (
                <div className="py-10 text-center">
                  <p className="text-red-600 font-semibold mb-2">{t["error"]}</p>
                  <p className="text-sm text-slate-500">{error}</p>
                </div>
              )}

              {!loading && !error && step === 1 && (
                <DetailsForm
                  t={t}
                  initial={customer || { name: "", email: "", countryCode: detectedCountry, phone: "", fullPhone: "" }}
                  onNext={(d) => { setCustomer(d); setStep(2); }}
                />
              )}

              {!loading && !error && step === 2 && stripePromise && elementsOptions && intentMeta && customer && (
                <>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs text-slate-500 hover:text-slate-700 mb-4 flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3 h-3" /> {t["back"]}
                  </button>
                  <Elements stripe={stripePromise} options={elementsOptions}>
                    <PayForm
                      t={t}
                      amount={intentMeta.amount}
                      currency={intentMeta.currency}
                      transactionId={intentMeta.transactionId}
                      customer={customer}
                      onSuccess={() => {
                        setSuccess(true);
                        setTimeout(() => navigate(`/payment-confirmation?tx=${intentMeta.transactionId}`), 1500);
                      }}
                    />
                  </Elements>
                </>
              )}
            </Card>

            <p className="text-center text-xs text-white/40 mt-6">
              {t["poweredBy"]} <span className="font-semibold text-white/60">Stripe</span>
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}

export const Route = createFileRoute("/checkout/$checkoutId_/international")({
  ssr: false,
  head: () => ({ meta: [{ title: "Pagamento internacional | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Pagamento internacional | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: InternationalCheckout,
});
