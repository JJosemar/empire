import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Crown, Save, User, ArrowLeft, Lock, Shield, Eye, EyeOff, Upload, X, Check, ExternalLink, CreditCard, Bell, Smartphone, AlertTriangle, CheckCircle2, XCircle, Send } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { convertImageToWebP } from "@/lib/imageOptimization";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from "@/lib/navigation";
import { useSubscription } from "@/hooks/useSubscription";
import { ActivePlanBanner } from "@/components/plan/ActivePlanBanner";
import { BorderTrail } from "@/components/ui/border-trail";
import { motion } from "framer-motion";
import PageTransition from "@/components/PageTransition";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { usePushNotifications } from "@/hooks/usePushNotifications";

const PLAN_BENEFITS = [
  { text: "Checkouts ilimitados", tooltip: "Crie quantos checkouts precisar sem limites" },
  { text: "Validação automática de pagamentos", tooltip: "Comprovantes validados automaticamente por IA" },
  { text: "Teste A/B avançado", tooltip: "Teste diferentes versões do seu checkout" },
  { text: "Relatórios detalhados", tooltip: "Métricas completas de vendas e conversões" },
  { text: "Integração com Plataformas externas", tooltip: "ClickPay, Kintu, Culonga e mais" },
  { text: "Acesso aos Aplicativos da Empire" },
  { text: "   • AntiClone (em breve)", tooltip: "Proteção contra clonagem de páginas" },
  { text: "   • Recuperação de Vendas (em breve)", tooltip: "Recupere carrinhos abandonados" },
  { text: "Suporte prioritário", tooltip: "Atendimento 24/7 via chat" },
  { text: "Funil de vendas completo", tooltip: "Order bumps, upsells e mais" }
];

const CHECKOUT_URL = "https://empire-checkout.lovable.app/checkout/empire-pro";

