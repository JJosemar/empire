export const RECEIPT_MAX_FILE_SIZE = 10 * 1024 * 1024;

export const RECEIPT_FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export type ReceiptFileType = (typeof RECEIPT_FILE_TYPES)[number];

export interface ReceiptAIResult {
  amount: string;
  reference: string;
  entity: string;
  bank: string;
  confirmation: string;
  payment_confirmed: boolean;
  suspicious: boolean;
  confidence: number;
  reason: string;
}

export interface ReceiptSubmissionResult {
  receiptId: string;
  status: 'approved' | 'pending';
  duplicate: boolean;
  reason: string;
}

export function isReceiptApproved(status: string | null): boolean {
  return status === 'approved' || status === 'validated' || status === 'validado' || status === 'paid';
}

export function isReceiptPending(status: string | null): boolean {
  return status === 'pending' || status === 'aguardando';
}
