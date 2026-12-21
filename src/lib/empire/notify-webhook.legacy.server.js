import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const supabaseClient = createClient(process.env["SUPABASE_URL"] ?? "", process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "");
    const { receiptId, transactionId, eventType } = await req.json();
    let originalTransactionId = transactionId;
    let finalEventType = eventType || "purchase_confirmed";
    let userId = null;
    let webhookPayload = {};
    if (transactionId && !receiptId) {
      const { data: transaction, error: transactionError } = await supabaseClient.from("transactions").select(`
          *,
          checkouts!inner(
            id,
            name,
            user_id
          )
        `).eq("id", transactionId).single();
      if (transactionError) {
        console.error("Error fetching transaction:", transactionError);
        throw transactionError;
      }
      if (!transaction) {
        throw new Error("Transaction not found");
      }
      userId = transaction.checkouts?.user_id;
      webhookPayload = {
        event: "sale.created",
        timestamp: new Date().toISOString(),
        data: {
          transaction_id: transaction.id,
          checkout_id: transaction.checkout_id,
          checkout_name: transaction.checkouts?.name,
          customer_name: transaction.customer_name,
          customer_email: transaction.customer_email,
          customer_phone: transaction.customer_phone,
          amount: transaction.amount,
          status: transaction.status,
          selected_offers: transaction.selected_offers,
          created_at: transaction.created_at
        }
      };
      if (eventType && ["purchase_confirmed", "purchase_failed", "purchase_created"].includes(eventType)) {
        finalEventType = eventType;
      } else {
        finalEventType = "purchase_created";
      }
    } else if (receiptId) {
      const { data: receipt, error: receiptError } = await supabaseClient.from("receipts").select(`
          *,
          checkouts!inner(
            id,
            name,
            user_id
          )
        `).eq("id", receiptId).single();
      if (receiptError) {
        console.error("Error fetching receipt:", receiptError);
        throw receiptError;
      }
      if (!receipt) {
        throw new Error("Receipt not found");
      }
      userId = receipt.checkouts?.user_id;
      if (!originalTransactionId) {
        const { data: matchingTx } = await supabaseClient.from("transactions").select("id").eq("checkout_id", receipt.checkout_id).eq("customer_phone", receipt.customer_phone).order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (matchingTx) {
          originalTransactionId = matchingTx.id;
        }
      }
      let eventName = "sale.approved";
      if (finalEventType === "purchase_failed" || receipt.status === "rejected" || receipt.status === "rejeitado") {
        eventName = "sale.rejected";
        finalEventType = "purchase_failed";
      } else {
        finalEventType = "purchase_confirmed";
      }
      webhookPayload = {
        event: eventName,
        timestamp: new Date().toISOString(),
        data: {
          receipt_id: receipt.id,
          checkout_id: receipt.checkout_id,
          checkout_name: receipt.checkouts?.name,
          customer_name: receipt.customer_name,
          customer_email: receipt.customer_email,
          customer_phone: receipt.customer_phone,
          amount: receipt.amount,
          status: receipt.status,
          selected_offers: receipt.selected_offers,
          file_url: receipt.file_url,
          updated_at: receipt.updated_at
        }
      };
    } else {
      throw new Error("Either receiptId or transactionId is required");
    }
    if (!userId) {
      throw new Error("User ID not found");
    }
    const { data: webhooks, error: webhooksError } = await supabaseClient.from("webhooks").select("*").eq("user_id", userId).eq("event_type", finalEventType).eq("active", true);
    if (webhooksError) {
      console.error("Error fetching webhooks:", webhooksError);
      throw webhooksError;
    }
    const supabaseUrl = process.env["SUPABASE_URL"];
    const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const fetchWithTimeout = (url, options, timeoutMs = 1e4) => {
      const controller = new AbortController;
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      return empireFetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
    };
    const shouldCallUtmify = receiptId && finalEventType === "purchase_confirmed" || transactionId && finalEventType === "purchase_created" || transactionId && finalEventType === "purchase_confirmed" || receiptId && finalEventType === "purchase_failed";
    let utmifyPayload = null;
    if (shouldCallUtmify) {
      const utmifyStatus = finalEventType === "purchase_confirmed" ? "paid" : finalEventType === "purchase_failed" ? "refused" : "waiting_payment";
      utmifyPayload = { userId, status: utmifyStatus };
      if (receiptId)
        utmifyPayload.receiptId = receiptId;
      if (receiptId && originalTransactionId) {
        utmifyPayload.transactionId = originalTransactionId;
      } else if (transactionId) {
        utmifyPayload.transactionId = transactionId;
      }
      const txIdForUtms = originalTransactionId || transactionId;
      if (txIdForUtms) {
        const { data: txForUtms } = await supabaseClient.from("transactions").select("tracking_params").eq("id", txIdForUtms).maybeSingle();
        if (txForUtms?.tracking_params) {
          utmifyPayload.trackingParameters = txForUtms.tracking_params;
        }
      }
    }
    let pushPayload = null;
    {
      let pushTitle = "";
      let pushBody = "";
      let pushUrl = "/dashboard";
      const pushAmount = webhookPayload.data?.amount || 0;
      const pushCheckoutName = webhookPayload.data?.checkout_name || "Empire Checkout";
      const formattedAmt = new Intl.NumberFormat("pt-AO", { minimumFractionDigits: 0 }).format(pushAmount);
      if (transactionId && finalEventType === "purchase_created") {
        pushTitle = "\uD83D\uDD14 Venda pendente!";
        pushBody = `from ${pushCheckoutName}
Valor: ${formattedAmt} Kz`;
        pushUrl = "/dashboard/receitas";
      } else if (finalEventType === "purchase_confirmed") {
        pushTitle = "\uD83D\uDCB0 Venda aprovada!";
        pushBody = `from ${pushCheckoutName}
Valor: ${formattedAmt} Kz`;
        pushUrl = "/dashboard/receitas";
      } else if (receiptId && finalEventType === "purchase_failed") {
        pushTitle = "❌ Venda rejeitada";
        pushBody = `from ${pushCheckoutName}
Valor: ${formattedAmt} Kz`;
        pushUrl = "/dashboard/receitas";
      }
      if (pushTitle && userId) {
        const { data: profile } = await supabaseClient.from("profiles").select("notif_venda_aprovada, notif_venda_pendente").eq("id", userId).maybeSingle();
        const isApproved = finalEventType === "purchase_confirmed";
        const isPending = finalEventType === "purchase_created";
        const prefOk = isApproved && profile?.notif_venda_aprovada !== false || isPending && profile?.notif_venda_pendente !== false || !isApproved && !isPending;
        if (prefOk) {
          pushPayload = { userId, title: pushTitle, body: pushBody, url: pushUrl };
        }
      }
    }
    const integrationPromises = [];
    const clickpayBody = { eventType: finalEventType, userId };
    if (receiptId)
      clickpayBody.receiptId = receiptId;
    if (transactionId)
      clickpayBody.transactionId = transactionId;
    integrationPromises.push(fetchWithTimeout(`${supabaseUrl}/functions/v1/clickpay-integration`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
      body: JSON.stringify(clickpayBody)
    }).then(async (r) => {
      const result = await r.json().catch(() => ({}));
      return { name: "clickpay", result };
    }).catch((e) => {
      console.error("⚠️ ClickPay integration error:", e.message);
      return { name: "clickpay", error: e.message };
    }));
    if (utmifyPayload) {
      integrationPromises.push(fetchWithTimeout(`${supabaseUrl}/functions/v1/utmify-send-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
        body: JSON.stringify(utmifyPayload)
      }).then(async (r) => {
        const result = await r.json().catch(() => ({}));
        return { name: "utmify", result };
      }).catch((e) => {
        console.error("⚠️ UTMify integration error:", e.message);
        return { name: "utmify", error: e.message };
      }));
    }
    if (pushPayload) {
      integrationPromises.push(fetchWithTimeout(`${supabaseUrl}/functions/v1/send-push-notification`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
        body: JSON.stringify(pushPayload)
      }).then(async (r) => {
        const result = await r.json().catch(() => ({}));
        if (result.sent > 0)
          console.log(`✅ Push delivered: ${result.sent}/${result.total}`);
        else
          console.log(`ℹ️ Push: no active devices (sent: ${result.sent || 0})`);
        return { name: "push", result };
      }).catch((e) => {
        console.error("⚠️ Push notification error:", e.message);
        return { name: "push", error: e.message };
      }));
    }
    integrationPromises.push(fetchWithTimeout(`${supabaseUrl}/functions/v1/trigger-api-integration`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
      body: JSON.stringify({
        user_id: userId,
        trigger_event: finalEventType,
        transaction_data: webhookPayload.data
      })
    }).then(async (r) => {
      const result = await r.json().catch(() => ({}));
      return { name: "api_integrations", result };
    }).catch((e) => {
      console.error("⚠️ API integrations error:", e.message);
      return { name: "api_integrations", error: e.message };
    }));
    await Promise.allSettled(integrationPromises);
    const checkoutId = webhookPayload.data?.checkout_id;
    if (checkoutId && (finalEventType === "purchase_confirmed" || finalEventType === "purchase_created" || finalEventType === "purchase_failed")) {
      try {
        const statusMap = {
          purchase_confirmed: "approved",
          purchase_created: "pending",
          purchase_failed: "rejected"
        };
        const txStatus = statusMap[finalEventType];
        const { data: rotation } = await supabaseClient.from("checkout_account_rotation").select("*").eq("checkout_id", checkoutId).eq("active", true).maybeSingle();
        if (rotation && rotation.trigger_status === txStatus) {
          const { data: rotAccounts } = await supabaseClient.from("checkout_rotation_accounts").select("gateway_config_id, priority").eq("rotation_id", rotation.id).order("priority");
          if (rotAccounts && rotAccounts.length >= 2) {
            const { data: checkout } = await supabaseClient.from("checkouts").select("current_rotation_index, payment_entity, payment_reference").eq("id", checkoutId).single();
            if (checkout) {
              const currentIdx = checkout.current_rotation_index || 0;
              const currentAccount = rotAccounts[currentIdx % rotAccounts.length];
              const { data: currentGw } = await supabaseClient.from("gateway_configs").select("entity, reference").eq("id", currentAccount.gateway_config_id).single();
              if (currentGw) {
                const { count } = await supabaseClient.from("receipts").select("id", { count: "exact", head: true }).eq("checkout_id", checkoutId).eq("status", txStatus === "approved" ? "validated" : txStatus === "rejected" ? "rejected" : "pending");
                if (count !== null && count >= rotation.trigger_count) {
                  const nextIdx = (currentIdx + 1) % rotAccounts.length;
                  const nextAccount = rotAccounts[nextIdx];
                  const { data: nextGw } = await supabaseClient.from("gateway_configs").select("entity, reference, account_name").eq("id", nextAccount.gateway_config_id).single();
                  if (nextGw) {
                    await supabaseClient.from("checkouts").update({
                      payment_entity: nextGw.entity,
                      payment_reference: nextGw.reference,
                      current_rotation_index: nextIdx
                    }).eq("id", checkoutId);
                    if (userId) {
                      await supabaseClient.functions.invoke("create-notification", {
                        body: {
                          userId,
                          type: "system",
                          title: "\uD83D\uDD04 Conta de pagamento trocada",
                          message: `O checkout trocou automaticamente para a conta "${nextGw.account_name}" (Entidade: ${nextGw.entity}) após ${rotation.trigger_count} vendas ${txStatus === "approved" ? "aprovadas" : txStatus === "pending" ? "pendentes" : "recusadas"}.`,
                          priority: "info"
                        }
                      });
                    }
                  }
                }
              }
            }
          }
        }
      } catch (rotError) {
        console.error("⚠️ Account rotation check error:", rotError.message);
      }
    }
    if (!webhooks || webhooks.length === 0) {
      return new Response(JSON.stringify({
        success: true,
        message: `No active webhooks configured for ${finalEventType}`
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const results = [];
    for (const webhook of webhooks) {
      const controller = new AbortController;
      const timeoutId = setTimeout(() => controller.abort(), 1e4);
      try {
        const webhookResponse = await empireFetch(webhook.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "PaymentSystem-Webhook/1.0"
          },
          body: JSON.stringify(webhookPayload),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        const responseText = await webhookResponse.text();
        await supabaseClient.from("webhooks").update({ last_triggered: new Date().toISOString() }).eq("id", webhook.id);
        results.push({
          webhook_id: webhook.id,
          url: webhook.url,
          status: webhookResponse.status,
          success: webhookResponse.ok
        });
      } catch (fetchError) {
        clearTimeout(timeoutId);
        console.error(`Error sending webhook ${webhook.id}:`, fetchError);
        results.push({
          webhook_id: webhook.id,
          url: webhook.url,
          error: fetchError.name === "AbortError" ? "Timeout" : fetchError.message,
          success: false
        });
      }
    }
    const successCount = results.filter((r) => r.success).length;
    return new Response(JSON.stringify({
      success: true,
      message: `Sent to ${successCount}/${webhooks.length} webhooks`,
      event_type: finalEventType,
      results
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (error) {
    console.error("Error in webhook notification:", error);
    return new Response(JSON.stringify({
      success: false,
      error: error.message
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