const Settings = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [initialLoad, setInitialLoad] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Subscription hook
  const { subscription, hasActivePlan, daysRemaining } = useSubscription();
  const isPending = subscription?.status === 'pending';

  // Push notifications hook
  const { isSupported, isSubscribed, permission, isLoading: pushLoading, subscribe, unsubscribe, checkSubscription } = usePushNotifications();

  // Notification preferences
  const [notifVendaAprovada, setNotifVendaAprovada] = useState(true);
  const [notifVendaPendente, setNotifVendaPendente] = useState(true);
  const [notifExitPopupAceito, setNotifExitPopupAceito] = useState(true);
  const [savingNotifPrefs, setSavingNotifPrefs] = useState(false);
  const [testingNotif, setTestingNotif] = useState(false);

  // Profile fields
  const [fullName, setFullName] = useState("");
  const [monthlyGoal, setMonthlyGoal] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Email change
  const [newEmail, setNewEmail] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);

  // Security fields
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  useEffect(() => {
    if (user?.id) {
      loadSettings();
    }
  }, [user?.id]);
  const loadSettings = async () => {
    if (!user?.id) return;
    
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, monthly_goal, avatar_url, notif_venda_aprovada, notif_venda_pendente, notif_exit_popup_aceito")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (data) {
        setFullName(data.full_name || "");
        setMonthlyGoal(data.monthly_goal?.toString() || "");
        setAvatarUrl(data.avatar_url || null);
        setNotifVendaAprovada(data.notif_venda_aprovada ?? true);
        setNotifVendaPendente(data.notif_venda_pendente ?? true);
        setNotifExitPopupAceito((data as any).notif_exit_popup_aceito ?? true);
      }
    } catch (error: any) {
      console.error("Erro ao carregar configurações:", error.message);
      toast({
        title: "Erro ao carregar",
        description: error.message,
        variant: "destructive"
      });
    } finally {
      setInitialLoad(false);
    }
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    // Validar tamanho (máx 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Ficheiro muito grande",
        description: "O tamanho máximo é 5MB.",
        variant: "destructive"
      });
      return;
    }

    // Validar tipo de ficheiro
    if (!file.type.startsWith("image/")) {
      toast({
        title: "Tipo inválido",
        description: "Por favor, envie apenas imagens.",
        variant: "destructive"
      });
      return;
    }

    setUploadingAvatar(true);
    try {
      const optimized = await convertImageToWebP(file);
      const fileExt = optimized.name.split(".").pop();
      const filePath = `avatars/${user.id}/${crypto.randomUUID()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from("uploads")
        .upload(filePath, optimized, { contentType: optimized.type, cacheControl: '3600', upsert: false });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from("uploads")
        .getPublicUrl(filePath);

      // Atualizar no perfil
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", user.id);

      if (updateError) throw updateError;

      setAvatarUrl(publicUrl);
      toast({
        title: "Foto atualizada!",
        description: "Sua foto de perfil foi alterada com sucesso."
      });
    } catch (error: any) {
      toast({
        title: "Erro ao enviar foto",
        description: error.message,
        variant: "destructive"
      });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user) return;
    
    setUploadingAvatar(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: null })
        .eq("id", user.id);

      if (error) throw error;

      setAvatarUrl(null);
      toast({
        title: "Foto removida",
        description: "Sua foto de perfil foi removida."
      });
    } catch (error: any) {
      toast({
        title: "Erro ao remover foto",
        description: error.message,
        variant: "destructive"
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleChangeEmail = async () => {
    if (!user) return;
    const trimmed = newEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      toast({ title: "Email inválido", description: "Digite um email válido.", variant: "destructive" });
      return;
    }
    if (trimmed === user.email) {
      toast({ title: "Mesmo email", description: "Esse já é o seu email atual.", variant: "destructive" });
      return;
    }
    setEmailLoading(true);
    try {
      const { error } = await supabase.auth.updateUser(
        { email: trimmed },
        { emailRedirectTo: `${window.location.origin}/dashboard/configuracoes` }
      );
      if (error) throw error;
      toast({
        title: "Confirmação enviada",
        description: `Enviamos um link de confirmação para ${trimmed}. Verifique também o email atual.`
      });
      setNewEmail("");
    } catch (error: any) {
      toast({
        title: "Erro ao alterar email",
        description: error.message || "Tente novamente.",
        variant: "destructive"
      });
    } finally {
      setEmailLoading(false);
    }
  };
  const handleSave = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const {
        error
      } = await supabase.from("profiles").update({
        full_name: fullName,
        monthly_goal: monthlyGoal ? parseFloat(monthlyGoal) : 0
      }).eq("id", user.id);
      if (error) throw error;
      toast({
        title: "Configurações salvas!",
        description: "Suas preferências foram atualizadas com sucesso."
      });
    } catch (error: any) {
      toast({
        title: "Erro ao salvar",
        description: error.message,
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePushToggle = async (enabled: boolean) => {
    if (enabled) {
      try {
        const success = await subscribe();
        if (success) {
          toast({ title: "✅ Notificações ativadas!", description: "Receberá notificações de vendas neste dispositivo." });
        } else if (permission === 'denied') {
          toast({ title: "Permissão bloqueada", description: "Ative as notificações nas definições do browser.", variant: "destructive" });
        } else {
          toast({ title: "Permissão recusada", description: "O browser não concedeu permissão para notificações.", variant: "destructive" });
        }
      } catch (err: any) {
        console.error('Push toggle error:', err);
        toast({ 
          title: "Erro ao ativar notificações", 
          description: err?.message || "Erro desconhecido. Verifique a consola.", 
          variant: "destructive" 
        });
      }
    } else {
      const success = await unsubscribe();
      if (success) {
        toast({ title: "Notificações desativadas", description: "Deixará de receber notificações push neste dispositivo." });
      }
    }
  };

  const handleNotifPrefChange = async (field: 'notif_venda_aprovada' | 'notif_venda_pendente' | 'notif_exit_popup_aceito', value: boolean) => {
    if (!user?.id) return;
    if (field === 'notif_venda_aprovada') setNotifVendaAprovada(value);
    if (field === 'notif_venda_pendente') setNotifVendaPendente(value);
    if (field === 'notif_exit_popup_aceito') setNotifExitPopupAceito(value);

    setSavingNotifPrefs(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ [field]: value } as any)
        .eq("id", user.id);
      if (error) throw error;
      toast({
        title: value ? "✅ Ativado" : "Desativado",
        description: `Preferência de notificação atualizada.`,
      });
    } catch (error: any) {
      // revert on error
      if (field === 'notif_venda_aprovada') setNotifVendaAprovada(!value);
      if (field === 'notif_venda_pendente') setNotifVendaPendente(!value);
      if (field === 'notif_exit_popup_aceito') setNotifExitPopupAceito(!value);
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } finally {
      setSavingNotifPrefs(false);
    }
  };

  const handleTestNotification = async () => {
    if (!user?.id) return;
    setTestingNotif(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch(
        `/api/empire/send-push-notification`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session?.access_token}`,
            'apikey': import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
          },
          body: JSON.stringify({
            userId: user.id,
            title: '🎉 Notificação de teste!',
            body: 'As suas notificações push estão a funcionar correctamente.',
            url: '/dashboard',
          }),
        }
      );
      const result = await response.json();
      if (result.success && result.sent > 0) {
        toast({ title: "✅ Notificação enviada!", description: "Verifique o seu dispositivo." });
      } else if (result.total === 0) {
        // Nenhum dispositivo na BD
        await checkSubscription();
        toast({
          title: "Nenhum dispositivo registado",
          description: "Desative e reative as notificações neste dispositivo para o registar.",
          variant: "destructive"
        });
      } else if (result.total > 0 && result.sent === 0) {
        // Dispositivo existe mas envio falhou
        const errorDetail = result.results?.[0]?.error || 'Erro desconhecido';
        toast({
          title: "Falha no envio",
          description: `Dispositivo registado mas o envio falhou: ${errorDetail}. Tente desativar e reativar.`,
          variant: "destructive"
        });
      } else {
        toast({ title: "Erro", description: result.error || "Não foi possível enviar a notificação de teste.", variant: "destructive" });
      }
    } catch (error: any) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } finally {
      setTestingNotif(false);
    }
  };

  const handleChangePassword = async () => {
    // Validar senha atual obrigatória
    if (!currentPassword) {
      toast({
        title: "Campo obrigatório",
        description: "Digite sua senha atual para continuar.",
        variant: "destructive"
      });
      return;
    }
    if (!newPassword || !confirmPassword) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha a nova senha e confirmação.",
        variant: "destructive"
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({
        title: "Erro",
        description: "As senhas não coincidem.",
        variant: "destructive"
      });
      return;
    }
    if (newPassword.length < 6) {
      toast({
        title: "Senha muito curta",
        description: "A senha deve ter pelo menos 6 caracteres.",
        variant: "destructive"
      });
      return;
    }
    setPasswordLoading(true);
    try {
      // Reautenticar com a senha atual para validar
      const {
        error: signInError
      } = await supabase.auth.signInWithPassword({
        email: user?.email || "",
        password: currentPassword
      });
      if (signInError) {
        toast({
          title: "Senha atual incorreta",
          description: "A senha atual que digitou não está correta.",
          variant: "destructive"
        });
        setPasswordLoading(false);
        return;
      }

      // Atualizar para a nova senha
      const {
        error
      } = await supabase.auth.updateUser({
        password: newPassword
      });
      if (error) throw error;
      toast({
        title: "Senha atualizada!",
        description: "Sua senha foi alterada com sucesso."
      });

      // Limpar campos
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error: any) {
      toast({
        title: "Erro ao atualizar senha",
        description: error.message,
        variant: "destructive"
      });
    } finally {
      setPasswordLoading(false);
    }
  };
  if (initialLoad) {
    return <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Carregando...</p>
      </div>;
  }
  return <PageTransition className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="outline" onClick={() => navigate("/dashboard")}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Voltar
        </Button>
        <div>
          <h1 className="text-3xl font-bold text-empire-gold flex items-center gap-3">
            <Crown className="w-8 h-8" />
            Configurações
          </h1>
          <p className="text-muted-foreground mt-1">
            Gerencie suas preferências e dados de conta
          </p>
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="perfil" className="w-full">
        <div className="overflow-x-auto scrollbar-hide -mx-1 px-1">
          <TabsList className="bg-empire-dark/50 border border-empire-gold/20 p-1.5 flex w-max min-w-full">
            <TabsTrigger value="perfil" className="px-3 sm:px-6 py-2.5 rounded-lg transition-all duration-300 ease-out flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm whitespace-nowrap data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/25 data-[state=active]:ring-1 data-[state=active]:ring-emerald-400/30 data-[state=active]:scale-[1.02] hover:bg-emerald-600/10">
              <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
              Perfil
            </TabsTrigger>
            <TabsTrigger value="plano" className="px-3 sm:px-6 py-2.5 rounded-lg transition-all duration-300 ease-out flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm whitespace-nowrap data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/25 data-[state=active]:ring-1 data-[state=active]:ring-emerald-400/30 data-[state=active]:scale-[1.02] hover:bg-emerald-600/10">
              <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
              Plano
            </TabsTrigger>
            <TabsTrigger value="seguranca" className="px-3 sm:px-6 py-2.5 rounded-lg transition-all duration-300 ease-out flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm whitespace-nowrap data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/25 data-[state=active]:ring-1 data-[state=active]:ring-emerald-400/30 data-[state=active]:scale-[1.02] hover:bg-emerald-600/10">
              <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
              Segurança
            </TabsTrigger>
            <TabsTrigger value="notificacoes" className="px-3 sm:px-6 py-2.5 rounded-lg transition-all duration-300 ease-out flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm whitespace-nowrap data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/25 data-[state=active]:ring-1 data-[state=active]:ring-emerald-400/30 data-[state=active]:scale-[1.02] hover:bg-emerald-600/10">
              <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
              Notificações
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Aba Perfil */}
        <TabsContent value="perfil" className="space-y-6 mt-6">
          {/* Informações Pessoais */}
          <Card className="empire-card">
            <CardHeader>
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-empire-gold" />
                <CardTitle className="text-empire-gold">Informações Pessoais</CardTitle>
              </div>
              <CardDescription>
                Seus dados básicos de perfil
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Foto de Perfil */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div 
                  className="w-20 h-20 rounded-full overflow-hidden bg-muted flex items-center justify-center cursor-pointer hover:opacity-80 transition-opacity flex-shrink-0"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-10 h-10 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <Label className="text-base font-medium">Foto de Perfil</Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    Clique na foto para alterar. Máximo 5MB.
                  </p>
                  <div className="flex gap-2 mt-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarUpload}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingAvatar}
                    >
                      <Upload className="w-4 h-4 mr-2" />
                      {uploadingAvatar ? "Enviando..." : "Enviar Foto"}
                    </Button>
                    {avatarUrl && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleRemoveAvatar}
                        disabled={uploadingAvatar}
                        className="text-destructive hover:text-destructive"
                      >
                        <X className="w-4 h-4 mr-2" />
                        Remover
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="border-t border-border pt-4">
                <Label htmlFor="fullName">Nome Completo</Label>
                <Input id="fullName" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Digite seu nome completo" className="empire-input" />
                <p className="text-sm text-muted-foreground mt-1">
                  Nome que aparecerá nos seus checkouts
                </p>
              </div>

              <div>
                <Label htmlFor="email">Email</Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    id="email"
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder={user?.email || "seu@email.com"}
                    className="empire-input"
                  />
                  <Button
                    type="button"
                    onClick={handleChangeEmail}
                    disabled={emailLoading || !newEmail || newEmail === user?.email}
                    className="bg-empire-gold text-empire-black hover:bg-empire-gold/90"
                  >
                    {emailLoading ? "Enviando..." : "Alterar Email"}
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  Email atual: <span className="text-empire-light">{user?.email}</span>. Será enviado um link de confirmação para o novo endereço.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Monthly Goal Configuration */}
          <Card className="empire-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-empire-gold">
                <Crown className="w-5 h-5" />
                Meta Mensal
              </CardTitle>
              <CardDescription>
                Defina sua meta de vendas mensal para acompanhar seu progresso no dashboard
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="monthlyGoal">Meta Mensal (Kz)</Label>
                <Input id="monthlyGoal" type="number" min="0" step="0.01" placeholder="Ex: 1000000" value={monthlyGoal} onChange={e => setMonthlyGoal(e.target.value)} className="empire-input" />
                <p className="text-sm text-muted-foreground mt-1">Uma barra de progresso será exibida na sidebar da dashboard</p>
              </div>
            </CardContent>
          </Card>

          {/* Botão Salvar Perfil */}
          <div className="flex justify-end gap-4">
            <Button variant="outline" onClick={() => navigate("/dashboard")} disabled={loading}>
              Cancelar
            </Button>
            <Button onClick={handleSave} className="empire-button" disabled={loading} size="lg">
              <Save className="w-5 h-5 mr-2" />
              {loading ? "Salvando..." : "Salvar Configurações"}
            </Button>
          </div>
        </TabsContent>

        {/* Aba Plano */}
        <TabsContent value="plano" className="space-y-6 mt-6">
          <div className="max-w-2xl">
            {/* Active Plan Banner */}
            {subscription && (hasActivePlan || isPending) && (
              <motion.div 
                className="mb-6"
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
              >
                <ActivePlanBanner
                  planName="Empire Pro"
                  expiresAt={subscription.expires_at || ''}
                  daysRemaining={daysRemaining || 0}
                  status={subscription.status}
                />
              </motion.div>
            )}

            {/* Plan Card */}
            {!hasActivePlan && !isPending && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
              >
                <Card className="relative border-empire-gold/30 shadow-xl bg-card/80 backdrop-blur-sm">
                  {/* Animated Border Trail */}
                  <BorderTrail 
                    className="bg-gradient-to-l from-empire-gold via-empire-gold-light to-transparent"
                    size={80}
                    transition={{
                      repeat: Infinity,
                      duration: 4,
                      ease: "linear",
                    }}
                  />
                  
                  <CardHeader className="text-center pb-4 pt-8 relative z-10">
                    <motion.div 
                      className="mx-auto w-16 h-16 rounded-full bg-empire-gold/10 flex items-center justify-center mb-4 border border-empire-gold/30"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ 
                        type: "spring",
                        stiffness: 260,
                        damping: 20,
                        delay: 0.2 
                      }}
                    >
                      <Crown className="w-8 h-8 text-empire-gold" />
                    </motion.div>
                    <CardTitle className="text-2xl font-bold">Empire Pro</CardTitle>
                    <motion.div 
                      className="mt-4"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.3, duration: 0.4 }}
                    >
                      <span className="text-5xl font-bold text-empire-gold">10.000</span>
                      <span className="text-xl text-muted-foreground ml-2">Kz</span>
                      <p className="text-sm text-muted-foreground mt-1">por mês</p>
                    </motion.div>
                  </CardHeader>
                  
                  <CardContent className="pb-8 relative z-10">
                    <TooltipProvider delayDuration={200}>
                      <div className="space-y-3 mb-8">
                        {PLAN_BENEFITS.map((benefit, index) => (
                          <motion.div 
                            key={index} 
                            className="flex items-center gap-3"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.1 * index + 0.4, duration: 0.3 }}
                          >
                            <div className="w-5 h-5 rounded-full bg-green-500/10 flex items-center justify-center flex-shrink-0">
                              <Check className="w-3.5 h-3.5 text-green-500" />
                            </div>
                            {benefit.tooltip ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="text-sm cursor-help hover:text-empire-gold transition-colors">
                                    {benefit.text}
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent side="right" className="z-[100]">
                                  <p>{benefit.tooltip}</p>
                                </TooltipContent>
                              </Tooltip>
                            ) : (
                              <span className="text-sm">{benefit.text}</span>
                            )}
                          </motion.div>
                        ))}
                      </div>
                    </TooltipProvider>
                    
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 1.2, duration: 0.4 }}
                    >
                      <Button 
                        onClick={() => window.open(CHECKOUT_URL, '_blank')}
                        className="w-full h-12 text-base font-semibold bg-empire-gold hover:bg-empire-gold-light text-empire-black transition-all duration-300 hover:scale-[1.02] hover:shadow-lg hover:shadow-empire-gold/20"
                      >
                        Ativar Plano
                        <ExternalLink className="w-4 h-4 ml-2" />
                      </Button>
                      
                      <p className="text-xs text-center text-muted-foreground mt-4">
                        Pagamento seguro via Multicaixa Express
                      </p>
                    </motion.div>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {/* Already has active plan */}
            {hasActivePlan && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
              >
                <Card className="relative border-green-500/30 overflow-hidden">
                  <BorderTrail 
                    className="bg-gradient-to-l from-green-500 via-green-400 to-transparent"
                    size={60}
                    transition={{
                      repeat: Infinity,
                      duration: 5,
                      ease: "linear",
                    }}
                  />
                  <CardContent className="pt-8 pb-8 text-center relative z-10">
                    <motion.div 
                      className="mx-auto w-16 h-16 rounded-full bg-green-500/10 flex items-center justify-center mb-4"
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ 
                        type: "spring",
                        stiffness: 260,
                        damping: 20,
                        delay: 0.2 
                      }}
                    >
                      <Check className="w-8 h-8 text-green-500" />
                    </motion.div>
                    <h2 className="text-xl font-bold mb-2">Plano Ativo</h2>
                    <p className="text-muted-foreground">
                      Você tem acesso a todas as funcionalidades do Empire Checkout.
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            )}
          </div>
        </TabsContent>

        {/* Aba Segurança */}
        <TabsContent value="seguranca" className="space-y-6 mt-6">
          {/* Alterar Senha */}
          <Card className="empire-card">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-empire-gold" />
                <CardTitle className="text-empire-gold">Alterar Senha</CardTitle>
              </div>
              <CardDescription>
                Atualize sua senha de acesso à plataforma
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="currentPassword">Senha Atual</Label>
                <div className="relative">
                  <Input id="currentPassword" type={showCurrentPassword ? "text" : "password"} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Digite sua senha atual" className="empire-input pr-10" />
                  <button type="button" onClick={() => setShowCurrentPassword(!showCurrentPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <Label htmlFor="newPassword">Nova Senha</Label>
                <div className="relative">
                  <Input id="newPassword" type={showNewPassword ? "text" : "password"} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Digite a nova senha" className="empire-input pr-10" />
                  <button type="button" onClick={() => setShowNewPassword(!showNewPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  Mínimo de 6 caracteres
                </p>
              </div>

              <div>
                <Label htmlFor="confirmPassword">Confirmar Nova Senha</Label>
                <div className="relative">
                  <Input id="confirmPassword" type={showConfirmPassword ? "text" : "password"} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Confirme a nova senha" className="empire-input pr-10" />
                  <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button onClick={handleChangePassword} className="empire-button" disabled={passwordLoading}>
                  <Lock className="w-4 h-4 mr-2" />
                  {passwordLoading ? "Atualizando..." : "Atualizar Senha"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Autenticação de Dois Fatores */}
          <Card className="empire-card">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-empire-gold" />
                <CardTitle className="text-empire-gold">Autenticação de Dois Fatores</CardTitle>
              </div>
              <CardDescription>
                Adicione uma camada extra de segurança à sua conta
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between p-4 bg-muted/30 rounded-lg">
                <div>
                  <p className="font-medium">Ativar 2FA</p>
                  <p className="text-sm text-muted-foreground">
                    Em breve disponível
                  </p>
                </div>
                <Switch disabled />
              </div>
            </CardContent>
          </Card>

          {/* Sessões Ativas */}
          <Card className="empire-card">
            <CardHeader>
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-empire-gold" />
                <CardTitle className="text-empire-gold">Sessão Atual</CardTitle>
              </div>
              <CardDescription>
                Informações da sua sessão ativa
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between p-4 bg-muted/30 rounded-lg">
                <div>
                  <p className="font-medium">{user?.email}</p>
                  <p className="text-sm text-muted-foreground">
                    Sessão iniciada • Dispositivo atual
                  </p>
                </div>
                <span className="text-xs bg-emerald-600/20 text-emerald-400 px-2 py-1 rounded">
                  Ativa
                </span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Aba Notificações */}
        <TabsContent value="notificacoes" className="space-y-6 mt-6">
          <Card className="empire-card">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-empire-gold" />
                <CardTitle className="text-empire-gold">Notificações Push</CardTitle>
              </div>
              <CardDescription>
                Receba notificações de vendas diretamente no seu telemóvel ou computador
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Browser not supported */}
              {!isSupported && (
                <div className="flex items-start gap-3 p-4 bg-muted/30 rounded-lg border border-border">
                  <AlertTriangle className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-medium text-sm">Browser não suportado</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      O seu browser não suporta notificações push. Use Chrome, Firefox, Edge ou Safari (iOS 16.4+).
                    </p>
                  </div>
                </div>
              )}

              {/* Permission denied */}
              {isSupported && permission === 'denied' && (
                <div className="flex items-start gap-3 p-4 bg-destructive/10 rounded-lg border border-destructive/30">
                  <XCircle className="w-5 h-5 text-destructive mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-medium text-sm">Permissão bloqueada</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      As notificações estão bloqueadas para este site. Para ativar, vá às definições do seu browser e permita notificações para este domínio.
                    </p>
                  </div>
                </div>
              )}

              {/* Main toggle */}
              {isSupported && permission !== 'denied' && (
                <div className="flex items-center justify-between p-4 bg-muted/20 rounded-lg border border-border">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${isSubscribed ? 'bg-emerald-500/10' : 'bg-muted'}`}>
                      <Smartphone className={`w-5 h-5 ${isSubscribed ? 'text-emerald-500' : 'text-muted-foreground'}`} />
                    </div>
                    <div>
                      <p className="font-medium">Notificações Push</p>
                      <p className="text-sm text-muted-foreground">
                        {isSubscribed
                          ? 'Ativas neste dispositivo'
                          : 'Desativadas neste dispositivo'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {isSubscribed && (
                      <span className="text-xs font-medium text-emerald-500 bg-emerald-500/10 px-2.5 py-1 rounded-full flex items-center gap-1.5">
                        <CheckCircle2 className="w-3 h-3" />
                        Ativo
                      </span>
                    )}
                    <Switch
                      checked={isSubscribed}
                      onCheckedChange={handlePushToggle}
                      disabled={pushLoading}
                    />
                  </div>
                </div>
              )}

              {/* Test notification button */}
              {isSubscribed && (
                <div className="flex items-center justify-between p-4 bg-muted/10 rounded-lg border border-border/50">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-empire-gold/10 flex items-center justify-center flex-shrink-0">
                      <Send className="w-4 h-4 text-empire-gold" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">Testar notificação</p>
                      <p className="text-xs text-muted-foreground">Envia uma notificação push de teste para este dispositivo</p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleTestNotification}
                    disabled={testingNotif}
                    className="flex-shrink-0 ml-3 border-empire-gold/30 text-empire-gold hover:bg-empire-gold/10"
                  >
                    {testingNotif ? (
                      <>
                        <span className="animate-spin mr-2">⏳</span>
                        A enviar...
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5 mr-2" />
                        Testar
                      </>
                    )}
                  </Button>
                </div>
              )}

              {/* Notification type preferences */}
              <div className="space-y-3">
                <p className="text-sm font-medium text-muted-foreground uppercase tracking-wide">Tipos de notificação</p>
                <div className="grid gap-3">
                  {/* Venda aprovada */}
                  <div className="flex items-center justify-between p-4 rounded-lg bg-muted/10 border border-border/50">
                    <div className="flex items-center gap-3">
                      <span className="text-xl">💰</span>
                      <div>
                        <p className="text-sm font-medium">Venda aprovada</p>
                        <p className="text-xs text-muted-foreground">Quando um comprovante é validado e aprovado</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                      {notifVendaAprovada ? (
                        <span className="text-xs font-medium text-emerald-500 hidden sm:inline">Ativo</span>
                      ) : (
                        <span className="text-xs font-medium text-muted-foreground hidden sm:inline">Inativo</span>
                      )}
                      <Switch
                        checked={notifVendaAprovada}
                        onCheckedChange={(val) => handleNotifPrefChange('notif_venda_aprovada', val)}
                        disabled={savingNotifPrefs}
                      />
                    </div>
                  </div>

                  {/* Venda pendente */}
                  <div className="flex items-center justify-between p-4 rounded-lg bg-muted/10 border border-border/50">
                    <div className="flex items-center gap-3">
                      <span className="text-xl">🔔</span>
                      <div>
                        <p className="text-sm font-medium">Venda pendente</p>
                        <p className="text-xs text-muted-foreground">Quando um cliente submete um pedido de pagamento</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                      {notifVendaPendente ? (
                        <span className="text-xs font-medium text-emerald-500 hidden sm:inline">Ativo</span>
                      ) : (
                        <span className="text-xs font-medium text-muted-foreground hidden sm:inline">Inativo</span>
                      )}
                      <Switch
                        checked={notifVendaPendente}
                        onCheckedChange={(val) => handleNotifPrefChange('notif_venda_pendente', val)}
                        disabled={savingNotifPrefs}
                      />
                    </div>
                  </div>

                  {/* Pop-up de saída aceito */}
                  <div className="flex items-center justify-between p-4 rounded-lg bg-muted/10 border border-border/50">
                    <div className="flex items-center gap-3">
                      <span className="text-xl">🎁</span>
                      <div>
                        <p className="text-sm font-medium">Pop-up de saída aceito</p>
                        <p className="text-xs text-muted-foreground">Quando um cliente aceita o desconto do pop-up de saída</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                      {notifExitPopupAceito ? (
                        <span className="text-xs font-medium text-emerald-500 hidden sm:inline">Ativo</span>
                      ) : (
                        <span className="text-xs font-medium text-muted-foreground hidden sm:inline">Inativo</span>
                      )}
                      <Switch
                        checked={notifExitPopupAceito}
                        onCheckedChange={(val) => handleNotifPrefChange('notif_exit_popup_aceito', val)}
                        disabled={savingNotifPrefs}
                      />
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  As preferências acima aplicam-se quando as notificações push estão ativas neste dispositivo.
                </p>
              </div>

              {/* iOS PWA tip */}
              <div className="flex items-start gap-3 p-4 bg-blue-500/5 rounded-lg border border-blue-500/20">
                <Bell className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-blue-400">Utilizador iOS (Safari)?</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Para receber notificações no iPhone/iPad, adicione esta app ao ecrã inicial: toque em <strong>Partilhar</strong> → <strong>Adicionar ao Ecrã de Início</strong>. Requer iOS 16.4 ou superior.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

      </Tabs>
    </PageTransition>;
};
export default Settings;
export const Route = createFileRoute("/_authenticated/dashboard/configuracoes")({
  ssr: false,
  head: () => ({ meta: [{ title: "Configurações | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Configurações | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Settings,
});
