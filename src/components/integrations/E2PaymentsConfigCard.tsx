import { invokeEmpire } from "@/lib/empire-invoke";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Loader2, Eye, EyeOff, Plus, Star, Trash2, Pencil, ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface E2Config {
  id: string;
  label: string | null;
  client_id: string;
  client_secret: string;
  wallet_id: string;
  active: boolean;
  is_default: boolean;
}

interface Props {
  table: "emola_config" | "mpesa_config";
  brand: string;       // "eMola" | "M-Pesa"
  subtitle: string;    // small subtitle
  description: string; // long card description
  logo: string;
}

const mask = (k: string) => (!k ? "" : k.length <= 10 ? k : `${k.slice(0, 6)}…${k.slice(-3)}`);

const empty = { label: "", client_id: "", client_secret: "", wallet_id: "", active: true, is_default: false };

export const E2PaymentsConfigCard = ({ table, brand, subtitle, description, logo }: Props) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<E2Config[]>([]);
  const [view, setView] = useState<"list" | "form">("list");
  const [editing, setEditing] = useState<E2Config | null>(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; error?: string } | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from(table as any)
      .select("*")
      .eq("user_id", user.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true });
    setAccounts((data as any) ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, [user, table]);

  const openNew = () => { setEditing(null); setForm({ ...empty, is_default: accounts.length === 0 }); setTestResult(null); setView("form"); };
  const openEdit = (a: E2Config) => {
    setEditing(a);
    setForm({ label: a.label || "", client_id: a.client_id, client_secret: a.client_secret, wallet_id: a.wallet_id, active: a.active, is_default: a.is_default });
    setTestResult(null); setView("form");
  };

  const handleTest = async () => {
    if (!form.client_id || !form.client_secret || !form.wallet_id) {
      toast({ title: "Campos obrigatórios", description: "Preencha Client ID, Secret e Wallet ID.", variant: "destructive" });
      return;
    }
    setTesting(true); setTestResult(null);
    try {
      const { data, error } = await invokeEmpire("e2payments-test-connection", {
        body: { client_id: form.client_id.trim(), client_secret: form.client_secret.trim(), wallet_id: form.wallet_id.trim() },
      });
      if (error) throw error;
      setTestResult(data);
      if (data?.ok) toast({ title: `✅ ${brand} OK`, description: "Credenciais autenticadas com e2Payments." });
      else toast({ title: "Falha", description: data?.error || "Erro", variant: "destructive" });
    } catch (e) {
      setTestResult({ ok: false, error: (e as Error).message });
      toast({ title: "Erro ao testar", description: (e as Error).message, variant: "destructive" });
    } finally { setTesting(false); }
  };

  const handleSave = async () => {
    setSaving(true);
    const { data: t } = await invokeEmpire("e2payments-test-connection", {
      body: { client_id: form.client_id.trim(), client_secret: form.client_secret.trim(), wallet_id: form.wallet_id.trim() },
    });
    if (!t?.ok) {
      setSaving(false);
      toast({ title: "Credenciais rejeitadas", description: t?.error || "Não foi possível autenticar.", variant: "destructive" });
      return;
    }
    const payload = {
      user_id: user!.id,
      label: form.label.trim() || `${brand} ${form.wallet_id.slice(-4)}`,
      client_id: form.client_id.trim(),
      client_secret: form.client_secret.trim(),
      wallet_id: form.wallet_id.trim(),
      active: form.active,
      is_default: form.is_default || accounts.length === 0,
    };
    const { error } = editing
      ? await supabase.from(table as any).update(payload).eq("id", editing.id)
      : await supabase.from(table as any).insert(payload);
    setSaving(false);
    if (error) { toast({ title: "Erro ao guardar", description: error.message, variant: "destructive" }); return; }
    toast({ title: editing ? "✅ Conta atualizada" : "✅ Conta adicionada" });
    await load(); setView("list");
  };

  const handleDelete = async (a: E2Config) => {
    if (!confirm(`Remover "${a.label || a.wallet_id}"?`)) return;
    const { error } = await supabase.from(table as any).delete().eq("id", a.id);
    if (error) { toast({ title: "Erro", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Conta removida" }); await load();
  };
  const setDefault = async (a: E2Config) => {
    await supabase.from(table as any).update({ is_default: true }).eq("id", a.id);
    toast({ title: "✅ Conta padrão atualizada" }); await load();
  };
  const toggleActive = async (a: E2Config, v: boolean) => {
    await supabase.from(table as any).update({ active: v }).eq("id", a.id);
    await load();
  };

  if (loading) {
    return (
      <Card className="border-primary/20 bg-empire-dark/30">
        <CardContent className="flex items-center justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></CardContent>
      </Card>
    );
  }

  if (view === "list") {
    return (
      <Card className="border-primary/20 bg-empire-dark/30">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0 flex items-center gap-3">
              <img src={logo} alt={brand} className="h-10 w-10 rounded object-contain bg-white p-1" />
              <div className="min-w-0">
                <CardTitle className="text-primary truncate">{brand}</CardTitle>
                <CardDescription className="mt-1">{subtitle}</CardDescription>
              </div>
            </div>
            <Button onClick={openNew} className="shrink-0"><Plus className="h-4 w-4 mr-2" />Nova conta</Button>
          </div>
        </CardHeader>
        <CardContent>
          {accounts.length === 0 ? (
            <div className="text-center py-10 border border-dashed border-primary/20 rounded-md">
              <p className="text-muted-foreground mb-4">Ainda não tens nenhuma conta {brand} ligada.</p>
              <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" />Adicionar primeira conta</Button>
            </div>
          ) : (
            <div className="space-y-3">
              {accounts.map(a => (
                <div key={a.id} className="border border-primary/10 rounded-md p-4 bg-empire-dark/40">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold truncate max-w-[260px]">{a.label || `Conta ${a.id.slice(0, 6)}`}</p>
                        {a.is_default && <Badge className="bg-primary text-primary-foreground gap-1"><Star className="h-3 w-3" />Padrão</Badge>}
                        {a.active ? <Badge className="bg-emerald-600">Ativa</Badge> : <Badge variant="outline">Inativa</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground font-mono mt-1 truncate">Wallet: {a.wallet_id} · Client: {mask(a.client_id)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch checked={a.active} onCheckedChange={v => toggleActive(a, v)} />
                      {!a.is_default && <Button size="sm" variant="outline" onClick={() => setDefault(a)}><Star className="h-3.5 w-3.5 mr-1" />Padrão</Button>}
                      <Button size="sm" variant="outline" onClick={() => openEdit(a)}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button size="sm" variant="outline" className="text-destructive" onClick={() => handleDelete(a)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-primary/20 bg-empire-dark/30">
      <CardHeader>
        <Button variant="ghost" size="sm" onClick={() => setView("list")} className="mb-2 -ml-2 w-fit">
          <ArrowLeft className="h-4 w-4 mr-1" />Voltar à lista
        </Button>
        <CardTitle className="text-primary">{editing ? `Editar conta ${brand}` : `Nova conta ${brand}`}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>Etiqueta (opcional)</Label>
          <Input value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} placeholder={`Ex: ${brand} principal`} />
        </div>
        <div className="space-y-2">
          <Label>Client ID *</Label>
          <Input value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label>Client Secret *</Label>
          <div className="relative">
            <Input
              type={showSecret ? "text" : "password"}
              value={form.client_secret}
              onChange={e => setForm({ ...form, client_secret: e.target.value })}
              className="pr-10"
            />
            <button type="button" onClick={() => setShowSecret(!showSecret)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
              {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <div className="space-y-2">
          <Label>Wallet ID *</Label>
          <Input value={form.wallet_id} onChange={e => setForm({ ...form, wallet_id: e.target.value })} placeholder="Ex: 8XXXXXXX" />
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
            <span>{testResult.ok ? "Credenciais autenticadas com sucesso." : testResult.error}</span>
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <Button variant="outline" onClick={handleTest} disabled={testing || !form.client_id || !form.client_secret || !form.wallet_id}>
            {testing && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Testar Conexão
          </Button>
          <Button onClick={handleSave} disabled={saving} className="flex-1">
            {saving && <Loader2 className="h-4 w-4 animate-spin mr-2" />}Salvar Credenciais {brand}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
