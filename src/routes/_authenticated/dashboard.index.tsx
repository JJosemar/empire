import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useNavigate } from "@/lib/navigation";
import PageTransition from "@/components/PageTransition";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Plus, 
  ExternalLink, 
  Eye, 
  BarChart3, 
  ShoppingBag, 
  Crown,
  TrendingUp,
  DollarSign,
  Activity,
  Trash2,
  Pencil,
  Copy,
  Loader2,
  Search
} from "lucide-react";
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/components/ui/use-toast";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { LineChart, Line, BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from "recharts";
import { formatMoney, formatCheckoutMoney } from "@/lib/currency";

const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [checkouts, setCheckouts] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [accesses, setAccesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const initialLoadRef = useRef(true);
  const [chartView, setChartView] = useState<'receita' | 'vendas' | 'acessos'>('receita');
  const [duplicating, setDuplicating] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [typeDialogOpen, setTypeDialogOpen] = useState(false);

  const handleCreateCheckout = (type: "national" | "international") => {
    setTypeDialogOpen(false);
    navigate(type === "international" ? "/dashboard/criar?type=international" : "/dashboard/criar");
  };
  const [checkoutToDelete, setCheckoutToDelete] = useState<string | null>(null);
  const [checkoutSearch, setCheckoutSearch] = useState("");
  const [periodFilter, setPeriodFilter] = useState<'today' | '7d' | '30d' | '90d' | 'all'>('today');
  const [productFilter, setProductFilter] = useState<string>('all');
  const [currencyFilter, setCurrencyFilter] = useState<string>('AOA');
  
  // Debounce refs
  const accessesDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const receiptsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadCheckouts = async () => {
    if (!user?.id) return;
    
    try {
      const { data, error } = await supabase
        .from("checkouts")
        .select(`
          *,
          orderbumps (*)
        `)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Load access counts and sales counts for each checkout
      if (data && data.length > 0) {
        const checkoutsWithStats = await Promise.all(
          data.map(async (checkout) => {
            // Get access count using inner join to satisfy RLS policy
            const { count: accessCount } = await supabase
              .from("checkout_accesses")
              .select("*, checkouts!inner(user_id)", { count: "exact", head: true })
              .eq("checkout_id", checkout.id)
              .eq("checkouts.user_id", user?.id);

            // Get sales count (validated receipts)
            const { count: salesCount } = await supabase
              .from("receipts")
              .select("*", { count: "exact", head: true })
              .eq("checkout_id", checkout.id)
              .eq("status", "validated");

            // Calculate total price (base price + active orderbumps)
            const activeOrderBumps = (checkout.orderbumps || []).filter((ob: any) => ob.active);
            const orderBumpsTotal = activeOrderBumps.reduce((sum: number, ob: any) => sum + Number(ob.value || 0), 0);
            const totalPrice = Number(checkout.price || 0) + orderBumpsTotal;

            return {
              ...checkout,
              accessCount: accessCount || 0,
              salesCount: salesCount || 0,
              totalPrice,
            };
          })
        );

        setCheckouts(checkoutsWithStats);
      } else {
        setCheckouts([]);
      }
    } catch (error: any) {
      toast({
        title: "Erro ao carregar checkouts",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      initialLoadRef.current = false;
    }
  };

  const updateCheckoutStats = async (checkoutId: string) => {
    try {
      // Get updated access count using inner join to satisfy RLS policy
      const { count: accessCount } = await supabase
        .from("checkout_accesses")
        .select("*, checkouts!inner(user_id)", { count: "exact", head: true })
        .eq("checkout_id", checkoutId)
        .eq("checkouts.user_id", user?.id);

      // Get updated sales count
      const { count: salesCount } = await supabase
        .from("receipts")
        .select("*", { count: "exact", head: true })
        .eq("checkout_id", checkoutId)
        .eq("status", "validated");

      // Update the specific checkout in state
      setCheckouts(prevCheckouts =>
        prevCheckouts.map(checkout =>
          checkout.id === checkoutId
            ? { ...checkout, accessCount: accessCount || 0, salesCount: salesCount || 0 }
            : checkout
        )
      );
    } catch (error) {
      console.error("Error updating checkout stats:", error);
    }
  };

  const openDeleteDialog = (checkoutId: string) => {
    setCheckoutToDelete(checkoutId);
    setDeleteDialogOpen(true);
  };

  const confirmDeleteCheckout = async () => {
    if (!checkoutToDelete) return;

    try {
      const { error } = await supabase
        .from("checkouts")
        .delete()
        .eq("id", checkoutToDelete)
        .eq("user_id", user?.id);

      if (error) throw error;

      toast({
        title: "Sucesso!",
        description: "Checkout removido com sucesso",
      });

      loadCheckouts();
    } catch (error: any) {
      toast({
        title: "Erro ao remover checkout",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setDeleteDialogOpen(false);
      setCheckoutToDelete(null);
    }
  };

  const handleDuplicateCheckout = async (checkoutId: string) => {
    if (!user?.id) return;

    setDuplicating(checkoutId);

    try {
      // 1. Buscar dados do checkout original
      const { data: originalCheckout, error: fetchError } = await supabase
        .from("checkouts")
        .select("*")
        .eq("id", checkoutId)
        .single();

      if (fetchError) throw fetchError;

      // 2. Gerar novo slug
      const newSlug = `${originalCheckout.url_slug || originalCheckout.id}-copia-${Date.now()}`;

      // 3. Criar o novo checkout
      const { data: newCheckout, error: insertError } = await supabase
        .from("checkouts")
        .insert({
          ...originalCheckout,
          id: undefined,
          name: `${originalCheckout.name} - Cópia`,
          url_slug: newSlug,
          user_id: user.id,
          created_at: undefined,
          updated_at: undefined,
        })
        .select()
        .single();

      if (insertError) throw insertError;

      // 4. Duplicar OrderBumps
      const { data: orderbumps } = await supabase
        .from("orderbumps")
        .select("*")
        .eq("checkout_id", checkoutId);

      if (orderbumps && orderbumps.length > 0) {
        const newOrderbumps = orderbumps.map(ob => ({
          ...ob,
          id: undefined,
          checkout_id: newCheckout.id,
          user_id: user.id,
          created_at: undefined,
          updated_at: undefined,
        }));
        await supabase.from("orderbumps").insert(newOrderbumps);
      }

      // 5. Duplicar Testimonials
      const { data: testimonials } = await supabase
        .from("testimonials")
        .select("*")
        .eq("checkout_id", checkoutId);

      if (testimonials && testimonials.length > 0) {
        const newTestimonials = testimonials.map(t => ({
          ...t,
          id: undefined,
          checkout_id: newCheckout.id,
          user_id: user.id,
          created_at: undefined,
          updated_at: undefined,
        }));
        await supabase.from("testimonials").insert(newTestimonials);
      }

      // 6. Duplicar Purchase Notifications
      const { data: notifications } = await supabase
        .from("purchase_notifications")
        .select("*")
        .eq("checkout_id", checkoutId);

      if (notifications && notifications.length > 0) {
        const newNotifications = notifications.map(n => ({
          ...n,
          id: undefined,
          checkout_id: newCheckout.id,
          user_id: user.id,
          created_at: undefined,
          updated_at: undefined,
        }));
        await supabase.from("purchase_notifications").insert(newNotifications);
      }

      // 7. Duplicar Offers
      const { data: offers } = await supabase
        .from("offers")
        .select("*")
        .eq("checkout_id", checkoutId);

      if (offers && offers.length > 0) {
        const newOffers = offers.map(o => ({
          ...o,
          id: undefined,
          checkout_id: newCheckout.id,
          created_at: undefined,
        }));
        await supabase.from("offers").insert(newOffers);
      }

      // 8. Duplicar Backredirects
      const { data: backredirects } = await supabase
        .from("backredirects")
        .select("*")
        .eq("checkout_id", checkoutId);

      if (backredirects && backredirects.length > 0) {
        const newBackredirects = backredirects.map(b => ({
          ...b,
          id: undefined,
          checkout_id: newCheckout.id,
          user_id: user.id,
          created_at: undefined,
          updated_at: undefined,
        }));
        await supabase.from("backredirects").insert(newBackredirects);
      }

      // 9. Duplicar Upsells
      const { data: upsells } = await supabase
        .from("upsells")
        .select("*")
        .eq("checkout_id", checkoutId);

      if (upsells && upsells.length > 0) {
        const newUpsells = upsells.map(u => ({
          ...u,
          id: undefined,
          checkout_id: newCheckout.id,
          user_id: user.id,
          created_at: undefined,
          updated_at: undefined,
        }));
        await supabase.from("upsells").insert(newUpsells);
      }

      // 10. Duplicar Facebook Pixels (vinculados ao checkout)
      const { data: pixels } = await supabase
        .from("facebook_pixels")
        .select("*")
        .eq("checkout_id", checkoutId);

      if (pixels && pixels.length > 0) {
        const newPixels = pixels.map(p => ({
          ...p,
          id: undefined,
          checkout_id: newCheckout.id,
          user_id: user.id,
          created_at: undefined,
          updated_at: undefined,
          last_sync: undefined,
        }));
        await supabase.from("facebook_pixels").insert(newPixels);
      }

      // 11. Duplicar Account Rotation + Rotation Accounts
      const { data: rotations } = await supabase
        .from("checkout_account_rotation")
        .select("*")
        .eq("checkout_id", checkoutId);

      if (rotations && rotations.length > 0) {
        for (const rotation of rotations) {
          const { data: newRotation } = await supabase
            .from("checkout_account_rotation")
            .insert({
              checkout_id: newCheckout.id,
              active: rotation.active,
              trigger_count: rotation.trigger_count,
              trigger_status: rotation.trigger_status,
            })
            .select()
            .single();

          if (newRotation) {
            const { data: rotAccounts } = await supabase
              .from("checkout_rotation_accounts")
              .select("*")
              .eq("rotation_id", rotation.id);

            if (rotAccounts && rotAccounts.length > 0) {
              const newRotAccounts = rotAccounts.map(ra => ({
                rotation_id: newRotation.id,
                gateway_config_id: ra.gateway_config_id,
                priority: ra.priority,
              }));
              await supabase.from("checkout_rotation_accounts").insert(newRotAccounts);
            }
          }
        }
      }

      toast({
        title: "Sucesso!",
        description: "Checkout duplicado com sucesso",
      });

      loadCheckouts();
      
      // Navegar para edição do novo checkout
      navigate(`/dashboard/checkout/${newCheckout.id}`);
    } catch (error: any) {
      toast({
        title: "Erro ao duplicar checkout",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setDuplicating(null);
    }
  };

  const loadTransactions = async () => {
    if (!user?.id) return;
    
    try {
      const { data, error } = await supabase
        .from("transactions")
        .select(`
          *,
          checkouts!inner(user_id)
        `)
        .eq("checkouts.user_id", user.id);

      if (error) throw error;
      setTransactions(data || []);
    } catch (error: any) {
      console.error("Error loading transactions:", error);
    }
  };

  const loadReceipts = async () => {
    if (!user?.id) return;
    
    try {
      const { data: checkoutsData } = await supabase
        .from("checkouts")
        .select("id")
        .eq("user_id", user.id);

      if (!checkoutsData || checkoutsData.length === 0) {
        setReceipts([]);
        return;
      }

      const checkoutIds = checkoutsData.map(c => c.id);

      const { data, error } = await supabase
        .from("receipts")
        .select("*")
        .in("checkout_id", checkoutIds)
        .eq("status", "validated")
        .order("created_at", { ascending: true });

      if (error) throw error;
      setReceipts(data || []);
    } catch (error: any) {
      console.error("Error loading receipts:", error);
    }
  };

  const loadAccesses = async () => {
    if (!user?.id) return;
    
    try {
      const { data, error } = await supabase
        .from("checkout_accesses")
        .select(`
          *,
          checkouts!inner(user_id)
        `)
        .eq("checkouts.user_id", user.id);

      if (error) throw error;
      setAccesses(data || []);
    } catch (error: any) {
      console.error("Error loading accesses:", error);
    }
  };

  useEffect(() => {
    if (user?.id) {
      loadCheckouts();
      loadTransactions();
      loadReceipts();
      loadAccesses();
    }
  }, [user?.id]);

  // Debounced update functions to prevent excessive API calls
  const debouncedLoadAccesses = useCallback((checkoutId: string) => {
    if (accessesDebounceRef.current) {
      clearTimeout(accessesDebounceRef.current);
    }
    accessesDebounceRef.current = setTimeout(() => {
      updateCheckoutStats(checkoutId);
      loadAccesses();
    }, 500);
  }, []);

  const debouncedLoadReceipts = useCallback((checkoutId?: string) => {
    if (receiptsDebounceRef.current) {
      clearTimeout(receiptsDebounceRef.current);
    }
    receiptsDebounceRef.current = setTimeout(() => {
      if (checkoutId) {
        updateCheckoutStats(checkoutId);
      }
      loadReceipts();
    }, 500);
  }, []);

  // Setup realtime subscriptions for instant updates
  useEffect(() => {
    if (!user) return;

    // Subscribe to checkout_accesses - only INSERT events
    const accessesChannel = supabase
      .channel('dashboard-accesses-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'checkout_accesses'
        },
        (payload) => {
          console.log('New access detected:', payload);
          const checkoutId = (payload.new as any).checkout_id;
          debouncedLoadAccesses(checkoutId);
        }
      )
      .subscribe();

    // Subscribe to receipts - only INSERT and UPDATE events (not DELETE)
    const receiptsChannel = supabase
      .channel('dashboard-receipts-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'receipts'
        },
        (payload) => {
          console.log('New receipt detected:', payload);
          const checkoutId = (payload.new as any).checkout_id;
          debouncedLoadReceipts(checkoutId);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'receipts'
        },
        (payload) => {
          console.log('Receipt updated:', payload);
          const checkoutId = (payload.new as any).checkout_id;
          debouncedLoadReceipts(checkoutId);
        }
      )
      .subscribe();

    // Cleanup subscriptions on unmount
    return () => {
      if (accessesDebounceRef.current) clearTimeout(accessesDebounceRef.current);
      if (receiptsDebounceRef.current) clearTimeout(receiptsDebounceRef.current);
      supabase.removeChannel(accessesChannel);
      supabase.removeChannel(receiptsChannel);
    };
  }, [user, debouncedLoadAccesses, debouncedLoadReceipts]);

  const displayCheckouts = useMemo(() => {
    if (!checkoutSearch.trim()) return checkouts;
    const search = checkoutSearch.toLowerCase();
    return checkouts.filter(c => c.name.toLowerCase().includes(search));
  }, [checkouts, checkoutSearch]);

  // Memoize: validated receipts
  const validatedReceipts = useMemo(() => 
    receipts.filter(r => r.status === 'validated'),
    [receipts]
  );

  // Map checkout_id -> checkout (for currency/intl lookup)
  const checkoutMap = useMemo(() => {
    const map: Record<string, any> = {};
    for (const c of checkouts) map[c.id] = c;
    return map;
  }, [checkouts]);

  // Determine the currency of a checkout
  const checkoutCurrency = (c: any): string => {
    if (!c) return 'AOA';
    return c.is_international ? (c.stripe_currency || 'USD').toUpperCase() : 'AOA';
  };

  // Available currencies from existing checkouts
  const availableCurrencies = useMemo(() => {
    const set = new Set<string>(['AOA']);
    for (const c of checkouts) set.add(checkoutCurrency(c));
    return Array.from(set);
  }, [checkouts]);

  // Period range
  const periodRange = useMemo(() => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const start = new Date();
    if (periodFilter === 'today') start.setHours(0, 0, 0, 0);
    else if (periodFilter === '7d') { start.setDate(start.getDate() - 6); start.setHours(0, 0, 0, 0); }
    else if (periodFilter === '30d') { start.setDate(start.getDate() - 29); start.setHours(0, 0, 0, 0); }
    else if (periodFilter === '90d') { start.setDate(start.getDate() - 89); start.setHours(0, 0, 0, 0); }
    else { start.setFullYear(2000, 0, 1); start.setHours(0, 0, 0, 0); }
    return { start, end };
  }, [periodFilter]);

  // Filter receipts by period + product + currency
  const filteredReceipts = useMemo(() => {
    return validatedReceipts.filter(r => {
      const d = new Date(r.created_at);
      if (d < periodRange.start || d > periodRange.end) return false;
      if (productFilter !== 'all' && r.checkout_id !== productFilter) return false;
      const c = checkoutMap[r.checkout_id];
      if (checkoutCurrency(c) !== currencyFilter) return false;
      return true;
    });
  }, [validatedReceipts, periodRange, productFilter, currencyFilter, checkoutMap]);

  // Filter accesses by period + product (currency does not apply to access count strictly,
  // but we filter to checkouts in the selected currency for consistency)
  const filteredAccesses = useMemo(() => {
    return accesses.filter(a => {
      const d = new Date(a.accessed_at);
      if (d < periodRange.start || d > periodRange.end) return false;
      if (productFilter !== 'all' && a.checkout_id !== productFilter) return false;
      const c = checkoutMap[a.checkout_id];
      if (checkoutCurrency(c) !== currencyFilter) return false;
      return true;
    });
  }, [accesses, periodRange, productFilter, currencyFilter, checkoutMap]);

  // Memoize: stats (now period/product/currency-aware)
  const stats = useMemo(() => {
    return {
      totalCheckouts: displayCheckouts.length,
      filteredSales: filteredReceipts.length,
      filteredValue: filteredReceipts.reduce((sum, r) => sum + Number(r.amount), 0),
      filteredAccess: filteredAccesses.length,
      totalSales: validatedReceipts.length,
      totalValue: validatedReceipts.reduce((sum, r) => sum + Number(r.amount), 0),
      totalAccess: accesses.length
    };
  }, [filteredReceipts, filteredAccesses, validatedReceipts, accesses, displayCheckouts.length]);

  // Memoize: chart data — respeita filtros (período, produto, moeda)
  const chartData = useMemo(() => {
    // Define quantos dias mostrar consoante o período
    const daysMap: Record<typeof periodFilter, number> = {
      today: 1, '7d': 7, '30d': 30, '90d': 90, all: 30,
    } as any;
    const days = daysMap[periodFilter] ?? 7;

    return Array.from({ length: days }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - (days - 1 - i));
      const dateStr = date.toLocaleDateString("pt-BR", { day: '2-digit', month: '2-digit' });

      const dayStart = new Date(date); dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(date); dayEnd.setHours(23, 59, 59, 999);

      const dayReceipts = filteredReceipts.filter(r => {
        const rDate = new Date(r.created_at);
        return rDate >= dayStart && rDate <= dayEnd;
      });
      const dayAccesses = filteredAccesses.filter(a => {
        const aDate = new Date(a.accessed_at || a.created_at);
        return aDate >= dayStart && aDate <= dayEnd;
      });

      return {
        date: dateStr,
        vendas: dayReceipts.length,
        valor: dayReceipts.reduce((sum, r) => sum + Number(r.amount), 0),
        acessos: dayAccesses.length,
      };
    });
  }, [filteredReceipts, filteredAccesses, periodFilter]);

  const chartConfig = {
    vendas: {
      label: "Número de Vendas",
      color: "hsl(var(--empire-gold))",
    },
    valor: {
      label: `Valor Total (${currencyFilter})`,
      color: "hsl(var(--empire-light))",
    },
    acessos: {
      label: "Acessos",
      color: "hsl(var(--empire-gold))",
    },
  };

  if (loading && initialLoadRef.current) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Carregando...</p>
      </div>
    );
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "ativo": return "bg-success/20 text-success border-success/30";
      case "pausado": return "bg-yellow-500/20 text-yellow-400 border-yellow-500/30";
      case "expirado": return "bg-destructive/20 text-destructive border-destructive/30";
      default: return "bg-muted/20 text-muted-foreground border-muted/30";
    }
  };

  // Formatação monetária — usa a regra única definida em src/lib/currency.ts
  const formatCurrency = (value: number) => formatMoney(value, "AOA");
  const formatByCurrency = (value: number, currency: string) => formatMoney(value, currency);
  const formatCheckoutPrice = (checkout: any, value: number) => formatCheckoutMoney(checkout, value);


  const periodLabel: Record<string, string> = {
    today: 'Hoje',
    '7d': 'Últimos 7 dias',
    '30d': 'Últimos 30 dias',
    '90d': 'Últimos 90 dias',
    all: 'Todo o período',
  };
  const productLabel = productFilter === 'all'
    ? 'Todos os produtos'
    : (checkoutMap[productFilter]?.name || 'Produto');

  return (
    <PageTransition className="space-y-4 sm:space-y-6 md:space-y-8">
      {/* Welcome Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-empire-gold">
            Bem-vindo ao seu Império Financeiro
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Gerencie seus checkouts com elegância e eficiência
          </p>
        </div>
        <Button 
          onClick={() => setTypeDialogOpen(true)}
          className="empire-button w-full lg:w-auto"
          size="lg"
        >
          <Plus className="w-4 h-4 sm:w-5 sm:h-5 mr-2" />
          <span className="text-sm sm:text-base">Criar Novo Checkout</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div>
          <label className="text-xs sm:text-sm font-medium text-muted-foreground mb-1.5 block">Período</label>
          <Select value={periodFilter} onValueChange={(v: any) => setPeriodFilter(v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Hoje</SelectItem>
              <SelectItem value="7d">Últimos 7 dias</SelectItem>
              <SelectItem value="30d">Últimos 30 dias</SelectItem>
              <SelectItem value="90d">Últimos 90 dias</SelectItem>
              <SelectItem value="all">Todo o período</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs sm:text-sm font-medium text-muted-foreground mb-1.5 block">Produto</label>
          <Select value={productFilter} onValueChange={setProductFilter}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os produtos</SelectItem>
              {checkouts.map(c => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs sm:text-sm font-medium text-muted-foreground mb-1.5 block">Moeda</label>
          <Select value={currencyFilter} onValueChange={setCurrencyFilter}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {availableCurrencies.map(c => (
                <SelectItem key={c} value={c}>
                  {c === 'AOA' ? 'Kz (Angola)' : c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-6">
        <Card className="empire-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total de Vendas
            </CardTitle>
            <DollarSign className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-success truncate">
              {formatByCurrency(stats.filteredValue, currencyFilter)}
            </div>
            <p className="text-xs text-muted-foreground truncate">
              {periodLabel[periodFilter]} · {productLabel}
            </p>
          </CardContent>
        </Card>

        <Card className="empire-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              N.º de Vendas
            </CardTitle>
            <ShoppingBag className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-success">
              {stats.filteredSales}
            </div>
            <p className="text-xs text-muted-foreground truncate">
              {periodLabel[periodFilter]} · {productLabel}
            </p>
          </CardContent>
        </Card>

        <Card className="empire-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              N.º de Acessos
            </CardTitle>
            <Activity className="h-4 w-4 text-empire-gold" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-empire-gold">
              {stats.filteredAccess}
            </div>
            <p className="text-xs text-muted-foreground truncate">
              {periodLabel[periodFilter]} · {productLabel}
            </p>
          </CardContent>
        </Card>

        <Card className="empire-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Checkouts Criados
            </CardTitle>
            <BarChart3 className="h-4 w-4 text-empire-gold" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-empire-gold">
              {stats.totalCheckouts}
            </div>
            <p className="text-xs text-muted-foreground">
              checkouts criados
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Performance Chart */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-empire-gold">Análise de Performance</CardTitle>
          <CardDescription>
            {periodLabel[periodFilter]} · {productLabel} · {currencyFilter}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Tabs */}
          <div className="flex gap-2">
            <button
              onClick={() => setChartView('receita')}
              className={`flex-1 py-3 px-4 rounded-lg font-medium text-sm transition-all ${
                chartView === 'receita'
                  ? 'bg-empire-gold text-empire-dark'
                  : 'bg-muted/20 text-muted-foreground hover:bg-muted/30'
              }`}
            >
              Receita
            </button>
            <button
              onClick={() => setChartView('vendas')}
              className={`flex-1 py-3 px-4 rounded-lg font-medium text-sm transition-all ${
                chartView === 'vendas'
                  ? 'bg-empire-gold text-empire-dark'
                  : 'bg-muted/20 text-muted-foreground hover:bg-muted/30'
              }`}
            >
              Vendas
            </button>
            <button
              onClick={() => setChartView('acessos')}
              className={`flex-1 py-3 px-4 rounded-lg font-medium text-sm transition-all ${
                chartView === 'acessos'
                  ? 'bg-empire-gold text-empire-dark'
                  : 'bg-muted/20 text-muted-foreground hover:bg-muted/30'
              }`}
            >
              Acessos
            </button>
          </div>

          {(chartView === 'acessos' ? filteredAccesses.length : filteredReceipts.length) === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <BarChart3 className="w-16 h-16 text-muted-foreground mb-4" />
              <p className="text-muted-foreground text-center">
                {chartView === 'acessos'
                  ? 'Sem acessos no período/filtros selecionados.'
                  : 'Sem vendas no período/filtros selecionados.'}
              </p>
            </div>
          ) : (
            <ChartContainer config={chartConfig} className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartView === 'vendas' ? (
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="date" className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                    <YAxis className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="vendas" fill="hsl(var(--empire-gold))" radius={[8, 8, 0, 0]} name="Número de Vendas" />
                  </BarChart>
                ) : chartView === 'acessos' ? (
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="date" className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                    <YAxis className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="acessos" fill="hsl(var(--empire-gold))" radius={[8, 8, 0, 0]} name="Acessos" />
                  </BarChart>
                ) : (
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorValor" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--empire-gold))" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="hsl(var(--empire-gold))" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted/20" vertical={false} />
                    <XAxis dataKey="date" className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                    <YAxis className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Area type="monotone" dataKey="valor" stroke="hsl(var(--empire-gold))" strokeWidth={2} fill="url(#colorValor)" name={`Valor Total (${currencyFilter})`} />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      {/* Checkouts List */}
      <div className="space-y-3 sm:space-y-4 md:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-xl sm:text-2xl font-bold text-empire-gold">Meus Checkouts</h2>
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Pesquisar checkout..."
                value={checkoutSearch}
                onChange={(e) => setCheckoutSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Button 
              variant="outline"
              size="sm"
              onClick={() => navigate("/dashboard/relatorios")}
              className="w-full sm:w-auto"
            >
              <TrendingUp className="w-3 h-3 sm:w-4 sm:h-4 mr-2" />
              <span className="text-xs sm:text-sm">Ver Relatórios</span>
            </Button>
          </div>
        </div>

        {displayCheckouts.length === 0 ? (
          <Card className="empire-card">
            <CardContent className="flex flex-col items-center justify-center py-8 sm:py-12 px-4">
              <Crown className="w-12 h-12 sm:w-16 sm:h-16 text-muted-foreground mb-3 sm:mb-4" />
              <h3 className="text-lg sm:text-xl font-semibold text-empire-gold mb-2 text-center">
                Nenhum checkout criado ainda
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground text-center mb-4 sm:mb-6">
                Comece criando seu primeiro checkout e transforme visitantes em clientes
              </p>
              <Button 
                onClick={() => setTypeDialogOpen(true)}
                className="empire-button w-full sm:w-auto"
              >
                <Plus className="w-4 h-4 mr-2" />
                Criar Primeiro Checkout
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 md:gap-6">
            {displayCheckouts.map((checkout) => (
              <Card key={checkout.id} className="empire-card">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <CardTitle className="text-empire-gold text-lg">
                       {checkout.name}
                      </CardTitle>
                      <CardDescription className="mt-1">
                        Criado em {new Date(checkout.created_at || checkout.createdAt).toLocaleDateString("pt-BR")}
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap justify-end">
                      <Badge variant="outline" className="border-empire-gold/40 text-empire-light text-xs">
                        {checkout.is_international ? '🌍 Internacional' : '🇦🇴 Nacional'}
                      </Badge>
                      <Badge className={getStatusColor(checkout.status)}>
                        {checkout.status}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 sm:space-y-4">
                  {/* Pricing Info */}
                  <div className="flex justify-between items-center py-2 border-b border-border text-sm sm:text-base">
                    <span className="text-muted-foreground">Preço:</span>
                    <span className="font-medium text-empire-light">
                      {formatCheckoutPrice(checkout, checkout.is_international ? Number(checkout.stripe_price || 0) : (checkout.price || checkout.basePrice || 0))}
                    </span>
                  </div>
                  
                  {checkout.orderbumps && checkout.orderbumps.filter((ob: any) => ob.active).length > 0 && (
                    <div className="space-y-1.5 sm:space-y-2">
                      <p className="text-xs sm:text-sm text-muted-foreground">Order Bumps:</p>
                      {checkout.orderbumps.filter((ob: any) => ob.active).map((orderbump: any, index: number) => (
                        <div key={orderbump.id || index} className="flex justify-between items-center text-xs sm:text-sm">
                          <span className="text-empire-light truncate mr-2 flex items-center gap-2">
                            {orderbump.icon && orderbump.icon.startsWith('http') ? (
                              <img src={orderbump.icon} alt="" className="w-4 h-4 object-cover rounded" />
                            ) : orderbump.icon && (
                              <span>{orderbump.icon}</span>
                            )}
                            <span>{orderbump.name || 'Order Bump'}</span>
                          </span>
                          <span className="text-empire-gold flex-shrink-0">
                            +{formatCheckoutPrice(checkout, orderbump.value || 0)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  
                  <div className="flex justify-between items-center py-2 border-t border-border font-semibold text-sm sm:text-base">
                    <span className="text-empire-light">Preço Total:</span>
                    <span className="text-empire-gold text-base sm:text-lg">
                      {formatCheckoutPrice(checkout, checkout.is_international ? (Number(checkout.stripe_price || 0) + (checkout.orderbumps?.filter((ob: any) => ob.active).reduce((s: number, ob: any) => s + Number(ob.value || 0), 0) || 0)) : (checkout.totalPrice || checkout.price || 0))}
                    </span>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-2 gap-3 sm:gap-4 pt-3 pb-2">
                    <div className="text-center py-2">
                      <div className="text-base sm:text-lg font-bold text-empire-gold">
                        {checkout.accessCount || 0}
                      </div>
                      <div className="text-[10px] sm:text-xs text-muted-foreground mt-1">Acessos</div>
                    </div>
                    <div className="text-center py-2">
                      <div className="text-base sm:text-lg font-bold text-success">
                        {checkout.salesCount || 0}
                      </div>
                      <div className="text-[10px] sm:text-xs text-muted-foreground mt-1">Vendas</div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col sm:flex-row gap-2 pt-4 sm:pt-3">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="flex-1 text-sm h-12 py-3 px-4 sm:h-9 sm:py-2"
                      onClick={() => navigate(`/dashboard/checkout/${checkout.id}`)}
                    >
                      <Pencil className="w-4 h-4 mr-2" />
                      Editar
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button 
                          variant="outline" 
                          size="sm"
                          className="w-full sm:w-auto text-sm h-12 py-3 px-4 sm:h-9 sm:py-2"
                        >
                          <ExternalLink className="w-4 h-4 mr-2 sm:mr-0" />
                          <span className="sm:hidden">Mais opções</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-background z-50 w-56">
                        <DropdownMenuItem
                          className="py-3 cursor-pointer"
                          onClick={() => {
                            const slug = checkout.url_slug || checkout.id;
                            window.open(`${window.location.origin}/checkout/${slug}`, '_blank');
                          }}
                        >
                          <ExternalLink className="w-4 h-4 mr-2" />
                          Abrir Checkout
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="py-3 cursor-pointer"
                          onClick={() => {
                            const slug = checkout.url_slug || checkout.id;
                            const checkoutUrl = `${window.location.origin}/checkout/${slug}`;
                            navigator.clipboard.writeText(checkoutUrl);
                            toast({
                              title: "Link copiado!",
                              description: "O link do checkout foi copiado para a área de transferência",
                            });
                          }}
                        >
                          <Copy className="w-4 h-4 mr-2" />
                          Copiar Link do Checkout
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="py-3 cursor-pointer"
                          onClick={() => handleDuplicateCheckout(checkout.id)}
                          disabled={duplicating === checkout.id}
                        >
                          {duplicating === checkout.id ? (
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          ) : (
                            <Copy className="w-4 h-4 mr-2" />
                          )}
                          Duplicar Checkout
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => openDeleteDialog(checkout.id)}
                      className="text-destructive hover:text-destructive text-sm h-12 py-3 px-4 sm:h-9 sm:py-2 w-full sm:w-auto"
                    >
                      <Trash2 className="w-4 h-4 sm:mr-0 mr-2" />
                      <span className="sm:hidden">Excluir</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Type Selection Dialog */}
      <Dialog open={typeDialogOpen} onOpenChange={setTypeDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-empire-gold">Que tipo de checkout deseja criar?</DialogTitle>
            <DialogDescription>
              Escolha o destino do seu checkout. Isto define a moeda e os métodos de pagamento disponíveis.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => handleCreateCheckout("national")}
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
              onClick={() => handleCreateCheckout("international")}
              className="group flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card p-5 text-center transition-all hover:border-empire-gold hover:bg-accent/30"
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

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover Checkout</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover este checkout? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteCheckout}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageTransition>
  );
};

export default Dashboard;
export const Route = createFileRoute("/_authenticated/dashboard/")({
  ssr: false,
  head: () => ({ meta: [{ title: "Dashboard | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Dashboard | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Dashboard,
});
