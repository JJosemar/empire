import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, stripe-signature"
};
export const handler = async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });
  try {
    const supabase = createClient(process.env["SUPABASE_URL"] ?? "", process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "");
    const url = new URL(req.url);
    const userId = url.searchParams.get("user_id");
    const accountId = url.searchParams.get("account_id");
    if (!userId) {
      return new Response(JSON.stringify({ error: "user_id query param required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    let stripeConfig = null;
    if (accountId) {
      const { data } = await supabase.from("stripe_config").select("*").eq("id", accountId).eq("user_id", userId).eq("active", true).maybeSingle();
      stripeConfig = data;
    }
    if (!stripeConfig) {
      const { data } = await supabase.from("stripe_config").select("*").eq("user_id", userId).eq("active", true).order("is_default", { ascending: false }).order("created_at", { ascending: true }).limit(1).maybeSingle();
      stripeConfig = data;
    }
    if (!stripeConfig) {
      return new Response(JSON.stringify({ error: "Stripe config not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const stripe = new Stripe(stripeConfig.secret_key, { apiVersion: "2024-12-18.acacia" });
    const body = await req.text();
    const signature = req.headers.get("stripe-signature");
    const isLive = stripeConfig.secret_key.startsWith("sk_live_");
    let event;
    if (stripeConfig.webhook_secret && signature) {
      try {
        event = await stripe.webhooks.constructEventAsync(body, signature, stripeConfig.webhook_secret);
      } catch (err) {
        console.error("Signature verification failed:", err.message);
        return new Response(JSON.stringify({ error: `Webhook signature failed: ${err.message}` }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
    } else {
      if (true) {
        return new Response(JSON.stringify({ error: "webhook_secret required in live mode" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" }
        });
      }
      event = JSON.parse(body);
    }
    const { data: existing } = await supabase.from("stripe_webhook_events").select("event_id").eq("event_id", event.id).maybeSingle();
    if (existing) {
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    await supabase.from("stripe_webhook_events").insert({
      event_id: event.id,
      type: event.type,
      user_id: userId,
      payload: event
    });
    const findTxByPaymentIntent = async (piId) => {
      const { data } = await supabase.from("transactions").select("id, checkout_id").eq("stripe_payment_intent_id", piId).maybeSingle();
      return data;
    };
    const handleSuccess = async (session) => {
      const txId = session.metadata?.transaction_id;
      if (!txId) {
        console.error("No transaction_id in metadata");
        return;
      }
      const { data: tx, error: txError } = await supabase
        .from("transactions")
        .select("id, checkout_id, amount, currency, status, checkouts!inner(user_id)")
        .eq("id", txId)
        .maybeSingle();
      if (txError || !tx) throw new Error("Transaction for Checkout Session not found");
      const checkoutOwnerId = tx.checkouts?.user_id;
      const expectedAmount = Math.round(Number(tx.amount) * 100);
      if (
        session.metadata?.checkout_id !== tx.checkout_id ||
        session.metadata?.user_id !== checkoutOwnerId ||
        String(session.currency || "").toLowerCase() !== String(tx.currency || "USD").toLowerCase() ||
        Number(session.amount_total) !== expectedAmount ||
        session.payment_status !== "paid"
      ) {
        console.error("Checkout Session does not match its transaction", { transactionId: txId, sessionId: session.id });
        throw new Error("Checkout Session data does not match transaction");
      }
      if (tx.status === "approved") return;
      if (tx.status !== "pending") {
        console.warn("Ignoring successful Checkout Session for non-pending transaction", { transactionId: txId, status: tx.status });
        return;
      }
      const { data: updated, error: updateError } = await supabase
        .from("transactions")
        .update({
          status: "approved",
          stripe_payment_intent_id: session.payment_intent || null,
          updated_at: new Date().toISOString()
        })
        .eq("id", txId)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return;
      try {
        await supabase.functions.invoke("notify-webhook", {
          body: { transactionId: txId, eventType: "purchase_confirmed" }
        });
      } catch (e) {
        console.error("notify-webhook error:", e);
      }
      try {
        await supabase.functions.invoke("create-notification", {
          body: {
            user_id: checkoutOwnerId,
            type: "purchase_confirmed",
            title: "\uD83D\uDCB3 Pagamento Stripe Confirmado",
            message: `Pagamento internacional confirmado (${session.currency?.toUpperCase()} ${(session.amount_total / 100).toFixed(2)})`,
            priority: "high",
            data: { transaction_id: txId, stripe_session_id: session.id }
          }
        });
      } catch (e) {
        console.error("notif err:", e);
      }
    };
    const handleFailure = async (session, status = "rejected") => {
      const txId = session.metadata?.transaction_id;
      if (!txId)
        return;
      await supabase.from("transactions").update({
        status,
        updated_at: new Date().toISOString()
      }).eq("id", txId);
      try {
        await supabase.functions.invoke("notify-webhook", {
          body: { transactionId: txId, eventType: "purchase_failed" }
        });
      } catch (_) {}
    };
    const handleRefund = async (charge) => {
      const piId = charge.payment_intent;
      if (!piId)
        return;
      const tx = await findTxByPaymentIntent(piId);
      if (!tx) {
        console.warn("No tx for refunded PI", piId);
        return;
      }
      await supabase.from("transactions").update({
        status: "refunded",
        refunded_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }).eq("id", tx.id);
      try {
        await supabase.functions.invoke("notify-webhook", {
          body: { transactionId: tx.id, eventType: "purchase_refunded" }
        });
      } catch (_) {}
      try {
        await supabase.functions.invoke("create-notification", {
          body: {
            user_id: userId,
            type: "purchase_refunded",
            title: "↩️ Reembolso Stripe",
            message: `Reembolso processado (${charge.currency?.toUpperCase()} ${(charge.amount_refunded / 100).toFixed(2)})`,
            priority: "high",
            data: { transaction_id: tx.id, charge_id: charge.id }
          }
        });
      } catch (_) {}
    };
    const handleDispute = async (dispute) => {
      const piId = dispute.payment_intent;
      if (!piId)
        return;
      const tx = await findTxByPaymentIntent(piId);
      if (!tx)
        return;
      await supabase.from("transactions").update({
        dispute_status: dispute.status,
        updated_at: new Date().toISOString()
      }).eq("id", tx.id);
      try {
        await supabase.functions.invoke("create-notification", {
          body: {
            user_id: userId,
            type: "dispute_opened",
            title: "⚠️ Disputa Stripe aberta",
            message: `Foi aberta uma disputa (${dispute.reason}) sobre uma transação.`,
            priority: "high",
            data: { transaction_id: tx.id, dispute_id: dispute.id, reason: dispute.reason }
          }
        });
      } catch (_) {}
    };
    const handlePISuccess = async (pi) => {
      const txId = pi.metadata?.transaction_id;
      if (!txId) {
        console.error("No transaction_id in successful PaymentIntent metadata");
        return;
      }
      const { data: tx, error: txError } = await supabase
        .from("transactions")
        .select("id, checkout_id, amount, currency, status, checkouts!inner(user_id)")
        .eq("id", txId)
        .maybeSingle();
      if (txError || !tx) throw new Error("Transaction for PaymentIntent not found");
      const checkoutOwnerId = tx.checkouts?.user_id;
      const expectedAmount = Math.round(Number(tx.amount) * 100);
      const receivedAmount = Number(pi.amount_received ?? pi.amount);
      const expectedCurrency = String(tx.currency || "USD").toLowerCase();
      if (
        pi.metadata?.checkout_id !== tx.checkout_id ||
        pi.metadata?.user_id !== checkoutOwnerId ||
        String(pi.currency || "").toLowerCase() !== expectedCurrency ||
        receivedAmount !== expectedAmount
      ) {
        console.error("PaymentIntent does not match its transaction", { transactionId: txId, paymentIntentId: pi.id });
        throw new Error("PaymentIntent data does not match transaction");
      }
      if (tx.status === "approved") return;
      if (tx.status !== "pending") {
        console.warn("Ignoring successful PaymentIntent for non-pending transaction", { transactionId: txId, status: tx.status });
        return;
      }
      const { data: updated, error: updateError } = await supabase
        .from("transactions")
        .update({
          status: "approved",
          stripe_payment_intent_id: pi.id,
          updated_at: new Date().toISOString()
        })
        .eq("id", txId)
        .eq("status", "pending")
        .select("id")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return;
      try {
        await supabase.functions.invoke("notify-webhook", {
          body: { transactionId: txId, eventType: "purchase_confirmed" }
        });
      } catch (e) {
        console.error("notify-webhook error:", e);
      }
    };
    const handlePIFailure = async (pi) => {
      const txId = pi.metadata?.transaction_id;
      if (!txId)
        return;
      await supabase.from("transactions").update({
        status: "rejected",
        stripe_payment_intent_id: pi.id,
        updated_at: new Date().toISOString()
      }).eq("id", txId);
      try {
        await supabase.functions.invoke("notify-webhook", {
          body: { transactionId: txId, eventType: "purchase_failed" }
        });
      } catch (_) {}
    };
    switch (event.type) {
      case "checkout.session.completed":
        if (event.data.object.payment_status === "paid") {
          await handleSuccess(event.data.object);
        } else {
          console.log("Checkout session completed but payment is not settled yet.");
        }
        break;
      case "checkout.session.async_payment_succeeded":
        await handleSuccess(event.data.object);
        break;
      case "checkout.session.expired":
        await handleFailure(event.data.object, "expired");
        break;
      case "checkout.session.async_payment_failed":
        await handleFailure(event.data.object, "rejected");
        break;
      case "payment_intent.payment_failed":
        await handlePIFailure(event.data.object);
        break;
      case "payment_intent.succeeded":
        await handlePISuccess(event.data.object);
        break;
      case "charge.refunded":
        await handleRefund(event.data.object);
        break;
      case "charge.dispute.created":
      case "charge.dispute.updated":
        await handleDispute(event.data.object);
        break;
      default:
    }
    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (error) {
    console.error("stripe-webhook error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
