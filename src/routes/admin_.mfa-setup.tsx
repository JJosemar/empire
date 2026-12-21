import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useNavigate } from "@/lib/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Shield, Smartphone, Copy, Check, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import empireLogoAsset from "@/assets/empire-logo.webp.asset.json";
const empireLogo = empireLogoAsset.url;

const AdminMFASetup = () => {
  const [factorId, setFactorId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [enrolling, setEnrolling] = useState(true);
  const [copied, setCopied] = useState(false);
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

  useEffect(() => {
    if (authorized) enrollMFA();
  }, [authorized]);

  const enrollMFA = async () => {
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Empire Admin TOTP',
      });

      if (error) throw error;

      setFactorId(data.id);
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
      setEnrolling(false);
    } catch (error: any) {
      toast({
        title: "Erro ao configurar MFA",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleCopySecret = () => {
    navigator.clipboard.writeText(secret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({
        factorId,
      });

      if (challengeError) throw challengeError;

      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challengeData.id,
        code: verifyCode,
      });

      if (verifyError) throw verifyError;

      // JWT is now elevated to AAL2 automatically by Supabase after mfa.verify()

      toast({
        title: "MFA ativado com sucesso!",
        description: "A autenticação de dois fatores está agora ativa.",
      });
      navigate("/admin");
    } catch (error: any) {
      toast({
        title: "Código inválido",
        description: "Verifique o código e tente novamente.",
        variant: "destructive",
      });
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
            <h1 className="text-lg font-bold text-empire-gold">Configurar MFA</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Escaneie o código QR com o seu app autenticador (Google Authenticator, Authy, etc.)
          </p>
        </CardHeader>
        <CardContent>
          {enrolling ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-empire-gold" />
            </div>
          ) : (
            <form onSubmit={handleVerify} className="space-y-4">
              {/* QR Code */}
              <div className="flex justify-center p-4 bg-white rounded-lg">
                <img src={qrCode} alt="QR Code MFA" className="w-48 h-48" />
              </div>

              {/* Secret key */}
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">
                  Ou introduza a chave manualmente:
                </Label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs bg-muted p-2 rounded font-mono break-all">
                    {secret}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopySecret}
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </Button>
                </div>
              </div>

              {/* Verify code */}
              <div className="space-y-2">
                <Label htmlFor="code" className="text-foreground">
                  Código de verificação
                </Label>
                <div className="relative">
                  <Input
                    id="code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                    className="pl-10 text-center text-lg tracking-widest"
                    placeholder="000000"
                    required
                  />
                  <Smartphone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-empire-gold" />
                </div>
              </div>

              <Button
                type="submit"
                className="w-full h-12 text-lg bg-empire-gold hover:bg-empire-gold/90 text-black font-semibold"
                disabled={loading || verifyCode.length !== 6}
              >
                {loading ? "Verificando..." : "Ativar MFA"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminMFASetup;

export const Route = createFileRoute("/admin_/mfa-setup")({
  ssr: false,
  head: () => ({ meta: [{ title: "Configurar segurança | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Configurar segurança | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminMFASetup,
});
