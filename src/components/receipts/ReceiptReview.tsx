import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Eye, FileText, Loader2, Sparkles } from 'lucide-react';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { createReceiptFileLink } from '@/lib/receipts.functions';
import { isReceiptApproved, isReceiptPending } from '@/lib/receipts.shared';

const analysisDataSchema = z.object({
  amount: z.string(),
  reference: z.string(),
  entity: z.string(),
  bank: z.string(),
  confirmation: z.string(),
});

interface DecisionBadgeProps {
  status: string | null;
  decisionSource: string | null;
  analysisStatus: string | null;
  confidence?: number | null;
}

export function ReceiptDecisionBadge({ status, decisionSource, analysisStatus, confidence }: DecisionBadgeProps) {
  let label = 'Pendente de revisão';
  let className = 'border-amber-500/30 bg-amber-500/15 text-amber-500';
  if (isReceiptApproved(status) && decisionSource === 'ai') {
    label = 'Aprovado por IA';
    className = 'border-emerald-500/30 bg-emerald-500/15 text-emerald-500';
  } else if (isReceiptApproved(status)) {
    label = decisionSource === 'manual' ? 'Aprovado manualmente' : 'Aprovado';
    className = 'border-emerald-500/30 bg-emerald-500/15 text-emerald-500';
  } else if (status === 'rejected' || status === 'rejeitado') {
    label = 'Rejeitado';
    className = 'border-red-500/30 bg-red-500/15 text-red-500';
  } else if (analysisStatus === 'processing') {
    label = 'Em análise';
  } else if (!isReceiptPending(status)) {
    label = status || 'Sem estado';
  }
  return (
    <Badge className={`${className} border`}>
      {decisionSource === 'ai' && <Sparkles className="mr-1 h-3 w-3" />}
      {label}{typeof confidence === 'number' && isReceiptApproved(status) ? ` · ${confidence}%` : ''}
    </Badge>
  );
}

interface AnalysisCardProps {
  status: string | null;
  analysisStatus: string | null;
  analysisReason: string | null;
  analysisConfidence: number | null;
  analysisData: unknown;
  decisionSource: string | null;
}

export function ReceiptAnalysisCard(props: AnalysisCardProps) {
  const parsed = analysisDataSchema.safeParse(props.analysisData);
  return (
    <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-medium"><Sparkles className="h-4 w-4 text-empire-gold" /> Análise do comprovativo</p>
        <ReceiptDecisionBadge {...props} confidence={props.analysisConfidence} />
      </div>
      {typeof props.analysisConfidence === 'number' && (
        <p className="text-sm text-muted-foreground">Confiança da IA: <strong className="text-foreground">{props.analysisConfidence}%</strong></p>
      )}
      <p className="whitespace-pre-wrap text-sm text-muted-foreground">{props.analysisReason || 'A aguardar análise ou revisão manual.'}</p>
      {parsed.success && (
        <div className="grid gap-2 border-t border-border/60 pt-3 text-sm sm:grid-cols-2">
          <p><span className="text-muted-foreground">Valor lido: </span>{parsed.data.amount || 'Não encontrado'}</p>
          <p><span className="text-muted-foreground">Referência: </span>{parsed.data.reference || 'Não encontrada'}</p>
          <p><span className="text-muted-foreground">Entidade: </span>{parsed.data.entity || 'Não encontrada'}</p>
          <p><span className="text-muted-foreground">Banco: </span>{parsed.data.bank || 'Não identificado'}</p>
          <p className="sm:col-span-2"><span className="text-muted-foreground">Confirmação: </span>{parsed.data.confirmation || 'Não encontrada'}</p>
        </div>
      )}
    </div>
  );
}

export function ReceiptFileLink({ receiptId, className = '' }: { receiptId: string; className?: string }) {
  const getLink = useServerFn(createReceiptFileLink);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const openFile = async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getLink({ data: { receiptId } });
      window.open(result.url, '_blank', 'noopener,noreferrer');
    } catch {
      setError('Não foi possível abrir o ficheiro.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={className}>
      <Button type="button" variant="outline" size="sm" onClick={openFile} disabled={loading}>
        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
        Ver comprovativo
        {!loading && <Eye className="ml-2 h-4 w-4" />}
      </Button>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
