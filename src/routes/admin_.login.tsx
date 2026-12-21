import { invokeEmpire } from "@/lib/empire-invoke";
import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useNavigate } from "@/lib/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Lock, Mail, Shield } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { z } from "zod";
import empireLogoAsset from "@/assets/empire-logo.webp.asset.json";
const empireLogo = empireLogoAsset.url;

const loginSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "Senha deve ter pelo menos 6 caracteres"),
});

const AdminLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    invokeEmpire('log-admin-access').catch(() => {});
  }, []);

  useEffect(() => {
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const { data: isAdmin } = await supabase.rpc('has_role', {
          _user_id: session.user.id,
          _role: 'admin'
        });
        if (isAdmin) {
          // Check AAL level from JWT (server-side, not spoofable)
          const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
          if (aal?.currentLevel === 'aal2') {
            navigate("/admin");
            return;
          }
          if (aal?.nextLevel === 'aal2') {
            navigate("/admin/mfa-verify");
          } else {
            navigate("/admin/mfa-setup");
          }
        }
      }
    };
    checkSession();
  }, [navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const validation = loginSchema.safeParse({ email, password });
      if (!validation.success) {
        toast({
          title: "Erro de validação",
          description: validation.error.errors[0].message,
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      const response = await invokeEmpire('login-guard', {
        body: { email, password }
      });

      if (response.error || !response.data?.session) {
        const errorData = response.data;
        if (response.error?.message?.includes('429') || errorData?.error === 'rate_limit_exceeded') {
          toast({
            title: "Demasiadas tentativas",
            description: errorData?.message || "Aguarde antes de tentar novamente.",
            variant: "destructive",
          });
        } else {
          toast({
            title: "Credenciais inválidas",
            description: "Verifique o seu email e password.",
            variant: "destructive",
          });
        }
        setLoading(false);
        return;
      }

      const { session } = response.data;
      await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });

      // Verify admin role server-side
      const { data: isAdmin } = await supabase.rpc('has_role', {
        _user_id: session.user.id,
        _role: 'admin'
      });

      if (!isAdmin) {
        await supabase.auth.signOut();
        toast({
          title: "Acesso negado",
          description: "Esta área é restrita a administradores.",
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      // Check MFA enrollment
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const hasVerifiedTOTP = factors?.totp?.some(f => f.status === 'verified');

      if (!hasVerifiedTOTP) {
        // First time — needs to set up MFA
        toast({
          title: "Configuração de segurança necessária",
          description: "Configure a autenticação de dois fatores para continuar.",
        });
        navigate("/admin/mfa-setup");
      } else {
        // Has MFA — needs to verify
        navigate("/admin/mfa-verify");
      }
    } catch (error: any) {
      toast({
        title: "Credenciais inválidas",
        description: "Verifique o seu email e password.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#0a0a0a]">
      <div className="absolute inset-0 bg-gradient-to-br from-empire-gold/5 via-transparent to-empire-gold/5" />

      <Card className="w-full max-w-md relative z-10 bg-card/95 backdrop-blur-sm border-empire-gold/20">
        <CardHeader className="text-center space-y-4 pb-2">
          <div className="flex justify-center">
            <img src={empireLogo} alt="Empire Logo" className="h-20 w-auto object-contain" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <Shield className="w-5 h-5 text-empire-gold" />
            <h1 className="text-lg font-bold text-empire-gold">Painel Administrativo</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Acesso restrito a administradores
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-foreground">Email</Label>
              <div className="relative">
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10"
                  placeholder="admin@email.com"
                  required
                />
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-empire-gold" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-foreground">Senha</Label>
              <div className="relative">
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10"
                  placeholder="••••••••"
                  required
                />
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-empire-gold" />
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-12 text-lg bg-empire-gold hover:bg-empire-gold/90 text-black font-semibold"
              disabled={loading}
            >
              {loading ? "Verificando..." : "Entrar como Admin"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminLogin;

export const Route = createFileRoute("/admin_/login")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Entrar | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Entrar | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminLogin,
});
