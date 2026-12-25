import { Buffer } from 'node:buffer';
import { streamResponse } from '@lovable.dev/ai-gateway';
import { z } from 'zod';
import type { ReceiptAIResult, ReceiptFileType } from './receipts.shared';

const analysisSchema = z.object({
  amount: z.string(),
  reference: z.string(),
  entity: z.string(),
  bank: z.string(),
  confirmation: z.string(),
  payment_confirmed: z.boolean(),
  suspicious: z.boolean(),
  confidence: z.number().min(0).max(100),
  reason: z.string(),
});

export interface ExpectedReceiptData {
  amount: number;
  reference: string;
  entity: string;
  paymentMethod: 'express' | 'reference';
}

interface AnalyzeReceiptInput {
  bytes: Uint8Array;
  mimeType: ReceiptFileType;
  fileName: string;
  expected: ExpectedReceiptData;
}

export async function analyzeReceiptWithAI(input: AnalyzeReceiptInput): Promise<ReceiptAIResult> {
  const dataUrl = `data:${input.mimeType};base64,${Buffer.from(input.bytes).toString('base64')}`;
  const prompt = `Analisa este comprovativo bancário angolano. Extrai os dados visíveis sem inventar informação.
Dados esperados: valor ${input.expected.amount.toFixed(2)} AOA; referência ou telefone ${input.expected.reference || 'não disponível'}; entidade ${input.expected.entity || 'não disponível'}; método ${input.expected.paymentMethod}.
Verifica se o documento é realmente um comprovativo, se apresenta confirmação de pagamento concluído e se há sinais visíveis de edição, contradição ou fraude.
Usa texto vazio quando um campo não estiver visível. A confiança deve ser um número de 0 a 100. Explica o motivo em português simples. Devolve apenas o JSON pedido.`;

  const stream = await streamResponse({
    model: 'openai/gpt-6-astra',
    input: [{
      role: 'user',
      content: [
        { type: 'input_text', text: prompt },
        input.mimeType === 'application/pdf'
          ? { type: 'input_file', filename: input.fileName, file_data: dataUrl }
          : { type: 'input_image', image_url: dataUrl, detail: 'high' },
      ],
    }],
    text: {
      format: {
        type: 'json_schema',
        name: 'receipt_analysis',
        strict: true,
        schema: {
          type: 'object',
          properties: {
            amount: { type: 'string' },
            reference: { type: 'string' },
            entity: { type: 'string' },
            bank: { type: 'string' },
            confirmation: { type: 'string' },
            payment_confirmed: { type: 'boolean' },
            suspicious: { type: 'boolean' },
            confidence: { type: 'number', minimum: 0, maximum: 100 },
            reason: { type: 'string' },
          },
          required: ['amount', 'reference', 'entity', 'bank', 'confirmation', 'payment_confirmed', 'suspicious', 'confidence', 'reason'],
          additionalProperties: false,
        },
      },
    },
  });

  let output = '';
  let completed = false;
  for await (const event of stream) {
    if (event.type === 'response.output_text.delta') output += event.delta;
    if (event.type === 'response.completed') completed = true;
  }
  if (!completed || !output.trim()) throw new Error('A IA não devolveu uma análise completa.');
  return analysisSchema.parse(JSON.parse(output));
}

export function parseAmount(value: string): number | null {
  let normalized = value.replace(/[^0-9,.-]/g, '').replace(/[.,-]+$/, '');
  if (!normalized) return null;
  const comma = normalized.lastIndexOf(',');
  const dot = normalized.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    normalized = comma > dot
      ? normalized.replace(/\./g, '').replace(',', '.')
      : normalized.replace(/,/g, '');
  } else if (comma >= 0 || dot >= 0) {
    // A single kind of separator followed by exactly three digits groups thousands ("15.000", "1,250,000").
    const thousands = /^-?\d{1,3}([.,]\d{3})+$/.test(normalized);
    normalized = thousands ? normalized.replace(/[.,]/g, '') : normalized.replace(',', '.');
  }
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : null;
}

function normalizeIdentifier(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^0+/, '');
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '').replace(/^0+/, '');
}

function identifierMatches(extracted: string, expected: string): boolean {
  const extractedNorm = normalizeIdentifier(extracted);
  const expectedNorm = normalizeIdentifier(expected);
  if (!extractedNorm || !expectedNorm) return false;
  if (extractedNorm === expectedNorm) return true;
  // Numeric identifiers: ignore labels and formatting around the digits ("Ref: 123 456 789").
  const expectedDigits = digitsOnly(expected);
  return /^\d+$/.test(expectedNorm) && expectedDigits.length > 0 && digitsOnly(extracted) === expectedDigits;
}

export function referenceMatches(extracted: string, expected: string, method: 'express' | 'reference'): boolean {
  if (identifierMatches(extracted, expected)) return true;
  // Express phone numbers may carry a country prefix on the receipt.
  const expectedDigits = digitsOnly(expected);
  return method === 'express' && expectedDigits.length >= 9 && digitsOnly(extracted).endsWith(expectedDigits);
}

export function getAutomaticDecision(result: ReceiptAIResult, expected: ExpectedReceiptData) {
  const extractedAmount = parseAmount(result.amount);
  const amountMatches = extractedAmount !== null && Math.abs(extractedAmount - expected.amount) < 0.01;
  const referenceOk = referenceMatches(result.reference, expected.reference, expected.paymentMethod);
  const entityOk = expected.paymentMethod === 'express' || identifierMatches(result.entity, expected.entity);
  const checks = [amountMatches, referenceOk, entityOk, result.payment_confirmed, !result.suspicious, result.confidence >= 85];
  const approve = checks.every(Boolean) && Boolean(expected.reference) && Number(expected.amount) > 0;
  if (approve) return { approve: true, reason: `Aprovado pela IA: ${result.reason}` };

  const missing = [
    !amountMatches ? 'valor diferente ou ilegível' : '',
    !referenceOk ? 'referência/telefone diferente ou ilegível' : '',
    !entityOk ? 'entidade diferente ou ilegível' : '',
    !result.payment_confirmed ? 'confirmação de pagamento não encontrada' : '',
    result.suspicious ? 'sinais de inconsistência assinalados' : '',
    result.confidence < 85 ? 'confiança insuficiente para aprovação automática' : '',
  ].filter(Boolean);
  return {
    approve: false,
    reason: `Revisão manual necessária: ${missing.join('; ') || result.reason}. Parecer da IA: ${result.reason}`,
  };
}
