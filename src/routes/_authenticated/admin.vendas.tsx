import { useServerFn } from "@tanstack/react-start";
import { reviewReceipt, reviewTransaction } from "@/lib/receipts.functions";
import { ReceiptAnalysisCard, ReceiptDecisionBadge, ReceiptFileLink } from "@/components/receipts/ReceiptReview";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAdminPrivacy } from "@/contexts/AdminPrivacyContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Receipt, Search, Check, X, Eye, Image, User, Clock, CheckCircle, XCircle, Ban } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ReceiptWithDetails {
  id: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string;
  amount: number;
  status: string | null;
  file_url: string | null;
  file_path: string | null;
  analysis_status: string | null;
  analysis_confidence: number | null;
  analysis_reason: string | null;
  analysis_data: unknown;
  decision_source: string | null;
  created_at: string | null;
  checkout_id: string;
  kind?: "transaction";
  checkouts: {
    name: string;
    user_id: string;
    profiles?: {
      full_name: string | null;
    };
  };
}

const AdminSales = () => {
  const { maskText } = useAdminPrivacy();
  const [receipts, setReceipts] = useState<ReceiptWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptWithDetails | null>(null);
  const { toast } = useToast();
  const reviewReceiptFn = useServerFn(reviewReceipt);
  const reviewTransactionFn = useServerFn(reviewTransaction);

  useEffect(() => {
    fetchReceipts();
  }, []);

  const fetchReceipts = async () => {
    try {
      const { data, error } = await supabase
        .from('receipts')
        .select(`
          id, customer_name, customer_email, customer_phone, amount, status, file_url, file_path, analysis_status, analysis_confidence, analysis_reason, analysis_data, decision_source, created_at, checkout_id,
          checkouts(name, user_id, profiles(full_name))
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Vendas pendentes sem comprovativo, para também poderem ser aprovadas ou rejeitadas.
      const { data: pendingTx, error: txError } = await supabase
        .from('transactions')
        .select(`
          id, customer_name, customer_email, customer_phone, amount, status, created_at, checkout_id,
          checkouts(name, user_id, profiles(full_name))
        `)
        .in('status', ['pending', 'aguardando'])
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(500);
      if (txError) console.error('Error fetching pending transactions:', txError);

      const receiptRows: any[] = data || [];
      const receiptKeys = new Set(receiptRows.map((r) => `${r.checkout_id}::${r.customer_phone}`));
      const txRows = (pendingTx || [])
        .filter((t: any) => !receiptKeys.has(`${t.checkout_id}::${t.customer_phone}`))
        .map((t: any) => ({
          ...t, kind: 'transaction', file_url: null, file_path: null, analysis_status: 'not_applicable',
          analysis_confidence: null, analysis_reason: null, analysis_data: null, decision_source: null,
        }));
      const merged = [...receiptRows, ...txRows].toSorted(
        (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime(),
      );
      setReceipts(merged);
    } catch (error) {
      console.error('Error fetching receipts:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateReceiptStatus = async (receiptId: string, decision: 'approved' | 'rejected') => {
    try {
      const sale = receipts.find((r) => r.id === receiptId);
      if (sale?.kind === 'transaction') {
        await reviewTransactionFn({ data: { transactionId: receiptId, decision, eventSourceUrl: window.location.href } });
      } else {
        await reviewReceiptFn({ data: { receiptId, decision, eventSourceUrl: window.location.href } });
      }

      toast({
        title: `Venda ${decision === 'approved' ? 'aprovada' : 'rejeitada'} com sucesso`
      });

      await fetchReceipts();
      setSelectedReceipt(null);
    } catch (error) {
      console.error('Error updating receipt:', error);
      toast({
        title: "Erro ao atualizar status",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive"
      });
    }
  };

  const filteredReceipts = receipts.filter(receipt => {
    const matchesSearch = 
      receipt.customer_name.toLowerCase().includes(search.toLowerCase()) ||
      receipt.customer_email?.toLowerCase().includes(search.toLowerCase()) ||
      receipt.checkouts?.name.toLowerCase().includes(search.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || 
      receipt.status === statusFilter ||
      (statusFilter === 'pending' && (receipt.status === 'pending' || receipt.status === 'aguardando')) ||
      (statusFilter === 'approved' && (receipt.status === 'approved' || receipt.status === 'validated' || receipt.status === 'validado')) ||
      (statusFilter === 'cancelled' && receipt.status === 'cancelled');
    
    return matchesSearch && matchesStatus;
  });

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-AO', {
      style: 'currency',
      currency: 'AOA',
      minimumFractionDigits: 0
    }).format(value);
  };

  const getStatusBadge = (status: string | null) => {
    const statusConfig: Record<string, { className: string; icon: any; label: string }> = {
      approved: { className: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', icon: CheckCircle, label: 'Aprovado' },
      validated: { className: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', icon: CheckCircle, label: 'Aprovado' },
      validado: { className: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', icon: CheckCircle, label: 'Aprovado' },
      pending: { className: 'bg-amber-500/20 text-amber-400 border-amber-500/30', icon: Clock, label: 'Pendente' },
      aguardando: { className: 'bg-amber-500/20 text-amber-400 border-amber-500/30', icon: Clock, label: 'Aguardando' },
      rejected: { className: 'bg-red-500/20 text-red-400 border-red-500/30', icon: XCircle, label: 'Rejeitado' },
      rejeitado: { className: 'bg-red-500/20 text-red-400 border-red-500/30', icon: XCircle, label: 'Rejeitado' },
      denied: { className: 'bg-red-500/20 text-red-400 border-red-500/30', icon: XCircle, label: 'Negado' },
      cancelled: { className: 'bg-orange-500/20 text-orange-400 border-orange-500/30', icon: Ban, label: 'Cancelado' },
    };
    const config = statusConfig[status || 'pending'] ?? { className: 'bg-amber-500/20 text-amber-400 border-amber-500/30', icon: Clock, label: 'Pendente' };
    const IconComponent = config.icon;
    return (
      <Badge className={`${config.className} border flex items-center gap-1`}>
        <IconComponent className="h-3 w-3" />
        {config.label}
      </Badge>
    );
  };

  const isApproved = (status: string | null) => status === 'approved' || status === 'validated' || status === 'validado';
  const isPending = (status: string | null) => status === 'pending' || status === 'aguardando';
  const isRejected = (status: string | null) => status === 'rejected' || status === 'denied' || status === 'rejeitado';
  const isCancelled = (status: string | null) => status === 'cancelled';
  
  const stats = {
    total: receipts.length,
    approved: receipts.filter(r => isApproved(r.status)).length,
    pending: receipts.filter(r => isPending(r.status)).length,
    rejected: receipts.filter(r => isRejected(r.status)).length,
    cancelled: receipts.filter(r => isCancelled(r.status)).length,
    revenue: receipts.filter(r => isApproved(r.status)).reduce((sum, r) => sum + Number(r.amount), 0)
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-empire-gold to-empire-gold-light flex items-center justify-center shadow-lg">
            <Receipt className="h-6 w-6 text-empire-black" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Todas as Vendas</h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie todas as vendas da plataforma</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40 bg-secondary border-border text-foreground">
              <SelectValue placeholder="Filtrar status" />
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="pending">Pendentes</SelectItem>
              <SelectItem value="approved">Aprovados</SelectItem>
              <SelectItem value="rejected">Rejeitados</SelectItem>
              <SelectItem value="cancelled">Cancelados</SelectItem>
            </SelectContent>
          </Select>
          <div className="relative w-full sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar vendas..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 empire-input"
            />
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        <Card className="empire-card">
          <CardContent className="p-4">
            <p className="text-muted-foreground text-sm">Total</p>
            <p className="text-2xl font-bold text-foreground">{stats.total}</p>
          </CardContent>
        </Card>
        <Card className="empire-card border-emerald-500/30">
          <CardContent className="p-4">
            <p className="text-emerald-400 text-sm">Aprovadas</p>
            <p className="text-2xl font-bold text-emerald-400">{stats.approved}</p>
          </CardContent>
        </Card>
        <Card className="empire-card border-amber-500/30">
          <CardContent className="p-4">
            <p className="text-amber-400 text-sm">Pendentes</p>
            <p className="text-2xl font-bold text-amber-400">{stats.pending}</p>
          </CardContent>
        </Card>
        <Card className="empire-card border-orange-500/30">
          <CardContent className="p-4">
            <p className="text-orange-400 text-sm">Canceladas</p>
            <p className="text-2xl font-bold text-orange-400">{stats.cancelled}</p>
          </CardContent>
        </Card>
        <Card className="empire-card border-red-500/30">
          <CardContent className="p-4">
            <p className="text-red-400 text-sm">Rejeitadas</p>
            <p className="text-2xl font-bold text-red-400">{stats.rejected}</p>
          </CardContent>
        </Card>
        <Card className="empire-card border-empire-gold/30">
          <CardContent className="p-4">
            <p className="text-empire-gold text-sm">Receita</p>
            <p className="text-xl font-bold text-empire-gold">{formatCurrency(stats.revenue)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Sales Table */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-foreground">
            {filteredReceipts.length} Venda(s)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full bg-muted" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border">
                    <TableHead className="text-muted-foreground">Cliente</TableHead>
                    <TableHead className="text-muted-foreground">Checkout</TableHead>
                    <TableHead className="text-muted-foreground">Proprietário</TableHead>
                    <TableHead className="text-muted-foreground">Valor</TableHead>
                    <TableHead className="text-muted-foreground">Status</TableHead>
                    <TableHead className="text-muted-foreground">Data</TableHead>
                    <TableHead className="text-muted-foreground text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReceipts.map((receipt) => (
                    <TableRow key={receipt.id} className="border-border/50 hover:bg-secondary/50">
                      <TableCell>
                        <div>
                          <p className="text-foreground font-medium">{receipt.customer_name}</p>
                          <p className="text-muted-foreground text-sm">{receipt.customer_phone}</p>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {maskText(receipt.checkouts?.name || '-')}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-border text-muted-foreground">
                          <User className="h-3 w-3 mr-1" />
                          {receipt.checkouts?.profiles?.full_name || 'Desconhecido'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-empire-gold font-bold">
                        {formatCurrency(receipt.amount)}
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(receipt.status)}
                        <div className="mt-1">
                          <ReceiptDecisionBadge status={receipt.status} decisionSource={receipt.decision_source} analysisStatus={receipt.analysis_status} confidence={receipt.analysis_confidence} />
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {formatDate(receipt.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedReceipt(receipt)}
                            className="text-muted-foreground hover:text-foreground hover:bg-muted/50"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {isPending(receipt.status) && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => updateReceiptStatus(receipt.id, 'approved')}
                                className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => updateReceiptStatus(receipt.id, 'rejected')}
                                className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Receipt Details Dialog */}
      <Dialog open={!!selectedReceipt} onOpenChange={() => setSelectedReceipt(null)}>
        <DialogContent className="bg-card border-border text-foreground max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-empire-gold" />
              Detalhes da Venda
            </DialogTitle>
          </DialogHeader>

          {selectedReceipt && (
            <div className="space-y-4 overflow-y-auto flex-1 pr-2 thin-scrollbar">
              {/* Customer Info */}
              <div className="grid grid-cols-2 gap-4 p-4 rounded-lg bg-secondary/50">
                <div>
                  <p className="text-muted-foreground text-sm">Cliente</p>
                  <p className="text-foreground font-medium">{selectedReceipt.customer_name}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Telefone</p>
                  <p className="text-foreground font-medium">{selectedReceipt.customer_phone}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Email</p>
                  <p className="text-foreground font-medium">{selectedReceipt.customer_email || '-'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Valor</p>
                  <p className="text-empire-gold font-bold text-xl">{formatCurrency(selectedReceipt.amount)}</p>
                </div>
              </div>

              {/* Checkout Info */}
              <div className="p-4 rounded-lg bg-secondary/50">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="text-muted-foreground text-sm">Checkout</p>
                    <p className="text-foreground font-medium">{maskText(selectedReceipt.checkouts?.name)}</p>
                    <p className="text-muted-foreground text-sm mt-1">
                      Proprietário: {selectedReceipt.checkouts?.profiles?.full_name || 'Desconhecido'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-muted-foreground text-sm">Status</p>
                    {getStatusBadge(selectedReceipt.status)}
                  </div>
                </div>
                <div className="mt-2">
                  <p className="text-muted-foreground text-sm">Data</p>
                  <p className="text-foreground">{formatDate(selectedReceipt.created_at)}</p>
                </div>
              </div>

              {/* Receipt Image */}
              <ReceiptAnalysisCard
                status={selectedReceipt.status}
                analysisStatus={selectedReceipt.analysis_status}
                analysisReason={selectedReceipt.analysis_reason}
                analysisConfidence={selectedReceipt.analysis_confidence}
                analysisData={selectedReceipt.analysis_data}
                decisionSource={selectedReceipt.decision_source}
              />

              {selectedReceipt.file_path ? (
                <ReceiptFileLink receiptId={selectedReceipt.id} className="w-full" />
              ) : (
                <div className="p-8 rounded-lg bg-secondary/50 border border-border text-center">
                  <Image className="h-12 w-12 text-muted-foreground mx-auto mb-2" />
                  <p className="text-muted-foreground">Nenhum comprovante anexado</p>
                </div>
              )}

              {/* Actions */}
              {isPending(selectedReceipt.status) && (
                <div className="flex gap-3">
                  <Button
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => updateReceiptStatus(selectedReceipt.id, 'approved')}
                  >
                    <Check className="h-4 w-4 mr-2" />
                    Aprovar
                  </Button>
                  <Button
                    variant="destructive"
                    className="flex-1"
                    onClick={() => updateReceiptStatus(selectedReceipt.id, 'rejected')}
                  >
                    <X className="h-4 w-4 mr-2" />
                    Rejeitar
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminSales;
export const Route = createFileRoute("/_authenticated/admin/vendas")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Vendas | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Vendas | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminSales,
});
