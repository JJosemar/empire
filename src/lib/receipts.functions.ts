import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { RECEIPT_FILE_TYPES, RECEIPT_MAX_FILE_SIZE } from './receipts.shared';

const submissionSchema = z.object({
  file: z.custom<File>((value) => typeof File !== 'undefined' && value instanceof File, 'Ficheiro em falta.')
    .refine((file) => file.size > 0, 'O ficheiro está vazio.')
    .refine((file) => file.size <= RECEIPT_MAX_FILE_SIZE, 'O ficheiro excede 10 MB.')
    .refine((file) => RECEIPT_FILE_TYPES.includes(file.type as (typeof RECEIPT_FILE_TYPES)[number]), 'Formato não suportado.'),
  checkoutId: z.string().uuid(),
  offerId: z.union([z.literal(""), z.string().uuid()]).default(""),
  customerName: z.string().trim().min(1).max(200),
  customerEmail: z.string().trim().max(320),
  customerPhone: z.string().trim().min(1).max(50),
  paymentMethod: z.enum(['express', 'reference']),
  selectedOfferIds: z.array(z.string().uuid()).max(20),
  eventSourceUrl: z.union([z.literal(''), z.string().url().max(2000)]),
});

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

function parseOfferIds(value: string): unknown {
  if (!value) return [];
  try {
    return JSON.parse(value);
  } catch {
    throw new Error('Lista de ofertas inválida.');
  }
}

export const submitReceipt = createServerFn({ method: 'POST' })
  .inputValidator((data) => {
    if (!(data instanceof FormData)) throw new Error('Envio inválido.');
    const file = data.get('file');
    return submissionSchema.parse({
      file,
      checkoutId: formText(data, 'checkoutId'),
      offerId: formText(data, 'offerId'),
      customerName: formText(data, 'customerName'),
      customerEmail: formText(data, 'customerEmail'),
      customerPhone: formText(data, 'customerPhone'),
      paymentMethod: formText(data, 'paymentMethod'),
      selectedOfferIds: parseOfferIds(formText(data, 'selectedOfferIds')),
      eventSourceUrl: formText(data, 'eventSourceUrl'),
    });
  })
  .handler(async ({ data }) => {
    const { submitPublicReceipt } = await import('./receipts.server');
    return submitPublicReceipt(data);
  });

export const reviewReceipt = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    receiptId: z.string().uuid(),
    decision: z.enum(['approved', 'rejected']),
    eventSourceUrl: z.union([z.literal(''), z.string().url().max(2000)]).default(''),
  }))
  .handler(async ({ data, context }) => {
    const { reviewReceiptDecision } = await import('./receipts.server');
    return reviewReceiptDecision(context.supabase, context.userId, data);
  });

export const reviewTransaction = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    transactionId: z.string().uuid(),
    decision: z.enum(['approved', 'rejected']),
    eventSourceUrl: z.union([z.literal(''), z.string().url().max(2000)]).default(''),
  }))
  .handler(async ({ data, context }) => {
    const { reviewTransactionDecision } = await import('./receipts.server');
    return reviewTransactionDecision(context.supabase, context.userId, data);
  });

export const createReceiptFileLink = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ receiptId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { createPrivateReceiptLink } = await import('./receipts.server');
    return createPrivateReceiptLink(context.supabase, data.receiptId);
  });
