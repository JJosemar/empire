import { useEffect, useState, useCallback } from "react";
import { Outlet, useNavigate, Link, useLocation } from "@/lib/navigation";
import { useAdmin } from "@/hooks/useAdmin";
import { useAuth } from "@/hooks/useAuth";
import {
  LayoutDashboard,
  Users,
  ShoppingCart,
  Receipt,
  CreditCard,
  Link2,
  LogOut,
  Crown,
  Loader2,
  ArrowLeft,
  BarChart3,
  Menu,
  X,
  ChevronRight,
  PanelLeftClose,
  PanelLeft,
  Key,
  Trophy,
  ArrowDownCircle,
  EyeOff,
  Eye,
} from "lucide-react";
import { AdminPrivacyProvider, useAdminPrivacy } from "@/contexts/AdminPrivacyContext";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import empireLogoAsset from "@/assets/empire-logo.webp.asset.json";
const empireLogo = empireLogoAsset.url;
import { supabase } from "@/integrations/supabase/client";

const adminNavItems = [
  { path: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { path: "/admin/usuarios", label: "Usuários", icon: Users },
  { path: "/admin/checkouts", label: "Checkouts", icon: ShoppingCart },
  { path: "/admin/vendas", label: "Vendas", icon: Receipt },
  { path: "/admin/transacoes", label: "Transações", icon: CreditCard },
  { path: "/admin/ofertas", label: "Ofertas", icon: BarChart3 },
  { path: "/admin/integracoes", label: "Integrações", icon: Link2 },
  { path: "/admin/assinaturas", label: "Assinaturas", icon: Crown },
  { path: "/admin/api", label: "API", icon: Key },
  { path: "/admin/ranking", label: "Ranking", icon: Trophy },
  { path: "/admin/saques", label: "Saques", icon: ArrowDownCircle },
];

const AdminLayoutInner = () => {
  const { isAdmin, loading } = useAdmin();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mfaChecked, setMfaChecked] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    const saved = localStorage.getItem('adminSidebarCollapsed');
    return saved === 'true';
  });

  const toggleSidebarCollapsed = () => {
    const newState = !sidebarCollapsed;
    setSidebarCollapsed(newState);
    localStorage.setItem('adminSidebarCollapsed', String(newState));
  };

  useEffect(() => {
    if (!loading && !isAdmin) {
      navigate("/admin/login");
      return;
    }
    if (!loading && isAdmin) {
      const checkMFA = async () => {
        const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (error) return;

        if (data.currentLevel === 'aal2') {
          setMfaChecked(true);
          return;
        }

        if (data.nextLevel === 'aal2') {
          navigate("/admin/mfa-verify");
        } else {
          navigate("/admin/mfa-setup");
        }
      };
      checkMFA();
    }
  }, [isAdmin, loading, navigate]);

  if (loading || (isAdmin && !mfaChecked)) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-12 w-12 animate-spin text-empire-gold mx-auto mb-4" />
          <p className="text-muted-foreground">Verificando segurança...</p>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return null;
  }

  const isActivePath = (path: string, exact?: boolean) => {
    if (exact) {
      return location.pathname === path;
    }
    return location.pathname.startsWith(path) && path !== "/admin";
  };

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
        {/* Collapse Toggle Button - Desktop only */}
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
                <h2 className="text-base sm:text-lg font-bold text-empire-gold truncate">Admin Panel</h2>
                <p className="text-[10px] sm:text-xs text-muted-foreground truncate">Empire Checkout</p>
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

          {/* Admin Badge */}
          <div className={`px-4 sm:px-6 py-3 border-b border-border ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-empire-gold/10 border border-empire-gold/30">
              <Crown className="w-4 h-4 text-empire-gold crown-icon" />
              <span className="text-xs font-medium text-empire-gold">Administrador</span>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
            {adminNavItems.map((item) => {
              const isActive = isActivePath(item.path, item.exact);
              
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={`
                    empire-nav-item w-full text-left
                    ${isActive ? 'active' : ''}
                    ${sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''}
                  `}
                  title={sidebarCollapsed ? item.label : undefined}
                >
                  <item.icon className="w-5 h-5 flex-shrink-0" />
                  <span className={`font-medium ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                </Link>
              );
            })}

            {/* Separator */}
            <div className="my-3 border-t border-border/50" />
          </nav>

          {/* Footer */}
          <div className={`p-3 sm:p-4 border-t border-border ${sidebarCollapsed ? 'lg:p-2' : ''}`}>
            <div className="space-y-2">
              <Button
                variant="ghost"
                className={`w-full justify-start text-muted-foreground hover:text-foreground hover:bg-muted/50 ${sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''}`}
                onClick={() => navigate("/dashboard")}
                title={sidebarCollapsed ? 'Voltar ao Dashboard' : undefined}
              >
                <ArrowLeft className={`w-4 h-4 ${sidebarCollapsed ? '' : 'mr-2'}`} />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Voltar ao Dashboard</span>
              </Button>
              <Button
                variant="ghost"
                className={`w-full justify-start text-muted-foreground hover:text-foreground hover:bg-muted/50 ${sidebarCollapsed ? 'lg:justify-center lg:px-2' : ''}`}
                onClick={signOut}
                title={sidebarCollapsed ? 'Sair' : undefined}
              >
                <LogOut className={`w-4 h-4 ${sidebarCollapsed ? '' : 'mr-2'}`} />
                <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Sair</span>
              </Button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col lg:ml-0 min-w-0">
        {/* Top bar */}
        <header className="h-14 sm:h-16 border-b border-border bg-card/50 backdrop-blur-sm flex items-center justify-between px-3 sm:px-4 md:px-6">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
            <Button
              variant="ghost"
              size="sm"
              className="lg:hidden flex-shrink-0"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="w-4 h-4 sm:w-5 sm:h-5" />
            </Button>
            
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-empire-gold crown-icon" />
              <h1 className="text-sm sm:text-base font-semibold text-empire-gold">Painel Administrativo</h1>
            </div>
          </div>
          <PrivacyToggleButton />
        </header>

        {/* Page content */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 md:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

const PrivacyToggleButton = () => {
  const { isDataHidden, toggleDataVisibility } = useAdminPrivacy();
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggleDataVisibility}
      className={`gap-2 text-xs ${isDataHidden ? 'text-empire-gold' : 'text-muted-foreground'}`}
      title={isDataHidden ? 'Mostrar dados sensíveis' : 'Ocultar dados sensíveis'}
    >
      {isDataHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      <span className="hidden sm:inline">{isDataHidden ? 'Dados ocultos' : 'Ocultar dados'}</span>
    </Button>
  );
};

const AdminLayout = () => {
  return (
    <AdminPrivacyProvider>
      <AdminLayoutInner />
    </AdminPrivacyProvider>
  );
};

export default AdminLayout;