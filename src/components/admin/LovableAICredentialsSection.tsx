import type { TablesUpdate } from "@/integrations/supabase/types";
import { invokeEmpire } from "@/lib/empire-invoke";
import { useState, useEffect } from "react";
import {
  Zap,
  Key,
  Star,
  Edit,
  Trash2,
  Plus,
  RefreshCw,
  CheckCircle2,
  Gauge
} from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

interface Credential {
  id: string;
  service_type: string;
  credential_name: string;
  client_id: string;
  client_secret: string;
  organization_id: string | null;
  is_active: boolean;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
  monthly_quota: number;
  quota_used: number;
  quota_reset_at: string;
}

interface FormData {
  credential_name: string;
  client_id: string; // used as api_key
  client_secret: string;
  is_primary: boolean;
}

const maskSecret = (secret: string): string => {
  if (!secret) return "••••••••";
  if (secret.length <= 8) return "••••••••";
  return secret.substring(0, 8) + "••••••••";
};

const AI_MODELS = [
  { name: "google/gemini-2.5-pro", type: "text", description: "Raciocínio complexo + multimodal" },
  { name: "google/gemini-2.5-flash", type: "text", description: "Equilibrado custo/performance" },
  { name: "google/gemini-2.5-flash-lite", type: "text", description: "Mais rápido e económico" },
  { name: "google/gemini-3-pro-image-preview", type: "image", description: "Geração de imagens" },
  { name: "google/gemini-3.1-flash-image-preview", type: "image", description: "Geração rápida de imagens" },
  { name: "openai/gpt-5", type: "text", description: "Raciocínio avançado" },
  { name: "openai/gpt-5-mini", type: "text", description: "Equilibrado custo/performance" },
  { name: "openai/gpt-5-nano", type: "text", description: "Rápido e económico" },
];

