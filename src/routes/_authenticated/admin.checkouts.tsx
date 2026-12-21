import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAdminPrivacy } from "@/contexts/AdminPrivacyContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ShoppingCart, Search, ExternalLink, User, Calendar, Eye } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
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

interface CheckoutWithProfile {
  id: string;
  name: string;
  price: number;
  user_id: string;
  created_at: string | null;
  url_slug: string | null;
  payment_method: string | null;
  profiles?: {
    full_name: string | null;
  };
}

const AdminCheckouts = () => {
  const { maskText } = useAdminPrivacy();
  const [checkouts, setCheckouts] = useState<CheckoutWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCheckout, setSelectedCheckout] = useState<any>(null);
  const [checkoutDetails, setCheckoutDetails] = useState<any>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  useEffect(() => {
    fetchCheckouts();
  }, []);

  const fetchCheckouts = async () => {
    try {
      const { data, error } = await supabase
        .from('checkouts')
        .select(`
          id, name, price, user_id, created_at, url_slug, payment_method,
          profiles(full_name)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setCheckouts(data || []);
    } catch (error) {
      console.error('Error fetching checkouts:', error);
    } finally {
      setLoading(false);
    }
  };

  const viewCheckoutDetails = async (checkout: CheckoutWithProfile) => {
    setSelectedCheckout(checkout);
    setDetailsLoading(true);

    try {
      const [
        fullCheckoutResult,
        orderbumpsResult,
        offersResult,
        receiptsResult,
        transactionsResult
      ] = await Promise.all([
        supabase.from('checkouts').select('*').eq('id', checkout.id).single(),
        supabase.from('orderbumps').select('*').eq('checkout_id', checkout.id),
        supabase.from('offers').select('*').eq('checkout_id', checkout.id),
        supabase.from('receipts').select('id, status, amount').eq('checkout_id', checkout.id),
        supabase.from('transactions').select('id, status, amount').eq('checkout_id', checkout.id)
      ]);

      const isApprovedReceipt = (status: string | null) => 
        status === 'approved' || status === 'validated' || status === 'validado' || status === 'paid';
      const isPendingReceipt = (status: string | null) => 
        status === 'pending' || status === 'aguardando';

      const isApprovedTransaction = (status: string | null) => 
        status === 'completed' || status === 'approved' || status === 'paid';
      const isPendingTransaction = (status: string | null) => 
        status === 'pending' || status === 'aguardando';

      const receipts = receiptsResult.data || [];
      const transactions = transactionsResult.data || [];

      // Calculate stats from both tables
      const receiptsApproved = receipts.filter(r => isApprovedReceipt(r.status)).length;
      const receiptsPending = receipts.filter(r => isPendingReceipt(r.status)).length;
      const receiptsRevenue = receipts.filter(r => isApprovedReceipt(r.status)).reduce((sum, r) => sum + Number(r.amount), 0);

      const transactionsApproved = transactions.filter(t => isApprovedTransaction(t.status)).length;
      const transactionsPending = transactions.filter(t => isPendingTransaction(t.status)).length;
      const transactionsRevenue = transactions.filter(t => isApprovedTransaction(t.status)).reduce((sum, t) => sum + Number(t.amount), 0);

      setCheckoutDetails({
        ...fullCheckoutResult.data,
        orderbumps: orderbumpsResult.data || [],
        offers: offersResult.data || [],
        receiptsStats: {
          total: receipts.length + transactions.length,
          approved: receiptsApproved + transactionsApproved,
          pending: receiptsPending + transactionsPending,
          revenue: receiptsRevenue + transactionsRevenue
        }
      });
    } catch (error) {
      console.error('Error fetching checkout details:', error);
    } finally {
      setDetailsLoading(false);
    }
  };

  const filteredCheckouts = checkouts.filter(checkout =>
    checkout.name.toLowerCase().includes(search.toLowerCase()) ||
    checkout.profiles?.full_name?.toLowerCase().includes(search.toLowerCase())
  );

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('pt-BR');
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-AO', {
      style: 'currency',
      currency: 'AOA',
      minimumFractionDigits: 0
    }).format(value);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-empire-gold to-empire-gold-light flex items-center justify-center shadow-lg">
            <ShoppingCart className="h-6 w-6 text-empire-black" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Todos os Checkouts</h1>
            <p className="text-muted-foreground text-sm mt-1">Visualize e gerencie todos os checkouts da plataforma</p>
          </div>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar checkouts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 empire-input"
          />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="empire-card">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-empire-gold to-empire-gold-light flex items-center justify-center shadow-lg">
              <ShoppingCart className="h-6 w-6 text-empire-black" />
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Total Checkouts</p>
              <p className="text-2xl font-bold text-foreground">{checkouts.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Checkouts Table */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-foreground">
            {filteredCheckouts.length} Checkout(s)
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
                    <TableHead className="text-muted-foreground">Nome</TableHead>
                    <TableHead className="text-muted-foreground">Proprietário</TableHead>
                    <TableHead className="text-muted-foreground">Preço</TableHead>
                    <TableHead className="text-muted-foreground">Método</TableHead>
                    <TableHead className="text-muted-foreground">Criado em</TableHead>
                    <TableHead className="text-muted-foreground text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCheckouts.map((checkout) => (
                    <TableRow key={checkout.id} className="border-border/50 hover:bg-secondary/50">
                      <TableCell className="text-foreground font-medium">
                        {maskText(checkout.name)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-border text-muted-foreground">
                          <User className="h-3 w-3 mr-1" />
                          {checkout.profiles?.full_name || 'Desconhecido'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-empire-gold font-bold">
                        {formatCurrency(checkout.price)}
                      </TableCell>
                      <TableCell>
                        <Badge className="bg-secondary text-muted-foreground">
                          {checkout.payment_method || 'express'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatDate(checkout.created_at)}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => viewCheckoutDetails(checkout)}
                            className="text-muted-foreground hover:text-foreground hover:bg-muted/50"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {checkout.url_slug && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => window.open(`/checkout/${checkout.url_slug}`, '_blank')}
                              className="text-muted-foreground hover:text-foreground hover:bg-muted/50"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Button>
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

      {/* Checkout Details Dialog */}
      <Dialog open={!!selectedCheckout} onOpenChange={() => setSelectedCheckout(null)}>
        <DialogContent className="bg-card border-border text-foreground max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5 text-empire-gold" />
              {maskText(selectedCheckout?.name)}
            </DialogTitle>
          </DialogHeader>

          {detailsLoading ? (
            <Skeleton className="h-64 w-full bg-muted" />
          ) : checkoutDetails && (
            <div className="space-y-6">
              {/* Stats */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-lg bg-secondary/50 border border-border">
                  <p className="text-muted-foreground text-sm">Vendas</p>
                  <p className="text-2xl font-bold text-foreground">{checkoutDetails.receiptsStats.total}</p>
                </div>
                <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                  <p className="text-emerald-400 text-sm">Aprovadas</p>
                  <p className="text-2xl font-bold text-emerald-400">{checkoutDetails.receiptsStats.approved}</p>
                </div>
                <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30">
                  <p className="text-amber-400 text-sm">Pendentes</p>
                  <p className="text-2xl font-bold text-amber-400">{checkoutDetails.receiptsStats.pending}</p>
                </div>
                <div className="p-4 rounded-lg bg-empire-gold/10 border border-empire-gold/30">
                  <p className="text-empire-gold text-sm">Receita</p>
                  <p className="text-xl font-bold text-empire-gold">{formatCurrency(checkoutDetails.receiptsStats.revenue)}</p>
                </div>
              </div>

              {/* Config */}
              <div className="grid grid-cols-2 gap-4 p-4 rounded-lg bg-secondary/50">
                <div>
                  <p className="text-muted-foreground text-sm">Preço</p>
                  <p className="text-foreground font-medium">{formatCurrency(checkoutDetails.price)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Método</p>
                  <p className="text-foreground font-medium">{checkoutDetails.payment_method || 'express'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Entidade</p>
                  <p className="text-foreground font-medium">{checkoutDetails.payment_entity || '-'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Referência</p>
                  <p className="text-foreground font-medium">{checkoutDetails.payment_reference || '-'}</p>
                </div>
              </div>

              {/* OrderBumps */}
              {checkoutDetails.orderbumps.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold text-foreground mb-3">OrderBumps ({checkoutDetails.orderbumps.length})</h3>
                  <div className="space-y-2">
                    {checkoutDetails.orderbumps.map((ob: any) => (
                      <div key={ob.id} className="p-3 rounded-lg bg-secondary/50 border border-border hover:border-empire-gold/30 transition-colors">
                        <div className="flex justify-between items-center">
                          <span className="text-foreground">{ob.name}</span>
                          <span className="text-empire-gold font-bold">{formatCurrency(ob.value)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Offers */}
              {checkoutDetails.offers.length > 0 && (
                <div>
                  <h3 className="text-lg font-semibold text-foreground mb-3">Ofertas ({checkoutDetails.offers.length})</h3>
                  <div className="space-y-2">
                    {checkoutDetails.offers.map((offer: any) => (
                      <div key={offer.id} className="p-3 rounded-lg bg-secondary/50 border border-border hover:border-empire-gold/30 transition-colors">
                        <div className="flex justify-between items-center">
                          <span className="text-foreground">{offer.name}</span>
                          <span className="text-empire-gold font-bold">{formatCurrency(offer.price)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminCheckouts;
export const Route = createFileRoute("/_authenticated/admin/checkouts")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Checkouts | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Checkouts | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminCheckouts,
});
