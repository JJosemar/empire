import type { SupabaseClient } from '@supabase/supabase-js';
import { GatewayError } from '@lovable.dev/ai-gateway';
import { supabaseAdmin } from '@/integrations/supabase/client.server';
import type { Database } from '@/integrations/supabase/types';
import { analyzeReceiptWithAI, getAutomaticDecision } from './receipt-ai.server';
import { isReceiptApproved, RECEIPT_FILE_TYPES } from './receipts.shared';
import type { ReceiptAIResult, ReceiptFileType, ReceiptSubmissionResult } from './receipts.shared';

interface SubmitReceiptInput {
  file: File;
  checkoutId: string;
  offerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  paymentMethod: 'express' | 'reference';
  selectedOfferIds: string[];
  eventSourceUrl: string;
}

interface ReviewInput {
  receiptId: string;
  decision: 'approved' | 'rejected';
  eventSourceUrl: string;
}

function isFileType(value: string): value is ReceiptFileType {
  return RECEIPT_FILE_TYPES.some((type) => type === value);
}

function extensionFor(type: ReceiptFileType): string {
  if (type === 'application/pdf') return 'pdf';
  if (type === 'image/png') return 'png';
  if (type === 'image/webp') return 'webp';
  return 'jpg';
}

function hasValidSignature(bytes: Uint8Array, type: ReceiptFileType): boolean {
  if (type === 'application/pdf') return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  if (type === 'image/jpeg' || type === 'image/jpg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === 'image/png') return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value);
  return bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function analysisJson(result: ReceiptAIResult) {
  return {
    amount: result.amount,
    reference: result.reference,
    entity: result.entity,
    bank: result.bank,
    confirmation: result.confirmation,
    payment_confirmed: result.payment_confirmed,
    suspicious: result.suspicious,
    confidence: result.confidence,
    reason: result.reason,
  };
}

function submissionResult(receipt: { id: string; status: string | null }, duplicate: boolean, reason?: string): ReceiptSubmissionResult {
  return {
    receiptId: receipt.id,
    status: isReceiptApproved(receipt.status) ? 'approved' : 'pending',
    duplicate,
    reason: reason || (isReceiptApproved(receipt.status) ? 'Comprovativo aprovado.' : 'Comprovativo recebido; pagamento em análise.'),
  };
}

async function notifyPendingReview(checkout: { user_id: string; name: string }, receiptId: string, customerName: string, amount: number) {
  const { error } = await supabaseAdmin.from('notifications').insert({
    user_id: checkout.user_id,
    type: 'sale',
    title: 'Novo comprovativo para revisão',
    message: `${customerName} enviou um comprovativo de ${amount.toLocaleString('pt-AO')} Kz no checkout "${checkout.name}".`,
    data: { receiptId, pendingReview: true },
    priority: 'normal',
  });
  if (error) console.error('Não foi possível criar a notificação de revisão:', error.code);
}

async function callLegacyService(service: 'notify-webhook' | 'send-facebook-conversion', body: Record<string, unknown>) {
  const module = service === 'notify-webhook'
    ? await import('./empire/notify-webhook.legacy.server.js')
    : await import('./empire/send-facebook-conversion.legacy.server.js');
  const response = await module.handler(new Request(`https://internal.local/${service}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  await response.text();
  if (!response.ok) throw new Error(`Falha na integração ${service}.`);
}

async function activateSubscriptionIfNeeded(receiptId: string) {
  const { data: receipt } = await supabaseAdmin.from('receipts').select('customer_email, checkout_id').eq('id', receiptId).maybeSingle();
  if (!receipt?.customer_email) return;
  const { data: checkout } = await supabaseAdmin.from('checkouts').select('url_slug').eq('id', receipt.checkout_id).maybeSingle();
  const slug = checkout?.url_slug;
  if (slug !== 'empire-pro' && slug !== 'empire-semanal') return;
  const { data: profile } = await supabaseAdmin.from('profiles').select('id').eq('email', receipt.customer_email).maybeSingle();
  if (!profile) return;

  const weekly = slug === 'empire-semanal';
  const planId = weekly ? '63d6cd7a-dc94-49cb-9285-bae1c194fbb4' : 'a52b252b-73e9-4fb0-ba3b-e63bf3f92d1a';
  const planName = weekly ? 'Empire Semanal' : 'Empire Pro';
  const now = new Date();
  const duration = (weekly ? 7 : 30) * 24 * 60 * 60 * 1000;
  const { data: existing } = await supabaseAdmin.from('user_subscriptions').select('id, status, starts_at, expires_at').eq('user_id', profile.id).maybeSingle();
  const currentExpiry = existing?.expires_at ? new Date(existing.expires_at) : null;
  const base = existing?.status === 'active' && currentExpiry && currentExpiry > now ? currentExpiry : now;
  const expiresAt = new Date(base.getTime() + duration).toISOString();

  if (existing) {
    await supabaseAdmin.from('user_subscriptions').update({
      status: 'active', plan_id: planId, starts_at: existing.starts_at || now.toISOString(), expires_at: expiresAt,
      admin_notes: `${planName} ativado após aprovação do comprovativo ${receiptId}.`,
    }).eq('id', existing.id);
  } else {
    await supabaseAdmin.from('user_subscriptions').insert({
      user_id: profile.id, status: 'active', plan_id: planId, starts_at: now.toISOString(), expires_at: expiresAt,
      admin_notes: `${planName} ativado após aprovação do comprovativo ${receiptId}.`,
    });
  }
  await supabaseAdmin.from('profiles').update({ is_approved: true }).eq('id', profile.id);
  await supabaseAdmin.from('notifications').insert({
    user_id: profile.id, type: 'subscription', title: `Plano ${planName} ativado`,
    message: `O seu pagamento foi aprovado e o plano ${planName} está ativo.`, data: { receiptId, planId }, priority: 'success',
  });
}

async function finalizeApproval(receiptId: string, eventSourceUrl?: string) {
  try {
    await activateSubscriptionIfNeeded(receiptId);
  } catch (error) {
    console.error('Falha ao ativar a assinatura:', error instanceof Error ? error.name : 'Unknown');
  }
  const results = await Promise.allSettled([
    callLegacyService('notify-webhook', { receiptId, eventType: 'purchase_confirmed' }),
    callLegacyService('send-facebook-conversion', {
      receiptId,
      eventId: `receipt_${receiptId}`,
      ...(eventSourceUrl ? { eventSourceUrl } : {}),
    }),
  ]);
  for (const result of results) {
    if (result.status === 'rejected') console.error('Falha numa integração de aprovação.');
  }
}

export async function submitPublicReceipt(input: SubmitReceiptInput): Promise<ReceiptSubmissionResult> {
  if (!isFileType(input.file.type) || !hasValidSignature(new Uint8Array(await input.file.arrayBuffer()), input.file.type)) {
    throw new Error('O conteúdo do ficheiro não corresponde a um PDF ou imagem suportado.');
  }
  const bytes = new Uint8Array(await input.file.arrayBuffer());
  const { data: checkout, error: checkoutError } = await supabaseAdmin.from('checkouts').select('id, user_id, name, price, whatsapp, payment_entity, payment_reference').eq('id', input.checkoutId).maybeSingle();
  if (checkoutError || !checkout) throw new Error('Checkout não encontrado.');

  let basePrice = Number(checkout.price);
  if (input.offerId) {
    const { data: offer, error: offerError } = await supabaseAdmin.from('offers').select('price').eq('id', input.offerId).eq('checkout_id', checkout.id).maybeSingle();
    if (offerError || !offer) throw new Error('Oferta não encontrada neste checkout.');
    basePrice = Number(offer.price);
  }
  if (!Number.isFinite(basePrice) || basePrice <= 0) throw new Error('Preço da oferta inválido.');

  let selectedOffers: { id: string; name: string; value: number }[] = [];
  if (input.selectedOfferIds.length > 0) {
    const { data: bumps, error: bumpsError } = await supabaseAdmin.from('orderbumps').select('id, name, value').eq('checkout_id', checkout.id).eq('active', true).in('id', input.selectedOfferIds);
    if (bumpsError) throw new Error('Não foi possível confirmar as ofertas.');
    selectedOffers = bumps || [];
  }
  const amount = basePrice + selectedOffers.reduce((total, offer) => total + Number(offer.value), 0);
  const expected = {
    amount,
    reference: input.paymentMethod === 'express' ? (checkout.whatsapp || '').replace(/\s/g, '') : (checkout.payment_reference || ''),
    entity: input.paymentMethod === 'express' ? 'EXPRESS' : (checkout.payment_entity || ''),
    paymentMethod: input.paymentMethod,
  };
  const fileHash = await sha256(bytes);
  const { data: duplicate } = await supabaseAdmin.from('receipts').select('id, status').eq('file_hash', fileHash).maybeSingle();
  if (duplicate) return submissionResult(duplicate, true, 'Este comprovativo já foi recebido anteriormente.');

  const filePath = `receipts/${crypto.randomUUID()}.${extensionFor(input.file.type)}`;
  const { error: uploadError } = await supabaseAdmin.storage.from('uploads').upload(filePath, input.file, { contentType: input.file.type, upsert: false });
  if (uploadError) throw new Error('Não foi possível guardar o comprovativo.');

  const { data: receipt, error: insertError } = await supabaseAdmin.from('receipts').insert({
    checkout_id: checkout.id,
    customer_name: input.customerName,
    customer_email: input.customerEmail || null,
    customer_phone: input.customerPhone,
    amount,
    selected_offers: selectedOffers,
    file_path: filePath,
    file_name: input.file.name.slice(0, 255),
    file_hash: fileHash,
    status: 'pending',
    analysis_status: 'processing',
    analysis_reason: 'Comprovativo recebido. A IA está a analisar.',
  }).select('id, status').single();
  if (insertError || !receipt) {
    await supabaseAdmin.storage.from('uploads').remove([filePath]);
    throw new Error('Não foi possível registar o comprovativo.');
  }
  await notifyPendingReview(checkout, receipt.id, input.customerName, amount);

  try {
    const analysis = await analyzeReceiptWithAI({ bytes, mimeType: input.file.type, fileName: input.file.name, expected });
    const decision = getAutomaticDecision(analysis, expected);
    const now = new Date().toISOString();
    const { data: updated, error: updateError } = await supabaseAdmin.from('receipts').update({
      status: decision.approve ? 'validated' : 'pending',
      analysis_status: decision.approve ? 'completed' : 'needs_review',
      analysis_confidence: analysis.confidence,
      analysis_reason: decision.reason,
      analysis_data: analysisJson(analysis),
      decision_source: decision.approve ? 'ai' : null,
      reviewed_at: decision.approve ? now : null,
      integrations_triggered_at: decision.approve ? now : null,
    }).eq('id', receipt.id).in('status', ['pending', 'aguardando']).select('id, status').maybeSingle();
    if (updateError) throw updateError;
    if (decision.approve && updated) await finalizeApproval(receipt.id, input.eventSourceUrl || undefined);
    return submissionResult(updated || { id: receipt.id, status: 'pending' }, false, decision.reason);
  } catch (error) {
    const filtered = error instanceof GatewayError && error.remote?.code === 'content_filter';
    const reason = filtered
      ? 'Revisão manual necessária: a IA não pôde analisar este conteúdo.'
      : 'Revisão manual necessária: não foi possível concluir a leitura automática. O comprovativo foi recebido.';
    await supabaseAdmin.from('receipts').update({
      status: 'pending', analysis_status: 'failed', analysis_reason: reason, decision_source: null,
    }).eq('id', receipt.id).in('status', ['pending', 'aguardando']);
    console.error('Análise de comprovativo não concluída:', error instanceof Error ? error.name : 'Unknown');
    return submissionResult({ id: receipt.id, status: 'pending' }, false, reason);
  }
}

async function assertCheckoutAccess(supabase: SupabaseClient<Database>, userId: string, checkoutId: string) {
  const { data: checkout } = await supabase.from('checkouts').select('user_id').eq('id', checkoutId).maybeSingle();
  if (!checkout) throw new Error('Comprovativo não encontrado ou sem acesso.');
  if (checkout.user_id === userId) return;
  const { data: isAdmin } = await supabase.rpc('has_role', { _user_id: userId, _role: 'admin' });
  if (!isAdmin) throw new Error('Acesso negado.');
}

export async function reviewReceiptDecision(supabase: SupabaseClient<Database>, userId: string, input: ReviewInput) {
  const { data: receipt } = await supabase.from('receipts').select('id, checkout_id, status').eq('id', input.receiptId).maybeSingle();
  if (!receipt) throw new Error('Comprovativo não encontrado ou sem acesso.');
  await assertCheckoutAccess(supabase, userId, receipt.checkout_id);
  const now = new Date().toISOString();
  const approved = input.decision === 'approved';
  const { data: updated, error } = await supabase.from('receipts').update({
    status: approved ? 'validated' : 'rejected',
    decision_source: 'manual',
    reviewed_by: userId,
    reviewed_at: now,
    integrations_triggered_at: approved ? now : null,
  }).eq('id', receipt.id).in('status', ['pending', 'aguardando']).select('id').maybeSingle();
  if (error) throw new Error('Não foi possível atualizar o comprovativo.');
  if (!updated) throw new Error('Este comprovativo já foi revisto.');

  if (approved) {
    await finalizeApproval(receipt.id, input.eventSourceUrl || undefined);
  } else {
    try {
      await callLegacyService('notify-webhook', { receiptId: receipt.id, eventType: 'purchase_failed' });
    } catch {
      console.error('Falha na integração de rejeição.');
    }
  }
  return { receiptId: receipt.id, status: approved ? 'validated' : 'rejected' };
}

export async function createPrivateReceiptLink(supabase: SupabaseClient<Database>, receiptId: string) {
  const { data: receipt } = await supabase.from('receipts').select('id, checkout_id, file_path, file_name').eq('id', receiptId).maybeSingle();
  if (!receipt?.file_path) throw new Error('Ficheiro não encontrado.');
  const { data: checkout } = await supabase.from('checkouts').select('user_id').eq('id', receipt.checkout_id).maybeSingle();
  if (!checkout) throw new Error('Sem acesso ao ficheiro.');
  const { data, error } = await supabaseAdmin.storage.from('uploads').createSignedUrl(receipt.file_path, 300);
  if (error || !data?.signedUrl) throw new Error('Não foi possível abrir o ficheiro.');
  return { url: data.signedUrl, fileName: receipt.file_name || 'comprovativo' };
}

interface TransactionReviewInput {
  transactionId: string;
  decision: 'approved' | 'rejected';
  eventSourceUrl: string;
}

const PENDING_STATUSES = ['pending', 'aguardando'];

/** Decide a pending sale that has no uploaded receipt: records it as a manually reviewed receipt, once. */
export async function reviewTransactionDecision(supabase: SupabaseClient<Database>, userId: string, input: TransactionReviewInput) {
  const { data: tx } = await supabase.from('transactions')
    .select('id, checkout_id, customer_name, customer_email, customer_phone, amount, status, selected_offers')
    .eq('id', input.transactionId).maybeSingle();
  if (!tx) throw new Error('Venda não encontrada ou sem acesso.');
  await assertCheckoutAccess(supabase, userId, tx.checkout_id);

  const approved = input.decision === 'approved';
  const now = new Date().toISOString();
  // Atomic claim: only one caller moves the sale out of the pending state.
  const { data: claimed } = await supabaseAdmin.from('transactions')
    .update({ status: approved ? 'approved' : 'rejected' })
    .eq('id', tx.id).in('status', PENDING_STATUSES).select('id').maybeSingle();
  if (!claimed) throw new Error('Esta venda já foi decidida.');

  const { data: receipt, error } = await supabaseAdmin.from('receipts').insert({
    checkout_id: tx.checkout_id,
    customer_name: tx.customer_name,
    customer_email: tx.customer_email,
    customer_phone: tx.customer_phone,
    amount: tx.amount,
    selected_offers: tx.selected_offers ?? [],
    status: approved ? 'validated' : 'rejected',
    analysis_status: 'not_applicable',
    analysis_reason: 'Venda sem comprovativo anexado; decisão manual.',
    decision_source: 'manual',
    reviewed_by: userId,
    reviewed_at: now,
    integrations_triggered_at: approved ? now : null,
  }).select('id').single();
  if (error || !receipt) {
    await supabaseAdmin.from('transactions').update({ status: tx.status }).eq('id', tx.id);
    throw new Error('Não foi possível registar a decisão.');
  }

  if (approved) {
    await finalizeApproval(receipt.id, input.eventSourceUrl || undefined);
  } else {
    try {
      await callLegacyService('notify-webhook', { receiptId: receipt.id, eventType: 'purchase_failed' });
    } catch {
      console.error('Falha na integração de rejeição.');
    }
  }
  // The sale now lives in receipts; remove the pending duplicates after the integrations read their tracking data.
  const { error: cleanupError } = await supabaseAdmin.from('transactions').delete()
    .eq('checkout_id', tx.checkout_id).eq('customer_phone', tx.customer_phone).in('status', [...PENDING_STATUSES, 'approved', 'rejected']);
  if (cleanupError) console.error('Falha ao limpar a venda pendente:', cleanupError.code);
  return { receiptId: receipt.id, status: approved ? 'validated' : 'rejected' };
}