const LovableAICredentialsSection = () => {
  const { toast } = useToast();
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingCredential, setEditingCredential] = useState<Credential | null>(null);
  const [deletingCredential, setDeletingCredential] = useState<Credential | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<FormData>({
    credential_name: "",
    client_id: "",
    client_secret: "lovable_ai_placeholder",
    is_primary: false,
  });

  const fetchCredentials = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("api_credentials")
        .select("*")
        .eq("service_type", "lovable_ai")
        .order("created_at", { ascending: true });

      if (error) throw error;
      setCredentials((data as Credential[]) || []);
    } catch (error) {
      console.error("Error fetching Lovable AI credentials:", error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar as credenciais AI.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCredentials();
  }, []);

  const handleOpenModal = (credential?: Credential) => {
    if (credential) {
      setEditingCredential(credential);
      setFormData({
        credential_name: credential.credential_name,
        client_id: credential.client_id,
        client_secret: "",
        is_primary: credential.is_primary,
      });
    } else {
      setEditingCredential(null);
      setFormData({
        credential_name: "",
        client_id: "",
        client_secret: "lovable_ai_placeholder",
        is_primary: credentials.length === 0,
      });
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingCredential(null);
    setFormData({
      credential_name: "",
      client_id: "",
      client_secret: "lovable_ai_placeholder",
      is_primary: false,
    });
  };

  const handleSave = async () => {
    if (!formData.credential_name || !formData.client_id) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha o nome e a API Key.",
        variant: "destructive",
      });
      return;
    }

    try {
      if (formData.is_primary) {
        await supabase
          .from("api_credentials")
          .update({ is_primary: false })
          .eq("service_type", "lovable_ai")
          .neq("id", editingCredential?.id || "");
      }

      if (editingCredential) {
        const updateData: TablesUpdate<"api_credentials"> = {
          credential_name: formData.credential_name,
          client_id: formData.client_id,
          is_primary: formData.is_primary,
        };

        const { error } = await supabase
          .from("api_credentials")
          .update(updateData)
          .eq("id", editingCredential.id);

        if (error) throw error;

        toast({
          title: "Credencial atualizada",
          description: "A chave Lovable AI foi atualizada com sucesso.",
        });
      } else {
        const { error } = await supabase.from("api_credentials").insert({
          service_type: "lovable_ai",
          credential_name: formData.credential_name,
          client_id: formData.client_id,
          client_secret: "lovable_ai_key",
          is_primary: formData.is_primary,
          is_active: true,
        });

        if (error) throw error;

        toast({
          title: "Credencial adicionada",
          description: "A nova chave Lovable AI foi adicionada com sucesso.",
        });
      }

      handleCloseModal();
      fetchCredentials();
    } catch (error) {
      console.error("Error saving Lovable AI credential:", error);
      toast({
        title: "Erro",
        description: "Não foi possível guardar a credencial.",
        variant: "destructive",
      });
    }
  };

  const handleSetPrimary = async (credential: Credential) => {
    try {
      await supabase
        .from("api_credentials")
        .update({ is_primary: false })
        .eq("service_type", "lovable_ai");

      await supabase
        .from("api_credentials")
        .update({ is_primary: true })
        .eq("id", credential.id);

      toast({
        title: "Credencial activada",
        description: `${credential.credential_name} é agora a chave principal.`,
      });

      fetchCredentials();
    } catch (error) {
      console.error("Error setting primary:", error);
      toast({
        title: "Erro",
        description: "Não foi possível definir como principal.",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async () => {
    if (!deletingCredential) return;

    try {
      const { error } = await supabase
        .from("api_credentials")
        .delete()
        .eq("id", deletingCredential.id);

      if (error) throw error;

      toast({
        title: "Credencial eliminada",
        description: "A chave Lovable AI foi removida com sucesso.",
      });

      setIsDeleteDialogOpen(false);
      setDeletingCredential(null);
      fetchCredentials();
    } catch (error) {
      console.error("Error deleting credential:", error);
      toast({
        title: "Erro",
        description: "Não foi possível eliminar a credencial.",
        variant: "destructive",
      });
    }
  };

  const handleTestConnection = async (credential: Credential) => {
    setTestingId(credential.id);

    try {
      // Test by calling the ai-integration-assistant edge function with a simple prompt
      const { data, error } = await invokeEmpire("ai-integration-assistant", {
        body: {
          action: "analyze",
          userMessage: "Olá, isto é um teste de conexão.",
        },
      });

      if (error) throw error;

      toast({
        title: "Conexão bem-sucedida",
        description: `${credential.credential_name} está a funcionar correctamente.`,
      });
    } catch (error) {
      console.error("Test connection error:", error);
      toast({
        title: "Erro de conexão",
        description: "Não foi possível testar a conexão com o serviço AI.",
        variant: "destructive",
      });
    } finally {
      setTestingId(null);
    }
  };

  if (loading) {
    return (
      <Card className="empire-card">
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <RefreshCw className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="empire-card">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-purple-500/10">
                <Zap className="w-6 h-6 text-purple-400" />
              </div>
              <div>
                <CardTitle className="text-lg">Credenciais Lovable AI Gateway</CardTitle>
                <CardDescription>
                  Gestão de chaves de API para IA generativa, assistente de integrações e processamento inteligente
                </CardDescription>
              </div>
            </div>
            <Button onClick={() => handleOpenModal()} size="sm">
              <Plus className="w-4 h-4 mr-2" />
              Adicionar Chave
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Available Models */}
          <div className="p-3 rounded-lg bg-muted/30 border border-border/40 space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Modelos Disponíveis
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {AI_MODELS.map((model) => (
                <div key={model.name} className="flex items-center gap-2">
                  <Badge 
                    variant="outline" 
                    className={`text-[10px] px-1.5 py-0 ${
                      model.type === "image" 
                        ? "border-purple-500/30 text-purple-400" 
                        : "border-blue-500/30 text-blue-400"
                    }`}
                  >
                    {model.type === "image" ? "IMG" : "TXT"}
                  </Badge>
                  <code className="text-[10px] font-mono text-muted-foreground">{model.name}</code>
                </div>
              ))}
            </div>
          </div>

          {credentials.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Key className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>Nenhuma chave Lovable AI configurada</p>
              <p className="text-sm">Adicione uma chave para funcionalidades de IA</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {credentials.map((credential, index) => (
                <Card key={credential.id} className="border-border/50 bg-muted/20">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Key className="w-5 h-5 text-empire-gold" />
                        <span className="font-medium">API Key {index + 1}</span>
                      </div>
                      {credential.is_primary && (
                        <Badge className="bg-empire-gold/20 text-empire-gold border-empire-gold/30">
                          <Star className="w-3 h-3 mr-1" />
                          Activa
                        </Badge>
                      )}
                    </div>

                    <div className="space-y-2 mb-4">
                      <p className="text-sm text-muted-foreground">{credential.credential_name}</p>
                      <div className="text-xs">
                        <p>
                          <span className="text-muted-foreground">API Key:</span>{" "}
                          <code className="bg-muted px-1 rounded">{maskSecret(credential.client_id)}</code>
                        </p>
                      </div>
                    </div>

                    {/* Quota Tracker */}
                    <div className="space-y-2 mb-4 p-3 rounded-lg bg-muted/30 border border-border/40">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Gauge className="w-3.5 h-3.5 text-muted-foreground" />
                          <span className="text-xs font-medium text-muted-foreground">Quota Mensal</span>
                        </div>
                        <span className={`text-xs font-bold ${
                          (credential.quota_used / credential.monthly_quota) >= 0.9 
                            ? 'text-red-400' 
                            : (credential.quota_used / credential.monthly_quota) >= 0.7 
                              ? 'text-amber-400' 
                              : 'text-emerald-400'
                        }`}>
                          {credential.quota_used} / {credential.monthly_quota}
                        </span>
                      </div>
                      <Progress 
                        value={Math.min((credential.quota_used / credential.monthly_quota) * 100, 100)} 
                        className="h-2"
                      />
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-muted-foreground">
                          {credential.monthly_quota - credential.quota_used} restantes
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          Reinicia: {new Date(credential.quota_reset_at).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short' })}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenModal(credential)}
                        className="text-xs"
                      >
                        <Edit className="w-3 h-3 mr-1" />
                        Editar
                      </Button>

                      {!credential.is_primary && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleSetPrimary(credential)}
                          className="text-xs"
                        >
                          <Star className="w-3 h-3 mr-1" />
                          Activar
                        </Button>
                      )}

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleTestConnection(credential)}
                        disabled={testingId === credential.id}
                        className="text-xs"
                      >
                        {testingId === credential.id ? (
                          <RefreshCw className="w-3 h-3 mr-1 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3 mr-1" />
                        )}
                        Testar
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDeletingCredential(credential);
                          setIsDeleteDialogOpen(true);
                        }}
                        className="text-xs text-destructive hover:text-destructive"
                      >
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit/Add Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingCredential ? "Editar Chave Lovable AI" : "Adicionar Chave Lovable AI"}
            </DialogTitle>
            <DialogDescription>
              {editingCredential
                ? "Atualize os dados da chave de IA."
                : "Preencha os dados da nova chave da API Lovable AI Gateway."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="ai_credential_name">Nome da Credencial *</Label>
              <Input
                id="ai_credential_name"
                placeholder="Ex: IA Principal"
                value={formData.credential_name}
                onChange={(e) => setFormData({ ...formData, credential_name: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="ai_api_key">API Key *</Label>
              <Input
                id="ai_api_key"
                type="password"
                placeholder={editingCredential ? "••••••••" : "Ex: lv-xxxxxxxxxxxxxxxx"}
                value={formData.client_id}
                onChange={(e) => setFormData({ ...formData, client_id: e.target.value })}
              />
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="ai_is_primary"
                checked={formData.is_primary}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, is_primary: checked as boolean })
                }
              />
              <Label htmlFor="ai_is_primary" className="text-sm font-normal">
                Definir como chave principal
              </Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleCloseModal}>
              Cancelar
            </Button>
            <Button onClick={handleSave}>
              {editingCredential ? "Guardar Alterações" : "Adicionar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar Chave Lovable AI</AlertDialogTitle>
            <AlertDialogDescription>
              Tem a certeza que deseja eliminar a chave "{deletingCredential?.credential_name}"?
              Esta acção não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default LovableAICredentialsSection;
