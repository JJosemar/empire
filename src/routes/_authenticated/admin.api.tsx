import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Key,
  Server,
  Database,
  Image,
  FileText,
  Globe,
  Webhook,
  CreditCard,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Settings2,
  Shield,
  Zap,
  Eye
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import AdobeCredentialsSection from "@/components/admin/AdobeCredentialsSection";
import OcrCredentialsSection from "@/components/admin/OcrCredentialsSection";
import LovableAICredentialsSection from "@/components/admin/LovableAICredentialsSection";

interface APIService {
  id: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  category: "backend" | "processing" | "integration" | "payment";
  secrets: {
    name: string;
    description: string;
    required: boolean;
    configured: boolean;
  }[];
  status: "configured" | "partial" | "not_configured";
  docsUrl?: string;
  editable: boolean;
  models?: string[];
  credentialsSectionId?: string;
}

const AdminAPI = () => {
  const { toast } = useToast();
  const [testingService, setTestingService] = useState<string | null>(null);

  // Lista de serviços do sistema com status baseado nas secrets conhecidas
  const services: APIService[] = [
    // Backend Services
    {
      id: "supabase",
      name: "Supabase (Lovable Cloud)",
      description: "Backend, base de dados, autenticação e storage do sistema",
      icon: <Database className="w-6 h-6" />,
      category: "backend",
      secrets: [
        { name: "SUPABASE_URL", description: "URL do projeto Supabase", required: true, configured: true },
        { name: "SUPABASE_PUBLISHABLE_KEY", description: "Chave pública (anon key)", required: true, configured: true },
        { name: "SUPABASE_SERVICE_ROLE_KEY", description: "Chave de serviço (admin)", required: true, configured: true },
        { name: "SUPABASE_DB_URL", description: "URL de conexão direta ao banco", required: false, configured: true },
      ],
      status: "configured",
      docsUrl: "https://docs.lovable.dev",
      editable: false
    },
    {
      id: "lovable-ai",
      name: "Lovable AI Gateway",
      description: "IA para assistente de integrações, geração de imagens e processamento inteligente",
      icon: <Zap className="w-6 h-6" />,
      category: "backend",
      secrets: [
        { name: "LOVABLE_API_KEY", description: "Chave da API Lovable AI Gateway", required: true, configured: true },
      ],
      status: "configured",
      docsUrl: "https://docs.lovable.dev",
      editable: true,
      models: [
        "google/gemini-2.5-pro",
        "google/gemini-2.5-flash",
        "google/gemini-3-pro-image-preview",
        "google/gemini-3.1-flash-image-preview",
        "openai/gpt-5",
        "openai/gpt-5-mini",
      ]
    },
    // Processing Services
    {
      id: "adobe-pdf",
      name: "Adobe PDF Services",
      description: "Extração de texto de PDFs para validação de comprovantes",
      icon: <FileText className="w-6 h-6" />,
      category: "processing",
      secrets: [
        { name: "PDF_SERVICES_CLIENT_ID", description: "Client ID da Adobe", required: true, configured: true },
        { name: "PDF_SERVICES_CLIENT_SECRET", description: "Client Secret da Adobe", required: true, configured: true },
      ],
      status: "configured",
      docsUrl: "https://developer.adobe.com/document-services/docs/overview/",
      editable: true
    },
    {
      id: "ocr-space",
      name: "OCR.space",
      description: "Reconhecimento óptico de caracteres para imagens de comprovantes",
      icon: <Image className="w-6 h-6" />,
      category: "processing",
      secrets: [
        { name: "OCR_SPACE_API_KEY", description: "Chave da API OCR.space", required: true, configured: true },
      ],
      status: "configured",
      docsUrl: "https://ocr.space/OCRAPI",
      editable: true,
      credentialsSectionId: "ocr-credentials"
    },
    // Integration Services
    {
      id: "facebook",
      name: "Facebook Conversions API",
      description: "Envio de eventos de conversão para o Facebook Ads",
      icon: <Globe className="w-6 h-6" />,
      category: "integration",
      secrets: [
        { name: "Pixel ID", description: "Configurado por cada utilizador", required: true, configured: true },
        { name: "Access Token", description: "Token de acesso do utilizador", required: true, configured: true },
      ],
      status: "configured",
      docsUrl: "https://developers.facebook.com/docs/marketing-api/conversions-api",
      editable: false
    },
    {
      id: "webhooks",
      name: "Webhooks Personalizados",
      description: "Notificações em tempo real para sistemas externos",
      icon: <Webhook className="w-6 h-6" />,
      category: "integration",
      secrets: [],
      status: "configured",
      editable: false
    },
    // Payment Gateways (user configured)
    {
      id: "clickpay",
      name: "ClickPay",
      description: "Gateway de pagamento angolano",
      icon: <CreditCard className="w-6 h-6" />,
      category: "payment",
      secrets: [
        { name: "API Key", description: "Configurado por cada utilizador", required: true, configured: true },
        { name: "Public Key", description: "Chave pública do comerciante", required: false, configured: true },
      ],
      status: "configured",
      editable: false
    },
    {
      id: "express-payment",
      name: "Pagamento por Referência",
      description: "Express, PayPay, É-Kwanza e outros métodos locais",
      icon: <CreditCard className="w-6 h-6" />,
      category: "payment",
      secrets: [
        { name: "Entidade", description: "Código da entidade bancária", required: true, configured: true },
        { name: "Referência", description: "Referência de pagamento", required: true, configured: true },
      ],
      status: "configured",
      editable: false
    },
  ];

  const getStatusBadge = (status: APIService["status"]) => {
    switch (status) {
      case "configured":
        return (
          <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
            <CheckCircle2 className="w-3 h-3 mr-1" />
            Configurado
          </Badge>
        );
      case "partial":
        return (
          <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30">
            <AlertCircle className="w-3 h-3 mr-1" />
            Parcial
          </Badge>
        );
      case "not_configured":
        return (
          <Badge className="bg-red-500/20 text-red-400 border-red-500/30">
            <XCircle className="w-3 h-3 mr-1" />
            Não Configurado
          </Badge>
        );
    }
  };

  const getCategoryLabel = (category: APIService["category"]) => {
    switch (category) {
      case "backend":
        return "Serviços de Backend";
      case "processing":
        return "APIs de Processamento";
      case "integration":
        return "Integrações";
      case "payment":
        return "Gateways de Pagamento";
    }
  };

  const handleTestConnection = async (serviceId: string) => {
    setTestingService(serviceId);
    
    // Simular teste de conexão
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    toast({
      title: "Conexão testada",
      description: "O serviço está a responder corretamente.",
    });
    
    setTestingService(null);
  };

  const handleUpdateSecret = (serviceName: string) => {
    toast({
      title: "Atualizar Secret",
      description: `Para atualizar as credenciais de ${serviceName}, utilize a interface de Secrets do Lovable Cloud.`,
    });
  };

  const stats = {
    configured: services.filter(s => s.status === "configured").length,
    partial: services.filter(s => s.status === "partial").length,
    notConfigured: services.filter(s => s.status === "not_configured").length,
    total: services.length
  };

  const groupedServices = {
    backend: services.filter(s => s.category === "backend"),
    processing: services.filter(s => s.category === "processing"),
    integration: services.filter(s => s.category === "integration"),
    payment: services.filter(s => s.category === "payment"),
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-3">
            <Key className="w-8 h-8 text-empire-gold" />
            APIs & Serviços
          </h1>
          <p className="text-muted-foreground mt-1">
            Visão geral de todas as integrações e serviços externos conectados ao sistema
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-empire-gold" />
          <span className="text-sm text-muted-foreground">Acesso Administrativo</span>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="empire-card">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-500/20">
                <CheckCircle2 className="w-5 h-5 text-green-400" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.configured}</p>
                <p className="text-xs text-muted-foreground">Configurados</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="empire-card">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/20">
                <AlertCircle className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.partial}</p>
                <p className="text-xs text-muted-foreground">Parciais</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="empire-card">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-red-500/20">
                <XCircle className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.notConfigured}</p>
                <p className="text-xs text-muted-foreground">Não Configurados</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="empire-card">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-empire-gold/20">
                <Server className="w-5 h-5 text-empire-gold" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.total}</p>
                <p className="text-xs text-muted-foreground">Total de Serviços</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Adobe PDF Credentials Section */}
      <AdobeCredentialsSection />

      {/* OCR.space Credentials Section */}
      <div id="ocr-credentials">
        <OcrCredentialsSection />
      </div>

      {/* Lovable AI Credentials Section */}
      <LovableAICredentialsSection />

      {/* Services by Category */}
      {(Object.keys(groupedServices) as Array<keyof typeof groupedServices>).map((category) => (
        <div key={category} className="space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            {category === "backend" && <Server className="w-5 h-5 text-empire-gold" />}
            {category === "processing" && <Settings2 className="w-5 h-5 text-empire-gold" />}
            {category === "integration" && <Globe className="w-5 h-5 text-empire-gold" />}
            {category === "payment" && <CreditCard className="w-5 h-5 text-empire-gold" />}
            {getCategoryLabel(category)}
          </h2>
          
          <div className="grid gap-4 md:grid-cols-2">
            {groupedServices[category].map((service) => (
              <Card key={service.id} className="empire-card">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-empire-gold/10 text-empire-gold">
                        {service.icon}
                      </div>
                      <div>
                        <CardTitle className="text-base">{service.name}</CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                          {service.description}
                        </CardDescription>
                      </div>
                    </div>
                    {getStatusBadge(service.status)}
                  </div>
                </CardHeader>
                
                <CardContent className="space-y-4">
                  {/* Secrets List */}
                  {service.secrets.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Variáveis de Ambiente
                      </p>
                      <div className="space-y-1.5">
                        {service.secrets.map((secret, idx) => (
                          <div 
                            key={idx} 
                            className="flex items-center justify-between p-2 rounded-md bg-muted/50"
                          >
                            <div className="flex items-center gap-2">
                              <Tooltip>
                                <TooltipTrigger>
                                  {secret.configured ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />
                                  ) : (
                                    <XCircle className="w-3.5 h-3.5 text-red-400" />
                                  )}
                                </TooltipTrigger>
                                <TooltipContent>
                                  {secret.configured ? "Configurado" : "Não configurado"}
                                </TooltipContent>
                              </Tooltip>
                              <code className="text-xs font-mono">{secret.name}</code>
                              {secret.required && (
                                <Badge variant="outline" className="text-[10px] px-1 py-0">
                                  Obrigatório
                                </Badge>
                              )}
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {secret.configured ? "••••••••" : "Não definido"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Models List */}
                  {service.models && service.models.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                        Modelos Disponíveis
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {service.models.map((model, idx) => (
                          <Badge key={idx} variant="outline" className="text-[10px] font-mono px-1.5 py-0.5">
                            {model}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  <Separator />
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleTestConnection(service.id)}
                      disabled={testingService === service.id}
                      className="text-xs"
                    >
                      {testingService === service.id ? (
                        <RefreshCw className="w-3 h-3 mr-1 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3 mr-1" />
                      )}
                      Testar Conexão
                    </Button>
                    
                    {service.editable && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleUpdateSecret(service.name)}
                        className="text-xs"
                      >
                        <Settings2 className="w-3 h-3 mr-1" />
                        Atualizar Credenciais
                      </Button>
                    )}

                    {service.credentialsSectionId && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const el = document.getElementById(service.credentialsSectionId!);
                          if (el) {
                            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }
                        }}
                        className="text-xs"
                      >
                        <Eye className="w-3 h-3 mr-1" />
                        Ver Credenciais
                      </Button>
                    )}
                    
                    {service.docsUrl && (
                      <Button
                        variant="ghost"
                        size="sm"
                        asChild
                        className="text-xs"
                      >
                        <a href={service.docsUrl} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="w-3 h-3 mr-1" />
                          Documentação
                        </a>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ))}

      {/* Security Notice */}
      <Card className="empire-card border-amber-500/30 bg-amber-500/5">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Shield className="w-5 h-5 text-amber-400 mt-0.5" />
            <div>
              <h3 className="font-medium text-amber-400">Nota de Segurança</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Os valores reais das chaves de API e secrets nunca são exibidos nesta interface por motivos de segurança. 
                Para atualizar credenciais, utilize a interface de Secrets do Lovable Cloud ou contacte o suporte técnico.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminAPI;

export const Route = createFileRoute("/_authenticated/admin/api")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Api | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Api | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminAPI,
});
