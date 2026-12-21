import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};
const formatDate = (isoString) => {
  if (!isoString)
    return null;
  const d = new Date(isoString);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
};
const DEFAULT_AOA_TO_USD_RATE = 920;
const mapPaymentMethod = (method) => {
  const m = (method || "").toLowerCase();
  if (m === "reference")
    return "boleto";
  if (m === "express")
    return "pix";
  if (m === "credit_card")
    return "credit_card";
  return "boleto";
};
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const supabase = createClient(process.env["SUPABASE_URL"] ?? "", process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "");
    const body = await req.json();
    const { transactionId, receiptId, userId, status, trackingParameters: rawTrackingParams } = body;
    if (!userId) {
      return new Response(JSON.stringify({ success: false, error: "userId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    if (!status || !["waiting_payment", "paid", "refused", "refunded"].includes(status)) {
      return new Response(JSON.stringify({ success: false, error: "Invalid status" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const { data: utmifyConfig, error: utmifyError } = await supabase.from("utmify_integration").select("*").eq("user_id", userId).eq("connected", true).maybeSingle();
    if (utmifyError || !utmifyConfig) {
      return new Response(JSON.stringify({ success: true, message: "No active UTMify integration" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const currencyMode = utmifyConfig.currency_mode || "USD";
    const userRateUsd = utmifyConfig.exchange_rate_usd || DEFAULT_AOA_TO_USD_RATE;
    const userRateBrl = utmifyConfig.exchange_rate_brl || 150;
    const apiToken = utmifyConfig.utmify_id;
    let orderId;
    let checkoutId;
    let customerName;
    let customerEmail;
    let customerPhone;
    let amount;
    let paymentMethod;
    let createdAt;
    let approvedDate = null;
    let selectedOffers = [];
    let customerIp = null;
    if (receiptId) {
      const { data: receipt, error: receiptError } = await supabase.from("receipts").select("*, checkouts!inner(id, name, user_id, payment_method)").eq("id", receiptId).single();
      if (receiptError || !receipt) {
        throw new Error(`Receipt not found: ${receiptId}`);
      }
      if (transactionId) {
        orderId = transactionId;
      } else {
        const { data: matchingTx } = await supabase.from("transactions").select("id").eq("checkout_id", receipt.checkout_id).eq("customer_phone", receipt.customer_phone).order("created_at", { ascending: false }).limit(1).maybeSingle();
        orderId = matchingTx?.id || receipt.id;
      }
      let originalCreatedAt = null;
      if (orderId && orderId !== receiptId) {
        const { data: origTx } = await supabase.from("transactions").select("created_at, customer_ip").eq("id", orderId).maybeSingle();
        if (origTx?.created_at) {
          originalCreatedAt = origTx.created_at;
        }
        customerIp = origTx?.customer_ip || null;
      }
      checkoutId = receipt.checkout_id;
      customerName = receipt.customer_name;
      customerEmail = receipt.customer_email;
      customerPhone = receipt.customer_phone;
      amount = receipt.amount;
      paymentMethod = receipt.checkouts?.payment_method || "reference";
      createdAt = formatDate(originalCreatedAt || receipt.created_at);
      approvedDate = formatDate(receipt.updated_at);
      selectedOffers = receipt.selected_offers || [];
    } else if (transactionId) {
      const { data: transaction, error: transactionError } = await supabase.from("transactions").select("*, checkouts!inner(id, name, user_id, payment_method)").eq("id", transactionId).single();
      if (transactionError || !transaction) {
        throw new Error(`Transaction not found: ${transactionId}`);
      }
      orderId = transaction.id;
      checkoutId = transaction.checkout_id;
      customerName = transaction.customer_name;
      customerEmail = transaction.customer_email;
      customerPhone = transaction.customer_phone;
      amount = transaction.amount;
      paymentMethod = transaction.method || transaction.checkouts?.payment_method || "reference";
      createdAt = formatDate(transaction.created_at);
      selectedOffers = transaction.selected_offers || [];
      customerIp = transaction.customer_ip || null;
    } else {
      return new Response(JSON.stringify({ success: false, error: "transactionId or receiptId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const resolvedTxIdForTracking = transactionId || (orderId !== receiptId ? orderId : null);
    let trackingParameters = rawTrackingParams;
    const hasPassedTracking = trackingParameters && Object.values(trackingParameters).some((v) => v !== null);
    if (!hasPassedTracking && resolvedTxIdForTracking) {
      const { data: txRecord } = await supabase.from("transactions").select("tracking_params").eq("id", resolvedTxIdForTracking).maybeSingle();
      if (txRecord?.tracking_params) {
        trackingParameters = txRecord.tracking_params;
      }
    }
    const hasFinalTracking = trackingParameters && Object.values(trackingParameters).some((v) => v !== null);
    if (!hasFinalTracking) {
      trackingParameters = {
        src: null,
        sck: null,
        utm_source: "direct",
        utm_campaign: null,
        utm_medium: null,
        utm_content: null,
        utm_term: null
      };
    }
    const { data: checkout } = await supabase.from("checkouts").select("id, name, price").eq("id", checkoutId).single();
    const effectiveCurrency = currencyMode === "BRL" ? "BRL" : "USD";
    const effectiveRate = effectiveCurrency === "USD" ? userRateUsd : userRateBrl;
    const mainProductPrice = checkout?.price || amount;
    const productsArray = [];
    const mainPriceConverted = mainProductPrice / effectiveRate;
    const mainPriceInCents = Math.round(mainPriceConverted * 100);
    productsArray.push({
      id: checkoutId,
      name: checkout?.name || "Produto",
      planId: null,
      planName: null,
      quantity: 1,
      priceInCents: mainPriceInCents
    });
    if (selectedOffers && selectedOffers.length > 0) {
      for (const offer of selectedOffers) {
        const offerId = typeof offer === "string" ? offer : offer.id;
        const offerName = typeof offer === "object" ? offer.name : null;
        const offerValue = typeof offer === "object" ? offer.value : null;
        if (offerValue) {
          const bumpConverted = offerValue / effectiveRate;
          const bumpCents = Math.round(bumpConverted * 100);
          productsArray.push({
            id: offerId || checkoutId,
            name: offerName || "Order Bump",
            planId: null,
            planName: null,
            quantity: 1,
            priceInCents: bumpCents
          });
        } else if (offerId) {
          const { data: bumpData } = await supabase.from("orderbumps").select("id, name, value").eq("id", offerId).maybeSingle();
          if (bumpData) {
            const bumpConverted = bumpData.value / effectiveRate;
            const bumpCents = Math.round(bumpConverted * 100);
            productsArray.push({
              id: bumpData.id,
              name: bumpData.name,
              planId: null,
              planName: null,
              quantity: 1,
              priceInCents: bumpCents
            });
          }
        }
      }
    }
    const totalAmountConverted = amount / effectiveRate;
    const totalPriceInCents = Math.round(totalAmountConverted * 100);
    const payload = {
      orderId,
      platform: "EmpirePay",
      paymentMethod: mapPaymentMethod(paymentMethod),
      status,
      createdAt,
      approvedDate: status === "paid" ? approvedDate : null,
      refundedAt: status === "refunded" ? approvedDate || formatDate(new Date().toISOString()) : null,
      customer: {
        name: customerName,
        email: customerEmail || null,
        phone: customerPhone || null,
        document: null,
        country: "AO",
        ip: customerIp || null
      },
      products: productsArray,
      trackingParameters: {
        src: trackingParameters?.src || null,
        sck: trackingParameters?.sck || null,
        utm_source: trackingParameters?.utm_source || null,
        utm_campaign: trackingParameters?.utm_campaign || null,
        utm_medium: trackingParameters?.utm_medium || null,
        utm_content: trackingParameters?.utm_content || null,
        utm_term: trackingParameters?.utm_term || null
      },
      commission: {
        totalPriceInCents,
        gatewayFeeInCents: 0,
        userCommissionInCents: totalPriceInCents,
        currency: effectiveCurrency
      }
    };
    const MAX_RETRIES = 3;
    let lastError = "";
    let lastStatus = 0;
    for (let attempt = 1;attempt <= MAX_RETRIES; attempt++) {
      try {
        if (attempt > 1) {
          const delayMs = Math.pow(2, attempt - 1) * 1000;
          await new Promise((r) => setTimeout(r, delayMs));
        }
        const controller = new AbortController;
        const timeoutId = setTimeout(() => controller.abort(), 15000);
        const utmifyResponse = await empireFetch("https://api.utmify.com.br/api-credentials/orders", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-token": apiToken
          },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        const responseText = await utmifyResponse.text();
        lastStatus = utmifyResponse.status;
        if (utmifyResponse.ok) {
          await supabase.from("utmify_integration").update({ last_sync: new Date().toISOString() }).eq("user_id", userId);
          return new Response(JSON.stringify({
            success: true,
            status: utmifyResponse.status,
            message: "Order sent to UTMify successfully",
            attempts: attempt
          }), {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }
        if (utmifyResponse.status >= 400 && utmifyResponse.status < 500 && utmifyResponse.status !== 429) {
          console.error(`❌ UTMify API client error [${utmifyResponse.status}], not retrying:`, responseText);
          return new Response(JSON.stringify({
            success: false,
            status: utmifyResponse.status,
            error: responseText,
            attempts: attempt
          }), {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }
        lastError = responseText;
      } catch (fetchErr) {
        lastError = fetchErr.name === "AbortError" ? "Timeout (15s)" : fetchErr.message;
      }
    }
    console.error(`❌ UTMify failed after ${MAX_RETRIES} attempts. Last error: ${lastError}`);
    try {
      await supabase.from("webhook_logs").insert({
        user_id: userId,
        event_type: `utmify_${status}`,
        payload,
        response_status: lastStatus || null,
        response_body: lastError,
        success: false,
        error_message: `Failed after ${MAX_RETRIES} retries: ${lastError}`,
        retry_count: MAX_RETRIES
      });
    } catch (logErr) {
      console.error("⚠️ Could not log failure:", logErr);
    }
    return new Response(JSON.stringify({
      success: false,
      error: `Failed after ${MAX_RETRIES} retries: ${lastError}`,
      attempts: MAX_RETRIES
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (error) {
    console.error("❌ Error in utmify-send-order:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
