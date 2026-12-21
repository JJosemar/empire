import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "@/lib/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { CountdownTimer } from "@/components/CountdownTimer";
import { ArrowLeft, Crown, Upload, X, Copy, Pencil, Trash2, Plus, FileImage, User, ImageIcon, Palette, Zap, Eye, Download, Check, Layout, LayoutGrid, Shield, Workflow } from "lucide-react";
import { SECURITY_BADGE_ICONS, getSecurityBadgeIcon } from "@/lib/securityBadgeIcons";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import expressPaymentImgAsset from "@/assets/express-payment.webp.asset.json";
const expressPaymentImg = expressPaymentImgAsset.url;
import referencePaymentImgAsset from "@/assets/reference-payment.webp.asset.json";
const referencePaymentImg = referencePaymentImgAsset.url;
import paypayLogoAsset from "@/assets/paypay.webp.asset.json";
const paypayLogo = paypayLogoAsset.url;
import ekwanzaLogoAsset from "@/assets/e-kwanza.webp.asset.json";
const ekwanzaLogo = ekwanzaLogoAsset.url;
import clickpayLogoAsset from "@/assets/clickpay-logo.webp.asset.json";
const clickpayLogo = clickpayLogoAsset.url;
import kintuLogoAsset from "@/assets/kintu-logo.png.asset.json";
const kintuLogo = kintuLogoAsset.url;
import culongaLogoAsset from "@/assets/culonga-logo.png.asset.json";
const culongaLogo = culongaLogoAsset.url;
import unitelMoneyLogoAsset from "@/assets/unitel-money.webp.asset.json";
const unitelMoneyLogo = unitelMoneyLogoAsset.url;
import empireLogoAsset from "@/assets/empire-logo.webp.asset.json";
const empireLogo = empireLogoAsset.url;
import stripeIconAsset from "@/assets/stripe-icon.svg.asset.json";
const stripeIcon = stripeIconAsset.url;
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import PageTransition from "@/components/PageTransition";
import { convertImageToWebP } from "@/lib/imageOptimization";

