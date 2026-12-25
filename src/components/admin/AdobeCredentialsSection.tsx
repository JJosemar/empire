import type { TablesUpdate } from "@/integrations/supabase/types";
import { useState, useEffect } from "react";
import {
  FileText,
  Key,
  Star,
  Edit,
  Trash2,
  Plus,
  RefreshCw,
  CheckCircle2,
  XCircle,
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

interface CredentialFormData {
  credential_name: string;
  client_id: string;
  client_secret: string;
  organization_id: string;
  is_primary: boolean;
}

const maskSecret = (secret: string): string => {
  if (!secret) return "••••••••";
  if (secret.length <= 8) return "••••••••";
  return secret.substring(0, 8) + "••••••••";
};

const AdobeCredentialsSection = () => {
  const { toast } = useToast();
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingCredential, setEditingCredential] = useState<Credential | null>(null);
  const [deletingCredential, setDeletingCredential] = useState<Credential | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<CredentialFormData>({
    credential_name: "",
    client_id: "",
    client_secret: "",
    organization_id: "",
    is_primary: false,
  });

  const fetchCredentials = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("api_credentials")
        .select("*")
        .eq("service_type", "adobe_pdf")
        .order("created_at", { ascending: true });

      if (error) throw error;
      setCredentials((data as Credential[]) || []);
    } catch (error) {
      console.error("Error fetching credentials:", error);
      toast({
        title: "Erro",
        description: "Não foi possível carregar as credenciais.",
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
        client_secret: "", // Don't pre-fill secret for security
        organization_id: credential.organization_id || "",
        is_primary: credential.is_primary,
      });
    } else {
      setEditingCredential(null);
      setFormData({
        credential_name: "",
        client_id: "",
        client_secret: "",
        organization_id: "",
        is_primary: credentials.length === 0, // First credential is primary by default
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
      client_secret: "",
      organization_id: "",
      is_primary: false,
    });
  };

  const handleSave = async () => {
    if (!formData.credential_name || !formData.client_id) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha o nome e o Client ID.",
        variant: "destructive",
      });
      return;
    }

    // For new credentials, secret is required
    if (!editingCredential && !formData.client_secret) {
      toast({
        title: "Campo obrigatório",
        description: "Preencha o Client Secret.",
        variant: "destructive",
      });
      return;
    }

    try {
      // If setting as primary, unset other primaries first
      if (formData.is_primary) {
        await supabase
          .from("api_credentials")
          .update({ is_primary: false })
          .eq("service_type", "adobe_pdf")
          .neq("id", editingCredential?.id || "");
      }

      if (editingCredential) {
        // Update existing
        const updateData: TablesUpdate<"api_credentials"> = {
          credential_name: formData.credential_name,
          client_id: formData.client_id,
          organization_id: formData.organization_id || null,
          is_primary: formData.is_primary,
        };

        // Only update secret if provided
        if (formData.client_secret) {
          updateData["client_secret"] = formData.client_secret;
        }

        const { error } = await supabase
          .from("api_credentials")
          .update(updateData)
          .eq("id", editingCredential.id);

        if (error) throw error;

        toast({
          title: "Credencial atualizada",
          description: "As credenciais foram atualizadas com sucesso.",
        });
      } else {
        // Insert new
        const { error } = await supabase.from("api_credentials").insert({
          service_type: "adobe_pdf",
          credential_name: formData.credential_name,
          client_id: formData.client_id,
          client_secret: formData.client_secret,
          organization_id: formData.organization_id || null,
          is_primary: formData.is_primary,
          is_active: true,
        });

        if (error) throw error;

        toast({
          title: "Credencial adicionada",
          description: "A nova credencial foi adicionada com sucesso.",
        });
      }

      handleCloseModal();
      fetchCredentials();
    } catch (error) {
      console.error("Error saving credential:", error);
      toast({
        title: "Erro",
        description: "Não foi possível guardar a credencial.",
        variant: "destructive",
      });
    }
  };

  const handleSetPrimary = async (credential: Credential) => {
    try {
      // Unset all primaries
      await supabase
        .from("api_credentials")
        .update({ is_primary: false })
        .eq("service_type", "adobe_pdf");

      // Set this one as primary
      await supabase
        .from("api_credentials")
        .update({ is_primary: true })
        .eq("id", credential.id);

      toast({
        title: "Credencial activada",
        description: `${credential.credential_name} é agora a credencial principal.`,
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
        description: "A credencial foi removida com sucesso.",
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
      // Test by getting an access token from Adobe
      const response = await fetch("https://pdf-services.adobe.io/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          client_id: credential.client_id,
          client_secret: credential.client_secret,
        }),
      });

      if (response.ok) {
        toast({
          title: "Conexão bem-sucedida",
          description: `${credential.credential_name} está a funcionar correctamente.`,
        });
      } else {
        const errorText = await response.text();
        console.error("Adobe API error:", errorText);
        toast({
          title: "Falha na conexão",
          description: "Não foi possível autenticar com a API da Adobe.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Test connection error:", error);
      toast({
        title: "Erro de conexão",
        description: "Não foi possível testar a conexão. Verifique a rede.",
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
              <div className="p-2 rounded-lg bg-red-500/10">
                <FileText className="w-6 h-6 text-red-400" />
              </div>
              <div>
                <CardTitle className="text-lg">Credenciais Adobe PDF Services</CardTitle>
                <CardDescription>
                  Gestão de múltiplas chaves de API para validação de comprovantes em PDF
                </CardDescription>
              </div>
            </div>
            <Button onClick={() => handleOpenModal()} size="sm">
              <Plus className="w-4 h-4 mr-2" />
              Adicionar Credencial
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {credentials.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Key className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>Nenhuma credencial configurada</p>
              <p className="text-sm">Adicione uma credencial para validar comprovantes em PDF</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {credentials.map((credential, index) => (
                <Card key={credential.id} className="border-border/50 bg-muted/20">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <Key className="w-5 h-5 text-empire-gold" />
                        <span className="font-medium">Credencial API {index + 1}</span>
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
                      <div className="text-xs space-y-1">
                        <p>
                          <span className="text-muted-foreground">Client ID:</span>{" "}
                          <code className="bg-muted px-1 rounded">{maskSecret(credential.client_id)}</code>
                        </p>
                        {credential.organization_id && (
                          <p>
                            <span className="text-muted-foreground">Org ID:</span>{" "}
                            <code className="bg-muted px-1 rounded">{maskSecret(credential.organization_id)}</code>
                          </p>
                        )}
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
              {editingCredential ? "Editar Credencial Adobe PDF" : "Adicionar Credencial Adobe PDF"}
            </DialogTitle>
            <DialogDescription>
              {editingCredential
                ? "Atualize os dados da credencial. Deixe o Client Secret em branco para manter o actual."
                : "Preencha os dados da nova credencial da API Adobe PDF Services."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="credential_name">Nome da Credencial *</Label>
              <Input
                id="credential_name"
                placeholder="Ex: Validar pagamento - PDF 1"
                value={formData.credential_name}
                onChange={(e) => setFormData({ ...formData, credential_name: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="client_id">Client ID *</Label>
              <Input
                id="client_id"
                placeholder="Ex: dd3871de86294746a2b846345e7d4b35"
                value={formData.client_id}
                onChange={(e) => setFormData({ ...formData, client_id: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="client_secret">
                Client Secret {editingCredential ? "(deixe em branco para manter)" : "*"}
              </Label>
              <Input
                id="client_secret"
                type="password"
                placeholder={editingCredential ? "••••••••" : "Ex: p8e-ukVzV-oErO0Mcr4Lt6qz1J5KkLeXKDi2"}
                value={formData.client_secret}
                onChange={(e) => setFormData({ ...formData, client_secret: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="organization_id">Organization ID (opcional)</Label>
              <Input
                id="organization_id"
                placeholder="Ex: 405B220C69493D910A495ECE@AdobeOrg"
                value={formData.organization_id}
                onChange={(e) => setFormData({ ...formData, organization_id: e.target.value })}
              />
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="is_primary"
                checked={formData.is_primary}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, is_primary: checked as boolean })
                }
              />
              <Label htmlFor="is_primary" className="text-sm font-normal">
                Definir como credencial principal (será usada nas validações)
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
            <AlertDialogTitle>Eliminar Credencial</AlertDialogTitle>
            <AlertDialogDescription>
              Tem a certeza que deseja eliminar a credencial "{deletingCredential?.credential_name}"?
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

export default AdobeCredentialsSection;
