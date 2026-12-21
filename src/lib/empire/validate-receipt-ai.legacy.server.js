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
    try {
      const fileResponse = await empireFetch(fileUrl);
      if (fileResponse.ok) {
        const fileBuffer = await fileResponse.arrayBuffer();
        const hashBuffer = await crypto.subtle.digest("SHA-256", fileBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        fileHash = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
        const { data: existingReceipt, error: checkError } = await supabase.from("receipts").select("id, created_at").eq("file_hash", fileHash).maybeSingle();
        if (checkError) {
          console.error("❌ Error checking for duplicate:", checkError);
        }
        if (existingReceipt) {
          return new Response(JSON.stringify({
            valid: true,
            isDuplicate: true,
            originalReceiptId: existingReceipt.id,
            message: "Comprovante já processado anteriormente",
            details: {
              amount: true,
              reference: true,
              entity: true
            }
          }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
    } catch (hashError) {}
    const OCR_SPACE_API_KEY = process.env["OCR_SPACE_API_KEY"];
    if (!OCR_SPACE_API_KEY) {
      console.error("❌ OCR_SPACE_API_KEY not configured");
      return new Response(JSON.stringify({ error: "OCR service not configured" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const callOcrSpace = async (body) => {
      const res = await empireFetch("https://api.ocr.space/parse/image", { method: "POST", body });
      if (!res.ok) {
        const txt = await res.text();
        return { ok: false, error: txt, isRateLimit: res.status === 429 };
      }
      const data = await res.json();
      const isE214 = data.IsErroredOnProcessing && (data.ErrorMessage?.[0]?.includes("E214") || data.ErrorMessage?.[0]?.includes("File size exceeds"));
      return { ok: true, data, isE214 };
    };
    const toCompressedBase64 = async (url) => {
      try {
        const imgRes = await empireFetch(url);
        if (!imgRes.ok)
          return null;
        const buffer = await imgRes.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = "";
        const chunkSize = 8192;
        for (let i = 0;i < bytes.byteLength; i += chunkSize) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
        }
        const base64 = btoa(binary);
        let mime = "image/jpeg";
        if (bytes[0] === 137 && bytes[1] === 80)
          mime = "image/png";
        else if (bytes[0] === 71 && bytes[1] === 73)
          mime = "image/gif";
        else if (bytes[0] === 82 && bytes[1] === 73)
          mime = "image/webp";
        const dataUri = `data:${mime};base64,${base64}`;
        return dataUri;
      } catch (e) {
        return null;
      }
    };
    let formData = new FormData;
    formData.append("url", fileUrl);
    formData.append("apikey", OCR_SPACE_API_KEY);
    formData.append("language", "por");
    formData.append("OCREngine", "2");
    formData.append("isTable", "true");
    formData.append("scale", "true");
    let attempt1 = await callOcrSpace(formData);
    let ocrData = null;
    if (attempt1.isRateLimit) {
      return new Response(JSON.stringify({ error: "Muitas tentativas. Aguarde alguns segundos e tente novamente.", valid: false }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (attempt1.ok && !attempt1.isE214 && !attempt1.data?.IsErroredOnProcessing) {
      ocrData = attempt1.data;
    } else {
      const dataUri = await toCompressedBase64(fileUrl);
      if (dataUri) {
        let fd2 = new FormData;
        fd2.append("base64Image", dataUri);
        fd2.append("apikey", OCR_SPACE_API_KEY);
        fd2.append("language", "por");
        fd2.append("OCREngine", "2");
        fd2.append("isTable", "true");
        fd2.append("scale", "true");
        const attempt2 = await callOcrSpace(fd2);
        if (attempt2.ok && !attempt2.isE214 && !attempt2.data?.IsErroredOnProcessing) {
          ocrData = attempt2.data;
        } else {
          let fd3 = new FormData;
          fd3.append("base64Image", dataUri);
          fd3.append("apikey", OCR_SPACE_API_KEY);
          fd3.append("language", "por");
          fd3.append("OCREngine", "1");
          fd3.append("isTable", "true");
          fd3.append("scale", "true");
          const attempt3 = await callOcrSpace(fd3);
          if (attempt3.ok && !attempt3.isE214 && !attempt3.data?.IsErroredOnProcessing) {
            ocrData = attempt3.data;
          } else {
            console.error("❌ All OCR attempts failed");
            const lastError = attempt3.data?.ErrorMessage?.[0] || attempt2.data?.ErrorMessage?.[0] || attempt1.error || "Não foi possível processar a imagem";
            return new Response(JSON.stringify({ error: `Não foi possível processar a imagem. Tente enviar uma versão mais clara ou em formato diferente. (${lastError})`, valid: false }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
        }
      } else {
        const errMsg = attempt1.data?.ErrorMessage?.[0] || attempt1.error || "Erro desconhecido";
        console.error("❌ Cannot proceed: failed to get image for base64 encoding");
        return new Response(JSON.stringify({ error: `Não foi possível aceder à imagem enviada. Tente novamente. (${errMsg})`, valid: false }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }
    const parsedResults = ocrData.ParsedResults;
    if (!parsedResults || parsedResults.length === 0) {
      console.error("❌ No text extracted from image");
      return new Response(JSON.stringify({
        error: "Não foi possível ler o comprovante. Por favor, envie uma imagem mais clara.",
        valid: false
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const extractedText = parsedResults[0].ParsedText || "";
    const angolanBankKeywords = [
      "bai",
      "bfa",
      "bic",
      "atlantico",
      "sol",
      "standard bank",
      "bci",
      "bni",
      "keve",
      "banco",
      "transferência",
      "transferencia",
      "pagamento",
      "montante",
      "valor",
      "referência",
      "referencia",
      "entidade",
      "comprovativo",
      "recibo",
      "mbway",
      "multicaixa",
      "express",
      "deposito",
      "depósito",
      "operação",
      "operacao"
    ];
    const textLower = extractedText.toLowerCase();
    const textNoSpaces = extractedText.replace(/\s/g, "").toLowerCase();
    const bankKeywordsFound = angolanBankKeywords.filter((keyword) => textLower.includes(keyword));
    if (bankKeywordsFound.length < 2) {
      return new Response(JSON.stringify({
        error: "A imagem enviada não parece ser um comprovante bancário válido. Por favor, envie uma imagem do comprovante de pagamento.",
        valid: false
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const checkoutScreenshotIndicators = [
      "empire-checkout",
      "lovable.app",
      "lovable.dev",
      "checkout.empirepay",
      "empirepay.com",
      "preview--",
      "facebook lite",
      "chrome",
      "safari",
      "opera mini",
      "uc browser",
      "valor a pagar",
      "como autorizar o pagamento",
      "como autorizar pagamento",
      "acesse sua aplicação",
      "aceda à sua aplicação",
      "abra o app",
      "abra a app",
      "abrir o app",
      "copiar referência",
      "copiar entidade",
      "copiar valor",
      "já fiz o pagamento",
      "enviar comprovativo",
      "enviar comprovante",
      "submeter comprovativo",
      "submeter comprovante",
      "siga os passos",
      "passo 1",
      "passo 2",
      "passo 3",
      "selecione pagamentos",
      "escolha a opção",
      "aguarde a confirmação",
      "aguardando pagamento",
      "referência de pagamento:",
      "entidade de pagamento:",
      "dados para pagamento",
      "dados de pagamento",
      "adicionar ao pedido",
      "oferta especial",
      "order bump",
      "tempo restante",
      "oferta expira",
      "expira em",
      "aguardando",
      "pendente",
      "a aguardar",
      "de:",
      "por apenas",
      "apenas kz",
      "só kz"
    ];
    const screenshotIndicatorsFound = checkoutScreenshotIndicators.filter((indicator) => textLower.includes(indicator.toLowerCase()));
    if (screenshotIndicatorsFound.length >= 2) {
      return new Response(JSON.stringify({
        error: "A imagem enviada parece ser uma screenshot da página de checkout, não um comprovante bancário. Por favor, envie o comprovante do seu banco após efectuar o pagamento.",
        valid: false,
        reason: "checkout_screenshot_detected",
        detectedIndicators: screenshotIndicatorsFound
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const paymentConfirmationIndicators = [
      "confirmado",
      "sucesso",
      "efectuado",
      "efetuado",
      "concluído",
      "concluido",
      "aprovado",
      "realizado",
      "completado",
      "processado",
      "bem-sucedido",
      "bem sucedido",
      "transferência realizada",
      "transferencia realizada",
      "pagamento efectuado",
      "pagamento efetuado",
      "pagamento confirmado",
      "pagamento aprovado",
      "operação bem sucedida",
      "operacao bem sucedida",
      "transação concluída",
      "transacao concluida",
      "número de operação",
      "numero de operacao",
      "nº operação",
      "n° operação",
      "id transação",
      "id transacao",
      "código de transação",
      "codigo de transacao",
      "comprovativo nº",
      "comprovativo n°",
      "recibo nº",
      "recibo n°",
      "id:",
      "nº:",
      "número:",
      "numero:",
      "creditado",
      "debitado",
      "lançamento",
      "lancamento",
      "saldo após",
      "saldo apos",
      "novo saldo",
      "saldo disponível",
      "data da operação",
      "data operação",
      "data operacao",
      "hora:",
      "data e hora"
    ];
    const confirmationIndicatorsFound = paymentConfirmationIndicators.filter((indicator) => textLower.includes(indicator.toLowerCase()));
    if (confirmationIndicatorsFound.length < 1) {
      return new Response(JSON.stringify({
        error: "O comprovante deve mostrar que o pagamento foi confirmado ou efectuado. Por favor, envie um comprovante com a confirmação do banco.",
        valid: false,
        reason: "no_confirmation_found"
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const amountPatterns = [
      /(?:montante|valor|quantia|total|importância)\s*:?\s*([0-9][0-9.,\s]*)/gi,
      /([0-9][0-9.,\s]*)\s*(?:kz|aoa|kwanzas?)/gi,
      /kz\s*([0-9][0-9.,\s]*)/gi,
      /aoa\s*([0-9][0-9.,\s]*)/gi,
      /(?:^|\s)([0-9]{1,3}(?:[.,\s]?[0-9]{3})*(?:[.,][0-9]{2})?)\s*(?:kz|aoa|$)/gim
    ];
    let extractedAmount = "";
    for (const pattern of amountPatterns) {
      const matches = extractedText.matchAll(pattern);
      for (const match of matches) {
        if (match[1]) {
          const cleanAmount = match[1].replace(/\s/g, "").replace(/[.,](?=\d{3})/g, "").replace(",", ".");
          const numValue = Math.floor(parseFloat(cleanAmount) || 0);
          if (numValue > 0 && numValue < 1e7) {
            extractedAmount = String(numValue);
            break;
          }
        }
      }
      if (extractedAmount)
        break;
    }
    let extractedReference = "";
    let extractedEntity = "";
    let referenceMatch = false;
    let entityMatch = false;
    if (isExpressPayment) {
      const phonePatterns = [
        /(?:destinatário|destino|para|conta|nº|numero|beneficiário|beneficiario)\s*:?\s*([9][0-9]{8})/gi,
        /(?:transferência|transferencia|express)\s*(?:para)?\s*:?\s*([9][0-9]{8})/gi,
        /([9][0-9]{2}\s+[0-9]{3}\s+[0-9]{3})/g,
        /(?:^|\s|:)([9][0-9]{8})(?:\s|$|,|\.)/gm
      ];
      for (const pattern of phonePatterns) {
        const matches = extractedText.matchAll(pattern);
        for (const match of matches) {
          if (match[1]) {
            const cleanPhone = match[1].replace(/\s/g, "");
            if (cleanPhone.length === 9 && cleanPhone.startsWith("9")) {
              extractedReference = cleanPhone;
              break;
            }
          }
        }
        if (extractedReference)
          break;
      }
      extractedEntity = "N/A";
      entityMatch = true;
      const expectedPhoneNorm = expectedReference.replace(/\s/g, "");
      referenceMatch = extractedReference === expectedPhoneNorm || textNoSpaces.includes(expectedPhoneNorm);
    } else {
      const referencePatterns = [
        /(?:referência|referencia|ref\.?)\s*:?\s*([0-9\s]{9,})/gi,
        /([0-9]{3}\s*[0-9]{3}\s*[0-9]{3})/g,
        /(?:^|\s)([0-9]{9})(?:\s|$)/gm
      ];
      for (const pattern of referencePatterns) {
        const matches = extractedText.matchAll(pattern);
        for (const match of matches) {
          if (match[1]) {
            const cleanRef = match[1].replace(/\s/g, "");
            if (cleanRef.length >= 9) {
              extractedReference = cleanRef;
              break;
            }
          }
        }
        if (extractedReference)
          break;
      }
      const entityPatterns = [
        /(?:entidade)\s*:?\s*([0-9]{5})/gi,
        /(?:^|\s)([0-9]{5})(?:\s|$)/gm
      ];
      for (const pattern of entityPatterns) {
        const matches = extractedText.matchAll(pattern);
        for (const match of matches) {
          if (match[1]) {
            extractedEntity = match[1];
            break;
          }
        }
        if (extractedEntity)
          break;
      }
      const normalizeReference = (ref) => {
        return String(ref).replace(/\s+/g, "").replace(/^0+/, "").toUpperCase();
      };
      const expectedReferenceNorm = normalizeReference(expectedReference);
      referenceMatch = normalizeReference(extractedReference) === expectedReferenceNorm || extractedText.replace(/\s/g, "").includes(expectedReferenceNorm);
      const normalizeEntity = (entity) => {
        return String(entity).replace(/^0+/, "").toLowerCase().trim();
      };
      const expectedEntityNorm = normalizeEntity(expectedEntity);
      const extractedEntityNorm = normalizeEntity(extractedEntity);
      entityMatch = extractedEntityNorm === expectedEntityNorm || extractedText.toLowerCase().includes(expectedEntityNorm);
    }
    const normalizeValue = (val) => {
      let normalized = String(val).replace(/,/g, ".");
      normalized = normalized.replace(/[^\d.]/g, "");
      const numValue = Math.floor(parseFloat(normalized) || 0);
      return String(numValue);
    };
    const expectedAmountNorm = normalizeValue(expectedAmount);
    const amountMatch = extractedAmount === expectedAmountNorm;
    const isValid = amountMatch && referenceMatch && entityMatch;
    let confidenceScore = 100;
    confidenceScore -= screenshotIndicatorsFound.length * 20;
    confidenceScore += confirmationIndicatorsFound.length * 10;
    if (bankKeywordsFound.length < 3) {
      confidenceScore -= 15;
    }
    if (!extractedAmount)
      confidenceScore -= 15;
    if (!extractedReference)
      confidenceScore -= 15;
    if (!extractedEntity)
      confidenceScore -= 10;
    if (amountMatch)
      confidenceScore += 10;
    if (referenceMatch)
      confidenceScore += 10;
    if (entityMatch)
      confidenceScore += 5;
    confidenceScore = Math.max(0, Math.min(100, confidenceScore));
    if (confidenceScore < 30 && isValid) {
      return new Response(JSON.stringify({
        error: "O comprovante foi rejeitado por suspeita de fraude. Por favor, envie um comprovante bancário válido com a confirmação de pagamento.",
        valid: false,
        reason: "low_confidence",
        confidenceScore
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const receiptStatus = confidenceScore < 70 ? "pending" : "validated";
    let receiptId = null;
    if (isValid) {
      const { data: receiptData, error: insertError } = await supabase.from("receipts").insert({
        checkout_id: checkoutId,
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        file_url: fileUrl,
        file_hash: fileHash,
        amount: parseFloat(expectedAmountNorm),
        selected_offers: selectedOffers || [],
        status: receiptStatus
      }).select().single();
      if (insertError) {
        if (insertError.code === "23505" && insertError.message?.includes("file_hash")) {
          return new Response(JSON.stringify({
            valid: true,
            isDuplicate: true,
            message: "Comprovante já processado anteriormente",
            details: {
              amount: true,
              reference: true,
              entity: true
            }
          }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        console.error("❌ Error creating receipt:", insertError);
        throw insertError;
      }
      receiptId = receiptData.id;
      try {
        const { data: checkout } = await supabase.from("checkouts").select("user_id, name, url_slug").eq("id", checkoutId).single();
        if (checkout?.user_id) {
          const formattedAmount = new Intl.NumberFormat("pt-AO", {
            style: "currency",
            currency: "AOA",
            minimumFractionDigits: 0
          }).format(parseFloat(expectedAmountNorm));
          await supabase.from("notifications").insert({
            user_id: checkout.user_id,
            type: "sale",
            title: "\uD83D\uDCB0 Nova Venda!",
            message: `${customerName} comprou no checkout "${checkout.name}" por ${formattedAmount}`,
            data: {
              receiptId,
              checkoutId,
              checkoutName: checkout.name,
              customerName,
              amount: parseFloat(expectedAmountNorm)
            },
            priority: "success"
          });
          try {
            const { data: pushProfile } = await supabase.from("profiles").select("notif_venda_aprovada").eq("id", checkout.user_id).maybeSingle();
            if (pushProfile?.notif_venda_aprovada !== false) {
              const formattedAmountPush = new Intl.NumberFormat("pt-AO", { minimumFractionDigits: 0 }).format(parseFloat(expectedAmountNorm));
              const pushRes = await empireFetch(`${supabaseUrl}/functions/v1/send-push-notification`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${supabaseServiceKey}` },
                body: JSON.stringify({
                  userId: checkout.user_id,
                  title: "\uD83D\uDCB0 Venda aprovada!",
                  body: `${customerName} em ${checkout.name}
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
                  if (currentExpiry > now) {
                    newExpiresAt = new Date(currentExpiry.getTime() + durationMs);
                  }
                }
                const { error: updateError } = await supabase.from("user_subscriptions").update({
                  status: "active",
                  plan_id: planId,
                  starts_at: existingSub.status !== "active" ? now.toISOString() : undefined,
                  expires_at: newExpiresAt.toISOString(),
                  payment_proof_url: fileUrl,
                  admin_notes: `${planName} activado automaticamente via checkout em ${now.toISOString()}`
                }).eq("id", existingSub.id);
                if (updateError) {
                  console.error("❌ Error updating subscription:", updateError);
                } else {
                  const { error: profileApproveError } = await supabase.from("profiles").update({ is_approved: true }).eq("id", customerUserId);
                  if (profileApproveError) {
                    console.error("❌ Error approving profile:", profileApproveError);
                  }
                }
              } else {
                const { error: insertError } = await supabase.from("user_subscriptions").insert({
                  user_id: customerUserId,
                  plan_id: planId,
                  status: "active",
                  starts_at: now.toISOString(),
                  expires_at: expiresAt.toISOString(),
                  payment_proof_url: fileUrl,
                  admin_notes: `${planName} activado automaticamente via checkout em ${now.toISOString()}`
                });
                if (insertError) {
                  console.error("❌ Error creating subscription:", insertError);
                } else {
                  const { error: profileApproveError } = await supabase.from("profiles").update({ is_approved: true }).eq("id", customerUserId);
                  if (profileApproveError) {
                    console.error("❌ Error approving profile:", profileApproveError);
                  }
                }
              }
              await supabase.from("notifications").insert({
                user_id: customerUserId,
                type: "subscription",
                title: `\uD83C\uDF89 Plano ${planName} Activado!`,
                message: `O seu plano ${planName} (${durationDays} dias) foi activado com sucesso! Agora tem acesso a todas as funcionalidades.`,
                data: {
                  planName,
                  planId,
                  durationDays,
                  expiresAt: expiresAt.toISOString()
                },
                priority: "success"
              });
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
                  const formattedGoal = new Intl.NumberFormat("pt-AO", {
                    style: "currency",
                    currency: "AOA",
                    minimumFractionDigits: 0
                  }).format(profile.monthly_goal);
                  await supabase.from("notifications").insert({
                    user_id: checkout.user_id,
                    type: "goal_reached",
                    title: "\uD83C\uDFAF Meta Mensal Atingida!",
                    message: `Parabéns! Você atingiu sua meta de ${formattedGoal} este mês!`,
                    data: {
                      monthlyGoal: profile.monthly_goal,
                      totalSales
                    },
                    priority: "success"
                  });
                }
              }
            }
          }
        }
      } catch (notifError) {
        console.error("⚠️ Error creating notification:", notifError);
      }
    }
    return new Response(JSON.stringify({
      valid: isValid,
      isDuplicate: false,
      details: {
        amount: amountMatch,
        reference: referenceMatch,
        entity: entityMatch
      },
      extractedData: {
        valor: extractedAmount || "não encontrado",
        referencia: extractedReference || "não encontrado",
        entidade: extractedEntity || "não encontrado"
      },
      ...receiptId && { receiptId }
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("❌ Error in validate-receipt-ai:", error);
    return new Response(JSON.stringify({
      error: error.message || "Internal server error",
      valid: false
    }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
