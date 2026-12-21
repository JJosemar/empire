import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useLocation, useParams, useSearchParams } from "@/lib/navigation";
import { Check, Lock, Info, Upload, ShieldCheck, Copy, Package, ExternalLink, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useBackRedirectTrap } from "@/hooks/useBackRedirectTrap";

const TIMER_DURATION = 10 * 60;
const STORAGE_KEY_PREFIX = 'payment_timer_';

// --- Approved Payment View ---
const ApprovedView = ({ checkoutId, txnId }: { checkoutId: string; txnId: string | null }) => {
  const [loading, setLoading] = useState(true);
  const [productName, setProductName] = useState("Produto");
  const [amount, setAmount] = useState(0);
  const [deliveryLink, setDeliveryLink] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("Cliente");
  const [orderId, setOrderId] = useState("");

  useEffect(() => {
    const fetchData = async () => {
      try {
        // Resolve checkout (UUID or slug)
        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(checkoutId);
        let q = supabase.from("checkouts").select("id, name, price, delivery_link");
        q = isUUID ? q.eq("id", checkoutId) : q.eq("url_slug", checkoutId);
        const { data: checkout } = await q.maybeSingle();

        if (checkout) {
          setProductName(checkout.name);
          setDeliveryLink(checkout.delivery_link);
        }

        // Fetch transaction if txnId provided
        if (txnId) {
          const { data: txn } = await supabase
            .from("transactions")
            .select("id, amount, customer_name")
            .eq("id", txnId)
            .maybeSingle();

          if (txn) {
            setAmount(Number(txn.amount));
            setCustomerName(txn.customer_name);
            setOrderId(txn.id.slice(0, 8));
          }
        } else if (checkout) {
          setAmount(Number(checkout.price));
          setOrderId(checkoutId.slice(0, 8));
        }
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [checkoutId, txnId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 font-['Inter',sans-serif]">
      <div className="max-w-md mx-auto px-4 py-8">
        <div className="bg-white rounded-2xl shadow-xl overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-br from-green-50 to-emerald-50 p-8 text-center">
            <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg shadow-green-500/30">
              <Check className="w-10 h-10 text-white" strokeWidth={3} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">Pagamento Confirmado!</h1>
            <p className="text-gray-500 mt-2">
              Olá {customerName}, seu pedido foi concluído com sucesso.
            </p>
          </div>

          <div className="p-6 space-y-5">
            {/* Products */}
            <div>
              <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">Seus Produtos</h3>
              <div className="bg-gray-50 rounded-xl p-4 flex items-center gap-4">
                <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Package className="w-6 h-6 text-green-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 truncate">{productName}</p>
                  <p className="text-sm text-gray-500">Produto Principal</p>
                </div>
                <p className="font-bold text-gray-900 whitespace-nowrap">
                  {amount.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} Kz
                </p>
              </div>
            </div>

            {/* Order Details */}
            <div>
              <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">Detalhes do Pedido</h3>
              <div className="bg-gray-50 rounded-xl p-4 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">Nº do Pedido</span>
                  <span className="text-sm font-mono font-semibold text-gray-900">#{orderId}</span>
                </div>
                <div className="border-t border-gray-200" />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">Status</span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-100 text-green-700 text-xs font-semibold">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                    Concluído
                  </span>
                </div>
                <div className="border-t border-gray-200" />
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-500">Valor Total</span>
                  <span className="text-lg font-bold text-gray-900">
                    {amount.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} Kz
                  </span>
                </div>
              </div>
            </div>

            {/* Access Product Button */}
            {deliveryLink && (
              <a
                href={deliveryLink}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white font-semibold py-4 px-6 rounded-xl flex items-center justify-center gap-3 transition-all duration-300 shadow-lg shadow-green-500/30 hover:shadow-xl hover:-translate-y-0.5"
              >
                <ExternalLink className="w-5 h-5" />
                Acessar Produto
              </a>
            )}

            {/* Security Badge */}
            <div className="flex items-center justify-center gap-1.5 pt-2">
              <ShieldCheck className="w-4 h-4 text-green-500" />
              <span className="text-xs text-gray-500">Ambiente Criptografado e Seguro</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// --- Rejected Payment View ---
const RejectedView = () => (
  <div className="min-h-screen bg-gray-50 font-['Inter',sans-serif] flex items-center justify-center">
    <div className="max-w-md mx-auto px-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 text-center">
        <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <XCircle className="w-10 h-10 text-red-500" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900">Pagamento não concluído</h1>
        <p className="text-gray-500 mt-2">
          O seu pagamento não foi processado. Por favor, tente novamente ou entre em contacto com o suporte.
        </p>
      </div>
    </div>
  </div>
);

// --- Manual Payment View (existing) ---
const ManualPaymentView = ({ checkoutId }: { checkoutId: string }) => {
  const location = useLocation();
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [backRedirectUrl, setBackRedirectUrl] = useState<string | null>(null);

  useEffect(() => {
    const loadBackRedirect = async () => {
      if (!checkoutId) return;
      try {
        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(checkoutId);
        let checkoutQuery = supabase.from("checkouts").select("id, back_redirect_url");
        checkoutQuery = isUUID ? checkoutQuery.eq("id", checkoutId) : checkoutQuery.eq("url_slug", checkoutId);
        const { data: checkoutRow, error: checkoutErr } = await checkoutQuery.maybeSingle();
        if (checkoutErr) throw checkoutErr;
        if (!checkoutRow?.id) return;

        const { data: br, error: brErr } = await supabase
          .from("backredirects")
          .select("redirect_url")
          .eq("checkout_id", checkoutRow.id)
          .eq("active", true)
          .maybeSingle();
        if (brErr) throw brErr;

        const redirectUrl = br?.redirect_url || checkoutRow.back_redirect_url;
        if (!redirectUrl) return;

        const baseUrl = redirectUrl.trim();
        const currentParams = window.location.search.replace("?", "");
        const separator = baseUrl.includes("?") ? "&" : "?";
        const fullUrl = currentParams ? `${baseUrl}${separator}${currentParams}` : baseUrl;
        setBackRedirectUrl(fullUrl);
      } catch {
        // silent
      }
    };
    loadBackRedirect();
  }, [checkoutId]);

  useBackRedirectTrap(backRedirectUrl);

  const [timeLeft, setTimeLeft] = useState(() => {
    const storageKey = `${STORAGE_KEY_PREFIX}${checkoutId}`;
    const stored = sessionStorage.getItem(storageKey);
    if (stored) {
      const { startTime, duration } = JSON.parse(stored);
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remaining = duration - elapsed;
      return remaining > 0 ? remaining : 0;
    }
    sessionStorage.setItem(storageKey, JSON.stringify({ startTime: Date.now(), duration: TIMER_DURATION }));
    return TIMER_DURATION;
  });

  const { productPrice = 9.90, productName = "Produto", selectedOffers = [] } = location.state || {};

  useEffect(() => {
    if (timeLeft <= 0) {
      sessionStorage.removeItem(`${STORAGE_KEY_PREFIX}${checkoutId}`);
      return;
    }
    const storageKey = `${STORAGE_KEY_PREFIX}${checkoutId}`;
    const timer = setInterval(() => {
      const stored = sessionStorage.getItem(storageKey);
      if (stored) {
        const { startTime, duration } = JSON.parse(stored);
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const remaining = duration - elapsed;
        setTimeLeft(remaining > 0 ? remaining : 0);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [checkoutId, timeLeft]);

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    toast.success("Copiado com sucesso!");
    setTimeout(() => setCopiedField(null), 2000);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return { minutes: mins.toString().padStart(2, '0'), seconds: secs.toString().padStart(2, '0') };
  };

  const time = formatTime(timeLeft);

  return (
    <div className="min-h-screen bg-white font-['Inter',sans-serif] relative overflow-hidden">
      <div className="absolute top-0 right-0 w-72 h-72 bg-[#F97316]/15 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
      <div className="absolute top-1/4 left-0 w-48 h-48 bg-[#F97316]/10 rounded-full blur-2xl -translate-x-1/2"></div>
      <div className="absolute bottom-0 right-0 w-64 h-64 bg-[#F97316]/12 rounded-full blur-3xl translate-y-1/3 translate-x-1/4"></div>
      <div className="absolute bottom-1/3 left-0 w-56 h-56 bg-[#F97316]/8 rounded-full blur-2xl -translate-x-1/3"></div>

      <div className="max-w-md mx-auto px-4 py-8 relative z-10">
        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="p-6">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-4 shadow-lg shadow-green-500/30">
                <Check className="w-8 h-8 text-white" />
              </div>
              <h1 className="text-xl font-bold text-gray-900">Referência gerada com sucesso!</h1>
              <p className="text-sm text-gray-500 mt-2">
                Use os dados abaixo para realizar o pagamento em qualquer terminal Multicaixa.
              </p>
            </div>

            <div className="mb-6">
              <div className="flex items-center justify-center gap-3 mb-3">
                <span className="text-sm text-gray-600">Esta Oferta expira em:</span>
                <div className="flex items-center gap-1">
                  {[time.minutes[0], time.minutes[1]].map((d, i) => (
                    <span key={`m${i}`} className="bg-[#F97316] text-white font-mono font-bold w-7 h-7 flex items-center justify-center rounded text-sm">{d}</span>
                  ))}
                  <span className="text-gray-400 font-bold mx-0.5">:</span>
                  {[time.seconds[0], time.seconds[1]].map((d, i) => (
                    <span key={`s${i}`} className="bg-[#F97316] text-white font-mono font-bold w-7 h-7 flex items-center justify-center rounded text-sm">{d}</span>
                  ))}
                </div>
              </div>
              <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-[#F97316] rounded-full transition-all duration-1000 ease-linear" style={{ width: `${(timeLeft / TIMER_DURATION) * 100}%` }} />
              </div>
            </div>

            <div className="space-y-3 mb-6">
              {[
                { label: "Entidade de pagamento:", value: "10116", display: "10116", field: "entity" },
                { label: "Referência de pagamento:", value: "123456789", display: "123 456 789", field: "reference" },
              ].map(({ label, value, display, field }) => (
                <div key={field} className="bg-gray-100 rounded-xl p-4 border-l-4 border-l-[#F97316]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-gray-500">{label}</span>
                    <button onClick={() => handleCopy(value, field)} className="flex items-center gap-1.5 text-amber-600 hover:text-amber-700 transition-colors">
                      <Copy className="w-3.5 h-3.5" />
                      <span className="text-xs font-medium">{copiedField === field ? "Copiado!" : "Copiar"}</span>
                    </button>
                  </div>
                  <p className="text-xl font-bold text-gray-900 font-mono tracking-wide">{display}</p>
                </div>
              ))}
              <div className="bg-gray-100 rounded-xl p-4 border-l-4 border-l-[#F97316]">
                <span className="text-xs text-gray-500">Valor a pagar:</span>
                <p className="text-xl font-bold text-[#F97316] font-mono tracking-wide">
                  {productPrice.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} kz
                </p>
              </div>
            </div>

            <div className="mb-6">
              <h4 className="text-sm font-semibold text-gray-900 mb-3">Como pagar:</h4>
              <div className="space-y-2">
                {[
                  "Acesse sua aplicação de pagamentos (Multicaixa Express, BAI etc.)",
                  "Selecione \"Pagamento por Referência\"",
                  "Insira a Entidade: 10116",
                  "Insira a Referência: 123 456 789",
                  `Confirme o valor: ${productPrice.toLocaleString('pt-AO', { minimumFractionDigits: 2 })} kz`,
                  "Efetue o pagamento e guarde o comprovativo"
                ].map((step, index) => (
                  <div key={index} className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-[#F97316] flex items-center justify-center text-xs text-white font-bold flex-shrink-0">{index + 1}</div>
                    <p className="text-sm text-gray-600 pt-0.5">{step}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-orange-50 rounded-xl p-4 border border-orange-100 mb-4">
              <div className="flex items-start gap-2">
                <Info className="w-5 h-5 text-[#F97316] flex-shrink-0 mt-0.5" />
                <span className="text-sm text-orange-700">
                  Após efetuar o pagamento, anexe o comprovativo abaixo para liberar o seu acesso imediatamente.
                </span>
              </div>
            </div>

            <button className="w-full bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white font-semibold py-4 px-6 rounded-xl flex items-center justify-center gap-3 transition-all duration-300 shadow-lg shadow-green-500/30 hover:shadow-xl hover:shadow-green-500/40 hover:-translate-y-0.5">
              <div className="w-10 h-10 bg-white/20 rounded-lg flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              <div className="text-left">
                <span className="block text-base">Enviar Comprovativo</span>
                <span className="block text-xs text-white/80 font-normal">PDF ou Imagem</span>
              </div>
            </button>

            <div className="flex items-center justify-center gap-1.5 mt-4">
              <ShieldCheck className="w-4 h-4 text-green-500" />
              <span className="text-xs text-gray-500">Ambiente Criptografado e Seguro</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// --- Stripe waiting view (polls until webhook confirms) ---
const StripeWaitingView = ({ txnId, checkoutId }: { txnId: string; checkoutId: string }) => {
  const [status, setStatus] = useState<string>("pending");

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      const { data } = await supabase
        .from("transactions")
        .select("status")
        .eq("id", txnId)
        .maybeSingle();
      if (cancelled) return;
      if (data?.status === "approved" || data?.status === "rejected") {
        setStatus(data.status);
      }
    };
    poll();
    const interval = setInterval(poll, 2000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [txnId]);

  if (status === "approved") return <ApprovedView checkoutId={checkoutId} txnId={txnId} />;
  if (status === "rejected") return <RejectedView />;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-950 to-purple-950 p-4">
      <div className="text-center text-white space-y-4 max-w-md">
        <div className="w-16 h-16 mx-auto rounded-full border-4 border-white/20 border-t-white animate-spin" />
        <h2 className="text-2xl font-bold">A confirmar pagamento...</h2>
        <p className="text-white/70">Estamos a aguardar a confirmação do Stripe. Isto demora apenas alguns segundos.</p>
      </div>
    </div>
  );
};

// --- Main Router ---
const PaymentConfirmation = () => {
  const { checkoutId } = useParams();
  const [searchParams] = useSearchParams();

  // Parse status - handle double ? from gateway
  const rawUrl = window.location.href;
  let status = searchParams.get("status");
  let txnId = searchParams.get("txn");
  const stripeSessionId = searchParams.get("stripe_session_id");

  // Fallback: parse from raw URL if double ? broke URLSearchParams
  if (!status && rawUrl.includes("status=")) {
    const match = rawUrl.match(/[?&]status=([^&?]+)/);
    if (match) status = match[1];
  }
  if (!txnId && rawUrl.includes("txn=")) {
    const match = rawUrl.match(/[?&]txn=([^&?]+)/);
    if (match) txnId = match[1];
  }

  // Also try to get checkout from query params (callback puts it there)
  let resolvedCheckoutId = checkoutId || searchParams.get("checkout") || "";
  if (!resolvedCheckoutId && rawUrl.includes("checkout=")) {
    const match = rawUrl.match(/[?&]checkout=([^&?]+)/);
    if (match) resolvedCheckoutId = match[1];
  }

  // Stripe success redirect
  if (stripeSessionId && txnId) {
    return <StripeWaitingView txnId={txnId} checkoutId={resolvedCheckoutId} />;
  }

  if (status === "approved" && resolvedCheckoutId) {
    return <ApprovedView checkoutId={resolvedCheckoutId} txnId={txnId} />;
  }

  if (status === "rejected") {
    return <RejectedView />;
  }

  return <ManualPaymentView checkoutId={resolvedCheckoutId} />;
};

export default PaymentConfirmation;

export const Route = createFileRoute("/checkout/$checkoutId_/payment")({
  ssr: false,
  head: () => ({ meta: [{ title: "Confirmar pagamento | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Confirmar pagamento | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: PaymentConfirmation,
});
