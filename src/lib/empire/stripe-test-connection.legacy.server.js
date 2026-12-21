import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
export const handler = async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const supabase = createClient(process.env["SUPABASE_URL"], process.env["SUPABASE_ANON_KEY"], { global: { headers: { Authorization: authHeader } } });
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const body = await req.json().catch(() => ({}));
    const secretKey = (body.secret_key || "").trim();
    if (!secretKey || !secretKey.startsWith("sk_")) {
      return new Response(JSON.stringify({ ok: false, error: "Secret Key inválida (deve começar por sk_)" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const stripeRes = await empireFetch("https://api.stripe.com/v1/account", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`
      }
    });
    const stripeData = await stripeRes.json().catch(() => ({}));
    if (!stripeRes.ok) {
      return new Response(JSON.stringify({
        ok: false,
        error: stripeData?.error?.message || "Falha ao autenticar no Stripe",
        code: stripeData?.error?.code
      }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({
      ok: true,
      mode: secretKey.startsWith("sk_test_") ? "test" : "live",
      account_id: stripeData.id,
      business_name: stripeData.settings?.dashboard?.display_name || stripeData.business_profile?.name || null,
      country: stripeData.country,
      default_currency: stripeData.default_currency?.toUpperCase(),
      charges_enabled: stripeData.charges_enabled,
      payouts_enabled: stripeData.payouts_enabled
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: e.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
