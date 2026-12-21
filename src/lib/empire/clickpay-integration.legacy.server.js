import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};
function generateHmacSignature(payload, secret) {
  const hmac = createHmac("sha256", secret);
  hmac.update(payload);
  return hmac.digest("hex");
}
async function fetchWithRetry(url, options, maxRetries = 3) {
  let lastError = null;
  for (let attempt = 0;attempt < maxRetries; attempt++) {
    try {
      const controller = new AbortController;
      const timeoutId = setTimeout(() => controller.abort(), 1e4);
      const response = await empireFetch(url, {
        ...options,
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      return response;
    } catch (error) {
      lastError = error;
      console.error(`Attempt ${attempt + 1} failed:`, error.message);
      if (attempt < maxRetries - 1) {
        const delay = Math.pow(2, attempt) * 1000;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError || new Error("Max retries exceeded");
}
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const supabaseClient = createClient(process.env["SUPABASE_URL"] ?? "", process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "");
    const {
      receiptId,
      transactionId,
      eventType,
      userId,
      test = false
    } = await req.json();
    let clickpayConfig;
    if (userId) {
      const { data: config, error: configError } = await supabaseClient.from("clickpay_config").select("*").eq("user_id", userId).eq("active", true).maybeSingle();
      if (configError) {
        console.error("Error fetching ClickPay config:", configError);
      }
      clickpayConfig = config;
    }
    let payload;
    let finalUserId = userId;
    if (transactionId) {
      const { data: transaction, error: transactionError } = await supabaseClient.from("transactions").select(`
          *,
          checkouts!inner(
            id,
            name,
            user_id,
            price
          )
        `).eq("id", transactionId).single();
      if (transactionError || !transaction) {
        throw new Error("Transaction not found");
      }
      finalUserId = transaction.checkouts?.user_id;
      const selectedOffers = transaction.selected_offers || [];
      const products = [
        { name: transaction.checkouts?.name || "Produto Principal", price: transaction.checkouts?.price || 0 },
        ...selectedOffers.map((offer) => ({
          name: offer.name || "Order Bump",
          price: offer.value || offer.price || 0
        }))
      ];
      payload = {
        event: "sale.created",
        timestamp: new Date().toISOString(),
        source: "empire_checkout",
        data: {
          transaction_id: transaction.id,
          checkout_id: transaction.checkout_id,
          checkout_name: transaction.checkouts?.name,
          customer: {
            name: transaction.customer_name,
            email: transaction.customer_email || undefined,
            phone: transaction.customer_phone
          },
          payment: {
            amount: transaction.amount,
            currency: "AOA",
            method: transaction.method || "reference_payment",
            status: transaction.status
          },
          products
        }
      };
    } else if (receiptId) {
      const { data: receipt, error: receiptError } = await supabaseClient.from("receipts").select(`
          *,
          checkouts!inner(
            id,
            name,
            user_id,
            price
          )
        `).eq("id", receiptId).single();
      if (receiptError || !receipt) {
        throw new Error("Receipt not found");
      }
      finalUserId = receipt.checkouts?.user_id;
      let eventName = "sale.approved";
      if (receipt.status === "rejected" || receipt.status === "rejeitado") {
        eventName = "sale.rejected";
      }
      const selectedOffers = receipt.selected_offers || [];
      const products = [
        { name: receipt.checkouts?.name || "Produto Principal", price: receipt.checkouts?.price || 0 },
        ...selectedOffers.map((offer) => ({
          name: offer.name || "Order Bump",
          price: offer.value || offer.price || 0
        }))
      ];
      payload = {
        event: eventName,
        timestamp: new Date().toISOString(),
        source: "empire_checkout",
        data: {
          receipt_id: receipt.id,
          checkout_id: receipt.checkout_id,
          checkout_name: receipt.checkouts?.name,
          customer: {
            name: receipt.customer_name,
            email: receipt.customer_email || undefined,
            phone: receipt.customer_phone
          },
          payment: {
            amount: receipt.amount,
            currency: "AOA",
            method: "reference_payment",
            status: receipt.status || "pending"
          },
          products
        }
      };
    } else if (test) {
      payload = {
        event: "test",
        timestamp: new Date().toISOString(),
        source: "empire_checkout",
        data: {
          checkout_id: "test-checkout-id",
          checkout_name: "Test Product",
          customer: {
            name: "Test Customer",
            email: "test@empirecheckout.com",
            phone: "+244912345678"
          },
          payment: {
            amount: 5000,
            currency: "AOA",
            method: "reference_payment",
            status: "approved"
          },
          products: [
            { name: "Test Product", price: 5000 }
          ]
        }
      };
    } else {
      throw new Error("Either receiptId, transactionId, or test flag is required");
    }
    if (!clickpayConfig && finalUserId) {
      const { data: config } = await supabaseClient.from("clickpay_config").select("*").eq("user_id", finalUserId).eq("active", true).maybeSingle();
      clickpayConfig = config;
    }
    if (!clickpayConfig) {
      return new Response(JSON.stringify({
        success: true,
        message: "No active ClickPay configuration",
        payload: test ? payload : undefined
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    if (test) {
      return new Response(JSON.stringify({
        success: true,
        message: "Test payload generated",
        payload,
        config: {
          hasApiKey: !!clickpayConfig.api_key,
          hasWebhookSecret: !!clickpayConfig.webhook_secret
        }
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const payloadString = JSON.stringify(payload);
    const headers = {
      "Content-Type": "application/json",
      "X-ClickPay-Secret-Key": clickpayConfig.api_key,
      "X-Request-ID": crypto.randomUUID(),
      "User-Agent": "EmpireCheckout-Integration/1.0"
    };
    if (clickpayConfig.public_key) {
      headers["X-ClickPay-Public-Key"] = clickpayConfig.public_key;
    }
    if (clickpayConfig.webhook_secret) {
      headers["X-ClickPay-Signature"] = generateHmacSignature(payloadString, clickpayConfig.webhook_secret);
    }
    const clickpayApiUrl = `https://api.clickpay.ao/v1/webhooks/empire-checkout`;
    let success = false;
    let responseStatus = null;
    let responseBody = null;
    let errorMessage = null;
    try {
      const response = await fetchWithRetry(clickpayApiUrl, {
        method: "POST",
        headers,
        body: payloadString
      });
      responseStatus = response.status;
      responseBody = await response.text();
      success = response.ok;
      await supabaseClient.from("clickpay_config").update({ last_sync: new Date().toISOString() }).eq("id", clickpayConfig.id);
    } catch (error) {
      console.error("❌ Error sending to ClickPay:", error);
      errorMessage = error.message;
    }
    await supabaseClient.from("webhook_logs").insert({
      user_id: finalUserId,
      event_type: payload.event,
      payload,
      response_status: responseStatus,
      response_body: responseBody?.substring(0, 1000),
      success,
      error_message: errorMessage
    });
    return new Response(JSON.stringify({
      success,
      message: success ? "Event sent to ClickPay" : "Failed to send to ClickPay",
      event: payload.event,
      responseStatus,
      error: errorMessage
    }), {
      status: success ? 200 : 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (error) {
    console.error("❌ Error in ClickPay integration:", error);
    return new Response(JSON.stringify({
      success: false,
      error: error.message
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
