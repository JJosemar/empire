import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useAdminPrivacy } from "@/contexts/AdminPrivacyContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Wallet,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  Search,
  ArrowDownCircle,
  Ban,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/components/ui/use-toast";
import { format } from "date-fns";
import { pt } from "date-fns/locale";

interface WithdrawalWithUser {
  id: string;
  amount: number;
  status: string;
  method: string;
  admin_notes: string | null;
  created_at: string;
  processed_at: string | null;
  user_id: string;
  user_name: string | null;
  user_email: string | null;
}

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: React.ElementType }> = {
  pending: { label: "Pendente", variant: "outline", icon: Clock },
  processing: { label: "Processando", variant: "secondary", icon: Loader2 },
  completed: { label: "Concluído", variant: "default", icon: CheckCircle2 },
  rejected: { label: "Rejeitado", variant: "destructive", icon: XCircle },
};

const AdminWithdrawals = () => {
  const { maskText } = useAdminPrivacy();
  const { toast } = useToast();
  const [withdrawals, setWithdrawals] = useState<WithdrawalWithUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [actionDialog, setActionDialog] = useState<{ withdrawal: WithdrawalWithUser; action: "approve" | "reject" } | null>(null);
  const [adminNotes, setAdminNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Summary stats
  const totalPending = withdrawals.filter(w => w.status === "pending").reduce((s, w) => s + Number(w.amount), 0);
  const pendingCount = withdrawals.filter(w => w.status === "pending").length;
  const totalApproved = withdrawals.filter(w => w.status === "completed").reduce((s, w) => s + Number(w.amount), 0);
  const totalRejected = withdrawals.filter(w => w.status === "rejected").length;

  useEffect(() => {
    loadWithdrawals();
  }, []);

  const loadWithdrawals = async () => {
    setLoading(true);
    try {
      const { data: wds, error } = await supabase
        .from("withdrawals")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Fetch user profiles for each unique user_id
      const userIds = [...new Set((wds || []).map(w => w.user_id))];
      let profilesMap: Record<string, { full_name: string | null; email: string | null }> = {};

      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", userIds);

        (profiles || []).forEach(p => {
          profilesMap[p.id] = { full_name: p.full_name, email: p.email };
        });
      }

      const enriched: WithdrawalWithUser[] = (wds || []).map(w => ({
        ...w,
        user_name: profilesMap[w.user_id]?.full_name || null,
        user_email: profilesMap[w.user_id]?.email || null,
      }));

      setWithdrawals(enriched);
    } catch (error: any) {
      console.error("Erro ao carregar saques:", error.message);
      toast({ title: "Erro ao carregar saques", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async () => {
    if (!actionDialog) return;
    setSubmitting(true);

    const { withdrawal, action } = actionDialog;
    const newStatus = action === "approve" ? "completed" : "rejected";

    try {
      const { error } = await supabase
        .from("withdrawals")
        .update({
          status: newStatus,
          admin_notes: adminNotes || null,
          processed_at: new Date().toISOString(),
        })
        .eq("id", withdrawal.id);

      if (error) throw error;

      toast({
        title: action === "approve" ? "Saque aprovado" : "Saque rejeitado",
        description: `Saque de ${formatCurrency(withdrawal.amount)} ${action === "approve" ? "aprovado" : "rejeitado"} com sucesso.`,
      });

      setActionDialog(null);
      setAdminNotes("");
      loadWithdrawals();
    } catch (error: any) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const formatCurrency = (value: number) => `${value.toLocaleString("pt-AO")} Kz`;

  const filtered = withdrawals.filter(w => {
    const matchesStatus = statusFilter === "all" || w.status === statusFilter;
    const matchesSearch = !search || 
      (w.user_name?.toLowerCase().includes(search.toLowerCase())) ||
      (w.user_email?.toLowerCase().includes(search.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Gestão de Saques</h1>
        <p className="text-muted-foreground text-sm">Aprove ou rejeite pedidos de saque dos utilizadores</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-yellow-500/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="w-4 h-4 text-yellow-500" />
              Pendentes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{formatCurrency(totalPending)}</p>
            <p className="text-xs text-muted-foreground mt-1">{pendingCount} pedidos aguardando</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-green-500" />
              Total Aprovado
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{formatCurrency(totalApproved)}</p>
            <p className="text-xs text-muted-foreground mt-1">Saques concluídos</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <XCircle className="w-4 h-4 text-destructive" />
              Rejeitados
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{totalRejected}</p>
            <p className="text-xs text-muted-foreground mt-1">Pedidos rejeitados</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Wallet className="w-4 h-4 text-primary" />
              Total Pedidos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{withdrawals.length}</p>
            <p className="text-xs text-muted-foreground mt-1">Todos os pedidos</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Pesquisar por nome ou email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Filtrar status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="pending">Pendentes</SelectItem>
                <SelectItem value="processing">Processando</SelectItem>
                <SelectItem value="completed">Concluídos</SelectItem>
                <SelectItem value="rejected">Rejeitados</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Withdrawals Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Pedidos de Saque</CardTitle>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Wallet className="w-10 h-10 mx-auto mb-3 opacity-50" />
              <p>Nenhum pedido de saque encontrado</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Utilizador</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Processado em</TableHead>
                    <TableHead>Notas</TableHead>
                    <TableHead className="text-right">Acções</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((w) => {
                    const config = statusConfig[w.status] || statusConfig["pending"];
                    const StatusIcon = config.icon;
                    return (
                      <TableRow key={w.id}>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium text-foreground">{w.user_name || "Sem nome"}</span>
                            <span className="text-xs text-muted-foreground">{w.user_email || "—"}</span>
                          </div>
                        </TableCell>
                        <TableCell className="font-bold text-foreground">{formatCurrency(w.amount)}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {format(new Date(w.created_at), "dd/MM/yyyy HH:mm", { locale: pt })}
                        </TableCell>
                        <TableCell>
                          <Badge variant={config.variant} className="gap-1">
                            <StatusIcon className="w-3 h-3" />
                            {config.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {w.processed_at
                            ? format(new Date(w.processed_at), "dd/MM/yyyy HH:mm", { locale: pt })
                            : "—"}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground max-w-[150px] truncate">
                          {w.admin_notes || "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          {w.status === "pending" ? (
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                size="sm"
                                variant="default"
                                onClick={() => { setActionDialog({ withdrawal: w, action: "approve" }); setAdminNotes(""); }}
                              >
                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                Aprovar
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => { setActionDialog({ withdrawal: w, action: "reject" }); setAdminNotes(""); }}
                              >
                                <Ban className="w-3 h-3 mr-1" />
                                Rejeitar
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Action Dialog */}
      <Dialog open={!!actionDialog} onOpenChange={(open) => { if (!open) setActionDialog(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionDialog?.action === "approve" ? "Aprovar Saque" : "Rejeitar Saque"}
            </DialogTitle>
            <DialogDescription>
              {actionDialog && (
                <>
                  <strong>{actionDialog.withdrawal.user_name || "Utilizador"}</strong> solicitou{" "}
                  <strong>{formatCurrency(actionDialog.withdrawal.amount)}</strong>
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">Notas do Admin (opcional)</label>
              <Textarea
                placeholder={
                  actionDialog?.action === "approve"
                    ? "Ex: Transferido via TPA..."
                    : "Ex: Saldo insuficiente, dados incorrectos..."
                }
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionDialog(null)}>
              Cancelar
            </Button>
            <Button
              variant={actionDialog?.action === "approve" ? "default" : "destructive"}
              onClick={handleAction}
              disabled={submitting}
            >
              {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {actionDialog?.action === "approve" ? "Confirmar Aprovação" : "Confirmar Rejeição"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminWithdrawals;

export const Route = createFileRoute("/_authenticated/admin/saques")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Saques | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Saques | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminWithdrawals,
});
