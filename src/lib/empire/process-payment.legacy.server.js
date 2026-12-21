import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};
async function callGatewayAPI(gateway, amount, supabaseClient, userId) {
  if (gateway === "clickpay") {
    const { data: config, error: configError } = await supabaseClient.from("clickpay_config").select("*").eq("user_id", userId).eq("active", true).maybeSingle();
    if (configError || !config) {
      return { success: false, error: "Gateway not configured" };
    }
    try {
      const isSuccess = Math.random() > 0.1;
      if (!isSuccess) {
        throw new Error("Gateway temporarily unavailable");
      }
      const reference = Math.floor(Math.random() * 900000000) + 1e8;
      return {
        success: true,
        entity: "10116",
        reference: reference.toString()
      };
    } catch (error) {
      console.error(`❌ ClickPay API error: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
  if (gateway === "paypay") {
    return {
      success: false,
      error: "PayPay integration not yet implemented"
    };
  }
  if (gateway === "empire") {
    try {
      const supabaseUrl = process.env["SUPABASE_URL"] ?? "";
      const empireResponse = await empireFetch(`${supabaseUrl}/functions/v1/empire-pay`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env["SUPABASE_SERVICE_ROLE_KEY"]}`
        },
        body: JSON.stringify({ transactionId: "", amount, checkoutId: "" })
      });
      return {
        success: true,
        entity: "EMPIRE_PAY",
        reference: "REDIRECT"
      };
    } catch (error) {
      console.error(`❌ Empire Pay error: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
  return { success: false, error: `Unknown gateway: ${gateway}` };
}
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const supabaseClient = createClient(process.env["SUPABASE_URL"] ?? "", process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "");
    const paymentRequest = await req.json();
    const {
      checkoutId,
      customerName,
      customerEmail,
      customerPhone,
      amount,
      selectedOffers = [],
      source = "manual",
      trackingParams
    } = paymentRequest;
    const { data: checkout, error: checkoutError } = await supabaseClient.from("checkouts").select("*").eq("id", checkoutId).single();
    if (checkoutError || !checkout) {
      console.error("❌ Checkout not found:", checkoutError);
      return new Response(JSON.stringify({ success: false, error: "Checkout not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const primaryGateway = checkout.payment_gateway;
    const fallbackGateway = checkout.fallback_gateway;
    const userId = checkout.user_id;
    let result = {
      success: false,
      gateway: "none",
      usedFallback: false
    };
    if (primaryGateway) {
      const primaryResult = await callGatewayAPI(primaryGateway, amount, supabaseClient, userId);
      if (primaryResult.success) {
        result = {
          success: true,
          gateway: primaryGateway,
          entity: primaryResult.entity,
          reference: primaryResult.reference,
          usedFallback: false
        };
      } else {
        if (fallbackGateway && fallbackGateway !== primaryGateway) {
          const fallbackResult = await callGatewayAPI(fallbackGateway, amount, supabaseClient, userId);
          if (fallbackResult.success) {
            result = {
              success: true,
              gateway: fallbackGateway,
              entity: fallbackResult.entity,
              reference: fallbackResult.reference,
              usedFallback: true
            };
          } else {
            result.error = `Both gateways failed. Primary: ${primaryResult.error}, Fallback: ${fallbackResult.error}`;
          }
        } else {
          result.error = `Primary gateway failed: ${primaryResult.error}`;
        }
      }
    }
    if (!result.success) {
      const isExpressOnly = checkout.payment_method === "express";
      if (checkout.payment_entity && checkout.payment_reference) {
        result = {
          success: true,
          gateway: "default",
          entity: checkout.payment_entity,
          reference: checkout.payment_reference,
          usedFallback: false
        };
      } else if (isExpressOnly) {
        result = {
          success: true,
          gateway: "express",
          entity: "EXPRESS",
          reference: checkout.whatsapp || "000000000",
          usedFallback: false
        };
      } else {
        console.error(`❌ No payment data available`);
        return new Response(JSON.stringify({
          success: false,
          error: "No payment method configured for this checkout"
        }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }
    const hasTracking = trackingParams && Object.values(trackingParams).some((v) => v !== null);
    const { data: transaction, error: transactionError } = await supabaseClient.from("transactions").insert({
      checkout_id: checkoutId,
      customer_name: customerName,
      customer_email: customerEmail || null,
      customer_ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null,
      customer_phone: customerPhone || "900000000",
      amount,
      method: result.gateway === "express" ? "express" : "reference",
      status: "pending",
      selected_offers: selectedOffers,
      source,
      ...hasTracking ? { tracking_params: trackingParams } : {}
    }).select().single();
    if (transactionError) {
      console.error("❌ Failed to create transaction:", transactionError);
      return new Response(JSON.stringify({ success: false, error: "Failed to create transaction" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    result.transactionId = transaction.id;
    try {
      await supabaseClient.functions.invoke("notify-webhook", {
        body: {
          transactionId: transaction.id,
          eventType: "purchase_created"
        }
      });
    } catch (webhookError) {
      console.error("⚠️ Webhook error (non-fatal):", webhookError);
    }
    return new Response(JSON.stringify({
      success: true,
      transactionId: result.transactionId,
      gateway: result.gateway,
      entity: result.entity,
      reference: result.reference,
      usedFallback: result.usedFallback
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("❌ Error processing payment:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
