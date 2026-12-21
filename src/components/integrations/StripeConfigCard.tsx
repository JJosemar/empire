import { invokeEmpire } from "@/lib/empire-invoke";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Loader2, Eye, EyeOff, Copy, Check, ExternalLink, AlertTriangle, Plug,
  CheckCircle2, XCircle, Plus, Star, Trash2, Pencil, ArrowLeft,
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const SUPABASE_PROJECT_ID = "dksateditljqurkwvvyg";
const STRIPE_WEBHOOK_URL_BASE = `https://${SUPABASE_PROJECT_ID}.supabase.co/functions/v1/stripe-webhook`;

interface StripeConfig {
  id: string;
  label: string | null;
  publishable_key: string;
  secret_key: string;
  webhook_secret: string | null;
  default_currency: string;
  active: boolean;
  is_default: boolean;
  last_sync: string | null;
  created_at?: string;
}

const cache: { loaded: boolean; userId: string | null; data: StripeConfig[] } = {
  loaded: false, userId: null, data: [],
};

const maskKey = (k: string) => {
  if (!k) return "";
  if (k.length <= 12) return k;
  return `${k.slice(0, 8)}…${k.slice(-4)}`;
};

const emptyForm = {
  label: "",
  publishable_key: "",
  secret_key: "",
  webhook_secret: "",
  default_currency: "USD",
  active: true,
  is_default: false,
};