const CreateCheckout = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, isAdmin } = useAuth();
  const { checkoutId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const typeParam = searchParams.get("type");
  const initialIsInternational = typeParam === "international" && !checkoutId;
  // Mostra popup de seleção quando criar novo checkout sem ?type definido
  const [typeDialogOpen, setTypeDialogOpen] = useState<boolean>(!checkoutId && !typeParam);
  const [loading, setLoading] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  
  const [formData, setFormData] = useState({
    // Geral
    name: "",
    price: "",
    productType: "link",
    deliveryLink: "",
    urlSlug: "",
    autocheckoutEnabled: false,
    autoPaymentEnabled: false,
    useEmpirePay: false,
    paymentGateway: "",
    fallbackGateway: "",
    stripeEnabled: false,
    stripePrice: "",
    stripeCurrency: "USD",
    stripeAccountId: "" as string,
    
    // Pagamento
    whatsapp: "",
    paymentMethod: "reference",
    paymentEntity: "",
    paymentReference: "",
    
    // Arquivos
    bannerUrl: "",
    productImageUrl: "",
    logoUrl: "",
    
    // Checkout (Aparência)
    colorBackground: "#fdfcfb",
    colorText: "#1a1a1a",
    colorHighlight: "#FFD700",
    colorButton: "#FFD700",
    buttonText: "",
    timerSeconds: "15",
    buttonDelayMs: "1",
    showEmailField: true,
    showPhoneField: true,
    acceptedFileTypes: "both",
    
    // Tema
    checkoutTheme: initialIsInternational ? "checkout_2" : "checkout_1",
    isInternational: initialIsInternational,
    language: "pt",
    autoCurrencyConversion: false
  });

  const [availableGateways, setAvailableGateways] = useState<{
    id: string;
    name: string;
    active: boolean;
    logo: string;
  }[]>([]);

  const [profileSettings, setProfileSettings] = useState({
    entity: "",
    reference: ""
  });

  // Estado para gateways configurados
  const [configuredGateways, setConfiguredGateways] = useState<{
    id: string;
    gateway_id: string;
    account_name: string;
    entity: string;
    reference: string;
    is_default: boolean;
  }[]>([]);
  
  const [selectedPaymentGateway, setSelectedPaymentGateway] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState("");

  const [paymentMethods, setPaymentMethods] = useState({
    express: false,
    reference: false
  });

  // Estado para integrações de plataforma (gateways API)
  const [apiGateways, setApiGateways] = useState<{
    id: string;
    platform: string;
    active: boolean;
  }[]>([]);

  // Contas Stripe disponíveis
  const [stripeAccounts, setStripeAccounts] = useState<{ id: string; label: string | null; default_currency: string; is_default: boolean; active: boolean; secret_key: string }[]>([]);
  const [showOtherStripeAccounts, setShowOtherStripeAccounts] = useState(false);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingProductImage, setUploadingProductImage] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingEbook, setUploadingEbook] = useState(false);

  // Estados para Rotação de Contas
  const [accountRotation, setAccountRotation] = useState({
    active: false,
    triggerStatus: 'approved',
    triggerCount: 10,
  });
  const [rotationAccounts, setRotationAccounts] = useState<string[]>([]); // gateway_config_id[]
  const [rotationId, setRotationId] = useState<string | null>(null);

  // Estados para Gatilhos
  const [securityBadge, setSecurityBadge] = useState({
    active: false,
    text: "Compra 100% Segura",
    color: "#22c55e",
    icon: "lock"
  });

  const [urgency, setUrgency] = useState({
    active: false,
    minutes: 15,
    message: "Oferta expira em:"
  });


  // Estados para Depoimentos
  const [testimonials, setTestimonials] = useState<any[]>([]);
  const [showTestimonialDialog, setShowTestimonialDialog] = useState(false);
  const [editingTestimonial, setEditingTestimonial] = useState<any>(null);
  const [testimonialForm, setTestimonialForm] = useState({
    name: "",
    text: "",
    rating: 5,
    photo: "",
    profession: ""
  });

  // Estado para ofertas
  const [offers, setOffers] = useState<any[]>([]);
  const [showOfferDialog, setShowOfferDialog] = useState(false);
  const [editingOffer, setEditingOffer] = useState<any>(null);
  const [offerForm, setOfferForm] = useState({
    name: "",
    price: "",
    description: ""
  });

  // Estado para notificações de compra
  const [purchaseNotifications, setPurchaseNotifications] = useState<any[]>([]);
  const [showNotificationDialog, setShowNotificationDialog] = useState(false);
  const [editingNotification, setEditingNotification] = useState<any>(null);
  const [notificationForm, setNotificationForm] = useState({
    customerName: "",
    notificationText: ""
  });
  
  // Configurações globais para todas as notificações
  const [notificationGlobalSettings, setNotificationGlobalSettings] = useState({
    displayDuration: "5",
    intervalSeconds: "10"
  });

  // Estados para importação
  const [showImportTestimonialsDialog, setShowImportTestimonialsDialog] = useState(false);
  const [showImportNotificationsDialog, setShowImportNotificationsDialog] = useState(false);
  const [availableCheckouts, setAvailableCheckouts] = useState<{ id: string; name: string }[]>([]);
  const [importSourceCheckoutId, setImportSourceCheckoutId] = useState("");
  const [sourceTestimonials, setSourceTestimonials] = useState<any[]>([]);
  const [sourceNotifications, setSourceNotifications] = useState<any[]>([]);
  const [selectedTestimonialIds, setSelectedTestimonialIds] = useState<string[]>([]);
  const [selectedNotificationIds, setSelectedNotificationIds] = useState<string[]>([]);
  const [loadingImport, setLoadingImport] = useState(false);

  // Atualiza todas as notificações quando configurações globais mudam
  const updateAllNotificationsSettings = async (newSettings: { displayDuration: string, intervalSeconds: string }) => {
    if (!checkoutId || purchaseNotifications.length === 0) return;

    try {
      const { error } = await supabase
        .from("purchase_notifications")
        .update({
          display_duration_seconds: parseInt(newSettings.displayDuration),
          interval_seconds: parseInt(newSettings.intervalSeconds),
        })
        .eq("checkout_id", checkoutId);

      if (error) throw error;

      // Atualiza estado local
      setPurchaseNotifications(prev =>
        prev.map(n => ({
          ...n,
          display_duration_seconds: parseInt(newSettings.displayDuration),
          interval_seconds: parseInt(newSettings.intervalSeconds),
        }))
      );

      toast({
        title: "Sucesso",
        description: `Todas as notificações atualizadas com duração de ${newSettings.displayDuration}s e intervalo de ${newSettings.intervalSeconds}s`,
      });
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const loadApiGateways = async () => {
    if (!user?.id) return;
    try {
      const { data, error } = await supabase
        .from("platform_integrations")
        .select("id, platform, active")
        .eq("user_id", user.id)
        .eq("active", true)
        .in("platform", ["clickpay", "kintu", "culonga"]);

      if (error) throw error;
      setApiGateways(data || []);
    } catch (error) {
      console.error("Erro ao carregar integrações API:", error);
    }
  };

  const loadStripeAccounts = async () => {
    if (!user?.id) return;
    const { data } = await supabase
      .from("stripe_config")
      .select("id, label, default_currency, is_default, active, secret_key")
      .eq("user_id", user.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: true });
    setStripeAccounts((data as any) || []);
  };

  useEffect(() => {
    if (user?.id) {
      loadProfileSettings();
      loadAvailableCheckouts();
      loadGatewayIntegrations();
      loadConfiguredGateways();
      loadApiGateways();
      loadStripeAccounts();
      if (checkoutId) {
        setIsEditMode(true);
        loadCheckoutData();
        loadOffers();
        loadTestimonials();
        loadPurchaseNotifications();
      }
    }
  }, [checkoutId, user?.id]);

  const loadConfiguredGateways = async () => {
    if (!user?.id) return;
    
    try {
      const { data, error } = await supabase
        .from("gateway_configs")
        .select("id, gateway_id, account_name, entity, reference, is_default")
        .eq("user_id", user.id)
        .eq("active", true);

      if (error) throw error;
      
      if (data && data.length > 0) {
        setConfiguredGateways(data);
        // Only auto-select gateway when creating a NEW checkout, not when editing
        if (!checkoutId) {
          const defaultAccount = data.find(d => d.is_default);
          const autoSelect = defaultAccount || (data.length === 1 ? data[0] : null);
          if (autoSelect) {
            setSelectedPaymentGateway(autoSelect.gateway_id);
            setSelectedAccountId(autoSelect.id);
            setFormData(prev => ({
              ...prev,
              paymentEntity: autoSelect.entity,
              paymentReference: autoSelect.reference
            }));
          }
        }
      }
    } catch (error: any) {
      console.error("Erro ao carregar gateways configurados:", error);
    }
  };

  const loadGatewayIntegrations = async () => {
    if (!user?.id) return;
    
    try {
      // Verificar ClickPay
      const { data: clickpayData } = await supabase
        .from("clickpay_config")
        .select("active")
        .eq("user_id", user.id)
        .maybeSingle();

      const gateways = [
        { id: "paypay", name: "PayPay", active: true, logo: paypayLogo },
        { id: "clickpay", name: "ClickPay", active: clickpayData?.active || false, logo: clickpayLogo }
      ];

      setAvailableGateways(gateways);
    } catch (error) {
      console.error("Erro ao carregar integrações:", error);
      setAvailableGateways([
        { id: "paypay", name: "PayPay", active: true, logo: paypayLogo },
        { id: "clickpay", name: "ClickPay", active: false, logo: clickpayLogo }
      ]);
    }
  };

  const loadAvailableCheckouts = async () => {
    if (!user?.id) return;
    
    try {
      const { data, error } = await supabase
        .from("checkouts")
        .select("id, name")
        .eq("user_id", user.id)
        .order("name");

      if (error) throw error;
      setAvailableCheckouts(data || []);
    } catch (error: any) {
      console.error("Erro ao carregar checkouts:", error);
    }
  };

  const loadProfileSettings = async () => {
    if (!user?.id) return;
    
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("entity, reference")
        .eq("id", user.id)
        .single();

      if (error) throw error;

      if (data) {
        setProfileSettings({
          entity: data.entity || "",
          reference: data.reference || ""
        });
        // Only pre-fill payment fields from profile when creating a NEW checkout
        if (!checkoutId && (data.entity || data.reference)) {
          setFormData(prev => ({
            ...prev,
            paymentEntity: data.entity || "",
            paymentReference: data.reference || ""
          }));
        }
      }
    } catch (error: any) {
      console.error("Erro ao carregar configurações do perfil:", error);
    }
  };

  const loadCheckoutData = async () => {
    if (!checkoutId || !user?.id) return;
    
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("checkouts")
        .select("*")
        .eq("id", checkoutId)
        .eq("user_id", user.id)
        .single();

      if (error) throw error;

      if (data) {
        // Migração: se product_type é whatsapp mas whatsapp está vazio e delivery_link tem valor, migrar
        const whatsappValue = data.product_type === 'whatsapp' && !data.whatsapp && data.delivery_link 
          ? data.delivery_link 
          : data.whatsapp || "";
        
        const deliveryLinkValue = data.product_type === 'whatsapp' && !data.whatsapp && data.delivery_link
          ? "" 
          : data.delivery_link || "";

        setFormData({
          name: data.name || "",
          price: data.price?.toString() || "",
          productType: data.product_type || "link",
          deliveryLink: deliveryLinkValue,
          urlSlug: data.url_slug || "",
          autocheckoutEnabled: data.autocheckout_enabled || false,
          autoPaymentEnabled: (data as any).auto_payment_enabled || false,
          useEmpirePay: (data as any).use_empire_pay || false,
          paymentGateway: data.payment_gateway || "",
          fallbackGateway: data.fallback_gateway || "",
          stripeEnabled: (data as any).stripe_enabled || false,
          stripePrice: (data as any).stripe_price?.toString() || "",
          stripeCurrency: (data as any).stripe_currency || "USD",
          stripeAccountId: (data as any).stripe_account_id || "",
          whatsapp: whatsappValue,
          paymentMethod: data.payment_method || "express",
          paymentEntity: data.payment_entity || profileSettings.entity || "",
          paymentReference: data.payment_reference || profileSettings.reference || "",
          bannerUrl: data.banner_url || "",
          productImageUrl: data.product_image_url || "",
          logoUrl: data.logo_url || "",
          colorBackground: data.color_background || "#fdfcfb",
          colorText: data.color_text || "#1a1a1a",
          colorHighlight: data.color_highlight || "#FFD700",
          colorButton: data.color_button || "#FFD700",
          buttonText: data.button_text || "Gerar referência de pagamento",
          timerSeconds: (data.cronometro_segundos ? (data.cronometro_segundos / 60).toString() : "15"),
          buttonDelayMs: (data.delay_botao_ms ? (data.delay_botao_ms / 60000).toString() : "1"),
          showEmailField: data.show_email_field !== false,
          showPhoneField: data.show_phone_field !== false,
          acceptedFileTypes: data.accepted_file_types || "both",
          checkoutTheme: data.checkout_theme || "checkout_1",
          isInternational: (data as any).is_international || false,
          language: (data as any).checkout_language || "pt",
          autoCurrencyConversion: (data as any).auto_currency_conversion || false
        });
        
        // Carregar configurações do selo de segurança
        setSecurityBadge({
          active: data.security_badge_active || false,
          text: data.security_badge_text || "Compra 100% Segura",
          color: data.security_badge_color || "#22c55e",
          icon: (data as any).security_badge_icon || "lock"
        });

        // Carregar configurações de urgência
        setUrgency({
          active: data.urgency_active || false,
          minutes: data.urgency_minutes || 15,
          message: data.urgency_message || "Oferta expira em:"
        });
        
        // Atualizar switches baseado no método de pagamento salvo
        setPaymentMethods({
          express: data.payment_method === "express" || data.payment_method === "both",
          reference: data.payment_method === "reference" || data.payment_method === "both"
        });

        // Detectar qual conta corresponde ao payment_entity/reference salvos
        if (data.payment_entity && data.payment_reference) {
          const { data: gatewayData } = await supabase
            .from("gateway_configs")
            .select("id, gateway_id, entity, reference")
            .eq("user_id", user.id)
            .eq("entity", data.payment_entity)
            .eq("reference", data.payment_reference)
            .maybeSingle();
          
          if (gatewayData) {
            setSelectedPaymentGateway(gatewayData.gateway_id);
            setSelectedAccountId(gatewayData.id);
          }
        }

        // Carregar rotação de contas
        const { data: rotationData } = await supabase
          .from("checkout_account_rotation")
          .select("*")
          .eq("checkout_id", checkoutId)
          .maybeSingle();

        if (rotationData) {
          setRotationId(rotationData.id);
          setAccountRotation({
            active: rotationData.active || false,
            triggerStatus: rotationData.trigger_status || 'approved',
            triggerCount: rotationData.trigger_count || 10,
          });

          const { data: rotAccounts } = await supabase
            .from("checkout_rotation_accounts")
            .select("gateway_config_id")
            .eq("rotation_id", rotationData.id)
            .order("priority");

          if (rotAccounts) {
            setRotationAccounts(rotAccounts.map(r => r.gateway_config_id));
          }
        }
      }
    } catch (error: any) {
      toast({
        title: "Erro ao carregar checkout",
        description: error.message,
        variant: "destructive",
      });
      navigate("/dashboard");
    } finally {
      setLoading(false);
    }
  };

  const generateSlug = (name: string) => {
    return name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  };

  const handleFileUpload = async (file: File, type: 'logo' | 'productImage' | 'banner' | 'ebook') => {
    if (!user?.id) return;

    // Validate file type
    if (type !== 'ebook' && !file.type.startsWith('image/')) {
      toast({
        title: "Erro",
        description: "Por favor, selecione apenas arquivos de imagem",
        variant: "destructive",
      });
      return;
    }

    if (type === 'ebook' && !file.type.includes('pdf')) {
      toast({
        title: "Erro",
        description: "Por favor, selecione apenas arquivos PDF",
        variant: "destructive",
      });
      return;
    }

    // Validate file size (max 5MB for images, 20MB for ebooks)
    const maxSize = type === 'ebook' ? 20 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxSize) {
      toast({
        title: "Erro",
        description: type === 'ebook' ? "O arquivo deve ter no máximo 20MB" : "A imagem deve ter no máximo 5MB",
        variant: "destructive",
      });
      return;
    }

    const setUploading = type === 'logo' ? setUploadingLogo : 
                         type === 'productImage' ? setUploadingProductImage : 
                         type === 'banner' ? setUploadingBanner :
                         setUploadingEbook;
    
    setUploading(true);

    try {
      // Convert images to WebP to reduce storage and bandwidth
      if (type !== 'ebook') {
        file = await convertImageToWebP(file);
      }
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}-${type}-${crypto.randomUUID()}.${fileExt}`;
      const filePath = `checkout-media/${user.id}/${fileName}`;

      const { error: uploadError, data } = await supabase.storage
        .from('uploads')
        .upload(filePath, file, { contentType: file.type, cacheControl: '3600', upsert: false });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('uploads')
        .getPublicUrl(filePath);

      if (type === 'logo') {
        setFormData(prev => ({ ...prev, logoUrl: publicUrl }));
      } else if (type === 'productImage') {
        setFormData(prev => ({ ...prev, productImageUrl: publicUrl }));
      } else if (type === 'banner') {
        setFormData(prev => ({ ...prev, bannerUrl: publicUrl }));
      } else {
        setFormData(prev => ({ ...prev, deliveryLink: publicUrl }));
      }

      toast({
        title: "Sucesso",
        description: type === 'ebook' ? "Ebook carregado com sucesso" : "Imagem carregada com sucesso",
      });
    } catch (error: any) {
      toast({
        title: "Erro ao fazer upload",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveImage = (type: 'logo' | 'productImage' | 'banner') => {
    if (type === 'logo') {
      setFormData(prev => ({ ...prev, logoUrl: "" }));
    } else if (type === 'productImage') {
      setFormData(prev => ({ ...prev, productImageUrl: "" }));
    } else {
      setFormData(prev => ({ ...prev, bannerUrl: "" }));
    }
  };

  // Funções para gerenciar ofertas
  const loadOffers = async () => {
    if (!checkoutId) return;
    
    try {
      const { data, error } = await supabase
        .from("offers")
        .select("*")
        .eq("checkout_id", checkoutId)
        .order("created_at", { ascending: true });

      if (error) throw error;
      if (data) setOffers(data);
    } catch (error: any) {
      console.error("Erro ao carregar ofertas:", error);
    }
  };

  const handleAddOffer = () => {
    setEditingOffer(null);
    setOfferForm({ name: "", price: "", description: "" });
    setShowOfferDialog(true);
  };

  const handleEditOffer = (offer: any) => {
    setEditingOffer(offer);
    setOfferForm({
      name: offer.name,
      price: offer.price.toString(),
      description: offer.description || ""
    });
    setShowOfferDialog(true);
  };

  const handleSaveOffer = async () => {
    if (!checkoutId || !offerForm.name || !offerForm.price) {
      toast({
        title: "Erro",
        description: "Preencha todos os campos obrigatórios",
        variant: "destructive",
      });
      return;
    }

    try {
      if (editingOffer) {
        // Atualizar oferta existente
        const { error } = await supabase
          .from("offers")
          .update({
            name: offerForm.name,
            price: parseFloat(offerForm.price),
            description: offerForm.description,
          })
          .eq("id", editingOffer.id);

        if (error) throw error;

        toast({
          title: "Sucesso",
          description: "Oferta atualizada com sucesso",
        });
      } else {
        // Criar nova oferta
        const { error } = await supabase
          .from("offers")
          .insert({
            checkout_id: checkoutId,
            name: offerForm.name,
            price: parseFloat(offerForm.price),
            description: offerForm.description,
          });

        if (error) throw error;

        toast({
          title: "Sucesso",
          description: "Oferta criada com sucesso",
        });
      }

      loadOffers();
      setShowOfferDialog(false);
      setOfferForm({ name: "", price: "", description: "" });
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDeleteOffer = async (offerId: string) => {
    if (!confirm("Tem certeza que deseja excluir esta oferta?")) return;

    try {
      const { error } = await supabase
        .from("offers")
        .delete()
        .eq("id", offerId);

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Oferta excluída com sucesso",
      });

      loadOffers();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const copyOfferLink = (offerId: string) => {
    const baseUrl = window.location.origin;
    const link = `${baseUrl}/checkout/${checkoutId}?offer=${offerId}`;
    navigator.clipboard.writeText(link);
    toast({
      title: "Link copiado!",
      description: "O link da oferta foi copiado para a área de transferência",
    });
  };

  // Funções para gerenciar depoimentos
  const loadTestimonials = async () => {
    if (!checkoutId) return;
    
    try {
      const { data, error } = await supabase
        .from("testimonials")
        .select("*")
        .eq("checkout_id", checkoutId)
        .order("display_order", { ascending: true });

      if (error) throw error;
      if (data) setTestimonials(data);
    } catch (error: any) {
      console.error("Erro ao carregar depoimentos:", error);
    }
  };

  const handleAddTestimonial = () => {
    setEditingTestimonial(null);
    setTestimonialForm({ name: "", text: "", rating: 5, photo: "", profession: "" });
    setShowTestimonialDialog(true);
  };

  const handleEditTestimonial = (testimonial: any) => {
    setEditingTestimonial(testimonial);
    setTestimonialForm({
      name: testimonial.name,
      text: testimonial.text,
      rating: testimonial.rating,
      photo: testimonial.photo || "",
      profession: testimonial.profession || ""
    });
    setShowTestimonialDialog(true);
  };

  const handleTestimonialPhotoUpload = async (file: File) => {
    if (!user?.id) return;

    if (!file.type.startsWith('image/')) {
      toast({
        title: "Erro",
        description: "Por favor, selecione apenas arquivos de imagem",
        variant: "destructive",
      });
      return;
    }

    try {
      file = await convertImageToWebP(file);
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}-testimonial-${crypto.randomUUID()}.${fileExt}`;
      const filePath = `checkout-media/${user.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('uploads')
        .upload(filePath, file, { contentType: file.type, cacheControl: '3600', upsert: false });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('uploads')
        .getPublicUrl(filePath);

      setTestimonialForm(prev => ({ ...prev, photo: publicUrl }));

      toast({
        title: "Sucesso",
        description: "Foto carregada com sucesso",
      });
    } catch (error: any) {
      toast({
        title: "Erro ao fazer upload",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleSaveTestimonial = async () => {
    if (!user?.id || !testimonialForm.name || !testimonialForm.text) {
      toast({
        title: "Erro",
        description: "Preencha nome e depoimento",
        variant: "destructive",
      });
      return;
    }

    try {
      // Se estamos editando um checkout existente, salva direto no banco
      if (checkoutId) {
        if (editingTestimonial) {
          const { error } = await supabase
            .from("testimonials")
            .update({
              name: testimonialForm.name,
              text: testimonialForm.text,
              rating: testimonialForm.rating,
              photo: testimonialForm.photo || null,
              profession: testimonialForm.profession || null,
            })
            .eq("id", editingTestimonial.id);

          if (error) throw error;

          toast({
            title: "Sucesso",
            description: "Depoimento atualizado com sucesso",
          });
        } else {
          const { error } = await supabase
            .from("testimonials")
            .insert({
              checkout_id: checkoutId,
              user_id: user.id,
              name: testimonialForm.name,
              text: testimonialForm.text,
              rating: testimonialForm.rating,
              photo: testimonialForm.photo || null,
              profession: testimonialForm.profession || null,
              display_order: testimonials.length,
            });

          if (error) throw error;

          toast({
            title: "Sucesso",
            description: "Depoimento criado com sucesso",
          });
        }

        loadTestimonials();
      } else {
        // Se não há checkoutId ainda (criando novo), adiciona ao estado local
        const newTestimonial = {
          id: `temp-${Date.now()}`,
          name: testimonialForm.name,
          text: testimonialForm.text,
          rating: testimonialForm.rating,
          photo: testimonialForm.photo || null,
          profession: testimonialForm.profession || null,
          display_order: testimonials.length,
          active: true,
        };

        if (editingTestimonial) {
          setTestimonials(prev => 
            prev.map(t => t.id === editingTestimonial.id ? { ...newTestimonial, id: editingTestimonial.id } : t)
          );
        } else {
          setTestimonials(prev => [...prev, newTestimonial]);
        }

        toast({
          title: "Sucesso",
          description: `Depoimento ${editingTestimonial ? 'atualizado' : 'adicionado'}. Será salvo quando criar o checkout.`,
        });
      }

      setShowTestimonialDialog(false);
      setTestimonialForm({ name: "", text: "", rating: 5, photo: "", profession: "" });
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDeleteTestimonial = async (testimonialId: string) => {
    if (!confirm("Tem certeza que deseja excluir este depoimento?")) return;

    // Se é um depoimento temporário, remove do estado local
    if (testimonialId.toString().startsWith('temp-')) {
      setTestimonials(prev => prev.filter(t => t.id !== testimonialId));
      toast({
        title: "Sucesso",
        description: "Depoimento removido",
      });
      return;
    }

    // Se é um depoimento já salvo, deleta do banco
    try {
      const { error } = await supabase
        .from("testimonials")
        .delete()
        .eq("id", testimonialId);

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Depoimento excluído com sucesso",
      });

      loadTestimonials();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleToggleTestimonialActive = async (testimonialId: string, currentActive: boolean) => {
    try {
      const { error } = await supabase
        .from("testimonials")
        .update({ active: !currentActive })
        .eq("id", testimonialId);

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: `Depoimento ${!currentActive ? 'ativado' : 'desativado'} com sucesso`,
      });

      loadTestimonials();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  // Funções para gerenciar notificações de compra
  const loadPurchaseNotifications = async () => {
    if (!checkoutId) return;
    
    try {
      const { data, error } = await supabase
        .from("purchase_notifications")
        .select("*")
        .eq("checkout_id", checkoutId)
        .order("created_at", { ascending: true });

      if (error) throw error;
      if (data) setPurchaseNotifications(data);
    } catch (error: any) {
      console.error("Erro ao carregar notificações:", error);
    }
  };

  const handleAddNotification = () => {
    setEditingNotification(null);
    setNotificationForm({
      customerName: "",
      notificationText: ""
    });
    setShowNotificationDialog(true);
  };

  const handleEditNotification = (notification: any) => {
    setEditingNotification(notification);
    setNotificationForm({
      customerName: notification.customer_name,
      notificationText: notification.notification_text
    });
    setShowNotificationDialog(true);
  };

  const handleSaveNotification = async () => {
    if (!user?.id || !notificationForm.customerName || !notificationForm.notificationText) {
      toast({
        title: "Erro",
        description: "Preencha nome e texto da notificação",
        variant: "destructive",
      });
      return;
    }

    try {
      // Se estamos editando um checkout existente, salva direto no banco
      if (checkoutId) {
        if (editingNotification) {
          const { error } = await supabase
            .from("purchase_notifications")
            .update({
              customer_name: notificationForm.customerName,
              notification_text: notificationForm.notificationText,
              display_duration_seconds: parseInt(notificationGlobalSettings.displayDuration),
              interval_seconds: parseInt(notificationGlobalSettings.intervalSeconds),
            })
            .eq("id", editingNotification.id);

          if (error) throw error;

          toast({
            title: "Sucesso",
            description: "Notificação atualizada com sucesso",
          });
        } else {
          const { error } = await supabase
            .from("purchase_notifications")
            .insert({
              checkout_id: checkoutId,
              user_id: user.id,
              customer_name: notificationForm.customerName,
              notification_text: notificationForm.notificationText,
              display_duration_seconds: parseInt(notificationGlobalSettings.displayDuration),
              interval_seconds: parseInt(notificationGlobalSettings.intervalSeconds),
            });

          if (error) throw error;

          toast({
            title: "Sucesso",
            description: "Notificação criada com sucesso",
          });
        }

        loadPurchaseNotifications();
      } else {
        // Se não há checkoutId ainda (criando novo), adiciona ao estado local
        const newNotification = {
          id: `temp-${Date.now()}`,
          customer_name: notificationForm.customerName,
          notification_text: notificationForm.notificationText,
          display_duration_seconds: parseInt(notificationGlobalSettings.displayDuration),
          interval_seconds: parseInt(notificationGlobalSettings.intervalSeconds),
          active: true,
        };

        if (editingNotification) {
          setPurchaseNotifications(prev => 
            prev.map(n => n.id === editingNotification.id ? { ...newNotification, id: editingNotification.id } : n)
          );
        } else {
          setPurchaseNotifications(prev => [...prev, newNotification]);
        }

        toast({
          title: "Sucesso",
          description: `Notificação ${editingNotification ? 'atualizada' : 'adicionada'}. Será salva quando criar o checkout.`,
        });
      }

      setShowNotificationDialog(false);
      setNotificationForm({
        customerName: "",
        notificationText: ""
      });
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDeleteNotification = async (notificationId: string) => {
    if (!confirm("Tem certeza que deseja excluir esta notificação?")) return;

    // Se é uma notificação temporária, remove do estado local
    if (notificationId.toString().startsWith('temp-')) {
      setPurchaseNotifications(prev => prev.filter(n => n.id !== notificationId));
      toast({
        title: "Sucesso",
        description: "Notificação removida",
      });
      return;
    }

    // Se é uma notificação já salva, deleta do banco
    try {
      const { error } = await supabase
        .from("purchase_notifications")
        .delete()
        .eq("id", notificationId);

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "Notificação excluída com sucesso",
      });

      loadPurchaseNotifications();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  // Funções para importar depoimentos
  const handleOpenImportTestimonialsDialog = () => {
    setImportSourceCheckoutId("");
    setSourceTestimonials([]);
    setSelectedTestimonialIds([]);
    setShowImportTestimonialsDialog(true);
  };

  const loadSourceTestimonials = async (sourceCheckoutId: string) => {
    if (!sourceCheckoutId) {
      setSourceTestimonials([]);
      return;
    }

    try {
      const { data, error } = await supabase
        .from("testimonials")
        .select("*")
        .eq("checkout_id", sourceCheckoutId)
        .order("display_order");

      if (error) throw error;
      setSourceTestimonials(data || []);
      setSelectedTestimonialIds([]);
    } catch (error: any) {
      console.error("Erro ao carregar depoimentos:", error);
    }
  };

  const handleImportTestimonials = async () => {
    if (!user?.id || selectedTestimonialIds.length === 0) {
      toast({
        title: "Erro",
        description: "Selecione pelo menos um depoimento para importar",
        variant: "destructive",
      });
      return;
    }

    setLoadingImport(true);

    try {
      const selectedTestimonialsData = sourceTestimonials.filter(t => selectedTestimonialIds.includes(t.id));
      
      if (checkoutId) {
        // Se já existe checkout, salva direto no banco
        const newTestimonials = selectedTestimonialsData.map((t, index) => ({
          checkout_id: checkoutId,
          user_id: user.id,
          name: t.name,
          text: t.text,
          rating: t.rating,
          photo: t.photo,
          profession: t.profession,
          display_order: testimonials.length + index,
          active: true,
        }));

        const { error } = await supabase.from("testimonials").insert(newTestimonials);

        if (error) throw error;

        loadTestimonials();
      } else {
        // Se não há checkoutId (criando novo), adiciona ao estado local como temporários
        const tempTestimonials = selectedTestimonialsData.map((t, index) => ({
          id: `temp-${Date.now()}-${index}`,
          name: t.name,
          text: t.text,
          rating: t.rating,
          photo: t.photo,
          profession: t.profession,
          display_order: testimonials.length + index,
          active: true,
        }));

        setTestimonials(prev => [...prev, ...tempTestimonials]);
      }

      toast({
        title: "Sucesso",
        description: `${selectedTestimonialIds.length} depoimento(s) importado(s) com sucesso`,
      });

      setShowImportTestimonialsDialog(false);
    } catch (error: any) {
      toast({
        title: "Erro ao importar",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoadingImport(false);
    }
  };

  // Funções para importar notificações
  const handleOpenImportNotificationsDialog = () => {
    setImportSourceCheckoutId("");
    setSourceNotifications([]);
    setSelectedNotificationIds([]);
    setShowImportNotificationsDialog(true);
  };

  const loadSourceNotifications = async (sourceCheckoutId: string) => {
    if (!sourceCheckoutId) {
      setSourceNotifications([]);
      return;
    }

    try {
      const { data, error } = await supabase
        .from("purchase_notifications")
        .select("*")
        .eq("checkout_id", sourceCheckoutId)
        .order("created_at");

      if (error) throw error;
      setSourceNotifications(data || []);
      setSelectedNotificationIds([]);
    } catch (error: any) {
      console.error("Erro ao carregar notificações:", error);
    }
  };

  const handleImportNotifications = async () => {
    if (!user?.id || selectedNotificationIds.length === 0) {
      toast({
        title: "Erro",
        description: "Selecione pelo menos uma notificação para importar",
        variant: "destructive",
      });
      return;
    }

    setLoadingImport(true);

    try {
      const selectedNotificationsData = sourceNotifications.filter(n => selectedNotificationIds.includes(n.id));
      
      if (checkoutId) {
        // Se já existe checkout, salva direto no banco
        const newNotifications = selectedNotificationsData.map(n => ({
          checkout_id: checkoutId,
          user_id: user.id,
          customer_name: n.customer_name,
          notification_text: n.notification_text,
          display_duration_seconds: parseInt(notificationGlobalSettings.displayDuration),
          interval_seconds: parseInt(notificationGlobalSettings.intervalSeconds),
          active: true,
        }));

        const { error } = await supabase.from("purchase_notifications").insert(newNotifications);

        if (error) throw error;

        loadPurchaseNotifications();
      } else {
        // Se não há checkoutId (criando novo), adiciona ao estado local como temporários
        const tempNotifications = selectedNotificationsData.map((n, index) => ({
          id: `temp-${Date.now()}-${index}`,
          customer_name: n.customer_name,
          notification_text: n.notification_text,
          display_duration_seconds: parseInt(notificationGlobalSettings.displayDuration),
          interval_seconds: parseInt(notificationGlobalSettings.intervalSeconds),
          active: true,
        }));

        setPurchaseNotifications(prev => [...prev, ...tempNotifications]);
      }

      toast({
        title: "Sucesso",
        description: `${selectedNotificationIds.length} notificação(ões) importada(s) com sucesso`,
      });

      setShowImportNotificationsDialog(false);
    } catch (error: any) {
      toast({
        title: "Erro ao importar",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoadingImport(false);
    }
  };

  const handleToggleNotificationActive = async (notificationId: string, currentActive: boolean) => {
    // Se é uma notificação temporária, atualiza o estado local
    if (notificationId.toString().startsWith('temp-')) {
      setPurchaseNotifications(prev => 
        prev.map(n => n.id === notificationId ? { ...n, active: !currentActive } : n)
      );
      toast({
        title: "Sucesso",
        description: `Notificação ${!currentActive ? 'ativada' : 'desativada'}`,
      });
      return;
    }

    // Se é uma notificação já salva, atualiza no banco
    try {
      const { error } = await supabase
        .from("purchase_notifications")
        .update({ active: !currentActive })
        .eq("id", notificationId);

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: `Notificação ${!currentActive ? 'ativada' : 'desativada'} com sucesso`,
      });

      loadPurchaseNotifications();
    } catch (error: any) {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name || !formData.price) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha nome e preço",
        variant: "destructive",
      });
      return;
    }

    // Em modo internacional, métodos locais não são exigidos — só Stripe
    if (formData.isInternational) {
      if (!formData.stripePrice || parseFloat(formData.stripePrice) <= 0) {
        toast({
          title: "Preço internacional obrigatório",
          description: `Defina o preço em ${formData.stripeCurrency} para o checkout internacional.`,
          variant: "destructive",
        });
        return;
      }
    } else if (!paymentMethods.express && !paymentMethods.reference && !formData.autoPaymentEnabled) {
      toast({
        title: "Método de pagamento obrigatório",
        description: "Selecione pelo menos um método de pagamento (Express, Referência ou Automático via API)",
        variant: "destructive",
      });
      return;
    }

    if (formData.autoPaymentEnabled && !formData.useEmpirePay && !formData.paymentGateway) {
      toast({
        title: "Gateway obrigatório",
        description: "Selecione 'Processar com Empire' ou um gateway primário para pagamento automático",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);

    try {
      const slug = formData.urlSlug || generateSlug(formData.name);
      
      // Check for existing slug only if not in edit mode or slug has changed
      if (!isEditMode || formData.urlSlug !== slug) {
        const { data: existingCheckout } = await supabase
          .from("checkouts")
          .select("id")
          .eq("url_slug", slug)
          .neq("id", checkoutId || "")
          .maybeSingle();

        if (existingCheckout) {
          toast({
            title: "Erro",
            description: "Já existe um checkout com este slug. Por favor, escolha outro.",
            variant: "destructive",
          });
          setLoading(false);
          return;
        }
      }

      const checkoutPayload = {
        name: formData.name,
        price: parseFloat(formData.price),
        whatsapp: formData.whatsapp,
        payment_entity: formData.paymentEntity,
        payment_reference: formData.paymentReference,
        button_text: formData.buttonText,
        cronometro_segundos: parseInt(formData.timerSeconds) * 60,
        delay_botao_ms: parseFloat(formData.buttonDelayMs) === 0 ? 0 : parseInt(formData.buttonDelayMs) * 60000,
        banner_url: formData.bannerUrl || null,
        product_image_url: formData.productImageUrl || null,
        logo_url: formData.logoUrl || null,
        color_primary: formData.colorHighlight,
        color_secondary: formData.colorButton,
        color_background: formData.colorBackground,
        color_text: formData.colorText,
        color_highlight: formData.colorHighlight,
        color_button: formData.colorButton,
        url_slug: slug,
        product_type: formData.productType,
        delivery_link: formData.deliveryLink || null,
        payment_method: paymentMethods.express && paymentMethods.reference ? 'both' : paymentMethods.express ? 'express' : paymentMethods.reference ? 'reference' : 'none',
        payment_gateway: formData.paymentGateway || null,
        fallback_gateway: formData.fallbackGateway || null,
        security_badge_active: securityBadge.active,
        security_badge_text: securityBadge.text,
        security_badge_color: securityBadge.color,
        security_badge_icon: securityBadge.icon,
        autocheckout_enabled: formData.autocheckoutEnabled,
        auto_payment_enabled: formData.autoPaymentEnabled,
        use_empire_pay: formData.useEmpirePay,
        stripe_enabled: formData.isInternational ? true : formData.stripeEnabled,
        stripe_price: formData.stripePrice ? parseFloat(formData.stripePrice) : null,
        stripe_currency: formData.stripeCurrency || 'USD',
        stripe_account_id: formData.stripeAccountId || null,
        is_international: formData.isInternational,
        urgency_active: urgency.active,
        urgency_minutes: urgency.minutes,
        urgency_message: urgency.message,
        show_email_field: formData.showEmailField,
        show_phone_field: formData.showPhoneField,
        accepted_file_types: formData.acceptedFileTypes,
        checkout_theme: formData.isInternational ? 'checkout_2' : formData.checkoutTheme,
        checkout_language: formData.isInternational ? (formData.language || 'pt') : 'pt',
        auto_currency_conversion: formData.isInternational ? formData.autoCurrencyConversion : false
      };

      let checkoutData;
      
      if (isEditMode && checkoutId) {
        const { data, error: updateError } = await supabase
          .from("checkouts")
          .update(checkoutPayload)
          .eq("id", checkoutId)
          .eq("user_id", user?.id)
          .select()
          .single();

        if (updateError) throw updateError;
        checkoutData = data;

        toast({
          title: "Sucesso!",
          description: "Checkout atualizado com sucesso",
        });
      } else {
        const { data, error: insertError } = await supabase
          .from("checkouts")
          .insert({
            ...checkoutPayload,
            user_id: user?.id,
          })
          .select()
          .single();

        if (insertError) throw insertError;
        checkoutData = data;

        // Salvar depoimentos temporários se houver
        const tempTestimonials = testimonials.filter(t => t.id.toString().startsWith('temp-'));
        if (tempTestimonials.length > 0) {
          const testimonialsToInsert = tempTestimonials.map(t => ({
            checkout_id: checkoutData.id,
            user_id: user?.id,
            name: t.name,
            text: t.text,
            rating: t.rating,
            photo: t.photo,
            profession: t.profession,
            display_order: t.display_order,
            active: t.active,
          }));

          const { error: testimonialsError } = await supabase
            .from("testimonials")
            .insert(testimonialsToInsert);

          if (testimonialsError) {
            console.error("Erro ao salvar depoimentos:", testimonialsError);
          }
        }

        // Salvar notificações temporárias se houver
        const tempNotifications = purchaseNotifications.filter(n => n.id.toString().startsWith('temp-'));
        if (tempNotifications.length > 0) {
          const notificationsToInsert = tempNotifications.map(n => ({
            checkout_id: checkoutData.id,
            user_id: user?.id,
            customer_name: n.customer_name,
            notification_text: n.notification_text,
            display_duration_seconds: n.display_duration_seconds,
            interval_seconds: n.interval_seconds,
            active: n.active,
          }));

          const { error: notificationsError } = await supabase
            .from("purchase_notifications")
            .insert(notificationsToInsert);

          if (notificationsError) {
            console.error("Erro ao salvar notificações:", notificationsError);
          }
        }

        toast({
          title: "Sucesso!",
          description: "Checkout criado com sucesso",
        });
      }

      // Salvar rotação de contas
      if (accountRotation.active && rotationAccounts.length >= 2) {
        if (rotationId) {
          await supabase
            .from("checkout_account_rotation")
            .update({
              active: accountRotation.active,
              trigger_status: accountRotation.triggerStatus,
              trigger_count: accountRotation.triggerCount,
            })
            .eq("id", rotationId);

          await supabase
            .from("checkout_rotation_accounts")
            .delete()
            .eq("rotation_id", rotationId);

          await supabase
            .from("checkout_rotation_accounts")
            .insert(rotationAccounts.map((gcId, idx) => ({
              rotation_id: rotationId,
              gateway_config_id: gcId,
              priority: idx,
            })));
        } else {
          const { data: newRotation } = await supabase
            .from("checkout_account_rotation")
            .insert({
              checkout_id: checkoutData.id,
              active: accountRotation.active,
              trigger_status: accountRotation.triggerStatus,
              trigger_count: accountRotation.triggerCount,
            })
            .select()
            .single();

          if (newRotation) {
            await supabase
              .from("checkout_rotation_accounts")
              .insert(rotationAccounts.map((gcId, idx) => ({
                rotation_id: newRotation.id,
                gateway_config_id: gcId,
                priority: idx,
              })));
          }
        }
      } else if (rotationId && !accountRotation.active) {
        await supabase
          .from("checkout_account_rotation")
          .update({ active: false })
          .eq("id", rotationId);
      }

      const checkoutUrl = `${window.location.origin}/checkout/${checkoutData.url_slug}`;
      window.open(checkoutUrl, '_blank');
      navigate("/dashboard");
    } catch (error: any) {
      toast({
        title: "Erro ao criar checkout",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageTransition className="space-y-8 max-w-5xl mx-auto">
      {/* Type selection dialog (novo checkout sem ?type=) */}
      <Dialog
        open={typeDialogOpen}
        onOpenChange={(open) => {
          if (!open && typeDialogOpen) {
            navigate("/dashboard");
          }
        }}
      >
        <DialogContent
          className="sm:max-w-md"
          onPointerDownOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="text-empire-gold">Que tipo de checkout deseja criar?</DialogTitle>
            <DialogDescription>
              Escolha o destino do seu checkout. Isto define a moeda e os métodos de pagamento disponíveis.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setFormData(prev => ({ ...prev, isInternational: false }));
                setSearchParams({});
                setTypeDialogOpen(false);
              }}
              className="group flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card p-5 text-center transition-all hover:border-empire-gold hover:bg-accent/30"
            >
              <span className="text-4xl">🇦🇴</span>
              <span className="font-semibold text-foreground">Nacional</span>
              <span className="text-xs text-muted-foreground">
                Pagamentos em Kz (Multicaixa Express, Referência)
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFormData(prev => ({
                  ...prev,
                  isInternational: true,
                  checkoutTheme: 'checkout_2',
                  stripeEnabled: true,
                  stripeCurrency: prev.stripeCurrency || 'USD',
                }));
                setSearchParams({ type: 'international' });
                setTypeDialogOpen(false);
              }}
              className="group flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card p-5 text-center transition-all hover:border-indigo-500 hover:bg-indigo-500/10"
            >
              <span className="text-4xl">🌍</span>
              <span className="font-semibold text-foreground">Internacional</span>
              <span className="text-xs text-muted-foreground">
                Pagamentos em USD ou EUR via Stripe
              </span>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="flex items-center gap-4">
        <Button type="button" variant="outline" onClick={() => navigate("/dashboard")}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Voltar
        </Button>
        <div>
          <h1 className="text-3xl font-bold text-empire-gold flex items-center gap-3">
            <Crown className="w-8 h-8" />
            {isEditMode ? "Editar Checkout" : "Criar Checkout"}
          </h1>
          <p className="text-muted-foreground">
            {isEditMode ? "Atualize as configurações do seu checkout" : "Configure seu checkout personalizado"}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Tabs defaultValue="geral" className="w-full">
          <TabsList className="grid w-full grid-cols-5 mb-6">
            <TabsTrigger value="geral">Geral</TabsTrigger>
            <TabsTrigger value="pagamento">Pagamento</TabsTrigger>
            <TabsTrigger value="ofertas">Ofertas</TabsTrigger>
            <TabsTrigger value="arquivos">Arquivos</TabsTrigger>
            <TabsTrigger value="checkout">Checkout</TabsTrigger>
          </TabsList>

          {/* ABA GERAL */}
          <TabsContent value="geral">
            <Card className="empire-card">
              <CardHeader>
                <CardTitle className="text-empire-gold">Informações do Produto</CardTitle>
                <CardDescription>Dados básicos do seu produto</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="name">Nome do Produto *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    required
                  />
                </div>

                <div>
                  <Label htmlFor="description">Descrição</Label>
                  <Textarea
                    id="description"
                    placeholder="Descreva seu produto..."
                    rows={3}
                  />
                </div>

                {!formData.isInternational && (
                  <div>
                    <Label htmlFor="price">Preço (Kz) *</Label>
                    <Input
                      id="price"
                      type="number"
                      value={formData.price}
                      onChange={(e) => setFormData({...formData, price: e.target.value})}
                      placeholder="5000"
                      required
                    />
                  </div>
                )}

                {formData.isInternational && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <Label htmlFor="intlPriceGeral">Preço internacional *</Label>
                        <Input
                          id="intlPriceGeral"
                          type="number"
                          step="0.01"
                          min="0"
                          value={formData.stripePrice}
                          onChange={(e) => setFormData({ ...formData, stripePrice: e.target.value, price: e.target.value })}
                          placeholder="49.90"
                          required
                        />
                      </div>
                      <div>
                        <Label>Moeda padrão</Label>
                        <Select
                          value={formData.stripeCurrency || 'USD'}
                          onValueChange={(v) => setFormData({ ...formData, stripeCurrency: v })}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="USD">USD — Dólar</SelectItem>
                            <SelectItem value="EUR">EUR — Euro</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 p-3 rounded-lg border border-border bg-card/50">
                      <Switch
                        id="autoCurrencyConversion"
                        checked={formData.autoCurrencyConversion}
                        onCheckedChange={(checked) => setFormData({ ...formData, autoCurrencyConversion: checked })}
                        className="mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <Label htmlFor="autoCurrencyConversion" className="cursor-pointer">
                          🌐 Conversão automática de moeda
                        </Label>
                        <p className="text-xs text-muted-foreground mt-1">
                          Detecta a localização do cliente e exibe o preço convertido para a moeda local automaticamente. O cobrança final continua na moeda padrão definida acima.
                        </p>
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="checkoutLanguage">Idioma do checkout</Label>
                      <Select
                        value={formData.language || 'pt'}
                        onValueChange={(v) => setFormData(prev => ({ ...prev, language: v }))}
                      >
                        <SelectTrigger id="checkoutLanguage"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pt">🇵🇹 Português</SelectItem>
                          <SelectItem value="en">🇬🇧 English</SelectItem>
                          <SelectItem value="es">🇪🇸 Español</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}

                <div>
                  <Label htmlFor="productType">Tipo de Entregável</Label>
                  <Select value={formData.productType} onValueChange={(value) => setFormData({...formData, productType: value})}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="link">Link de App / Software</SelectItem>
                      <SelectItem value="whatsapp">Redirecionamento para WhatsApp</SelectItem>
                      <SelectItem value="ebook">Ebook</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formData.productType === 'link' && (
                  <div>
                    <Label htmlFor="deliveryLink">Link de Entrega *</Label>
                    <Input
                      id="deliveryLink"
                      value={formData.deliveryLink}
                      onChange={(e) => setFormData({...formData, deliveryLink: e.target.value})}
                      placeholder="https://seu-produto.com"
                      required
                    />
                  </div>
                )}

                {formData.productType === 'whatsapp' && (
                  <div>
                    <Label htmlFor="whatsappRedirect">Número de WhatsApp para Redirecionamento *</Label>
                    <Input
                      id="whatsappRedirect"
                      value={formData.whatsapp}
                      onChange={(e) => setFormData({...formData, whatsapp: e.target.value})}
                      placeholder="Ex: 244923456789"
                      required
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      O cliente será redirecionado para este WhatsApp após aprovação do pagamento
                    </p>
                  </div>
                )}

                {formData.productType === 'ebook' && (
                  <div className="space-y-2">
                    <Label>Arquivo Ebook (PDF) *</Label>
                    {formData.deliveryLink ? (
                      <div className="flex items-center gap-2 p-3 bg-muted rounded-lg border border-border">
                        <span className="text-sm flex-1 truncate">{formData.deliveryLink.split('/').pop()}</span>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => setFormData({...formData, deliveryLink: ""})}
                        >
                          Remover
                        </Button>
                      </div>
                    ) : (
                      <div>
                        <Input
                          type="file"
                          accept=".pdf"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleFileUpload(file, 'ebook');
                          }}
                          disabled={uploadingEbook}
                          className="cursor-pointer"
                        />
                        {uploadingEbook && (
                          <p className="text-sm text-muted-foreground mt-2">
                            Carregando ebook...
                          </p>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground">
                      Tamanho máximo: 20MB. Este arquivo será entregue automaticamente após aprovação do pagamento.
                    </p>
                  </div>
                )}

                <div>
                  <Label htmlFor="urlSlug">URL Personalizada (opcional)</Label>
                  <div className="flex gap-2 items-center">
                    <span className="text-sm text-muted-foreground whitespace-nowrap">
                      /checkout/
                    </span>
                    <Input
                      id="urlSlug"
                      value={formData.urlSlug}
                      onChange={(e) => setFormData({...formData, urlSlug: e.target.value})}
                      placeholder={generateSlug(formData.name) || "meu-produto"}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Deixe vazio para gerar automaticamente
                  </p>
                </div>

                {/* AutoCheckout */}
                <div className="border border-border rounded-lg p-4 mt-6">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Zap className="w-5 h-5 text-empire-gold" />
                      <Label htmlFor="autocheckout" className="text-base font-semibold">AutoCheckout</Label>
                    </div>
                    <Switch
                      id="autocheckout"
                      checked={formData.autocheckoutEnabled || false}
                      onCheckedChange={(checked) => setFormData({...formData, autocheckoutEnabled: checked})}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground mb-3">
                    Quando ativo, gera um link especial onde o cliente vai direto para a tela de pagamento sem preencher dados.
                  </p>
                  
                  {formData.autocheckoutEnabled && (
                    <div className="space-y-2 animate-in slide-in-from-top">
                      <Label className="text-xs text-muted-foreground">Link AutoCheckout:</Label>
                      <div className="flex gap-2">
                        <Input
                          readOnly
                          value={`${window.location.origin}/checkout/${formData.urlSlug || checkoutId || 'seu-produto'}?auto=true`}
                          className="bg-muted text-sm"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => {
                            const link = `${window.location.origin}/checkout/${formData.urlSlug || checkoutId || 'seu-produto'}?auto=true`;
                            navigator.clipboard.writeText(link);
                            toast({
                              title: "Link copiado!",
                              description: "O link AutoCheckout foi copiado para a área de transferência",
                            });
                          }}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>



              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA PAGAMENTO */}
          <TabsContent value="pagamento">
            <Card className="empire-card">
              <CardHeader>
                <CardTitle className="text-empire-gold">
                  {formData.isInternational ? 'Pagamento Internacional (Stripe)' : 'Métodos de Pagamento'}
                </CardTitle>
                <CardDescription>
                  {formData.isInternational
                    ? 'Configure o pagamento via cartão internacional. Métodos locais (Multicaixa, Referência, Kz) ficam ocultos neste checkout.'
                    : 'Selecione e configure o método de pagamento'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {formData.isInternational && (
                  <div className="rounded-lg border border-indigo-500/30 bg-gradient-to-br from-indigo-950/30 to-purple-950/30 p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      <img src={stripeIcon} alt="Stripe" className="w-8 h-8 rounded shrink-0" />
                      <div className="flex-1 min-w-0">
                        <Label className="text-base font-semibold">Pagamento Internacional (Stripe)</Label>
                        <p className="text-xs text-muted-foreground mt-1">
                          Aceita Visa, Mastercard, Apple Pay e Google Pay em USD/EUR. Independente do pagamento local em Kz.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <p className="col-span-3 text-xs text-muted-foreground">
                        💡 O preço e a moeda são definidos na aba <strong>Geral</strong>.
                      </p>
                      {stripeAccounts.filter(a => a.active).length === 0 ? (
                        <p className="col-span-3 text-xs text-amber-400">
                          ⚠️ Configure as suas chaves Stripe em <button type="button" onClick={() => navigate('/dashboard/integracoes')} className="underline font-semibold">Integrações → Stripe</button> antes de ativar.
                        </p>
                      ) : (
                        <p className="col-span-3 text-xs text-emerald-400">
                          ✅ Conta Stripe configurada e pronta a receber pagamentos.
                        </p>
                      )}
                      {stripeAccounts.length > 0 && (() => {
                        const activeAccounts = stripeAccounts.filter(a => a.active);
                        const defaultAcc = activeAccounts.find(a => a.is_default) || activeAccounts[0];
                        const selectedAcc = formData.stripeAccountId
                          ? activeAccounts.find(a => a.id === formData.stripeAccountId)
                          : defaultAcc;
                        const hasOthers = activeAccounts.length > 1;
                        const isUsingDefault = !formData.stripeAccountId;
                        return (
                          <div className="col-span-3">
                            <Label className="text-xs">Conta Stripe</Label>
                            <div className="mt-1 flex items-center gap-2 flex-wrap">
                              <div className="flex-1 min-w-[200px] flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm">
                                <span className="truncate max-w-[260px]">
                                  {selectedAcc
                                    ? `${selectedAcc.label || `Conta ${selectedAcc.id.slice(0, 6)}`} · ${selectedAcc.default_currency}${selectedAcc.secret_key?.startsWith("sk_test_") ? " · Teste" : ""}`
                                    : "Sem conta configurada"}
                                </span>
                                {isUsingDefault && selectedAcc && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/15 text-primary font-medium">PADRÃO</span>
                                )}
                              </div>
                              {hasOthers && (
                                <>
                                  {!showOtherStripeAccounts ? (
                                    <Button type="button" variant="outline" size="sm" onClick={() => setShowOtherStripeAccounts(true)}>
                                      Mostrar outras contas
                                    </Button>
                                  ) : (
                                    <Button type="button" variant="ghost" size="sm" onClick={() => { setShowOtherStripeAccounts(false); setFormData(prev => ({ ...prev, stripeAccountId: "" })); }}>
                                      Usar padrão
                                    </Button>
                                  )}
                                </>
                              )}
                            </div>
                            {hasOthers && showOtherStripeAccounts && (
                              <Select
                                value={formData.stripeAccountId || "__default__"}
                                onValueChange={(v) => setFormData(prev => ({ ...prev, stripeAccountId: v === "__default__" ? "" : v }))}
                              >
                                <SelectTrigger className="mt-2"><SelectValue placeholder="Escolher conta" /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="__default__">
                                    Conta padrão{defaultAcc ? ` (${defaultAcc.label || defaultAcc.id.slice(0, 6)})` : ""}
                                  </SelectItem>
                                  {activeAccounts.map(a => (
                                    <SelectItem key={a.id} value={a.id}>
                                      {a.label || `Conta ${a.id.slice(0, 6)}`} · {a.default_currency}
                                      {a.secret_key?.startsWith("sk_test_") ? " · Teste" : ""}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                            <p className="text-xs text-muted-foreground mt-1">
                              Por defeito é usada a conta padrão{hasOthers ? "; podes escolher outra para este checkout." : "."}
                            </p>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}

                {!formData.isInternational && (<>
                {/* Método Express */}
                <div className="space-y-4">
                  <div 
                    className={`flex items-center justify-between p-4 rounded-lg border bg-card hover:border-empire-gold/60 hover:bg-empire-gold/10 transition-all duration-300 cursor-pointer ${paymentMethods.express ? 'border-empire-gold bg-empire-gold/10' : 'border-border'}`}
                  >
                    <div 
                      className="flex items-center gap-3 flex-1"
                      onClick={() => {
                        setPaymentMethods(prev => ({ ...prev, express: !prev.express }));
                        if (!paymentMethods.express) {
                          setFormData(prev => ({ ...prev, paymentMethod: 'express' }));
                        }
                      }}
                    >
                      <div className="w-12 h-12 rounded-lg overflow-hidden flex items-center justify-center">
                        <img src={expressPaymentImg} alt="Express" className="w-full h-full object-cover" />
                      </div>
                      <div>
                        <h3 className={`font-semibold ${paymentMethods.express ? 'text-foreground' : 'text-muted-foreground'}`}>Express</h3>
                        <p className="text-sm text-muted-foreground">Pagamento rápido via transferência</p>
                      </div>
                    </div>
                    <Switch
                      checked={paymentMethods.express}
                      onCheckedChange={(checked) => {
                        setPaymentMethods(prev => ({ ...prev, express: checked }));
                        if (checked) {
                          setFormData(prev => ({ ...prev, paymentMethod: 'express' }));
                        }
                      }}
                    />
                  </div>

                  {paymentMethods.express && (
                    <div className="ml-4 pl-4 border-l-2 border-primary/20 space-y-4 animate-in slide-in-from-left">
                      <div>
                        <Label htmlFor="whatsapp">Número Express para Pagamento *</Label>
                        <Input
                          id="whatsapp"
                          value={formData.whatsapp}
                          onChange={(e) => {
                            const value = e.target.value.replace(/\D/g, ''); // Only digits
                            if (value.length <= 9) {
                              // Only allow if empty, starts with 9, or user is typing first digit
                              if (value === '' || value.startsWith('9')) {
                                setFormData({...formData, whatsapp: value});
                              } else if (value.length === 1 && value !== '9') {
                                // If first digit is not 9, don't update
                                return;
                              }
                            }
                          }}
                          placeholder="900000000"
                          maxLength={9}
                          required
                        />
                        <p className="text-xs text-muted-foreground mt-1">
                          Número que aparecerá no checkout para o cliente efetuar o pagamento (9 dígitos, começar com 9)
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Método Referência */}
                <div className="space-y-4">
                  <div 
                    className={`flex items-center justify-between p-4 rounded-lg border bg-card hover:border-empire-gold/60 hover:bg-empire-gold/10 transition-all duration-300 cursor-pointer ${paymentMethods.reference ? 'border-empire-gold bg-empire-gold/10' : 'border-border'}`}
                  >
                    <div 
                      className="flex items-center gap-3 flex-1"
                      onClick={() => {
                        setPaymentMethods(prev => ({ ...prev, reference: !prev.reference }));
                        if (!paymentMethods.reference) {
                          setFormData(prev => ({ ...prev, paymentMethod: 'reference' }));
                        }
                      }}
                    >
                      <div className="w-12 h-12 rounded-lg overflow-hidden flex items-center justify-center">
                        <img src={referencePaymentImg} alt="Referência" className="w-full h-full object-cover" />
                      </div>
                      <div>
                        <h3 className={`font-semibold ${paymentMethods.reference ? 'text-foreground' : 'text-muted-foreground'}`}>Referência</h3>
                        <p className="text-sm text-muted-foreground">Gerar código de referência</p>
                      </div>
                    </div>
                    <Switch
                      checked={paymentMethods.reference}
                      onCheckedChange={(checked) => {
                        setPaymentMethods(prev => ({ ...prev, reference: checked }));
                        if (checked) {
                          setFormData(prev => ({ ...prev, paymentMethod: 'reference' }));
                        }
                      }}
                    />
                  </div>

                  {paymentMethods.reference && (
                    <div className="ml-4 pl-4 border-l-2 border-secondary/20 space-y-4 animate-in slide-in-from-left">
                      {configuredGateways.length > 0 ? (
                        <>
                          <div>
                            <Label htmlFor="paymentGatewaySelect" className="text-base font-semibold">Selecione o Gateway de Pagamento</Label>
                            <Select 
                              value={selectedPaymentGateway} 
                              onValueChange={(value) => {
                                setSelectedPaymentGateway(value);
                                setSelectedAccountId("");
                                // Get accounts for this gateway
                                const gatewayAccounts = configuredGateways.filter(g => g.gateway_id === value);
                                // Prefer default account, then auto-select if only one
                                const defaultAcc = gatewayAccounts.find(g => g.is_default);
                                const autoAcc = defaultAcc || (gatewayAccounts.length === 1 ? gatewayAccounts[0] : null);
                                if (autoAcc) {
                                  setSelectedAccountId(autoAcc.id);
                                  setFormData(prev => ({
                                    ...prev,
                                    paymentEntity: autoAcc.entity,
                                    paymentReference: autoAcc.reference
                                  }));
                                } else {
                                  // Clear entity/reference until account is selected
                                  setFormData(prev => ({
                                    ...prev,
                                    paymentEntity: "",
                                    paymentReference: ""
                                  }));
                                }
                              }}
                            >
                              <SelectTrigger className="mt-2 hover:border-empire-gold/60 hover:bg-empire-gold/10 transition-all duration-300 focus:border-empire-gold focus:ring-empire-gold/30">
                                <SelectValue placeholder="Selecione um gateway configurado" />
                              </SelectTrigger>
                              <SelectContent>
                                {/* Unique gateway IDs */}
                                {[...new Set(configuredGateways.map(g => g.gateway_id))].map((gatewayId) => {
                                  const gatewayInfo = {
                                    paypay: { name: "PayPay", logo: paypayLogo },
                                    ekwanza: { name: "É-kwanza", logo: ekwanzaLogo },
                                    clickpay: { name: "ClickPay", logo: clickpayLogo },
                                    unitelmoney: { name: "Unitel Money", logo: unitelMoneyLogo }
                                  }[gatewayId] || { name: gatewayId, logo: null };
                                  
                                  const accountCount = configuredGateways.filter(g => g.gateway_id === gatewayId).length;
                                  
                                  return (
                                    <SelectItem key={gatewayId} value={gatewayId}>
                                      <div className="flex items-center gap-3">
                                        {gatewayInfo.logo && (
                                          <img 
                                            src={gatewayInfo.logo} 
                                            alt={gatewayInfo.name} 
                                            className="w-6 h-6 object-contain rounded"
                                          />
                                        )}
                                        <span>{gatewayInfo.name}</span>
                                        <span className="text-muted-foreground text-xs ml-auto">
                                          {accountCount} {accountCount === 1 ? 'conta' : 'contas'}
                                        </span>
                                      </div>
                                    </SelectItem>
                                  );
                                })}
                              </SelectContent>
                            </Select>
                          </div>

                          {/* Account selector - only show when gateway has multiple accounts */}
                          {selectedPaymentGateway && (() => {
                            const gatewayAccounts = configuredGateways.filter(g => g.gateway_id === selectedPaymentGateway);
                            if (gatewayAccounts.length <= 1) return null;
                            return (
                              <div className="mt-3">
                                <Label className="text-base font-semibold">Selecione a Conta</Label>
                                <Select 
                                  value={selectedAccountId} 
                                  onValueChange={(accountId) => {
                                    setSelectedAccountId(accountId);
                                    const account = configuredGateways.find(g => g.id === accountId);
                                    if (account) {
                                      setFormData(prev => ({
                                        ...prev,
                                        paymentEntity: account.entity,
                                        paymentReference: account.reference
                                      }));
                                    }
                                  }}
                                >
                                  <SelectTrigger className="mt-2 hover:border-empire-gold/60 hover:bg-empire-gold/10 transition-all duration-300">
                                    <SelectValue placeholder="Selecione uma conta" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {gatewayAccounts.map((account) => (
                                      <SelectItem key={account.id} value={account.id}>
                                        <div className="flex items-center gap-3">
                                          <span>{account.account_name}</span>
                                          <span className="text-muted-foreground text-xs ml-auto">
                                            Ent: {account.entity}
                                          </span>
                                        </div>
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            );
                          })()}

                          {selectedPaymentGateway && selectedAccountId && (
                            <div className="mt-4">
                              {(() => {
                                const gatewayInfo = {
                                  paypay: { name: "PayPay", logo: paypayLogo },
                                  ekwanza: { name: "É-kwanza", logo: ekwanzaLogo },
                                  clickpay: { name: "ClickPay", logo: clickpayLogo },
                                  unitelmoney: { name: "Unitel Money", logo: unitelMoneyLogo }
                                }[selectedPaymentGateway] || { name: selectedPaymentGateway, logo: null };

                                const account = configuredGateways.find(g => g.id === selectedAccountId);
                                
                                return (
                                  <div className="rounded-xl overflow-hidden border border-empire-gold/30 bg-gradient-to-br from-empire-gold/10 to-empire-gold/5">
                                    <div className="flex items-center gap-3 px-4 py-3 bg-empire-gold/20 border-b border-empire-gold/30">
                                      {gatewayInfo.logo && (
                                        <img 
                                          src={gatewayInfo.logo} 
                                          alt={gatewayInfo.name} 
                                          className="w-8 h-8 object-contain rounded"
                                        />
                                      )}
                                      <div>
                                        <span className="font-semibold text-empire-gold">{gatewayInfo.name}</span>
                                        {account && <span className="text-xs text-muted-foreground ml-2">({account.account_name})</span>}
                                      </div>
                                      <Badge variant="outline" className="ml-auto border-green-500 text-green-500 text-xs">
                                        <Check className="h-3 w-3 mr-1" />
                                        Configurado
                                      </Badge>
                                    </div>
                                    <div className="grid grid-cols-2 divide-x divide-empire-gold/20">
                                      <div className="p-4 text-center">
                                        <Label className="text-muted-foreground text-xs uppercase tracking-wider">Entidade</Label>
                                        <p className="text-2xl font-bold text-empire-gold mt-1">{formData.paymentEntity}</p>
                                      </div>
                                      <div className="p-4 text-center">
                                        <Label className="text-muted-foreground text-xs uppercase tracking-wider">Referência</Label>
                                        <p className="text-2xl font-bold text-empire-gold mt-1">{formData.paymentReference}</p>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                          )}

                          {/* Troca Automática de Contas */}
                          {(() => {
                            const gatewayAccounts = configuredGateways.filter(g => g.gateway_id === selectedPaymentGateway);
                            if (gatewayAccounts.length < 2) return null;
                            return (
                              <div className="mt-4 border border-border rounded-lg p-4 space-y-4">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-3 min-w-0">
                                    <Workflow className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                                    <div className="min-w-0">
                                      <Label className="text-base font-semibold">Troca Automática de Contas</Label>
                                      <p className="text-sm text-muted-foreground mt-1">
                                        Diversifique os fundos trocando automaticamente entre contas após atingir um limite de vendas
                                      </p>
                                    </div>
                                  </div>
                                  <Switch
                                    className="shrink-0 mt-0.5"
                                    checked={accountRotation.active}
                                    onCheckedChange={(checked) => setAccountRotation(prev => ({ ...prev, active: checked }))}
                                  />
                                </div>

                                {accountRotation.active && (
                                  <div className="space-y-4 animate-in slide-in-from-top">
                                    <div className="grid grid-cols-2 gap-4">
                                      <div className="space-y-2">
                                        <Label>Tipo de Venda</Label>
                                        <Select
                                          value={accountRotation.triggerStatus}
                                          onValueChange={(v) => setAccountRotation(prev => ({ ...prev, triggerStatus: v }))}
                                        >
                                          <SelectTrigger>
                                            <SelectValue />
                                          </SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="approved">Venda Aprovada</SelectItem>
                                            <SelectItem value="pending">Venda Pendente</SelectItem>
                                            <SelectItem value="rejected">Venda Recusada</SelectItem>
                                          </SelectContent>
                                        </Select>
                                      </div>
                                      <div className="space-y-2">
                                        <Label>Após quantas vendas?</Label>
                                        <Input
                                          type="number"
                                          min="1"
                                          value={accountRotation.triggerCount}
                                          onChange={(e) => setAccountRotation(prev => ({ ...prev, triggerCount: parseInt(e.target.value) || 1 }))}
                                        />
                                      </div>
                                    </div>

                                    <div className="space-y-2">
                                      <Label className="text-sm font-medium">Contas na Rotação (ordem de prioridade)</Label>
                                      <div className="space-y-2">
                                        {gatewayAccounts.map((account) => {
                                          const isSelected = rotationAccounts.includes(account.id);
                                          const orderIndex = rotationAccounts.indexOf(account.id);
                                          const isCurrentActive = account.id === selectedAccountId;
                                          return (
                                            <div
                                              key={account.id}
                                              className={`flex items-center gap-3 p-3 rounded-lg border transition-all cursor-pointer ${
                                                isSelected
                                                  ? 'border-primary bg-primary/5'
                                                  : 'border-border hover:border-primary/40'
                                              }`}
                                              onClick={() => {
                                                setRotationAccounts(prev => {
                                                  if (prev.includes(account.id)) {
                                                    return prev.filter(id => id !== account.id);
                                                  }
                                                  return [...prev, account.id];
                                                });
                                              }}
                                            >
                                              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                                                isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                                              }`}>
                                                {isSelected ? orderIndex + 1 : '-'}
                                              </div>
                                              <div className="flex-1">
                                                <span className="font-medium text-sm">{account.account_name}</span>
                                                <span className="text-xs text-muted-foreground ml-2">
                                                  Ent: {account.entity} | Ref: {account.reference}
                                                </span>
                                              </div>
                                              {isCurrentActive && (
                                                <Badge variant="outline" className="text-xs border-green-500 text-green-500">
                                                  Activa
                                                </Badge>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                      {rotationAccounts.length < 2 && accountRotation.active && (
                                        <p className="text-xs text-amber-500">⚠️ Selecione pelo menos 2 contas para a rotação</p>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </>
                      ) : (
                        <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30">
                          <p className="text-amber-500 text-sm">
                            ⚠️ Nenhum gateway de pagamento configurado. Configure um gateway em{" "}
                            <button 
                              type="button" 
                              onClick={() => navigate("/dashboard/integracoes")}
                              className="underline font-semibold hover:text-amber-400"
                            >
                              Integrações
                            </button>
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Pagamento Automático via API - apenas para admin */}
                {isAdmin && (
                <div className="border border-border rounded-lg p-4 mt-6">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <Workflow className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Label className="text-base font-semibold">Pagamento Automático via API</Label>
                            <Badge variant="outline" className="text-xs border-green-500 text-green-500 whitespace-nowrap">
                              Confirmação automática
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            Processa pagamentos automaticamente via API — sem necessidade de comprovativo
                          </p>
                        </div>
                      </div>
                      <Switch
                        className="shrink-0 mt-0.5"
                        checked={formData.autoPaymentEnabled}
                        onCheckedChange={(checked) => {
                          setFormData(prev => ({ ...prev, autoPaymentEnabled: checked }));
                          if (!checked) {
                            setFormData(prev => ({ ...prev, paymentGateway: "", fallbackGateway: "", useEmpirePay: false }));
                          }
                        }}
                      />
                    </div>

                    {formData.autoPaymentEnabled && (
                      <div className="space-y-4 animate-in slide-in-from-top">
                        {/* Empire Pay Option */}
                        <div 
                          className={`relative rounded-xl border-2 p-4 cursor-pointer transition-all duration-300 ${
                            formData.useEmpirePay 
                              ? 'border-primary bg-primary/5 shadow-md' 
                              : 'border-border hover:border-primary/40'
                          }`}
                          onClick={() => {
                            const newValue = !formData.useEmpirePay;
                            setFormData(prev => ({ 
                              ...prev, 
                              useEmpirePay: newValue,
                              paymentGateway: newValue ? "" : prev.paymentGateway,
                              fallbackGateway: newValue ? "" : prev.fallbackGateway
                            }));
                          }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <img src={empireLogo} alt="Empire" className="w-8 h-8 object-contain rounded shrink-0 mt-0.5" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-semibold text-base">Processar com Empire</span>
                                  <Badge className="bg-primary/10 text-primary border-primary/30 text-[10px] whitespace-nowrap">
                                    Sem integração necessária
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                  A Empire processa os seus pagamentos automaticamente. Sem necessidade de configurar integrações externas.
                                </p>
                              </div>
                            </div>
                            <Switch
                              className="shrink-0 mt-1"
                              checked={formData.useEmpirePay}
                              onCheckedChange={(checked) => {
                                setFormData(prev => ({ 
                                  ...prev, 
                                  useEmpirePay: checked,
                                  paymentGateway: checked ? "" : prev.paymentGateway,
                                  fallbackGateway: checked ? "" : prev.fallbackGateway
                                }));
                              }}
                              onClick={(e) => e.stopPropagation()}
                            />
                          </div>
                        </div>

                        {/* Stripe — Pagamento Internacional */}
                        <div className="rounded-lg border border-indigo-500/30 bg-gradient-to-br from-indigo-950/30 to-purple-950/30 p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <Label className="text-base font-semibold flex items-center gap-2">
                                <img src={stripeIcon} alt="Stripe" className="w-6 h-6 rounded" />
                                Pagamento Internacional (Stripe)
                              </Label>
                              <p className="text-xs text-muted-foreground mt-1">
                                Aceita Visa, Mastercard, Apple Pay e Google Pay em USD/EUR. Independente do pagamento local em Kz.
                              </p>
                            </div>
                            <Switch
                              checked={formData.stripeEnabled}
                              onCheckedChange={(checked) => setFormData(prev => ({ ...prev, stripeEnabled: checked }))}
                            />
                          </div>
                          {formData.stripeEnabled && (
                            <div className="grid grid-cols-3 gap-2">
                              <div className="col-span-2">
                                <Label className="text-xs">Preço internacional *</Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0.50"
                                  placeholder="Ex: 50.00"
                                  value={formData.stripePrice}
                                  onChange={(e) => setFormData(prev => ({ ...prev, stripePrice: e.target.value }))}
                                  className="mt-1"
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Moeda</Label>
                                <Select
                                  value={formData.stripeCurrency}
                                  onValueChange={(v) => setFormData(prev => ({ ...prev, stripeCurrency: v }))}
                                >
                                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="USD">USD</SelectItem>
                                    <SelectItem value="EUR">EUR</SelectItem>
                                    <SelectItem value="GBP">GBP</SelectItem>
                                    <SelectItem value="BRL">BRL</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <p className="col-span-3 text-xs text-amber-400">
                                ⚠️ Configure as suas chaves Stripe em <strong>Integrações → 🌍 Stripe</strong> antes de ativar.
                              </p>
                              {stripeAccounts.length > 0 && (() => {
                                const activeAccounts = stripeAccounts.filter(a => a.active);
                                const defaultAcc = activeAccounts.find(a => a.is_default) || activeAccounts[0];
                                const selectedAcc = formData.stripeAccountId
                                  ? activeAccounts.find(a => a.id === formData.stripeAccountId)
                                  : defaultAcc;
                                const hasOthers = activeAccounts.length > 1;
                                const isUsingDefault = !formData.stripeAccountId;
                                return (
                                  <div className="col-span-3">
                                    <Label className="text-xs">Conta Stripe</Label>
                                    <div className="mt-1 flex items-center gap-2 flex-wrap">
                                      <div className="flex-1 min-w-[200px] flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm">
                                        <span className="truncate max-w-[260px]">
                                          {selectedAcc
                                            ? `${selectedAcc.label || `Conta ${selectedAcc.id.slice(0, 6)}`} · ${selectedAcc.default_currency}${selectedAcc.secret_key?.startsWith("sk_test_") ? " · Teste" : ""}`
                                            : "Sem conta configurada"}
                                        </span>
                                        {isUsingDefault && (
                                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/15 text-primary font-medium">PADRÃO</span>
                                        )}
                                      </div>
                                      {hasOthers && (
                                        <>
                                          {!showOtherStripeAccounts ? (
                                            <Button type="button" variant="outline" size="sm" onClick={() => setShowOtherStripeAccounts(true)}>
                                              Mostrar outras contas
                                            </Button>
                                          ) : (
                                            <Button type="button" variant="ghost" size="sm" onClick={() => { setShowOtherStripeAccounts(false); setFormData(prev => ({ ...prev, stripeAccountId: "" })); }}>
                                              Usar padrão
                                            </Button>
                                          )}
                                        </>
                                      )}
                                    </div>
                                    {hasOthers && showOtherStripeAccounts && (
                                      <Select
                                        value={formData.stripeAccountId || "__default__"}
                                        onValueChange={(v) => setFormData(prev => ({ ...prev, stripeAccountId: v === "__default__" ? "" : v }))}
                                      >
                                        <SelectTrigger className="mt-2"><SelectValue placeholder="Escolher conta" /></SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="__default__">
                                            Conta padrão{defaultAcc ? ` (${defaultAcc.label || defaultAcc.id.slice(0, 6)})` : ""}
                                          </SelectItem>
                                          {activeAccounts.map(a => (
                                            <SelectItem key={a.id} value={a.id}>
                                              {a.label || `Conta ${a.id.slice(0, 6)}`} · {a.default_currency}
                                              {a.secret_key?.startsWith("sk_test_") ? " · Teste" : ""}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    )}
                                    <p className="text-xs text-muted-foreground mt-1">
                                      Por defeito é usada a conta padrão{hasOthers ? "; podes escolher outra para este checkout." : "."}
                                    </p>
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                        {!formData.useEmpirePay && (
                        <>
                        {apiGateways.length > 0 ? (
                          <>
                            {/* Gateway Primário */}
                            <div>
                              <Label className="text-base font-semibold">Gateway Primário *</Label>
                              <Select 
                                value={formData.paymentGateway} 
                                onValueChange={(value) => {
                                  setFormData(prev => ({
                                    ...prev, 
                                    paymentGateway: value,
                                    fallbackGateway: prev.fallbackGateway === value ? "" : prev.fallbackGateway
                                  }));
                                }}
                              >
                                <SelectTrigger className="mt-2 hover:border-primary/60 transition-all duration-300">
                                  <SelectValue placeholder="Selecione o gateway principal" />
                                </SelectTrigger>
                                <SelectContent>
                                  {apiGateways.map((gw) => {
                                    const info: Record<string, { name: string; logo: string }> = {
                                      clickpay: { name: "ClickPay", logo: clickpayLogo },
                                      kintu: { name: "Kintu", logo: kintuLogo },
                                      culonga: { name: "Culonga", logo: culongaLogo },
                                    };
                                    const gwInfo = info[gw.platform] || { name: gw.platform, logo: "" };
                                    return (
                                      <SelectItem key={gw.id} value={gw.platform}>
                                        <div className="flex items-center gap-3">
                                          {gwInfo.logo && (
                                            <img src={gwInfo.logo} alt={gwInfo.name} className="w-6 h-6 object-contain rounded" />
                                          )}
                                          <span>{gwInfo.name}</span>
                                          <span className="flex items-center text-green-500 text-xs ml-auto">
                                            <span className="w-2 h-2 rounded-full bg-green-500 mr-1" />
                                            Ativo
                                          </span>
                                        </div>
                                      </SelectItem>
                                    );
                                  })}
                                </SelectContent>
                              </Select>
                            </div>

                            {/* Gateway de Contingência */}
                            <div>
                              <Label className="text-base font-semibold">Gateway de Contingência (Opcional)</Label>
                              <Select 
                                value={formData.fallbackGateway || "none"} 
                                onValueChange={(value) => setFormData(prev => ({ ...prev, fallbackGateway: value === "none" ? "" : value }))}
                              >
                                <SelectTrigger className="mt-2 hover:border-primary/60 transition-all duration-300">
                                  <SelectValue placeholder="Nenhum" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">Nenhum (opcional)</SelectItem>
                                  {apiGateways
                                    .filter(gw => gw.platform !== formData.paymentGateway)
                                    .map((gw) => {
                                      const info: Record<string, { name: string; logo: string }> = {
                                        clickpay: { name: "ClickPay", logo: clickpayLogo },
                                        kintu: { name: "Kintu", logo: kintuLogo },
                                        culonga: { name: "Culonga", logo: culongaLogo },
                                      };
                                      const gwInfo = info[gw.platform] || { name: gw.platform, logo: "" };
                                      return (
                                        <SelectItem key={gw.id} value={gw.platform}>
                                          <div className="flex items-center gap-3">
                                            {gwInfo.logo && (
                                              <img src={gwInfo.logo} alt={gwInfo.name} className="w-6 h-6 object-contain rounded" />
                                            )}
                                            <span>{gwInfo.name}</span>
                                          </div>
                                        </SelectItem>
                                      );
                                    })}
                                </SelectContent>
                              </Select>
                              <p className="text-xs text-muted-foreground mt-1">
                                Se o gateway primário falhar, o sistema tenta automaticamente o gateway de contingência
                              </p>
                            </div>

                            {formData.paymentGateway && (
                              <div className="rounded-xl overflow-hidden border border-green-500/30 bg-green-500/5">
                                <div className="flex items-center gap-3 px-4 py-3 bg-green-500/10 border-b border-green-500/20">
                                  <Shield className="h-4 w-4 text-green-500" />
                                  <span className="font-semibold text-green-500 text-sm">Configuração Activa</span>
                                </div>
                                <div className="p-4 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-sm text-muted-foreground">Gateway Primário:</span>
                                    <Badge className="bg-primary/10 text-primary border-primary/30">{formData.paymentGateway}</Badge>
                                  </div>
                                  {formData.fallbackGateway && (
                                    <div className="flex items-center justify-between">
                                      <span className="text-sm text-muted-foreground">Contingência:</span>
                                      <Badge variant="outline">{formData.fallbackGateway}</Badge>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30">
                            <p className="text-amber-500 text-sm">
                              ⚠️ Nenhum gateway API configurado. Configure um gateway em{" "}
                              <button 
                                type="button" 
                                onClick={() => navigate("/dashboard/integracoes")}
                                className="underline font-semibold hover:text-amber-400"
                              >
                                Integrações
                              </button>
                            </p>
                          </div>
                        )}
                        </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                )}
                </>)}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA OFERTAS */}
          <TabsContent value="ofertas">
            <Card className="empire-card">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-empire-gold">Ofertas / Variações de Preço</CardTitle>
                    <CardDescription>Crie diferentes preços para o mesmo checkout</CardDescription>
                  </div>
                  {isEditMode && (
                    <Button 
                      type="button"
                      onClick={handleAddOffer} 
                      className="bg-empire-gold hover:bg-empire-gold/90"
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      Nova Oferta
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {!isEditMode ? (
                  <div className="text-center py-12 space-y-4">
                    <p className="text-muted-foreground">
                      Salve o checkout primeiro para começar a criar ofertas
                    </p>
                  </div>
                ) : offers.length === 0 ? (
                  <div className="text-center py-12 space-y-4">
                    <p className="text-muted-foreground">
                      Nenhuma oferta criada ainda
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Clique em "Nova Oferta" para criar diferentes preços para este checkout
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {offers.map((offer) => (
                      <div
                        key={offer.id}
                        className="p-4 rounded-lg border border-border bg-card hover:bg-accent/50 transition-colors"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <h3 className="font-semibold text-lg">{offer.name}</h3>
                            {offer.description && (
                              <p className="text-sm text-muted-foreground mt-1">{offer.description}</p>
                            )}
                            <p className="text-2xl font-bold text-empire-gold mt-2">
                              {parseFloat(offer.price).toLocaleString('pt-AO', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2
                              })} Kz
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() => copyOfferLink(offer.id)}
                              title="Copiar link"
                            >
                              <Copy className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() => handleEditOffer(offer)}
                              title="Editar"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="icon"
                              onClick={() => handleDeleteOffer(offer.id)}
                              title="Excluir"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ABA ARQUIVOS */}
          <TabsContent value="arquivos">
            <Card className="empire-card">
              <CardHeader>
                <CardTitle className="text-empire-gold">Imagens e Banner</CardTitle>
                <CardDescription>Faça upload das imagens do seu checkout</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Grid de Upload */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Logo do Produto */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <ImageIcon className="w-5 h-5" />
                      <Label className="text-base">Logo do Produto</Label>
                    </div>
                    <div className="relative">
                      <input
                        type="file"
                        accept="image/*"
                        id="logo-upload"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleFileUpload(file, 'logo');
                        }}
                        disabled={uploadingLogo}
                      />
                      {formData.logoUrl ? (
                        <div className="relative group">
                          <img 
                            src={formData.logoUrl} 
                            alt="Logo preview" 
                            className="w-full h-48 object-cover rounded-lg"
                          />
                          <Button
                            type="button"
                            variant="destructive"
                            size="icon"
                            className="absolute top-2 right-2 h-8 w-8 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => handleRemoveImage('logo')}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <label
                          htmlFor="logo-upload"
                          className="flex flex-col items-center justify-center h-48 border-2 border-dashed border-muted-foreground/25 rounded-lg cursor-pointer hover:border-empire-gold transition-colors bg-background/50"
                        >
                          <Upload className="w-12 h-12 text-muted-foreground mb-2" />
                          <p className="text-sm text-muted-foreground text-center px-4">
                            {uploadingLogo ? "Carregando..." : "Clique ou arraste arquivos aqui"}
                          </p>
                        </label>
                      )}
                    </div>
                  </div>

                  {/* Banner */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <FileImage className="w-5 h-5" />
                      <Label className="text-base">Banner</Label>
                    </div>
                    <div className="relative">
                      <input
                        type="file"
                        accept="image/*"
                        id="banner-upload"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleFileUpload(file, 'banner');
                        }}
                        disabled={uploadingBanner}
                      />
                      {formData.bannerUrl ? (
                        <div className="relative group">
                          <img 
                            src={formData.bannerUrl} 
                            alt="Banner preview" 
                            className="w-full h-48 object-cover rounded-lg"
                          />
                          <Button
                            type="button"
                            variant="destructive"
                            size="icon"
                            className="absolute top-2 right-2 h-8 w-8 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => handleRemoveImage('banner')}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <label
                          htmlFor="banner-upload"
                          className="flex flex-col items-center justify-center h-48 border-2 border-dashed border-muted-foreground/25 rounded-lg cursor-pointer hover:border-empire-gold transition-colors bg-background/50"
                        >
                          <Upload className="w-12 h-12 text-muted-foreground mb-2" />
                          <p className="text-sm text-muted-foreground text-center px-4">
                            {uploadingBanner ? "Carregando..." : "Clique ou arraste arquivos aqui"}
                          </p>
                        </label>
                      )}
                    </div>
                  </div>

                  {/* Imagem do Footer */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <ImageIcon className="w-5 h-5" />
                      <Label className="text-base">Imagem do Footer</Label>
                    </div>
                    <div className="relative">
                      <input
                        type="file"
                        accept="image/*"
                        id="product-upload"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleFileUpload(file, 'productImage');
                        }}
                        disabled={uploadingProductImage}
                      />
                      {formData.productImageUrl ? (
                        <div className="relative group">
                          <img 
                            src={formData.productImageUrl} 
                            alt="Product preview" 
                            className="w-full h-48 object-cover rounded-lg"
                          />
                          <Button
                            type="button"
                            variant="destructive"
                            size="icon"
                            className="absolute top-2 right-2 h-8 w-8 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => handleRemoveImage('productImage')}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <label
                          htmlFor="product-upload"
                          className="flex flex-col items-center justify-center h-48 border-2 border-dashed border-muted-foreground/25 rounded-lg cursor-pointer hover:border-empire-gold transition-colors bg-background/50"
                        >
                          <Upload className="w-12 h-12 text-muted-foreground mb-2" />
                          <p className="text-sm text-muted-foreground text-center px-4">
                            {uploadingProductImage ? "Carregando..." : "Clique ou arraste arquivos aqui"}
                          </p>
                        </label>
                      )}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-muted-foreground text-center">
                  Tamanho máximo por arquivo: 5MB
                </p>
              </CardContent>
            </Card>
          </TabsContent>


          {/* ABA CHECKOUT (APARÊNCIA) */}
          <TabsContent value="checkout" className="space-y-6">
            {/* Sub-abas no topo */}
                <Tabs defaultValue="tema" className="w-full">
                  <TabsList className="flex gap-2 sm:gap-3 bg-transparent p-0 h-auto w-full overflow-x-auto">
                    <TabsTrigger 
                      value="tema"
                      className="flex items-center gap-1.5 sm:gap-2 bg-[hsl(var(--primary))] text-primary-foreground rounded-lg px-3 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm whitespace-nowrap data-[state=active]:bg-[hsl(var(--primary))] data-[state=active]:text-primary-foreground data-[state=inactive]:bg-muted data-[state=inactive]:text-muted-foreground hover:opacity-90 transition-all flex-shrink-0"
                    >
                      <Palette className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      Tema
                    </TabsTrigger>
                    <TabsTrigger 
                      value="aparencia"
                      className="flex items-center gap-1.5 sm:gap-2 bg-[hsl(var(--primary))] text-primary-foreground rounded-lg px-3 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm whitespace-nowrap data-[state=active]:bg-[hsl(var(--primary))] data-[state=active]:text-primary-foreground data-[state=inactive]:bg-muted data-[state=inactive]:text-muted-foreground hover:opacity-90 transition-all flex-shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      Aparência
                    </TabsTrigger>
                    <TabsTrigger 
                      value="gatilhos"
                      className="flex items-center gap-1.5 sm:gap-2 bg-[hsl(var(--primary))] text-primary-foreground rounded-lg px-3 sm:px-6 py-2.5 sm:py-3 text-xs sm:text-sm whitespace-nowrap data-[state=active]:bg-[hsl(var(--primary))] data-[state=active]:text-primary-foreground data-[state=inactive]:bg-muted data-[state=inactive]:text-muted-foreground hover:opacity-90 transition-all flex-shrink-0"
                    >
                      <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      Gatilhos
                    </TabsTrigger>
                  </TabsList>

              <TabsContent value="tema" className="space-y-4 mt-6">
                <Card className="empire-card">
                  <CardHeader>
                    <CardTitle className="text-empire-gold">Escolha o Modelo do Checkout</CardTitle>
                    <CardDescription>Selecione o layout visual para o checkout público</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <RadioGroup 
                      value={formData.isInternational ? 'checkout_intl' : formData.checkoutTheme} 
                      onValueChange={(value) => {
                        if (value === 'checkout_intl') {
                          setFormData({
                            ...formData,
                            checkoutTheme: 'checkout_2',
                            isInternational: true,
                            stripeEnabled: true,
                            stripeCurrency: formData.stripeCurrency || 'USD',
                          });
                        } else {
                          setFormData({ ...formData, checkoutTheme: value, isInternational: false });
                        }
                      }}
                      className="space-y-3"
                    >
                      {!formData.isInternational && (<>
                      {/* Checkout 1.0 */}
                      <label 
                        htmlFor="checkout_1"
                        className={`relative flex items-start space-x-4 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                          formData.checkoutTheme === 'checkout_1' 
                            ? 'border-empire-gold bg-empire-gold/5' 
                            : 'border-border hover:border-muted-foreground/30'
                        }`}
                      >
                        <RadioGroupItem value="checkout_1" id="checkout_1" className="mt-1" />
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <Layout className="w-5 h-5 text-empire-gold" />
                            <span className="font-bold text-lg">Checkout 1.0</span>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            Layout clássico ideal para ofertas simples. Fundo claro, formulário direto e experiência minimalista.
                          </p>
                          <div className="flex flex-wrap gap-3 mt-3">
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Fundo claro e limpo
                            </span>
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Formulário simplificado
                            </span>
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Carregamento rápido
                            </span>
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Design tradicional
                            </span>
                          </div>
                        </div>
                      </label>

                      {/* Checkout 2.0 */}
                      <label 
                        htmlFor="checkout_2"
                        className={`relative flex items-start space-x-4 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                          formData.checkoutTheme === 'checkout_2' 
                            ? 'border-empire-gold bg-empire-gold/5' 
                            : 'border-border hover:border-muted-foreground/30'
                        }`}
                      >
                        <RadioGroupItem value="checkout_2" id="checkout_2" className="mt-1" />
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <LayoutGrid className="w-5 h-5 text-empire-gold" />
                            <span className="font-bold text-lg">Checkout 2.0</span>
                            <Badge variant="secondary" className="text-xs">Novo</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            Layout claro elegante com recursos avançados ideal para ofertas agressivas.
                          </p>
                          <div className="flex flex-wrap gap-3 mt-3">
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Tema claro premium
                            </span>
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Order bumps mais destacados
                            </span>
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Validação por IA avançada
                            </span>
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Maior taxa de conversão no checkout
                            </span>
                          </div>
                        </div>
                      </label>
                      </>)}

                      {formData.isInternational && (
                      <label
                        htmlFor="checkout_intl"
                        className={`relative flex items-start space-x-4 p-4 rounded-lg border-2 cursor-pointer transition-all ${
                          formData.isInternational
                            ? 'border-indigo-500 bg-indigo-500/5'
                            : 'border-border hover:border-muted-foreground/30'
                        }`}
                      >
                        <RadioGroupItem value="checkout_intl" id="checkout_intl" className="mt-1" />
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <LayoutGrid className="w-5 h-5 text-indigo-400" />
                            <span className="font-bold text-lg">🌍 Checkout Internacional</span>
                            <Badge className="text-xs bg-indigo-600 hover:bg-indigo-600">Stripe</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            Layout do Checkout 2.0, mas exclusivamente internacional: aceita apenas cartão (Visa/Master/Apple Pay/Google Pay) via Stripe em USD ou EUR. Sem Multicaixa nem Kz.
                          </p>
                          <div className="flex flex-wrap gap-3 mt-3">
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Stripe forçado, métodos locais ocultos
                            </span>
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Confirmação automática
                            </span>
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Check className="w-3 h-3 text-green-500" /> Apple Pay & Google Pay
                            </span>
                          </div>

                        </div>
                      </label>
                      )}
                    </RadioGroup>
                    
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="aparencia" className="space-y-4 mt-6">
                <Card className="empire-card">
                  <CardHeader>
                    <CardTitle className="text-empire-gold">Aparência Visual do Checkout</CardTitle>
                    <CardDescription>Personalize as cores e textos do checkout público</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Cores */}
                    <div className="space-y-4">
                      <h4 className="font-medium text-sm">Cores</h4>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                          <Label htmlFor="colorBackground">Cor de Fundo</Label>
                          <div className="flex gap-2">
                            <Input
                              id="colorBackground"
                              type="color"
                              value={formData.colorBackground}
                              onChange={(e) => setFormData({...formData, colorBackground: e.target.value})}
                              className="h-10 w-14"
                            />
                            <Input
                              value={formData.colorBackground}
                              onChange={(e) => setFormData({...formData, colorBackground: e.target.value})}
                              placeholder="#fdfcfb"
                            />
                          </div>
                        </div>

                        <div>
                          <Label htmlFor="colorText">Cor do Texto</Label>
                          <div className="flex gap-2">
                            <Input
                              id="colorText"
                              type="color"
                              value={formData.colorText}
                              onChange={(e) => setFormData({...formData, colorText: e.target.value})}
                              className="h-10 w-14"
                            />
                            <Input
                              value={formData.colorText}
                              onChange={(e) => setFormData({...formData, colorText: e.target.value})}
                              placeholder="#1a1a1a"
                            />
                          </div>
                        </div>

                        <div>
                          <Label htmlFor="colorHighlight">Cor de Destaque</Label>
                          <div className="flex gap-2">
                            <Input
                              id="colorHighlight"
                              type="color"
                              value={formData.colorHighlight}
                              onChange={(e) => setFormData({...formData, colorHighlight: e.target.value})}
                              className="h-10 w-14"
                            />
                            <Input
                              value={formData.colorHighlight}
                              onChange={(e) => setFormData({...formData, colorHighlight: e.target.value})}
                              placeholder="#FFD700"
                            />
                          </div>
                        </div>

                        <div>
                          <Label htmlFor="colorButton">Cor do Botão</Label>
                          <div className="flex gap-2">
                            <Input
                              id="colorButton"
                              type="color"
                              value={formData.colorButton}
                              onChange={(e) => setFormData({...formData, colorButton: e.target.value})}
                              className="h-10 w-14"
                            />
                            <Input
                              value={formData.colorButton}
                              onChange={(e) => setFormData({...formData, colorButton: e.target.value})}
                              placeholder="#FFD700"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Texto do Botão */}
                    <div>
                      <Label htmlFor="buttonText">Texto do Botão Principal</Label>
                      <Input
                        id="buttonText"
                        value={formData.buttonText}
                        onChange={(e) => setFormData({...formData, buttonText: e.target.value})}
                        placeholder="✔️ Gerar referência de pagamento"
                      />
                    </div>

                    {/* Timer e Delay */}
                    <div className="space-y-4">
                      <h4 className="font-medium text-sm">Temporizadores</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <Label htmlFor="timerSeconds">Timer de Pagamento (minutos)</Label>
                          <Input
                            id="timerSeconds"
                            type="number"
                            value={formData.timerSeconds}
                            onChange={(e) => setFormData({...formData, timerSeconds: e.target.value})}
                            placeholder="15"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            Tempo em minutos para o cliente realizar o pagamento
                          </p>
                        </div>

                        {!formData.isInternational && (
                          <div>
                            <Label htmlFor="buttonDelayMs">Delay do Botão Upload (minutos)</Label>
                            <Input
                              id="buttonDelayMs"
                              type="number"
                              value={formData.buttonDelayMs}
                              onChange={(e) => setFormData({...formData, buttonDelayMs: e.target.value})}
                              placeholder="1"
                            />
                            <p className="text-xs text-muted-foreground mt-1">
                              Tempo em minutos até o botão de upload aparecer
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Campos do Formulário */}
                    <div className="space-y-4 pt-4 border-t">
                      <h4 className="font-medium text-sm">Campos do Formulário</h4>
                      <p className="text-xs text-muted-foreground">
                        Escolha quais campos serão exibidos no checkout público
                      </p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Campo Email */}
                        <div className="flex items-center justify-between p-3 bg-card rounded-lg border border-border">
                          <div className="flex items-center gap-3">
                            <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                            <div>
                              <Label htmlFor="showEmailField" className="text-foreground">Campo de E-mail</Label>
                              <p className="text-xs text-muted-foreground">Exibir campo de email no checkout</p>
                            </div>
                          </div>
                          <Switch
                            id="showEmailField"
                            checked={formData.showEmailField}
                            onCheckedChange={(checked) => setFormData({...formData, showEmailField: checked})}
                          />
                        </div>

                        {/* Campo Telefone */}
                        <div className="flex items-center justify-between p-3 bg-card rounded-lg border border-border">
                          <div className="flex items-center gap-3">
                            <svg className="w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                            </svg>
                            <div>
                              <Label htmlFor="showPhoneField" className="text-foreground">Campo de Telefone</Label>
                              <p className="text-xs text-muted-foreground">Exibir campo de telefone no checkout</p>
                            </div>
                          </div>
                          <Switch
                            id="showPhoneField"
                            checked={formData.showPhoneField}
                            onCheckedChange={(checked) => setFormData({...formData, showPhoneField: checked})}
                          />
                        </div>
                      </div>

                      {/* Tipos de Arquivo Aceitos — apenas para checkout nacional (Stripe não usa comprovante) */}
                      {!formData.isInternational && (
                      <div className="mt-6 pt-4 border-t border-border">
                        <h4 className="font-medium text-sm mb-2 text-foreground">Tipos de Arquivo para Comprovante</h4>
                        <p className="text-xs text-muted-foreground mb-4">
                          Escolha quais tipos de arquivo o cliente pode enviar como comprovante de pagamento
                        </p>
                        
                        <RadioGroup
                          value={formData.acceptedFileTypes}
                          onValueChange={(value) => setFormData({...formData, acceptedFileTypes: value})}
                          className="grid grid-cols-1 md:grid-cols-3 gap-4"
                        >
                          <label 
                            htmlFor="accept-both"
                            className="flex items-center space-x-3 p-3 bg-card rounded-lg border border-border cursor-pointer"
                          >
                            <RadioGroupItem value="both" id="accept-both" />
                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1">
                                <div className="w-5 h-6 bg-red-500 rounded-sm flex items-center justify-center relative">
                                  <span className="text-[5px] font-bold text-white">PDF</span>
                                  <div className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-red-400 rounded-bl-sm"></div>
                                </div>
                                <ImageIcon className="w-5 h-5 text-blue-500" />
                              </div>
                              <span className="cursor-pointer text-foreground text-sm font-medium">PDF e Imagens</span>
                            </div>
                          </label>

                          <label 
                            htmlFor="accept-pdf"
                            className="flex items-center space-x-3 p-3 bg-card rounded-lg border border-border cursor-pointer"
                          >
                            <RadioGroupItem value="pdf" id="accept-pdf" />
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-7 bg-red-500 rounded-sm flex items-center justify-center relative">
                                <span className="text-[6px] font-bold text-white">PDF</span>
                                <div className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-red-400 rounded-bl-sm"></div>
                              </div>
                              <span className="cursor-pointer text-foreground text-sm font-medium">Apenas PDF</span>
                            </div>
                          </label>
                          
                          <label 
                            htmlFor="accept-image"
                            className="flex items-center space-x-3 p-3 bg-card rounded-lg border border-border cursor-pointer"
                          >
                            <RadioGroupItem value="image" id="accept-image" />
                            <div className="flex items-center gap-2">
                              <ImageIcon className="w-5 h-5 text-blue-500" />
                              <span className="cursor-pointer text-foreground text-sm font-medium">Apenas Imagens</span>
                            </div>
                          </label>
                        </RadioGroup>
                      </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="gatilhos" className="space-y-4 mt-6">
                {/* Selo de Segurança */}
                <Card className="empire-card">
                  <CardHeader>
                    <CardTitle className="text-empire-gold">Selo de Segurança</CardTitle>
                    <CardDescription>Aparece fixo no topo do checkout</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label htmlFor="security-badge-toggle">Ativar Selo de Segurança</Label>
                        <p className="text-sm text-muted-foreground">
                          Exibe selo no topo do checkout
                        </p>
                      </div>
                      <Switch 
                        id="security-badge-toggle"
                        checked={securityBadge.active}
                        onCheckedChange={(checked) => setSecurityBadge({...securityBadge, active: checked})}
                      />
                    </div>
                    {/* Seletor de Ícone */}
                    <div className="space-y-2">
                      <Label>Ícone do Selo</Label>
                      <div className="grid grid-cols-4 gap-2">
                        {SECURITY_BADGE_ICONS.map((opt) => {
                          const IconComp = opt.icon;
                          const isSelected = securityBadge.icon === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setSecurityBadge({...securityBadge, icon: opt.id})}
                              className={`flex flex-col items-center gap-1 p-3 rounded-lg border-2 transition-all cursor-pointer ${
                                isSelected 
                                  ? 'border-primary bg-primary/10' 
                                  : 'border-border hover:border-primary/50'
                              }`}
                            >
                              <IconComp className="w-5 h-5" />
                              <span className="text-xs text-muted-foreground">{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="security-badge-text">Texto do Selo</Label>
                      <Input
                        id="security-badge-text"
                        value={securityBadge.text}
                        onChange={(e) => setSecurityBadge({...securityBadge, text: e.target.value})}
                        placeholder="Compra 100% Segura"
                        className="empire-input"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="security-badge-color">Cor de Fundo</Label>
                      <div className="flex gap-2">
                        <Input
                          id="security-badge-color"
                          type="color"
                          value={securityBadge.color}
                          onChange={(e) => setSecurityBadge({...securityBadge, color: e.target.value})}
                          className="empire-input h-10 w-20"
                        />
                        <Input
                          type="text"
                          value={securityBadge.color}
                          onChange={(e) => setSecurityBadge({...securityBadge, color: e.target.value})}
                          placeholder="#22c55e"
                          className="empire-input flex-1"
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Cor de fundo do selo (padrão: verde)
                      </p>
                    </div>
                    
                    {/* Prévia do Selo */}
                    <div className="mt-4 p-4 bg-muted/50 rounded-lg border">
                      <p className="text-sm font-medium mb-2">Prévia:</p>
                      <div className="flex items-center justify-center gap-2 py-2 px-4 rounded" style={{backgroundColor: securityBadge.color}}>
                        {(() => { const PreviewIcon = getSecurityBadgeIcon(securityBadge.icon); return <PreviewIcon className="w-5 h-5 text-white" />; })()}
                        <span className="text-white font-semibold uppercase text-sm">{securityBadge.text}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Urgência */}
                <Card className="empire-card">
                  <CardHeader>
                    <CardTitle className="text-empire-gold">Urgência</CardTitle>
                    <CardDescription>Adicione contador regressivo de tempo</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label htmlFor="urgency-toggle">Ativar Urgência</Label>
                        <p className="text-sm text-muted-foreground">
                          Exibe contador regressivo no checkout
                        </p>
                      </div>
                      <Switch 
                        id="urgency-toggle"
                        checked={urgency.active}
                        onCheckedChange={(checked) => setUrgency({...urgency, active: checked})}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="countdown-minutes">Tempo do Contador (minutos)</Label>
                      <Input
                        id="countdown-minutes"
                        type="number"
                        value={urgency.minutes}
                        onChange={(e) => setUrgency({...urgency, minutes: parseInt(e.target.value) || 0})}
                        placeholder="Ex: 15"
                        className="empire-input"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="urgency-message">Mensagem de Urgência</Label>
                      <Input
                        id="urgency-message"
                        value={urgency.message}
                        onChange={(e) => setUrgency({...urgency, message: e.target.value})}
                        placeholder="Ex: Oferta expira em:"
                        className="empire-input"
                      />
                    </div>
                    
                    {/* Prévia do Timer */}
                    <div className="mt-4 p-4 bg-muted/50 rounded-lg border">
                      <p className="text-sm font-medium mb-2">Prévia:</p>
                      <div className="flex justify-center">
                        <CountdownTimer initialMinutes={urgency.minutes} message={urgency.message} />
                      </div>
                    </div>
                  </CardContent>
                </Card>


                {/* Depoimentos */}
                <Card className="empire-card">
                  <CardHeader>
                    <CardTitle className="text-empire-gold">Depoimentos</CardTitle>
                    <CardDescription>Adicione depoimentos de clientes satisfeitos</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {testimonials.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <p>Nenhum depoimento adicionado ainda.</p>
                        <p className="text-sm mt-2">Clique no botão abaixo para adicionar.</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {testimonials.map((testimonial, index) => (
                          <div key={testimonial.id} className="border border-border rounded-lg p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <h4 className="font-semibold">Depoimento {index + 1}</h4>
                                <Badge variant={testimonial.active ? "default" : "secondary"}>
                                  {testimonial.active ? "Ativo" : "Inativo"}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-2">
                                <Switch
                                  checked={testimonial.active}
                                  onCheckedChange={() => handleToggleTestimonialActive(testimonial.id, testimonial.active)}
                                />
                                <Button 
                                  type="button"
                                  variant="ghost" 
                                  size="sm"
                                  onClick={() => handleEditTestimonial(testimonial)}
                                >
                                  <Pencil className="w-4 h-4" />
                                </Button>
                                <Button 
                                  type="button"
                                  variant="ghost" 
                                  size="sm"
                                  onClick={() => handleDeleteTestimonial(testimonial.id)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                            <div className="flex items-start gap-3">
                              {testimonial.photo && (
                                <img src={testimonial.photo} alt={testimonial.name} className="w-12 h-12 rounded-full object-cover" />
                              )}
                              <div className="flex-1">
                                <p className="font-medium">{testimonial.name}</p>
                                {testimonial.profession && <p className="text-sm text-muted-foreground">{testimonial.profession}</p>}
                                <p className="text-sm mt-2 line-clamp-2">{testimonial.text}</p>
                                <div className="flex items-center gap-1 mt-1">
                                  {[...Array(testimonial.rating)].map((_, i) => (
                                    <span key={i} className="text-orange-500">★</span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <Button 
                        variant="outline" 
                        className="flex-1 border-empire-gold text-empire-gold hover:bg-empire-gold/10"
                        onClick={handleAddTestimonial}
                        type="button"
                      >
                        <Plus className="w-4 h-4 mr-2" />
                        Adicionar Depoimento
                      </Button>
                      <Button 
                        variant="outline" 
                        className="border-muted-foreground text-muted-foreground hover:bg-muted/10"
                        onClick={handleOpenImportTestimonialsDialog}
                        type="button"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Importar
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Notificações de Compra */}
                <Card className="empire-card">
                  <CardHeader>
                    <CardTitle className="text-empire-gold">Notificações de Compra</CardTitle>
                    <CardDescription>Configure notificações que aparecerão no checkout simulando compras recentes</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Configurações Globais */}
                    <div className="p-4 bg-muted/30 rounded-lg border-2 border-empire-gold/20 space-y-4">
                      <h4 className="font-medium text-sm flex items-center gap-2">
                        <Zap className="w-4 h-4 text-empire-gold" />
                        Configurações Globais
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Estas configurações se aplicam a todas as notificações
                      </p>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="global-notification-duration">Duração na Tela (segundos)</Label>
                          <Input
                            id="global-notification-duration"
                            type="number"
                            min="1"
                            value={notificationGlobalSettings.displayDuration}
                            onChange={(e) => {
                              const newSettings = { 
                                ...notificationGlobalSettings, 
                                displayDuration: e.target.value 
                              };
                              setNotificationGlobalSettings(newSettings);
                              if (checkoutId && purchaseNotifications.length > 0) {
                                updateAllNotificationsSettings(newSettings);
                              }
                            }}
                            placeholder="5"
                          />
                          <p className="text-xs text-muted-foreground">
                            Tempo que fica visível
                          </p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="global-notification-interval">Intervalo (segundos)</Label>
                          <Input
                            id="global-notification-interval"
                            type="number"
                            min="1"
                            value={notificationGlobalSettings.intervalSeconds}
                            onChange={(e) => {
                              const newSettings = { 
                                ...notificationGlobalSettings, 
                                intervalSeconds: e.target.value 
                              };
                              setNotificationGlobalSettings(newSettings);
                              if (checkoutId && purchaseNotifications.length > 0) {
                                updateAllNotificationsSettings(newSettings);
                              }
                            }}
                            placeholder="10"
                          />
                          <p className="text-xs text-muted-foreground">
                            Tempo entre notificações
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Lista de Notificações */}
                    {purchaseNotifications.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <p>Nenhuma notificação adicionada ainda.</p>
                        <p className="text-sm mt-2">Clique no botão abaixo para adicionar.</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {purchaseNotifications.map((notification, index) => (
                          <div key={notification.id} className="border border-border rounded-lg p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                <h4 className="font-semibold">Notificação {index + 1}</h4>
                                <Badge variant={notification.active ? "default" : "secondary"}>
                                  {notification.active ? "Ativa" : "Inativa"}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-2">
                                <Switch
                                  checked={notification.active}
                                  onCheckedChange={() => handleToggleNotificationActive(notification.id, notification.active)}
                                />
                                <Button 
                                  type="button"
                                  variant="ghost" 
                                  size="sm"
                                  onClick={() => handleEditNotification(notification)}
                                >
                                  <Pencil className="w-4 h-4" />
                                </Button>
                                <Button 
                                  type="button"
                                  variant="ghost" 
                                  size="sm"
                                  onClick={() => handleDeleteNotification(notification.id)}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                            <div className="space-y-2 text-sm">
                              <p><span className="font-medium">Cliente:</span> {notification.customer_name}</p>
                              <p><span className="font-medium">Texto:</span> {notification.notification_text}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <Button 
                        variant="outline" 
                        className="flex-1 border-empire-gold text-empire-gold hover:bg-empire-gold/10"
                        onClick={handleAddNotification}
                        type="button"
                      >
                        <Plus className="w-4 h-4 mr-2" />
                        Adicionar Notificação
                      </Button>
                      <Button 
                        variant="outline" 
                        className="border-muted-foreground text-muted-foreground hover:bg-muted/10"
                        onClick={handleOpenImportNotificationsDialog}
                        type="button"
                      >
                        <Download className="w-4 h-4 mr-2" />
                        Importar
                      </Button>
                    </div>

                    <div className="mt-4 p-4 bg-muted/50 rounded-lg border">
                      <p className="text-sm font-medium mb-2">ℹ️ Como funciona:</p>
                      <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                        <li>Configure a duração e intervalo uma vez nas configurações globais</li>
                        <li>Adicione várias notificações com nomes e textos diferentes</li>
                        <li>As notificações serão exibidas aleatoriamente no checkout público</li>
                        <li>Todas usarão a mesma duração e intervalo configurados</li>
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </TabsContent>
        </Tabs>

        <div className="flex gap-4 mt-6">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate("/dashboard")}
            className="flex-1"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={loading}
            className="flex-1 empire-button"
          >
            {loading ? (isEditMode ? "Salvando..." : "Criando...") : (isEditMode ? "Salvar Alterações" : "Criar Checkout")}
          </Button>
        </div>
      </form>

      {/* Dialog para criar/editar oferta */}
      <Dialog open={showOfferDialog} onOpenChange={setShowOfferDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{editingOffer ? "Editar Oferta" : "Nova Oferta"}</DialogTitle>
            <DialogDescription>
              {editingOffer ? "Atualize os dados da oferta" : "Crie uma nova variação de preço para este checkout"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="offer-name">Nome da Oferta *</Label>
              <Input
                id="offer-name"
                value={offerForm.name}
                onChange={(e) => setOfferForm({ ...offerForm, name: e.target.value })}
                placeholder="Ex: Plano Básico, Plano Premium"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="offer-price">Preço *</Label>
              <Input
                id="offer-price"
                type="number"
                step="0.01"
                value={offerForm.price}
                onChange={(e) => setOfferForm({ ...offerForm, price: e.target.value })}
                placeholder="Ex: 150000.00"
              />
              <p className="text-xs text-muted-foreground">Valor em Kwanzas (Kz)</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="offer-description">Descrição (Opcional)</Label>
              <Textarea
                id="offer-description"
                value={offerForm.description}
                onChange={(e) => setOfferForm({ ...offerForm, description: e.target.value })}
                placeholder="Descreva o que está incluído nesta oferta"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowOfferDialog(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleSaveOffer} className="bg-empire-gold hover:bg-empire-gold/90">
              Salvar Oferta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog para criar/editar depoimento */}
      <Dialog open={showTestimonialDialog} onOpenChange={setShowTestimonialDialog}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingTestimonial ? "Editar Depoimento" : "Novo Depoimento"}</DialogTitle>
            <DialogDescription>
              {editingTestimonial ? "Atualize os dados do depoimento" : "Adicione um depoimento de cliente satisfeito"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="testimonial-name">Nome do Cliente *</Label>
              <Input
                id="testimonial-name"
                value={testimonialForm.name}
                onChange={(e) => setTestimonialForm({ ...testimonialForm, name: e.target.value })}
                placeholder="Ex: Maria Silva"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="testimonial-text">Depoimento *</Label>
              <Textarea
                id="testimonial-text"
                value={testimonialForm.text}
                onChange={(e) => setTestimonialForm({ ...testimonialForm, text: e.target.value })}
                placeholder="Digite o depoimento do cliente..."
                rows={4}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="testimonial-rating">Avaliação (1-5 estrelas)</Label>
              <Input
                id="testimonial-rating"
                type="number"
                min="1"
                max="5"
                value={testimonialForm.rating}
                onChange={(e) => setTestimonialForm({ 
                  ...testimonialForm, 
                  rating: Math.min(5, Math.max(1, parseInt(e.target.value) || 1))
                })}
                placeholder="5"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="testimonial-profession">Profissão (Opcional)</Label>
              <Input
                id="testimonial-profession"
                value={testimonialForm.profession}
                onChange={(e) => setTestimonialForm({ ...testimonialForm, profession: e.target.value })}
                placeholder="Ex: Advogada"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="testimonial-photo">Foto do Cliente (Opcional)</Label>
              <Input
                id="testimonial-photo"
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleTestimonialPhotoUpload(file);
                }}
              />
              {testimonialForm.photo && (
                <div className="mt-2">
                  <img src={testimonialForm.photo} alt="Preview" className="w-20 h-20 rounded-full object-cover" />
                </div>
              )}
            </div>
            
            {/* Prévia */}
            <div className="mt-4 p-6 bg-muted/50 rounded-lg border">
              <p className="text-sm font-medium mb-4">Prévia:</p>
              <div className="bg-background rounded-2xl p-6 shadow-lg">
                <div className="flex justify-center mb-4">
                  <div className="w-24 h-24 rounded-full bg-muted border-4 border-background shadow-xl flex items-center justify-center overflow-hidden">
                    {testimonialForm.photo ? (
                      <img src={testimonialForm.photo} alt={testimonialForm.name} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-12 h-12 text-muted-foreground" />
                    )}
                  </div>
                </div>
                
                <div className="flex justify-center gap-1 mb-4">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <span key={star} className={star <= testimonialForm.rating ? "text-orange-500" : "text-gray-300"}>
                      ★
                    </span>
                  ))}
                </div>
                
                <p className="text-sm text-muted-foreground text-center mb-6 italic">
                  "{testimonialForm.text || "Seu depoimento aparecerá aqui..."}"
                </p>
                
                <div className="flex justify-center">
                  <div className="bg-foreground text-background rounded-full py-2 px-6 inline-block">
                    <p className="font-bold text-sm">{testimonialForm.name || "Nome do Cliente"}</p>
                    {testimonialForm.profession && <p className="text-xs opacity-80">{testimonialForm.profession}</p>}
                  </div>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowTestimonialDialog(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleSaveTestimonial} className="bg-empire-gold hover:bg-empire-gold/90">
              Salvar Depoimento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog para criar/editar notificação de compra */}
      <Dialog open={showNotificationDialog} onOpenChange={setShowNotificationDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{editingNotification ? "Editar Notificação" : "Nova Notificação de Compra"}</DialogTitle>
            <DialogDescription>
              {editingNotification ? "Atualize os dados da notificação" : "Configure uma notificação que aparecerá no checkout"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="notification-name">Nome do Cliente *</Label>
              <Input
                id="notification-name"
                value={notificationForm.customerName}
                onChange={(e) => setNotificationForm({ ...notificationForm, customerName: e.target.value })}
                placeholder="Ex: João Silva"
              />
              <p className="text-xs text-muted-foreground">
                Nome que aparecerá na notificação
              </p>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="notification-text">Texto da Notificação *</Label>
              <Input
                id="notification-text"
                value={notificationForm.notificationText}
                onChange={(e) => setNotificationForm({ ...notificationForm, notificationText: e.target.value })}
                placeholder="Ex: acabou de comprar este produto"
              />
              <p className="text-xs text-muted-foreground">
                Texto que aparecerá após o nome do cliente
              </p>
            </div>

            {/* Prévia */}
            <div className="mt-4 p-4 bg-muted/50 rounded-lg border">
              <p className="text-sm font-medium mb-3">Prévia:</p>
              <div className="bg-background rounded-lg p-3 shadow-md border border-border">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-empire-gold flex items-center justify-center text-white font-bold text-sm">
                    {notificationForm.customerName ? notificationForm.customerName.charAt(0).toUpperCase() : "J"}
                  </div>
                  <div className="flex-1 text-sm">
                    <span className="font-semibold">{notificationForm.customerName || "João Silva"}</span>
                    {" "}
                    <span className="text-muted-foreground">{notificationForm.notificationText || "acabou de comprar este produto"}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowNotificationDialog(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleSaveNotification} className="bg-empire-gold hover:bg-empire-gold/90">
              Salvar Notificação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog para importar depoimentos */}
      <Dialog open={showImportTestimonialsDialog} onOpenChange={setShowImportTestimonialsDialog}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Importar Depoimentos</DialogTitle>
            <DialogDescription>
              Selecione um checkout e escolha os depoimentos para importar
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Selecione o checkout de origem</Label>
              <Select
                value={importSourceCheckoutId}
                onValueChange={(value) => {
                  setImportSourceCheckoutId(value);
                  loadSourceTestimonials(value);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um checkout" />
                </SelectTrigger>
                <SelectContent>
                  {availableCheckouts
                    .filter(c => c.id !== checkoutId)
                    .map((checkout) => (
                      <SelectItem key={checkout.id} value={checkout.id}>
                        {checkout.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {sourceTestimonials.length > 0 && (
              <div className="space-y-2">
                <Label>Selecione os depoimentos ({selectedTestimonialIds.length} selecionado(s))</Label>
                <div className="space-y-2 max-h-60 overflow-y-auto border rounded-lg p-2">
                  {sourceTestimonials.map((testimonial) => (
                    <label key={testimonial.id} className="flex items-start gap-3 p-2 hover:bg-muted/50 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedTestimonialIds.includes(testimonial.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedTestimonialIds([...selectedTestimonialIds, testimonial.id]);
                          } else {
                            setSelectedTestimonialIds(selectedTestimonialIds.filter(id => id !== testimonial.id));
                          }
                        }}
                        className="mt-1"
                      />
                      <div className="flex-1">
                        <p className="font-medium text-sm">{testimonial.name}</p>
                        {testimonial.profession && <p className="text-xs text-muted-foreground">{testimonial.profession}</p>}
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{testimonial.text}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {importSourceCheckoutId && sourceTestimonials.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                Este checkout não possui depoimentos.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowImportTestimonialsDialog(false)}>
              Cancelar
            </Button>
            <Button 
              type="button" 
              onClick={handleImportTestimonials} 
              disabled={selectedTestimonialIds.length === 0 || loadingImport}
              className="bg-empire-gold hover:bg-empire-gold/90"
            >
              {loadingImport ? "Importando..." : `Importar ${selectedTestimonialIds.length} Depoimento(s)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog para importar notificações */}
      <Dialog open={showImportNotificationsDialog} onOpenChange={setShowImportNotificationsDialog}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Importar Notificações</DialogTitle>
            <DialogDescription>
              Selecione um checkout e escolha as notificações para importar
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Selecione o checkout de origem</Label>
              <Select
                value={importSourceCheckoutId}
                onValueChange={(value) => {
                  setImportSourceCheckoutId(value);
                  loadSourceNotifications(value);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um checkout" />
                </SelectTrigger>
                <SelectContent>
                  {availableCheckouts
                    .filter(c => c.id !== checkoutId)
                    .map((checkout) => (
                      <SelectItem key={checkout.id} value={checkout.id}>
                        {checkout.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {sourceNotifications.length > 0 && (
              <div className="space-y-2">
                <Label>Selecione as notificações ({selectedNotificationIds.length} selecionada(s))</Label>
                <div className="space-y-2 max-h-60 overflow-y-auto border rounded-lg p-2">
                  {sourceNotifications.map((notification) => (
                    <label key={notification.id} className="flex items-start gap-3 p-2 hover:bg-muted/50 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedNotificationIds.includes(notification.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedNotificationIds([...selectedNotificationIds, notification.id]);
                          } else {
                            setSelectedNotificationIds(selectedNotificationIds.filter(id => id !== notification.id));
                          }
                        }}
                        className="mt-1"
                      />
                      <div className="flex-1">
                        <p className="font-medium text-sm">{notification.customer_name}</p>
                        <p className="text-xs text-muted-foreground">{notification.notification_text}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {importSourceCheckoutId && sourceNotifications.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                Este checkout não possui notificações.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowImportNotificationsDialog(false)}>
              Cancelar
            </Button>
            <Button 
              type="button" 
              onClick={handleImportNotifications} 
              disabled={selectedNotificationIds.length === 0 || loadingImport}
              className="bg-empire-gold hover:bg-empire-gold/90"
            >
              {loadingImport ? "Importando..." : `Importar ${selectedNotificationIds.length} Notificação(ões)`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
};

export default CreateCheckout;
export const Route = createFileRoute("/_authenticated/dashboard/checkout/$checkoutId")({
  ssr: false,
  head: () => ({ meta: [{ title: "Editar checkout | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Editar checkout | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: CreateCheckout,
});
