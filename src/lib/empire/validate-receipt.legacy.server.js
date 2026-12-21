import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};
function validateExtractedText(extractedText, expectedAmount, expectedReference, expectedEntity, isExpressPayment) {
  const extractedTextNoSpaces = extractedText.replace(/\s/g, "");
  const amountPattern = new RegExp(`${expectedAmount.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).replace(/\s/g, "")}`, "i");
  const amountPatternSimple = new RegExp(expectedAmount.toString().replace(".", "").replace(",", ""), "i");
  const foundAmount = extractedText.includes(expectedAmount.toString()) || amountPattern.test(extractedText) || amountPatternSimple.test(extractedText);
  let foundReference = false;
  let foundEntity = false;
  if (isExpressPayment) {
    const expectedPhone = expectedReference.replace(/\s/g, "").toLowerCase();
    const phoneWithSpaces = expectedPhone.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
    foundReference = extractedTextNoSpaces.includes(expectedPhone) || extractedText.includes(phoneWithSpaces);
    foundEntity = true;
  } else {
    foundReference = extractedText.includes(expectedReference.toLowerCase());
    const normalizedEntity = expectedEntity.replace(/^0+/, "");
    foundEntity = extractedText.includes(expectedEntity.toLowerCase()) || extractedText.includes(normalizedEntity.toLowerCase());
  }
  return { foundAmount, foundReference, foundEntity, isValid: foundAmount && foundReference && foundEntity };
}
async function tryAdobeCredential(cred, pdfBlob, supabase) {
  try {
    const tokenResponse = await empireFetch("https://pdf-services.adobe.io/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: cred.client_id,
        client_secret: cred.client_secret
      })
    });
    if (!tokenResponse.ok) {
      const err = await tokenResponse.text();
      console.error(`   ❌ Token failed: ${err}`);
      return null;
    }
    const tokenData = await tokenResponse.json();
    const access_token = tokenData.access_token;
    const createAssetResponse = await empireFetch("https://pdf-services.adobe.io/assets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "X-API-Key": cred.client_id,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ mediaType: "application/pdf" })
    });
    if (!createAssetResponse.ok) {
      const assetError = await createAssetResponse.text();
      console.error(`   ❌ Asset creation failed: ${assetError}`);
      if (assetError.includes("Quota Exceeded") || assetError.includes("quota") || assetError.includes("QUOTA_EXCEEDED")) {
        supabase.from("api_credentials").update({ quota_used: 500 }).eq("client_id", cred.client_id).eq("service_type", "adobe_pdf").then(() => {});
      }
      return null;
    }
    const assetData = await createAssetResponse.json();
    if (assetData.error?.code === "Quota Exceeded") {
      supabase.from("api_credentials").update({ quota_used: 500 }).eq("client_id", cred.client_id).eq("service_type", "adobe_pdf").then(() => {});
      return null;
    }
    const assetID = assetData.assetID;
    const uploadUri = assetData.uploadUri;
    const putResponse = await empireFetch(uploadUri, {
      method: "PUT",
      headers: { "Content-Type": "application/pdf" },
      body: pdfBlob
    });
    if (!putResponse.ok) {
      console.error(`   ❌ PDF upload failed`);
      return null;
    }
    const extractResponse = await empireFetch("https://pdf-services.adobe.io/operation/extractpdf", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${access_token}`,
        "X-API-Key": cred.client_id,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ assetID, elementsToExtract: ["text"] })
    });
    if (!extractResponse.ok) {
      const extractError = await extractResponse.text();
      console.error(`   ❌ Extraction job failed: ${extractError}`);
      if (extractError.includes("QUOTA_EXCEEDED") || extractError.includes("Quota Exceeded") || extractError.includes("quota")) {
        supabase.from("api_credentials").update({ quota_used: 500 }).eq("client_id", cred.client_id).eq("service_type", "adobe_pdf").then(() => {});
      }
      return null;
    }
    const extractLocation = extractResponse.headers.get("location");
    if (!extractLocation) {
      console.error(`   ❌ No location header`);
      return null;
    }
    let downloadUri = null;
    const maxAttempts = 30;
    for (let attempt = 0;attempt < maxAttempts; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const statusResponse = await empireFetch(extractLocation, {
        headers: { Authorization: `Bearer ${access_token}`, "X-API-Key": cred.client_id }
      });
      if (!statusResponse.ok) {
        console.error(`   ❌ Status check failed`);
        break;
      }
      const statusData = await statusResponse.json();
      if (statusData.status === "done") {
        downloadUri = statusData.content?.downloadUri;
        break;
      } else if (statusData.status === "failed") {
        console.error(`   ❌ Extraction failed:`, statusData);
        return null;
      }
    }
    if (!downloadUri) {
      console.error(`   ❌ No download URI (timeout or missing)`);
      return null;
    }
    const resultResponse = await empireFetch(downloadUri);
    if (!resultResponse.ok) {
      console.error(`   ❌ Failed to download result`);
      return null;
    }
    const resultData = await resultResponse.json();
    const extractedText = JSON.stringify(resultData).toLowerCase();
    try {
      const { data: credRow } = await supabase.from("api_credentials").select("id, quota_used, quota_reset_at").eq("client_id", cred.client_id).eq("service_type", "adobe_pdf").maybeSingle();
      if (credRow) {
        const now = new Date;
        const resetAt = new Date(credRow.quota_reset_at);
        if (now >= resetAt) {
          const nextReset = new Date(now.getFullYear(), now.getMonth() + 1, 1);
          await supabase.from("api_credentials").update({ quota_used: 1, quota_reset_at: nextReset.toISOString() }).eq("id", credRow.id);
        } else {
          await supabase.from("api_credentials").update({ quota_used: credRow.quota_used + 1 }).eq("id", credRow.id);
        }
      }
    } catch (qErr) {
      console.warn(`   ⚠️ Quota counter update failed:`, qErr);
    }
    return extractedText;
  } catch (err) {
    console.error(`   ❌ Exception for credential "${cred.credential_name}":`, err);
    return null;
  }
}
async function tryOcrSpaceFallback(fileUrl, pdfBlob, apiKey) {
  const callOcr = async (body) => {
    try {
      const res = await empireFetch("https://api.ocr.space/parse/image", {
        method: "POST",
        headers: { apikey: apiKey },
        body
      });
      if (!res.ok) {
        console.error(`   ❌ OCR.space HTTP error: ${res.status}`);
        return { text: null, isE214: false };
      }
      const data = await res.json();
      const errorMsg = (data.ErrorMessage || "").toString();
      if (data.OCRExitCode === 4 && (errorMsg.includes("E214") || errorMsg.includes("1024") || errorMsg.includes("size"))) {
        return { text: null, isE214: true };
      }
      if (data.IsErroredOnProcessing || data.OCRExitCode === 4) {
        console.error(`   ❌ OCR.space processing error: ${errorMsg}`);
        return { text: null, isE214: false };
      }
      const text = (data.ParsedResults || []).map((p) => p.ParsedText || "").join(`
`).toLowerCase();
      if (!text || text.trim().length < 10) {
        return { text: null, isE214: false };
      }
      return { text, isE214: false };
    } catch (err) {
      console.error(`   ❌ OCR.space call exception:`, err);
      return { text: null, isE214: false };
    }
  };
  const form1 = new FormData;
  form1.append("url", fileUrl);
  form1.append("language", "por");
  form1.append("OCREngine", "2");
  form1.append("isTable", "true");
  form1.append("scale", "true");
  form1.append("filetype", "PDF");
  form1.append("detectOrientation", "true");
  const result1 = await callOcr(form1);
  if (result1.text)
    return result1.text;
  try {
    const arrBuf = await pdfBlob.arrayBuffer();
    const base64 = btoa(String.fromCharCode(...new Uint8Array(arrBuf)));
    const form2 = new FormData;
    form2.append("base64Image", `data:application/pdf;base64,${base64}`);
    form2.append("language", "por");
    form2.append("OCREngine", "2");
    form2.append("isTable", "true");
    form2.append("scale", "true");
    form2.append("filetype", "PDF");
    form2.append("detectOrientation", "true");
    const result2 = await callOcr(form2);
    if (result2.text)
      return result2.text;
    const form3 = new FormData;
    form3.append("base64Image", `data:application/pdf;base64,${base64}`);
    form3.append("language", "por");
    form3.append("OCREngine", "1");
    form3.append("isTable", "true");
    form3.append("scale", "true");
    form3.append("filetype", "PDF");
    form3.append("detectOrientation", "true");
    const result3 = await callOcr(form3);
    if (result3.text)
      return result3.text;
  } catch (b64Err) {
    console.error(`   ❌ Base64 encoding failed:`, b64Err);
  }
  console.error("❌ All OCR.space stages failed");
  return null;
}
async function createReceiptAndNotify(supabase, supabaseUrl, supabaseServiceKey, params) {
  const {
    checkoutId,
    customerName,
    customerEmail,
    customerPhone,
    expectedAmount,
    fileUrl,
    fileHash,
    selectedOffers,
    clientIpAddress,
    clientUserAgent,
    fbp,
    fbc,
    validationEngine,
    foundAmount,
    foundReference,
    foundEntity
  } = params;
  const corsH = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
  const { data: receiptData, error: receiptError } = await supabase.from("receipts").insert({
    checkout_id: checkoutId,
    customer_name: customerName,
    customer_email: customerEmail,
    customer_phone: customerPhone,
    amount: expectedAmount,
    file_url: fileUrl,
    file_hash: fileHash,
    status: "validated",
    selected_offers: selectedOffers
  }).select().single();
  if (receiptError) {
    if (receiptError.code === "23505" && receiptError.message?.includes("file_hash")) {
      return new Response(JSON.stringify({ valid: true, isDuplicate: true, message: "Comprovante já processado anteriormente", details: { amount: true, reference: true, entity: true } }), { headers: { ...corsH, "Content-Type": "application/json" } });
    }
    console.error("❌ Error creating receipt:", receiptError);
    return new Response(JSON.stringify({ error: "Failed to create receipt record" }), { status: 500, headers: { ...corsH, "Content-Type": "application/json" } });
  }
  try {
    let resolvedTxId = null;
    const { data: matchTx } = await supabase.from("transactions").select("id").eq("checkout_id", checkoutId).eq("customer_phone", customerPhone).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (matchTx)
      resolvedTxId = matchTx.id;
    if (receiptData.status === "validated" || receiptData.status === "approved") {
      const wRes = await empireFetch(`${supabaseUrl}/functions/v1/notify-webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${supabaseServiceKey}` },
        body: JSON.stringify({ receiptId: receiptData.id, ...resolvedTxId && { transactionId: resolvedTxId } })
      });
      if (!wRes.ok)
        console.error("⚠️ Webhook failed:", await wRes.text());
      else
        console.log("✅ notify-webhook called for validated receipt:", receiptData.id);
    }
  } catch (wErr) {
    console.error("⚠️ Webhook error:", wErr);
  }
  try {
    const eventId = `${checkoutId}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const fbRes = await empireFetch(`${supabaseUrl}/functions/v1/send-facebook-conversion`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${supabaseServiceKey}` },
      body: JSON.stringify({
        receiptId: receiptData.id,
        eventId,
        eventSourceUrl: `https://checkout.empirepay.com/${checkoutId}`,
        isTest: false,
        clientIpAddress,
        clientUserAgent,
        fbp,
        fbc
      })
    });
    if (!fbRes.ok)
      console.error("⚠️ FB conversion failed:", await fbRes.text());
    else
      console.log("✅ FB conversion sent");
  } catch (fbErr) {
    console.error("⚠️ FB conversion error:", fbErr);
  }
  try {
    const { data: checkout } = await supabase.from("checkouts").select("user_id, name, url_slug").eq("id", checkoutId).single();
    if (checkout?.user_id) {
      const formattedAmount = new Intl.NumberFormat("pt-AO", { style: "currency", currency: "AOA", minimumFractionDigits: 0 }).format(expectedAmount);
      await supabase.from("notifications").insert({
        user_id: checkout.user_id,
        type: "sale",
        title: "\uD83D\uDCB0 Nova Venda!",
        message: `${customerName} comprou no checkout "${checkout.name}" por ${formattedAmount}`,
        data: { receiptId: receiptData.id, checkoutId, customerName, amount: expectedAmount },
        priority: "success"
      });
      try {
        const { data: profile } = await supabase.from("profiles").select("notif_venda_aprovada").eq("id", checkout.user_id).maybeSingle();
        if (profile?.notif_venda_aprovada !== false) {
          const formattedAmountPush = new Intl.NumberFormat("pt-AO", { minimumFractionDigits: 0 }).format(expectedAmount);
          const pushRes = await empireFetch(`${supabaseUrl}/functions/v1/send-push-notification`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${supabaseServiceKey}` },
            body: JSON.stringify({
              userId: checkout.user_id,
              title: "\uD83D\uDCB0 Venda aprovada!",
              body: `from ${checkout.name}
Valor: ${formattedAmountPush} Kz`,
              url: "/dashboard/receitas"
            })
          });
          const pushResult = await pushRes.json().catch(() => ({}));
          if (pushResult.sent > 0) {}
        }
      } catch (pushErr) {
        console.error("⚠️ Push notification error (non-blocking):", pushErr);
      }
      const isSubscriptionCheckout = ["empire-pro", "empire-semanal"].includes(checkout.url_slug);
      if (isSubscriptionCheckout) {
        const durationDays = checkout.url_slug === "empire-semanal" ? 7 : 30;
        const planName = checkout.url_slug === "empire-semanal" ? "Empire Semanal" : "Empire Pro";
        const planId = checkout.url_slug === "empire-semanal" ? "63d6cd7a-dc94-49cb-9285-bae1c194fbb4" : "a52b252b-73e9-4fb0-ba3b-e63bf3f92d1a";
        const durationMs = durationDays * 24 * 60 * 60 * 1000;
        let customerUserId = null;
        if (customerEmail) {
          const { data: profileByEmail } = await supabase.from("profiles").select("id").eq("email", customerEmail).maybeSingle();
          if (profileByEmail) {
            customerUserId = profileByEmail.id;
          }
        }
        if (customerUserId) {
          const now = new Date;
          const expiresAt = new Date(now.getTime() + durationMs);
          const { data: existingSub } = await supabase.from("user_subscriptions").select("id, expires_at, status").eq("user_id", customerUserId).maybeSingle();
          if (existingSub) {
            let newExpiresAt = expiresAt;
            if (existingSub.status === "active" && existingSub.expires_at) {
              const currentExpiry = new Date(existingSub.expires_at);
              if (currentExpiry > now)
                newExpiresAt = new Date(currentExpiry.getTime() + durationMs);
            }
            await supabase.from("user_subscriptions").update({ status: "active", plan_id: planId, starts_at: existingSub.status !== "active" ? now.toISOString() : undefined, expires_at: newExpiresAt.toISOString(), payment_proof_url: fileUrl, admin_notes: `${planName} activado automaticamente via checkout PDF em ${now.toISOString()}` }).eq("id", existingSub.id);
          } else {
            await supabase.from("user_subscriptions").insert({ user_id: customerUserId, plan_id: planId, status: "active", starts_at: now.toISOString(), expires_at: expiresAt.toISOString(), payment_proof_url: fileUrl, admin_notes: `${planName} activado automaticamente via checkout PDF em ${now.toISOString()}` });
          }
          await supabase.from("profiles").update({ is_approved: true }).eq("id", customerUserId);
          await supabase.from("notifications").insert({ user_id: customerUserId, type: "subscription", title: `\uD83C\uDF89 Plano ${planName} Activado!`, message: `O seu plano ${planName} (${durationDays} dias) foi activado com sucesso! Agora tem acesso a todas as funcionalidades.`, data: { planName, planId, durationDays, expiresAt: expiresAt.toISOString() }, priority: "success" });
        }
      }
      const { data: profile } = await supabase.from("profiles").select("monthly_goal").eq("id", checkout.user_id).single();
      if (profile?.monthly_goal && profile.monthly_goal > 0) {
        const now = new Date;
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).toISOString();
        const { data: userCheckouts } = await supabase.from("checkouts").select("id").eq("user_id", checkout.user_id);
        const checkoutIds = userCheckouts?.map((c) => c.id) || [];
        if (checkoutIds.length > 0) {
          const { data: monthReceipts } = await supabase.from("receipts").select("amount").in("checkout_id", checkoutIds).in("status", ["validated", "approved"]).gte("created_at", startOfMonth).lte("created_at", endOfMonth);
          const totalSales = monthReceipts?.reduce((sum, r) => sum + Number(r.amount), 0) || 0;
          if (totalSales >= profile.monthly_goal) {
            const { data: existingGoalNotif } = await supabase.from("notifications").select("id").eq("user_id", checkout.user_id).eq("type", "goal_reached").gte("created_at", startOfMonth).maybeSingle();
            if (!existingGoalNotif) {
              const formattedGoal = new Intl.NumberFormat("pt-AO", { style: "currency", currency: "AOA", minimumFractionDigits: 0 }).format(profile.monthly_goal);
              await supabase.from("notifications").insert({ user_id: checkout.user_id, type: "goal_reached", title: "\uD83C\uDFAF Meta Mensal Atingida!", message: `Parabéns! Você atingiu sua meta de ${formattedGoal} este mês!`, data: { monthlyGoal: profile.monthly_goal, totalSales }, priority: "success" });
            }
          }
        }
      }
    }
  } catch (notifErr) {
    console.error("⚠️ Notification error:", notifErr);
  }
  return new Response(JSON.stringify({ valid: true, isDuplicate: false, receiptId: receiptData.id, validationEngine, details: { amount: foundAmount, reference: foundReference, entity: foundEntity } }), { headers: { ...corsH, "Content-Type": "application/json" } });
}
export const handler = async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });
  try {
    const {
      fileUrl,
      expectedAmount,
      expectedReference,
      expectedEntity,
      paymentMethod,
      checkoutId,
      customerName,
      customerEmail,
      customerPhone,
      selectedOffers,
      clientIpAddress,
      clientUserAgent,
      fbp,
      fbc
    } = await req.json();
    const isExpressPayment = expectedEntity === "EXPRESS" || paymentMethod === "express";
    if (!fileUrl || !expectedAmount || !expectedReference) {
      return new Response(JSON.stringify({ error: "Missing required parameters" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (!isExpressPayment && !expectedEntity) {
      return new Response(JSON.stringify({ error: "Missing entity for reference payment" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const supabaseUrl = process.env["SUPABASE_URL"];
    const supabaseServiceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    let fileHash = null;
    let pdfBlob = null;
    try {
      const fileResponse = await empireFetch(fileUrl);
      if (fileResponse.ok) {
        const fileBuffer = await fileResponse.arrayBuffer();
        const hashBuffer = await crypto.subtle.digest("SHA-256", fileBuffer);
        fileHash = Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
        pdfBlob = new Blob([fileBuffer], { type: "application/pdf" });
        const { data: existingReceipt } = await supabase.from("receipts").select("id, created_at").eq("file_hash", fileHash).maybeSingle();
        if (existingReceipt) {
          return new Response(JSON.stringify({ valid: true, isDuplicate: true, originalReceiptId: existingReceipt.id, message: "Comprovante já processado anteriormente", details: { amount: true, reference: true, entity: true } }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
    } catch (hashErr) {}
    if (!pdfBlob) {
      const pdfResponse = await empireFetch(fileUrl);
      if (!pdfResponse.ok) {
        return new Response(JSON.stringify({ error: "Failed to download receipt file" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      pdfBlob = await pdfResponse.blob();
    }
    const { data: dbCredentials, error: credError } = await supabase.from("api_credentials").select("client_id, client_secret, credential_name, is_primary").eq("service_type", "adobe_pdf").eq("is_active", true).order("is_primary", { ascending: false });
    const credentialsList = [];
    if (credError)
      console.warn("⚠️ Error fetching DB credentials:", credError);
    else if (dbCredentials?.length) {
      credentialsList.push(...dbCredentials);
    }
    const envClientId = process.env["PDF_SERVICES_CLIENT_ID"];
    const envClientSecret = process.env["PDF_SERVICES_CLIENT_SECRET"];
    if (credentialsList.length === 0 && envClientId && envClientSecret) {
      credentialsList.push({ client_id: envClientId, client_secret: envClientSecret, credential_name: "Environment Variable", is_primary: true });
    }
    let extractedText = null;
    let validationEngine = "adobe";
    for (const cred of credentialsList) {
      extractedText = await tryAdobeCredential(cred, pdfBlob, supabase);
      if (extractedText) {
        break;
      }
    }
    if (!extractedText) {
      if (credentialsList.length > 0) {
        console.error("❌ ALL Adobe credentials failed. Activating OCR.space fallback...");
      }
      const ocrSpaceApiKey = process.env["OCR_SPACE_API_KEY"];
      if (!ocrSpaceApiKey) {
        console.error("❌ OCR_SPACE_API_KEY not configured");
        return new Response(JSON.stringify({ error: "All PDF validation credentials exhausted and fallback not configured" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      extractedText = await tryOcrSpaceFallback(fileUrl, pdfBlob, ocrSpaceApiKey);
      validationEngine = "ocr_space_fallback";
      if (!extractedText) {
        return new Response(JSON.stringify({ error: "PDF could not be read by any available service" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }
    const { foundAmount, foundReference, foundEntity, isValid } = validateExtractedText(extractedText, expectedAmount, expectedReference, expectedEntity, isExpressPayment);
    if (isValid) {
      return await createReceiptAndNotify(supabase, supabaseUrl, supabaseServiceKey, {
        checkoutId,
        customerName,
        customerEmail,
        customerPhone,
        expectedAmount,
        fileUrl,
        fileHash,
        selectedOffers,
        clientIpAddress,
        clientUserAgent,
        fbp,
        fbc,
        validationEngine,
        foundAmount,
        foundReference,
        foundEntity
      });
    }
    return new Response(JSON.stringify({ valid: false, isDuplicate: false, validationEngine, details: { amount: foundAmount, reference: foundReference, entity: foundEntity } }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Error in validate-receipt:", error);
    return new Response(JSON.stringify({ error: error.message || "Internal server error" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
