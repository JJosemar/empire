import { invokeEmpire } from "@/lib/empire-invoke";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Loader2, Eye, EyeOff, Plus, Star, Trash2, Pencil, ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import paystackLogoAsset from "@/assets/paystack-logo.webp.asset.json";
const paystackLogo = paystackLogoAsset.url;

interface PaystackConfig {
  id: string;
  label: string | null;
  public_key: string | null;
  secret_key: string;
  default_currency: string;
  active: boolean;
  is_default: boolean;
}

const CURRENCIES = ["ZAR", "USD", "GHS", "NGN", "KES", "EGP"];
const mask = (k: string) => (!k ? "" : k.length <= 12 ? k : `${k.slice(0, 8)}…${k.slice(-4)}`);

const empty = { label: "", public_key: "", secret_key: "", default_currency: "ZAR", active: true, is_default: false };

export const PaystackConfigCard = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<PaystackConfig[]>([]);
  const [view, setView] = useState<"list" | "form">("list");
  const [editing, setEditing] = useState<PaystackConfig | null>(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; mode?: string; currencies?: string[]; error?: string } | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("paystack_config" as any)
      .select("*")
      .eq("user_id", user.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true });
    setAccounts((data as any) ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, [user]);

  const openNew = () => {
    setEditing(null);
    setForm({ ...empty, is_default: accounts.length === 0 });
    setTestResult(null);
    setView("form");
  };
  const openEdit = (a: PaystackConfig) => {
    setEditing(a);
    setForm({
      label: a.label || "",
      public_key: a.public_key || "",
      secret_key: a.secret_key,
      default_currency: a.default_currency,
      active: a.active,
      is_default: a.is_default,
    });
    setTestResult(null);
    setView("form");
  };

  const handleTest = async () => {
    if (!form.secret_key.startsWith("sk_")) {
      toast({ title: "Secret Key inválida", description: "Deve começar por 'sk_'.", variant: "destructive" });
      return;
    }
    setTesting(true); setTestResult(null);
    try {
      const { data, error } = await invokeEmpire("paystack-test-connection", { body: { secret_key: form.secret_key.trim() } });
      if (error) throw error;
      setTestResult(data);
      if (data?.ok) toast({ title: "✅ Paystack OK", description: `Modo: ${data.mode} · Moedas: ${(data.currencies || []).join(", ") || "—"}` });
      else toast({ title: "Falha", description: data?.error || "Erro", variant: "destructive" });
    } catch (e) {
      setTestResult({ ok: false, error: (e as Error).message });
      toast({ title: "Erro ao testar", description: (e as Error).message, variant: "destructive" });
    } finally { setTesting(false); }
  };

  const handleSave = async () => {
    const sk = form.secret_key.trim();
    if (!sk.startsWith("sk_")) {
      toast({ title: "Secret Key inválida", description: "Deve começar por 'sk_'.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { data: t } = await invokeEmpire("paystack-test-connection", { body: { secret_key: sk } });
    if (!t?.ok) {
      setSaving(false);
      toast({ title: "Credenciais rejeitadas", description: t?.error || "Chave não aceite.", variant: "destructive" });
      return;
    }
    const payload = {
      user_id: user!.id,
      label: form.label.trim() || `Paystack ${t.mode === "test" ? "Teste" : "Live"}`,
      public_key: form.public_key.trim() || null,
      secret_key: sk,
      default_currency: form.default_currency,
      active: form.active,
      is_default: form.is_default || accounts.length === 0,
    };
    const { error } = editing
      ? await supabase.from("paystack_config" as any).update(payload).eq("id", editing.id)
      : await supabase.from("paystack_config" as any).insert(payload);
    setSaving(false);
    if (error) { toast({ title: "Erro ao guardar", description: error.message, variant: "destructive" }); return; }
    toast({ title: editing ? "✅ Conta atualizada" : "✅ Conta adicionada" });
    await load(); setView("list");
  };

  const handleDelete = async (a: PaystackConfig) => {
    if (!confirm(`Remover "${a.label || mask(a.secret_key)}"?`)) return;
    const { error } = await supabase.from("paystack_config" as any).delete().eq("id", a.id);
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Conta removida" }); await load();
  };
  const setDefault = async (a: PaystackConfig) => {
    await supabase.from("paystack_config" as any).update({ is_default: true }).eq("id", a.id);
    toast({ title: "✅ Conta padrão atualizada" }); await load();
  };
  const toggleActive = async (a: PaystackConfig, v: boolean) => {
    await supabase.from("paystack_config" as any).update({ active: v }).eq("id", a.id);
    await load();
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

  if (view === "list") {
    return (
      <Card className="border-primary/20 bg-empire-dark/30">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0 flex items-center gap-3">
              <img src={paystackLogo} alt="Paystack" className="h-10 w-10 rounded object-cover" />
              <div>
                <CardTitle className="text-primary">Paystack</CardTitle>
                <CardDescription className="mt-1">ZAR, USD, GHS, NGN e outras moedas africanas.</CardDescription>
              </div>
            </div>
            <Button onClick={openNew} className="shrink-0"><Plus className="h-4 w-4 mr-2" />Nova conta</Button>
          </div>
        </CardHeader>
        <CardContent>
          {accounts.length === 0 ? (
            <div className="text-center py-10 border border-dashed border-primary/20 rounded-md">
              <p className="text-muted-foreground mb-4">Ainda não tens nenhuma conta Paystack ligada.</p>
              <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" />Adicionar primeira conta</Button>
            </div>
          ) : (
            <div className="space-y-3">
              {accounts.map(a => {
                const isTest = a.secret_key.startsWith("sk_test_");
                return (
                  <div key={a.id} className="border border-primary/10 rounded-md p-4 bg-empire-dark/40">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold truncate max-w-[260px]">{a.label || `Conta ${a.id.slice(0, 6)}`}</p>
                          {a.is_default && <Badge className="bg-primary text-primary-foreground gap-1"><Star className="h-3 w-3" />Padrão</Badge>}
                          {a.active ? <Badge className="bg-emerald-600">Ativa</Badge> : <Badge variant="outline">Inativa</Badge>}
                          {isTest && <Badge variant="outline" className="border-amber-500 text-amber-500">Teste</Badge>}
                        </div>
                        <p className="text-xs text-muted-foreground font-mono mt-1 truncate">{mask(a.secret_key)} · {a.default_currency}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch checked={a.active} onCheckedChange={(v) => toggleActive(a, v)} />
                        {!a.is_default && <Button size="sm" variant="outline" onClick={() => setDefault(a)}><Star className="h-3.5 w-3.5 mr-1" />Padrão</Button>}
                        <Button size="sm" variant="outline" onClick={() => openEdit(a)}><Pencil className="h-3.5 w-3.5" /></Button>
                        <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleDelete(a)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // FORM
  return (
    <Card className="border-primary/20 bg-empire-dark/30">
      <CardHeader>
        <Button variant="ghost" size="sm" onClick={() => setView("list")} className="mb-2 -ml-2 w-fit">
          <ArrowLeft className="h-4 w-4 mr-1" />Voltar à lista
        </Button>
        <CardTitle className="text-primary">{editing ? "Editar conta Paystack" : "Nova conta Paystack"}</CardTitle>
        <CardDescription>Encontre as suas chaves em dashboard.paystack.com</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>Nome (etiqueta interna)</Label>
          <Input value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} placeholder="Ex: Loja África do Sul" />
        </div>
        <div className="space-y-2">
          <Label>Public Key (opcional)</Label>
          <Input value={form.public_key} onChange={e => setForm({ ...form, public_key: e.target.value })} placeholder="pk_test_… ou pk_live_…" />
        </div>
        <div className="space-y-2">
          <Label>Secret Key *</Label>
          <div className="relative">
            <Input
              type={showSecret ? "text" : "password"}
              value={form.secret_key}
              onChange={e => setForm({ ...form, secret_key: e.target.value })}
              placeholder="sk_test_… ou sk_live_…"
              className="pr-10"
            />
            <button type="button" onClick={() => setShowSecret(!showSecret)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
              {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div className="space-y-2">
          <Label>Moeda padrão</Label>
          <Select value={form.default_currency} onValueChange={v => setForm({ ...form, default_currency: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{CURRENCIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-3">
          <Switch checked={form.active} onCheckedChange={v => setForm({ ...form, active: v })} />
          <Label>Ativa</Label>
        </div>
        <div className="flex items-center gap-3">
          <Switch checked={form.is_default} onCheckedChange={v => setForm({ ...form, is_default: v })} />
          <Label>Definir como padrão</Label>
        </div>

        {testResult && (
          <div className={`flex items-start gap-2 p-3 rounded-md text-sm ${testResult.ok ? "bg-emerald-500/10 text-emerald-400" : "bg-destructive/10 text-destructive"}`}>
            {testResult.ok ? <CheckCircle2 className="h-4 w-4 mt-0.5" /> : <XCircle className="h-4 w-4 mt-0.5" />}
            <span>{testResult.ok ? `OK · Modo ${testResult.mode} · Moedas: ${(testResult.currencies || []).join(", ") || "—"}` : testResult.error}</span>
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <Button variant="outline" onClick={handleTest} disabled={testing || !form.secret_key}>
            {testing && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Testar Conexão
          </Button>
          <Button onClick={handleSave} disabled={saving} className="flex-1">
            {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Salvar Chaves Paystack
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
