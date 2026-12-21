import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "@/lib/navigation";
import { TrendingUp, Plus, Trash2, ArrowLeft, GripVertical, ShoppingCart, ArrowLeftCircle, Upload, X, Copy, Pencil, Search, ChevronUp, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { ExitPopupsManager } from "@/components/checkout/ExitPopupsManager";
import { supabase } from "@/integrations/supabase/client";
import { convertImageToWebP } from "@/lib/imageOptimization";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Separator } from "@/components/ui/separator";
import PageTransition from "@/components/PageTransition";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet";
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

interface Checkout {
  id: string;
  name: string;
  product_image_url?: string | null;
  logo_url?: string | null;
  is_international?: boolean | null;
  stripe_currency?: string | null;
}

interface Upsell {
  id: string;
  title: string;
  product_url: string;
  condition: string;
  delay_seconds: number;
  display_order: number;
  active: boolean;
  checkout_id: string;
}

interface OrderBump {
  id: string;
  name: string;
  value: number;
  description: string | null;
  icon: string | null;
  active: boolean;
  checkout_id: string;
  price_trigger_active: boolean;
  anchor_price: number | null;
  display_order: number;
}

interface BackRedirect {
  id: string;
  redirect_url: string;
  active: boolean;
  checkout_id: string;
}

