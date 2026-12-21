import { invokeEmpire } from "@/lib/empire-invoke";
import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { StripeConfigCard } from "@/components/integrations/StripeConfigCard";
import { PaystackConfigCard } from "@/components/integrations/PaystackConfigCard";
import { E2PaymentsConfigCard } from "@/components/integrations/E2PaymentsConfigCard";
import emolaLogoAsset from "@/assets/emola-logo.webp.asset.json";
const emolaLogo = emolaLogoAsset.url;
import mpesaLogoAsset from "@/assets/mpesa-logo.webp.asset.json";
const mpesaLogo = mpesaLogoAsset.url;
import { cn } from "@/lib/utils";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useNavigate } from "@/lib/navigation";
import { Plug, Plus, Trash2, Check, Send, Settings, RefreshCw, CreditCard, Zap, Eye, EyeOff, ChevronDown, Copy, ExternalLink, CheckCircle2, AlertCircle, BookOpen, Lock, CopyPlus, Code2, Globe, Play, Pencil, HelpCircle, ArrowRight, DollarSign, Bell, Users, ShoppingCart, Sparkles, Loader2, FileText, Paperclip, X, ImageIcon, File, MessageCircleQuestion } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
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
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useAdmin } from "@/hooks/useAdmin";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import PageTransition from "@/components/PageTransition";
import utmifyLogoAsset from "@/assets/utmify.webp.asset.json";
const utmifyLogo = utmifyLogoAsset.url;
import facebookLogoAsset from "@/assets/facebook-logo.webp.asset.json";
const facebookLogo = facebookLogoAsset.url;
import webhooksLogoAsset from "@/assets/webhooks-logo.png.asset.json";
const webhooksLogo = webhooksLogoAsset.url;
import paypayLogoAsset from "@/assets/paypay.webp.asset.json";
const paypayLogo = paypayLogoAsset.url;
import clickpayLogoAsset from "@/assets/clickpay-logo.webp.asset.json";
const clickpayLogo = clickpayLogoAsset.url;
import ekwanzaLogoAsset from "@/assets/e-kwanza.webp.asset.json";
const ekwanzaLogo = ekwanzaLogoAsset.url;
import unitelMoneyLogoAsset from "@/assets/unitel-money.webp.asset.json";
const unitelMoneyLogo = unitelMoneyLogoAsset.url;
import kintuLogoAsset from "@/assets/kintu-logo.svg.asset.json";
const kintuLogo = kintuLogoAsset.url;
import culongaLogoAsset from "@/assets/culonga-logo.png.asset.json";
const culongaLogo = culongaLogoAsset.url;
import cursorLogoAsset from "@/assets/cursor-logo.webp.asset.json";
const cursorLogo = cursorLogoAsset.url;
import lovableLogoAsset from "@/assets/lovable-logo.webp.asset.json";
const lovableLogo = lovableLogoAsset.url;
import v0LogoAsset from "@/assets/v0-logo.webp.asset.json";
const v0Logo = v0LogoAsset.url;
import boltLogoAsset from "@/assets/bolt-logo.webp.asset.json";
const boltLogo = boltLogoAsset.url;
import replitLogoAsset from "@/assets/replit-logo.webp.asset.json";
const replitLogo = replitLogoAsset.url;
import claudeLogoAsset from "@/assets/claude-logo.webp.asset.json";
const claudeLogo = claudeLogoAsset.url;
import { TextShimmerWave } from "@/components/ui/text-shimmer-wave";
import { convertImageToWebP } from "@/lib/imageOptimization";

const PROMPT_TYPES = [
  { value: "cursor", label: "Cursor", logo: cursorLogo },
  { value: "lovable", label: "Lovable", logo: lovableLogo },
  { value: "v0", label: "v0", logo: v0Logo },
  { value: "bolt", label: "Bolt.new", logo: boltLogo },
  { value: "replit", label: "Replit", logo: replitLogo },
  { value: "claude", label: "Claude Code", logo: claudeLogo },
  { value: "plain", label: "Texto simples", logo: null },
];

interface PaymentGateway {
  id: string;
  name: string;
  subtitle: string;
  logo: string;
  available: boolean;
  entityPlaceholder?: string;
}

const paymentGateways: PaymentGateway[] = [
  { id: 'paypay', name: 'PayPay', subtitle: 'Prestadora de Pagamento', logo: paypayLogo, available: true, entityPlaceholder: '10116' },
  { id: 'ekwanza', name: 'É-kwanza', subtitle: 'Prestadora de Pagamento', logo: ekwanzaLogo, available: true, entityPlaceholder: '00525' },
  { id: 'unitelmoney', name: 'Unitel Money', subtitle: 'Prestadora de Pagamento', logo: unitelMoneyLogo, available: true, entityPlaceholder: '00930' },
];

interface Checkout {
  id: string;
  name: string;
}

interface UtmifyIntegration {
  id: string;
  utmify_id: string;
  connected: boolean;
  last_sync: string | null;
  currency_mode: string;
  exchange_rate_usd: number | null;
  exchange_rate_brl: number | null;
}

interface FacebookPixel {
  id: string;
  name: string | null;
  pixel_id: string;
  checkout_id: string | null;
  active: boolean;
  last_sync: string | null;
  access_token: string | null;
}

interface Webhook {
  id: string;
  url: string;
  event_type: string;
  active: boolean;
  last_triggered: string | null;
}

interface ClickPayConfig {
  id: string;
  api_key: string;
  public_key: string | null;
  webhook_secret: string | null;
  active: boolean;
  last_sync: string | null;
}

interface PlatformIntegration {
  id: string;
  platform: string;
  api_key: string;
  public_key: string | null;
  webhook_secret: string | null;
  active: boolean;
  last_sync: string | null;
}

const SUPABASE_PROJECT_ID = 'dksateditljqurkwvvyg';
const WEBHOOK_RECEIVER_BASE_URL = `https://${SUPABASE_PROJECT_ID}.supabase.co/functions/v1/webhook-receiver`;

