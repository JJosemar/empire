import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAdminPrivacy } from "@/contexts/AdminPrivacyContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CreditCard, Search, User, Calendar, Download, Clock, CheckCircle, XCircle, Zap } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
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

interface TransactionWithDetails {
  id: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string;
  amount: number;
  status: string;
  method: string;
  source: string | null;
  created_at: string | null;
  checkout_id: string;
  checkout_name?: string;
  owner_name?: string;
}

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
}

interface Checkout {
  id: string;
  name: string;
  user_id: string;
}

const AdminTransactions = () => {
  const { maskText } = useAdminPrivacy();
  const [allTransactionsData, setAllTransactionsData] = useState<TransactionWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [checkouts, setCheckouts] = useState<Record<string, Checkout>>({});
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [displayCount, setDisplayCount] = useState(10);

  useEffect(() => {
    fetchTransactions();
  }, []);

  const fetchTransactions = async () => {
    try {
      // First fetch profiles and checkouts
      const [profilesResult, checkoutsResult] = await Promise.all([
        supabase.from('profiles').select('id, full_name, email'),
        supabase.from('checkouts').select('id, name, user_id')
      ]);

      const profilesMap: Record<string, Profile> = {};
      (profilesResult.data || []).forEach((p) => {
        profilesMap[p.id] = p;
      });
      setProfiles(profilesMap);

      const checkoutsMap: Record<string, Checkout> = {};
      (checkoutsResult.data || []).forEach((c) => {
        checkoutsMap[c.id] = c;
      });
      setCheckouts(checkoutsMap);

      // Fetch all transactions with pagination
      let allTransactions: any[] = [];
      let from = 0;
      const pageSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await supabase
          .from('transactions')
          .select('*')
          .order('created_at', { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) {
          console.error('Error fetching transactions:', error);
          break;
        }

        if (data && data.length > 0) {
          allTransactions = [...allTransactions, ...data];
          from += pageSize;
          hasMore = data.length === pageSize;
        } else {
          hasMore = false;
        }
      }

      // Fetch all receipts (approved transactions) with pagination
      let allReceipts: any[] = [];
      from = 0;
      hasMore = true;

      while (hasMore) {
        const { data, error } = await supabase
          .from('receipts')
          .select('*')
          .order('created_at', { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) {
          console.error('Error fetching receipts:', error);
          break;
        }

        if (data && data.length > 0) {
          allReceipts = [...allReceipts, ...data];
          from += pageSize;
          hasMore = data.length === pageSize;
        } else {
          hasMore = false;
        }
      }

      // Map transactions with checkout and owner info
      const enrichedTransactions = allTransactions.map(tx => {
        const checkout = checkoutsMap[tx.checkout_id];
        const owner = checkout ? profilesMap[checkout.user_id] : null;
        return {
          ...tx,
          checkout_name: checkout?.name || 'Checkout',
          owner_name: owner?.full_name || owner?.email || 'Desconhecido',
          source: tx.source || 'manual'
        };
      });

      // Map receipts as approved transactions
      const enrichedReceipts = allReceipts.map(receipt => {
        const checkout = checkoutsMap[receipt.checkout_id];
        const owner = checkout ? profilesMap[checkout.user_id] : null;
        return {
          id: receipt.id,
          customer_name: receipt.customer_name,
          customer_email: receipt.customer_email,
          customer_phone: receipt.customer_phone,
          amount: receipt.amount,
          status: receipt.status === 'validated' ? 'approved' : receipt.status,
          method: 'comprovativo',
          source: 'manual',
          created_at: receipt.created_at,
          checkout_id: receipt.checkout_id,
          checkout_name: checkout?.name || 'Checkout',
          owner_name: owner?.full_name || owner?.email || 'Desconhecido'
        };
      });

      // Combine and sort by date
      const allData = [...enrichedTransactions, ...enrichedReceipts].sort((a, b) => {
        const dateA = new Date(a.created_at || 0).getTime();
        const dateB = new Date(b.created_at || 0).getTime();
        return dateB - dateA;
      });

      setAllTransactionsData(allData);
    } catch (error) {
      console.error('Error fetching transactions:', error);
    } finally {
      setLoading(false);
    }
  };

  const isCompleted = (status: string) => status === 'completed' || status === 'approved' || status === 'validated';
  const isPending = (status: string) => status === 'pending' || status === 'aguardando';
  const isCancelled = (status: string) => status === 'cancelled' || status === 'canceled';
  const isFailed = (status: string) => status === 'failed' || status === 'rejected' || status === 'denied';
  
  const filteredTransactions = allTransactionsData.filter(tx => {
    const matchesSearch = 
      tx.customer_name.toLowerCase().includes(search.toLowerCase()) ||
      tx.customer_email?.toLowerCase().includes(search.toLowerCase()) ||
      tx.checkout_name?.toLowerCase().includes(search.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || 
      tx.status === statusFilter ||
      (statusFilter === 'completed' && isCompleted(tx.status)) ||
      (statusFilter === 'pending' && isPending(tx.status)) ||
      (statusFilter === 'cancelled' && isCancelled(tx.status)) ||
      (statusFilter === 'failed' && isFailed(tx.status));
    const matchesSource = sourceFilter === 'all' || tx.source === sourceFilter;
    
    return matchesSearch && matchesStatus && matchesSource;
  });

  // Apply display limit
  const displayedTransactions = filteredTransactions.slice(0, displayCount);
  const hasMoreToShow = filteredTransactions.length > displayCount;

  const handleShowMore = () => {
    setLoadingMore(true);
    setTimeout(() => {
      setDisplayCount(prev => prev + 10);
      setLoadingMore(false);
    }, 300);
  };

  // Reset display count when filters change
  useEffect(() => {
    setDisplayCount(10);
  }, [search, statusFilter, sourceFilter]);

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

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { className: string; icon: any; label: string }> = {
      completed: { className: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', icon: CheckCircle, label: 'Aprovada' },
      approved: { className: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', icon: CheckCircle, label: 'Aprovada' },
      validated: { className: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30', icon: CheckCircle, label: 'Aprovada' },
      pending: { className: 'bg-amber-500/20 text-amber-400 border-amber-500/30', icon: Clock, label: 'Pendente' },
      aguardando: { className: 'bg-amber-500/20 text-amber-400 border-amber-500/30', icon: Clock, label: 'Aguardando' },
      cancelled: { className: 'bg-red-500/20 text-red-400 border-red-500/30', icon: XCircle, label: 'Cancelada' },
      canceled: { className: 'bg-red-500/20 text-red-400 border-red-500/30', icon: XCircle, label: 'Cancelada' },
      failed: { className: 'bg-red-500/20 text-red-400 border-red-500/30', icon: XCircle, label: 'Falhou' },
      rejected: { className: 'bg-red-500/20 text-red-400 border-red-500/30', icon: XCircle, label: 'Rejeitada' },
      denied: { className: 'bg-red-500/20 text-red-400 border-red-500/30', icon: XCircle, label: 'Negada' },
    };
    const config = statusConfig[status] || statusConfig["pending"];
    const IconComponent = config.icon;
    return (
      <Badge className={`${config.className} border flex items-center gap-1`}>
        <IconComponent className="h-3 w-3" />
        {config.label}
      </Badge>
    );
  };

  const getSourceBadge = (source: string | null) => {
    if (source === 'autocheckout') {
      return (
        <Badge className="bg-empire-gold/20 text-empire-gold border border-empire-gold/30 flex items-center gap-1">
          <Zap className="h-3 w-3" />
          AutoCheckout
        </Badge>
      );
    }
    return <Badge className="bg-blue-500/20 text-blue-400 border border-blue-500/30">Manual</Badge>;
  };

  const exportToCSV = () => {
    const headers = ['Cliente', 'Email', 'Telefone', 'Checkout', 'Proprietário', 'Valor', 'Status', 'Origem', 'Data'];
    const rows = filteredTransactions.map(tx => [
      tx.customer_name,
      tx.customer_email || '',
      tx.customer_phone,
      tx.checkout_name || '',
      tx.owner_name || '',
      tx.amount,
      tx.status,
      tx.source || 'manual',
      tx.created_at || ''
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `transacoes_${new Date().toISOString().split('T')[0]}.csv`);
    link.click();
  };

  const stats = {
    total: allTransactionsData.length,
    completed: allTransactionsData.filter(tx => isCompleted(tx.status)).length,
    pending: allTransactionsData.filter(tx => isPending(tx.status)).length,
    cancelled: allTransactionsData.filter(tx => isCancelled(tx.status)).length,
    autoCheckout: allTransactionsData.filter(tx => tx.source === 'autocheckout').length,
    totalVolume: allTransactionsData.filter(tx => isCompleted(tx.status)).reduce((sum, tx) => sum + Number(tx.amount), 0)
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-empire-gold to-empire-gold-light flex items-center justify-center shadow-lg">
            <CreditCard className="h-6 w-6 text-empire-black" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Todas as Transações</h1>
            <p className="text-muted-foreground text-sm mt-1">Histórico completo de transações da plataforma</p>
          </div>
        </div>
        <Button onClick={exportToCSV} className="empire-button">
          <Download className="h-4 w-4 mr-2" />
          Exportar CSV
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40 bg-secondary border-border text-foreground">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent className="bg-card border-border">
            <SelectItem value="all">Todos Status</SelectItem>
            <SelectItem value="completed">Aprovadas</SelectItem>
            <SelectItem value="pending">Pendentes</SelectItem>
            <SelectItem value="cancelled">Canceladas</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sourceFilter} onValueChange={setSourceFilter}>
          <SelectTrigger className="w-40 bg-secondary border-border text-foreground">
            <SelectValue placeholder="Origem" />
          </SelectTrigger>
          <SelectContent className="bg-card border-border">
            <SelectItem value="all">Todas Origens</SelectItem>
            <SelectItem value="manual">Manual</SelectItem>
            <SelectItem value="autocheckout">AutoCheckout</SelectItem>
          </SelectContent>
        </Select>
        <div className="relative flex-1 min-w-60">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar transações..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 empire-input"
          />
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
            <p className="text-2xl font-bold text-emerald-400">{stats.completed}</p>
          </CardContent>
        </Card>
        <Card className="empire-card border-amber-500/30">
          <CardContent className="p-4">
            <p className="text-amber-400 text-sm">Pendentes</p>
            <p className="text-2xl font-bold text-amber-400">{stats.pending}</p>
          </CardContent>
        </Card>
        <Card className="empire-card border-red-500/30">
          <CardContent className="p-4">
            <p className="text-red-400 text-sm">Canceladas</p>
            <p className="text-2xl font-bold text-red-400">{stats.cancelled}</p>
          </CardContent>
        </Card>
        <Card className="empire-card border-empire-gold/30">
          <CardContent className="p-4">
            <p className="text-empire-gold text-sm">AutoCheckout</p>
            <p className="text-2xl font-bold text-empire-gold">{stats.autoCheckout}</p>
          </CardContent>
        </Card>
        <Card className="empire-card border-blue-500/30">
          <CardContent className="p-4">
            <p className="text-blue-400 text-sm">Volume</p>
            <p className="text-xl font-bold text-blue-400">{formatCurrency(stats.totalVolume)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Transactions Table */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-foreground">
            Mostrando {displayedTransactions.length} de {filteredTransactions.length} Transação(ões)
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
                    <TableHead className="text-muted-foreground">Origem</TableHead>
                    <TableHead className="text-muted-foreground">Data</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {displayedTransactions.map((tx) => (
                    <TableRow key={tx.id} className="border-border/50 hover:bg-secondary/50">
                      <TableCell>
                        <div>
                          <p className="text-foreground font-medium">{tx.customer_name}</p>
                          <p className="text-muted-foreground text-sm">{tx.customer_phone}</p>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {maskText(tx.checkout_name || '-')}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-border text-muted-foreground">
                          <User className="h-3 w-3 mr-1" />
                          {tx.owner_name || 'Desconhecido'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-empire-gold font-bold">
                        {formatCurrency(tx.amount)}
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(tx.status)}
                      </TableCell>
                      <TableCell>
                        {getSourceBadge(tx.source)}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatDate(tx.created_at)}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              
              {/* Show More Button */}
              {hasMoreToShow && (
                <div className="flex justify-center mt-6">
                  <Button 
                    onClick={handleShowMore} 
                    variant="outline" 
                    className="min-w-48"
                    disabled={loadingMore}
                  >
                    {loadingMore ? (
                      <>Carregando...</>
                    ) : (
                      <>Mostrar mais ({filteredTransactions.length - displayCount} restantes)</>
                    )}
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminTransactions;
export const Route = createFileRoute("/_authenticated/admin/transacoes")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Transacoes | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Transacoes | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminTransactions,
});
