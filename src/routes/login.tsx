import { invokeEmpire } from "@/lib/empire-invoke";
import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useNavigate } from "@/lib/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Lock, Mail, User, ArrowLeft, Eye, EyeOff, ShieldCheck, CheckCircle2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { z } from "zod";
import { ShaderAnimation } from "@/components/ui/shader-animation";

const passwordRequirements = [
  { regex: /.{8,}/, label: "Mínimo 8 caracteres" },
  { regex: /[A-Z]/, label: "Uma letra maiúscula" },
  { regex: /[0-9]/, label: "Um número" },
  { regex: /[^A-Za-z0-9]/, label: "Um caractere especial (!@#$...)" },
];

const loginSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z.string().min(1, "Senha é obrigatória"),
});

const signupSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z
    .string()
    .min(8, "Senha deve ter pelo menos 8 caracteres")
    .regex(/[A-Z]/, "Senha deve conter pelo menos uma letra maiúscula")
    .regex(/[0-9]/, "Senha deve conter pelo menos um número")
    .regex(/[^A-Za-z0-9]/, "Senha deve conter pelo menos um caractere especial"),
  confirmPassword: z.string(),
  fullName: z.string().min(3, "Nome deve ter pelo menos 3 caracteres"),
}).refine((data) => data.password === data.confirmPassword, {
  message: "As senhas não coincidem",
  path: ["confirmPassword"],
});

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [isSignup, setIsSignup] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        navigate("/dashboard");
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

      toast({
        title: "Login bem-sucedido!",
        description: "Bem-vindo",
      });
      navigate("/dashboard");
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

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const validation = signupSchema.safeParse({ email, password, confirmPassword, fullName });

      if (!validation.success) {
        toast({
          title: "Erro de validação",
          description: validation.error.errors[0].message,
          variant: "destructive",
        });
        setLoading(false);
        return;
      }

      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          },
          emailRedirectTo: window.location.origin,
        },
      });

      if (error) throw error;

      setSignupSuccess(true);
    } catch (error: any) {
      toast({
        title: "Erro ao criar conta",
        description: "Verifique os dados e tente novamente.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Success screen after signup
  if (signupSuccess) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden bg-black">
        <ShaderAnimation />
        <div className="absolute inset-0 bg-black/40 z-[1]" />
        <Card className="empire-card w-full max-w-md relative z-10">
          <CardContent className="pt-8 pb-8 text-center space-y-6">
            <div className="mx-auto w-16 h-16 rounded-full bg-green-500/10 border-2 border-green-500/30 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-green-500" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-foreground">Verifique o seu email</h2>
              <p className="text-muted-foreground text-sm">
                Enviámos um link de confirmação para <span className="text-empire-gold font-medium">{email}</span>. 
                Clique no link para ativar a sua conta.
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 border border-border p-4 text-left space-y-2">
              <p className="text-xs text-muted-foreground">
                <strong className="text-foreground">Não recebeu o email?</strong>
              </p>
              <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                <li>Verifique a pasta de spam/lixo</li>
                <li>Aguarde até 5 minutos</li>
                <li>Certifique-se que o email está correto</li>
              </ul>
            </div>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setSignupSuccess(false);
                setIsSignup(false);
                setPassword("");
                setConfirmPassword("");
              }}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Voltar para o login
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden bg-black">
      <ShaderAnimation />
      <div className="absolute inset-0 bg-black/40 z-[1]" />

      <Card className="empire-card w-full max-w-md relative z-10">
        <CardHeader className="text-center space-y-4">
          <CardDescription className="text-empire-light/80">
            {isSignup ? "Crie sua conta" : "Acesse sua conta"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={isSignup ? handleSignup : handleLogin} className="space-y-4">
            {isSignup && (
              <div className="space-y-2">
                <Label htmlFor="fullName" className="text-empire-light">
                  Nome Completo
                </Label>
                <div className="relative">
                  <Input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="empire-input pl-10"
                    placeholder="Seu nome completo"
                    required
                  />
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-empire-gold" />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email" className="text-empire-light">
                Email
              </Label>
              <div className="relative">
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="empire-input pl-10"
                  placeholder="seu@email.com"
                  required
                />
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-empire-gold" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-empire-light">
                Senha
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="empire-input pl-10 pr-10"
                  placeholder="••••••••"
                  required
                />
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-empire-gold" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Password strength indicators - only on signup */}
              {isSignup && password.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {passwordRequirements.map((req, i) => {
                    const met = req.regex.test(password);
                    return (
                      <div key={i} className="flex items-center gap-2">
                        <div className={`w-3 h-3 rounded-full flex items-center justify-center ${met ? 'bg-green-500' : 'bg-muted-foreground/30'}`}>
                          {met && <CheckCircle2 className="w-3 h-3 text-white" />}
                        </div>
                        <span className={`text-xs ${met ? 'text-green-500' : 'text-muted-foreground'}`}>
                          {req.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Confirm password - only on signup */}
            {isSignup && (
              <div className="space-y-2">
                <Label htmlFor="confirmPassword" className="text-empire-light">
                  Confirmar Senha
                </Label>
                <div className="relative">
                  <Input
                    id="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={`empire-input pl-10 pr-10 ${
                      confirmPassword.length > 0 && password !== confirmPassword
                        ? 'border-destructive focus-visible:ring-destructive'
                        : confirmPassword.length > 0 && password === confirmPassword
                        ? 'border-green-500 focus-visible:ring-green-500'
                        : ''
                    }`}
                    placeholder="••••••••"
                    required
                  />
                  <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-empire-gold" />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword.length > 0 && password !== confirmPassword && (
                  <p className="text-xs text-destructive">As senhas não coincidem</p>
                )}
              </div>
            )}

            <Button
              type="submit"
              className="w-full empire-button h-12 text-lg"
              disabled={loading}
            >
              {loading ? "Processando..." : isSignup ? "Criar Conta" : "Entrar"}
            </Button>

            <div className="text-center pt-2">
              {isSignup ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsSignup(false);
                    setConfirmPassword("");
                  }}
                  className="text-empire-gold hover:text-empire-gold-light transition-colors text-sm flex items-center justify-center gap-2 w-full"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Voltar para o login
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsSignup(true)}
                  className="text-empire-gold hover:text-empire-gold-light transition-colors text-sm"
                >
                  Não tem uma conta? <span className="underline">Criar nova conta</span>
                </button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Login;

export const Route = createFileRoute("/login")({
  ssr: false,
  head: () => ({ meta: [{ title: "Entrar | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Entrar | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Login,
});
