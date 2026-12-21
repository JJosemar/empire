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
    const { checkoutId, customerName, customerEmail, customerPhone, selectedOffers = [], trackingParams, successUrl, cancelUrl } = body;
    if (!checkoutId || !customerName) {
      return new Response(JSON.stringify({ error: "checkoutId and customerName required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const { data: checkout, error: chkErr } = await supabase.from("checkouts").select("*").eq("id", checkoutId).single();
    if (chkErr || !checkout) {
      return new Response(JSON.stringify({ error: "Checkout not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    if (!checkout.stripe_enabled || !checkout.stripe_price) {
      return new Response(JSON.stringify({ error: "Stripe not enabled for this checkout" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    let stripeConfig = null;
    if (checkout.stripe_account_id) {
      const { data } = await supabase.from("stripe_config").select("*").eq("id", checkout.stripe_account_id).eq("user_id", checkout.user_id).eq("active", true).maybeSingle();
      stripeConfig = data;
    }
    if (!stripeConfig) {
      const { data } = await supabase.from("stripe_config").select("*").eq("user_id", checkout.user_id).eq("active", true).order("is_default", { ascending: false }).order("created_at", { ascending: true }).limit(1).maybeSingle();
      stripeConfig = data;
    }
    if (!stripeConfig) {
      return new Response(JSON.stringify({ error: "Vendor Stripe not configured" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const offerIds = Array.isArray(selectedOffers) ? [...new Set(selectedOffers)] : [];
    if (offerIds.length !== selectedOffers.length || offerIds.some((id) => typeof id !== "string")) {
      return new Response(JSON.stringify({ error: "Invalid selected offers" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    let totalAmount = Number(checkout.stripe_price);
    if (offerIds.length > 0) {
      const { data: offers, error: offersError } = await supabase.from("orderbumps").select("id, value, name").eq("checkout_id", checkoutId).eq("active", true).in("id", offerIds);
      if (offersError || !offers || offers.length !== offerIds.length) {
        return new Response(JSON.stringify({ error: "One or more offers do not belong to this checkout" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      for (const o of offers) totalAmount += Number(o.value);
    }
    const currency = (checkout.stripe_currency || stripeConfig.default_currency || "USD").toLowerCase();
    const amountInCents = Math.round(totalAmount * 100);
    const stripe = new Stripe(stripeConfig.secret_key, { apiVersion: "2024-12-18.acacia" });
    const { data: transaction, error: txErr } = await supabase.from("transactions").insert({
      checkout_id: checkoutId,
      customer_name: customerName,
      customer_email: customerEmail || null,
      customer_phone: customerPhone || "000000000",
      customer_ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
      amount: totalAmount,
      currency: currency.toUpperCase(),
      method: "card",
      status: "pending",
      payment_provider: "stripe",
      selected_offers: selectedOffers,
      source: "stripe",
      ...trackingParams ? { tracking_params: trackingParams } : {}
    }).select().single();
    if (txErr || !transaction) {
      console.error("TX insert error:", txErr);
      return new Response(JSON.stringify({ error: "Failed to create transaction" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    let stripeCustomerId;
    if (customerEmail) {
      try {
        const existing = await stripe.customers.list({ email: customerEmail, limit: 1 });
        if (existing.data.length > 0) {
          stripeCustomerId = existing.data[0].id;
        } else {
          const created = await stripe.customers.create({
            email: customerEmail,
            name: customerName,
            phone: customerPhone || undefined,
            metadata: { checkout_id: checkoutId, user_id: checkout.user_id }
          });
          stripeCustomerId = created.id;
        }
      } catch (e) {
        console.warn("customer reuse failed:", e);
      }
    }
    const origin = req.headers.get("origin") || req.headers.get("referer")?.split("/").slice(0, 3).join("/") || "";
    const sUrl = successUrl || `${origin}/payment-confirmation?stripe_session_id={CHECKOUT_SESSION_ID}&tx=${transaction.id}`;
    const cUrl = cancelUrl || `${origin}/checkout/${checkout.url_slug || checkoutId}`;
    const localeMap = { pt: "pt", en: "en", es: "es", fr: "fr" };
    const locale = localeMap[checkout.checkout_language] || "auto";
    const trackingMeta = {};
    if (trackingParams) {
      for (const [k, v] of Object.entries(trackingParams)) {
        if (v != null)
          trackingMeta[`t_${k}`.slice(0, 40)] = String(v).slice(0, 500);
      }
    }
    const statementSuffix = (checkout.name || "").replace(/[^a-zA-Z0-9 ]/g, "").slice(0, 22) || undefined;
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{
        price_data: {
          currency,
          product_data: { name: checkout.name, ...checkout.product_image_url ? { images: [checkout.product_image_url] } : {} },
          unit_amount: amountInCents
        },
        quantity: 1
      }],
      ...stripeCustomerId ? { customer: stripeCustomerId } : { customer_email: customerEmail || undefined },
      ...stripeCustomerId ? { customer_update: { address: "auto", name: "auto" } } : {},
      locale,
      billing_address_collection: "auto",
      phone_number_collection: { enabled: !customerPhone },
      success_url: sUrl,
      cancel_url: cUrl,
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 23,
      payment_intent_data: {
        description: checkout.name,
        ...statementSuffix ? { statement_descriptor_suffix: statementSuffix } : {},
        metadata: {
          transaction_id: transaction.id,
          checkout_id: checkoutId,
          user_id: checkout.user_id,
          ...trackingMeta
        }
      },
      metadata: {
        transaction_id: transaction.id,
        checkout_id: checkoutId,
        user_id: checkout.user_id,
        ...trackingMeta
      }
    }, {
      idempotencyKey: `tx_${transaction.id}`
    });
    await supabase.from("transactions").update({
      stripe_session_id: session.id,
      ...stripeCustomerId ? { stripe_customer_id: stripeCustomerId } : {}
    }).eq("id", transaction.id);
    try {
      await supabase.functions.invoke("notify-webhook", {
        body: { transactionId: transaction.id, eventType: "purchase_created" }
      });
    } catch (e) {
      console.error("webhook err:", e);
    }
    return new Response(JSON.stringify({
      success: true,
      url: session.url,
      sessionId: session.id,
      transactionId: transaction.id
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("stripe-create-session error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
