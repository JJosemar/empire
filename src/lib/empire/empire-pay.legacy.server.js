import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version"
};
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const { amount, checkoutId, customerName, customerEmail, customerPhone, selectedOffers, trackingParams } = await req.json();
    if (!amount || !checkoutId || !customerName) {
      return new Response(JSON.stringify({ error: "Missing required fields: amount, checkoutId, customerName" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const token = process.env["EMPIRE_PAY_TOKEN"];
    if (!token) {
      return new Response(JSON.stringify({ error: "Empire Pay token not configured" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const supabaseUrl = process.env["SUPABASE_URL"];
    const supabaseKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const supabase = createClient(supabaseUrl, supabaseKey);
    const hasTracking = trackingParams && Object.values(trackingParams).some((v) => v !== null);
    const { data: transaction, error: txnError } = await supabase.from("transactions").insert({
      checkout_id: checkoutId,
      customer_name: customerName,
      customer_email: customerEmail || "nao-informado@checkout.local",
      customer_phone: customerPhone || "900000000",
      amount,
      method: "empire_pay",
      status: "pending",
      selected_offers: selectedOffers || [],
      source: "empire_pay",
      ...hasTracking ? { tracking_params: trackingParams } : {}
    }).select().single();
    if (txnError || !transaction) {
      console.error("❌ Error creating transaction:", txnError);
      return new Response(JSON.stringify({ error: "Failed to create transaction" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    try {
      await supabase.functions.invoke("notify-webhook", {
        body: { transactionId: transaction.id, eventType: "purchase_created" }
      });
    } catch (e) {
      console.error("⚠️ Webhook error (non-fatal):", e);
    }
    const callbackUrl = `${supabaseUrl}/functions/v1/empire-pay-callback?txn=${encodeURIComponent(transaction.id)}&checkout=${encodeURIComponent(checkoutId)}`;
    return new Response(JSON.stringify({
      success: true,
      transactionId: transaction.id,
      action: "https://dudeangola.com/gatewayPay/gatewayPay",
      formData: {
        token,
        preco: String(amount),
        callback: callbackUrl
      }
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("❌ Empire Pay error:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
