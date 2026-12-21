import { invokeEmpire } from "@/lib/empire-invoke";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAdminPrivacy } from "@/contexts/AdminPrivacyContext";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Users, Search, Crown, Shield, Eye, ShoppingCart, Receipt, RefreshCw, Mail, CheckCircle, Clock, XCircle, X, Link, Globe, Trash2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface UserProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  entity: string | null;
  reference: string | null;
  created_at: string | null;
  monthly_goal: number | null;
  is_approved: boolean | null;
  isAdmin?: boolean;
  checkoutsCount?: number;
  receiptsCount?: number;
}

interface CheckoutItem {
  id: string;
  name: string;
  user_id: string;
  price: number;
}

// Super admin protection via server-side RPC (no hardcoded email)

const AdminUsers = () => {
  const { maskText } = useAdminPrivacy();
  const { user: currentUser } = useAuthContext();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [userCheckouts, setUserCheckouts] = useState<any[]>([]);
  const [userReceipts, setUserReceipts] = useState<any[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [allCheckouts, setAllCheckouts] = useState<CheckoutItem[]>([]);
  const [checkoutStats, setCheckoutStats] = useState<Record<string, { revenue: number; sales: number; accesses: number }>>({});
  const [checkoutFilter, setCheckoutFilter] = useState<string>("all");
  const [userFilter, setUserFilter] = useState<string>("all");
  const [referrerData, setReferrerData] = useState<{ domain: string; count: number; urls: { url: string; count: number }[] }[]>([]);
  const [adminConfirmUser, setAdminConfirmUser] = useState<UserProfile | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchUsers();
    // Check if current user is super admin
    if (currentUser) {
      supabase.rpc('is_super_admin', { _user_id: currentUser.id })
        .then(({ data }) => setIsSuperAdmin(data === true));
    }
  }, [currentUser]);

  const fetchUsers = async () => {
    try {
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const [{ data: roles }, { data: checkouts }, { data: receipts }] = await Promise.all([
        supabase.from('user_roles').select('user_id, role'),
        supabase.from('checkouts').select('id, user_id, name, price'),
        supabase.from('receipts').select('checkout_id, checkouts(user_id)'),
      ]);

      setAllCheckouts((checkouts || []).map((c: any) => ({ id: c.id, name: c.name, user_id: c.user_id, price: Number(c.price) })));

      const usersWithDetails = (profiles || []).map(profile => {
        const isAdmin = roles?.some(r => r.user_id === profile.id && r.role === 'admin');
        const checkoutsCount = checkouts?.filter((c: any) => c.user_id === profile.id).length || 0;
        const receiptsCount = receipts?.filter((r: any) => r.checkouts?.user_id === profile.id).length || 0;

        return {
          ...profile,
          is_approved: profile.is_approved ?? false,
          isAdmin,
          checkoutsCount,
          receiptsCount
        };
      });

      setUsers(usersWithDetails);
    } catch (error) {
      console.error('Error fetching users:', error);
      toast({
        title: "Erro ao carregar usuários",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const viewUserDetails = async (user: UserProfile) => {
    setSelectedUser(user);
    setDetailsLoading(true);

    try {
      const [checkoutsResult, receiptsResult] = await Promise.all([
        supabase
          .from('checkouts')
          .select('id, name, price, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('receipts')
          .select('id, customer_name, amount, status, created_at, checkouts!inner(user_id, name)')
          .eq('checkouts.user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(20)
      ]);

      setUserCheckouts(checkoutsResult.data || []);
      setUserReceipts(receiptsResult.data || []);
    } catch (error) {
      console.error('Error fetching user details:', error);
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleAdminToggleClick = async (user: UserProfile) => {
    // Protect super admin via server-side check (V12 — no hardcoded email)
    if (user.isAdmin) {
      const { data: isSuperAdmin } = await supabase.rpc('is_super_admin', { _user_id: user.id });
      if (isSuperAdmin) {
        toast({
          title: "Ação bloqueada",
          description: "O administrador principal não pode ser removido.",
          variant: "destructive"
        });
        return;
      }
    }
    setAdminConfirmUser(user);
  };

  const toggleAdminRole = async () => {
    if (!adminConfirmUser) return;
    const userId = adminConfirmUser.id;
    const currentlyAdmin = adminConfirmUser.isAdmin || false;

    try {
      if (currentlyAdmin) {
        const { error } = await supabase
          .from('user_roles')
          .delete()
          .eq('user_id', userId)
          .eq('role', 'admin');

        if (error) throw error;
        toast({ title: "Role de admin removida" });
      } else {
        const { error } = await supabase
          .from('user_roles')
          .insert({ user_id: userId, role: 'admin' });

        if (error) throw error;
        toast({ title: "Role de admin adicionada" });
      }

      // Log the action
      if (currentUser) {
        await supabase.from('admin_audit_log').insert({
          actor_id: currentUser.id,
          target_user_id: userId,
          action: currentlyAdmin ? 'revoke_admin' : 'grant_admin',
        });
      }

      fetchUsers();
    } catch (error) {
      console.error('Error toggling admin role:', error);
      toast({
        title: "Erro ao alterar role",
        variant: "destructive"
      });
    } finally {
      setAdminConfirmUser(null);
    }
  };

  const syncUsers = async () => {
    setSyncing(true);
    try {
      const { data, error } = await invokeEmpire('sync-users');
      
      if (error) throw error;
      
      toast({
        title: "Sincronização concluída",
        description: `${data.synced} usuário(s) sincronizado(s)`
      });
      
      fetchUsers();
    } catch (error) {
      console.error('Error syncing users:', error);
      toast({
        title: "Erro ao sincronizar",
        variant: "destructive"
      });
    } finally {
      setSyncing(false);
    }
  };

  const toggleApproval = async (userId: string, currentlyApproved: boolean) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_approved: !currentlyApproved })
        .eq('id', userId);

      if (error) throw error;

      toast({
        title: currentlyApproved ? "Acesso revogado" : "Usuário aprovado",
        description: currentlyApproved 
          ? "O usuário não poderá mais acessar o aplicativo"
          : "O usuário agora pode acessar o aplicativo"
      });

      fetchUsers();
    } catch (error) {
      console.error('Error toggling approval:', error);
      toast({
        title: "Erro ao alterar aprovação",
        variant: "destructive"
      });
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteConfirmUser) return;
    setDeleting(true);
    try {
      const { data, error } = await invokeEmpire('delete-user', {
        body: { target_user_id: deleteConfirmUser.id }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast({
        title: "Utilizador eliminado",
        description: "Todos os dados foram removidos permanentemente."
      });

      fetchUsers();
    } catch (error: any) {
      console.error('Error deleting user:', error);
      toast({
        title: "Erro ao eliminar utilizador",
        description: error.message || "Tente novamente.",
        variant: "destructive"
      });
    } finally {
      setDeleting(false);
      setDeleteConfirmUser(null);
    }
  };

  // When checkout filter changes, auto-set user filter to that checkout's owner
  useEffect(() => {
    if (checkoutFilter !== "all") {
      const checkout = allCheckouts.find(c => c.id === checkoutFilter);
      if (checkout) setUserFilter(checkout.user_id);
    }
  }, [checkoutFilter, allCheckouts]);

  // Paginated fetch helper to bypass 1000-row limit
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

  // Fetch stats for checkouts when a user is filtered
  useEffect(() => {
    if (userFilter === "all") {
      setCheckoutStats({});
      return;
    }
    const userCheckoutIds = allCheckouts.filter(c => c.user_id === userFilter).map(c => c.id);
    if (userCheckoutIds.length === 0) return;

    const fetchStats = async () => {
      const [receipts, accesses] = await Promise.all([
        fetchAllRows<{ checkout_id: string; amount: number; status: string }>((from, to) =>
          supabase
            .from('receipts')
            .select('checkout_id, amount, status')
            .in('checkout_id', userCheckoutIds)
            .in('status', ['approved', 'validated', 'validado'])
            .range(from, to)
        ),
        fetchAllRows<{ checkout_id: string }>((from, to) =>
          supabase
            .from('checkout_accesses')
            .select('checkout_id')
            .in('checkout_id', userCheckoutIds)
            .range(from, to)
        ),
      ]);

      const stats: Record<string, { revenue: number; sales: number; accesses: number }> = {};
      userCheckoutIds.forEach(id => { stats[id] = { revenue: 0, sales: 0, accesses: 0 }; });
      receipts.forEach((r: any) => {
        if (stats[r.checkout_id]) {
          stats[r.checkout_id].revenue += Number(r.amount);
          stats[r.checkout_id].sales += 1;
        }
      });
      accesses.forEach((a: any) => {
        if (stats[a.checkout_id]) {
          stats[a.checkout_id].accesses += 1;
        }
      });
      setCheckoutStats(stats);
    };
    fetchStats();
  }, [userFilter, allCheckouts]);

  // Fetch referrer data when a specific checkout is selected
  useEffect(() => {
    if (checkoutFilter === "all") {
      setReferrerData([]);
      return;
    }
    const fetchReferrers = async () => {
      const accesses = await fetchAllRows<{ referrer: string | null }>((from, to) =>
        supabase
          .from('checkout_accesses')
          .select('referrer')
          .eq('checkout_id', checkoutFilter)
          .range(from, to)
      );

      const urlMap: Record<string, number> = {};
      accesses.forEach((a: any) => {
        const ref = a.referrer || 'Direto / Desconhecido';
        urlMap[ref] = (urlMap[ref] || 0) + 1;
      });

      const domainMap: Record<string, { count: number; urls: Record<string, number> }> = {};
      Object.entries(urlMap).forEach(([url, count]) => {
        let domain: string;
        try {
          domain = url.startsWith('http') ? new URL(url).hostname : url;
        } catch {
          domain = url;
        }
        if (!domainMap[domain]) domainMap[domain] = { count: 0, urls: {} };
        domainMap[domain].count += count;
        domainMap[domain].urls[url] = (domainMap[domain].urls[url] || 0) + count;
      });

      const sorted = Object.entries(domainMap)
        .map(([domain, data]) => ({
          domain,
          count: data.count,
          urls: Object.entries(data.urls)
            .map(([url, count]) => ({ url, count }))
            .sort((a, b) => b.count - a.count),
        }))
        .sort((a, b) => b.count - a.count);

      setReferrerData(sorted);
    };
    fetchReferrers();
  }, [checkoutFilter]);

  const handleUserFilterChange = (value: string) => {
    setUserFilter(value);
    if (value === "all") setCheckoutFilter("all");
  };

  const handleCheckoutFilterChange = (value: string) => {
    setCheckoutFilter(value);
    if (value === "all") setUserFilter("all");
  };

  const clearFilters = () => {
    setCheckoutFilter("all");
    setUserFilter("all");
    setSearch("");
    setStatusFilter("all");
  };

  const hasActiveFilter = checkoutFilter !== "all" || userFilter !== "all";

  const filteredUsers = users.filter(user => {
    const matchesSearch = 
      user.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      user.email?.toLowerCase().includes(search.toLowerCase()) ||
      user.entity?.toLowerCase().includes(search.toLowerCase());
    
    const matchesStatus = statusFilter === "all" || 
      (statusFilter === "pending" && !user.is_approved) ||
      (statusFilter === "approved" && user.is_approved);

    const matchesUser = userFilter === "all" || user.id === userFilter;

    return matchesSearch && matchesStatus && matchesUser;
  }).sort((a, b) => {
    // Sort by checkouts + sales descending (most active users first)
    const scoreA = (a.checkoutsCount || 0) + (a.receiptsCount || 0);
    const scoreB = (b.checkoutsCount || 0) + (b.receiptsCount || 0);
    return scoreB - scoreA;
  });

  const filteredCheckoutsForUser = userFilter !== "all" 
    ? allCheckouts.filter(c => c.user_id === userFilter)
    : [];

  const pendingCount = users.filter(u => !u.is_approved).length;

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

  const [topSellers, setTopSellers] = useState<{userId: string; name: string; email: string; revenue: number; sales: number; topCheckout: string}[]>([]);

  useEffect(() => {
    fetchTopSellers();
  }, []);

  const fetchTopSellers = async () => {
    try {
      const { data: receipts } = await supabase
        .from('receipts')
        .select('amount, status, checkout_id, checkouts!inner(user_id, name)')
        .in('status', ['approved', 'validated', 'validado']);

      if (!receipts) return;

      const userMap: Record<string, { revenue: number; sales: number; checkoutRevenue: Record<string, { name: string; revenue: number }> }> = {};

      receipts.forEach((r: any) => {
        const uid = r.checkouts?.user_id;
        const cName = r.checkouts?.name || 'Sem nome';
        const cId = r.checkout_id;
        if (!uid) return;
        if (!userMap[uid]) userMap[uid] = { revenue: 0, sales: 0, checkoutRevenue: {} };
        userMap[uid].revenue += Number(r.amount);
        userMap[uid].sales += 1;
        if (!userMap[uid].checkoutRevenue[cId]) userMap[uid].checkoutRevenue[cId] = { name: cName, revenue: 0 };
        userMap[uid].checkoutRevenue[cId].revenue += Number(r.amount);
      });

      const { data: profiles } = await supabase.from('profiles').select('id, full_name, email');
      const profileMap: Record<string, { name: string; email: string }> = {};
      (profiles || []).forEach(p => { profileMap[p.id] = { name: p.full_name || 'Sem nome', email: p.email || '-' }; });

      const sorted = Object.entries(userMap)
        .map(([userId, stats]) => {
          const topCheckout = Object.values(stats.checkoutRevenue).sort((a, b) => b.revenue - a.revenue)[0];
          return {
            userId,
            name: profileMap[userId]?.name || 'Sem nome',
            email: profileMap[userId]?.email || '-',
            revenue: stats.revenue,
            sales: stats.sales,
            topCheckout: topCheckout?.name || '-',
          };
        })
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);

      setTopSellers(sorted);
    } catch (error) {
      console.error('Error fetching top sellers:', error);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Sellers */}
      {topSellers.length > 0 && (
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Crown className="h-5 w-5 text-empire-gold" />
              Top Vendedores
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {topSellers.map((seller, idx) => (
                <div key={seller.userId} className="p-4 rounded-xl bg-secondary/50 border border-border hover:border-empire-gold/30 transition-colors relative overflow-hidden">
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`text-lg font-bold ${idx === 0 ? 'text-yellow-400' : idx === 1 ? 'text-gray-300' : idx === 2 ? 'text-amber-600' : 'text-muted-foreground'}`}>
                      #{idx + 1}
                    </span>
                    <p className="text-foreground font-semibold text-sm truncate">{seller.name}</p>
                  </div>
                  <p className="text-empire-gold font-bold text-lg">{formatCurrency(seller.revenue)}</p>
                  <p className="text-muted-foreground text-xs mt-1">{seller.sales} venda(s)</p>
                  <div className="mt-2 pt-2 border-t border-border/50">
                    <p className="text-muted-foreground text-xs">Top checkout:</p>
                    <p className="text-foreground text-xs font-medium truncate">{maskText(seller.topCheckout)}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-empire-gold to-empire-gold-light flex items-center justify-center shadow-lg">
            <Users className="h-6 w-6 text-empire-black" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Gestão de Usuários</h1>
            <p className="text-muted-foreground text-sm mt-1">Gerencie todos os usuários da plataforma</p>
          </div>
          {pendingCount > 0 && (
            <Badge className="bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Clock className="h-3 w-3 mr-1" />
              {pendingCount} pendente(s)
            </Badge>
          )}
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-wrap">
          <Select value={checkoutFilter} onValueChange={handleCheckoutFilterChange}>
            <SelectTrigger className="w-full sm:w-52 empire-input">
              <SelectValue placeholder="Filtrar por checkout" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os Checkouts</SelectItem>
              {allCheckouts.map(c => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={userFilter} onValueChange={handleUserFilterChange}>
            <SelectTrigger className="w-full sm:w-52 empire-input">
              <SelectValue placeholder="Filtrar por usuário" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os Usuários</SelectItem>
              {users.map(u => (
                <SelectItem key={u.id} value={u.id}>{u.full_name || u.email || u.id.slice(0, 8)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-40 empire-input">
              <SelectValue placeholder="Filtrar por status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="pending">Pendentes</SelectItem>
              <SelectItem value="approved">Aprovados</SelectItem>
            </SelectContent>
          </Select>
          {hasActiveFilter && (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4 mr-1" />
              Limpar
            </Button>
          )}
          <Button
            onClick={syncUsers}
            disabled={syncing}
            className="empire-button"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Sincronizando...' : 'Sincronizar'}
          </Button>
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar usuários..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 empire-input"
            />
          </div>
        </div>
      </div>

      {/* Users Table */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-foreground">
            {filteredUsers.length} Usuário(s) Encontrado(s)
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
                    <TableHead className="text-muted-foreground">Email</TableHead>
                    <TableHead className="text-muted-foreground">Entidade</TableHead>
                    <TableHead className="text-muted-foreground">Checkouts</TableHead>
                    <TableHead className="text-muted-foreground">Vendas</TableHead>
                    <TableHead className="text-muted-foreground">Criado em</TableHead>
                    <TableHead className="text-muted-foreground">Status</TableHead>
                    <TableHead className="text-muted-foreground">Role</TableHead>
                    <TableHead className="text-muted-foreground text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.map((user) => (
                    <TableRow key={user.id} className="border-border/50 hover:bg-secondary/50">
                      <TableCell className="text-foreground font-medium">
                        {user.full_name || 'Sem nome'}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5" />
                          <span className="truncate max-w-[180px]">{user.email || '-'}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {user.entity || '-'}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="bg-blue-500/20 text-blue-400">
                          <ShoppingCart className="h-3 w-3 mr-1" />
                          {user.checkoutsCount}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="bg-emerald-500/20 text-emerald-400">
                          <Receipt className="h-3 w-3 mr-1" />
                          {user.receiptsCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(user.created_at)}
                      </TableCell>
                      <TableCell>
                        {user.is_approved ? (
                          <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle className="h-3 w-3 mr-1" />
                            Aprovado
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            <Clock className="h-3 w-3 mr-1" />
                            Pendente
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {user.isAdmin ? (
                          <Badge className="bg-empire-gold/20 text-empire-gold border border-empire-gold/30">
                            <Crown className="h-3 w-3 mr-1" />
                            Admin
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-border text-muted-foreground">
                            <Shield className="h-3 w-3 mr-1" />
                            Usuário
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => viewUserDetails(user)}
                            className="text-muted-foreground hover:text-foreground hover:bg-muted/50"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleApproval(user.id, user.is_approved || false)}
                            className={user.is_approved 
                              ? "text-red-400 hover:text-red-300 hover:bg-red-500/10 text-xs"
                              : "text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 text-xs"
                            }
                          >
                            {user.is_approved ? (
                              <>
                                <XCircle className="h-3 w-3 mr-1" />
                                Revogar
                              </>
                            ) : (
                              <>
                                <CheckCircle className="h-3 w-3 mr-1" />
                                Aprovar
                              </>
                            )}
                          </Button>
                          {isSuperAdmin ? (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleAdminToggleClick(user)}
                                className="text-muted-foreground hover:text-foreground hover:bg-muted/50 text-xs"
                              >
                                {user.isAdmin ? 'Remover Admin' : 'Tornar Admin'}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleteConfirmUser(user)}
                                className="text-red-400 hover:text-red-300 hover:bg-red-500/10 text-xs"
                              >
                                <Trash2 className="h-3 w-3 mr-1" />
                                Eliminar
                              </Button>
                            </>
                          ) : (
                            <span className="text-muted-foreground text-xs italic px-2">
                              Só o admin principal gere roles
                            </span>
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

      {/* Checkouts do Usuário Filtrado */}
      {userFilter !== "all" && filteredCheckoutsForUser.length > 0 && (
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <ShoppingCart className="h-5 w-5 text-empire-gold" />
              Checkouts de {users.find(u => u.id === userFilter)?.full_name || 'Usuário'}
              <Badge variant="secondary" className="ml-2">{filteredCheckoutsForUser.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[...filteredCheckoutsForUser].sort((a, b) => ((checkoutStats[b.id]?.revenue || 0) - (checkoutStats[a.id]?.revenue || 0))).map(c => {
                const stats = checkoutStats[c.id] || { revenue: 0, sales: 0, accesses: 0 };
                const convRate = stats.accesses > 0 ? ((stats.sales / stats.accesses) * 100).toFixed(1) : '0.0';
                return (
                  <div
                    key={c.id}
                    onClick={() => handleCheckoutFilterChange(c.id)}
                    className={`p-4 rounded-xl border transition-colors cursor-pointer ${
                      checkoutFilter === c.id
                        ? 'bg-empire-gold/10 border-empire-gold/50'
                        : 'bg-secondary/50 border-border hover:border-empire-gold/30'
                    }`}
                  >
                    <p className="text-foreground font-semibold truncate">{maskText(c.name)}</p>
                    <p className="text-empire-gold font-bold mt-1">{formatCurrency(c.price)}</p>
                    <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-border/50">
                      <div>
                        <p className="text-muted-foreground text-xs">Faturamento</p>
                        <p className="text-emerald-400 font-bold text-sm">{formatCurrency(stats.revenue)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Vendas</p>
                        <p className="text-foreground font-semibold text-sm">{stats.sales}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Acessos</p>
                        <p className="text-foreground font-semibold text-sm">{stats.accesses}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs">Conversão</p>
                        <p className="text-foreground font-semibold text-sm">{convRate}%</p>
                      </div>
                    </div>
                    <p className="text-muted-foreground text-xs mt-2 truncate">ID: {c.id.slice(0, 8)}...</p>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Origens de Tráfego do Checkout Selecionado */}
      {checkoutFilter !== "all" && referrerData.length > 0 && (
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Globe className="h-5 w-5 text-empire-gold" />
              Origens de Tráfego — {maskText(allCheckouts.find(c => c.id === checkoutFilter)?.name || 'Checkout')}
              <Badge variant="secondary" className="ml-2">
                {referrerData.reduce((sum, d) => sum + d.count, 0)} visitas
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 max-h-[400px] overflow-y-auto">
              {referrerData.map((item) => {
                const maxCount = referrerData[0]?.count || 1;
                const pct = ((item.count / maxCount) * 100).toFixed(0);
                return (
                  <div key={item.domain} className="p-3 rounded-lg bg-secondary/50 border border-border">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Link className="h-3.5 w-3.5 text-empire-gold" />
                        <span className="text-foreground font-medium text-sm">{item.domain}</span>
                      </div>
                      <span className="text-muted-foreground text-sm font-semibold">{item.count} visitas</span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-1.5 mb-2">
                      <div
                        className="bg-empire-gold h-1.5 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    {item.urls.length > 1 && (
                      <div className="space-y-1 mt-2 pl-5">
                        {item.urls.slice(0, 5).map((u) => (
                          <div key={u.url} className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground truncate max-w-[80%]">{u.url}</span>
                            <span className="text-muted-foreground">{u.count}</span>
                          </div>
                        ))}
                        {item.urls.length > 5 && (
                          <p className="text-muted-foreground text-xs">+{item.urls.length - 5} mais...</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={!!selectedUser} onOpenChange={() => setSelectedUser(null)}>
        <DialogContent className="bg-card border-border text-foreground max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-empire-gold" />
              Detalhes do Usuário: {selectedUser?.full_name || 'Sem nome'}
            </DialogTitle>
          </DialogHeader>

          {detailsLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-32 w-full bg-muted" />
              <Skeleton className="h-32 w-full bg-muted" />
            </div>
          ) : (
            <div className="space-y-6">
              {/* User Info */}
              <div className="grid grid-cols-2 gap-4 p-4 rounded-lg bg-secondary/50">
                <div>
                  <p className="text-muted-foreground text-sm">Nome</p>
                  <p className="text-foreground font-medium">{selectedUser?.full_name || '-'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Email</p>
                  <p className="text-foreground font-medium">{selectedUser?.email || '-'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Entidade</p>
                  <p className="text-foreground font-medium">{selectedUser?.entity || '-'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Referência</p>
                  <p className="text-foreground font-medium">{selectedUser?.reference || '-'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-sm">Meta Mensal</p>
                  <p className="text-foreground font-medium">
                    {selectedUser?.monthly_goal ? formatCurrency(selectedUser.monthly_goal) : '-'}
                  </p>
                </div>
              </div>

              {/* Checkouts */}
              <div>
                <h3 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-empire-gold" />
                  Checkouts ({userCheckouts.length})
                </h3>
                {userCheckouts.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">Nenhum checkout encontrado</p>
                ) : (
                  <div className="space-y-2">
                    {userCheckouts.map((checkout) => (
                      <div key={checkout.id} className="p-3 rounded-lg bg-secondary/50 border border-border hover:border-empire-gold/30 transition-colors">
                        <div className="flex justify-between items-center">
                          <p className="text-foreground font-medium">{checkout.name}</p>
                          <p className="text-empire-gold font-bold">{formatCurrency(checkout.price)}</p>
                        </div>
                        <p className="text-muted-foreground text-sm">{formatDate(checkout.created_at)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Receipts */}
              <div>
                <h3 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-empire-gold" />
                  Vendas Recentes ({userReceipts.length})
                </h3>
                {userReceipts.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">Nenhuma venda encontrada</p>
                ) : (
                  <div className="space-y-2">
                    {userReceipts.map((receipt: any) => (
                      <div key={receipt.id} className="p-3 rounded-lg bg-secondary/50 border border-border hover:border-empire-gold/30 transition-colors">
                        <div className="flex justify-between items-center">
                          <div>
                            <p className="text-foreground font-medium">{receipt.customer_name}</p>
                            <p className="text-muted-foreground text-sm">{maskText(receipt.checkouts?.name)}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-empire-gold font-bold">{formatCurrency(receipt.amount)}</p>
                            <Badge
                              className={
                                receipt.status === 'approved' || receipt.status === 'validated' || receipt.status === 'validado'
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : receipt.status === 'pending' || receipt.status === 'aguardando'
                                  ? 'bg-amber-500/20 text-amber-400'
                                  : 'bg-red-500/20 text-red-400'
                              }
                            >
                              {receipt.status}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Admin Role Confirmation Dialog */}
      <AlertDialog open={!!adminConfirmUser} onOpenChange={(open) => !open && setAdminConfirmUser(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {adminConfirmUser?.isAdmin ? 'Remover Admin' : 'Conceder Admin'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja {adminConfirmUser?.isAdmin ? 'remover o acesso de administrador de' : 'conceder acesso de administrador a'}{' '}
              <strong>{adminConfirmUser?.full_name || adminConfirmUser?.email || 'este utilizador'}</strong>?
              {!adminConfirmUser?.isAdmin && ' Esta ação dará acesso total à área administrativa.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={toggleAdminRole}>
              {adminConfirmUser?.isAdmin ? 'Remover Admin' : 'Conceder Admin'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete User Confirmation Dialog */}
      <AlertDialog open={!!deleteConfirmUser} onOpenChange={(open) => !open && setDeleteConfirmUser(null)}>
        <AlertDialogContent className="border-red-500/30">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-red-400">
              ⚠️ Eliminar Utilizador Permanentemente
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>
                Tem a certeza absoluta que deseja eliminar permanentemente{' '}
                <strong className="text-foreground">{deleteConfirmUser?.full_name || deleteConfirmUser?.email || 'este utilizador'}</strong>?
              </p>
              <p className="text-red-400 font-semibold">
                Esta ação é IRREVERSÍVEL. Todos os dados serão apagados:
              </p>
              <ul className="list-disc list-inside text-sm space-y-1 text-muted-foreground">
                <li>Conta de autenticação</li>
                <li>Perfil e configurações</li>
                <li>Todos os checkouts e vendas</li>
                <li>Comprovativos e transações</li>
                <li>Integrações e webhooks</li>
                <li>Subscrições e notificações</li>
              </ul>
              <p className="text-sm">O utilizador não poderá mais aceder à plataforma.</p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleting ? 'Eliminando...' : 'Eliminar Permanentemente'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminUsers;
export const Route = createFileRoute("/_authenticated/admin/usuarios")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Usuarios | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Usuarios | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminUsers,
});