export const StripeConfigCard = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const initial = cache.loaded && cache.userId === user?.id ? cache.data : [];
  const [loading, setLoading] = useState(!cache.loaded);
  const [accounts, setAccounts] = useState<StripeConfig[]>(initial);
  const [view, setView] = useState<"list" | "form">("list");
  const [editing, setEditing] = useState<StripeConfig | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [showWebhook, setShowWebhook] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<
    | { ok: true; mode: string; account_id: string; business_name: string | null; country: string; default_currency: string; charges_enabled: boolean; payouts_enabled: boolean }
    | { ok: false; error: string }
    | null
  >(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean; title: string; description: React.ReactNode;
    confirmText?: string; variant?: "default" | "destructive";
    resolve?: (v: boolean) => void;
  }>({ open: false, title: "", description: "" });

  const askConfirm = (opts: { title: string; description: React.ReactNode; confirmText?: string; variant?: "default" | "destructive" }) =>
    new Promise<boolean>((resolve) => setConfirmDialog({ open: true, ...opts, resolve }));

  useEffect(() => {
    if (!user) return;
    if (!cache.loaded || cache.userId !== user.id) load();
  }, [user]);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("stripe_config")
      .select("*")
      .eq("user_id", user!.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true });
    const list = (data as StripeConfig[] | null) ?? [];
    setAccounts(list);
    cache.loaded = true; cache.userId = user!.id; cache.data = list;
    setLoading(false);
  };

  const openNew = () => {
    setEditing(null);
    setForm({ ...emptyForm, is_default: accounts.length === 0 });
    setTestResult(null);
    setView("form");
  };

  const openEdit = (acc: StripeConfig) => {
    setEditing(acc);
    setForm({
      label: acc.label || "",
      publishable_key: acc.publishable_key,
      secret_key: acc.secret_key,
      webhook_secret: acc.webhook_secret || "",
      default_currency: acc.default_currency,
      active: acc.active,
      is_default: acc.is_default,
    });
    setTestResult(null);
    setView("form");
  };

  const handleTest = async () => {
    if (!form.secret_key.startsWith("sk_")) {
      toast({ title: "Secret Key inválida", description: "Deve começar por 'sk_test_' ou 'sk_live_'.", variant: "destructive" });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const { data, error } = await invokeEmpire("stripe-test-connection", {
        body: { secret_key: form.secret_key.trim() },
      });
      if (error) throw error;
      setTestResult(data);
      if (data?.ok) toast({ title: "✅ Conexão OK", description: `Conta: ${data.account_id}` });
      else toast({ title: "Falha na conexão", description: data?.error || "Erro", variant: "destructive" });
    } catch (e) {
      const msg = (e as Error).message;
      setTestResult({ ok: false, error: msg });
      toast({ title: "Erro ao testar", description: msg, variant: "destructive" });
    } finally { setTesting(false); }
  };

  const handleSave = async () => {
    const pk = form.publishable_key.trim();
    const sk = form.secret_key.trim();

    if (!pk.startsWith("pk_") || !sk.startsWith("sk_")) {
      toast({ title: "Chaves inválidas", description: "Publishable deve começar por 'pk_' e Secret por 'sk_'.", variant: "destructive" });
      return;
    }
    const pkMode = pk.startsWith("pk_test_") ? "test" : pk.startsWith("pk_live_") ? "live" : null;
    const skMode = sk.startsWith("sk_test_") ? "test" : sk.startsWith("sk_live_") ? "live" : null;
    if (!pkMode || !skMode) {
      toast({ title: "Formato desconhecido", description: "Use 'pk_test_/pk_live_' e 'sk_test_/sk_live_'.", variant: "destructive" });
      return;
    }
    if (pkMode !== skMode) {
      toast({ title: "Modos incompatíveis", description: `PK em ${pkMode.toUpperCase()} e SK em ${skMode.toUpperCase()}.`, variant: "destructive" });
      return;
    }

    setSaving(true);

    let verification: typeof testResult = null;
    try {
      const { data, error } = await invokeEmpire("stripe-test-connection", { body: { secret_key: sk } });
      if (error) throw error;
      verification = data;
      setTestResult(data);
    } catch (e) {
      setSaving(false);
      toast({ title: "Não foi possível verificar", description: (e as Error).message, variant: "destructive" });
      return;
    }

    if (!verification || verification.ok !== true) {
      setSaving(false);
      toast({
        title: "Credenciais rejeitadas",
        description: (verification && "error" in verification && verification.error) || "Chave não aceite.",
        variant: "destructive",
      });
      return;
    }

    const acctCurrency = (verification.default_currency || "").toUpperCase();
    const formCurrency = form.default_currency.toUpperCase();
    if (acctCurrency && acctCurrency !== formCurrency) {
      const proceed = await askConfirm({
        title: "Moedas diferentes",
        description: <>A moeda da conta é <strong>{acctCurrency}</strong> mas escolheste <strong>{formCurrency}</strong>. Continuar?</>,
        confirmText: "Continuar",
      });
      if (!proceed) { setSaving(false); return; }
    }
    if (!verification.charges_enabled) {
      const proceed = await askConfirm({
        title: "Cobranças não ativadas",
        description: <>A conta ainda <strong>não tem cobranças ativadas</strong>. Os pagamentos serão recusados até completares o onboarding.</>,
        confirmText: "Guardar mesmo assim",
        variant: "destructive",
      });
      if (!proceed) { setSaving(false); return; }
    }

    const payload = {
      user_id: user!.id,
      label: form.label.trim() || (verification.business_name || `Conta ${verification.account_id.slice(-6)}`),
      publishable_key: pk,
      secret_key: sk,
      webhook_secret: form.webhook_secret.trim() || null,
      default_currency: form.default_currency,
      active: form.active,
      is_default: form.is_default || accounts.length === 0,
    };

    const { error } = editing
      ? await supabase.from("stripe_config").update(payload).eq("id", editing.id)
      : await supabase.from("stripe_config").insert(payload);

    setSaving(false);
    if (error) {
      toast({ title: "Erro ao guardar", description: error.message, variant: "destructive" });
      return;
    }
    toast({
      title: editing ? "✅ Conta atualizada" : "✅ Conta adicionada",
      description: `Conta ${verification.account_id} · ${verification.mode === "test" ? "Teste" : "Live"}`,
    });
    await load();
    setView("list");
  };

  const handleDelete = async (acc: StripeConfig) => {
    const ok = await askConfirm({
      title: "Remover esta conta Stripe?",
      description: <>Os checkouts que usam <strong>{acc.label || maskKey(acc.publishable_key)}</strong> deixarão de funcionar.</>,
      confirmText: "Remover",
      variant: "destructive",
    });
    if (!ok) return;
    const { error } = await supabase.from("stripe_config").delete().eq("id", acc.id);
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Conta removida" });
    await load();
  };

  const setAsDefault = async (acc: StripeConfig) => {
    const { error } = await supabase.from("stripe_config").update({ is_default: true }).eq("id", acc.id);
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    toast({ title: "✅ Conta padrão atualizada", description: acc.label || maskKey(acc.publishable_key) });
    await load();
  };

  const toggleActive = async (acc: StripeConfig, value: boolean) => {
    const { error } = await supabase.from("stripe_config").update({ active: value }).eq("id", acc.id);
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    await load();
  };

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  if (loading) {
    return (
      <Card className="border-primary/20 bg-empire-dark/30">
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </CardContent>
      </Card>
    );
  }

  // ===== LIST VIEW =====
  if (view === "list") {
    return (
      <div className="space-y-6">
        <Card className="border-primary/20 bg-empire-dark/30">
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <CardTitle className="flex items-center gap-2 text-primary">
                  🌍 Stripe — Pagamentos Internacionais
                </CardTitle>
                <CardDescription className="mt-1">
                  Gere uma ou várias contas Stripe. A conta marcada como <strong>padrão</strong> é usada por defeito; podes escolher outra em cada checkout.
                </CardDescription>
              </div>
              <Button onClick={openNew} className="shrink-0">
                <Plus className="h-4 w-4 mr-2" /> Nova conta
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {accounts.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-primary/20 rounded-md">
                <p className="text-muted-foreground mb-4">Ainda não tens nenhuma conta Stripe ligada.</p>
                <Button onClick={openNew}>
                  <Plus className="h-4 w-4 mr-2" /> Adicionar primeira conta
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {accounts.map((acc) => {
                  const isTest = acc.secret_key.startsWith("sk_test_");
                  return (
                    <div key={acc.id} className="border border-primary/10 rounded-md p-4 bg-empire-dark/40 space-y-3">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold truncate max-w-[260px]">
                              {acc.label || `Conta ${acc.id.slice(0, 6)}`}
                            </p>
                            {acc.is_default && (
                              <Badge className="bg-primary text-primary-foreground gap-1">
                                <Star className="h-3 w-3" /> Padrão
                              </Badge>
                            )}
                            {acc.active ? (
                              <Badge className="bg-emerald-600">Ativa</Badge>
                            ) : (
                              <Badge variant="outline">Inativa</Badge>
                            )}
                            {isTest && (
                              <Badge variant="outline" className="border-amber-500 text-amber-500">Teste</Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground font-mono mt-1 truncate">
                            {maskKey(acc.publishable_key)} · {acc.default_currency}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Switch checked={acc.active} onCheckedChange={(v) => toggleActive(acc, v)} />
                          {!acc.is_default && (
                            <Button size="sm" variant="outline" onClick={() => setAsDefault(acc)}>
                              <Star className="h-3.5 w-3.5 mr-1" /> Tornar padrão
                            </Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => openEdit(acc)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleDelete(acc)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="shrink-0">Webhook:</span>
                        <code className="truncate flex-1 bg-empire-dark/60 px-2 py-1 rounded font-mono">
                          {`${STRIPE_WEBHOOK_URL_BASE}?user_id=${user?.id}&account_id=${acc.id}`}
                        </code>
                        <Button
                          size="sm" variant="ghost"
                          onClick={() => copyText(`${STRIPE_WEBHOOK_URL_BASE}?user_id=${user?.id}&account_id=${acc.id}`, acc.id)}
                        >
                          {copied === acc.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>


        <ConfirmDialog state={confirmDialog} setState={setConfirmDialog} />
      </div>
    );
  }

  // ===== FORM VIEW =====
  const isTestMode = form.secret_key.startsWith("sk_test_");
  const webhookUrl = editing
    ? `${STRIPE_WEBHOOK_URL_BASE}?user_id=${user?.id}&account_id=${editing.id}`
    : `${STRIPE_WEBHOOK_URL_BASE}?user_id=${user?.id}`;

  return (
    <div className="space-y-6">
      <Card className="border-primary/20 bg-empire-dark/30">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <Button variant="ghost" size="sm" onClick={() => setView("list")} className="mb-2 -ml-2">
                <ArrowLeft className="h-4 w-4 mr-1" /> Voltar à lista
              </Button>
              <CardTitle className="flex items-center gap-2 text-primary">
                {editing ? "Editar conta Stripe" : "Nova conta Stripe"}
                {isTestMode && form.secret_key && <Badge variant="outline" className="border-amber-500 text-amber-500">Modo Teste</Badge>}
              </CardTitle>
              <CardDescription className="mt-1">
                Aceita Visa, Mastercard, Apple Pay e Google Pay. Confirmação automática.
              </CardDescription>
            </div>
            <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <Alert className="border-primary/30 bg-primary/5">
            <AlertTriangle className="h-4 w-4 text-primary" />
            <AlertDescription className="text-sm">
              Obtenha as chaves em{" "}
              <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noopener noreferrer" className="text-primary underline inline-flex items-center gap-1">
                dashboard.stripe.com/apikeys <ExternalLink className="h-3 w-3" />
              </a>.
            </AlertDescription>
          </Alert>

          <div className="space-y-2">
            <Label htmlFor="label">Nome da conta</Label>
            <Input
              id="label"
              placeholder="Ex.: Conta principal · USA"
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">Apenas para identificares. Se vazio, usamos o nome da empresa devolvido pela Stripe.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pk">Publishable Key *</Label>
            <Input id="pk" placeholder="pk_test_... ou pk_live_..." value={form.publishable_key}
              onChange={(e) => setForm({ ...form, publishable_key: e.target.value })} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="sk">Secret Key *</Label>
            <div className="relative">
              <Input id="sk" type={showSecret ? "text" : "password"} placeholder="sk_test_... ou sk_live_..."
                value={form.secret_key}
                onChange={(e) => setForm({ ...form, secret_key: e.target.value })}
                className="pr-10" />
              <button type="button" onClick={() => setShowSecret(!showSecret)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Moeda por defeito</Label>
            <Select value={form.default_currency} onValueChange={(v) => setForm({ ...form, default_currency: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="USD">USD — Dólar Americano</SelectItem>
                <SelectItem value="EUR">EUR — Euro</SelectItem>
                <SelectItem value="GBP">GBP — Libra</SelectItem>
                <SelectItem value="BRL">BRL — Real</SelectItem>
                <SelectItem value="CAD">CAD — Dólar Canadiano</SelectItem>
                <SelectItem value="AUD">AUD — Dólar Australiano</SelectItem>
                <SelectItem value="AED">AED — Dirham UAE</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between border border-primary/10 rounded-md p-3">
            <div>
              <Label className="cursor-pointer">Marcar como conta padrão</Label>
              <p className="text-xs text-muted-foreground">Usada por todos os checkouts internacionais que não escolham conta específica.</p>
            </div>
            <Switch
              checked={form.is_default || accounts.length === 0}
              disabled={accounts.length === 0}
              onCheckedChange={(v) => setForm({ ...form, is_default: v })}
            />
          </div>

          <Button type="button" variant="outline" onClick={handleTest} disabled={testing || !form.secret_key} className="w-full border-primary/40">
            {testing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plug className="h-4 w-4 mr-2" />}
            Testar conexão Stripe
          </Button>

          {testResult && (
            <Alert className={testResult.ok ? "border-emerald-500/40 bg-emerald-500/5" : "border-destructive/40 bg-destructive/5"}>
              {testResult.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <XCircle className="h-4 w-4 text-destructive" />}
              <AlertDescription className="text-sm">
                {testResult.ok === true ? (
                  <div className="space-y-1">
                    <p className="font-semibold text-emerald-500">Conexão OK · Modo {testResult.mode === "test" ? "Teste" : "Live"}</p>
                    <p className="text-xs text-muted-foreground">Conta: <code className="text-xs">{testResult.account_id}</code>{testResult.business_name && <> · {testResult.business_name}</>}</p>
                    <p className="text-xs text-muted-foreground">País: {testResult.country} · Moeda padrão: {testResult.default_currency}</p>
                    <p className="text-xs text-muted-foreground">Cobranças: {testResult.charges_enabled ? "✅" : "❌"} · Payouts: {testResult.payouts_enabled ? "✅" : "❌"}</p>
                  </div>
                ) : <span className="text-destructive">{(testResult as { ok: false; error: string }).error}</span>}
              </AlertDescription>
            </Alert>
          )}

          <div className="flex gap-2">
            <Button onClick={handleSave} disabled={saving} className="flex-1">
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editing ? "Atualizar conta" : "Adicionar conta"}
            </Button>
            <Button variant="outline" onClick={() => setView("list")}>Cancelar</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-primary/20 bg-empire-dark/30">
        <CardHeader>
          <CardTitle className="text-base">🔔 Webhook Stripe</CardTitle>
          <CardDescription>
            {editing
              ? "Cole este URL no Stripe Dashboard para receber eventos desta conta."
              : "Após guardar a conta, este URL será gerado para configurares no Stripe."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>URL do Webhook</Label>
            <div className="flex gap-2">
              <Input value={webhookUrl} readOnly className="font-mono text-xs" />
              <Button type="button" size="icon" variant="outline" onClick={() => copyText(webhookUrl, "webhook")}>
                {copied === "webhook" ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          <div className="space-y-2 text-sm text-muted-foreground bg-empire-dark/50 p-3 rounded-md border border-primary/10">
            <p className="font-semibold text-foreground">Passos no Stripe:</p>
            <ol className="list-decimal list-inside space-y-1">
              <li>Vá a <a href="https://dashboard.stripe.com/webhooks" target="_blank" rel="noopener noreferrer" className="text-primary underline">dashboard.stripe.com/webhooks</a></li>
              <li>Clique em <strong>"Add endpoint"</strong> e cole o URL acima</li>
              <li>Selecione os eventos recomendados e copie o <strong>Signing secret</strong></li>
            </ol>
          </div>

          <div className="space-y-2 bg-empire-dark/50 p-3 rounded-md border border-primary/10">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">📋 Eventos recomendados</p>
              <Button type="button" size="sm" variant="outline"
                onClick={() => {
                  const list = [
                    'checkout.session.completed','checkout.session.expired',
                    'checkout.session.async_payment_succeeded','checkout.session.async_payment_failed',
                    'payment_intent.succeeded','payment_intent.payment_failed',
                    'charge.refunded','charge.dispute.created',
                  ].join('\n');
                  copyText(list, "events");
                  toast({ title: '📋 Lista copiada' });
                }}>
                <Copy className="h-3.5 w-3.5 mr-1" /> Copiar lista
              </Button>
            </div>
            <pre className="text-xs text-muted-foreground font-mono whitespace-pre leading-5 overflow-x-auto">
{`checkout.session.completed
checkout.session.expired
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
payment_intent.succeeded
payment_intent.payment_failed
charge.refunded
charge.dispute.created`}
            </pre>
          </div>

          {!form.webhook_secret && form.secret_key.startsWith('sk_live_') && (
            <Alert className="border-destructive/50 bg-destructive/10">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <AlertDescription className="text-sm text-destructive">
                <strong>Webhook Secret obrigatório em modo Live.</strong>
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="ws">Webhook Signing Secret</Label>
            <div className="relative">
              <Input id="ws" type={showWebhook ? "text" : "password"} placeholder="whsec_..."
                value={form.webhook_secret}
                onChange={(e) => setForm({ ...form, webhook_secret: e.target.value })}
                className="pr-10" />
              <button type="button" onClick={() => setShowWebhook(!showWebhook)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showWebhook ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog state={confirmDialog} setState={setConfirmDialog} />
    </div>
  );
};

const ConfirmDialog = ({ state, setState }: any) => (
  <AlertDialog
    open={state.open}
    onOpenChange={(open) => {
      if (!open) {
        state.resolve?.(false);
        setState((p: any) => ({ ...p, open: false }));
      }
    }}
  >
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle className="flex items-center gap-2">
          <AlertTriangle className={state.variant === "destructive" ? "h-5 w-5 text-destructive" : "h-5 w-5 text-primary"} />
          {state.title}
        </AlertDialogTitle>
        <AlertDialogDescription asChild>
          <div className="text-sm text-muted-foreground">{state.description}</div>
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel onClick={() => { state.resolve?.(false); setState((p: any) => ({ ...p, open: false })); }}>
          Cancelar
        </AlertDialogCancel>
        <AlertDialogAction
          className={state.variant === "destructive" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
          onClick={() => { state.resolve?.(true); setState((p: any) => ({ ...p, open: false })); }}>
          {state.confirmText || "Confirmar"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
