import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version"
};
function validateHmacSignature(payload, secret, signature) {
  try {
    const hmac = createHmac("sha256", secret);
    hmac.update(payload);
    const expectedSig = hmac.digest("hex");
    return expectedSig === signature;
  } catch {
    return false;
  }
}
function normalizeStatus(platform, rawStatus) {
  const statusMap = {
    clickpay: {
      paid: "approved",
      confirmed: "approved",
      success: "approved",
      completed: "approved",
      failed: "rejected",
      cancelled: "rejected",
      expired: "rejected",
      pending: "pending"
    },
    kintu: {
      PAID: "approved",
      CONFIRMED: "approved",
      SUCCESS: "approved",
      FAILED: "rejected",
      CANCELLED: "rejected",
      EXPIRED: "rejected",
      PENDING: "pending"
    },
    culonga: {
      paid: "approved",
      confirmed: "approved",
      success: "approved",
      failed: "rejected",
      cancelled: "rejected",
      expired: "rejected",
      pending: "pending"
    }
  };
  const platformMap = statusMap[platform.toLowerCase()] || {};
  return platformMap[rawStatus] || platformMap[rawStatus?.toUpperCase()] || "pending";
}
function extractReference(platform, payload) {
  switch (platform.toLowerCase()) {
    case "clickpay":
      if (payload.data?.transaction_id)
        return { type: "transaction", id: payload.data.transaction_id };
      if (payload.data?.receipt_id)
        return { type: "receipt", id: payload.data.receipt_id };
      if (payload.data?.external_reference)
        return { type: "external", id: payload.data.external_reference };
      if (payload.transaction_id)
        return { type: "transaction", id: payload.transaction_id };
      if (payload.external_id)
        return { type: "external", id: payload.external_id };
      break;
    case "kintu":
      if (payload.reference)
        return { type: "external", id: payload.reference };
      if (payload.order_id)
        return { type: "transaction", id: payload.order_id };
      if (payload.data?.reference)
        return { type: "external", id: payload.data.reference };
      break;
    case "culonga":
      if (payload.transaction_id)
        return { type: "transaction", id: payload.transaction_id };
      if (payload.reference_id)
        return { type: "external", id: payload.reference_id };
      if (payload.data?.id)
        return { type: "transaction", id: payload.data.id };
      break;
    default:
      if (payload.transaction_id)
        return { type: "transaction", id: payload.transaction_id };
      if (payload.receipt_id)
        return { type: "receipt", id: payload.receipt_id };
      if (payload.reference)
        return { type: "external", id: payload.reference };
  }
  return null;
}
function extractRawStatus(platform, payload) {
  switch (platform.toLowerCase()) {
    case "clickpay":
      return payload.data?.payment?.status || payload.status || payload.data?.status || "pending";
    case "kintu":
      return payload.status || payload.data?.status || payload.payment_status || "pending";
    case "culonga":
      return payload.status || payload.data?.status || payload.transaction_status || "pending";
    default:
      return payload.status || payload.data?.status || "pending";
  }
}
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  const supabaseClient = createClient(process.env["SUPABASE_URL"] ?? "", process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "");
  try {
    const url = new URL(req.url);
    const platform = url.searchParams.get("platform") || "unknown";
    const rawBody = await req.text();
    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON payload" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const ref = extractReference(platform, payload);
    if (!ref) {
      console.error("❌ No reference found in payload");
      return new Response(JSON.stringify({ error: "No transaction reference found in payload" }), {
        status: 422,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    let userId = null;
    let checkoutId = null;
    let transactionId = null;
    let receiptId = null;
    if (ref.type === "transaction") {
      const { data: txn } = await supabaseClient.from("transactions").select("id, checkout_id, checkouts!inner(user_id)").eq("id", ref.id).maybeSingle();
      if (txn) {
        transactionId = txn.id;
        checkoutId = txn.checkout_id;
        userId = txn.checkouts?.user_id;
      }
    } else if (ref.type === "receipt") {
      const { data: rcp } = await supabaseClient.from("receipts").select("id, checkout_id, checkouts!inner(user_id)").eq("id", ref.id).maybeSingle();
      if (rcp) {
        receiptId = rcp.id;
        checkoutId = rcp.checkout_id;
        userId = rcp.checkouts?.user_id;
      }
    } else if (ref.type === "external") {
      const { data: txn } = await supabaseClient.from("transactions").select("id, checkout_id, checkouts!inner(user_id)").ilike("receipt_url", `%${ref.id}%`).maybeSingle();
      if (txn) {
        transactionId = txn.id;
        checkoutId = txn.checkout_id;
        userId = txn.checkouts?.user_id;
      }
    }
    if (userId) {
      let webhookSecret = null;
      if (platform.toLowerCase() === "clickpay") {
        const { data: config } = await supabaseClient.from("clickpay_config").select("webhook_secret").eq("user_id", userId).eq("active", true).maybeSingle();
        webhookSecret = config?.webhook_secret ?? null;
      } else {
        const { data: config } = await supabaseClient.from("platform_integrations").select("webhook_secret").eq("user_id", userId).eq("platform", platform.toLowerCase()).eq("active", true).maybeSingle();
        webhookSecret = config?.webhook_secret ?? null;
      }
      if (webhookSecret) {
        const signature = req.headers.get("x-signature") || req.headers.get("x-clickpay-signature") || req.headers.get("x-kintu-signature") || req.headers.get("x-culonga-signature") || req.headers.get("x-webhook-signature") || req.headers.get("x-hub-signature-256")?.replace("sha256=", "") || null;
        if (signature && !validateHmacSignature(rawBody, webhookSecret, signature)) {
          console.error("❌ Invalid HMAC signature");
          return new Response(JSON.stringify({ error: "Invalid signature" }), {
            status: 401,
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }
      }
    }
    const rawStatus = extractRawStatus(platform, payload);
    const normalizedStatus = normalizeStatus(platform, rawStatus);
    if (transactionId) {
      const { error } = await supabaseClient.from("transactions").update({ status: normalizedStatus, updated_at: new Date().toISOString() }).eq("id", transactionId);
      if (error)
        console.error("Error updating transaction:", error);
      else
        console.log(`✅ Transaction ${transactionId} updated to ${normalizedStatus}`);
    } else if (receiptId) {
      const statusValue = normalizedStatus === "approved" ? "aprovado" : normalizedStatus === "rejected" ? "rejeitado" : "pendente";
      const { error } = await supabaseClient.from("receipts").update({ status: statusValue, updated_at: new Date().toISOString() }).eq("id", receiptId);
      if (error)
        console.error("Error updating receipt:", error);
      else
        console.log(`✅ Receipt ${receiptId} updated to ${statusValue}`);
    }
    if (userId && (normalizedStatus === "approved" || normalizedStatus === "rejected")) {
      const eventType = normalizedStatus === "approved" ? "purchase_confirmed" : "purchase_failed";
      const { data: userWebhooks } = await supabaseClient.from("webhooks").select("*").eq("user_id", userId).eq("event_type", eventType).eq("active", true);
      if (userWebhooks && userWebhooks.length > 0) {
        const webhookPayload = {
          event: eventType,
          timestamp: new Date().toISOString(),
          platform,
          data: {
            transaction_id: transactionId,
            receipt_id: receiptId,
            checkout_id: checkoutId,
            status: normalizedStatus,
            raw_payload: payload
          }
        };
        for (const webhook of userWebhooks) {
          try {
            await empireFetch(webhook.url, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(webhookPayload)
            });
            await supabaseClient.from("webhooks").update({ last_triggered: new Date().toISOString() }).eq("id", webhook.id);
          } catch (err) {
            console.error(`Failed to trigger user webhook ${webhook.id}:`, err);
          }
        }
      }
      if (userId && normalizedStatus === "approved") {
        try {
          await supabaseClient.functions.invoke("create-notification", {
            body: {
              user_id: userId,
              type: "purchase_confirmed",
              title: "\uD83D\uDCB3 Pagamento Confirmado",
              message: `Pagamento confirmado via ${platform}`,
              priority: "high",
              data: { transaction_id: transactionId, receipt_id: receiptId, platform }
            }
          });
        } catch (err) {
          console.error("Failed to create notification:", err);
        }
      }
    }
    await supabaseClient.from("webhook_logs").insert({
      user_id: userId || "00000000-0000-0000-0000-000000000000",
      event_type: `webhook_received_${platform}`,
      payload,
      success: true,
      response_status: 200
    });
    return new Response(JSON.stringify({
      success: true,
      platform,
      normalized_status: normalizedStatus,
      reference: ref
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("❌ Error in webhook-receiver:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
