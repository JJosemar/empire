import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};
async function callGatewayAPI(gateway, amount, supabaseClient, userId) {
  if (gateway === "clickpay") {
    // ClickPay is configured as an outbound event integration elsewhere; it does
    // not issue payment entities/references. Never fabricate a successful payment
    // instruction. The caller may safely fall back to the checkout's own payment
    // entity/reference below.
    return {
      success: false,
      error: "ClickPay não disponibiliza geração de referências neste fluxo."
    };
  }
  if (gateway === "paypay") {
    return {
      success: false,
      error: "PayPay integration not yet implemented"
    };
  }
  if (gateway === "empire") {
    // Empire Pay has a dedicated redirect flow in the checkout UI. This generic
    // reference-payment path has no valid transaction context for that gateway.
    return {
      success: false,
      error: "Empire Pay requer o fluxo de redirecionamento próprio."
    };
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
      offerId,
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
    const offerIds = Array.isArray(selectedOffers) ? [...new Set(selectedOffers)] : [];
    if (offerIds.length !== selectedOffers.length || offerIds.some((id) => typeof id !== "string")) {
      return new Response(JSON.stringify({ success: false, error: "Invalid selected offers" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    let serverAmount = Number(checkout.price);
    if (offerId) {
      if (typeof offerId !== "string") {
        return new Response(JSON.stringify({ success: false, error: "Invalid checkout offer" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const { data: offer, error: offerError } = await supabaseClient.from("offers").select("price").eq("id", offerId).eq("checkout_id", checkoutId).maybeSingle();
      if (offerError || !offer) {
        return new Response(JSON.stringify({ success: false, error: "Offer does not belong to this checkout" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      serverAmount = Number(offer.price);
    }
    if (!Number.isFinite(serverAmount) || serverAmount <= 0) {
      return new Response(JSON.stringify({ success: false, error: "Checkout price is invalid" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (offerIds.length > 0) {
      const { data: offers, error: offersError } = await supabaseClient
        .from("orderbumps")
        .select("id, value")
        .eq("checkout_id", checkoutId)
        .eq("active", true)
        .in("id", offerIds);
      if (offersError || !offers || offers.length !== offerIds.length) {
        return new Response(JSON.stringify({ success: false, error: "One or more offers do not belong to this checkout" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      for (const offer of offers) serverAmount += Number(offer.value);
    }
    if (!Number.isFinite(serverAmount) || serverAmount <= 0 || !Number.isFinite(Number(amount)) || Math.abs(Number(amount) - serverAmount) > 0.01) {
      return new Response(JSON.stringify({ success: false, error: "Payment amount does not match checkout pricing", expectedAmount: serverAmount }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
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
      amount: serverAmount,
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
      amount: serverAmount,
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
