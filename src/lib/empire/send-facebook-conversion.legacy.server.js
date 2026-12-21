import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};
const INVALID_EMAILS = [
  "nao-informado@checkout.local",
  "auto_",
  "@checkout.local"
];
function isValidEmail(email) {
  if (!email)
    return false;
  const emailLower = email.toLowerCase().trim();
  return !INVALID_EMAILS.some((invalid) => emailLower.includes(invalid));
}
function formatPhoneInternational(phone) {
  if (!phone)
    return "";
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 9 && digits.startsWith("9")) {
    return "244" + digits;
  }
  if (digits.startsWith("244") && digits.length === 12) {
    return digits;
  }
  return digits;
}
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  const startTime = performance.now();
  try {
    const requestBody = await req.json();
    const {
      receiptId,
      eventId,
      eventSourceUrl,
      isTest,
      testEventCode,
      testData,
      clientIpAddress,
      clientUserAgent,
      fbp,
      fbc,
      pixelOverride
    } = requestBody;
    if (!isTest && !receiptId) {
      return new Response(JSON.stringify({ error: "Missing receiptId" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const supabaseUrl = process.env["SUPABASE_URL"];
    const supabaseServiceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    let receipt = null;
    let pixels = null;
    if (isTest) {
      receipt = {
        id: "test_" + Date.now(),
        checkout_id: "test_checkout",
        customer_name: testData?.name || "Test Customer",
        customer_email: testData?.email || "test@example.com",
        customer_phone: testData?.phone || "912345678",
        amount: (testData?.value || 1) * 100,
        checkouts: {
          id: "test_checkout",
          name: testData?.productName || "Test Product",
          user_id: "test_user"
        }
      };
      if (testData?.pixelId && testData?.accessToken) {
        pixels = [{
          pixel_id: testData.pixelId,
          access_token: testData.accessToken
        }];
      }
    } else {
      const receiptResult = await supabase.from("receipts").select(`*, checkouts!inner(id, name, user_id)`).eq("id", receiptId).single();
      if (receiptResult.error || !receiptResult.data) {
        console.error("❌ Error fetching receipt:", receiptResult.error);
        return new Response(JSON.stringify({ error: "Receipt not found", details: receiptResult.error?.message }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      receipt = receiptResult.data;
      const checkoutUserId = receipt.checkouts?.user_id;
      if (!checkoutUserId) {
        console.error("❌ Checkout has no user_id");
        return new Response(JSON.stringify({ error: "Checkout has no user_id" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const pixelsResult = await supabase.from("facebook_pixels").select("*").eq("active", true).eq("user_id", checkoutUserId).not("access_token", "is", null);
      if (pixelsResult.error) {
        console.error("❌ Error fetching pixels:", pixelsResult.error);
      }
      pixels = (pixelsResult.data || []).filter((p) => !p.checkout_id || p.checkout_id === receipt.checkout_id);
      if (pixelOverride && pixelOverride.pixel_id && pixelOverride.access_token) {
        if (pixelOverride.user_id && pixelOverride.user_id !== checkoutUserId) {
          pixels = [];
        } else {
          pixels = [{
            pixel_id: pixelOverride.pixel_id,
            access_token: pixelOverride.access_token,
            checkout_id: null
          }];
        }
      }
    }
    if (!pixels || pixels.length === 0) {
      return new Response(JSON.stringify({
        success: true,
        message: "No pixels configured with access tokens",
        sentEvents: 0,
        latencyMs: performance.now() - startTime
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const email = receipt.customer_email?.toLowerCase().trim() || "";
    const phone = formatPhoneInternational(receipt.customer_phone || "");
    const firstName = receipt.customer_name?.toLowerCase().split(" ")[0] || "";
    const lastName = receipt.customer_name?.split(" ").length > 1 ? receipt.customer_name.toLowerCase().split(" ").slice(-1)[0] : "";
    const emailIsValid = isValidEmail(email);
    const [hashedEmail, hashedPhone, hashedFn, hashedLn] = await Promise.all([
      emailIsValid ? hashData(email) : Promise.resolve(""),
      phone ? hashData(phone) : Promise.resolve(""),
      firstName ? hashData(firstName) : Promise.resolve(""),
      lastName ? hashData(lastName) : Promise.resolve("")
    ]);
    const userData = {};
    if (hashedEmail)
      userData.em = [hashedEmail];
    if (hashedPhone)
      userData.ph = [hashedPhone];
    if (hashedFn)
      userData.fn = [hashedFn];
    if (hashedLn)
      userData.ln = [hashedLn];
    if (clientIpAddress)
      userData.client_ip_address = clientIpAddress;
    if (clientUserAgent)
      userData.client_user_agent = clientUserAgent;
    if (fbp)
      userData.fbp = fbp;
    if (fbc)
      userData.fbc = fbc;
    const baseEventPayload = {
      event_name: "Purchase",
      event_time: Math.floor(Date.now() / 1000),
      event_id: eventId || `${receipt.id}_${Date.now()}`,
      action_source: "website",
      event_source_url: eventSourceUrl || `https://checkout.empirepay.com/${receipt.checkout_id}`,
      user_data: userData,
      custom_data: {
        currency: testData?.currency || "AOA",
        value: receipt.amount,
        content_name: receipt.checkouts?.name,
        content_ids: [receipt.checkout_id],
        content_type: "product"
      }
    };
    const sendPromises = pixels.map(async (pixel) => {
      try {
        const eventPayload = {
          data: [baseEventPayload],
          ...testEventCode && { test_event_code: testEventCode }
        };
        const fbResponse = await empireFetch(`https://graph.facebook.com/v18.0/${pixel.pixel_id}/events?access_token=${pixel.access_token}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(eventPayload)
        });
        const fbData = await fbResponse.json();
        if (fbResponse.ok) {
          return { pixel_id: pixel.pixel_id, success: true, response: fbData };
        } else {
          console.error(`❌ Pixel ${pixel.pixel_id} error:`, fbData);
          return { pixel_id: pixel.pixel_id, success: false, error: fbData.error };
        }
      } catch (error) {
        console.error(`❌ Pixel ${pixel.pixel_id} exception:`, error);
        return { pixel_id: pixel.pixel_id, success: false, error: error.message };
      }
    });
    const results = await Promise.all(sendPromises);
    const successCount = results.filter((r) => r.success).length;
    const totalLatency = performance.now() - startTime;
    return new Response(JSON.stringify({
      success: true,
      sentEvents: successCount,
      totalPixels: pixels.length,
      latencyMs: totalLatency,
      matchingData: {
        email: hashedEmail ? "included" : "skipped_invalid",
        phone: hashedPhone ? "included" : "skipped",
        firstName: hashedFn ? "included" : "skipped",
        lastName: hashedLn ? "included" : "skipped",
        ip: clientIpAddress ? "included" : "not_provided",
        userAgent: clientUserAgent ? "included" : "not_provided",
        fbp: fbp ? "included" : "not_provided",
        fbc: fbc ? "included" : "not_provided"
      },
      results
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("❌ Error in send-facebook-conversion:", error);
    return new Response(JSON.stringify({
      error: error.message || "Unknown error",
      success: false,
      latencyMs: performance.now() - startTime
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
};
async function hashData(data) {
  if (!data)
    return "";
  const encoder = new TextEncoder;
  const dataBuffer = encoder.encode(data);
  const hashBuffer = await crypto.subtle.digest("SHA-256", dataBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}