const Integrations = () => {
  const { user } = useAuth();
  const { isAdmin } = useAdmin();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const initialLoadRef = useRef(true);
  const [checkouts, setCheckouts] = useState<Checkout[]>([]);
  
  const [activeTab, setActiveTab] = useState("gateways");
  const [utmifyDialogOpen, setUtmifyDialogOpen] = useState(false);
  const [pixelDialogOpen, setPixelDialogOpen] = useState(false);
  const [webhookDialogOpen, setWebhookDialogOpen] = useState(false);
  const [summarySheetOpen, setSummarySheetOpen] = useState(false);
  const [gatewayDialogOpen, setGatewayDialogOpen] = useState(false);
  const [selectedGateway, setSelectedGateway] = useState<PaymentGateway | null>(null);
  const [gatewayConfig, setGatewayConfig] = useState({ account_name: "", entity: "", reference: "" });
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [savingGateway, setSavingGateway] = useState(false);
  const [gatewayConfigs, setGatewayConfigs] = useState<Record<string, Array<{ id: string; account_name: string; entity: string; reference: string; is_default: boolean }>>>({});
  const [deleteGatewayConfirmOpen, setDeleteGatewayConfirmOpen] = useState(false);
  const [gatewayToDelete, setGatewayToDelete] = useState<string | null>(null);
  const [accountToDelete, setAccountToDelete] = useState<string | null>(null);
  const [deletingGateway, setDeletingGateway] = useState(false);
  const [gatewayAccountsSheetOpen, setGatewayAccountsSheetOpen] = useState(false);
  
  const [utmifyId, setUtmifyId] = useState("");
  const [utmifyCurrencyMode, setUtmifyCurrencyMode] = useState("USD");
  const [utmifyExchangeRateUsd, setUtmifyExchangeRateUsd] = useState("");
  const [utmifyExchangeRateBrl, setUtmifyExchangeRateBrl] = useState("");
  const [utmifyRateUsdMin, setUtmifyRateUsdMin] = useState("");
  const [utmifyRateUsdMax, setUtmifyRateUsdMax] = useState("");
  const [utmifyRateBrlMin, setUtmifyRateBrlMin] = useState("");
  const [utmifyRateBrlMax, setUtmifyRateBrlMax] = useState("");
  const [showUsdHelper, setShowUsdHelper] = useState(false);
  const [showBrlHelper, setShowBrlHelper] = useState(false);
  const [utmifyIntegration, setUtmifyIntegration] = useState<UtmifyIntegration | null>(null);

  const [pixels, setPixels] = useState<FacebookPixel[]>([]);
  const [newPixel, setNewPixel] = useState({ name: "", pixel_id: "", checkout_id: "global", access_token: "" });
  
  const [webhooks, setWebhooks] = useState<Webhook[]>([]);
  const [newWebhook, setNewWebhook] = useState({ url: "", event_type: "purchase_confirmed" });
  
  const [resendingEvents, setResendingEvents] = useState(false);
  const [selectedCheckoutForResend, setSelectedCheckoutForResend] = useState("all");
  const [selectedPeriodForResend, setSelectedPeriodForResend] = useState("all");
  const [selectedPixelForResend, setSelectedPixelForResend] = useState("all");
  const [confirmResendOpen, setConfirmResendOpen] = useState(false);
  const [resendResult, setResendResult] = useState<{
    success: boolean;
    processedReceipts: number;
    sentEvents: number;
    totalReceipts: number;
    results?: Array<{
      receipt_id: string;
      customer_name: string;
      amount: number;
      success: boolean;
      events_sent?: number;
      error?: string;
    }>;
  } | null>(null);
  const [testingPixel, setTestingPixel] = useState<string | null>(null);
  const [testingCAPI, setTestingCAPI] = useState<string | null>(null);
  const [testEventCode, setTestEventCode] = useState("");
  
  // Estados para confirmação de exclusão
  const [deletePixelId, setDeletePixelId] = useState<string | null>(null);
  const [replicatePixelId, setReplicatePixelId] = useState<string | null>(null);
  const [replicateTargetCheckout, setReplicateTargetCheckout] = useState("");
  const [deleteWebhookId, setDeleteWebhookId] = useState<string | null>(null);

  // Estado para edição de pixel
  const [editingPixel, setEditingPixel] = useState<FacebookPixel | null>(null);
  const [editPixelData, setEditPixelData] = useState({ name: "", pixel_id: "", checkout_id: "global", access_token: "" });
  const [editPixelDialogOpen, setEditPixelDialogOpen] = useState(false);
  const [savingPixelEdit, setSavingPixelEdit] = useState(false);

  // Estados para ClickPay
  const [clickpayDialogOpen, setClickpayDialogOpen] = useState(false);
  const [clickpayConfig, setClickpayConfig] = useState<ClickPayConfig | null>(null);
  const [newClickpayConfig, setNewClickpayConfig] = useState({ api_key: "", public_key: "", webhook_secret: "" });
  const [showPublicKey, setShowPublicKey] = useState(false);
  const [savingClickpay, setSavingClickpay] = useState(false);
  const [testingClickpay, setTestingClickpay] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showAdvancedClickpay, setShowAdvancedClickpay] = useState(false);

  // Estados para Kintu e Culonga (platform_integrations genérico)
  const [platformIntegrations, setPlatformIntegrations] = useState<Record<string, PlatformIntegration | null>>({
    kintu: null,
    culonga: null,
  });
  const [platformDialogOpen, setPlatformDialogOpen] = useState<string | null>(null); // nome da plataforma
  const [newPlatformConfig, setNewPlatformConfig] = useState({ api_key: "", public_key: "", webhook_secret: "" });
  const [savingPlatform, setSavingPlatform] = useState(false);
  const [showPlatformApiKey, setShowPlatformApiKey] = useState(false);
  const [showPlatformPublicKey, setShowPlatformPublicKey] = useState(false);
  const [showPlatformWebhookSecret, setShowPlatformWebhookSecret] = useState(false);
  const [copiedWebhookUrl, setCopiedWebhookUrl] = useState<string | null>(null);

  // Estados para API Integrations
  const [apiIntegrations, setApiIntegrations] = useState<any[]>([]);
  const [apiDialogOpen, setApiDialogOpen] = useState(false);
  const [editingApiIntegration, setEditingApiIntegration] = useState<any | null>(null);
  const [savingApi, setSavingApi] = useState(false);
  const [deleteApiId, setDeleteApiId] = useState<string | null>(null);
  const [testingApiId, setTestingApiId] = useState<string | null>(null);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiFullDescription, setAiFullDescription] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiInstructions, setAiInstructions] = useState<string | null>(null);
  const [aiHeadersComments, setAiHeadersComments] = useState<Record<string, string> | null>(null);
  const [apiUrlType, setApiUrlType] = useState<'external' | 'empire'>('external');
  const [aiBodyComments, setAiBodyComments] = useState<Record<string, string> | null>(null);
  const [copyPromptDialogOpen, setCopyPromptDialogOpen] = useState(false);
  const [promptType, setPromptType] = useState<string>("cursor");
  const [aiAttachments, setAiAttachments] = useState<Array<{ name: string; url: string; type: string }>>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const aiFileInputRef = useRef<HTMLInputElement>(null);
  const [aiQuestions, setAiQuestions] = useState<Array<{ id: string; question: string; options?: string[] }>>([]);
  const [aiAnswers, setAiAnswers] = useState<Record<string, string>>({});
  const [showAiQuestionsModal, setShowAiQuestionsModal] = useState(false);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [newApiIntegration, setNewApiIntegration] = useState({
    name: "",
    description: "",
    api_url: "",
    api_method: "POST",
    api_headers: "{}",
    api_body_template: '{\n  "customer": "{{customer_name}}",\n  "email": "{{customer_email}}",\n  "phone": "{{customer_phone}}",\n  "amount": "{{amount}}",\n  "product": "{{checkout_name}}"\n}',
    trigger_event: "purchase_confirmed",
  });

  useEffect(() => {
    if (user?.id) {
      loadData();
    }
  }, [user?.id]);

  const loadData = async () => {
    if (!user?.id) return;
    
    try {
      if (initialLoadRef.current) setLoading(true);
      
      // Load gateway configs
      const { data: gatewayData } = await supabase
        .from("gateway_configs")
        .select("id, gateway_id, entity, reference, account_name, is_default")
        .eq("user_id", user.id);
      
      if (gatewayData) {
        const configs: Record<string, Array<{ id: string; account_name: string; entity: string; reference: string; is_default: boolean }>> = {};
        gatewayData.forEach((g: any) => {
          if (!configs[g.gateway_id]) configs[g.gateway_id] = [];
          configs[g.gateway_id].push({ id: g.id, account_name: g.account_name, entity: g.entity, reference: g.reference, is_default: g.is_default });
        });
        setGatewayConfigs(configs);
      }
      
      const { data: checkoutsData } = await supabase
        .from("checkouts")
        .select("id, name")
        .eq("user_id", user?.id);
      
      if (checkoutsData) setCheckouts(checkoutsData);

      const { data: utmifyData } = await supabase
        .from("utmify_integration")
        .select("*")
        .eq("user_id", user?.id)
        .maybeSingle();
      
      if (utmifyData) {
        setUtmifyIntegration(utmifyData as any);
        setUtmifyId(utmifyData.utmify_id);
        setUtmifyCurrencyMode((utmifyData as any).currency_mode || 'USD');
        setUtmifyExchangeRateUsd((utmifyData as any).exchange_rate_usd?.toString() || '');
        setUtmifyExchangeRateBrl((utmifyData as any).exchange_rate_brl?.toString() || '');
      }

      const { data: pixelsData } = await supabase
        .from("facebook_pixels")
        .select("*")
        .eq("user_id", user?.id)
        .order("created_at", { ascending: false });
      
      if (pixelsData) setPixels(pixelsData);

      const { data: webhooksData } = await supabase
        .from("webhooks")
        .select("*")
        .eq("user_id", user?.id)
        .order("created_at", { ascending: false });
      
      if (webhooksData) setWebhooks(webhooksData);

      // Load ClickPay config
      const { data: clickpayData } = await supabase
        .from("clickpay_config")
        .select("*")
        .eq("user_id", user?.id)
        .maybeSingle();
      
      if (clickpayData) {
        setClickpayConfig(clickpayData);
        setNewClickpayConfig({
          api_key: clickpayData.api_key || "",
          public_key: clickpayData.public_key || "",
          webhook_secret: clickpayData.webhook_secret || ""
        });
      }

      // Load platform integrations (Kintu, Culonga, etc.)
      const { data: platformData } = await supabase
        .from("platform_integrations" as any)
        .select("*")
        .eq("user_id", user?.id);
      
      if (platformData) {
        const integrations: Record<string, PlatformIntegration | null> = { kintu: null, culonga: null };
        (platformData as any[]).forEach((item: any) => {
          integrations[item.platform] = item;
        });
        setPlatformIntegrations(integrations);
      }

      // Load API integrations
      const { data: apiData } = await supabase
        .from("api_integrations" as any)
        .select("*")
        .eq("user_id", user?.id)
        .order("created_at", { ascending: false });
      
      if (apiData) {
        setApiIntegrations(apiData as any[]);
      }

    } catch (error: any) {
      toast({
        title: "Erro ao carregar integrações",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      initialLoadRef.current = false;
    }
  };

  // ========== API Integration Handlers ==========
  const handleSaveApiIntegration = async () => {
    if (!user?.id || !newApiIntegration.name.trim() || !newApiIntegration.api_url.trim()) {
      toast({ title: "Erro", description: "Preencha o nome e a URL da API", variant: "destructive" });
      return;
    }
    try {
      setSavingApi(true);
      let parsedHeaders = {};
      let parsedBody = {};
      try { parsedHeaders = JSON.parse(newApiIntegration.api_headers); } catch { parsedHeaders = {}; }
      try { parsedBody = JSON.parse(newApiIntegration.api_body_template); } catch { parsedBody = {}; }
      const payload = {
        user_id: user.id,
        name: newApiIntegration.name.trim(),
        description: newApiIntegration.description.trim() || null,
        api_url: newApiIntegration.api_url.trim(),
        api_method: newApiIntegration.api_method,
        api_headers: parsedHeaders,
        api_body_template: parsedBody,
        trigger_event: newApiIntegration.trigger_event,
      };
      if (editingApiIntegration) {
        const { error } = await supabase.from("api_integrations" as any).update(payload as any).eq("id", editingApiIntegration.id);
        if (error) throw error;
        toast({ title: "Integração API atualizada!" });
      } else {
        const { error } = await supabase.from("api_integrations" as any).insert(payload as any);
        if (error) throw error;
        toast({ title: "Integração API criada!" });
      }
      setApiDialogOpen(false);
      setEditingApiIntegration(null);
      setNewApiIntegration({
        name: "", description: "", api_url: "", api_method: "POST",
        api_headers: "{}",
        api_body_template: '{\n  "customer": "{{customer_name}}",\n  "email": "{{customer_email}}",\n  "phone": "{{customer_phone}}",\n  "amount": "{{amount}}",\n  "product": "{{checkout_name}}"\n}',
        trigger_event: "purchase_confirmed",
      });
      loadData();
    } catch (error: any) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    } finally {
      setSavingApi(false);
    }
  };

  const handleDeleteApiIntegration = async (id: string) => {
    try {
      const { error } = await supabase.from("api_integrations" as any).delete().eq("id", id);
      if (error) throw error;
      toast({ title: "Integração API removida" });
      setDeleteApiId(null);
      loadData();
    } catch (error: any) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    }
  };

  const handleTestApiIntegration = async (integration: any) => {
    setTestingApiId(integration.id);
    try {
      const testData = {
        user_id: user?.id,
        trigger_event: integration.trigger_event,
        transaction_data: {
          customer_name: "Cliente Teste",
          customer_email: "teste@exemplo.com",
          customer_phone: "923000000",
          amount: 5000,
          checkout_name: "Produto de Teste",
          checkout_id: "test-checkout-id",
          transaction_id: "test-txn-" + Date.now(),
          status: integration.trigger_event === "purchase_confirmed" ? "approved" : integration.trigger_event === "purchase_created" ? "pending" : "failed",
        },
      };

      const { data, error } = await invokeEmpire("trigger-api-integration", { body: testData });

      if (error) throw error;

      const result = data?.results?.[0];
      if (result?.success) {
        toast({ title: "Teste enviado com sucesso!", description: `A URL ${integration.api_url} respondeu com status ${result.status}.` });
      } else if (result) {
        toast({ title: "Teste enviado, mas houve erro", description: result.error || `Status: ${result.status}`, variant: "destructive" });
      } else {
        toast({ title: "Teste executado", description: data?.message || "Nenhuma integração activa encontrada para este evento." });
      }
      loadData();
    } catch (error: any) {
      toast({ title: "Erro ao testar", description: error.message, variant: "destructive" });
    } finally {
      setTestingApiId(null);
    }
  };

  const handleToggleApiIntegration = async (id: string, active: boolean) => {
    try {
      const { error } = await supabase.from("api_integrations" as any).update({ active } as any).eq("id", id);
      if (error) throw error;
      setApiIntegrations(prev => prev.map(a => a.id === id ? { ...a, active } : a));
    } catch (error: any) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    }
  };

  const openEditApiIntegration = (integration: any) => {
    setEditingApiIntegration(integration);
    setNewApiIntegration({
      name: integration.name,
      description: integration.description || "",
      api_url: integration.api_url,
      api_method: integration.api_method,
      api_headers: JSON.stringify(integration.api_headers || {}, null, 2),
      api_body_template: JSON.stringify(integration.api_body_template || {}, null, 2),
      trigger_event: integration.trigger_event,
    });
    setApiDialogOpen(true);
  };

  const triggerEventLabels: Record<string, string> = {
    purchase_confirmed: "Compra confirmada",
    purchase_created: "Compra criada",
    purchase_failed: "Compra falhou",
  };

  const templateVariables = [
    { var: "{{customer_name}}", desc: "Nome do cliente" },
    { var: "{{customer_email}}", desc: "Email do cliente" },
    { var: "{{customer_phone}}", desc: "Telefone do cliente" },
    { var: "{{amount}}", desc: "Valor da compra" },
    { var: "{{checkout_name}}", desc: "Nome do checkout" },
    { var: "{{checkout_id}}", desc: "ID do checkout" },
    { var: "{{transaction_id}}", desc: "ID da transação" },
    { var: "{{status}}", desc: "Status da transação" },
  ];

  const aiSuggestions = [
    "Enviar dados de venda para o meu webhook do Zapier",
    "Notificar no meu CRM quando uma venda for aprovada",
    "Enviar dados do cliente para o Google Sheets via Make",
    "Integrar com a API do meu sistema de entregas",
  ];

  const handleAiFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !user?.id) return;
    
    setUploadingFiles(true);
    try {
      const newAttachments: Array<{ name: string; url: string; type: string }> = [];
      for (const original of Array.from(files)) {
        if (original.size > 10 * 1024 * 1024) {
          toast({ title: "Ficheiro muito grande", description: `${original.name} excede 10MB`, variant: "destructive" });
          continue;
        }
        const file = await convertImageToWebP(original);
        const ext = file.name.split('.').pop();
        const path = `ai-assistant/${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage.from('uploads').upload(path, file);
        if (error) throw error;
        const { data: urlData } = supabase.storage.from('uploads').getPublicUrl(path);
        newAttachments.push({ name: original.name, url: urlData.publicUrl, type: file.type });
      }
      setAiAttachments(prev => [...prev, ...newAttachments]);
    } catch (error: any) {
      toast({ title: "Erro ao carregar ficheiro", description: error.message, variant: "destructive" });
    } finally {
      setUploadingFiles(false);
      if (aiFileInputRef.current) aiFileInputRef.current.value = '';
    }
  };

  const handleAiGenerate = async (forceGenerate = false, answersOverride?: Record<string, string>) => {
    if (!aiPrompt.trim() && aiAttachments.length === 0) {
      toast({ title: "Erro", description: "Descreva o que pretende integrar.", variant: "destructive" });
      return;
    }

    const attachmentsPayload = aiAttachments.length > 0 ? aiAttachments.map(a => ({ url: a.url, type: a.type, name: a.name })) : undefined;

    // Step 1: Analyze (unless forced or already have answers)
    if (!forceGenerate && !answersOverride) {
      setAiAnalyzing(true);
      try {
        const { data, error } = await invokeEmpire('ai-integration-assistant', {
          body: { description: aiPrompt, attachments: attachmentsPayload, mode: 'analyze' },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);

        if (data?.needs_clarification && data?.questions?.length > 0) {
          setAiQuestions(data.questions);
          setAiAnswers({});
          setShowAiQuestionsModal(true);
          setAiAnalyzing(false);
          return;
        }
        // No clarification needed, proceed to generate
        setAiFullDescription(aiPrompt);
      } catch (error: any) {
        toast({ title: "Erro do assistente IA", description: error.message, variant: "destructive" });
        setAiAnalyzing(false);
        return;
      }
      setAiAnalyzing(false);
    } else if (!answersOverride) {
      // Direct generate without analyze step
      setAiFullDescription(aiPrompt);
    }

    // Step 2: Generate
    setAiLoading(true);
    setAiInstructions(null);
    setAiHeadersComments(null);
    setAiBodyComments(null);
    try {
      const { data, error } = await invokeEmpire('ai-integration-assistant', {
        body: { 
          description: aiPrompt,
          attachments: attachmentsPayload,
          mode: 'generate',
          answers: answersOverride || undefined,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const config = data.config;
      if (!config) throw new Error('Configuração não gerada');

      const defaultHeaders = { "Content-Type": "application/json" };

      const headers = config.api_headers && Object.keys(config.api_headers).length > 0 
        ? config.api_headers 
        : defaultHeaders;
      const body = config.api_body_template && Object.keys(config.api_body_template).length > 0 
        ? config.api_body_template 
        : {};

      // If AI returned empty URL, auto-set to Empire API URL
      const aiUrl = (config.api_url || "").trim();
      if (!aiUrl) {
        setApiUrlType('empire');
      }

      setNewApiIntegration({
        name: config.name || "",
        description: config.description || "",
        api_url: aiUrl,
        api_method: config.api_method || "POST",
        api_headers: JSON.stringify(headers, null, 2),
        api_body_template: JSON.stringify(body, null, 2),
        trigger_event: config.trigger_event || "purchase_confirmed",
      });
      setAiInstructions(config.instructions || null);
      setAiHeadersComments(config.api_headers_comments || null);
      setAiBodyComments(config.api_body_comments || null);
      setEditingApiIntegration(null);
      setApiDialogOpen(true);
      setAiAttachments([]);
      toast({ title: "Configuração gerada!", description: "Revise os dados e ajuste a URL antes de guardar." });
    } catch (error: any) {
      toast({ title: "Erro do assistente IA", description: error.message, variant: "destructive" });
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmitAiAnswers = () => {
    // Validate all questions are answered
    const unanswered = aiQuestions.filter(q => !aiAnswers[q.id]?.trim());
    if (unanswered.length > 0) {
      toast({ title: "Responda todas as perguntas", description: `Faltam ${unanswered.length} resposta(s) por preencher.`, variant: "destructive" });
      return;
    }
    setShowAiQuestionsModal(false);
    // Build answers map with question text instead of raw IDs
    const enrichedAnswers: Record<string, string> = {};
    aiQuestions.forEach(q => {
      if (aiAnswers[q.id]) {
        enrichedAnswers[q.question] = aiAnswers[q.id];
      }
    });
    // Build full description for copy prompt
    let fullDesc = aiPrompt || '';
    if (Object.keys(enrichedAnswers).length > 0) {
      fullDesc += '\n\n--- Respostas adicionais ---\n';
      for (const [question, answer] of Object.entries(enrichedAnswers)) {
        fullDesc += `• ${question}: ${answer}\n`;
      }
    }
    setAiFullDescription(fullDesc);
    handleAiGenerate(true, enrichedAnswers);
  };

  const handleSkipAiQuestions = () => {
    setShowAiQuestionsModal(false);
    handleAiGenerate(true);
  };

  const handleConnectUtmify = async () => {
    if (!utmifyId.trim()) {
      toast({
        title: "Erro",
        description: "Insira o ID de integração UTMIFY",
        variant: "destructive",
      });
      return;
    }

    try {
      const exchangeData = {
        currency_mode: utmifyCurrencyMode,
        exchange_rate_usd: utmifyExchangeRateUsd ? parseFloat(utmifyExchangeRateUsd) : null,
        exchange_rate_brl: utmifyExchangeRateBrl ? parseFloat(utmifyExchangeRateBrl) : null,
      };

      if (utmifyIntegration) {
        const { error } = await supabase
          .from("utmify_integration")
          .update({ utmify_id: utmifyId, connected: true, ...exchangeData } as any)
          .eq("id", utmifyIntegration.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("utmify_integration")
          .insert({
            user_id: user?.id,
            utmify_id: utmifyId,
            connected: true,
            ...exchangeData,
          } as any);

        if (error) throw error;
      }

      toast({
        title: "Sucesso!",
        description: "Integração UTMIFY conectada",
      });
      
      setUtmifyDialogOpen(false);
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao conectar UTMIFY",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleAddPixel = async () => {
    const trimmedPixelId = newPixel.pixel_id.trim();
    
    if (!trimmedPixelId) {
      toast({
        title: "Erro",
        description: "Insira o ID do Pixel",
        variant: "destructive",
      });
      return;
    }

    // Validate pixel ID format (must be 15-20 digits)
    if (!/^\d{15,20}$/.test(trimmedPixelId)) {
      toast({
        title: "Erro",
        description: "O Pixel ID deve ter entre 15 e 20 dígitos",
        variant: "destructive",
      });
      return;
    }

    try {
      const { error } = await supabase.from("facebook_pixels").insert({
        user_id: user?.id,
        name: newPixel.name || null,
        pixel_id: trimmedPixelId,
        checkout_id: newPixel.checkout_id === "global" ? null : newPixel.checkout_id,
        access_token: newPixel.access_token || null,
        active: true,
      });

      if (error) throw error;

      toast({
        title: "Sucesso!",
        description: "Pixel do Facebook adicionado",
      });
      
      setNewPixel({ name: "", pixel_id: "", checkout_id: "global", access_token: "" });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao adicionar pixel",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleOpenEditPixel = (pixel: FacebookPixel) => {
    setEditingPixel(pixel);
    setEditPixelData({
      name: pixel.name || "",
      pixel_id: pixel.pixel_id,
      checkout_id: pixel.checkout_id || "global",
      access_token: pixel.access_token || "",
    });
    setEditPixelDialogOpen(true);
  };

  const handleSaveEditPixel = async () => {
    if (!editingPixel) return;
    const trimmedPixelId = editPixelData.pixel_id.trim();
    if (!trimmedPixelId) {
      toast({ title: "Erro", description: "Insira o ID do Pixel", variant: "destructive" });
      return;
    }
    if (!/^\d{15,20}$/.test(trimmedPixelId)) {
      toast({ title: "Erro", description: "O Pixel ID deve ter entre 15 e 20 dígitos", variant: "destructive" });
      return;
    }

    setSavingPixelEdit(true);
    try {
      const { error } = await supabase
        .from("facebook_pixels")
        .update({
          name: editPixelData.name || null,
          pixel_id: trimmedPixelId,
          checkout_id: editPixelData.checkout_id === "global" ? null : editPixelData.checkout_id,
          access_token: editPixelData.access_token || null,
        })
        .eq("id", editingPixel.id);

      if (error) throw error;

      toast({ title: "Sucesso!", description: "Pixel atualizado com sucesso" });
      setEditPixelDialogOpen(false);
      setEditingPixel(null);
      loadData();
    } catch (error: any) {
      toast({ title: "Erro ao atualizar pixel", description: error.message, variant: "destructive" });
    } finally {
      setSavingPixelEdit(false);
    }
  };

  const handleTogglePixel = async (pixelId: string, currentActive: boolean) => {
    try {
      const { error } = await supabase
        .from("facebook_pixels")
        .update({ active: !currentActive })
        .eq("id", pixelId);

      if (error) throw error;

      toast({
        title: "Sucesso!",
        description: `Pixel ${!currentActive ? "ativado" : "desativado"}`,
      });
      
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDeletePixel = async (pixelId: string) => {
    try {
      const { error } = await supabase
        .from("facebook_pixels")
        .delete()
        .eq("id", pixelId);

      if (error) throw error;

      toast({
        title: "Sucesso!",
        description: "Pixel removido",
      });
      
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleReplicatePixel = async (pixel: FacebookPixel) => {
    if (!replicateTargetCheckout || !user?.id) return;
    
    try {
      const targetCheckoutId = replicateTargetCheckout === "global" ? null : replicateTargetCheckout;
      const targetName = replicateTargetCheckout === "global" 
        ? `${pixel.name || pixel.pixel_id} (Global - cópia)`
        : `${pixel.name || pixel.pixel_id} (${checkouts.find(c => c.id === replicateTargetCheckout)?.name || 'cópia'})`;

      const { error } = await supabase.from("facebook_pixels").insert({
        user_id: user.id,
        name: targetName,
        pixel_id: pixel.pixel_id,
        checkout_id: targetCheckoutId,
        access_token: pixel.access_token,
        active: true,
      });

      if (error) throw error;

      toast({
        title: "Sucesso!",
        description: "Pixel replicado com sucesso",
      });
      
      setReplicatePixelId(null);
      setReplicateTargetCheckout("");
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao replicar pixel",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDeleteGatewayConfig = async () => {
    if (!user) return;
    
    try {
      setDeletingGateway(true);
      
      if (accountToDelete) {
        // Delete specific account
        const { error } = await supabase
          .from("gateway_configs")
          .delete()
          .eq("id", accountToDelete);

        if (error) throw error;
      } else if (gatewayToDelete) {
        // Delete all accounts for a gateway
        const { error } = await supabase
          .from("gateway_configs")
          .delete()
          .eq("user_id", user.id)
          .eq("gateway_id", gatewayToDelete);

        if (error) throw error;
      }

      toast({
        title: "Sucesso!",
        description: "Conta removida",
      });
      
      setDeleteGatewayConfirmOpen(false);
      setGatewayToDelete(null);
      setAccountToDelete(null);
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setDeletingGateway(false);
    }
  };

  const handleResendFacebookEvents = async () => {
    if (resendingEvents) return;
    
    try {
      setResendingEvents(true);
      setConfirmResendOpen(false);
      
      toast({
        title: "Processando...",
        description: "Reenviando eventos históricos para o Facebook",
      });

      const { data, error } = await invokeEmpire('resend-facebook-events', {
        body: { 
          checkoutId: selectedCheckoutForResend,
          period: selectedPeriodForResend,
          pixelId: selectedPixelForResend
        }
      });

      if (error) throw error;

      // Guardar resultado detalhado
      setResendResult({
        success: true,
        processedReceipts: data.processedReceipts || 0,
        sentEvents: data.sentEvents || 0,
        totalReceipts: data.totalReceipts || 0,
        results: data.results || []
      });

      toast({
        title: "Sucesso!",
        description: `${data.sentEvents} evento(s) enviado(s) para o Facebook de ${data.processedReceipts} comprovativo(s)`,
      });
      
    } catch (error: any) {
      setResendResult({
        success: false,
        processedReceipts: 0,
        sentEvents: 0,
        totalReceipts: 0
      });
      toast({
        title: "Erro",
        description: error.message || "Erro ao reenviar eventos",
        variant: "destructive",
      });
    } finally {
      setResendingEvents(false);
    }
  };

  const handleTestPixel = async (pixelId: string, fbPixelId: string) => {
    setTestingPixel(pixelId);
    
    try {
      // Carregar script do Facebook se não existir
      if (!(window as any).fbq) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://connect.facebook.net/en_US/fbevents.js';
          script.async = true;
          script.onload = () => {
            // Inicializar fbq após carregar o script
            (window as any).fbq = (window as any).fbq || function() {
              ((window as any).fbq.q = (window as any).fbq.q || []).push(arguments);
            };
            (window as any)._fbq = (window as any)._fbq || (window as any).fbq;
            resolve();
          };
          script.onerror = () => reject(new Error('Erro ao carregar script do Facebook'));
          document.head.appendChild(script);
        });
      }
      
      // Inicializar o pixel
      (window as any).fbq('init', fbPixelId);
      
      // Disparar evento de teste (PageView)
      (window as any).fbq('track', 'PageView');
      
      // Atualizar last_sync no banco
      await supabase
        .from("facebook_pixels")
        .update({ last_sync: new Date().toISOString() })
        .eq("id", pixelId);
      
      toast({
        title: "✅ Client-side OK!",
        description: `PageView enviado para Pixel ${fbPixelId}. Verifique no Events Manager.`,
      });
      
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao testar pixel",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setTestingPixel(null);
    }
  };

  const handleTestCAPI = async (pixelId: string, fbPixelId: string, accessToken: string) => {
    if (!accessToken) {
      toast({
        title: "Erro",
        description: "Este pixel não tem Access Token configurado",
        variant: "destructive",
      });
      return;
    }

    setTestingCAPI(pixelId);
    
    try {
      console.log("🚀 Testing CAPI for pixel:", fbPixelId);
      console.log("   Test Event Code:", testEventCode || "none");

      const { data, error } = await invokeEmpire('send-facebook-conversion', {
        body: { 
          isTest: true,
          testEventCode: testEventCode || undefined,
          testData: {
            pixelId: fbPixelId,
            accessToken: accessToken,
            email: 'test@empirepay.com',
            phone: '912345678',
            name: 'Test Customer',
            value: 1.00,
            currency: 'AOA',
            productName: 'Test Product'
          }
        }
      });
      
      if (error) throw error;
      
      await supabase
        .from("facebook_pixels")
        .update({ last_sync: new Date().toISOString() })
        .eq("id", pixelId);
      
      toast({
        title: "✅ CAPI Enviado!",
        description: testEventCode 
          ? `Evento de teste enviado com código ${testEventCode}. Verifique no Events Manager → Test Events.`
          : `Evento Purchase enviado via servidor. Verifique no Events Manager.`,
      });
      
      loadData();
    } catch (error: any) {
      console.error("❌ Error testing CAPI:", error);
      toast({
        title: "Erro ao testar CAPI",
        description: error.message || "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setTestingCAPI(null);
    }
  };

  const handleAddWebhook = async () => {
    if (!newWebhook.url.trim()) {
      toast({
        title: "Erro",
        description: "Insira a URL do webhook",
        variant: "destructive",
      });
      return;
    }

    try {
      const { error } = await supabase.from("webhooks").insert({
        user_id: user?.id,
        url: newWebhook.url,
        event_type: newWebhook.event_type,
        active: true,
      });

      if (error) throw error;

      toast({
        title: "Sucesso!",
        description: "Webhook adicionado",
      });
      
      setNewWebhook({ url: "", event_type: "purchase_confirmed" });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao adicionar webhook",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleToggleWebhook = async (webhookId: string, currentActive: boolean) => {
    try {
      const { error } = await supabase
        .from("webhooks")
        .update({ active: !currentActive })
        .eq("id", webhookId);

      if (error) throw error;

      toast({
        title: "Sucesso!",
        description: `Webhook ${!currentActive ? "ativado" : "desativado"}`,
      });
      
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDeleteWebhook = async (webhookId: string) => {
    try {
      const { error } = await supabase
        .from("webhooks")
        .delete()
        .eq("id", webhookId);

      if (error) throw error;

      toast({
        title: "Sucesso!",
        description: "Webhook removido",
      });
      
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleTestWebhook = async (webhookId: string, url: string) => {
    try {
      const testPayload = {
        event: "test",
        timestamp: new Date().toISOString(),
        data: {
          message: "Este é um teste de webhook do EmpirePay"
        }
      };

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(testPayload),
      });

      if (response.ok) {
        await supabase
          .from("webhooks")
          .update({ last_triggered: new Date().toISOString() })
          .eq("id", webhookId);

        toast({
          title: "Sucesso!",
          description: "Webhook testado com sucesso",
        });
        
        loadData();
      } else {
        throw new Error(`Erro HTTP: ${response.status}`);
      }
    } catch (error: any) {
      toast({
        title: "Erro ao testar webhook",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  // ClickPay handlers
  const handleSaveClickpay = async () => {
    if (!newClickpayConfig.api_key.trim()) {
      toast({
        title: "Erro",
        description: "Insira a Secret Key do ClickPay",
        variant: "destructive",
      });
      return;
    }

    if (!newClickpayConfig.public_key?.trim()) {
      toast({
        title: "Erro",
        description: "Insira a Public Key do ClickPay",
        variant: "destructive",
      });
      return;
    }

    setSavingClickpay(true);
    try {
      if (clickpayConfig) {
        // Update existing
        const { error } = await supabase
          .from("clickpay_config")
          .update({
            api_key: newClickpayConfig.api_key.trim(),
            public_key: newClickpayConfig.public_key?.trim() || null,
            webhook_secret: newClickpayConfig.webhook_secret?.trim() || null,
            active: true,
          })
          .eq("id", clickpayConfig.id);

        if (error) throw error;
      } else {
        // Insert new
        const { error } = await supabase
          .from("clickpay_config")
          .insert({
            user_id: user?.id,
            api_key: newClickpayConfig.api_key.trim(),
            public_key: newClickpayConfig.public_key?.trim() || null,
            webhook_secret: newClickpayConfig.webhook_secret?.trim() || null,
            active: true,
          });

        if (error) throw error;
      }

      toast({
        title: "Sucesso!",
        description: "Integração ClickPay configurada",
      });
      
      setClickpayDialogOpen(false);
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao salvar ClickPay",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSavingClickpay(false);
    }
  };

  const handleToggleClickpay = async () => {
    if (!clickpayConfig) return;

    try {
      const { error } = await supabase
        .from("clickpay_config")
        .update({ active: !clickpayConfig.active })
        .eq("id", clickpayConfig.id);

      if (error) throw error;

      toast({
        title: "Sucesso!",
        description: `ClickPay ${!clickpayConfig.active ? "ativado" : "desativado"}`,
      });
      
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleTestClickpay = async () => {
    setTestingClickpay(true);
    
    try {
      const { data, error } = await invokeEmpire('clickpay-integration', {
        body: { 
          test: true,
          userId: user?.id
        }
      });

      if (error) throw error;

      toast({
        title: "✅ Teste ClickPay",
        description: data.message || "Payload de teste gerado com sucesso",
      });

      console.log("ClickPay test response:", data);
      
    } catch (error: any) {
      toast({
        title: "Erro ao testar ClickPay",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setTestingClickpay(false);
    }
  };

  const handleDeleteClickpay = async () => {
    if (!clickpayConfig) return;

    try {
      const { error } = await supabase
        .from("clickpay_config")
        .delete()
        .eq("id", clickpayConfig.id);

      if (error) throw error;

      toast({
        title: "Sucesso!",
        description: "Integração ClickPay removida",
      });
      
      setClickpayConfig(null);
      setNewClickpayConfig({ api_key: "", public_key: "", webhook_secret: "" });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  // Handlers para plataformas genéricas (Kintu, Culonga)
  const handleSavePlatform = async (platform: string) => {
    if (!newPlatformConfig.api_key.trim()) {
      toast({ title: "Erro", description: "Insira a Secret Key da plataforma", variant: "destructive" });
      return;
    }
    setSavingPlatform(true);
    try {
      const existing = platformIntegrations[platform];
      if (existing) {
        const { error } = await supabase
          .from("platform_integrations" as any)
          .update({
            api_key: newPlatformConfig.api_key.trim(),
            public_key: newPlatformConfig.public_key?.trim() || null,
            webhook_secret: newPlatformConfig.webhook_secret?.trim() || null,
            active: true,
          })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("platform_integrations" as any)
          .insert({
            user_id: user?.id,
            platform,
            api_key: newPlatformConfig.api_key.trim(),
            public_key: newPlatformConfig.public_key?.trim() || null,
            webhook_secret: newPlatformConfig.webhook_secret?.trim() || null,
            active: true,
          });
        if (error) throw error;
      }
      toast({ title: "Sucesso!", description: `Integração ${platform} configurada` });
      setPlatformDialogOpen(null);
      setNewPlatformConfig({ api_key: "", public_key: "", webhook_secret: "" });
      loadData();
    } catch (error: any) {
      toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
    } finally {
      setSavingPlatform(false);
    }
  };

  const handleDeletePlatform = async (platform: string) => {
    const existing = platformIntegrations[platform];
    if (!existing) return;
    try {
      const { error } = await supabase
        .from("platform_integrations" as any)
        .delete()
        .eq("id", existing.id);
      if (error) throw error;
      toast({ title: "Sucesso!", description: `Integração ${platform} removida` });
      setPlatformIntegrations(prev => ({ ...prev, [platform]: null }));
      loadData();
    } catch (error: any) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    }
  };

  const handleTogglePlatform = async (platform: string) => {
    const existing = platformIntegrations[platform];
    if (!existing) return;
    try {
      const { error } = await supabase
        .from("platform_integrations" as any)
        .update({ active: !existing.active })
        .eq("id", existing.id);
      if (error) throw error;
      toast({ title: "Sucesso!", description: `${platform} ${!existing.active ? "ativado" : "desativado"}` });
      loadData();
    } catch (error: any) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    }
  };

  const copyWebhookUrl = async (platform: string) => {
    const url = `${WEBHOOK_RECEIVER_BASE_URL}?platform=${platform}`;
    await navigator.clipboard.writeText(url);
    setCopiedWebhookUrl(platform);
    setTimeout(() => setCopiedWebhookUrl(null), 2000);
  };

  if (loading && initialLoadRef.current) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-muted-foreground">Carregando integrações...</div>
      </div>
    );
  }

  return (
    <PageTransition className="container mx-auto p-6 max-w-7xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-4xl font-bold text-primary mb-2">Integrações</h1>
          <p className="text-muted-foreground">Conecte seus gateways e aplicativos para turbinar seus widgets</p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <Button
            variant="outline"
            className={`gap-2 whitespace-nowrap ${!isAdmin ? 'opacity-50 cursor-not-allowed grayscale' : ''}`}
            onClick={() => isAdmin && navigate("/dashboard/integracoes/docs")}
            title={!isAdmin ? 'Apenas administradores têm acesso à documentação de integração' : undefined}
          >
            {!isAdmin ? <Lock className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}
            Documentação de Integração
          </Button>

          <Sheet open={summarySheetOpen} onOpenChange={setSummarySheetOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="gap-2 w-full sm:w-auto whitespace-nowrap">
                <Settings className="h-4 w-4 flex-shrink-0" />
                Minhas Integrações
              </Button>
            </SheetTrigger>
          <SheetContent className="flex flex-col overflow-hidden">
            <SheetHeader>
              <SheetTitle>Minhas Integrações</SheetTitle>
              <SheetDescription>
                {activeTab === "gateways" 
                  ? "Gateways de pagamento configurados" 
                  : activeTab === "api"
                  ? "Integrações API configuradas"
                  : "Aplicativos e integrações ativas"}
              </SheetDescription>
            </SheetHeader>
            
            <div className="space-y-6 mt-6 flex-1 overflow-y-auto pr-1 thin-scrollbar">
              {activeTab === "gateways" ? (
                // Conteúdo para Gateway de Pagamento
                <div className="space-y-4">
                  {paymentGateways.filter(gw => gatewayConfigs[gw.id]?.length > 0).length > 0 ? (
                    paymentGateways.filter(gw => gatewayConfigs[gw.id]?.length > 0).map((gateway, index) => (
                      <div key={gateway.id}>
                        {index > 0 && <Separator className="my-4" />}
                        <div className="flex items-center justify-between">
                          <h3 className="font-semibold flex items-center gap-2">
                            <img src={gateway.logo} alt={gateway.name} className="h-5 w-5 object-contain" />
                            {gateway.name}
                          </h3>
                          <Badge variant="secondary" className="text-xs">
                            {gatewayConfigs[gateway.id].length} {gatewayConfigs[gateway.id].length === 1 ? 'conta' : 'contas'}
                          </Badge>
                        </div>
                        <div className="text-sm space-y-2 mt-2">
                          {gatewayConfigs[gateway.id].map((account) => (
                            <div key={account.id} className="flex items-center justify-between p-2 rounded bg-muted/30">
                              <div>
                                <p className="font-medium text-xs">{account.account_name}</p>
                                <p className="text-muted-foreground text-xs">Ent: {account.entity} | Ref: {account.reference}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">Nenhum gateway configurado</p>
                  )}
                </div>
              ) : (
                // Conteúdo para Aplicativos
                <>
                  <div>
                    <h3 className="font-semibold mb-2 flex items-center gap-2">
                      <img src={utmifyLogo} alt="UTMIFY" className="h-4 w-4 object-contain" />
                      UTMIFY
                    </h3>
                    {utmifyIntegration?.connected ? (
                      <div className="text-sm space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="default">Conectado</Badge>
                        </div>
                        <p className="text-muted-foreground">ID: {utmifyIntegration.utmify_id}</p>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">Não conectado</p>
                    )}
                  </div>

                  <Separator />

                  <div>
                    <h3 className="font-semibold mb-2 flex items-center gap-2">
                      <img src={facebookLogo} alt="Facebook" className="h-4 w-4 object-contain" />
                      Facebook Pixels
                    </h3>
                    {pixels.length > 0 ? (
                      <div className="space-y-2">
                        {pixels.filter(p => p.active).map((pixel) => (
                          <div key={pixel.id} className="text-sm">
                            <p className="font-medium">{pixel.name || "Sem nome"}</p>
                            <p className="text-muted-foreground text-xs">ID: {pixel.pixel_id}</p>
                          </div>
                        ))}
                        {pixels.filter(p => p.active).length === 0 && (
                          <p className="text-sm text-muted-foreground">Nenhum pixel ativo</p>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">Nenhum pixel configurado</p>
                    )}
                  </div>

                  <Separator />

                  <div>
                    <h3 className="font-semibold mb-2 flex items-center gap-2">
                      <img src={webhooksLogo} alt="Webhooks" className="h-4 w-4 object-contain" />
                      Webhooks
                    </h3>
                    {webhooks.length > 0 ? (
                      <div className="space-y-2">
                        {webhooks.filter(w => w.active).map((webhook) => (
                          <div key={webhook.id} className="text-sm">
                            <p className="font-medium truncate">{webhook.url}</p>
                            <p className="text-muted-foreground text-xs capitalize">{webhook.event_type.replace('_', ' ')}</p>
                          </div>
                        ))}
                        {webhooks.filter(w => w.active).length === 0 && (
                          <p className="text-sm text-muted-foreground">Nenhum webhook ativo</p>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">Nenhum webhook configurado</p>
                    )}
                  </div>
                </>
              )}
            </div>
          </SheetContent>
        </Sheet>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="bg-empire-dark/50 border border-primary/20 mb-6 p-1 h-auto">
          <TabsTrigger 
            value="gateways" 
            className="px-3 py-1.5 text-xs sm:text-sm sm:px-4 rounded-md transition-all duration-300 ease-out data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:shadow-emerald-500/25 hover:bg-emerald-600/10"
          >
            Gateway de Pagamento
          </TabsTrigger>
          <TabsTrigger 
            value="internacional" 
            className="px-3 py-1.5 text-xs sm:text-sm sm:px-4 rounded-md transition-all duration-300 ease-out data-[state=active]:bg-gradient-to-r data-[state=active]:from-indigo-600 data-[state=active]:to-purple-600 data-[state=active]:text-white data-[state=active]:shadow-md hover:bg-indigo-600/10"
          >
            🌍 Internacional
          </TabsTrigger>
          <TabsTrigger 
            value="aplicativos" 
            className="px-3 py-1.5 text-xs sm:text-sm sm:px-4 rounded-md transition-all duration-300 ease-out data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:shadow-emerald-500/25 hover:bg-emerald-600/10"
          >
            Aplicativos
          </TabsTrigger>
          <TabsTrigger 
            value="api" 
            className="px-3 py-1.5 text-xs sm:text-sm sm:px-4 rounded-md transition-all duration-300 ease-out data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:shadow-emerald-500/25 hover:bg-emerald-600/10"
          >
            <Code2 className="h-3.5 w-3.5 mr-1" />
            API
          </TabsTrigger>
        </TabsList>

        {/* Tab Gateway de Pagamento */}
        <TabsContent value="gateways">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {paymentGateways.map((gateway) => {
              const accounts = gatewayConfigs[gateway.id] || [];
              const hasAccounts = accounts.length > 0;
              return (
              <Card key={gateway.id} className="border-primary/20 hover:border-primary/40 transition-colors bg-empire-dark/30">
                <CardContent className="pt-6">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="h-12 w-12 rounded-lg overflow-hidden flex-shrink-0 bg-white">
                      <img src={gateway.logo} alt={gateway.name} className="h-full w-full object-cover" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-lg text-foreground">{gateway.name}</h3>
                        {hasAccounts && (
                          <Badge variant="secondary" className="text-xs">{accounts.length} {accounts.length === 1 ? 'conta' : 'contas'}</Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">{gateway.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {hasAccounts && (
                      <Button
                        variant="outline"
                        className="flex-1"
                        onClick={() => {
                          setSelectedGateway(gateway);
                          setGatewayAccountsSheetOpen(true);
                        }}
                      >
                        <Settings className="h-4 w-4 mr-2" />
                        Gerir
                      </Button>
                    )}
                    <Button 
                      className={`flex-1 text-white transition-all duration-300 ease-out ${
                        hasAccounts
                          ? "bg-gradient-to-r from-emerald-600 to-emerald-500 shadow-lg shadow-emerald-500/25 ring-1 ring-emerald-400/30 hover:shadow-emerald-500/40 hover:scale-[1.02]"
                          : "bg-emerald-600 hover:bg-emerald-700"
                      }`}
                      disabled={!gateway.available}
                      onClick={() => {
                        setSelectedGateway(gateway);
                        setEditingAccountId(null);
                        setGatewayConfig({ account_name: "", entity: gateway.entityPlaceholder || "", reference: "" });
                        setGatewayDialogOpen(true);
                      }}
                    >
                      {hasAccounts ? (
                        <>
                          <Plus className="h-4 w-4 mr-2" />
                          Nova Conta
                        </>
                      ) : (
                        <>
                          <Plug className="h-4 w-4 mr-2" />
                          {gateway.available ? 'Conectar' : 'Em breve'}
                        </>
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
              );
            })}


            {/* ClickPay Integration Card */}
            {!isAdmin ? (
              <Card className="border-primary/20 bg-empire-dark/30 opacity-60 grayscale">
                <CardContent className="pt-6">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="h-12 w-12 rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center">
                      <img src={clickpayLogo} alt="ClickPay" className="h-10 w-10 object-contain" />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-bold text-lg text-foreground">ClickPay</h3>
                      <p className="text-sm text-muted-foreground">Gateway de pagamento</p>
                    </div>
                  </div>
                  <Button className="w-full" disabled>
                    <Lock className="h-4 w-4 mr-2" />
                    Apenas Administradores
                  </Button>
                </CardContent>
              </Card>
            ) : (() => {
              const isConfigured = !!clickpayConfig;
              const webhookUrl = `${WEBHOOK_RECEIVER_BASE_URL}?platform=clickpay`;
              return (
                <Card className={`border-primary/20 hover:border-primary/40 transition-colors bg-empire-dark/30 ${isConfigured ? '' : 'opacity-90'}`}>
                  <CardContent className="pt-6">
                    <div className="flex items-start gap-4 mb-4">
                      <div className="h-12 w-12 rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center">
                        <img src={clickpayLogo} alt="ClickPay" className="h-10 w-10 object-contain" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-lg text-foreground">ClickPay</h3>
                          {isConfigured ? (
                            <Badge className="text-xs bg-emerald-500/20 text-emerald-400 border-emerald-500/30">
                              <CheckCircle2 className="h-3 w-3 mr-1" /> Configurado
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs border-amber-500 text-amber-500">
                              <AlertCircle className="h-3 w-3 mr-1" /> Não configurado
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">Gateway de pagamento</p>
                      </div>
                    </div>
                    {/* Webhook URL display */}
                    <div className="mb-3 p-2 rounded-md bg-muted/40 border border-border/40">
                      <p className="text-xs text-muted-foreground mb-1">URL de Webhook (copie para a ClickPay):</p>
                      <div className="flex items-center gap-2">
                        <code className="text-xs text-primary flex-1 truncate">
                          {isAdmin ? webhookUrl : "••••••••••••••••••••••••••••••••••••••••"}
                        </code>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 flex-shrink-0"
                          onClick={() => copyWebhookUrl('clickpay')}
                        >
                          {copiedWebhookUrl === 'clickpay' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                        </Button>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {isConfigured && (
                        <Switch
                          checked={clickpayConfig?.active ?? false}
                          onCheckedChange={handleToggleClickpay}
                          className="mt-1"
                        />
                      )}
                      <Button
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => setClickpayDialogOpen(true)}
                      >
                        <Settings className="h-4 w-4 mr-2" />
                        {isConfigured ? 'Editar' : 'Configurar'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })()}

            {/* Kintu Integration Card */}
            {!isAdmin ? (
              <Card className="border-primary/20 bg-empire-dark/30 opacity-60 grayscale">
                <CardContent className="pt-6">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="h-12 w-12 rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center bg-white">
                      <img src={kintuLogo} alt="Kintu" className="h-10 w-10 object-contain" />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-bold text-lg text-foreground">Kintu</h3>
                      <p className="text-sm text-muted-foreground">Gateway de pagamento</p>
                    </div>
                  </div>
                  <Button className="w-full" disabled>
                    <Lock className="h-4 w-4 mr-2" />
                    Apenas Administradores
                  </Button>
                </CardContent>
              </Card>
            ) : (() => {
              const kintu = platformIntegrations['kintu'];
              const isConfigured = !!kintu;
              const webhookUrl = `${WEBHOOK_RECEIVER_BASE_URL}?platform=kintu`;
              return (
                <Card className={`border-primary/20 hover:border-primary/40 transition-colors bg-empire-dark/30 ${isConfigured ? '' : 'opacity-90'}`}>
                  <CardContent className="pt-6">
                    <div className="flex items-start gap-4 mb-4">
                      <div className="h-12 w-12 rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center bg-white">
                        <img src={kintuLogo} alt="Kintu" className="h-10 w-10 object-contain" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-lg text-foreground">Kintu</h3>
                          {isConfigured ? (
                            <Badge className="text-xs bg-emerald-500/20 text-emerald-400 border-emerald-500/30">
                              <CheckCircle2 className="h-3 w-3 mr-1" /> Configurado
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs border-amber-500 text-amber-500">
                              <AlertCircle className="h-3 w-3 mr-1" /> Não configurado
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">Gateway de pagamento</p>
                      </div>
                    </div>
                    {/* Webhook URL display */}
                    <div className="mb-3 p-2 rounded-md bg-muted/40 border border-border/40">
                      <p className="text-xs text-muted-foreground mb-1">URL de Webhook (copie para a Kintu):</p>
                      <div className="flex items-center gap-2">
                        <code className="text-xs text-primary flex-1 truncate">
                          {isAdmin ? webhookUrl : "••••••••••••••••••••••••••••••••••••••••"}
                        </code>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 flex-shrink-0"
                          onClick={() => copyWebhookUrl('kintu')}
                        >
                          {copiedWebhookUrl === 'kintu' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                        </Button>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {isConfigured && (
                        <Switch
                          checked={kintu?.active ?? false}
                          onCheckedChange={() => handleTogglePlatform('kintu')}
                          className="mt-1"
                        />
                      )}
                      <Button
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => {
                          setNewPlatformConfig({
                            api_key: kintu?.api_key || "",
                            public_key: kintu?.public_key || "",
                            webhook_secret: kintu?.webhook_secret || "",
                          });
                          setShowPlatformApiKey(false);
                          setShowPlatformPublicKey(false);
                          setShowPlatformWebhookSecret(false);
                          setPlatformDialogOpen('kintu');
                        }}
                      >
                        <Settings className="h-4 w-4 mr-2" />
                        {isConfigured ? 'Editar' : 'Configurar'}
                      </Button>
                      {isConfigured && (
                        <Button
                          variant="outline"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleDeletePlatform('kintu')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })()}

            {/* Culonga Integration Card */}
            {!isAdmin ? (
              <Card className="border-primary/20 bg-empire-dark/30 opacity-60 grayscale">
                <CardContent className="pt-6">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="h-12 w-12 rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center bg-white">
                      <img src={culongaLogo} alt="Culonga" className="h-10 w-10 object-contain" />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-bold text-lg text-foreground">Culonga</h3>
                      <p className="text-sm text-muted-foreground">Gateway de pagamento</p>
                    </div>
                  </div>
                  <Button className="w-full" disabled>
                    <Lock className="h-4 w-4 mr-2" />
                    Apenas Administradores
                  </Button>
                </CardContent>
              </Card>
            ) : (() => {
              const culonga = platformIntegrations['culonga'];
              const isConfigured = !!culonga;
              const webhookUrl = `${WEBHOOK_RECEIVER_BASE_URL}?platform=culonga`;
              return (
                <Card className={`border-primary/20 hover:border-primary/40 transition-colors bg-empire-dark/30 ${isConfigured ? '' : 'opacity-90'}`}>
                  <CardContent className="pt-6">
                    <div className="flex items-start gap-4 mb-4">
                      <div className="h-12 w-12 rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center bg-white">
                        <img src={culongaLogo} alt="Culonga" className="h-10 w-10 object-contain" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-lg text-foreground">Culonga</h3>
                          {isConfigured ? (
                            <Badge className="text-xs bg-emerald-500/20 text-emerald-400 border-emerald-500/30">
                              <CheckCircle2 className="h-3 w-3 mr-1" /> Configurado
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs border-amber-500 text-amber-500">
                              <AlertCircle className="h-3 w-3 mr-1" /> Não configurado
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">Gateway de pagamento</p>
                      </div>
                    </div>
                    {/* Webhook URL display */}
                    <div className="mb-3 p-2 rounded-md bg-muted/40 border border-border/40">
                      <p className="text-xs text-muted-foreground mb-1">URL de Webhook (copie para a Culonga):</p>
                      <div className="flex items-center gap-2">
                        <code className="text-xs text-primary flex-1 truncate">
                          {isAdmin ? webhookUrl : "••••••••••••••••••••••••••••••••••••••••"}
                        </code>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 flex-shrink-0"
                          onClick={() => copyWebhookUrl('culonga')}
                        >
                          {copiedWebhookUrl === 'culonga' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                        </Button>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {isConfigured && (
                        <Switch
                          checked={culonga?.active ?? false}
                          onCheckedChange={() => handleTogglePlatform('culonga')}
                          className="mt-1"
                        />
                      )}
                      <Button
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => {
                          setNewPlatformConfig({
                            api_key: culonga?.api_key || "",
                            public_key: culonga?.public_key || "",
                            webhook_secret: culonga?.webhook_secret || "",
                          });
                          setShowPlatformApiKey(false);
                          setShowPlatformPublicKey(false);
                          setShowPlatformWebhookSecret(false);
                          setPlatformDialogOpen('culonga');
                        }}
                      >
                        <Settings className="h-4 w-4 mr-2" />
                        {isConfigured ? 'Editar' : 'Configurar'}
                      </Button>
                      {isConfigured && (
                        <Button
                          variant="outline"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleDeletePlatform('culonga')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })()}
          </div>

          {/* Solicitar Integração CTA */}
          <div className="mt-6 rounded-xl border border-border/40 bg-empire-dark/50 p-5 flex flex-col sm:flex-row items-center gap-4">
            <div className="flex items-center gap-3 flex-1">
              <div className="h-10 w-10 rounded-full bg-emerald-600/20 flex items-center justify-center flex-shrink-0">
                <svg viewBox="0 0 24 24" className="h-5 w-5 text-emerald-500 fill-current">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
              </div>
              <div>
                <h4 className="font-bold text-foreground">Seu gateway não está aqui?</h4>
                <p className="text-sm text-muted-foreground">Solicite a integração do seu gateway de pagamento</p>
              </div>
            </div>
            <Button
              className="w-full sm:w-auto bg-emerald-700/50 text-white/60 cursor-not-allowed"
              disabled
            >
              Solicitar Integração
            </Button>
          </div>
        </TabsContent>

        {/* Sheet para gerir contas de um gateway */}
        <Sheet open={gatewayAccountsSheetOpen} onOpenChange={setGatewayAccountsSheetOpen}>
          <SheetContent className="flex flex-col overflow-hidden">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-3">
                {selectedGateway && (
                  <div className="h-8 w-8 rounded-lg overflow-hidden bg-white">
                    <img src={selectedGateway.logo} alt={selectedGateway.name} className="h-full w-full object-cover" />
                  </div>
                )}
                Contas {selectedGateway?.name}
              </SheetTitle>
              <SheetDescription>
                Gerencie suas contas de pagamento
              </SheetDescription>
            </SheetHeader>
            
            <div className="space-y-3 mt-6 flex-1 overflow-y-auto pr-1 thin-scrollbar">
              {selectedGateway && (gatewayConfigs[selectedGateway.id] || []).map((account) => (
                <div key={account.id} className={`p-3 rounded-lg border bg-card space-y-1 ${account.is_default ? 'ring-2 ring-emerald-500/50 border-emerald-500/30' : ''}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm">{account.account_name}</p>
                      {account.is_default && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-emerald-500 text-emerald-500">Padrão</Badge>
                      )}
                    </div>
                    <div className="flex gap-1">
                      {!account.is_default && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-emerald-500 hover:text-emerald-600 hover:bg-emerald-500/10"
                          title="Definir como padrão"
                          onClick={async () => {
                            try {
                              // Remove default from all accounts of this gateway
                              const accounts = gatewayConfigs[selectedGateway.id] || [];
                              for (const acc of accounts) {
                                if (acc.is_default) {
                                  await supabase.from("gateway_configs").update({ is_default: false }).eq("id", acc.id);
                                }
                              }
                              // Set this one as default
                              await supabase.from("gateway_configs").update({ is_default: true }).eq("id", account.id);
                              toast({ title: "Sucesso!", description: `"${account.account_name}" definida como padrão` });
                              loadData();
                            } catch (error: any) {
                              toast({ title: "Erro", description: error.message, variant: "destructive" });
                            }
                          }}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => {
                          setEditingAccountId(account.id);
                          setGatewayConfig({
                            account_name: account.account_name,
                            entity: account.entity,
                            reference: account.reference,
                          });
                          setGatewayDialogOpen(true);
                        }}
                      >
                        <Settings className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          setAccountToDelete(account.id);
                          setDeleteGatewayConfirmOpen(true);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">Entidade: {account.entity}</p>
                  <p className="text-xs text-muted-foreground">Referência: {account.reference}</p>
                </div>
              ))}
              
              <Button
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => {
                  setEditingAccountId(null);
                  setGatewayConfig({ account_name: "", entity: selectedGateway?.entityPlaceholder || "", reference: "" });
                  setGatewayDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4 mr-2" />
                Adicionar Conta
              </Button>
            </div>
          </SheetContent>
        </Sheet>

        {/* Dialog para configurar Gateway de Pagamento */}
        <Dialog open={gatewayDialogOpen} onOpenChange={setGatewayDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                {selectedGateway && (
                  <div className="h-8 w-8 rounded-lg overflow-hidden bg-white">
                    <img src={selectedGateway.logo} alt={selectedGateway.name} className="h-full w-full object-cover" />
                  </div>
                )}
                {editingAccountId ? "Editar Conta" : "Nova Conta"} — {selectedGateway?.name}
              </DialogTitle>
              <DialogDescription>
                {editingAccountId ? "Edite os dados da conta" : "Adicione uma nova conta de pagamento"}
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="gateway-account-name">Nome da Conta</Label>
                <Input
                  id="gateway-account-name"
                  placeholder="Ex: Conta Principal, Loja 2..."
                  value={gatewayConfig.account_name}
                  onChange={(e) => setGatewayConfig({...gatewayConfig, account_name: e.target.value})}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="gateway-entity">Entidade</Label>
                <Input
                  id="gateway-entity"
                  value={gatewayConfig.entity}
                  readOnly
                  disabled
                  className="bg-muted"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="gateway-reference">Referência (9 dígitos)</Label>
                <Input
                  id="gateway-reference"
                  placeholder="Ex: 929822863"
                  maxLength={9}
                  value={gatewayConfig.reference}
                  onChange={(e) => setGatewayConfig({...gatewayConfig, reference: e.target.value.replace(/\D/g, '').slice(0, 9)})}
                />
              </div>
            </div>
            
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setGatewayDialogOpen(false)}>
                Cancelar
              </Button>
              <Button 
                className="bg-emerald-600 hover:bg-emerald-700"
                disabled={!gatewayConfig.reference.trim() || savingGateway}
                onClick={async () => {
                  const ref = gatewayConfig.reference.trim();
                  if (!/^\d{9}$/.test(ref)) {
                    toast({
                      title: "Erro",
                      description: "A referência deve ter exatamente 9 dígitos",
                      variant: "destructive",
                    });
                    return;
                  }
                  
                  setSavingGateway(true);
                  try {
                    const gatewayId = selectedGateway?.id;
                    if (!gatewayId) return;
                    
                    const accountName = gatewayConfig.account_name.trim() || "Conta Principal";
                    
                    let error;
                    if (editingAccountId) {
                      // Update existing account
                      const result = await supabase
                        .from("gateway_configs")
                        .update({
                          account_name: accountName,
                          entity: gatewayConfig.entity.trim(),
                          reference: gatewayConfig.reference.trim(),
                        })
                        .eq("id", editingAccountId);
                      error = result.error;
                    } else {
                      // Insert new account
                      const result = await supabase
                        .from("gateway_configs")
                        .insert({
                          user_id: user?.id,
                          gateway_id: gatewayId,
                          account_name: accountName,
                          entity: gatewayConfig.entity.trim(),
                          reference: gatewayConfig.reference.trim(),
                        });
                      error = result.error;
                    }
                    
                    if (error) throw error;
                    
                    toast({
                      title: "Sucesso!",
                      description: editingAccountId ? "Conta atualizada" : `Conta adicionada ao ${selectedGateway?.name}`,
                    });
                    setGatewayDialogOpen(false);
                    setEditingAccountId(null);
                    loadData();
                  } catch (error: any) {
                    toast({
                      title: "Erro ao salvar",
                      description: error.message,
                      variant: "destructive",
                    });
                  } finally {
                    setSavingGateway(false);
                  }
                }}
              >
                {savingGateway ? "Salvando..." : (editingAccountId ? "Atualizar" : "Salvar")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Tab Aplicativos - Conteúdo atual */}
        <TabsContent value="aplicativos">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="border-primary/20 hover:border-primary/40 transition-colors">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 h-24 w-24 rounded-2xl flex items-center justify-center p-4">
              <img src={utmifyLogo} alt="UTMIFY" className="h-full w-full object-contain" />
            </div>
            <CardTitle className="text-primary">Utmify</CardTitle>
            <CardDescription>
              Trackeamento avançado para as suas campanhas
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Dialog open={utmifyDialogOpen} onOpenChange={setUtmifyDialogOpen}>
              <DialogTrigger asChild>
                <Button className="w-full bg-primary hover:bg-primary/90">
                  Configurar
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Configurar UTMIFY</DialogTitle>
                  <DialogDescription>
                    Conecte sua conta UTMIFY para rastreamento de campanhas
                  </DialogDescription>
                </DialogHeader>
                
                <div className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label htmlFor="utmify-id">ID de Integração UTMIFY</Label>
                    <Input
                      id="utmify-id"
                      value={utmifyId}
                      onChange={(e) => setUtmifyId(e.target.value)}
                      placeholder="Digite o ID de integração"
                    />
                    {utmifyIntegration?.connected && (
                      <div className="flex items-center gap-2 text-xs text-green-600 mt-1">
                        <Check className="h-3.5 w-3.5" />
                        <span>Conectado</span>
                      </div>
                    )}
                  </div>

                  <Separator />

                  <Collapsible>
                    <CollapsibleTrigger className="flex items-center justify-between w-full py-2 px-3 rounded-lg border border-border bg-muted/30 hover:bg-muted/60 transition-colors group">
                      <h4 className="font-medium text-sm">Configuração de Câmbio</h4>
                      <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform duration-300 group-data-[state=open]:rotate-180" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="space-y-3 pt-3 animate-accordion-down data-[state=closed]:animate-accordion-up overflow-hidden">
                    <p className="text-xs text-muted-foreground">
                      Defina a moeda e taxa de câmbio para converter os valores em Kwanzas (AOA) antes de enviar ao UTMify.
                    </p>
                    <div className="flex items-start gap-2 rounded-md bg-muted/50 border border-border p-2.5">
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Coloque a <strong>média do câmbio</strong> a que costuma comprar os seus divisas (dólar ou real) para uma conversão mais próxima da realidade.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="currency-mode">Moeda de envio</Label>
                      <Select value={utmifyCurrencyMode} onValueChange={setUtmifyCurrencyMode}>
                        <SelectTrigger id="currency-mode">
                          <SelectValue placeholder="Selecione a moeda" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="USD">Dólar (USD)</SelectItem>
                          <SelectItem value="BRL">Real (BRL)</SelectItem>
                          <SelectItem value="BOTH">Ambos (USD + BRL)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {(utmifyCurrencyMode === 'USD' || utmifyCurrencyMode === 'BOTH') && (
                      <div className="space-y-2">
                        <Label>Taxa AOA → USD (1 USD = ? AOA)</Label>
                        {!showUsdHelper ? (
                          <>
                            <Input
                              id="rate-usd"
                              type="number"
                              value={utmifyExchangeRateUsd}
                              onChange={(e) => setUtmifyExchangeRateUsd(e.target.value)}
                              placeholder="Ex: 920"
                            />
                            {utmifyExchangeRateUsd && (
                              <p className="text-xs text-muted-foreground">
                                6.000 Kz = ${(6000 / parseFloat(utmifyExchangeRateUsd)).toFixed(2)} USD
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowUsdHelper(true)}
                              className="text-xs text-primary underline underline-offset-2 hover:text-primary/80 transition-colors"
                            >
                              Não sei o câmbio exacto, quero calcular a média
                            </button>
                          </>
                        ) : (
                          <div className="rounded-md border border-border bg-muted/30 p-3 space-y-2">
                            <p className="text-xs text-muted-foreground">Coloque o mínimo e máximo que costuma comprar o dólar:</p>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <Label htmlFor="rate-usd-min" className="text-xs text-muted-foreground">Mínimo</Label>
                                <Input
                                  id="rate-usd-min"
                                  type="number"
                                  value={utmifyRateUsdMin}
                                  onChange={(e) => {
                                    setUtmifyRateUsdMin(e.target.value);
                                    const min = parseFloat(e.target.value);
                                    const max = parseFloat(utmifyRateUsdMax);
                                    if (min && max) setUtmifyExchangeRateUsd(((min + max) / 2).toFixed(0));
                                    else if (min) setUtmifyExchangeRateUsd(min.toString());
                                  }}
                                  placeholder="Ex: 900"
                                />
                              </div>
                              <div>
                                <Label htmlFor="rate-usd-max" className="text-xs text-muted-foreground">Máximo</Label>
                                <Input
                                  id="rate-usd-max"
                                  type="number"
                                  value={utmifyRateUsdMax}
                                  onChange={(e) => {
                                    setUtmifyRateUsdMax(e.target.value);
                                    const min = parseFloat(utmifyRateUsdMin);
                                    const max = parseFloat(e.target.value);
                                    if (min && max) setUtmifyExchangeRateUsd(((min + max) / 2).toFixed(0));
                                    else if (max) setUtmifyExchangeRateUsd(max.toString());
                                  }}
                                  placeholder="Ex: 940"
                                />
                              </div>
                            </div>
                            {utmifyExchangeRateUsd && (
                              <p className="text-xs text-muted-foreground">
                                Média: <strong>{parseFloat(utmifyExchangeRateUsd).toFixed(0)} AOA</strong> por 1 USD → 6.000 Kz = <strong>${(6000 / parseFloat(utmifyExchangeRateUsd)).toFixed(2)}</strong>
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowUsdHelper(false)}
                              className="text-xs text-primary underline underline-offset-2 hover:text-primary/80 transition-colors"
                            >
                              Já sei o valor exacto, quero inserir manualmente
                            </button>
                          </div>
                        )}
                        <p className="text-xs text-muted-foreground/70 italic">
                          Deixe vazio para usar o câmbio fixo da UTMify.
                        </p>
                      </div>
                    )}

                    {(utmifyCurrencyMode === 'BRL' || utmifyCurrencyMode === 'BOTH') && (
                      <div className="space-y-2">
                        <Label>Taxa AOA → BRL (1 BRL = ? AOA)</Label>
                        {!showBrlHelper ? (
                          <>
                            <Input
                              id="rate-brl"
                              type="number"
                              value={utmifyExchangeRateBrl}
                              onChange={(e) => setUtmifyExchangeRateBrl(e.target.value)}
                              placeholder="Ex: 150"
                            />
                            {utmifyExchangeRateBrl && (
                              <p className="text-xs text-muted-foreground">
                                6.000 Kz = R$ {(6000 / parseFloat(utmifyExchangeRateBrl)).toFixed(2)} BRL
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowBrlHelper(true)}
                              className="text-xs text-primary underline underline-offset-2 hover:text-primary/80 transition-colors"
                            >
                              Não sei o câmbio exacto, quero calcular a média
                            </button>
                          </>
                        ) : (
                          <div className="rounded-md border border-border bg-muted/30 p-3 space-y-2">
                            <p className="text-xs text-muted-foreground">Coloque o mínimo e máximo que costuma comprar o real:</p>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <Label htmlFor="rate-brl-min" className="text-xs text-muted-foreground">Mínimo</Label>
                                <Input
                                  id="rate-brl-min"
                                  type="number"
                                  value={utmifyRateBrlMin}
                                  onChange={(e) => {
                                    setUtmifyRateBrlMin(e.target.value);
                                    const min = parseFloat(e.target.value);
                                    const max = parseFloat(utmifyRateBrlMax);
                                    if (min && max) setUtmifyExchangeRateBrl(((min + max) / 2).toFixed(0));
                                    else if (min) setUtmifyExchangeRateBrl(min.toString());
                                  }}
                                  placeholder="Ex: 140"
                                />
                              </div>
                              <div>
                                <Label htmlFor="rate-brl-max" className="text-xs text-muted-foreground">Máximo</Label>
                                <Input
                                  id="rate-brl-max"
                                  type="number"
                                  value={utmifyRateBrlMax}
                                  onChange={(e) => {
                                    setUtmifyRateBrlMax(e.target.value);
                                    const min = parseFloat(utmifyRateBrlMin);
                                    const max = parseFloat(e.target.value);
                                    if (min && max) setUtmifyExchangeRateBrl(((min + max) / 2).toFixed(0));
                                    else if (max) setUtmifyExchangeRateBrl(max.toString());
                                  }}
                                  placeholder="Ex: 160"
                                />
                              </div>
                            </div>
                            {utmifyExchangeRateBrl && (
                              <p className="text-xs text-muted-foreground">
                                Média: <strong>{parseFloat(utmifyExchangeRateBrl).toFixed(0)} AOA</strong> por 1 BRL → 6.000 Kz = <strong>R$ {(6000 / parseFloat(utmifyExchangeRateBrl)).toFixed(2)}</strong>
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowBrlHelper(false)}
                              className="text-xs text-primary underline underline-offset-2 hover:text-primary/80 transition-colors"
                            >
                              Já sei o valor exacto, quero inserir manualmente
                            </button>
                          </div>
                        )}
                        <p className="text-xs text-muted-foreground/70 italic">
                          Deixe vazio para usar o câmbio fixo da UTMify.
                        </p>
                      </div>
                    )}
                    </CollapsibleContent>
                  </Collapsible>
                  
                  
                  <Button onClick={handleConnectUtmify} className="w-full">
                    {utmifyIntegration ? "Atualizar" : "Conectar"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

        <Card className="border-primary/20 hover:border-primary/40 transition-colors">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 h-24 w-24 rounded-2xl flex items-center justify-center p-4">
              <img src={facebookLogo} alt="Facebook" className="h-full w-full object-contain" />
            </div>
            <CardTitle className="text-primary">Facebook Pixels</CardTitle>
            <CardDescription>
              Rastreamento e otimização de campanhas do Facebook
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Dialog open={pixelDialogOpen} onOpenChange={setPixelDialogOpen}>
              <DialogTrigger asChild>
                <Button className="w-full bg-primary hover:bg-primary/90">
                  Configurar
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
                <DialogHeader>
                  <DialogTitle>Configurar Facebook Pixels</DialogTitle>
                  <DialogDescription>
                    Adicione e gerencie seus pixels do Facebook
                  </DialogDescription>
                </DialogHeader>
                
                <div className="space-y-6 mt-4 overflow-y-auto pr-2">
                  <div className="space-y-4 p-4 border rounded-lg bg-muted/50">
                    <h3 className="font-semibold">Adicionar Novo Pixel</h3>
                    
                    <div className="space-y-2">
                      <Label htmlFor="pixel-name">Nome do Pixel (opcional)</Label>
                      <Input
                        id="pixel-name"
                        value={newPixel.name}
                        onChange={(e) => setNewPixel({ ...newPixel, name: e.target.value })}
                        placeholder="Ex: Pixel Principal"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="pixel-id">ID do Pixel *</Label>
                      <Input
                        id="pixel-id"
                        value={newPixel.pixel_id}
                        onChange={(e) => setNewPixel({ ...newPixel, pixel_id: e.target.value })}
                        placeholder="Ex: 1234567890"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="pixel-checkout">Associar ao Checkout</Label>
                      <Select
                        value={newPixel.checkout_id}
                        onValueChange={(value) => setNewPixel({ ...newPixel, checkout_id: value })}
                      >
                        <SelectTrigger id="pixel-checkout">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="global">Global (todos os checkouts)</SelectItem>
                          {checkouts.map((checkout) => (
                            <SelectItem key={checkout.id} value={checkout.id}>
                              {checkout.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="access-token">Token de Acesso (opcional)</Label>
                      <Input
                        id="access-token"
                        type="password"
                        value={newPixel.access_token}
                        onChange={(e) => setNewPixel({ ...newPixel, access_token: e.target.value })}
                        placeholder="Token para Conversions API"
                      />
                      <p className="text-xs text-muted-foreground">
                        Necessário para enviar eventos server-side ao Facebook Ads Manager
                      </p>
                    </div>
                    
                    <Button onClick={handleAddPixel} className="w-full">
                      <Plus className="h-4 w-4 mr-2" />
                      Adicionar Pixel
                    </Button>
                  </div>

                  {pixels.length > 0 && pixels.some(p => p.access_token) && (
                    <Collapsible>
                      <CollapsibleTrigger className="flex items-center justify-between w-full py-2 px-3 rounded-lg border border-border bg-muted/30 hover:bg-muted/60 transition-colors group">
                        <h4 className="font-medium text-sm">Reenviar Eventos Históricos</h4>
                        <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform duration-300 group-data-[state=open]:rotate-180" />
                      </CollapsibleTrigger>
                      <CollapsibleContent className="overflow-hidden data-[state=open]:animate-accordion-down data-[state=closed]:animate-accordion-up">
                        <div className="space-y-4 pt-3">
                      <p className="text-sm text-muted-foreground">
                        Envie todos os comprovativos já validados para o Facebook Ads Manager
                      </p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="resend-period">Período</Label>
                          <Select
                            value={selectedPeriodForResend}
                            onValueChange={setSelectedPeriodForResend}
                          >
                            <SelectTrigger id="resend-period">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="today">Hoje</SelectItem>
                              <SelectItem value="yesterday">Ontem</SelectItem>
                              <SelectItem value="last_7_days">Últimos 7 dias</SelectItem>
                              <SelectItem value="last_30_days">Últimos 30 dias</SelectItem>
                              <SelectItem value="this_month">Este mês</SelectItem>
                              <SelectItem value="last_month">Mês passado</SelectItem>
                              <SelectItem value="all">Todos os períodos</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        
                        <div className="space-y-2">
                          <Label htmlFor="resend-checkout">Filtrar por Checkout</Label>
                          <Select
                            value={selectedCheckoutForResend}
                            onValueChange={setSelectedCheckoutForResend}
                          >
                            <SelectTrigger id="resend-checkout">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">Todos os checkouts</SelectItem>
                              {checkouts.map((checkout) => (
                                <SelectItem key={checkout.id} value={checkout.id}>
                                  {checkout.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="resend-pixel">Filtrar por Pixel</Label>
                          <Select
                            value={selectedPixelForResend}
                            onValueChange={setSelectedPixelForResend}
                          >
                            <SelectTrigger id="resend-pixel">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">Todos os pixels</SelectItem>
                              {pixels
                                .filter((p) => p.access_token && p.active)
                                .map((pixel) => {
                                  const scope = pixel.checkout_id
                                    ? checkouts.find((c) => c.id === pixel.checkout_id)?.name || "checkout"
                                    : "Global";
                                  const label = pixel.name || pixel.pixel_id;
                                  return (
                                    <SelectItem key={pixel.id} value={pixel.id}>
                                      <span className="truncate max-w-[260px] inline-block align-middle">
                                        {label} • {scope}
                                      </span>
                                    </SelectItem>
                                  );
                                })}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      
                      <Button 
                        onClick={() => setConfirmResendOpen(true)} 
                        className="w-full"
                        disabled={resendingEvents}
                        variant="secondary"
                      >
                        {resendingEvents ? (
                          <>
                            <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                            Processando...
                          </>
                        ) : (
                          <>
                            <Send className="h-4 w-4 mr-2" />
                            Reenviar Eventos
                          </>
                        )}
                      </Button>

                      {resendResult && (
                        <div className={`mt-4 rounded-xl border overflow-hidden ${resendResult.success ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-destructive/10 border-destructive/30'}`}>
                          {/* Header */}
                          <div className={`px-4 py-3 ${resendResult.success ? 'bg-emerald-500/20' : 'bg-destructive/20'}`}>
                            <div className="flex items-center gap-2">
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${resendResult.success ? 'bg-emerald-500 text-white' : 'bg-destructive text-white'}`}>
                                {resendResult.success ? <Check className="w-5 h-5" /> : <span className="text-sm font-bold">!</span>}
                              </div>
                              <div>
                                <h4 className={`font-semibold ${resendResult.success ? 'text-emerald-700 dark:text-emerald-300' : 'text-destructive'}`}>
                                  {resendResult.success ? 'Reenvio Concluído' : 'Falha no Reenvio'}
                                </h4>
                                <p className="text-xs text-muted-foreground">
                                  {resendResult.success ? 'Todos os eventos foram enviados ao Facebook' : 'Ocorreu um erro durante o reenvio'}
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Stats */}
                          <div className="px-4 py-3 grid grid-cols-2 gap-3">
                            <div className="bg-background/50 rounded-lg p-3 text-center">
                              <p className="text-2xl font-bold text-foreground">{resendResult.processedReceipts}/{resendResult.totalReceipts}</p>
                              <p className="text-xs text-muted-foreground">Vendas Processadas</p>
                            </div>
                            <div className="bg-background/50 rounded-lg p-3 text-center">
                              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{resendResult.sentEvents}</p>
                              <p className="text-xs text-muted-foreground">Eventos Enviados</p>
                            </div>
                          </div>

                          {/* Results List */}
                          {resendResult.results && resendResult.results.length > 0 && (
                            <div className="px-4 pb-4">
                              <div className="bg-background/50 rounded-lg divide-y divide-border overflow-hidden">
                                {resendResult.results.slice(0, 5).map((r, idx) => (
                                  <div key={idx} className="flex items-center justify-between px-3 py-2 text-sm">
                                    <div className="flex items-center gap-2 flex-1 min-w-0">
                                      <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${r.success ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'bg-destructive/20 text-destructive'}`}>
                                        {r.success ? <Check className="w-3 h-3" /> : <span className="text-xs">✗</span>}
                                      </div>
                                      <span className="truncate font-medium">{r.customer_name}</span>
                                    </div>
                                    <span className="text-muted-foreground font-mono text-xs">{r.amount.toLocaleString('pt-AO')} Kz</span>
                                  </div>
                                ))}
                              </div>
                              {resendResult.results.length > 5 && (
                                <p className="text-xs text-muted-foreground text-center mt-2">
                                  + {resendResult.results.length - 5} vendas não exibidas
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  )}

                  {pixels.length > 0 && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <h3 className="font-semibold">Pixels Configurados</h3>
                        
                        {pixels.some(p => p.access_token) && (
                          <Collapsible>
                            <CollapsibleTrigger className="flex items-center justify-between w-full py-2 px-3 rounded-lg border border-border bg-muted/30 hover:bg-muted/60 transition-colors group">
                              <h4 className="font-medium text-sm">Código de Teste (opcional)</h4>
                              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform duration-300 group-data-[state=open]:rotate-180" />
                            </CollapsibleTrigger>
                            <CollapsibleContent className="overflow-hidden data-[state=open]:animate-accordion-down data-[state=closed]:animate-accordion-up">
                              <div className="space-y-2 pt-3">
                                <Input
                                  id="test-event-code"
                                  value={testEventCode}
                                  onChange={(e) => setTestEventCode(e.target.value)}
                                  placeholder="Ex: TEST75873"
                                  className="font-mono"
                                />
                                <p className="text-xs text-muted-foreground">
                                  Cole aqui o código da página "Testar Eventos" do Facebook para validar eventos CAPI
                                </p>
                              </div>
                            </CollapsibleContent>
                          </Collapsible>
                        )}
                      </div>
                      
                      {pixels.map((pixel) => (
                        <div
                          key={pixel.id}
                          className="p-4 border rounded-lg space-y-3"
                        >
                          <div className="flex-1">
                            <div className="flex items-center justify-between mb-2">
                              <p className="font-medium">{pixel.name || "Sem nome"}</p>
                              <div className="flex items-center gap-2">
                                <Switch
                                  checked={pixel.active}
                                  onCheckedChange={() => handleTogglePixel(pixel.id, pixel.active)}
                                />
                                <Button
                                  variant="outline"
                                  size="icon"
                                  onClick={() => handleOpenEditPixel(pixel)}
                                  title="Editar pixel"
                                >
                                  <Settings className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="destructive"
                                  size="icon"
                                  onClick={() => setDeletePixelId(pixel.id)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                            
                            <p className="text-sm text-muted-foreground mb-1">ID: {pixel.pixel_id}</p>
                            <p className="text-xs text-muted-foreground mb-2">
                              {pixel.checkout_id ? checkouts.find(c => c.id === pixel.checkout_id)?.name || "Checkout específico" : "🌐 Global"}
                            </p>
                            
                            <div className="flex flex-wrap gap-2 mb-3">
                              <Badge variant="outline" className="text-xs">
                                🟢 Client-side
                              </Badge>
                              {pixel.access_token && (
                                <Badge variant="secondary" className="text-xs">
                                  🔵 CAPI (Server-side)
                                </Badge>
                              )}
                            </div>

                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleTestPixel(pixel.id, pixel.pixel_id)}
                                disabled={testingPixel === pixel.id}
                                className="flex-1"
                              >
                                {testingPixel === pixel.id ? (
                                  <>
                                    <RefreshCw className="h-3 w-3 mr-2 animate-spin" />
                                    Testando...
                                  </>
                                ) : (
                                  <>
                                    <Send className="h-3 w-3 mr-2" />
                                    Testar Client-side
                                  </>
                                )}
                              </Button>
                              
                              {pixel.access_token && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handleTestCAPI(pixel.id, pixel.pixel_id, pixel.access_token)}
                                  disabled={testingCAPI === pixel.id}
                                  className="flex-1"
                                >
                                  {testingCAPI === pixel.id ? (
                                    <>
                                      <RefreshCw className="h-3 w-3 mr-2 animate-spin" />
                                      Enviando...
                                    </>
                                  ) : (
                                    <>
                                      🚀 Testar CAPI
                                    </>
                                  )}
                                </Button>
                              )}
                            </div>

                            <Popover open={replicatePixelId === pixel.id} onOpenChange={(open) => {
                              if (open) {
                                setReplicatePixelId(pixel.id);
                                setReplicateTargetCheckout("");
                              } else {
                                setReplicatePixelId(null);
                              }
                            }}>
                              <PopoverTrigger asChild>
                                <Button variant="outline" size="sm" className="w-full mt-2">
                                  <CopyPlus className="h-3 w-3 mr-2" />
                                  Replicar para outro checkout
                                </Button>
                              </PopoverTrigger>
                              <PopoverContent className="w-72 space-y-3">
                                <p className="text-sm font-medium">Replicar pixel para:</p>
                                <Select value={replicateTargetCheckout} onValueChange={setReplicateTargetCheckout}>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Selecionar checkout" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {!pixel.checkout_id && null}
                                    {pixel.checkout_id && (
                                      <SelectItem value="global">🌐 Global</SelectItem>
                                    )}
                                    {checkouts
                                      .filter(c => c.id !== pixel.checkout_id)
                                      .map(c => (
                                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                                      ))
                                    }
                                  </SelectContent>
                                </Select>
                                <Button 
                                  size="sm" 
                                  className="w-full"
                                  disabled={!replicateTargetCheckout}
                                  onClick={() => handleReplicatePixel(pixel)}
                                >
                                  <CopyPlus className="h-3 w-3 mr-2" />
                                  Replicar Pixel
                                </Button>
                              </PopoverContent>
                            </Popover>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>

        <Card className="border-primary/20 hover:border-primary/40 transition-colors">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 h-24 w-24 rounded-2xl flex items-center justify-center p-4">
              <img src={webhooksLogo} alt="Webhooks" className="h-full w-full object-contain" />
            </div>
            <CardTitle className="text-primary">Webhooks</CardTitle>
            <CardDescription>
              Configurar endpoints para notificações
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Dialog open={webhookDialogOpen} onOpenChange={setWebhookDialogOpen}>
              <DialogTrigger asChild>
                <Button className="w-full bg-primary hover:bg-primary/90">
                  Configurar
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
                <DialogHeader>
                  <DialogTitle>Configurar Webhooks</DialogTitle>
                  <DialogDescription>
                    Adicione e gerencie webhooks para receber notificações
                  </DialogDescription>
                </DialogHeader>
                
                <div className="space-y-6 mt-4 overflow-y-auto pr-2">
                  <div className="space-y-4 p-4 border rounded-lg bg-muted/50">
                    <h3 className="font-semibold">Adicionar Novo Webhook</h3>
                    
                    <div className="space-y-2">
                      <Label htmlFor="webhook-url">URL do Webhook *</Label>
                      <Input
                        id="webhook-url"
                        value={newWebhook.url}
                        onChange={(e) => setNewWebhook({ ...newWebhook, url: e.target.value })}
                        placeholder="https://seu-site.com/webhook"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="webhook-event">Tipo de Evento</Label>
                      <Select
                        value={newWebhook.event_type}
                        onValueChange={(value) => setNewWebhook({ ...newWebhook, event_type: value })}
                      >
                        <SelectTrigger id="webhook-event">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="purchase_confirmed">Compra Confirmada</SelectItem>
                          <SelectItem value="purchase_created">Compra Criada</SelectItem>
                          <SelectItem value="purchase_failed">Compra Falhou</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    
                    <Button onClick={handleAddWebhook} className="w-full">
                      <Plus className="h-4 w-4 mr-2" />
                      Adicionar Webhook
                    </Button>
                  </div>

                  {webhooks.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="font-semibold">Webhooks Configurados</h3>
                      {webhooks.map((webhook) => (
                        <div
                          key={webhook.id}
                          className="flex items-center justify-between p-3 border rounded-lg"
                        >
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">{webhook.url}</p>
                            <p className="text-sm text-muted-foreground capitalize">
                              {webhook.event_type.replace('_', ' ')}
                            </p>
                            {webhook.last_triggered && (
                              <p className="text-xs text-muted-foreground">
                                Último disparo: {new Date(webhook.last_triggered).toLocaleString()}
                              </p>
                            )}
                          </div>
                          
                          <div className="flex items-center gap-2 ml-2">
                            <Button
                              variant="outline"
                              size="icon"
                              onClick={() => handleTestWebhook(webhook.id, webhook.url)}
                              title="Testar webhook"
                            >
                              <Send className="h-4 w-4" />
                            </Button>
                            <Switch
                              checked={webhook.active}
                              onCheckedChange={() => handleToggleWebhook(webhook.id, webhook.active)}
                            />
                            <Button
                              variant="destructive"
                              size="icon"
                              onClick={() => setDeleteWebhookId(webhook.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>
          </div>
        </TabsContent>

        {/* Tab Internacional / Pagamentos externos */}
        <TabsContent value="internacional">
          <div className="space-y-6">
            <StripeConfigCard />
            <PaystackConfigCard />
            <E2PaymentsConfigCard
              table="emola_config"
              brand="eMola"
              subtitle="Pagamentos móveis em Moçambique (MZN)"
              description="Insira as credenciais da sua conta e2Payments para processar pagamentos eMola em Meticais."
              logo={emolaLogo}
            />
            <E2PaymentsConfigCard
              table="mpesa_config"
              brand="M-Pesa"
              subtitle="Pagamentos móveis Vodacom via e2Payments (MZN)"
              description="Insira as credenciais da sua conta e2Payments para processar pagamentos M-Pesa em Meticais."
              logo={mpesaLogo}
            />
          </div>
        </TabsContent>

        <TabsContent value="api">
          <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <Globe className="h-5 w-5 text-emerald-500" />
                  Integrações via API
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Configure chamadas HTTP automáticas para plataformas externas quando eventos de venda ocorrerem.
                </p>
              </div>
              <Button
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => {
                  setEditingApiIntegration(null);
                  setNewApiIntegration({
                    name: "", description: "", api_url: "", api_method: "POST",
                    api_headers: "{}",
                    api_body_template: '{\n  "customer": "{{customer_name}}",\n  "email": "{{customer_email}}",\n  "phone": "{{customer_phone}}",\n  "amount": "{{amount}}",\n  "product": "{{checkout_name}}"\n}',
                    trigger_event: "purchase_confirmed",
                  });
                  setApiDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4 mr-2" />
                Nova Integração
              </Button>
            </div>



            {/* Guia de Uso */}
            <Collapsible defaultOpen={apiIntegrations.length === 0}>
              <CollapsibleTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2 border-emerald-500/30 hover:border-emerald-500/50">
                  <HelpCircle className="h-4 w-4 text-emerald-500" />
                  Como funciona? (Guia completo)
                  <ChevronDown className="h-3 w-3" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-3">
                <Card className="border-emerald-500/20 bg-empire-dark/30">
                  <CardContent className="pt-5 space-y-5">

                    {/* Diagrama visual do fluxo bidirecional */}
                    <div>
                      <h3 className="font-semibold text-foreground text-sm mb-3 flex items-center gap-2">
                        <Zap className="h-4 w-4 text-emerald-500" />
                        Como funciona o fluxo (bidirecional)
                      </h3>
                      
                      {/* Fluxo 1: Empire → Plataforma */}
                      <p className="text-[11px] font-medium text-emerald-400 mb-2">Empire envia dados → Plataforma externa executa</p>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-0 mb-4">
                        {[
                          { icon: <ShoppingCart className="h-5 w-5 text-emerald-400" />, title: "Cliente paga", desc: "O cliente faz o pagamento no checkout" },
                          { icon: <CheckCircle2 className="h-5 w-5 text-emerald-400" />, title: "Empire confirma", desc: "O Empire valida e aprova a venda" },
                          { icon: <Send className="h-5 w-5 text-emerald-400" />, title: "Empire envia dados", desc: "Os dados são enviados para a URL da API que você configurou" },
                          { icon: <Globe className="h-5 w-5 text-emerald-400" />, title: "Plataforma executa", desc: "A plataforma externa recebe os dados e executa a acção" },
                        ].map((step, i) => (
                          <div key={i} className="flex sm:flex-col items-center gap-2 sm:gap-0 flex-1">
                            <div className="flex flex-col items-center text-center p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/15 w-full">
                              {step.icon}
                              <p className="text-xs font-semibold text-foreground mt-1.5">{step.title}</p>
                              <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{step.desc}</p>
                            </div>
                            {i < 3 && (
                              <ArrowRight className="h-4 w-4 text-emerald-500/50 shrink-0 sm:rotate-0 rotate-90 sm:my-0 my-1 hidden sm:block" />
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Fluxo 2: Plataforma → Empire */}
                      <p className="text-[11px] font-medium text-blue-400 mb-2">Plataforma externa envia dados → Empire recebe</p>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-0">
                        {[
                          { icon: <Globe className="h-5 w-5 text-blue-400" />, title: "Plataforma externa", desc: "A plataforma detecta um evento (ex: pagamento confirmado)" },
                          { icon: <Send className="h-5 w-5 text-blue-400" />, title: "Envia para o Empire", desc: "Faz um POST para a URL da API do Empire fornecida" },
                          { icon: <CheckCircle2 className="h-5 w-5 text-blue-400" />, title: "Empire processa", desc: "O Empire valida e atualiza a transação automaticamente" },
                        ].map((step, i) => (
                          <div key={i} className="flex sm:flex-col items-center gap-2 sm:gap-0 flex-1">
                            <div className="flex flex-col items-center text-center p-3 rounded-lg bg-blue-500/5 border border-blue-500/15 w-full">
                              {step.icon}
                              <p className="text-xs font-semibold text-foreground mt-1.5">{step.title}</p>
                              <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{step.desc}</p>
                            </div>
                            {i < 2 && (
                              <ArrowRight className="h-4 w-4 text-blue-500/50 shrink-0 sm:rotate-0 rotate-90 sm:my-0 my-1 hidden sm:block" />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <Separator className="bg-primary/10" />

                    {/* Descrição principal */}
                    <div>
                      <h3 className="font-semibold text-foreground text-sm mb-2 flex items-center gap-2">
                        <Globe className="h-4 w-4 text-emerald-500" />
                        O que é uma Integração via API?
                      </h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        O Empire envia automaticamente os dados do cliente e da transação para a URL da API que você configurou, sempre que o evento escolhido ocorrer. 
                        Pode configurar para <strong className="text-foreground">venda aprovada</strong>, <strong className="text-foreground">venda pendente</strong> ou <strong className="text-foreground">venda recusada</strong> — o Empire dispara a chamada no momento certo.
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-2">
                        <strong className="text-foreground">Resumindo:</strong> você configura o evento e a URL da plataforma externa — o Empire envia os dados automaticamente quando esse evento ocorre.
                      </p>
                    </div>

                    <Separator className="bg-primary/10" />

                    {/* Exemplo Real */}
                    <div>
                      <h3 className="font-semibold text-foreground text-sm mb-3 flex items-center gap-2">
                        <Play className="h-4 w-4 text-emerald-500" />
                        Exemplo Real: Liberar acesso a um curso
                      </h3>
                      <div className="space-y-3">
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          Imagine que você vende um curso online e quer que o aluno receba acesso automático na sua plataforma de cursos após o pagamento. Veja o que acontece:
                        </p>
                        <div className="space-y-2">
                          {[
                            "O cliente paga 15.000 Kz no checkout do Empire",
                            "O Empire confirma o pagamento (via comprovativo ou gateway)",
                            "O Empire envia um POST para a URL da sua plataforma de cursos com os dados abaixo",
                            "A plataforma de cursos recebe os dados, identifica o cliente e libera o acesso",
                          ].map((step, i) => (
                            <div key={i} className="flex items-start gap-2">
                              <span className="flex items-center justify-center h-5 w-5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold shrink-0 mt-0.5">{i + 1}</span>
                              <p className="text-xs text-muted-foreground">{step}</p>
                            </div>
                          ))}
                        </div>
                        <div className="mt-3">
                          <p className="text-xs font-medium text-foreground mb-1.5">JSON que o Empire envia:</p>
                          <div className="rounded-lg border bg-muted/50 font-mono text-[11px] p-3 overflow-x-auto">
                            <pre className="text-foreground whitespace-pre">{`{
  "customer": "João Silva",
  "email": "joao@email.com",
  "phone": "923456789",
  "amount": "15000",
  "product": "Curso de Marketing Digital"
}`}</pre>
                          </div>
                        </div>
                      </div>
                    </div>

                    <Separator className="bg-primary/10" />

                    {/* Exemplos de uso */}
                    <div>
                      <h3 className="font-semibold text-foreground text-sm mb-3">Outros exemplos práticos:</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/20 border border-primary/10">
                          <DollarSign className="h-5 w-5 text-emerald-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="text-xs font-medium text-foreground">Adicionar saldo numa plataforma</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">Após uma venda, envia automaticamente o valor para a API da plataforma para creditar saldo ao cliente.</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/20 border border-primary/10">
                          <Bell className="h-5 w-5 text-emerald-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="text-xs font-medium text-foreground">Enviar notificação personalizada</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">Notifique uma equipa no Slack, Telegram ou outro serviço sempre que uma compra for confirmada.</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/20 border border-primary/10">
                          <Users className="h-5 w-5 text-emerald-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="text-xs font-medium text-foreground">Registar cliente num CRM</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">Adicione automaticamente os dados do comprador (nome, email, telefone) a um sistema de gestão de clientes.</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/20 border border-primary/10">
                          <ShoppingCart className="h-5 w-5 text-emerald-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="text-xs font-medium text-foreground">Libertar acesso a produto digital</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">Após pagamento aprovado, chame a API do seu sistema para liberar acesso a cursos, membros, etc.</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <Separator className="bg-primary/10" />

                    {/* Passo a passo */}
                    <div>
                      <h3 className="font-semibold text-foreground text-sm mb-3">Como configurar (passo a passo):</h3>
                      <div className="space-y-3">
                        <div className="flex items-start gap-3">
                          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold shrink-0">1</span>
                          <div>
                            <p className="text-xs font-medium text-foreground">Clique em "Nova Integração"</p>
                            <p className="text-[11px] text-muted-foreground">Dê um nome descritivo (ex: "Creditar saldo no App X").</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold shrink-0">2</span>
                          <div>
                            <p className="text-xs font-medium text-foreground">Insira a URL da API externa</p>
                            <p className="text-[11px] text-muted-foreground">Este é o endereço que a plataforma externa lhe forneceu (ex: <code className="text-emerald-400">https://api.exemplo.com/creditar</code>).</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold shrink-0">3</span>
                          <div>
                            <p className="text-xs font-medium text-foreground">Escolha o método HTTP e o evento gatilho</p>
                            <p className="text-[11px] text-muted-foreground">Na maioria dos casos use <strong>POST</strong> e <strong>"Compra confirmada"</strong>. Se não tem a certeza, pergunte ao suporte da plataforma externa.</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold shrink-0">4</span>
                          <div>
                            <p className="text-xs font-medium text-foreground">Configure os Headers (se necessário)</p>
                            <p className="text-[11px] text-muted-foreground">Se a API requer autenticação, adicione o token nos headers. Exemplo: <code className="text-emerald-400">{`{"Authorization": "Bearer SEU_TOKEN"}`}</code></p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold shrink-0">5</span>
                          <div>
                            <p className="text-xs font-medium text-foreground">Monte o Body Template com variáveis</p>
                            <p className="text-[11px] text-muted-foreground">
                              Escreva o corpo da requisição em JSON. Use variáveis como <code className="text-emerald-400">{"{{customer_name}}"}</code> e <code className="text-emerald-400">{"{{amount}}"}</code> — 
                              elas serão automaticamente substituídas pelos dados reais de cada transação.
                            </p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold shrink-0">6</span>
                          <div>
                            <p className="text-xs font-medium text-foreground">Guarde e pronto!</p>
                            <p className="text-[11px] text-muted-foreground">A integração será disparada automaticamente sempre que o evento escolhido ocorrer. Pode ativar/desativar a qualquer momento.</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <Separator className="bg-primary/10" />

                    {/* FAQ rápida */}
                    <div>
                      <h3 className="font-semibold text-foreground text-sm mb-3 flex items-center gap-2">
                        <HelpCircle className="h-4 w-4 text-emerald-500" />
                        Perguntas Frequentes
                      </h3>
                      <div className="space-y-3">
                        <div className="p-3 rounded-lg bg-muted/20 border border-primary/10">
                          <p className="text-xs font-semibold text-foreground">Preciso programar algo?</p>
                          <p className="text-[11px] text-muted-foreground mt-1">Não. Basta ter a URL da API que a plataforma externa fornece. O Empire faz a chamada automaticamente — não é necessário escrever código.</p>
                        </div>
                        <div className="p-3 rounded-lg bg-muted/20 border border-primary/10">
                          <p className="text-xs font-semibold text-foreground">O que acontece se a API externa estiver fora do ar?</p>
                          <p className="text-[11px] text-muted-foreground mt-1">O Empire regista o erro e mostra o status no cartão da integração. Pode ver se a última chamada foi bem sucedida ou falhou, e diagnosticar o problema.</p>
                        </div>
                        <div className="p-3 rounded-lg bg-muted/20 border border-primary/10">
                          <p className="text-xs font-semibold text-foreground">Posso usar para mais de uma plataforma?</p>
                          <p className="text-[11px] text-muted-foreground mt-1">Sim! Crie uma integração para cada plataforma. Pode até ter várias integrações para o mesmo evento — todas serão disparadas ao mesmo tempo.</p>
                        </div>
                        <div className="p-3 rounded-lg bg-muted/20 border border-primary/10">
                          <p className="text-xs font-semibold text-foreground">Os dados do cliente ficam seguros?</p>
                          <p className="text-[11px] text-muted-foreground mt-1">Sim. Os dados são enviados directamente para a URL que você configurou via HTTPS. Apenas você e a plataforma de destino têm acesso.</p>
                        </div>
                      </div>
                    </div>

                    <Separator className="bg-primary/10" />

                    {/* Dicas */}
                    <div className="bg-emerald-500/5 border border-emerald-500/15 rounded-lg p-3">
                      <p className="text-xs font-medium text-emerald-400 mb-1.5">💡 Dicas importantes:</p>
                      <ul className="text-[11px] text-muted-foreground space-y-1 list-disc list-inside">
                        <li>Pode criar várias integrações para o mesmo evento (ex: creditar saldo <strong>E</strong> enviar notificação ao mesmo tempo).</li>
                        <li>Se a API externa der erro, o status será mostrado no cartão da integração para que possa diagnosticar.</li>
                        <li>Não sabe a URL ou o formato? Peça a documentação da API à plataforma que quer integrar.</li>
                        <li>Teste primeiro com um endpoint de teste (como <code className="text-emerald-400">https://webhook.site</code>) para verificar os dados enviados.</li>
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              </CollapsibleContent>
            </Collapsible>

            {/* Template Variables Helper */}
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2">
                  <Code2 className="h-4 w-4" />
                  Variáveis disponíveis
                  <ChevronDown className="h-3 w-3" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-3">
                <Card className="border-primary/20 bg-empire-dark/30">
                  <CardContent className="pt-4">
                    <p className="text-xs text-muted-foreground mb-3">Use estas variáveis no corpo da requisição (Body Template). Serão substituídas pelos dados reais da transação.</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {templateVariables.map((v) => (
                        <div key={v.var} className="flex items-center gap-2 text-sm">
                          <code className="bg-muted px-2 py-0.5 rounded text-xs font-mono text-emerald-400">{v.var}</code>
                          <span className="text-muted-foreground text-xs">{v.desc}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </CollapsibleContent>
            </Collapsible>

            {/* Assistente IA - Chat Style */}
            <div className="rounded-xl border border-purple-500/20 bg-gradient-to-b from-purple-500/5 to-transparent overflow-hidden">
              {/* Header */}
              <div className="flex flex-col items-center justify-center pt-8 pb-4 px-4">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="h-6 w-6 text-purple-400" />
                  <h3 className="text-lg font-semibold text-foreground">Assistente IA</h3>
                </div>
                <p className="text-sm text-muted-foreground text-center">
                  Descreva o que pretende integrar e a configuração é gerada automaticamente.
                </p>
              </div>

              {/* Input Box */}
              <div className="px-4 pb-4">
                <div className="rounded-xl border border-purple-500/20 bg-card/80 backdrop-blur-sm overflow-hidden shadow-lg shadow-purple-500/5">
                  <Textarea
                    placeholder="Ex: Quero enviar os dados de cada venda aprovada para o meu webhook do Zapier..."
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    className="w-full px-4 py-3 resize-none border-none bg-transparent text-sm focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-muted-foreground min-h-[48px] max-h-[150px]"
                    disabled={aiLoading}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && aiPrompt.trim() && !aiLoading) {
                        e.preventDefault();
                        handleAiGenerate();
                      }
                    }}
                  />

                  <div className="flex items-center justify-end p-3 pt-0">
                    <Button
                      onClick={() => handleAiGenerate()}
                      disabled={aiLoading || aiAnalyzing || !aiPrompt.trim()}
                      size="icon"
                      className={cn(
                        "rounded-lg transition-colors h-9 w-9",
                        aiPrompt.trim() && !aiLoading
                          ? "bg-purple-600 hover:bg-purple-700 text-white"
                          : "bg-muted text-muted-foreground cursor-not-allowed"
                      )}
                    >
                      {aiLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Quick Action Suggestions - hide when loading */}
              {!aiLoading && !aiAnalyzing && (
                <div className="flex flex-col items-stretch gap-2 px-4 pb-6">
                  {aiSuggestions.map((s, i) => (
                    <Button
                      key={i}
                      variant="outline"
                      size="sm"
                      className="rounded-full border-purple-500/20 bg-card/50 text-muted-foreground hover:text-foreground hover:bg-purple-500/10 hover:border-purple-500/40 text-xs truncate justify-start"
                      onClick={() => setAiPrompt(s)}
                    >
                      <Zap className="h-3 w-3 mr-1 flex-shrink-0 text-purple-400" />
                      <span className="truncate">{s}</span>
                    </Button>
                  ))}
                </div>
              )}

              {/* AI Loading Shimmer */}
              {(aiLoading || aiAnalyzing) && (
                <div className="flex flex-col items-center justify-center py-16 gap-3">
                  <TextShimmerWave className="font-mono text-lg [--base-color:hsl(var(--muted-foreground))] [--base-gradient-color:hsl(270,70%,65%)]" duration={1} zDistance={15} scaleDistance={1.15}>
                    {aiAnalyzing ? 'A analisar o pedido...' : 'A gerar integração...'}
                  </TextShimmerWave>
                  <p className="text-xs text-muted-foreground/60">Isto pode demorar alguns segundos</p>
                </div>
              )}

            </div>


            {apiIntegrations.length === 0 ? (
              <Card className="border-dashed border-primary/20 bg-empire-dark/20">
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <Code2 className="h-12 w-12 text-muted-foreground/40 mb-4" />
                  <p className="text-muted-foreground text-center">
                    Nenhuma integração API configurada.<br />
                    <span className="text-xs">Clique em "Nova Integração" para começar.</span>
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {apiIntegrations.map((integration) => (
                  <Card key={integration.id} className="border-primary/20 hover:border-primary/40 transition-colors bg-empire-dark/30">
                    <CardContent className="pt-6">
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-foreground truncate">{integration.name}</h3>
                          {integration.description && (
                            <p className="text-xs text-muted-foreground mt-0.5 truncate">{integration.description}</p>
                          )}
                        </div>
                        <Switch
                          checked={integration.active}
                          onCheckedChange={(checked) => handleToggleApiIntegration(integration.id, checked)}
                        />
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">{integration.api_method}</Badge>
                          <span className="text-muted-foreground truncate flex-1">{integration.api_url}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Zap className="h-3 w-3 text-emerald-500" />
                          <span className="text-muted-foreground">{triggerEventLabels[integration.trigger_event] || integration.trigger_event}</span>
                        </div>
                        {integration.last_triggered_at && (
                          <div className="flex items-center gap-2">
                            {integration.last_status === 'success' ? (
                              <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <AlertCircle className="h-3 w-3 text-destructive" />
                            )}
                            <span className="text-muted-foreground">
                              Último disparo: {new Date(integration.last_triggered_at).toLocaleString('pt-AO')}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex gap-2 mt-4">
                        <Button variant="outline" size="sm" className="flex-1" onClick={() => openEditApiIntegration(integration)}>
                          <Pencil className="h-3.5 w-3.5 mr-1.5" />
                          Editar
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-400"
                          onClick={() => handleTestApiIntegration(integration)}
                          disabled={testingApiId === integration.id}
                        >
                          {testingApiId === integration.id ? (
                            <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                          ) : (
                            <Play className="h-3.5 w-3.5 mr-1.5" />
                          )}
                          Testar
                        </Button>
                        <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setDeleteApiId(integration.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog para editar Pixel */}
      <Dialog open={editPixelDialogOpen} onOpenChange={(open) => {
        setEditPixelDialogOpen(open);
        if (!open) setEditingPixel(null);
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar Pixel do Facebook</DialogTitle>
            <DialogDescription>
              Altere os dados do pixel configurado
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="edit-pixel-name">Nome (opcional)</Label>
              <Input
                id="edit-pixel-name"
                value={editPixelData.name}
                onChange={(e) => setEditPixelData({ ...editPixelData, name: e.target.value })}
                placeholder="Ex: Pixel Principal"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-pixel-id">Pixel ID *</Label>
              <Input
                id="edit-pixel-id"
                value={editPixelData.pixel_id}
                onChange={(e) => setEditPixelData({ ...editPixelData, pixel_id: e.target.value })}
                placeholder="Ex: 123456789012345"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-pixel-checkout">Checkout</Label>
              <Select
                value={editPixelData.checkout_id}
                onValueChange={(value) => setEditPixelData({ ...editPixelData, checkout_id: value })}
              >
                <SelectTrigger id="edit-pixel-checkout">
                  <SelectValue placeholder="Selecione o checkout" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="global">🌐 Global (todos os checkouts)</SelectItem>
                  {checkouts.map((checkout) => (
                    <SelectItem key={checkout.id} value={checkout.id}>
                      {checkout.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-pixel-token">Access Token (CAPI)</Label>
              <Input
                id="edit-pixel-token"
                value={editPixelData.access_token}
                onChange={(e) => setEditPixelData({ ...editPixelData, access_token: e.target.value })}
                placeholder="Token de acesso para API de Conversões"
              />
              <p className="text-xs text-muted-foreground">
                Necessário para envio server-side (CAPI). Deixe vazio para apenas client-side.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setEditPixelDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleSaveEditPixel}
              disabled={savingPixelEdit || !editPixelData.pixel_id.trim()}
            >
              {savingPixelEdit ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* AlertDialog para confirmar exclusão de Pixel */}
      <AlertDialog open={!!deletePixelId} onOpenChange={() => setDeletePixelId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza que deseja apagar?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O Pixel do Facebook será permanentemente 
              removido e deixará de rastrear eventos em seus checkouts.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                if (deletePixelId) handleDeletePixel(deletePixelId);
                setDeletePixelId(null);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Apagar Pixel
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog para confirmar exclusão de Webhook */}
      <AlertDialog open={!!deleteWebhookId} onOpenChange={() => setDeleteWebhookId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza que deseja apagar?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O Webhook será permanentemente removido 
              e deixará de receber notificações de eventos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                if (deleteWebhookId) handleDeleteWebhook(deleteWebhookId);
                setDeleteWebhookId(null);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Apagar Webhook
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog para confirmar reenvio de eventos Facebook */}
      <AlertDialog open={confirmResendOpen} onOpenChange={setConfirmResendOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reenviar Eventos ao Facebook?</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>
                Esta ação irá reenviar eventos de conversão (Purchase) para o Facebook Pixel 
                para todas as vendas validadas
                {selectedPeriodForResend !== 'all' && ` no período selecionado`}
                {selectedCheckoutForResend !== 'all' && ' do checkout selecionado'}
                {selectedPixelForResend !== 'all' && ' apenas para o pixel selecionado'}.
              </p>
              <p className="text-sm font-medium">
                ⚠️ Isto pode levar alguns segundos dependendo do número de vendas.
              </p>
              <p className="text-sm text-muted-foreground">
                Os eventos serão enviados com IDs únicos para evitar duplicação no Facebook.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleResendFacebookEvents}
              className="bg-primary hover:bg-primary/90"
            >
              <Send className="h-4 w-4 mr-2" />
              Confirmar Reenvio
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog para confirmar exclusão de Gateway de Pagamento */}
      <AlertDialog open={deleteGatewayConfirmOpen} onOpenChange={setDeleteGatewayConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover conta?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. A conta de pagamento será permanentemente removida.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingGateway}>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteGatewayConfig}
              disabled={deletingGateway}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingGateway ? "Removendo..." : "Remover"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog de configuração para Kintu / Culonga */}
      <Dialog open={!!platformDialogOpen} onOpenChange={(open) => { if (!open) setPlatformDialogOpen(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {platformDialogOpen === 'kintu' && <img src={kintuLogo} alt="Kintu" className="h-6 w-6 object-contain" />}
              {platformDialogOpen === 'culonga' && <img src={culongaLogo} alt="Culonga" className="h-6 w-6 object-contain" />}
              Configurar {platformDialogOpen ? platformDialogOpen.charAt(0).toUpperCase() + platformDialogOpen.slice(1) : ''}
            </DialogTitle>
            <DialogDescription>
              Insira as credenciais fornecidas pela plataforma. A Webhook URL já está gerada abaixo — copie-a e registe-a no painel da plataforma.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Webhook URL para copiar */}
            <div className="p-3 rounded-lg bg-muted/50 border border-border">
              <Label className="text-xs text-muted-foreground mb-1.5 block">Webhook URL do Empire (registe na plataforma):</Label>
              <div className="flex items-center gap-2">
                <code className="text-xs text-primary flex-1 break-all">
                  {isAdmin
                    ? `${WEBHOOK_RECEIVER_BASE_URL}?platform=${platformDialogOpen}`
                    : "••••••••••••••••••••••••••••••••••••••••"}
                </code>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 flex-shrink-0"
                  onClick={() => platformDialogOpen && copyWebhookUrl(platformDialogOpen)}
                >
                  {copiedWebhookUrl === platformDialogOpen ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                </Button>
              </div>
            </div>

            {/* API Key / Secret Key */}
            <div className="space-y-1.5">
              <Label htmlFor="platform_api_key">Secret Key / API Key <span className="text-destructive">*</span></Label>
              <div className="relative">
                <Input
                  id="platform_api_key"
                  type={showPlatformApiKey ? "text" : "password"}
                  placeholder="sk_live_..."
                  value={newPlatformConfig.api_key}
                  onChange={(e) => setNewPlatformConfig(prev => ({ ...prev, api_key: e.target.value }))}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-10 w-10"
                  onClick={() => setShowPlatformApiKey(!showPlatformApiKey)}
                >
                  {showPlatformApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            {/* Public Key */}
            <div className="space-y-1.5">
              <Label htmlFor="platform_public_key">Public Key <span className="text-muted-foreground text-xs">(opcional)</span></Label>
              <div className="relative">
                <Input
                  id="platform_public_key"
                  type={showPlatformPublicKey ? "text" : "password"}
                  placeholder="pk_live_..."
                  value={newPlatformConfig.public_key}
                  onChange={(e) => setNewPlatformConfig(prev => ({ ...prev, public_key: e.target.value }))}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-10 w-10"
                  onClick={() => setShowPlatformPublicKey(!showPlatformPublicKey)}
                >
                  {showPlatformPublicKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            {/* Webhook Secret */}
            <div className="space-y-1.5">
              <Label htmlFor="platform_webhook_secret">Webhook Secret <span className="text-muted-foreground text-xs">(para validar webhooks recebidos)</span></Label>
              <div className="relative">
                <Input
                  id="platform_webhook_secret"
                  type={showPlatformWebhookSecret ? "text" : "password"}
                  placeholder="whsec_..."
                  value={newPlatformConfig.webhook_secret}
                  onChange={(e) => setNewPlatformConfig(prev => ({ ...prev, webhook_secret: e.target.value }))}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-10 w-10"
                  onClick={() => setShowPlatformWebhookSecret(!showPlatformWebhookSecret)}
                >
                  {showPlatformWebhookSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setPlatformDialogOpen(null)}>
                Cancelar
              </Button>
              <Button
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={() => platformDialogOpen && handleSavePlatform(platformDialogOpen)}
                disabled={savingPlatform}
              >
                {savingPlatform ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Check className="h-4 w-4 mr-2" />}
                {savingPlatform ? 'Guardando...' : 'Guardar'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog para criar/editar Integração API */}
      <Dialog open={apiDialogOpen} onOpenChange={(open) => {
        setApiDialogOpen(open);
        if (!open) setEditingApiIntegration(null);
      }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingApiIntegration ? "Editar Integração API" : "Nova Integração API"}</DialogTitle>
            <DialogDescription>
              Configure uma chamada HTTP automática para uma plataforma externa.
            </DialogDescription>
          </DialogHeader>
          {aiInstructions && (
            <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/20 text-sm text-muted-foreground">
              <p className="font-medium text-foreground mb-1 flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5 text-purple-400" />
                Instruções da IA:
              </p>
              <div className="space-y-1">
                {aiInstructions.split(/\d+\.\s+/).filter(Boolean).map((step, i) => (
                  <p key={i}>{i + 1}. {step.trim()}</p>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label>Nome *</Label>
              <Input
                placeholder="Ex: Adicionar saldo na Plataforma X"
                value={newApiIntegration.name}
                onChange={(e) => setNewApiIntegration(prev => ({ ...prev, name: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Input
                placeholder="Breve descrição da integração"
                value={newApiIntegration.description}
                onChange={(e) => setNewApiIntegration(prev => ({ ...prev, description: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Método</Label>
                <Select value={newApiIntegration.api_method} onValueChange={(v) => setNewApiIntegration(prev => ({ ...prev, api_method: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GET">GET</SelectItem>
                    <SelectItem value="POST">POST</SelectItem>
                    <SelectItem value="PUT">PUT</SelectItem>
                    <SelectItem value="PATCH">PATCH</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label>Tipo de URL *</Label>
                <div className="flex gap-1 p-1 bg-muted rounded-lg">
                  <button
                    type="button"
                    className={`flex-1 text-xs font-medium py-1.5 px-3 rounded-md transition-all ${apiUrlType === 'external' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    onClick={() => setApiUrlType('external')}
                  >
                    URL da API externa
                  </button>
                  <button
                    type="button"
                    className={`flex-1 text-xs font-medium py-1.5 px-3 rounded-md transition-all ${apiUrlType === 'empire' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                    onClick={() => setApiUrlType('empire')}
                  >
                    URL da API do Empire
                  </button>
                </div>

                {apiUrlType === 'external' ? (
                  <div className="space-y-1.5 mt-2">
                    <Input
                      placeholder="https://api.exemplo.com/endpoint"
                      value={newApiIntegration.api_url}
                      onChange={(e) => setNewApiIntegration(prev => ({ ...prev, api_url: e.target.value }))}
                    />
                    <p className="text-[11px] text-muted-foreground">URL para onde o Empire envia os dados quando o evento ocorre.</p>
                  </div>
                ) : (
                  <div className="space-y-1.5 mt-2">
                    <div className="flex gap-2">
                      <Input
                        readOnly
                        value={`${WEBHOOK_RECEIVER_BASE_URL}?user_id=${user?.id || ''}`}
                        className="font-mono text-xs bg-muted/50 cursor-default"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="shrink-0"
                        onClick={() => {
                          navigator.clipboard.writeText(`${WEBHOOK_RECEIVER_BASE_URL}?user_id=${user?.id || ''}`);
                          toast({ title: "URL copiada!", description: "Cole esta URL na plataforma externa." });
                        }}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                    <p className="text-[11px] text-muted-foreground">A plataforma externa deve usar esta URL para enviar dados ao Empire (ex: confirmar pagamento).</p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Evento Gatilho</Label>
              <Select value={newApiIntegration.trigger_event} onValueChange={(v) => setNewApiIntegration(prev => ({ ...prev, trigger_event: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="purchase_confirmed">Compra confirmada</SelectItem>
                  <SelectItem value="purchase_created">Compra criada</SelectItem>
                  <SelectItem value="purchase_failed">Compra falhou</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Headers (JSON)</Label>
              <Textarea
                rows={3}
                className="font-mono text-xs"
                placeholder='{"Authorization": "Bearer seu_token"}'
                value={newApiIntegration.api_headers}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val.trim()) {
                    setNewApiIntegration(prev => ({ ...prev, api_headers: '{}' }));
                  } else {
                    setNewApiIntegration(prev => ({ ...prev, api_headers: val }));
                  }
                }}
              />
              {newApiIntegration.api_headers.trim() && newApiIntegration.api_headers.trim() !== '{}' && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs text-muted-foreground"
                  onClick={() => {
                    navigator.clipboard.writeText(newApiIntegration.api_headers);
                    toast({ title: "Copiado!", description: "Headers JSON copiado." });
                  }}
                >
                  <Copy className="h-3 w-3 mr-1" /> Copiar
                </Button>
              )}
              {aiHeadersComments && Object.keys(aiHeadersComments).length > 0 && (
                <div className="text-xs space-y-0.5 p-2 rounded bg-muted/50 border border-border">
                  <p className="font-medium text-muted-foreground mb-1">💡 Explicação dos headers:</p>
                  {Object.entries(aiHeadersComments).map(([key, comment]) => (
                    <p key={key} className="text-muted-foreground">
                      <code className="text-primary font-mono">{key}</code> — {comment}
                    </p>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Body Template (JSON)</Label>
              <Textarea
                rows={8}
                className="font-mono text-xs"
                placeholder='{"customer": "{{customer_name}}", "amount": "{{amount}}"}'
                value={newApiIntegration.api_body_template}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val.trim()) {
                    setNewApiIntegration(prev => ({ ...prev, api_body_template: '{}' }));
                  } else {
                    setNewApiIntegration(prev => ({ ...prev, api_body_template: val }));
                  }
                }}
              />
              {newApiIntegration.api_body_template.trim() && newApiIntegration.api_body_template.trim() !== '{}' && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs text-muted-foreground"
                  onClick={() => {
                    navigator.clipboard.writeText(newApiIntegration.api_body_template);
                    toast({ title: "Copiado!", description: "Body Template JSON copiado." });
                  }}
                >
                  <Copy className="h-3 w-3 mr-1" /> Copiar
                </Button>
              )}
              {aiBodyComments && Object.keys(aiBodyComments).length > 0 ? (
                <div className="text-xs space-y-0.5 p-2 rounded bg-muted/50 border border-border">
                  <p className="font-medium text-muted-foreground mb-1">💡 Explicação dos campos:</p>
                  {Object.entries(aiBodyComments).map(([key, comment]) => (
                    <p key={key} className="text-muted-foreground">
                      <code className="text-primary font-mono">{key}</code> — {comment}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Use variáveis como <code className="text-emerald-400">{"{{customer_name}}"}</code>, <code className="text-emerald-400">{"{{amount}}"}</code>, etc.
                </p>
              )}
            </div>

             <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setApiDialogOpen(false)}>
                Cancelar
              </Button>
              {aiPrompt.trim() && (
                <Button
                  variant="outline"
                  className="flex-1 border-purple-500/30 hover:bg-purple-500/10 text-purple-400"
                  onClick={() => setCopyPromptDialogOpen(true)}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  Copiar Prompt
                </Button>
              )}
              <Button
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={handleSaveApiIntegration}
                disabled={savingApi}
              >
                {savingApi ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Check className="h-4 w-4 mr-2" />}
                {savingApi ? "Guardando..." : "Guardar"}
              </Button>
            </div>
          </div>

          {/* Modal Copiar Prompt - nested inside parent dialog */}
          <Dialog open={copyPromptDialogOpen} onOpenChange={setCopyPromptDialogOpen}>
            <DialogContent className="z-[200] w-[calc(100vw-2rem)] max-w-md max-h-[90vh] overflow-hidden p-0 flex flex-col">
              <DialogHeader className="px-6 pt-6 pb-2 shrink-0">
                <DialogTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-purple-400" />
                  Copiar Prompt
                </DialogTitle>
                <DialogDescription>
                  Copie o prompt utilizado para gerar esta integração, formatado para a ferramenta que preferir.
                </DialogDescription>
              </DialogHeader>
              <div className="flex-1 min-h-0 flex flex-col gap-4 px-6 pb-6">
                <div className="space-y-2">
                  <Label>Tipo de Prompt</Label>
                  <Select value={promptType} onValueChange={setPromptType}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o tipo" />
                    </SelectTrigger>
                    <SelectContent className="z-[300]">
                      {PROMPT_TYPES.map((pt) => (
                        <SelectItem key={pt.value} value={pt.value}>
                          <span className="flex items-center gap-2">
                            {pt.logo && <img src={pt.logo} alt={pt.label} className="h-4 w-4 rounded object-contain" />}
                            {!pt.logo && <FileText className="h-4 w-4 text-muted-foreground" />}
                            {pt.label}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div id="copy-prompt-preview" className="flex-1 min-h-0 p-3 rounded-md bg-muted/50 border border-border overflow-y-auto">
                  <pre className="text-xs text-muted-foreground whitespace-pre-wrap font-mono">
                    {(() => {
                      const empireApiUrl = `${WEBHOOK_RECEIVER_BASE_URL}?user_id=${user?.id || ''}`;
                      const url = apiUrlType === 'empire' || !newApiIntegration.api_url?.trim()
                        ? empireApiUrl
                        : newApiIntegration.api_url;
                      const method = newApiIntegration.api_method;
                      const headers = newApiIntegration.api_headers;
                      const body = newApiIntegration.api_body_template;
                      const event = newApiIntegration.trigger_event;
                      const eventLabel = event === 'purchase_confirmed' ? 'compra confirmada' : event === 'purchase_created' ? 'compra criada' : 'compra falhada';

                      switch (promptType) {
                        case "cursor":
                          return `# Tarefa: Implementar integração API outbound

## Contexto
O utilizador quer que, quando ocorrer o evento "${eventLabel}", o sistema envie automaticamente dados para uma API externa.

## Requisitos técnicos
- Endpoint: ${method} ${url}
- Headers: \`${headers}\`
- Body template (JSON): \`${body}\`
- Trigger: ${event}

## Descrição original
${aiFullDescription || aiPrompt}

## Instruções
1. Cria uma função que faz o request HTTP com os dados acima
2. Substitui as variáveis {{customer_name}}, {{customer_email}}, {{amount}}, etc. pelos valores reais da transação
3. Implementa error handling e retry logic
4. Adiciona logging para debug`;

                        case "lovable":
                          return `Preciso de implementar uma integração API no meu projecto.

Quando ocorrer uma ${eventLabel}, o sistema deve enviar automaticamente um request ${method} para:
${url}

Com os seguintes headers:
${headers}

E o seguinte body JSON (as variáveis {{...}} devem ser substituídas pelos dados reais):
${body}

Descrição do que pretendo: ${aiFullDescription || aiPrompt}

Por favor cria o componente de UI necessário para configurar e testar esta integração, com feedback visual de sucesso/erro.`;

                        case "v0":
                          return `Cria um componente React para configurar e monitorizar uma integração API webhook.

Design specs:
- Card com status da integração (activa/inactiva com toggle)
- Mostrar o endpoint: ${method} ${url}
- Secção colapsável para ver/editar headers e body
- Botão "Testar" que envia um request de teste
- Indicador visual do último status (sucesso/erro com timestamp)
- Responsive e com dark mode support

Dados da integração:
- Headers: ${headers}
- Body template: ${body}
- Evento trigger: ${eventLabel}

Contexto: ${aiFullDescription || aiPrompt}`;

                        case "bolt":
                          return `Cria um projecto com uma integração API webhook.

## Setup necessário

### Backend (API route ou server action)
- Endpoint interno que recebe dados de transação e faz forward para: ${method} ${url}
- Headers a enviar: ${headers}
- Body template: ${body}
- Substituir variáveis dinâmicas: {{customer_name}}, {{customer_email}}, {{customer_phone}}, {{amount}}, {{checkout_name}}, {{checkout_id}}, {{transaction_id}}, {{status}}

### Frontend
- Página de configuração da integração
- Toggle para activar/desactivar
- Logs das últimas chamadas (sucesso/erro)

### Trigger
- Executar quando: ${eventLabel}

## Descrição
${aiFullDescription || aiPrompt}`;

                        case "replit":
                          return `## Integração API Webhook — Passo a passo

### O que fazer
Implementar um serviço que envia dados para uma API externa quando ocorre um evento de ${eventLabel}.

### Passo 1: Criar o serviço HTTP
\`\`\`
Method: ${method}
URL: ${url}
Headers: ${headers}
Body: ${body}
\`\`\`

### Passo 2: Substituição de variáveis
O body contém placeholders como {{customer_name}} que devem ser substituídos pelos dados reais da transação.

Variáveis disponíveis: customer_name, customer_email, customer_phone, amount, checkout_name, checkout_id, transaction_id, status

### Passo 3: Error handling
- Timeout de 10s
- Retry até 3x em caso de falha
- Logging do status de cada chamada

### Contexto original
${aiFullDescription || aiPrompt}`;

                        case "claude":
                          return `<task>
Implementar uma integração API outbound que envia dados de transação para um endpoint externo.
</task>

<requirements>
- Evento trigger: ${event} (${eventLabel})
- HTTP ${method} para ${url}
- Headers: ${headers}
- Body template com variáveis dinâmicas: ${body}
</requirements>

<variables>
As seguintes variáveis no body template devem ser substituídas em runtime:
- {{customer_name}} → Nome do cliente
- {{customer_email}} → Email do cliente
- {{customer_phone}} → Telefone do cliente
- {{amount}} → Valor em Kwanzas
- {{checkout_name}} → Nome do produto/checkout
- {{checkout_id}} → ID do checkout
- {{transaction_id}} → ID da transação
- {{status}} → Estado (approved, pending, failed)
</variables>

<context>
${aiFullDescription || aiPrompt}
</context>

<constraints>
- Implementar error handling robusto com retry logic
- Validar a resposta do endpoint externo
- Registar logs de cada chamada (timestamp, status, resposta)
- O código deve ser production-ready
</constraints>`;

                        case "plain":
                          return JSON.stringify({
                            url: url,
                            method: method,
                            headers: JSON.parse(headers || '{}'),
                            body: JSON.parse(body || '{}'),
                            trigger_event: event,
                          }, null, 2);

                        default:
                          return aiFullDescription || aiPrompt;
                      }
                    })()}
                  </pre>
                </div>

                <div className="flex gap-2 shrink-0">
                  <Button variant="outline" className="flex-1" onClick={() => setCopyPromptDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button
                    className="flex-1 bg-purple-600 hover:bg-purple-700 text-white"
                    onClick={() => {
                      const el = document.querySelector('#copy-prompt-preview pre');
                      const text = el?.textContent || aiPrompt;
                      navigator.clipboard.writeText(text);
                      toast({ title: "Copiado!", description: "Prompt copiado para a área de transferência." });
                      setCopyPromptDialogOpen(false);
                    }}
                  >
                    <Copy className="h-4 w-4 mr-2" />
                    Copiar Prompt
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão API */}
      <AlertDialog open={!!deleteApiId} onOpenChange={(open) => !open && setDeleteApiId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover integração API?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. A integração será permanentemente removida.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => deleteApiId && handleDeleteApiIntegration(deleteApiId)}>
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal de perguntas de esclarecimento da IA */}
      <Dialog open={showAiQuestionsModal} onOpenChange={setShowAiQuestionsModal}>
        <DialogContent className="sm:max-w-md max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircleQuestion className="h-5 w-5 text-purple-400" />
              O assistente precisa de mais detalhes
            </DialogTitle>
            <DialogDescription>
              Responda às perguntas abaixo para gerar uma integração mais precisa.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2 overflow-y-auto flex-1 pr-1">
            {aiQuestions.map((q) => (
              <div key={q.id} className="space-y-2">
                <Label className="text-sm font-medium flex items-center gap-1">
                  {q.question}
                  {!aiAnswers[q.id]?.trim() && <span className="text-destructive text-xs">*</span>}
                </Label>
                {q.options && q.options.length > 0 ? (
                  <div className="space-y-1.5">
                    {q.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAiAnswers(prev => ({ ...prev, [q.id]: opt }))}
                        className={cn(
                          "w-full text-left px-3 py-2 rounded-md border text-sm transition-colors",
                          aiAnswers[q.id] === opt
                            ? "border-purple-500 bg-purple-500/10 text-foreground"
                            : "border-border hover:border-purple-500/50 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {opt}
                      </button>
                    ))}
                    <Input
                      placeholder="Ou escreva outra resposta..."
                      value={q.options.includes(aiAnswers[q.id] || '') ? '' : (aiAnswers[q.id] || '')}
                      onChange={(e) => setAiAnswers(prev => ({ ...prev, [q.id]: e.target.value }))}
                      className="mt-1.5 text-sm"
                    />
                  </div>
                ) : (
                  <Input
                    placeholder="A sua resposta..."
                    value={aiAnswers[q.id] || ''}
                    onChange={(e) => setAiAnswers(prev => ({ ...prev, [q.id]: e.target.value }))}
                    className="text-sm"
                  />
                )}
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-2 pt-2 border-t border-border">
            <Button onClick={handleSubmitAiAnswers} className="bg-purple-600 hover:bg-purple-700 text-white">
              <Sparkles className="h-4 w-4 mr-2" />
              Gerar integração
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
};

export default Integrations;

export const Route = createFileRoute("/_authenticated/dashboard/integracoes")({
  ssr: false,
  head: () => ({ meta: [{ title: "Integrações | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Integrações | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Integrations,
});
