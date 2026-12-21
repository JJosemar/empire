import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Gift, Plus, Pencil, Trash2, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ExitIntentDialog } from "./ExitIntentDialog";
import type { ExitPopupConfig } from "@/hooks/useExitIntentPopup";

interface ExitPopupRow extends ExitPopupConfig {
  user_id: string;
  created_at: string;
}

interface CheckoutOption {
  id: string;
  name: string;
}

interface ExitPopupsManagerProps {
  userId: string;
  checkouts: CheckoutOption[];
}

const DEFAULT_FORM = {
  checkout_id: "",
  active: true,
  title: "Espera! Tens um desconto especial 🎁",
  message: "Não saias ainda! Aplicámos um desconto exclusivo para ti finalizares a tua compra agora.",
  button_text: "Quero o meu desconto",
  discount_type: "percentage" as "percentage" | "fixed",
  discount_value: 10,
  background_color: "#ffffff",
  text_color: "#1a1a1a",
  button_color: "#16a34a",
  image_url: "",
  trigger_after_seconds: 30,
  redirect_after_decline: true,
};

export function ExitPopupsManager({ userId, checkouts }: ExitPopupsManagerProps) {
  const { toast } = useToast();
  const [popups, setPopups] = useState<ExitPopupRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDialog, setShowDialog] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [triggerEnabled, setTriggerEnabled] = useState(true);
  const [triggerUnit, setTriggerUnit] = useState<"seconds" | "minutes">("seconds");
  const [triggerDisplay, setTriggerDisplay] = useState<number>(30);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("exit_popups" as any)
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } else {
      setPopups((data ?? []) as unknown as ExitPopupRow[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (userId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const openCreate = () => {
    setEditingId(null);
    setForm(DEFAULT_FORM);
    setTriggerEnabled(DEFAULT_FORM.trigger_after_seconds > 0);
    setTriggerUnit("seconds");
    setTriggerDisplay(DEFAULT_FORM.trigger_after_seconds || 30);
    setShowDialog(true);
  };

  const openEdit = (popup: ExitPopupRow) => {
    setEditingId(popup.id);
    setForm({
      checkout_id: popup.checkout_id,
      active: popup.active,
      title: popup.title,
      message: popup.message,
      button_text: popup.button_text,
      discount_type: popup.discount_type,
      discount_value: popup.discount_value,
      background_color: popup.background_color,
      text_color: popup.text_color,
      button_color: popup.button_color,
      image_url: popup.image_url ?? "",
      trigger_after_seconds: popup.trigger_after_seconds,
      redirect_after_decline: popup.redirect_after_decline,
    });
    const secs = popup.trigger_after_seconds || 0;
    setTriggerEnabled(secs > 0);
    if (secs > 0 && secs % 60 === 0) {
      setTriggerUnit("minutes");
      setTriggerDisplay(secs / 60);
    } else {
      setTriggerUnit("seconds");
      setTriggerDisplay(secs > 0 ? secs : 30);
    }
    setShowDialog(true);
  };

  const handleSave = async () => {
    if (!form.checkout_id) {
      toast({ title: "Selecione um checkout", variant: "destructive" });
      return;
    }
    if (!form.title.trim() || !form.message.trim() || !form.button_text.trim()) {
      toast({ title: "Preencha título, mensagem e texto do botão", variant: "destructive" });
      return;
    }
    if (form.discount_value < 0) {
      toast({ title: "Valor de desconto inválido", variant: "destructive" });
      return;
    }
    const payload = {
      ...form,
      image_url: form.image_url.trim() || null,
      user_id: userId,
    };
    if (editingId) {
      const { error } = await supabase
        .from("exit_popups" as any)
        .update(payload)
        .eq("id", editingId);
      if (error) {
        toast({ title: "Erro ao atualizar", description: error.message, variant: "destructive" });
        return;
      }
      toast({ title: "Pop-up atualizado" });
    } else {
      const { error } = await supabase.from("exit_popups" as any).insert(payload);
      if (error) {
        toast({
          title: "Erro ao criar",
          description: error.message.includes("unique")
            ? "Este checkout já tem um pop-up configurado. Edite o existente."
            : error.message,
          variant: "destructive",
        });
        return;
      }
      toast({ title: "Pop-up criado" });
    }
    setShowDialog(false);
    load();
  };

  const handleToggle = async (id: string, active: boolean) => {
    setPopups((prev) => prev.map((p) => (p.id === id ? { ...p, active } : p)));
    const { error } = await supabase.from("exit_popups" as any).update({ active }).eq("id", id);
    if (error) {
      setPopups((prev) => prev.map((p) => (p.id === id ? { ...p, active: !active } : p)));
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } else {
      toast({ title: active ? "Pop-up ativado" : "Pop-up desativado" });
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from("exit_popups" as any).delete().eq("id", deleteId);
    if (error) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Pop-up removido" });
      load();
    }
    setDeleteId(null);
  };

  const previewConfig: ExitPopupConfig = {
    id: "preview",
    checkout_id: form.checkout_id || "preview",
    active: true,
    title: form.title,
    message: form.message,
    button_text: form.button_text,
    discount_type: form.discount_type,
    discount_value: form.discount_value,
    background_color: form.background_color,
    text_color: form.text_color,
    button_color: form.button_color,
    image_url: form.image_url.trim() || null,
    trigger_after_seconds: form.trigger_after_seconds,
    redirect_after_decline: form.redirect_after_decline,
  };

  const checkoutName = (id: string) => checkouts.find((c) => c.id === id)?.name ?? "Checkout removido";

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-empire-gold" />
                <CardTitle>Pop-up de Saída com Desconto</CardTitle>
              </div>
              <CardDescription>
                Mostre uma oferta de retenção quando o visitante tentar abandonar o checkout.
              </CardDescription>
            </div>
            <Button onClick={openCreate} className="empire-button">
              <Plus className="w-4 h-4 mr-1" />
              Novo Pop-up
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">A carregar…</p>
          ) : popups.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              Ainda não tens pop-ups de saída configurados.
            </p>
          ) : (
            <div className="space-y-3">
              {popups.map((popup) => (
                <div
                  key={popup.id}
                  className="flex items-center justify-between gap-4 p-4 rounded-lg border bg-card"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium truncate">{checkoutName(popup.checkout_id)}</p>
                      <Badge variant={popup.active ? "default" : "secondary"}>
                        {popup.active ? "Ativo" : "Inativo"}
                      </Badge>
                      <Badge variant="outline">
                        {popup.discount_type === "percentage"
                          ? `${popup.discount_value}% off`
                          : `${popup.discount_value.toLocaleString("pt-AO")} Kz off`}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground truncate mt-1">{popup.title}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Switch
                      checked={popup.active}
                      onCheckedChange={(v) => handleToggle(popup.id, v)}
                    />
                    <Button variant="ghost" size="icon" onClick={() => openEdit(popup)}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteId(popup.id)}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog de criação/edição */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar Pop-up de Saída" : "Novo Pop-up de Saída"}</DialogTitle>
            <DialogDescription>
              Configure a oferta que aparece quando o visitante tenta abandonar o checkout.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Checkout</Label>
              <Select
                value={form.checkout_id}
                onValueChange={(v) => setForm({ ...form, checkout_id: v })}
                disabled={!!editingId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o checkout" />
                </SelectTrigger>
                <SelectContent>
                  {checkouts.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Título</Label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Mensagem</Label>
              <Textarea
                rows={3}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Tipo de desconto</Label>
                <Select
                  value={form.discount_type}
                  onValueChange={(v: "percentage" | "fixed") =>
                    setForm({ ...form, discount_type: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percentage">Percentagem (%)</SelectItem>
                    <SelectItem value="fixed">Valor fixo (Kz)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>
                  Valor do desconto {form.discount_type === "percentage" ? "(%)" : "(Kz)"}
                </Label>
                <Input
                  type="number"
                  min="0"
                  step={form.discount_type === "percentage" ? "1" : "100"}
                  value={form.discount_value}
                  onChange={(e) =>
                    setForm({ ...form, discount_value: parseFloat(e.target.value) || 0 })
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Texto do botão</Label>
              <Input
                value={form.button_text}
                onChange={(e) => setForm({ ...form, button_text: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label>Cor de fundo</Label>
                <Input
                  type="color"
                  value={form.background_color}
                  onChange={(e) => setForm({ ...form, background_color: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Cor do texto</Label>
                <Input
                  type="color"
                  value={form.text_color}
                  onChange={(e) => setForm({ ...form, text_color: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Cor do botão</Label>
                <Input
                  type="color"
                  value={form.button_color}
                  onChange={(e) => setForm({ ...form, button_color: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>URL da imagem (opcional)</Label>
              <Input
                placeholder="https://..."
                value={form.image_url}
                onChange={(e) => setForm({ ...form, image_url: e.target.value })}
              />
            </div>

            <div className="rounded-lg border p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm">Disparar após inactividade</Label>
                  <p className="text-xs text-muted-foreground">
                    Mostra o pop-up quando o visitante fica parado
                  </p>
                </div>
                <Switch
                  checked={triggerEnabled}
                  onCheckedChange={(v) => {
                    setTriggerEnabled(v);
                    if (!v) {
                      setForm({ ...form, trigger_after_seconds: 0 });
                    } else {
                      const secs = triggerUnit === "minutes" ? triggerDisplay * 60 : triggerDisplay;
                      setForm({ ...form, trigger_after_seconds: secs });
                    }
                  }}
                />
              </div>
              {triggerEnabled && (
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="number"
                    min="1"
                    value={triggerDisplay}
                    onChange={(e) => {
                      const n = parseInt(e.target.value) || 0;
                      setTriggerDisplay(n);
                      const secs = triggerUnit === "minutes" ? n * 60 : n;
                      setForm({ ...form, trigger_after_seconds: secs });
                    }}
                  />
                  <Select
                    value={triggerUnit}
                    onValueChange={(v: "seconds" | "minutes") => {
                      setTriggerUnit(v);
                      const secs = v === "minutes" ? triggerDisplay * 60 : triggerDisplay;
                      setForm({ ...form, trigger_after_seconds: secs });
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="seconds">Segundos</SelectItem>
                      <SelectItem value="minutes">Minutos</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                {triggerEnabled
                  ? "Também dispara ao tentar voltar/sair do checkout."
                  : "Só dispara ao tentar voltar/sair do checkout."}
              </p>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <Label className="text-sm">Redireccionar se recusar</Label>
                <p className="text-xs text-muted-foreground">
                  Usa o BackRedirect deste checkout
                </p>
              </div>
              <Switch
                checked={form.redirect_after_decline}
                onCheckedChange={(v) => setForm({ ...form, redirect_after_decline: v })}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <Label className="text-sm">Activo</Label>
                <p className="text-xs text-muted-foreground">
                  Quando desactivado, o pop-up não aparece no checkout
                </p>
              </div>
              <Switch
                checked={form.active}
                onCheckedChange={(v) => setForm({ ...form, active: v })}
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setPreviewOpen(true)}>
              <Eye className="w-4 h-4 mr-1" />
              Pré-visualizar
            </Button>
            <Button variant="outline" onClick={() => setShowDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave} className="empire-button">
              {editingId ? "Guardar" : "Criar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pré-visualização */}
      {previewOpen && (
        <ExitIntentDialog
          open={previewOpen}
          config={previewConfig}
          onAccept={() => setPreviewOpen(false)}
          onDecline={() => setPreviewOpen(false)}
        />
      )}

      {/* Confirmar eliminação */}
      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar pop-up?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acção não pode ser revertida. O pop-up deixará de aparecer no checkout.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
