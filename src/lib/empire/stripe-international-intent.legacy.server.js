import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};
export const handler = async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });
  try {
    const supabase = createClient(process.env["SUPABASE_URL"] ?? "", process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "");
    const body = await req.json();
    const { checkoutId, customerName, customerEmail, customerPhone, selectedOffers = [], trackingParams, stripeAccountId, keyOnly } = body;
    if (!checkoutId)
      return new Response(JSON.stringify({ error: "checkoutId required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const { data: checkout } = await supabase.from("checkouts").select("*").eq("id", checkoutId).single();
    if (!checkout || !checkout.stripe_enabled || !checkout.stripe_price) {
      return new Response(JSON.stringify({ error: "Stripe not enabled" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    let stripeConfig = null;
    const accountId = stripeAccountId || checkout.stripe_account_id;
    if (accountId) {
      const { data } = await supabase.from("stripe_config").select("*").eq("id", accountId).eq("user_id", checkout.user_id).eq("active", true).maybeSingle();
      stripeConfig = data;
    }
    if (!stripeConfig) {
      const { data } = await supabase.from("stripe_config").select("*").eq("user_id", checkout.user_id).eq("active", true).order("is_default", { ascending: false }).order("created_at", { ascending: true }).limit(1).maybeSingle();
      stripeConfig = data;
    }
    if (!stripeConfig)
      return new Response(JSON.stringify({ error: "Vendor Stripe not configured" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const offerIds = Array.isArray(selectedOffers) ? [...new Set(selectedOffers)] : [];
    if (offerIds.length !== selectedOffers.length || offerIds.some((id) => typeof id !== "string")) {
      return new Response(JSON.stringify({ error: "Invalid selected offers" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    let total = Number(checkout.stripe_price);
    if (offerIds.length > 0) {
      const { data: offers, error: offersError } = await supabase.from("orderbumps").select("id, value").eq("checkout_id", checkoutId).eq("active", true).in("id", offerIds);
      if (offersError || !offers || offers.length !== offerIds.length) {
        return new Response(JSON.stringify({ error: "One or more offers do not belong to this checkout" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      for (const o of offers) total += Number(o.value);
    }
    const currency = (checkout.stripe_currency || stripeConfig.default_currency || "USD").toLowerCase();
    const amount = Math.round(total * 100);
    const stripe = new Stripe(stripeConfig.secret_key, { apiVersion: "2024-12-18.acacia" });
    if (keyOnly) {
      return new Response(JSON.stringify({
        success: true,
        keyOnly: true,
        publishableKey: stripeConfig.publishable_key,
        amount: total,
        currency: currency.toUpperCase(),
        productName: checkout.name,
        productImage: checkout.product_image_url
      }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const { data: tx, error: txErr } = await supabase.from("transactions").insert({
      checkout_id: checkoutId,
      customer_name: customerName || "Pending",
      customer_email: customerEmail || null,
      customer_phone: customerPhone || "000000000",
      customer_ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
      amount: total,
      currency: currency.toUpperCase(),
      method: "card",
      status: "pending",
      payment_provider: "stripe",
      selected_offers: selectedOffers,
      source: "stripe_intl",
      ...trackingParams ? { tracking_params: trackingParams } : {}
    }).select().single();
    if (txErr || !tx)
      return new Response(JSON.stringify({ error: "tx insert failed" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const trackingMeta = {};
    if (trackingParams) {
      for (const [k, v] of Object.entries(trackingParams))
        if (v != null)
          trackingMeta[`t_${k}`.slice(0, 40)] = String(v).slice(0, 500);
    }
    const intent = await stripe.paymentIntents.create({
      amount,
      currency,
      description: checkout.name,
      automatic_payment_methods: { enabled: true },
      ...customerEmail ? { receipt_email: customerEmail } : {},
      metadata: {
        transaction_id: tx.id,
        checkout_id: checkoutId,
        user_id: checkout.user_id,
        ...trackingMeta
      }
    }, { idempotencyKey: `intl_${tx.id}` });
    await supabase.from("transactions").update({ stripe_session_id: intent.id }).eq("id", tx.id);
    return new Response(JSON.stringify({
      success: true,
      clientSecret: intent.client_secret,
      publishableKey: stripeConfig.publishable_key,
      amount: total,
      currency: currency.toUpperCase(),
      productName: checkout.name,
      productImage: checkout.product_image_url,
      transactionId: tx.id
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("intl-intent err:", e);
    return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
