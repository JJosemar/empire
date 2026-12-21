import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useNavigate } from "@/lib/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Shield, Smartphone, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import empireLogoAsset from "@/assets/empire-logo.webp.asset.json";
const empireLogo = empireLogoAsset.url;

interface AdminMFAVerifyProps {
  factorId?: string;
  onSuccess?: () => void;
}

const AdminMFAVerify = ({ factorId: propFactorId, onSuccess }: AdminMFAVerifyProps) => {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Verify session + admin role before allowing access
  useEffect(() => {
    const verifyAdmin = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/admin/login");
        return;
      }
      const { data: isAdmin } = await supabase.rpc('has_role', {
        _user_id: session.user.id,
        _role: 'admin'
      });
      if (!isAdmin) {
        await supabase.auth.signOut();
        navigate("/admin/login");
        return;
      }
      setAuthorized(true);
      setChecking(false);
    };
    verifyAdmin();
  }, [navigate]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Get the TOTP factor
      const { data: factorsData, error: factorsError } = await supabase.auth.mfa.listFactors();
      if (factorsError) throw factorsError;

      const totpFactor = factorsData.totp.find(f => f.status === 'verified');
      if (!totpFactor) {
        toast({
          title: "Erro",
          description: "Nenhum fator MFA encontrado.",
          variant: "destructive",
        });
        navigate("/admin/mfa-setup");
        return;
      }

      const fId = propFactorId || totpFactor.id;

      const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId: fId,
      });
      if (challengeError) throw challengeError;

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId: fId,
        challengeId: challengeData.id,
        code,
      });

      if (verifyError) throw verifyError;

      // JWT is now elevated to AAL2 automatically by Supabase after mfa.verify()

      toast({
        title: "Verificação bem-sucedida!",
        description: "Acesso ao painel administrativo concedido.",
      });

      if (onSuccess) {
        onSuccess();
      } else {
        navigate("/admin");
      }
    } catch (error: any) {
      toast({
        title: "Código inválido",
        description: "Verifique o código e tente novamente.",
        variant: "destructive",
      });
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  if (checking || !authorized) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-empire-gold" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#0a0a0a]">
      <div className="absolute inset-0 bg-gradient-to-br from-empire-gold/5 via-transparent to-empire-gold/5" />

      <Card className="w-full max-w-md relative z-10 bg-card/95 backdrop-blur-sm border-empire-gold/20">
        <CardHeader className="text-center space-y-4 pb-2">
          <div className="flex justify-center">
            <img src={empireLogo} alt="Empire Logo" className="h-16 w-auto object-contain" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <Shield className="w-5 h-5 text-empire-gold" />
            <h1 className="text-lg font-bold text-empire-gold">Verificação MFA</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Introduza o código do seu app autenticador
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="mfa-code" className="text-foreground">
                Código de 6 dígitos
              </Label>
              <div className="relative">
                <Input
                  id="mfa-code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  className="pl-10 text-center text-lg tracking-widest"
                  placeholder="000000"
                  required
                  autoFocus
                />
                <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-empire-gold" />
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-12 text-lg bg-empire-gold hover:bg-empire-gold/90 text-black font-semibold"
              disabled={loading || code.length !== 6}
            >
              {loading ? "Verificando..." : "Verificar"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminMFAVerify;

export const Route = createFileRoute("/admin_/mfa-verify")({
  ssr: false,
  head: () => ({ meta: [{ title: "Verificar segurança | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Verificar segurança | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminMFAVerify,
});
