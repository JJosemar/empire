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
    const { transactionId, customerName, customerEmail, customerPhone } = body;
    if (!transactionId) {
      return new Response(JSON.stringify({ error: "transactionId required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const name = customerName?.toString().trim().slice(0, 200) || undefined;
    const email = customerEmail?.toString().trim().slice(0, 255) || undefined;
    const phone = customerPhone?.toString().trim().slice(0, 40) || undefined;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return new Response(JSON.stringify({ error: "invalid email" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const { data: tx, error: txErr } = await supabase.from("transactions").select("id, checkout_id, stripe_session_id, status").eq("id", transactionId).maybeSingle();
    if (txErr || !tx) {
      return new Response(JSON.stringify({ error: "transaction not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (tx.status && tx.status !== "pending") {
      return new Response(JSON.stringify({ error: "transaction not editable" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const updates = {};
    if (name)
      updates.customer_name = name;
    if (email)
      updates.customer_email = email;
    if (phone)
      updates.customer_phone = phone;
    if (Object.keys(updates).length > 0) {
      await supabase.from("transactions").update(updates).eq("id", transactionId);
    }
    if (tx.stripe_session_id && (name || email || phone)) {
      try {
        const { data: checkout } = await supabase.from("checkouts").select("user_id, stripe_account_id").eq("id", tx.checkout_id).maybeSingle();
        if (checkout) {
          let stripeConfig = null;
          if (checkout.stripe_account_id) {
            const { data } = await supabase.from("stripe_config").select("secret_key").eq("id", checkout.stripe_account_id).eq("user_id", checkout.user_id).eq("active", true).maybeSingle();
            stripeConfig = data;
          }
          if (!stripeConfig) {
            const { data } = await supabase.from("stripe_config").select("secret_key").eq("user_id", checkout.user_id).eq("active", true).order("is_default", { ascending: false }).order("created_at", { ascending: true }).limit(1).maybeSingle();
            stripeConfig = data;
          }
          if (stripeConfig?.secret_key) {
            const stripe = new Stripe(stripeConfig.secret_key, { apiVersion: "2024-12-18.acacia" });
            const params = { metadata: {} };
            if (name)
              params.metadata.customer_name = name.slice(0, 500);
            if (email) {
              params.metadata.customer_email = email.slice(0, 500);
              params.receipt_email = email;
            }
            if (phone)
              params.metadata.customer_phone = phone.slice(0, 500);
            await stripe.paymentIntents.update(tx.stripe_session_id, params);
          }
        }
      } catch (e) {}
    }
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("update-tx-customer err:", e);
    return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
