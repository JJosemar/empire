import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAdminPrivacy } from "@/contexts/AdminPrivacyContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, ShoppingCart, Receipt, CreditCard, TrendingUp, Activity, Crown, Clock, CheckCircle, XCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

interface DashboardStats {
  totalUsers: number;
  totalCheckouts: number;
  totalReceipts: number;
  totalTransactions: number;
  totalRevenue: number;
  pendingReceipts: number;
}

const AdminDashboard = () => {
  const { maskText } = useAdminPrivacy();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);

  useEffect(() => {
    const fetchAllRows = async <T,>(buildQuery: (from: number, to: number) => any): Promise<T[]> => {
      const PAGE = 1000;
      const all: T[] = [];
      let from = 0;
      while (true) {
        const { data, error } = await buildQuery(from, from + PAGE - 1);
        if (error || !data || data.length === 0) break;
        all.push(...data);
        if (data.length < PAGE) break;
        from += PAGE;
      }
      return all;
    };

    const fetchStats = async () => {
      try {
        // Fetch counts and activity in parallel
        const [
          usersResult,
          checkoutsResult,
          receiptsResult,
          transactionsResult,
          pendingReceiptsResult,
          pendingTransactionsResult,
          activityResult
        ] = await Promise.all([
          supabase.from('profiles').select('id', { count: 'exact', head: true }),
          supabase.from('checkouts').select('id', { count: 'exact', head: true }),
          supabase.from('receipts').select('id', { count: 'exact', head: true }),
          supabase.from('transactions').select('id', { count: 'exact', head: true }),
          supabase.from('receipts').select('id', { count: 'exact', head: true }).in('status', ['pending', 'aguardando']),
          supabase.from('transactions').select('id', { count: 'exact', head: true }).in('status', ['pending', 'aguardando']),
          supabase.from('receipts')
            .select('id, customer_name, amount, status, created_at, checkouts(name)')
            .order('created_at', { ascending: false })
            .limit(10)
        ]);

        // Fetch ALL transaction + receipt amounts with pagination (matches AdminTransactions volume calc)
        const [allTransactions, allReceipts] = await Promise.all([
          fetchAllRows<{ amount: number; status: string }>(
            (from, to) => supabase.from('transactions').select('amount, status').range(from, to)
          ),
          fetchAllRows<{ amount: number; status: string }>(
            (from, to) => supabase.from('receipts').select('amount, status').range(from, to)
          )
        ]);

        const isCompleted = (status: string) => status === 'completed' || status === 'approved' || status === 'validated';
        const txRevenue = allTransactions.filter(tx => isCompleted(tx.status)).reduce((sum, tx) => sum + Number(tx.amount), 0);
        const rcRevenue = allReceipts.filter(r => isCompleted(r.status)).reduce((sum, r) => sum + Number(r.amount), 0);
        const totalRevenue = txRevenue + rcRevenue;

        setStats({
          totalUsers: usersResult.count || 0,
          totalCheckouts: checkoutsResult.count || 0,
          totalReceipts: receiptsResult.count || 0,
          totalTransactions: transactionsResult.count || 0,
          totalRevenue,
          pendingReceipts: (pendingReceiptsResult.count || 0) + (pendingTransactionsResult.count || 0)
        });

        setRecentActivity(activityResult.data || []);
      } catch (error) {
        console.error('Error fetching admin stats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-AO', {
      style: 'currency',
      currency: 'AOA',
      minimumFractionDigits: 0
    }).format(value);
  };

  const statCards = [
    { label: "Total Usuários", value: stats?.totalUsers, icon: Users, gradient: "from-empire-gold to-empire-gold-light" },
    { label: "Total Checkouts", value: stats?.totalCheckouts, icon: ShoppingCart, gradient: "from-emerald-500 to-emerald-400" },
    { label: "Total Vendas", value: stats?.totalReceipts, icon: Receipt, gradient: "from-blue-500 to-blue-400" },
    { label: "Total Transações", value: stats?.totalTransactions, icon: CreditCard, gradient: "from-violet-500 to-violet-400" },
    { label: "Receita Total", value: stats ? formatCurrency(stats.totalRevenue) : null, icon: TrendingUp, gradient: "from-empire-gold to-empire-gold-light", isText: true },
    { label: "Vendas Pendentes", value: stats?.pendingReceipts, icon: Clock, gradient: "from-amber-500 to-amber-400" },
  ];

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; icon: any; label: string }> = {
      approved: { variant: 'default', icon: CheckCircle, label: 'Aprovado' },
      validated: { variant: 'default', icon: CheckCircle, label: 'Aprovado' },
      validado: { variant: 'default', icon: CheckCircle, label: 'Aprovado' },
      pending: { variant: 'secondary', icon: Clock, label: 'Pendente' },
      aguardando: { variant: 'secondary', icon: Clock, label: 'Aguardando' },
      rejected: { variant: 'destructive', icon: XCircle, label: 'Rejeitado' },
      rejeitado: { variant: 'destructive', icon: XCircle, label: 'Rejeitado' },
      denied: { variant: 'destructive', icon: XCircle, label: 'Negado' },
    };
    const config = statusConfig[status] || { variant: 'outline' as const, icon: Activity, label: status };
    const IconComponent = config.icon;
    
    return (
      <Badge variant={config.variant} className="flex items-center gap-1 text-xs">
        <IconComponent className="w-3 h-3" />
        {config.label}
      </Badge>
    );
  };

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Agora mesmo';
    if (diffMins < 60) return `Há ${diffMins} min`;
    if (diffHours < 24) return `Há ${diffHours}h`;
    return `Há ${diffDays}d`;
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-empire-gold to-empire-gold-light flex items-center justify-center shadow-lg luxury-glow">
          <Crown className="h-6 w-6 text-empire-black" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Dashboard Administrativo</h1>
          <p className="text-muted-foreground text-sm sm:text-base mt-1">Visão geral da plataforma Empire Checkout</p>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {statCards.map((stat, index) => (
          <Card key={index} className="empire-card overflow-hidden group hover:border-empire-gold/50 transition-all duration-300">
            <CardContent className="p-4 sm:p-6">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <p className="text-muted-foreground text-xs sm:text-sm font-medium">{stat.label}</p>
                  {loading ? (
                    <Skeleton className="h-8 w-24 bg-muted" />
                  ) : (
                    <p className="text-2xl sm:text-3xl font-bold text-foreground">
                      {stat.isText ? stat.value : stat.value?.toLocaleString()}
                    </p>
                  )}
                </div>
                <div className={`h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-gradient-to-br ${stat.gradient} flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                  <stat.icon className="h-6 w-6 sm:h-7 sm:w-7 text-empire-black" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Recent Activity */}
      <Card className="empire-card">
        <CardHeader className="pb-4">
          <CardTitle className="text-foreground flex items-center gap-2 text-lg sm:text-xl">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-empire-gold to-empire-gold-light flex items-center justify-center">
              <Activity className="h-4 w-4 text-empire-black" />
            </div>
            Atividade Recente
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full bg-muted" />
              ))}
            </div>
          ) : recentActivity.length === 0 ? (
            <div className="text-center py-12">
              <Activity className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
              <p className="text-muted-foreground">Nenhuma atividade recente</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentActivity.map((activity: any) => (
                <div
                  key={activity.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl bg-secondary/50 border border-border hover:border-empire-gold/30 hover:bg-secondary transition-all duration-200 gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-foreground font-medium truncate">{activity.customer_name}</p>
                      <span className="text-xs text-muted-foreground">{formatTimeAgo(activity.created_at)}</span>
                    </div>
                    <p className="text-muted-foreground text-sm truncate">
                      {maskText(activity.checkouts?.name || 'Checkout desconhecido')}
                    </p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4">
                    <p className="text-foreground font-bold text-empire-gold">{formatCurrency(Number(activity.amount))}</p>
                    {getStatusBadge(activity.status)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminDashboard;
export const Route = createFileRoute("/_authenticated/admin/")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminDashboard,
});
