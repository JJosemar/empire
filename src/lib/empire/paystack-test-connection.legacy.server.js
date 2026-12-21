import { empireFetch } from "./transport.server";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" };
export const handler = async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });
  try {
    const { secret_key } = await req.json();
    if (!secret_key || typeof secret_key !== "string" || !secret_key.startsWith("sk_")) {
      return new Response(JSON.stringify({ ok: false, error: "Secret Key inválida (deve começar por sk_)" }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const r = await empireFetch("https://api.paystack.co/balance", {
      headers: { Authorization: `Bearer ${secret_key}` }
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data?.status === false) {
      return new Response(JSON.stringify({ ok: false, error: data?.message || `Paystack respondeu ${r.status}` }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const balances = Array.isArray(data?.data) ? data.data : [];
    const currencies = balances.map((b) => b.currency).filter(Boolean);
    const mode = secret_key.startsWith("sk_test_") ? "test" : "live";
    return new Response(JSON.stringify({ ok: true, mode, currencies, balances }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: e.message }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
