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
    const rawUrl = req.url;
    const firstQIdx = rawUrl.indexOf("?");
    const queryPart = firstQIdx >= 0 ? rawUrl.substring(firstQIdx + 1) : "";
    const secondQIdx = queryPart.indexOf("?");
    const ourParams = secondQIdx >= 0 ? queryPart.substring(0, secondQIdx) : queryPart;
    const gatewayParams = secondQIdx >= 0 ? queryPart.substring(secondQIdx + 1) : "";
    const ourSearchParams = new URLSearchParams(ourParams);
    const transactionId = ourSearchParams.get("txn");
    const checkoutId = ourSearchParams.get("checkout");
    if (!transactionId) {
      return new Response("Missing transaction ID", { status: 400 });
    }
    let callbackData;
    const gatewaySearchParams = new URLSearchParams(gatewayParams);
    const dataParam = gatewaySearchParams.get("data");
    if (dataParam) {
      try {
        callbackData = JSON.parse(dataParam);
      } catch (e) {
        console.error(`   Failed to parse data param:`, e);
        callbackData = {};
      }
    } else if (req.method === "POST") {
      try {
        callbackData = await req.json();
      } catch {
        try {
          const text = await req.text();
          const params = new URLSearchParams(text);
          callbackData = {
            estado: params.get("estado") || undefined,
            sms: params.get("sms") || undefined,
            mensagem: params.get("mensagem") || undefined,
            code: Number(params.get("code")) || undefined
          };
        } catch {
          callbackData = {};
        }
      }
    } else {
      const allParams = new URLSearchParams(queryPart.replace(/\?/g, "&"));
      const estadoRaw = allParams.get("estado");
      const codeRaw = allParams.get("code");
      callbackData = {
        estado: estadoRaw,
        sms: allParams.get("sms") || undefined,
        mensagem: allParams.get("mensagem") || undefined,
        code: codeRaw ? Number(codeRaw) : undefined
      };
    }
    const supabaseUrl = process.env["SUPABASE_URL"];
    const supabaseKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const supabase = createClient(supabaseUrl, supabaseKey);
    const estado = callbackData.estado;
    const code = Number(callbackData.code);
    const mensagem = callbackData.mensagem || callbackData.sms || "";
    const codeIs200 = code === 200;
    const mensagemIndicatesSuccess = typeof mensagem === "string" && mensagem.toLowerCase().includes("sucesso");
    const isSuccess = codeIs200 || mensagemIndicatesSuccess;
    const newStatus = isSuccess ? "approved" : "rejected";
    const { data: transaction, error: txnError } = await supabase.from("transactions").update({ status: newStatus }).eq("id", transactionId).select("*, checkout_id").single();
    if (txnError) {
      console.error("❌ Error updating transaction:", txnError);
      return new Response("Error updating transaction", { status: 500 });
    }
    const { data: checkout } = await supabase.from("checkouts").select("user_id, name, delivery_link").eq("id", transaction.checkout_id).single();
    if (isSuccess && checkout) {
      let autoReceiptId = null;
      try {
        const { data: receipt } = await supabase.from("receipts").insert({
          checkout_id: transaction.checkout_id,
          customer_name: transaction.customer_name,
          customer_email: transaction.customer_email,
          customer_phone: transaction.customer_phone,
          amount: transaction.amount,
          status: "validated",
          selected_offers: transaction.selected_offers
        }).select("id").single();
        autoReceiptId = receipt?.id || null;
      } catch (e) {
        console.error("⚠️ Auto-receipt creation error:", e);
      }
      try {
        await supabase.functions.invoke("notify-webhook", {
          body: {
            receiptId: autoReceiptId,
            transactionId,
            eventType: "purchase_confirmed"
          }
        });
      } catch (e) {
        console.error("⚠️ Webhook error:", e);
      }
      try {
        await supabase.functions.invoke("create-notification", {
          body: {
            userId: checkout.user_id,
            type: "sale",
            title: "\uD83D\uDCB0 Venda confirmada via Empire Pay!",
            message: `${transaction.customer_name} pagou ${transaction.amount} Kz via Multicaixa Express`,
            priority: "success",
            data: { transactionId, amount: transaction.amount }
          }
        });
      } catch (e) {
        console.error("⚠️ Notification error:", e);
      }
      try {
        await supabase.functions.invoke("trigger-api-integration", {
          body: {
            user_id: checkout.user_id,
            trigger_event: "purchase_confirmed",
            transaction_data: {
              transaction_id: transactionId,
              checkout_id: transaction.checkout_id,
              checkout_name: checkout.name,
              customer_name: transaction.customer_name,
              customer_email: transaction.customer_email,
              customer_phone: transaction.customer_phone,
              amount: transaction.amount,
              status: "approved"
            }
          }
        });
      } catch (e) {
        console.error("⚠️ API integrations error:", e);
      }
    } else if (!isSuccess && checkout) {
      try {
        await supabase.functions.invoke("notify-webhook", {
          body: {
            transactionId,
            eventType: "purchase_failed"
          }
        });
      } catch (e) {
        console.error("⚠️ Webhook error:", e);
      }
    }
    try {
      const rotationTxStatus = isSuccess ? "approved" : "rejected";
      const { data: rotation } = await supabase.from("checkout_account_rotation").select("*").eq("checkout_id", transaction.checkout_id).eq("active", true).maybeSingle();
      if (rotation && rotation.trigger_status === rotationTxStatus) {
        const { data: rotAccounts } = await supabase.from("checkout_rotation_accounts").select("gateway_config_id, priority").eq("rotation_id", rotation.id).order("priority");
        if (rotAccounts && rotAccounts.length >= 2) {
          const { data: currentCheckout } = await supabase.from("checkouts").select("current_rotation_index").eq("id", transaction.checkout_id).single();
          const currentIdx = currentCheckout?.current_rotation_index || 0;
          const { count } = await supabase.from("transactions").select("id", { count: "exact", head: true }).eq("checkout_id", transaction.checkout_id).eq("status", newStatus);
          if (count !== null && count >= rotation.trigger_count) {
            const nextIdx = (currentIdx + 1) % rotAccounts.length;
            const nextAccount = rotAccounts[nextIdx];
            const { data: nextGw } = await supabase.from("gateway_configs").select("entity, reference, account_name").eq("id", nextAccount.gateway_config_id).single();
            if (nextGw) {
              await supabase.from("checkouts").update({
                payment_entity: nextGw.entity,
                payment_reference: nextGw.reference,
                current_rotation_index: nextIdx
              }).eq("id", transaction.checkout_id);
              if (checkout) {
                await supabase.functions.invoke("create-notification", {
                  body: {
                    userId: checkout.user_id,
                    type: "system",
                    title: "\uD83D\uDD04 Conta de pagamento trocada",
                    message: `O checkout trocou para "${nextGw.account_name}" (Entidade: ${nextGw.entity}) após ${rotation.trigger_count} vendas.`,
                    priority: "info"
                  }
                });
              }
            }
          }
        }
      }
    } catch (rotError) {
      console.error("⚠️ Account rotation error:", rotError.message);
    }
    const baseUrl = process.env["SITE_URL"] || "https://empire-checkout.lovable.app";
    const redirectUrl = `${baseUrl}/payment-confirmation?txn=${transactionId}&status=${newStatus}&checkout=${checkoutId || transaction.checkout_id}`;
    return new Response(null, {
      status: 302,
      headers: {
        Location: redirectUrl,
        ...corsHeaders
      }
    });
  } catch (error) {
    console.error("❌ Empire Pay Callback error:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