const Funnel = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const initialLoadRef = useRef(true);
  const [checkouts, setCheckouts] = useState<Checkout[]>([]);
  
  // Upsells
  const [upsells, setUpsells] = useState<Upsell[]>([]);
  const [newUpsell, setNewUpsell] = useState({
    title: "",
    product_url: "",
    condition: "after_payment",
    delay_seconds: 0,
    checkout_id: "",
  });
  
  // OrderBumps
  const [orderBumps, setOrderBumps] = useState<OrderBump[]>([]);
  const [orderBumpSearch, setOrderBumpSearch] = useState("");
  const [orderBumpsVisible, setOrderBumpsVisible] = useState(10);
  const [newOrderBump, setNewOrderBump] = useState({
    name: "",
    value: "",
    description: "",
    icon: "",
    checkout_id: "",
    price_trigger_active: false,
    anchor_price: "",
  });
  const [uploadingImage, setUploadingImage] = useState(false);
  
  // BackRedirects
  const [backRedirects, setBackRedirects] = useState<BackRedirect[]>([]);
  const [newBackRedirect, setNewBackRedirect] = useState({
    redirect_url: "",
    checkout_id: "",
  });

  // Duplicate OrderBump Dialog
  const [showDuplicateDialog, setShowDuplicateDialog] = useState(false);
  const [duplicatingOrderBump, setDuplicatingOrderBump] = useState<OrderBump | null>(null);
  const [duplicateTargetCheckoutId, setDuplicateTargetCheckoutId] = useState("");

  // Edit Dialogs
  const [showEditUpsellDialog, setShowEditUpsellDialog] = useState(false);
  const [editingUpsell, setEditingUpsell] = useState<Upsell | null>(null);
  
  const [showEditOrderBumpDialog, setShowEditOrderBumpDialog] = useState(false);
  const [editingOrderBump, setEditingOrderBump] = useState<OrderBump | null>(null);
  const [editingOrderBumpIcon, setEditingOrderBumpIcon] = useState("");
  const [editingOrderBumpPriceTrigger, setEditingOrderBumpPriceTrigger] = useState({
    active: false,
    anchor_price: "",
  });
  const [uploadingEditImage, setUploadingEditImage] = useState(false);
  
  const [showEditBackRedirectDialog, setShowEditBackRedirectDialog] = useState(false);
  const [editingBackRedirect, setEditingBackRedirect] = useState<BackRedirect | null>(null);

  // Delete confirmation states
  const [deleteOrderBumpId, setDeleteOrderBumpId] = useState<string | null>(null);
  const [deleteUpsellId, setDeleteUpsellId] = useState<string | null>(null);
  const [deleteBackRedirectId, setDeleteBackRedirectId] = useState<string | null>(null);

  // Drag and drop state
  const [draggedBumpId, setDraggedBumpId] = useState<string | null>(null);

  // Format a value with the checkout's currency (international vs Kz)
  const formatBumpAmount = (checkoutId: string | undefined, value: number) => {
    const co = checkouts.find(c => c.id === checkoutId);
    if (co?.is_international) {
      const currency = (co.stripe_currency || 'USD').toUpperCase();
      try {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'code' }).format(value || 0);
      } catch {
        return `${(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ${currency}`;
      }
    }
    return `${(value || 0).toLocaleString('pt-AO')} Kz`;
  };

  const getBumpCurrencyLabel = (checkoutId: string | undefined) => {
    const co = checkouts.find(c => c.id === checkoutId);
    if (co?.is_international) return (co.stripe_currency || 'USD').toUpperCase();
    return 'Kz';
  };

  const handleReorderBumps = async (checkoutId: string, reorderedBumps: OrderBump[]) => {
    // Optimistic update
    setOrderBumps(prev => {
      const otherBumps = prev.filter(b => b.checkout_id !== checkoutId);
      return [...otherBumps, ...reorderedBumps];
    });

    // Persist to DB
    try {
      await Promise.all(
        reorderedBumps.map((bump, index) =>
          supabase.from("orderbumps").update({ display_order: index }).eq("id", bump.id)
        )
      );
    } catch (error: any) {
      toast({ title: "Erro ao reordenar", description: error.message, variant: "destructive" });
      loadData();
    }
  };

  useEffect(() => {
    if (user?.id) {
      loadData();
    }
  }, [user?.id]);

  const loadData = async () => {
    if (!user?.id) return;
    
    try {
      if (initialLoadRef.current) setLoading(true);
      
      // Load checkouts
      const { data: checkoutsData } = await supabase
        .from("checkouts")
        .select("id, name, product_image_url, logo_url, is_international, stripe_currency")
        .eq("user_id", user.id);
      
      if (checkoutsData) setCheckouts(checkoutsData);

      // Load Upsells
      const { data: upsellsData } = await supabase
        .from("upsells")
        .select("*")
        .eq("user_id", user?.id)
        .order("display_order", { ascending: true });
      
      if (upsellsData) setUpsells(upsellsData);

      // Load OrderBumps
      const { data: orderBumpsData } = await supabase
        .from("orderbumps")
        .select("*")
        .eq("user_id", user?.id)
        .order("display_order", { ascending: true });
      
      if (orderBumpsData) setOrderBumps(orderBumpsData);

      // Load BackRedirects
      const { data: backRedirectsData } = await supabase
        .from("backredirects")
        .select("*")
        .eq("user_id", user?.id)
        .order("created_at", { ascending: false });
      
      if (backRedirectsData) setBackRedirects(backRedirectsData);
      
    } catch (error: any) {
      toast({
        title: "Erro ao carregar dados do funil",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      initialLoadRef.current = false;
    }
  };

  const handleAddUpsell = async () => {
    if (!newUpsell.title.trim() || !newUpsell.product_url.trim() || !newUpsell.checkout_id) {
      toast({
        title: "Erro",
        description: "Preencha todos os campos obrigatórios",
        variant: "destructive",
      });
      return;
    }

    try {
      const maxOrder = Math.max(...upsells.map(u => u.display_order), -1);
      await supabase.from("upsells").insert({
        user_id: user?.id,
        title: newUpsell.title,
        product_url: newUpsell.product_url,
        condition: newUpsell.condition,
        delay_seconds: newUpsell.delay_seconds,
        checkout_id: newUpsell.checkout_id,
        display_order: maxOrder + 1,
      });
      
      setNewUpsell({
        title: "",
        product_url: "",
        condition: "after_payment",
        delay_seconds: 0,
        checkout_id: "",
      });
      toast({
        title: "Upsell adicionado",
        description: "Upsell configurado com sucesso",
      });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao adicionar upsell",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDeleteUpsell = async (id: string) => {
    try {
      await supabase.from("upsells").delete().eq("id", id);
      toast({
        title: "Upsell removido",
        description: "Upsell deletado com sucesso",
      });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao remover upsell",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleToggleUpsell = async (id: string, active: boolean) => {
    setUpsells(prev => prev.map(u => u.id === id ? { ...u, active } : u));
    try {
      await supabase.from("upsells").update({ active }).eq("id", id);
      toast({ title: active ? "Upsell ativado" : "Upsell desativado" });
    } catch (error: any) {
      setUpsells(prev => prev.map(u => u.id === id ? { ...u, active: !active } : u));
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast({
        title: "Erro",
        description: "Por favor, selecione apenas arquivos de imagem",
        variant: "destructive",
      });
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Erro",
        description: "A imagem deve ter no máximo 5MB",
        variant: "destructive",
      });
      return;
    }

    try {
      setUploadingImage(true);

      const optimized = await convertImageToWebP(file);
      const fileExt = optimized.name.split('.').pop();
      const fileName = `${user?.id}-${crypto.randomUUID()}.${fileExt}`;
      const filePath = `orderbumps/${user?.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('uploads')
        .upload(filePath, optimized, { contentType: optimized.type, cacheControl: '3600', upsert: false });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('uploads')
        .getPublicUrl(filePath);

      setNewOrderBump({ ...newOrderBump, icon: publicUrl });
      
      toast({
        title: "Imagem carregada",
        description: "Imagem do OrderBump carregada com sucesso",
      });
    } catch (error: any) {
      toast({
        title: "Erro ao carregar imagem",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddOrderBump = async () => {
    if (!newOrderBump.name.trim() || !newOrderBump.value || !newOrderBump.checkout_id) {
      toast({
        title: "Erro",
        description: "Preencha todos os campos obrigatórios",
        variant: "destructive",
      });
      return;
    }

    try {
      await supabase.from("orderbumps").insert({
        user_id: user?.id,
        name: newOrderBump.name,
        value: parseFloat(newOrderBump.value),
        description: newOrderBump.description || null,
        icon: newOrderBump.icon || null,
        checkout_id: newOrderBump.checkout_id,
        price_trigger_active: newOrderBump.price_trigger_active,
        anchor_price: newOrderBump.price_trigger_active && newOrderBump.anchor_price ? parseFloat(newOrderBump.anchor_price) : null,
      });
      
      setNewOrderBump({
        name: "",
        value: "",
        description: "",
        icon: "",
        checkout_id: "",
        price_trigger_active: false,
        anchor_price: "",
      });
      toast({
        title: "OrderBump adicionado",
        description: "OrderBump configurado com sucesso",
      });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao adicionar orderbump",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDeleteOrderBump = async (id: string) => {
    try {
      await supabase.from("orderbumps").delete().eq("id", id);
      toast({
        title: "OrderBump removido",
        description: "OrderBump deletado com sucesso",
      });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao remover orderbump",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleToggleOrderBump = async (id: string, active: boolean) => {
    setOrderBumps(prev => prev.map(b => b.id === id ? { ...b, active } : b));
    try {
      await supabase.from("orderbumps").update({ active }).eq("id", id);
      toast({ title: active ? "Order Bump ativado" : "Order Bump desativado" });
    } catch (error: any) {
      setOrderBumps(prev => prev.map(b => b.id === id ? { ...b, active: !active } : b));
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    }
  };

  const handleOpenDuplicateDialog = (orderBump: OrderBump) => {
    setDuplicatingOrderBump(orderBump);
    setDuplicateTargetCheckoutId("");
    setShowDuplicateDialog(true);
  };

  const handleDuplicateOrderBump = async () => {
    if (!duplicatingOrderBump || !duplicateTargetCheckoutId) {
      toast({
        title: "Erro",
        description: "Selecione o checkout de destino",
        variant: "destructive",
      });
      return;
    }

    try {
      const { error } = await supabase.from("orderbumps").insert({
        user_id: user?.id,
        name: duplicatingOrderBump.name,
        value: duplicatingOrderBump.value,
        description: duplicatingOrderBump.description,
        icon: duplicatingOrderBump.icon,
        checkout_id: duplicateTargetCheckoutId,
        active: true,
        price_trigger_active: duplicatingOrderBump.price_trigger_active,
        anchor_price: duplicatingOrderBump.anchor_price,
      });

      if (error) throw error;

      toast({
        title: "Sucesso",
        description: "OrderBump duplicado com sucesso",
      });

      setShowDuplicateDialog(false);
      setDuplicatingOrderBump(null);
      setDuplicateTargetCheckoutId("");
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao duplicar OrderBump",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleAddBackRedirect = async () => {
    if (!newBackRedirect.redirect_url.trim() || !newBackRedirect.checkout_id) {
      toast({
        title: "Erro",
        description: "Preencha todos os campos obrigatórios",
        variant: "destructive",
      });
      return;
    }

    try {
      await supabase.from("backredirects").insert({
        user_id: user?.id,
        redirect_url: newBackRedirect.redirect_url,
        checkout_id: newBackRedirect.checkout_id,
      });
      
      setNewBackRedirect({
        redirect_url: "",
        checkout_id: "",
      });
      toast({
        title: "BackRedirect adicionado",
        description: "BackRedirect configurado com sucesso",
      });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao adicionar backredirect",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDeleteBackRedirect = async (id: string) => {
    try {
      await supabase.from("backredirects").delete().eq("id", id);
      toast({
        title: "BackRedirect removido",
        description: "BackRedirect deletado com sucesso",
      });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao remover backredirect",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleToggleBackRedirect = async (id: string, active: boolean) => {
    setBackRedirects(prev => prev.map(b => b.id === id ? { ...b, active } : b));
    try {
      await supabase.from("backredirects").update({ active }).eq("id", id);
      toast({ title: active ? "Back Redirect ativado" : "Back Redirect desativado" });
    } catch (error: any) {
      setBackRedirects(prev => prev.map(b => b.id === id ? { ...b, active: !active } : b));
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    }
  };

  // Edit handlers
  const handleOpenEditUpsell = (upsell: Upsell) => {
    setEditingUpsell({ ...upsell });
    setShowEditUpsellDialog(true);
  };

  const handleSaveUpsell = async () => {
    if (!editingUpsell) return;
    
    try {
      const { error } = await supabase.from("upsells").update({
        title: editingUpsell.title,
        product_url: editingUpsell.product_url,
        condition: editingUpsell.condition,
        delay_seconds: editingUpsell.delay_seconds,
        checkout_id: editingUpsell.checkout_id,
      }).eq("id", editingUpsell.id);

      if (error) throw error;

      toast({ title: "Upsell atualizado com sucesso" });
      setShowEditUpsellDialog(false);
      setEditingUpsell(null);
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao atualizar upsell",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleOpenEditOrderBump = (orderBump: OrderBump) => {
    setEditingOrderBump({ ...orderBump });
    setEditingOrderBumpIcon(orderBump.icon || "");
    setEditingOrderBumpPriceTrigger({
      active: orderBump.price_trigger_active || false,
      anchor_price: orderBump.anchor_price?.toString() || "",
    });
    setShowEditOrderBumpDialog(true);
  };

  const handleEditImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({
        title: "Erro",
        description: "Por favor, selecione apenas arquivos de imagem",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Erro",
        description: "A imagem deve ter no máximo 5MB",
        variant: "destructive",
      });
      return;
    }

    try {
      setUploadingEditImage(true);

      const optimized = await convertImageToWebP(file);
      const fileExt = optimized.name.split('.').pop();
      const fileName = `${user?.id}-${crypto.randomUUID()}.${fileExt}`;
      const filePath = `orderbumps/${user?.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('uploads')
        .upload(filePath, optimized, { contentType: optimized.type, cacheControl: '3600', upsert: false });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('uploads')
        .getPublicUrl(filePath);

      setEditingOrderBumpIcon(publicUrl);
      
      toast({ title: "Imagem carregada com sucesso" });
    } catch (error: any) {
      toast({
        title: "Erro ao carregar imagem",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setUploadingEditImage(false);
    }
  };

  const handleSaveOrderBump = async () => {
    if (!editingOrderBump) return;
    
    try {
      const { error } = await supabase.from("orderbumps").update({
        name: editingOrderBump.name,
        value: editingOrderBump.value,
        description: editingOrderBump.description,
        icon: editingOrderBumpIcon || null,
        checkout_id: editingOrderBump.checkout_id,
        price_trigger_active: editingOrderBumpPriceTrigger.active,
        anchor_price: editingOrderBumpPriceTrigger.active && editingOrderBumpPriceTrigger.anchor_price 
          ? parseFloat(editingOrderBumpPriceTrigger.anchor_price) 
          : null,
      }).eq("id", editingOrderBump.id);

      if (error) throw error;

      toast({ title: "OrderBump atualizado com sucesso" });
      setShowEditOrderBumpDialog(false);
      setEditingOrderBump(null);
      setEditingOrderBumpIcon("");
      setEditingOrderBumpPriceTrigger({ active: false, anchor_price: "" });
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao atualizar orderbump",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleOpenEditBackRedirect = (backRedirect: BackRedirect) => {
    setEditingBackRedirect({ ...backRedirect });
    setShowEditBackRedirectDialog(true);
  };

  const handleSaveBackRedirect = async () => {
    if (!editingBackRedirect) return;
    
    try {
      const { error } = await supabase.from("backredirects").update({
        redirect_url: editingBackRedirect.redirect_url,
        checkout_id: editingBackRedirect.checkout_id,
      }).eq("id", editingBackRedirect.id);

      if (error) throw error;

      toast({ title: "BackRedirect atualizado com sucesso" });
      setShowEditBackRedirectDialog(false);
      setEditingBackRedirect(null);
      loadData();
    } catch (error: any) {
      toast({
        title: "Erro ao atualizar backredirect",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  if (loading && initialLoadRef.current) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <p className="text-muted-foreground">Carregando funil...</p>
      </div>
    );
  }

  return (
    <PageTransition className="space-y-6">
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate("/dashboard")}
          className="gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Button>
        <div>
          <h1 className="text-3xl font-bold text-empire-gold">Funil de Vendas</h1>
          <p className="text-muted-foreground">Configure upsells, orderbumps e redirecionamentos</p>
        </div>
      </div>

      <div className="space-y-6">
        {/* Upsells */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-empire-gold" />
              <CardTitle>Upsells</CardTitle>
            </div>
            <CardDescription>
              Adicione páginas de upsell para aumentar o valor médio do pedido
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="upsell-title">Título</Label>
                  <Input
                    id="upsell-title"
                    placeholder="Ex: Oferta Especial"
                    value={newUpsell.title}
                    onChange={(e) => setNewUpsell({ ...newUpsell, title: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="upsell-url">URL do Produto</Label>
                  <Input
                    id="upsell-url"
                    placeholder="https://..."
                    value={newUpsell.product_url}
                    onChange={(e) => setNewUpsell({ ...newUpsell, product_url: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="upsell-checkout">Checkout</Label>
                  <Select
                    value={newUpsell.checkout_id}
                    onValueChange={(value) => setNewUpsell({ ...newUpsell, checkout_id: value })}
                  >
                    <SelectTrigger id="upsell-checkout">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {checkouts.map((checkout) => (
                        <SelectItem key={checkout.id} value={checkout.id}>
                          {checkout.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="upsell-delay">Delay (segundos)</Label>
                  <Input
                    id="upsell-delay"
                    type="number"
                    placeholder="0"
                    value={newUpsell.delay_seconds}
                    onChange={(e) => setNewUpsell({ ...newUpsell, delay_seconds: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </div>
              <Button onClick={handleAddUpsell} className="gap-2 w-full md:w-auto">
                <Plus className="w-4 h-4" />
                Adicionar Upsell
              </Button>
            </div>

            <Separator />

            <div className="space-y-3">
              {upsells.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Nenhum upsell configurado
                </p>
              ) : (
                upsells.map((upsell) => (
                  <div
                    key={upsell.id}
                    className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 border rounded-lg"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <GripVertical className="w-5 h-5 text-muted-foreground cursor-move flex-shrink-0 hidden sm:block" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium">{upsell.title}</p>
                        <p className="text-sm text-muted-foreground truncate">{upsell.product_url}</p>
                        <p className="text-xs text-muted-foreground">
                          Checkout: {checkouts.find(c => c.id === upsell.checkout_id)?.name || "N/A"} • 
                          Delay: {upsell.delay_seconds}s
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap justify-start sm:justify-end">
                      <Switch
                        checked={upsell.active}
                        onCheckedChange={(checked) => handleToggleUpsell(upsell.id, checked)}
                      />
                      <Badge variant={upsell.active ? "outline" : "secondary"}>
                        {upsell.active ? "Ativo" : "Inativo"}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEditUpsell(upsell)}
                        title="Editar"
                      >
                        <Pencil className="w-4 h-4 text-empire-gold" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteUpsellId(upsell.id)}
                      >
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* OrderBumps */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-empire-gold" />
              <CardTitle>OrderBumps</CardTitle>
            </div>
            <CardDescription>
              Adicione produtos extras diretamente no checkout
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="bump-image">Imagem do Produto</Label>
                  <div className="flex flex-col gap-2">
                    {newOrderBump.icon ? (
                      <div className="relative w-full h-20 border rounded-lg overflow-hidden">
                        <img 
                          src={newOrderBump.icon} 
                          alt="Preview" 
                          className="w-full h-full object-cover"
                        />
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          className="absolute top-1 right-1"
                          onClick={() => setNewOrderBump({ ...newOrderBump, icon: "" })}
                        >
                          <X className="w-3 h-3" />
                        </Button>
                      </div>
                    ) : (
                      <label htmlFor="bump-image-upload" className="cursor-pointer">
                        <div className="flex items-center justify-center gap-2 w-full h-20 border-2 border-dashed rounded-lg hover:border-empire-gold transition-colors">
                          {uploadingImage ? (
                            <p className="text-sm text-muted-foreground">Carregando...</p>
                          ) : (
                            <>
                              <Upload className="w-4 h-4 text-muted-foreground" />
                              <span className="text-sm text-muted-foreground">Upload</span>
                            </>
                          )}
                        </div>
                        <input
                          id="bump-image-upload"
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleImageUpload}
                          disabled={uploadingImage}
                        />
                      </label>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bump-name">Nome do Produto</Label>
                  <Input
                    id="bump-name"
                    placeholder="Ex: Bônus Digital"
                    value={newOrderBump.name}
                    onChange={(e) => setNewOrderBump({ ...newOrderBump, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bump-value">Valor Adicional</Label>
                  <Input
                    id="bump-value"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={newOrderBump.value}
                    onChange={(e) => setNewOrderBump({ ...newOrderBump, value: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bump-checkout">Checkout</Label>
                  <Select
                    value={newOrderBump.checkout_id}
                    onValueChange={(value) => setNewOrderBump({ ...newOrderBump, checkout_id: value })}
                  >
                    <SelectTrigger id="bump-checkout">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {checkouts.map((checkout) => (
                        <SelectItem key={checkout.id} value={checkout.id}>
                          {checkout.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bump-description">Descrição</Label>
                  <Input
                    id="bump-description"
                    placeholder="Breve descrição"
                    value={newOrderBump.description}
                    onChange={(e) => setNewOrderBump({ ...newOrderBump, description: e.target.value })}
                  />
                </div>
              </div>
              
              {/* Gatilho de Preços */}
              <div className="p-4 border rounded-lg bg-muted/30 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label htmlFor="bump-price-trigger">Gatilho de Preços</Label>
                    <p className="text-sm text-muted-foreground">
                      Exibe preço de ancoragem riscado
                    </p>
                  </div>
                  <Switch 
                    id="bump-price-trigger"
                    checked={newOrderBump.price_trigger_active}
                    onCheckedChange={(checked) => setNewOrderBump({ ...newOrderBump, price_trigger_active: checked })}
                  />
                </div>
                
                {newOrderBump.price_trigger_active && (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="bump-anchor-price">Preço De: ({getBumpCurrencyLabel(newOrderBump.checkout_id)})</Label>
                        <Input
                          id="bump-anchor-price"
                          type="number"
                          step="0.01"
                          value={newOrderBump.anchor_price}
                          onChange={(e) => setNewOrderBump({ ...newOrderBump, anchor_price: e.target.value })}
                          placeholder="99000"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Por apenas: ({getBumpCurrencyLabel(newOrderBump.checkout_id)})</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={newOrderBump.value}
                          onChange={(e) => setNewOrderBump({ ...newOrderBump, value: e.target.value })}
                          placeholder="49000"
                        />
                      </div>
                    </div>
                    
                    {/* Prévia do gatilho */}
                    <div className="p-3 bg-background rounded-lg border">
                      <p className="text-xs font-medium mb-2 text-muted-foreground">Prévia:</p>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-red-500 line-through font-semibold">
                          {formatBumpAmount(newOrderBump.checkout_id, parseFloat(newOrderBump.anchor_price) || 0)}
                        </span>
                        <span className="text-muted-foreground text-sm">por apenas</span>
                        <span className="text-lg font-bold text-green-600">
                          {formatBumpAmount(newOrderBump.checkout_id, parseFloat(newOrderBump.value) || 0)}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
              
              <Button onClick={handleAddOrderBump} className="gap-2 w-full md:w-auto">
                <Plus className="w-4 h-4" />
                Adicionar OrderBump
              </Button>
            </div>

            <Separator />

            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Pesquisar checkout ou orderbump..."
                value={orderBumpSearch}
                onChange={(e) => setOrderBumpSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="space-y-3">
              {orderBumps.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Nenhum orderbump configurado
                </p>
              ) : (
                <Accordion type="multiple" className="space-y-3">
                  {checkouts
                    .filter(checkout => {
                      const searchLower = orderBumpSearch.toLowerCase();
                      const checkoutBumpsForSearch = orderBumps.filter(b => b.checkout_id === checkout.id);
                      const matchesCheckout = !orderBumpSearch || checkout.name.toLowerCase().includes(searchLower);
                      const matchesBump = !orderBumpSearch || checkoutBumpsForSearch.some(b => b.name.toLowerCase().includes(searchLower));
                      return (matchesCheckout || matchesBump) && checkoutBumpsForSearch.length > 0;
                    })
                    .map(checkout => {
                      const allCheckoutBumps = orderBumps.filter(b => b.checkout_id === checkout.id);
                      const searchLower = orderBumpSearch.toLowerCase();
                      const matchesCheckout = !orderBumpSearch || checkout.name.toLowerCase().includes(searchLower);
                      // If search matches checkout name or no search, show all bumps; otherwise filter by bump name
                      const checkoutBumps = (!orderBumpSearch || matchesCheckout)
                        ? allCheckoutBumps
                        : allCheckoutBumps.filter(b => b.name.toLowerCase().includes(searchLower));
                      const activeBumps = checkoutBumps.filter(b => b.active).length;
                      const inactiveBumps = checkoutBumps.length - activeBumps;
                      return (
                        <AccordionItem key={checkout.id} value={checkout.id} className="border rounded-lg overflow-hidden">
                          <AccordionTrigger className="px-4 py-3 hover:no-underline hover:bg-muted/30">
                            <div className="flex items-center gap-3 flex-1 min-w-0 text-left flex-wrap">
                              <div className="flex items-center gap-3 min-w-0">
                                {(checkout.logo_url || checkout.product_image_url) && (
                                  <div className="w-9 h-9 shrink-0 rounded-full overflow-hidden border">
                                    <img src={checkout.logo_url || checkout.product_image_url!} alt={checkout.name} className="w-full h-full object-cover" />
                                  </div>
                                )}
                                <span className="font-semibold truncate max-w-[150px] sm:max-w-[250px]">{checkout.name}</span>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <Badge variant="outline" className="text-[11px] px-2 py-0 text-muted-foreground border-border">
                                  {checkoutBumps.length} bump{checkoutBumps.length !== 1 ? 's' : ''}
                                </Badge>
                                {inactiveBumps > 0 && (
                                  <Badge variant="outline" className="text-[11px] px-2 py-0 text-red-400 border-red-500/40">
                                    {inactiveBumps} inativo{inactiveBumps !== 1 ? 's' : ''}
                                  </Badge>
                                )}
                                <Badge variant="outline" className="text-[11px] px-2 py-0 text-emerald-400 border-emerald-500/40">
                                  {activeBumps} ativo{activeBumps !== 1 ? 's' : ''}
                                </Badge>
                              </div>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent className="px-4 pb-4 pt-1 space-y-3">
                            {checkoutBumps.map((bump, bumpIndex) => (
                              <div
                                key={bump.id}
                                draggable
                                onDragStart={() => setDraggedBumpId(bump.id)}
                                onDragEnd={() => setDraggedBumpId(null)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={() => {
                                  if (!draggedBumpId || draggedBumpId === bump.id) return;
                                  const fromIndex = checkoutBumps.findIndex(b => b.id === draggedBumpId);
                                  const toIndex = bumpIndex;
                                  if (fromIndex === -1) return;
                                  const reordered = [...checkoutBumps];
                                  const [moved] = reordered.splice(fromIndex, 1);
                                  reordered.splice(toIndex, 0, moved);
                                  const updated = reordered.map((b, i) => ({ ...b, display_order: i }));
                                  handleReorderBumps(checkout.id, updated);
                                  setDraggedBumpId(null);
                                }}
                                className={`flex flex-col gap-3 p-3 sm:p-4 border rounded-lg transition-opacity ${
                                  draggedBumpId === bump.id ? 'opacity-50' : ''
                                }`}
                              >
                                {/* Top row: drag/move + image + info */}
                                <div className="flex items-start gap-3 min-w-0">
                                  {/* Desktop: drag handle */}
                                  <GripVertical className="w-4 h-4 text-muted-foreground cursor-grab active:cursor-grabbing shrink-0 mt-1 hidden sm:block" />
                                  {/* Mobile: up/down buttons */}
                                  <div className="flex flex-col gap-0.5 shrink-0 sm:hidden">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6"
                                      disabled={bumpIndex === 0}
                                      onClick={() => {
                                        const reordered = [...checkoutBumps];
                                        [reordered[bumpIndex - 1], reordered[bumpIndex]] = [reordered[bumpIndex], reordered[bumpIndex - 1]];
                                        handleReorderBumps(checkout.id, reordered.map((b, i) => ({ ...b, display_order: i })));
                                      }}
                                    >
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6"
                                      disabled={bumpIndex === checkoutBumps.length - 1}
                                      onClick={() => {
                                        const reordered = [...checkoutBumps];
                                        [reordered[bumpIndex], reordered[bumpIndex + 1]] = [reordered[bumpIndex + 1], reordered[bumpIndex]];
                                        handleReorderBumps(checkout.id, reordered.map((b, i) => ({ ...b, display_order: i })));
                                      }}
                                    >
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    </Button>
                                  </div>
                                  {bump.icon && (
                                    <div className="w-12 h-12 shrink-0 rounded-lg overflow-hidden border">
                                      <img 
                                        src={bump.icon} 
                                        alt={bump.name}
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                  )}
                                  <div className="flex-1 min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <p className="font-medium text-sm sm:text-base">{bump.name}</p>
                                      {bump.price_trigger_active && (
                                        <Badge variant="outline" className="text-[11px] px-1.5 py-0 bg-yellow-500/10 text-yellow-600 border-yellow-500/30">
                                          Gatilho
                                        </Badge>
                                      )}
                                    </div>
                                    {bump.price_trigger_active && bump.anchor_price ? (
                                      <p className="text-xs sm:text-sm">
                                        <span className="text-destructive line-through">
                                          {formatBumpAmount(bump.checkout_id, bump.anchor_price)}
                                        </span>
                                        <span className="text-muted-foreground"> → </span>
                                        <span className="font-semibold text-primary">
                                          {formatBumpAmount(bump.checkout_id, bump.value)}
                                        </span>
                                      </p>
                                    ) : (
                                      <p className="text-xs sm:text-sm text-muted-foreground">
                                        {formatBumpAmount(bump.checkout_id, bump.value)}
                                      </p>
                                    )}
                                    {bump.description && (
                                      <p className="text-xs text-muted-foreground line-clamp-1">{bump.description}</p>
                                    )}
                                  </div>
                                </div>
                                {/* Bottom row: actions */}
                                <div className="flex items-center justify-between pl-7">
                                  <div className="flex items-center gap-2">
                                    <Switch
                                      checked={bump.active}
                                      onCheckedChange={(checked) => handleToggleOrderBump(bump.id, checked)}
                                    />
                                    <span className={`text-xs font-medium ${bump.active ? 'text-emerald-400' : 'text-muted-foreground'}`}>
                                      {bump.active ? "Ativo" : "Inativo"}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-0.5">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      onClick={() => handleOpenEditOrderBump(bump)}
                                      title="Editar"
                                    >
                                      <Pencil className="w-3.5 h-3.5 text-primary" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      onClick={() => handleOpenDuplicateDialog(bump)}
                                      title="Duplicar"
                                    >
                                      <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      onClick={() => setDeleteOrderBumpId(bump.id)}
                                      title="Eliminar"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 text-destructive" />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </AccordionContent>
                        </AccordionItem>
                      );
                    })}
                </Accordion>
              )}
            </div>
          </CardContent>
        </Card>

        {/* BackRedirects */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <ArrowLeftCircle className="w-5 h-5 text-empire-gold" />
              <CardTitle>BackRedirect</CardTitle>
            </div>
            <CardDescription>
              Redirecione clientes que tentam voltar no navegador
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="redirect-url">URL de Redirecionamento</Label>
                  <Input
                    id="redirect-url"
                    placeholder="https://..."
                    value={newBackRedirect.redirect_url}
                    onChange={(e) => setNewBackRedirect({ ...newBackRedirect, redirect_url: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="redirect-checkout">Checkout</Label>
                  <Select
                    value={newBackRedirect.checkout_id}
                    onValueChange={(value) => setNewBackRedirect({ ...newBackRedirect, checkout_id: value })}
                  >
                    <SelectTrigger id="redirect-checkout">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {checkouts.map((checkout) => (
                        <SelectItem key={checkout.id} value={checkout.id}>
                          {checkout.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button onClick={handleAddBackRedirect} className="gap-2 w-full md:w-auto">
                <Plus className="w-4 h-4" />
                Adicionar BackRedirect
              </Button>
            </div>

            <Separator />

            <div className="space-y-3">
              {backRedirects.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Nenhum backredirect configurado
                </p>
              ) : (
                backRedirects.map((redirect) => (
                  <div
                    key={redirect.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 border rounded-lg"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium break-all text-sm sm:text-base">{redirect.redirect_url}</p>
                      <p className="text-xs text-muted-foreground">
                        Checkout: {checkouts.find(c => c.id === redirect.checkout_id)?.name || "N/A"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap justify-start sm:justify-end">
                      <Switch
                        checked={redirect.active}
                        onCheckedChange={(checked) => handleToggleBackRedirect(redirect.id, checked)}
                      />
                      <Badge variant={redirect.active ? "outline" : "secondary"}>
                        {redirect.active ? "Ativo" : "Inativo"}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleOpenEditBackRedirect(redirect)}
                        title="Editar"
                      >
                        <Pencil className="w-4 h-4 text-empire-gold" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteBackRedirectId(redirect.id)}
                      >
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Pop-up de Saída com Desconto */}
        {user?.id && (
          <ExitPopupsManager
            userId={user.id}
            checkouts={checkouts.map((c) => ({ id: c.id, name: c.name }))}
          />
        )}
      </div>

      {/* Dialog para Duplicar OrderBump */}
      <Dialog open={showDuplicateDialog} onOpenChange={setShowDuplicateDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Duplicar OrderBump</DialogTitle>
            <DialogDescription>
              Selecione o checkout de destino para duplicar "{duplicatingOrderBump?.name}"
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Checkout de destino</Label>
              <Select
                value={duplicateTargetCheckoutId}
                onValueChange={setDuplicateTargetCheckoutId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o checkout" />
                </SelectTrigger>
                <SelectContent>
                  {checkouts
                    .filter(c => c.id !== duplicatingOrderBump?.checkout_id)
                    .map((checkout) => (
                      <SelectItem key={checkout.id} value={checkout.id}>
                        {checkout.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDuplicateDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleDuplicateOrderBump} className="empire-button">
              Duplicar OrderBump
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog para Editar Upsell */}
      <Dialog open={showEditUpsellDialog} onOpenChange={setShowEditUpsellDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Editar Upsell</DialogTitle>
            <DialogDescription>
              Atualize as informações do upsell
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Título</Label>
              <Input
                value={editingUpsell?.title || ""}
                onChange={(e) => setEditingUpsell(prev => prev ? { ...prev, title: e.target.value } : null)}
              />
            </div>
            <div className="space-y-2">
              <Label>URL do Produto</Label>
              <Input
                value={editingUpsell?.product_url || ""}
                onChange={(e) => setEditingUpsell(prev => prev ? { ...prev, product_url: e.target.value } : null)}
              />
            </div>
            <div className="space-y-2">
              <Label>Checkout</Label>
              <Select
                value={editingUpsell?.checkout_id || ""}
                onValueChange={(value) => setEditingUpsell(prev => prev ? { ...prev, checkout_id: value } : null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {checkouts.map((checkout) => (
                    <SelectItem key={checkout.id} value={checkout.id}>
                      {checkout.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Delay (segundos)</Label>
              <Input
                type="number"
                value={editingUpsell?.delay_seconds || 0}
                onChange={(e) => setEditingUpsell(prev => prev ? { ...prev, delay_seconds: parseInt(e.target.value) || 0 } : null)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditUpsellDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSaveUpsell} className="empire-button">
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sheet para Editar OrderBump */}
      <Sheet open={showEditOrderBumpDialog} onOpenChange={setShowEditOrderBumpDialog}>
        <SheetContent side="right" className="w-full sm:max-w-lg flex flex-col h-full p-0">
          <SheetHeader className="px-6 py-4 border-b bg-background sticky top-0 z-10">
            <SheetTitle>Editar OrderBump</SheetTitle>
            <SheetDescription>
              Atualize as informações do orderbump
            </SheetDescription>
          </SheetHeader>
          
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 thin-scrollbar">
            <div className="space-y-2">
              <Label>Imagem do Produto</Label>
              <div className="flex flex-col gap-2">
                {editingOrderBumpIcon ? (
                  <div className="relative w-full h-24 border rounded-lg overflow-hidden">
                    <img 
                      src={editingOrderBumpIcon} 
                      alt="Preview" 
                      className="w-full h-full object-cover"
                    />
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="absolute top-1 right-1"
                      onClick={() => setEditingOrderBumpIcon("")}
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                ) : (
                  <label htmlFor="edit-bump-image-upload" className="cursor-pointer">
                    <div className="flex items-center justify-center gap-2 w-full h-24 border-2 border-dashed rounded-lg hover:border-empire-gold transition-colors">
                      {uploadingEditImage ? (
                        <p className="text-sm text-muted-foreground">Carregando...</p>
                      ) : (
                        <>
                          <Upload className="w-4 h-4 text-muted-foreground" />
                          <span className="text-sm text-muted-foreground">Upload</span>
                        </>
                      )}
                    </div>
                    <input
                      id="edit-bump-image-upload"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleEditImageUpload}
                      disabled={uploadingEditImage}
                    />
                  </label>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Nome do Produto</Label>
              <Input
                value={editingOrderBump?.name || ""}
                onChange={(e) => setEditingOrderBump(prev => prev ? { ...prev, name: e.target.value } : null)}
              />
            </div>
            <div className="space-y-2">
              <Label>Valor Adicional</Label>
              <Input
                type="number"
                step="0.01"
                value={editingOrderBump?.value || ""}
                onChange={(e) => setEditingOrderBump(prev => prev ? { ...prev, value: parseFloat(e.target.value) || 0 } : null)}
              />
            </div>
            <div className="space-y-2">
              <Label>Checkout</Label>
              <Select
                value={editingOrderBump?.checkout_id || ""}
                onValueChange={(value) => setEditingOrderBump(prev => prev ? { ...prev, checkout_id: value } : null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {checkouts.map((checkout) => (
                    <SelectItem key={checkout.id} value={checkout.id}>
                      {checkout.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input
                value={editingOrderBump?.description || ""}
                onChange={(e) => setEditingOrderBump(prev => prev ? { ...prev, description: e.target.value } : null)}
              />
            </div>
            
            {/* Gatilho de Preços no Edit */}
            <div className="p-4 border rounded-lg bg-muted/30 space-y-4">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label>Gatilho de Preços</Label>
                  <p className="text-sm text-muted-foreground">
                    Exibe preço de ancoragem riscado
                  </p>
                </div>
                <Switch 
                  checked={editingOrderBumpPriceTrigger.active}
                  onCheckedChange={(checked) => setEditingOrderBumpPriceTrigger({ ...editingOrderBumpPriceTrigger, active: checked })}
                />
              </div>
              
              {editingOrderBumpPriceTrigger.active && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Preço De: ({getBumpCurrencyLabel(editingOrderBump?.checkout_id)})</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={editingOrderBumpPriceTrigger.anchor_price}
                        onChange={(e) => setEditingOrderBumpPriceTrigger({ ...editingOrderBumpPriceTrigger, anchor_price: e.target.value })}
                        placeholder="99000"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Por apenas: ({getBumpCurrencyLabel(editingOrderBump?.checkout_id)})</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={editingOrderBump?.value || ""}
                        onChange={(e) => setEditingOrderBump(prev => prev ? { ...prev, value: parseFloat(e.target.value) || 0 } : null)}
                        placeholder="49000"
                      />
                    </div>
                  </div>
                  
                  {/* Prévia do gatilho */}
                  <div className="p-3 bg-background rounded-lg border">
                    <p className="text-xs font-medium mb-2 text-muted-foreground">Prévia:</p>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-red-500 line-through font-semibold">
                        {formatBumpAmount(editingOrderBump?.checkout_id, parseFloat(editingOrderBumpPriceTrigger.anchor_price) || 0)}
                      </span>
                      <span className="text-muted-foreground text-sm">por apenas</span>
                      <span className="text-lg font-bold text-green-600">
                        {formatBumpAmount(editingOrderBump?.checkout_id, editingOrderBump?.value || 0)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
          
          <SheetFooter className="px-6 py-4 border-t bg-background sticky bottom-0 z-10 flex-row gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setShowEditOrderBumpDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSaveOrderBump} className="empire-button">
              Salvar
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Dialog para Editar BackRedirect */}
      <Dialog open={showEditBackRedirectDialog} onOpenChange={setShowEditBackRedirectDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Editar BackRedirect</DialogTitle>
            <DialogDescription>
              Atualize as informações do redirecionamento
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>URL de Redirecionamento</Label>
              <Input
                value={editingBackRedirect?.redirect_url || ""}
                onChange={(e) => setEditingBackRedirect(prev => prev ? { ...prev, redirect_url: e.target.value } : null)}
              />
            </div>
            <div className="space-y-2">
              <Label>Checkout</Label>
              <Select
                value={editingBackRedirect?.checkout_id || ""}
                onValueChange={(value) => setEditingBackRedirect(prev => prev ? { ...prev, checkout_id: value } : null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {checkouts.map((checkout) => (
                    <SelectItem key={checkout.id} value={checkout.id}>
                      {checkout.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditBackRedirectDialog(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSaveBackRedirect} className="empire-button">
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AlertDialog para confirmar exclusão de OrderBump */}
      <AlertDialog open={!!deleteOrderBumpId} onOpenChange={() => setDeleteOrderBumpId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza que deseja apagar?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O OrderBump será permanentemente removido do seu funil.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                if (deleteOrderBumpId) handleDeleteOrderBump(deleteOrderBumpId);
                setDeleteOrderBumpId(null);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog para confirmar exclusão de Upsell */}
      <AlertDialog open={!!deleteUpsellId} onOpenChange={() => setDeleteUpsellId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza que deseja apagar?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O Upsell será permanentemente removido do seu funil.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                if (deleteUpsellId) handleDeleteUpsell(deleteUpsellId);
                setDeleteUpsellId(null);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AlertDialog para confirmar exclusão de BackRedirect */}
      <AlertDialog open={!!deleteBackRedirectId} onOpenChange={() => setDeleteBackRedirectId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tem certeza que deseja apagar?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O BackRedirect será permanentemente removido do seu funil.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                if (deleteBackRedirectId) handleDeleteBackRedirect(deleteBackRedirectId);
                setDeleteBackRedirectId(null);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageTransition>
  );
};

export default Funnel;

export const Route = createFileRoute("/_authenticated/dashboard/funil")({
  ssr: false,
  head: () => ({ meta: [{ title: "Funil | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Funil | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Funnel,
});
