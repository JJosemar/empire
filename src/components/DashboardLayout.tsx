import { useState, useEffect, useCallback, useRef } from "react";
import { Outlet, useNavigate, useLocation } from "@/lib/navigation";
import { 
  LayoutDashboard, 
  Plus, 
  ShoppingBag, 
  BarChart3, 
  LogOut, 
  Crown,
  Menu,
  X,
  Settings,
  Plug,
  TrendingUp,
  FileText,
  FlaskConical,
  Wallet,
  ChevronDown,
  ChevronRight,
  AppWindow,
  PanelLeftClose,
  PanelLeft,
  CreditCard,
  Lock,
  AlertTriangle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useAdmin } from "@/hooks/useAdmin";
import { supabase } from "@/integrations/supabase/client";
import empireLogoAsset from "@/assets/empire-logo.webp.asset.json";
const empireLogo = empireLogoAsset.url;
import safecloneLogoAsset from "@/assets/safeclone-logo.webp.asset.json";
const safecloneLogo = safecloneLogoAsset.url;
import NotificationBell from "@/components/NotificationBell";
import { Badge } from "@/components/ui/badge";
import { TrialBanner } from "@/components/TrialBanner";
import { NoPlanAlert } from "@/components/NoPlanAlert";

const DashboardLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false); // Mobile
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    const saved = localStorage.getItem('sidebarCollapsed');
    return saved === 'true';
  }); // Desktop - persisted
  const [fullName, setFullName] = useState("");
  const [monthlyGoal, setMonthlyGoal] = useState(0);
  const [currentMonthSales, setCurrentMonthSales] = useState(0);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [empireAppsOpen, setEmpireAppsOpen] = useState(true);

  // Persist sidebar state
  const toggleSidebarCollapsed = () => {
    const newState = !sidebarCollapsed;
    setSidebarCollapsed(newState);
    localStorage.setItem('sidebarCollapsed', String(newState));
  };
  const { user, loading, signOut, hasActivePlan, planDaysRemaining, trialDaysRemaining, isTrialActive, hasAccess } = useAuth();
  const { isAdmin } = useAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  
  // Debounce ref for monthly sales updates
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadMonthlySalesDebounced = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      loadMonthlySales();
    }, 1000); // 1 second debounce
  }, []);

  useEffect(() => {
    if (user) {
      loadProfile();
      loadMonthlySales();
    }
  }, [user]);

  // Real-time subscription for receipts - only INSERT and UPDATE on validated status
  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('layout-monthly-goal-updates')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'receipts'
        },
        (payload) => {
          // Only update if the new receipt is validated
          if ((payload.new as any)?.status === 'validated') {
            console.log('New validated receipt, updating monthly goal');
            loadMonthlySalesDebounced();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'receipts'
        },
        (payload) => {
          // Only update if status changed to/from validated
          const oldStatus = (payload.old as any)?.status;
          const newStatus = (payload.new as any)?.status;
          if (oldStatus !== newStatus && (oldStatus === 'validated' || newStatus === 'validated')) {
            console.log('Receipt status changed, updating monthly goal');
            loadMonthlySalesDebounced();
          }
        }
      )
      .subscribe();

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      supabase.removeChannel(channel);
    };
  }, [user, loadMonthlySalesDebounced]);

  // Real-time subscription for profile updates (avatar, name, etc.)
  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('layout-profile-updates')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${user.id}`
        },
        (payload) => {
          const newData = payload.new as any;
          if (newData.avatar_url !== undefined) {
            setAvatarUrl(newData.avatar_url);
          }
          if (newData.full_name !== undefined) {
            setFullName(newData.full_name || '');
          }
          if (newData.monthly_goal !== undefined) {
            setMonthlyGoal(newData.monthly_goal || 0);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const loadProfile = async () => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, monthly_goal, avatar_url")
        .eq("id", user?.id ?? "")
        .maybeSingle();

      if (error) throw error;
      
      if (data) {
        if (data.full_name) {
          setFullName(data.full_name);
        }
        setMonthlyGoal(data.monthly_goal || 0);
        setAvatarUrl(data.avatar_url || null);
      }
    } catch (error: any) {
      console.error("Erro ao carregar perfil:", error.message);
    }
  };

  const loadMonthlySales = async () => {
    if (!user?.id) return;
    try {
      // Get start and end of current month
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

      // Get all checkouts for the user
      const { data: checkouts, error: checkoutsError } = await supabase
        .from("checkouts")
        .select("id")
        .eq("user_id", user.id);

      if (checkoutsError) throw checkoutsError;

      const checkoutIds = checkouts?.map(c => c.id) || [];

      if (checkoutIds.length === 0) {
        setCurrentMonthSales(0);
        return;
      }

      // Get validated/approved receipts for this month
      const { data: receipts, error: receiptsError } = await supabase
        .from("receipts")
        .select("amount")
        .in("checkout_id", checkoutIds)
        .in("status", ["validated", "approved"])
        .gte("created_at", startOfMonth.toISOString())
        .lte("created_at", endOfMonth.toISOString());

      if (receiptsError) throw receiptsError;

      const total = receipts?.reduce((sum, receipt) => sum + Number(receipt.amount), 0) || 0;
      setCurrentMonthSales(total);
    } catch (error: any) {
      console.error("Erro ao carregar vendas mensais:", error.message);
    }
  };

  const handleLogout = async () => {
    await signOut();
    toast({
      title: "Logout realizado",
      description: "Você foi desconectado com sucesso",
    });
  };

  // Determine if user can access features (admin, active plan, or trial)
  const canAccessFeatures = isAdmin || hasActivePlan || isTrialActive;

  const menuItems = [
    {
      name: "Dashboard",
      path: "/dashboard",
      icon: LayoutDashboard,
      requiresPlan: true,
    },
    {
      name: "Criar Checkout",
      path: "/dashboard/criar",
      icon: Plus,
      requiresPlan: true,
    },
    {
      name: "Vendas",
      path: "/dashboard/vendas",
      icon: ShoppingBag,
      requiresPlan: true,
    },
    {
      name: "Funil",
      path: "/dashboard/funil",
      icon: TrendingUp,
      requiresPlan: true,
    },
    {
      name: "Integrações",
      path: "/dashboard/integracoes",
      icon: Plug,
      requiresPlan: true,
    },
    {
      name: "Teste A/B",
      path: "/dashboard/teste-ab",
      icon: FlaskConical,
      requiresPlan: true,
    },
    {
      name: "Relatórios",
      path: "/dashboard/relatorios",
      icon: FileText,
      requiresPlan: true,
    },
    {
      name: "Configurações",
      path: "/dashboard/configuracoes",
      icon: Settings,
      requiresPlan: false,
      showBadge: hasActivePlan && planDaysRemaining !== null && planDaysRemaining <= 30,
      badgeText: planDaysRemaining !== null ? `${planDaysRemaining}d` : undefined,
    },
  ];

  const isActivePath = (path: string) => {
    if (path === "/dashboard") {
      return location.pathname === "/dashboard";
    }
    return location.pathname.startsWith(path);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <p className="text-xl text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    navigate("/login");
    return null;
  }

  return (
    <div className="min-h-screen flex w-full">
      {/* Mobile menu overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 lg:hidden z-40"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 transform transition-all duration-300 ease-in-out
        ${sidebarCollapsed ? 'lg:w-16' : 'w-72 sm:w-80 md:w-64'}
        lg:translate-x-0 lg:static lg:inset-0
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        empire-sidebar
      `}>
        {/* Collapse Toggle Button - Desktop only - Aligned with header */}
        <button
          onClick={toggleSidebarCollapsed}
          className="hidden lg:flex absolute -right-3 top-[2.6rem] sm:top-[3.1rem] z-50 w-6 h-6 items-center justify-center bg-card border border-border rounded-full shadow-md hover:bg-muted transition-colors"
          title={sidebarCollapsed ? 'Expandir sidebar' : 'Recolher sidebar'}
        >
          <ChevronRight className={`w-3 h-3 transition-transform ${sidebarCollapsed ? '' : 'rotate-180'}`} />
        </button>

        <div className="flex flex-col h-full">
          {/* Header */}
          <div className={`flex items-center justify-between p-4 ${sidebarCollapsed ? 'lg:justify-center lg:p-2' : 'sm:p-6'}`}>
            <div className={`flex items-center gap-2 sm:gap-3 min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <img 
                src={empireLogo} 
                alt="Empire Logo" 
                className="h-16 sm:h-20 w-auto object-contain flex-shrink-0"
              />
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-empire-gold truncate">Empire</h2>
                <p className="text-[10px] sm:text-xs text-muted-foreground truncate">Checkout Platform</p>
              </div>
            </div>
            {/* Collapsed logo */}
            {sidebarCollapsed && (
              <img 
                src={empireLogo} 
                alt="Empire Logo" 
                className="hidden lg:block h-10 w-auto object-contain"
              />
            )}
            <Button
              variant="ghost"
              size="sm"
              className="lg:hidden flex-shrink-0"
              onClick={() => setSidebarOpen(false)}
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* Monthly Goal Progress */}
          {monthlyGoal > 0 && (
            <div className="px-4 sm:px-6 py-3 sm:py-4 space-y-2 border-b border-border">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[10px] sm:text-xs">
                <span className="text-muted-foreground truncate">Meta: {currentMonthSales.toLocaleString('pt-AO')} / {monthlyGoal.toLocaleString('pt-AO')} Kz</span>
                <span className="text-empire-gold font-semibold flex-shrink-0">
                  {Math.min(100, Math.round((currentMonthSales / monthlyGoal) * 100))}%
                </span>
              </div>
              <div className="relative h-2 bg-secondary rounded-full overflow-hidden">
                <div 
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-empire-gold to-empire-gold-light transition-all duration-500 ease-out"
                  style={{ width: `${Math.min(100, (currentMonthSales / monthlyGoal) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Navigation */}
          <nav className="flex-1 p-4 overflow-y-auto">
            <div className="relative">
              {/* Menu Items */}
              <div className="relative space-y-1">
                {menuItems.map((item) => {
                  const isDisabled = item.requiresPlan && !canAccessFeatures;
                  
                  return (
                    <button
                      key={item.path}
                      onClick={() => {
                        if (isDisabled) {
                          navigate('/dashboard/plano');
                        } else {
                          navigate(item.path);
                        }
                        setSidebarOpen(false);
                      }}
                      className={`
                        empire-nav-item w-full text-left relative
                        ${isActivePath(item.path) ? 'active' : ''}
                        ${sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''}
                        ${isDisabled ? 'opacity-50 cursor-not-allowed' : ''}
                      `}
                      title={sidebarCollapsed ? item.name : isDisabled ? 'Requer plano ativo' : undefined}
                    >
                      <item.icon className="w-5 h-5 flex-shrink-0" />
                      <span className={`font-medium ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{item.name}</span>
                      {isDisabled && !sidebarCollapsed && (
                        <Lock className="w-3 h-3 ml-auto text-muted-foreground" />
                      )}
                      {item.showBadge && item.badgeText && !sidebarCollapsed && (
                        <Badge variant="secondary" className="ml-auto text-[10px] px-1.5">
                          {item.badgeText}
                        </Badge>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Separator */}
            <div className="my-3 border-t border-border/50" />

            {/* Empire Apps - Expandable */}
            <div className={`${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <button
                onClick={() => setEmpireAppsOpen(!empireAppsOpen)}
                className="empire-nav-item w-full text-left justify-between"
              >
                <div className="flex items-center gap-3">
                  <AppWindow className="w-5 h-5" />
                  <span className="font-medium">Empire Apps</span>
                </div>
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${empireAppsOpen ? 'rotate-180' : ''}`} />
              </button>
              
              {/* Sub Apps */}
              {empireAppsOpen && (
                <div className="mt-2 ml-6 space-y-1 border-l-2 border-border/50 pl-3">
                  {isAdmin ? (
                    <a
                      href="https://safeclone.lovable.app"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
                    >
                      <img 
                        src={safecloneLogo} 
                        alt="AntiClone" 
                        className="w-6 h-6 object-contain rounded"
                      />
                      <span className="font-medium text-sm">AntiClone</span>
                    </a>
                  ) : (
                    <div className="flex items-center gap-3 px-3 py-2 rounded-lg text-muted-foreground/50 cursor-not-allowed">
                      <img 
                        src={safecloneLogo} 
                        alt="AntiClone" 
                        className="w-6 h-6 object-contain rounded opacity-50 grayscale"
                      />
                      <span className="font-medium text-sm">AntiClone</span>
                      <Lock className="w-3 h-3 ml-auto" />
                    </div>
                  )}
                </div>
              )}
            </div>
          </nav>

          {/* User info and logout */}
          <div className={`p-3 sm:p-4 border-t border-border ${sidebarCollapsed ? 'lg:p-2' : ''}`}>
            <div className={`mb-3 min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <p className="text-xs sm:text-sm font-medium text-empire-light truncate">
                {fullName || user?.email?.split('@')[0] || 'Usuário'}
              </p>
              <p className="text-[10px] sm:text-xs text-muted-foreground truncate">{user?.email}</p>
            </div>
            {isAdmin && (
              <Button
                variant="outline"
                className={`w-full text-xs sm:text-sm mb-2 border-empire-gold/30 text-empire-gold hover:bg-empire-gold/10 ${sidebarCollapsed ? 'lg:justify-center lg:px-2' : 'justify-start'}`}
                onClick={() => navigate('/admin')}
                title={sidebarCollapsed ? 'Painel Admin' : undefined}
              >
                <Crown className={`w-3 h-3 sm:w-4 sm:h-4 ${sidebarCollapsed ? '' : 'mr-2'}`} />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Painel Admin</span>
              </Button>
            )}
            <Button
              variant="outline"
              className={`w-full text-xs sm:text-sm ${sidebarCollapsed ? 'lg:justify-center lg:px-2' : 'justify-start'}`}
              onClick={handleLogout}
              title={sidebarCollapsed ? 'Sair' : undefined}
            >
              <LogOut className={`w-3 h-3 sm:w-4 sm:h-4 ${sidebarCollapsed ? '' : 'mr-2'}`} />
              <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Sair</span>
            </Button>
          </div>

        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col lg:ml-0 min-w-0">
        {/* Top bar */}
        <header className="h-14 sm:h-16 border-b border-border bg-card/50 backdrop-blur-sm flex items-center justify-between px-3 sm:px-4 md:px-6 relative z-30">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
            <Button
              variant="ghost"
              size="sm"
              className="lg:hidden flex-shrink-0"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
            </Button>
            <h1 className="text-base sm:text-lg md:text-xl font-semibold text-empire-gold truncate">
              Dashboard Empire
            </h1>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            <div className="text-right hidden md:block">
              <p className="text-xs sm:text-sm font-medium text-empire-light truncate max-w-[150px]">
                {fullName || user?.email?.split('@')[0] || 'Usuário'}
              </p>
              <p className="text-xs text-muted-foreground">Usuário Autorizado</p>
            </div>
            <NotificationBell />
            <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-empire-gold flex items-center justify-center">
                  <Crown className="w-4 h-4 text-empire-black" />
                </div>
              )}
            </div>
          </div>
        </header>

        {/* No Plan Alert - Fixed warning for users without active plan */}
        <NoPlanAlert 
          hasActivePlan={hasActivePlan}
          isTrialActive={isTrialActive ?? false}
          isAdmin={isAdmin}
        />

        {/* Trial/Plan Banner */}
        {location.pathname !== '/dashboard/plano' && location.pathname !== '/dashboard/configuracoes' && (
          <TrialBanner 
            trialDaysRemaining={trialDaysRemaining}
            hasActivePlan={hasActivePlan}
            isAdmin={isAdmin}
          />
        )}

        {/* Page content */}
        <div className="flex-1 p-3 sm:p-4 md:p-6 overflow-x-hidden min-w-0">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default DashboardLayout;