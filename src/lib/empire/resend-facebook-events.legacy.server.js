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
    const { checkoutId, period, pixelId } = await req.json();
    const supabaseUrl = process.env["SUPABASE_URL"];
    const supabaseServiceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    let pixelOverride = null;
    if (pixelId && pixelId !== "all") {
      const { data: pixelRow, error: pixelErr } = await supabase.from("facebook_pixels").select("pixel_id, access_token, user_id, active").eq("id", pixelId).maybeSingle();
      if (pixelErr || !pixelRow) {
        console.error("❌ Selected pixel not found:", pixelErr);
        return new Response(JSON.stringify({ error: "Selected pixel not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (!pixelRow.access_token || !pixelRow.active) {
        return new Response(JSON.stringify({ error: "Selected pixel is inactive or has no access token" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      pixelOverride = {
        pixel_id: pixelRow.pixel_id,
        access_token: pixelRow.access_token,
        user_id: pixelRow.user_id
      };
    }
    const now = new Date;
    let startDate = null;
    let endDate = null;
    switch (period) {
      case "today":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        break;
      case "yesterday":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
        break;
      case "last_7_days":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
        endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        break;
      case "last_30_days":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
        endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        break;
      case "this_month":
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        break;
      case "last_month":
        startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        endDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
        break;
      default:
        break;
    }
    if (startDate) {}
    let query = supabase.from("receipts").select(`
        *,
        checkouts!inner(
          id,
          name,
          user_id
        )
      `).eq("status", "validated");
    if (checkoutId && checkoutId !== "all") {
      query = query.eq("checkout_id", checkoutId);
    }
    if (startDate && endDate) {
      query = query.gte("created_at", startDate.toISOString()).lte("created_at", endDate.toISOString());
    }
    const { data: receipts, error: receiptsError } = await query;
    if (receiptsError) {
      console.error("❌ Error fetching receipts:", receiptsError);
      return new Response(JSON.stringify({ error: "Error fetching receipts" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (!receipts || receipts.length === 0) {
      return new Response(JSON.stringify({
        success: true,
        message: "No validated receipts found",
        processedReceipts: 0,
        sentEvents: 0
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    let totalEventsSent = 0;
    let processedReceipts = 0;
    const results = [];
    for (const receipt of receipts) {
      try {
        const eventId = `historical_${receipt.id}_${Date.now()}`;
        const eventSourceUrl = `https://checkout.empirepay.com/${receipt.checkout_id}`;
        const conversionResponse = await empireFetch(`${supabaseUrl}/functions/v1/send-facebook-conversion`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${supabaseServiceKey}`
          },
          body: JSON.stringify({
            receiptId: receipt.id,
            eventId,
            eventSourceUrl,
            ...pixelOverride ? { pixelOverride } : {}
          })
        });
        if (conversionResponse.ok) {
          const conversionData = await conversionResponse.json();
          processedReceipts++;
          totalEventsSent += conversionData.sentEvents || 0;
          results.push({
            receipt_id: receipt.id,
            customer_name: receipt.customer_name,
            amount: receipt.amount,
            success: true,
            events_sent: conversionData.sentEvents || 0
          });
        } else {
          const errorText = await conversionResponse.text();
          console.error(`❌ Error processing receipt ${receipt.id}:`, errorText);
          results.push({
            receipt_id: receipt.id,
            customer_name: receipt.customer_name,
            amount: receipt.amount,
            success: false,
            error: errorText
          });
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      } catch (error) {
        console.error(`❌ Exception processing receipt ${receipt.id}:`, error);
        results.push({
          receipt_id: receipt.id,
          success: false,
          error: error.message
        });
      }
    }
    return new Response(JSON.stringify({
      success: true,
      processedReceipts,
      totalReceipts: receipts.length,
      sentEvents: totalEventsSent,
      results
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("❌ Error in resend-facebook-events function:", error);
    return new Response(JSON.stringify({
      error: error.message || "Unknown error",
      success: false
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
