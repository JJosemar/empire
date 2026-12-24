import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { 
  Crown, Search, Filter, MoreHorizontal, Eye, Check, X, 
  Plus, Edit, Trash2, Loader2, Users, CreditCard, Clock,
  UserCheck, UserX, Shield
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Table, TableBody, TableCell, TableHead, 
  TableHeader, TableRow 
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";

interface SubscriptionPlan {
  id: string;
  name: string;
  description: string | null;
  price: number;
  duration_days: number;
  features: string[];
  active: boolean;
  payment_entity: string | null;
  payment_reference: string | null;
  created_at: string;
}

interface UserSubscription {
  id: string;
  user_id: string;
  plan_id: string | null;
  status: string;
  starts_at: string | null;
  expires_at: string | null;
  payment_proof_url: string | null;
  admin_notes: string | null;
  created_at: string;
  plan?: SubscriptionPlan;
  user_email?: string;
  user_name?: string;
}

interface PlatformUser {
  id: string;
  email: string | null;
  full_name: string | null;
  is_approved: boolean;
  created_at: string;
  hasActivePlan: boolean;
  isAdmin: boolean;
  subscription?: UserSubscription;
  daysRemaining: number | null;
}

const AdminSubscriptions = () => {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subscriptions, setSubscriptions] = useState<UserSubscription[]>([]);
  const [allUsers, setAllUsers] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(true);
  const initialLoadRef = useRef(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [userSearchTerm, setUserSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [userPlanFilter, setUserPlanFilter] = useState<string>("all");
  const { toast } = useToast();

  // Plan form state
  const [planDialogOpen, setPlanDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [planForm, setPlanForm] = useState({
    name: "",
    description: "",
    price: "",
    duration_days: "30",
    features: "",
    payment_entity: "",
    payment_reference: "",
  });

  // Subscription action states
  const [selectedSubscription, setSelectedSubscription] = useState<UserSubscription | null>(null);
  const [actionDialogOpen, setActionDialogOpen] = useState(false);
  const [adminNotes, setAdminNotes] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  // Manual subscription dialog
  const [manualSubDialogOpen, setManualSubDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<PlatformUser | null>(null);
  const [manualDays, setManualDays] = useState("30");

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      if (initialLoadRef.current) setLoading(true);

      // Load plans
      const { data: plansData, error: plansError } = await supabase
        .from('subscription_plans')
        .select('*')
        .order('created_at', { ascending: false });

      if (plansError) throw plansError;
      
      const parsedPlans = (plansData || []).map(plan => ({
        ...plan,
        features: Array.isArray(plan.features) ? plan.features : []
      })) as SubscriptionPlan[];
      
      setPlans(parsedPlans);

      // Load subscriptions with user info
      const { data: subsData, error: subsError } = await supabase
        .from('user_subscriptions')
        .select('*')
        .order('created_at', { ascending: false });

      if (subsError) throw subsError;

      // Load ALL profiles (users)
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, email, full_name, is_approved, created_at')
        .order('created_at', { ascending: false });

      if (profilesError) throw profilesError;

      // Load admin roles
      const { data: adminRoles } = await supabase
        .from('user_roles')
        .select('user_id')
        .eq('role', 'admin');

      const adminUserIds = new Set(adminRoles?.map(r => r.user_id) || []);

      // Create user profiles map
      let userProfiles: Record<string, { email: string; full_name: string }> = {};
      profiles?.forEach(p => {
        userProfiles[p.id] = { email: p.email || '', full_name: p.full_name || '' };
      });

      // Enrich subscriptions
      const enrichedSubs = (subsData || []).map(sub => ({
        ...sub,
        plan: parsedPlans.find(p => p.id === sub.plan_id),
        user_email: userProfiles[sub.user_id]?.email,
        user_name: userProfiles[sub.user_id]?.full_name,
      })) as UserSubscription[];

      setSubscriptions(enrichedSubs);

      // Create all users list with subscription status
      const usersWithSubs = (profiles || []).map(profile => {
        const userSub = enrichedSubs.find(s => s.user_id === profile.id);
        const isAdmin = adminUserIds.has(profile.id);
        
        let hasActivePlan = false;
        let daysRemaining: number | null = null;

        if (isAdmin) {
          hasActivePlan = true; // Admins always have access
        } else if (userSub) {
          hasActivePlan = userSub.status === 'active' && 
            userSub.expires_at !== null && 
            new Date(userSub.expires_at) > new Date();
          
          if (hasActivePlan && userSub.expires_at) {
            const now = new Date();
            const expiry = new Date(userSub.expires_at);
            daysRemaining = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          }
        }

        return {
          id: profile.id,
          email: profile.email,
          full_name: profile.full_name,
          is_approved: profile.is_approved ?? false,
          created_at: profile.created_at,
          hasActivePlan,
          isAdmin,
          subscription: userSub,
          daysRemaining,
        } as PlatformUser;
      });

      setAllUsers(usersWithSubs);

    } catch (error: any) {
      console.error('Error loading data:', error);
      toast({
        title: "Erro ao carregar dados",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      initialLoadRef.current = false;
    }
  };

  // Plan CRUD
  const handleSavePlan = async () => {
    try {
      setActionLoading(true);

      const planData = {
        name: planForm.name,
        description: planForm.description || null,
        price: parseFloat(planForm.price),
        duration_days: parseInt(planForm.duration_days),
        features: planForm.features.split('\n').filter(f => f.trim()),
        payment_entity: planForm.payment_entity || null,
        payment_reference: planForm.payment_reference || null,
        active: true,
      };

      if (editingPlan) {
        const { error } = await supabase
          .from('subscription_plans')
          .update(planData)
          .eq('id', editingPlan.id);
        if (error) throw error;
        toast({ title: "Plano atualizado com sucesso" });
      } else {
        const { error } = await supabase
          .from('subscription_plans')
          .insert(planData);
        if (error) throw error;
        toast({ title: "Plano criado com sucesso" });
      }

      setPlanDialogOpen(false);
      setEditingPlan(null);
      resetPlanForm();
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao guardar plano",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    if (!confirm('Tem certeza que deseja eliminar este plano?')) return;
    
    try {
      const { error } = await supabase
        .from('subscription_plans')
        .delete()
        .eq('id', planId);
      if (error) throw error;
      toast({ title: "Plano eliminado" });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao eliminar plano",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleTogglePlanActive = async (plan: SubscriptionPlan) => {
    try {
      const { error } = await supabase
        .from('subscription_plans')
        .update({ active: !plan.active })
        .eq('id', plan.id);
      if (error) throw error;
      toast({ title: plan.active ? "Plano desativado" : "Plano ativado" });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao atualizar plano",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const resetPlanForm = () => {
    setPlanForm({
      name: "",
      description: "",
      price: "",
      duration_days: "30",
      features: "",
      payment_entity: "",
      payment_reference: "",
    });
  };

  const openEditPlan = (plan: SubscriptionPlan) => {
    setEditingPlan(plan);
    setPlanForm({
      name: plan.name,
      description: plan.description || "",
      price: plan.price.toString(),
      duration_days: plan.duration_days.toString(),
      features: plan.features.join('\n'),
      payment_entity: plan.payment_entity || "",
      payment_reference: plan.payment_reference || "",
    });
    setPlanDialogOpen(true);
  };

  // Subscription Actions
  const handleApproveSubscription = async () => {
    if (!selectedSubscription) return;
    
    try {
      setActionLoading(true);
      
      const plan = selectedSubscription.plan;
      const durationDays = plan?.duration_days || 30;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

      const { error } = await supabase
        .from('user_subscriptions')
        .update({
          status: 'active',
          starts_at: now.toISOString(),
          expires_at: expiresAt.toISOString(),
          admin_notes: adminNotes || null,
        })
        .eq('id', selectedSubscription.id);

      if (error) throw error;

      toast({ title: "Assinatura aprovada com sucesso" });
      setActionDialogOpen(false);
      setSelectedSubscription(null);
      setAdminNotes("");
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao aprovar assinatura",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectSubscription = async () => {
    if (!selectedSubscription) return;
    
    try {
      setActionLoading(true);

      const { error } = await supabase
        .from('user_subscriptions')
        .update({
          status: 'cancelled',
          admin_notes: adminNotes || 'Pagamento rejeitado',
        })
        .eq('id', selectedSubscription.id);

      if (error) throw error;

      toast({ title: "Assinatura rejeitada" });
      setActionDialogOpen(false);
      setSelectedSubscription(null);
      setAdminNotes("");
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao rejeitar assinatura",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Manual subscription activation
  const handleManualActivation = async () => {
    if (!selectedUser) return;
    
    try {
      setActionLoading(true);
      
      const durationDays = parseInt(manualDays) || 30;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

      // Check if user has existing subscription
      if (selectedUser.subscription) {
        // Update existing
        const { error } = await supabase
          .from('user_subscriptions')
          .update({
            status: 'active',
            starts_at: now.toISOString(),
            expires_at: expiresAt.toISOString(),
            admin_notes: `Activado manualmente pelo admin em ${now.toISOString()}`,
          })
          .eq('id', selectedUser.subscription.id);

        if (error) throw error;
      } else {
        // Create new
        const { error } = await supabase
          .from('user_subscriptions')
          .insert({
            user_id: selectedUser.id,
            status: 'active',
            starts_at: now.toISOString(),
            expires_at: expiresAt.toISOString(),
            admin_notes: `Activado manualmente pelo admin em ${now.toISOString()}`,
          });

        if (error) throw error;
      }

      toast({ title: "Plano activado com sucesso" });
      setManualSubDialogOpen(false);
      setSelectedUser(null);
      setManualDays("30");
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao activar plano",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Deactivate subscription
  const handleDeactivateSubscription = async (user: PlatformUser) => {
    if (!user.subscription) return;
    if (!confirm(`Tem certeza que deseja desactivar o plano de ${user.full_name || user.email}?`)) return;
    
    try {
      const { error } = await supabase
        .from('user_subscriptions')
        .update({
          status: 'cancelled',
          admin_notes: `Cancelado pelo admin em ${new Date().toISOString()}`,
        })
        .eq('id', user.subscription.id);

      if (error) throw error;

      toast({ title: "Plano desactivado" });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao desactivar plano",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, { color: string; label: string }> = {
      pending: { color: 'bg-yellow-500', label: 'Pendente' },
      active: { color: 'bg-green-500', label: 'Ativo' },
      expired: { color: 'bg-red-500', label: 'Expirado' },
      cancelled: { color: 'bg-gray-500', label: 'Cancelado' },
    };
    const v = variants[status] || variants["pending"];
    return <Badge className={v.color}>{v.label}</Badge>;
  };

  // Filter subscriptions
  const filteredSubscriptions = subscriptions.filter(sub => {
    const matchesSearch = 
      (sub.user_email?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false) ||
      (sub.user_name?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);
    const matchesStatus = statusFilter === 'all' || sub.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Filter users
  const filteredUsers = allUsers.filter(user => {
    const matchesSearch = 
      (user.email?.toLowerCase().includes(userSearchTerm.toLowerCase()) ?? false) ||
      (user.full_name?.toLowerCase().includes(userSearchTerm.toLowerCase()) ?? false);
    
    let matchesPlan = true;
    if (userPlanFilter === 'active') {
      matchesPlan = user.hasActivePlan && !user.isAdmin;
    } else if (userPlanFilter === 'inactive') {
      matchesPlan = !user.hasActivePlan && !user.isAdmin;
    } else if (userPlanFilter === 'admin') {
      matchesPlan = user.isAdmin;
    }
    
    return matchesSearch && matchesPlan;
  });

  const pendingCount = subscriptions.filter(s => s.status === 'pending').length;
  const activeCount = subscriptions.filter(s => s.status === 'active').length;
  const usersWithActivePlan = allUsers.filter(u => u.hasActivePlan && !u.isAdmin).length;
  const usersWithoutPlan = allUsers.filter(u => !u.hasActivePlan && !u.isAdmin).length;
  const adminCount = allUsers.filter(u => u.isAdmin).length;

  if (loading && initialLoadRef.current) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-empire-gold" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Crown className="w-6 h-6 text-empire-gold" />
            Gestão de Assinaturas
          </h1>
          <p className="text-muted-foreground">Gerir planos e assinaturas dos utilizadores</p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center">
              <Users className="w-5 h-5 text-blue-500" />
            </div>
            <div>
              <p className="text-xl font-bold">{allUsers.length}</p>
              <p className="text-xs text-muted-foreground">Total Usuários</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-green-500/20 flex items-center justify-center">
              <UserCheck className="w-5 h-5 text-green-500" />
            </div>
            <div>
              <p className="text-xl font-bold">{usersWithActivePlan}</p>
              <p className="text-xs text-muted-foreground">Com Plano</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center">
              <UserX className="w-5 h-5 text-red-500" />
            </div>
            <div>
              <p className="text-xl font-bold">{usersWithoutPlan}</p>
              <p className="text-xs text-muted-foreground">Sem Plano</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-yellow-500/20 flex items-center justify-center">
              <Clock className="w-5 h-5 text-yellow-500" />
            </div>
            <div>
              <p className="text-xl font-bold">{pendingCount}</p>
              <p className="text-xs text-muted-foreground">Pendentes</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-purple-500/20 flex items-center justify-center">
              <Shield className="w-5 h-5 text-purple-500" />
            </div>
            <div>
              <p className="text-xl font-bold">{adminCount}</p>
              <p className="text-xs text-muted-foreground">Admins</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Utilizadores</TabsTrigger>
          <TabsTrigger value="subscriptions">Assinaturas</TabsTrigger>
          <TabsTrigger value="plans">Planos</TabsTrigger>
        </TabsList>

        {/* Users Tab */}
        <TabsContent value="users" className="space-y-4">
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Pesquisar por email ou nome..."
                value={userSearchTerm}
                onChange={(e) => setUserSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <select
              value={userPlanFilter}
              onChange={(e) => setUserPlanFilter(e.target.value)}
              className="px-4 py-2 rounded-md border bg-background"
            >
              <option value="all">Todos</option>
              <option value="active">Com Plano Ativo</option>
              <option value="inactive">Sem Plano</option>
              <option value="admin">Administradores</option>
            </select>
          </div>

          {/* Users Table */}
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Utilizador</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Plano</TableHead>
                  <TableHead>Expira</TableHead>
                  <TableHead>Registo</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      Nenhum utilizador encontrado
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredUsers.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium flex items-center gap-2">
                            {user.full_name || 'N/A'}
                            {user.isAdmin && (
                              <Badge variant="outline" className="text-purple-500 border-purple-500">
                                <Shield className="w-3 h-3 mr-1" />
                                Admin
                              </Badge>
                            )}
                          </p>
                          <p className="text-sm text-muted-foreground">{user.email}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        {user.isAdmin ? (
                          <Badge className="bg-purple-500">Acesso Total</Badge>
                        ) : user.hasActivePlan ? (
                          <Badge className="bg-green-500">
                            <Check className="w-3 h-3 mr-1" />
                            Ativo
                          </Badge>
                        ) : (
                          <Badge variant="secondary">
                            <X className="w-3 h-3 mr-1" />
                            Sem Plano
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {user.isAdmin ? (
                          <span className="text-purple-400">N/A (Admin)</span>
                        ) : user.subscription?.plan?.name || (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {user.isAdmin ? (
                          <span className="text-purple-400">∞</span>
                        ) : user.daysRemaining !== null ? (
                          <span className={user.daysRemaining <= 7 ? 'text-red-500' : ''}>
                            {user.daysRemaining} dias
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {new Date(user.created_at).toLocaleDateString('pt-AO')}
                      </TableCell>
                      <TableCell className="text-right">
                        {!user.isAdmin && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm">
                                <MoreHorizontal className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuLabel>Ações</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              {!user.hasActivePlan && (
                                <DropdownMenuItem 
                                  onClick={() => {
                                    setSelectedUser(user);
                                    setManualSubDialogOpen(true);
                                  }}
                                  className="text-green-600"
                                >
                                  <Check className="w-4 h-4 mr-2" />
                                  Activar Plano
                                </DropdownMenuItem>
                              )}
                              {user.hasActivePlan && (
                                <DropdownMenuItem 
                                  onClick={() => handleDeactivateSubscription(user)}
                                  className="text-red-600"
                                >
                                  <X className="w-4 h-4 mr-2" />
                                  Desactivar Plano
                                </DropdownMenuItem>
                              )}
                              {user.hasActivePlan && (
                                <DropdownMenuItem 
                                  onClick={() => {
                                    setSelectedUser(user);
                                    setManualSubDialogOpen(true);
                                  }}
                                >
                                  <Plus className="w-4 h-4 mr-2" />
                                  Estender Plano
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* Subscriptions Tab */}
        <TabsContent value="subscriptions" className="space-y-4">
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Pesquisar por email ou nome..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 rounded-md border bg-background"
            >
              <option value="all">Todos os Status</option>
              <option value="pending">Pendentes</option>
              <option value="active">Ativos</option>
              <option value="expired">Expirados</option>
              <option value="cancelled">Cancelados</option>
            </select>
          </div>

          {/* Subscriptions Table */}
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Utilizador</TableHead>
                  <TableHead>Plano</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Expira</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSubscriptions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      Nenhuma assinatura encontrada
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredSubscriptions.map((sub) => (
                    <TableRow key={sub.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{sub.user_name || 'N/A'}</p>
                          <p className="text-sm text-muted-foreground">{sub.user_email}</p>
                        </div>
                      </TableCell>
                      <TableCell>{sub.plan?.name || 'N/A'}</TableCell>
                      <TableCell>{getStatusBadge(sub.status)}</TableCell>
                      <TableCell>
                        {sub.expires_at 
                          ? new Date(sub.expires_at).toLocaleDateString('pt-AO')
                          : 'N/A'
                        }
                      </TableCell>
                      <TableCell>
                        {new Date(sub.created_at).toLocaleDateString('pt-AO')}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm">
                              <MoreHorizontal className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Ações</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {sub.payment_proof_url && (
                              <DropdownMenuItem 
                                onClick={() => window.open(sub.payment_proof_url!, '_blank')}
                              >
                                <Eye className="w-4 h-4 mr-2" />
                                Ver Comprovativo
                              </DropdownMenuItem>
                            )}
                            {sub.status === 'pending' && (
                              <>
                                <DropdownMenuItem 
                                  onClick={() => {
                                    setSelectedSubscription(sub);
                                    setActionDialogOpen(true);
                                  }}
                                  className="text-green-600"
                                >
                                  <Check className="w-4 h-4 mr-2" />
                                  Aprovar
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                  onClick={() => {
                                    setSelectedSubscription(sub);
                                    setActionDialogOpen(true);
                                  }}
                                  className="text-red-600"
                                >
                                  <X className="w-4 h-4 mr-2" />
                                  Rejeitar
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* Plans Tab */}
        <TabsContent value="plans" className="space-y-4">
          <div className="flex justify-end">
            <Dialog open={planDialogOpen} onOpenChange={setPlanDialogOpen}>
              <DialogTrigger asChild>
                <Button 
                  className="bg-empire-gold hover:bg-empire-gold-light text-empire-black"
                  onClick={() => {
                    setEditingPlan(null);
                    resetPlanForm();
                  }}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Novo Plano
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>{editingPlan ? 'Editar Plano' : 'Novo Plano'}</DialogTitle>
                  <DialogDescription>
                    Preencha os dados do plano de assinatura
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label>Nome</Label>
                    <Input
                      value={planForm.name}
                      onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                      placeholder="Ex: Plano Mensal"
                    />
                  </div>
                  <div>
                    <Label>Descrição</Label>
                    <Input
                      value={planForm.description}
                      onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                      placeholder="Descrição breve do plano"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Preço (Kz)</Label>
                      <Input
                        type="number"
                        value={planForm.price}
                        onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })}
                        placeholder="5000"
                      />
                    </div>
                    <div>
                      <Label>Duração (dias)</Label>
                      <Input
                        type="number"
                        value={planForm.duration_days}
                        onChange={(e) => setPlanForm({ ...planForm, duration_days: e.target.value })}
                        placeholder="30"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Entidade</Label>
                      <Input
                        value={planForm.payment_entity}
                        onChange={(e) => setPlanForm({ ...planForm, payment_entity: e.target.value })}
                        placeholder="10116"
                      />
                    </div>
                    <div>
                      <Label>Referência</Label>
                      <Input
                        value={planForm.payment_reference}
                        onChange={(e) => setPlanForm({ ...planForm, payment_reference: e.target.value })}
                        placeholder="123456789"
                      />
                    </div>
                  </div>
                  <div>
                    <Label>Funcionalidades (uma por linha)</Label>
                    <Textarea
                      value={planForm.features}
                      onChange={(e) => setPlanForm({ ...planForm, features: e.target.value })}
                      placeholder="Checkouts ilimitados&#10;Relatórios avançados&#10;Suporte prioritário"
                      rows={4}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setPlanDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button 
                    onClick={handleSavePlan}
                    disabled={actionLoading || !planForm.name || !planForm.price}
                    className="bg-empire-gold hover:bg-empire-gold-light text-empire-black"
                  >
                    {actionLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    {editingPlan ? 'Guardar' : 'Criar'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          {/* Plans Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {plans.map((plan) => (
              <Card key={plan.id} className={!plan.active ? 'opacity-60' : ''}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-lg">{plan.name}</CardTitle>
                      <CardDescription>{plan.description}</CardDescription>
                    </div>
                    <Badge variant={plan.active ? 'default' : 'secondary'}>
                      {plan.active ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-empire-gold">
                      {plan.price.toLocaleString('pt-AO')}
                    </span>
                    <span className="text-muted-foreground">Kz / {plan.duration_days} dias</span>
                  </div>
                  
                  {plan.payment_entity && (
                    <div className="text-sm">
                      <span className="text-muted-foreground">Entidade:</span> {plan.payment_entity}
                      <span className="text-muted-foreground ml-2">Ref:</span> {plan.payment_reference}
                    </div>
                  )}

                  <div className="flex gap-2 pt-2">
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => openEditPlan(plan)}
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => handleTogglePlanActive(plan)}
                    >
                      {plan.active ? 'Desativar' : 'Ativar'}
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm"
                      className="text-destructive hover:bg-destructive hover:text-destructive-foreground"
                      onClick={() => handleDeletePlan(plan.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {plans.length === 0 && (
            <Card className="p-8 text-center">
              <Crown className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium">Nenhum plano criado</h3>
              <p className="text-muted-foreground">Crie o primeiro plano de assinatura</p>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Action Dialog for Approve/Reject */}
      <Dialog open={actionDialogOpen} onOpenChange={setActionDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ação de Assinatura</DialogTitle>
            <DialogDescription>
              Utilizador: {selectedSubscription?.user_email}
            </DialogDescription>
          </DialogHeader>
          
          {selectedSubscription?.payment_proof_url && (
            <div className="p-4 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground mb-2">Comprovativo:</p>
              <a 
                href={selectedSubscription.payment_proof_url} 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-empire-gold hover:underline flex items-center gap-2"
              >
                <Eye className="w-4 h-4" />
                Ver comprovativo
              </a>
            </div>
          )}

          <div>
            <Label>Notas (opcional)</Label>
            <Textarea
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="Adicionar notas sobre esta ação..."
              rows={3}
            />
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setActionDialogOpen(false)}>
              Cancelar
            </Button>
            <Button 
              variant="destructive"
              onClick={handleRejectSubscription}
              disabled={actionLoading}
            >
              {actionLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Rejeitar
            </Button>
            <Button 
              onClick={handleApproveSubscription}
              disabled={actionLoading}
              className="bg-green-600 hover:bg-green-700"
            >
              {actionLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Aprovar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Subscription Dialog */}
      <Dialog open={manualSubDialogOpen} onOpenChange={setManualSubDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Activar Plano Manualmente</DialogTitle>
            <DialogDescription>
              Utilizador: {selectedUser?.full_name || selectedUser?.email}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label>Duração (dias)</Label>
              <Input
                type="number"
                value={manualDays}
                onChange={(e) => setManualDays(e.target.value)}
                placeholder="30"
              />
              <p className="text-sm text-muted-foreground mt-1">
                O plano será activado imediatamente por {manualDays} dias
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setManualSubDialogOpen(false)}>
              Cancelar
            </Button>
            <Button 
              onClick={handleManualActivation}
              disabled={actionLoading}
              className="bg-green-600 hover:bg-green-700"
            >
              {actionLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Activar Plano
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminSubscriptions;

export const Route = createFileRoute("/_authenticated/admin/assinaturas")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Assinaturas | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Assinaturas | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminSubscriptions,
});
