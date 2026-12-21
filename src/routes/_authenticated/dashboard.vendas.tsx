import { invokeEmpire } from "@/lib/empire-invoke";
import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { 
  Crown, 
  ShoppingBag, 
  Search, 
  Download,
  Eye,
  Calendar,
  Filter,
  ArrowLeft,
  FileText,
  CheckCircle,
  Clock,
  XCircle,
  CalendarIcon,
  Store,
  Zap,
  CreditCard,
  Ban
} from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useNavigate } from "@/lib/navigation";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/components/ui/use-toast";
import { format, startOfDay, endOfDay, subDays, startOfMonth } from "date-fns";
import { cn } from "@/lib/utils";
import PageTransition from "@/components/PageTransition";
import ekwanzaLogoAsset from "@/assets/e-kwanza.webp.asset.json";
const ekwanzaLogo = ekwanzaLogoAsset.url;
import paypayLogoAsset from "@/assets/paypay.webp.asset.json";
const paypayLogo = paypayLogoAsset.url;
import unitelMoneyLogoAsset from "@/assets/unitel-money.webp.asset.json";
const unitelMoneyLogo = unitelMoneyLogoAsset.url;
import clickpayLogoAsset from "@/assets/clickpay-logo.webp.asset.json";
const clickpayLogo = clickpayLogoAsset.url;
import empireLogoAsset from "@/assets/empire-logo.webp.asset.json";
const empireLogo = empireLogoAsset.url;
import expressLogoAsset from "@/assets/express-payment.webp.asset.json";
const expressLogo = expressLogoAsset.url;
import referenceLogoAsset from "@/assets/reference-payment.webp.asset.json";
const referenceLogo = referenceLogoAsset.url;

// A partir desta data, novas vendas passam a exibir o método real (express/referência).
// Vendas antigas permanecem como Referência por padrão.
const PAYMENT_METHOD_ROLLOUT_AT = new Date("2026-01-18T00:00:00.000Z");

const Receipts = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedMethod, setSelectedMethod] = useState("all");
  const [selectedGateway, setSelectedGateway] = useState("all");
  const [selectedCheckoutId, setSelectedCheckoutId] = useState("all");
  const [visibleCount, setVisibleCount] = useState(20);
  const [checkouts, setCheckouts] = useState<{ id: string; name: string }[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [configuredGateways, setConfiguredGateways] = useState<string[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const pixelsInitialized = useRef<Set<string>>(new Set());
  const [selectedPeriod, setSelectedPeriod] = useState<string>("all");
  const [customStartDate, setCustomStartDate] = useState<Date>();
  const [customEndDate, setCustomEndDate] = useState<Date>();
  
  const PAGE_SIZE = 200;
  const [receiptsOffset, setReceiptsOffset] = useState(0);
  const [transactionsOffset, setTransactionsOffset] = useState(0);
  const [hasMoreReceipts, setHasMoreReceipts] = useState(true);
  const [hasMoreTransactions, setHasMoreTransactions] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  
  // No longer needed - realtime updates state inline
  
  const autoCancelRanRef = useRef(false);

  // Helper to get date range from period
  const getDateRangeForPeriod = useCallback((period: string, startDate?: Date, endDate?: Date) => {
    const now = new Date();
    switch (period) {
      case "today":
        return { start: startOfDay(now), end: endOfDay(now) };
      case "yesterday":
        const yesterday = subDays(now, 1);
        return { start: startOfDay(yesterday), end: endOfDay(yesterday) };
      case "last7":
        return { start: startOfDay(subDays(now, 7)), end: endOfDay(now) };
      case "last30":
        return { start: startOfDay(subDays(now, 30)), end: endOfDay(now) };
      case "thisMonth":
        return { start: startOfMonth(now), end: endOfDay(now) };
      case "custom":
        if (startDate && endDate) {
          return { start: startOfDay(startDate), end: endOfDay(endDate) };
        }
        return null;
      default:
        return null; // "all"
    }
  }, []);

  // Helper: get status values for server-side filter
  const getStatusValues = useCallback((filter: string): string[] | null => {
    if (filter === "all") return null;
    if (filter === "pendente") return ["aguardando", "pending"];
    if (filter === "pago") return ["validado", "validated", "paid", "approved"];
    if (filter === "cancelado") return ["cancelled", "rejeitado", "rejected", "denied"];
    return null;
  }, []);

  useEffect(() => {
    if (user?.id) {
      loadReceipts(true);
      
      // Auto-cancel pending sales older than 24 hours (run once per session, non-blocking)
      if (!autoCancelRanRef.current) {
        autoCancelRanRef.current = true;
        (async () => {
          try {
            const { data: checkoutsData } = await supabase
              .from("checkouts")
              .select("id")
              .eq("user_id", user.id);
            const checkoutIds = checkoutsData?.map((c) => c.id) || [];
            if (checkoutIds.length > 0) {
              const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
              await Promise.all([
                supabase
                  .from("receipts")
                  .update({ status: "cancelled" })
                  .in("status", ["pending", "aguardando"])
                  .lt("created_at", oneDayAgo)
                  .in("checkout_id", checkoutIds),
                supabase
                  .from("transactions")
                  .update({ status: "cancelled" })
                  .eq("status", "pending")
                  .lt("created_at", oneDayAgo)
                  .in("checkout_id", checkoutIds),
              ]);
            }
          } catch (e) {
            console.error("Auto-cancel error:", e);
          }
        })();
      }

      // Real-time: reload first page on changes
      const receiptsChannel = supabase
        .channel('receipts-page-realtime')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'receipts' },
          () => { loadReceipts(true); }
        )
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'receipts' },
          () => { loadReceipts(true); }
        )
        .subscribe();

      const transactionsChannel = supabase
        .channel('receipts-transactions-realtime')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'transactions' },
          () => { loadReceipts(true); }
        )
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'transactions' },
          () => { loadReceipts(true); }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(receiptsChannel);
        supabase.removeChannel(transactionsChannel);
      };
    }
  }, [user?.id]);

  // Reload data when server-side filters change
  useEffect(() => {
    setVisibleCount(20);
    if (user?.id) {
      setLoading(true);
      loadReceipts(true);
    }
  }, [selectedCheckoutId, selectedStatus, selectedPeriod, customStartDate, customEndDate]);

  // Reset pagination when client-side filters change
  useEffect(() => {
    setVisibleCount(20);
  }, [searchTerm, selectedMethod, selectedGateway]);

  const loadReceipts = async (isReset = false) => {
    if (!user?.id) return;
    
    try {
      // Load checkouts and configured gateways in parallel (only on reset)
      if (isReset) {
        const [checkoutsRes, gatewayConfigsRes] = await Promise.all([
          supabase
            .from("checkouts")
            .select("id, name")
            .eq("user_id", user.id)
            .order("name"),
          supabase
            .from("gateway_configs")
            .select("gateway_id")
            .eq("user_id", user.id)
            .eq("active", true),
        ]);
        
        if (checkoutsRes.data) setCheckouts(checkoutsRes.data);
        
        const gwIds = new Set<string>();
        (gatewayConfigsRes.data || []).forEach(g => {
          if (g.gateway_id) gwIds.add(g.gateway_id);
        });
        setConfiguredGateways(Array.from(gwIds));
      }

      // Calculate date range for server-side filter
      const dateRange = getDateRangeForPeriod(selectedPeriod, customStartDate, customEndDate);
      const statusValues = getStatusValues(selectedStatus);

      // Build query with server-side filters
      const applyFilters = (q: any) => {
        if (selectedCheckoutId !== "all") {
          q = q.eq("checkout_id", selectedCheckoutId);
        }
        if (dateRange) {
          q = q.gte("created_at", dateRange.start.toISOString())
               .lte("created_at", dateRange.end.toISOString());
        }
        if (statusValues) {
          q = q.in("status", statusValues);
        }
        return q;
      };

      const rFrom = isReset ? 0 : receiptsOffset;
      const tFrom = isReset ? 0 : transactionsOffset;

      let receiptsQuery = supabase
        .from("receipts")
        .select(`*, checkouts!inner(name, user_id, payment_entity, payment_gateway)`)
        .eq("checkouts.user_id", user.id)
        .order("created_at", { ascending: false })
        .range(rFrom, rFrom + PAGE_SIZE - 1);
      receiptsQuery = applyFilters(receiptsQuery);

      let transactionsQuery = supabase
        .from("transactions")
        .select(`*, checkouts!inner(name, user_id, payment_entity, payment_gateway)`)
        .eq("checkouts.user_id", user.id)
        .order("created_at", { ascending: false })
        .range(tFrom, tFrom + PAGE_SIZE - 1);
      transactionsQuery = applyFilters(transactionsQuery);

      const [receiptsRes, transactionsRes] = await Promise.all([
        receiptsQuery,
        transactionsQuery,
      ]);

      if (receiptsRes.error) throw receiptsRes.error;
      if (transactionsRes.error) throw transactionsRes.error;

      const newReceipts = receiptsRes.data || [];
      const newTransactions = transactionsRes.data || [];

      if (isReset) {
        setReceipts(newReceipts);
        setTransactions(newTransactions);
        setReceiptsOffset(newReceipts.length);
        setTransactionsOffset(newTransactions.length);
      } else {
        setReceipts(prev => [...prev, ...newReceipts]);
        setTransactions(prev => [...prev, ...newTransactions]);
        setReceiptsOffset(prev => prev + newReceipts.length);
        setTransactionsOffset(prev => prev + newTransactions.length);
      }

      setHasMoreReceipts(newReceipts.length === PAGE_SIZE);
      setHasMoreTransactions(newTransactions.length === PAGE_SIZE);
    } catch (error: any) {
      toast({
        title: "Erro ao carregar vendas",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    await loadReceipts(false);
  };

  // OPTIMIZED: Faster pixel initialization with onload event instead of timeout
  const initializeFacebookPixel = async (pixelId: string): Promise<boolean> => {
    const startTime = performance.now();
    
    if (pixelsInitialized.current.has(pixelId)) {
      return true; // Already initialized
    }

    try {
      // Check if fbq exists and is ready
      if (typeof window === 'undefined') return false;
      
      if (!(window as any).fbq?.callMethod) {
        // Load Facebook Pixel script with onload event (no timeout)
        await new Promise<void>((resolve, reject) => {
          // Create stub first
          const n: any = (window as any).fbq = function() {
            n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
          };
          if (!(window as any)._fbq) (window as any)._fbq = n;
          n.push = n;
          n.loaded = true;
          n.version = '2.0';
          n.queue = [];
          
          const script = document.createElement('script');
          script.async = true;
          script.src = 'https://connect.facebook.net/en_US/fbevents.js';
          
          // OPTIMIZED: Use onload directly instead of setTimeout
          script.onload = () => {
            console.log(`⚡ FB script loaded in ${(performance.now() - startTime).toFixed(0)}ms`);
            resolve();
          };
          script.onerror = () => reject(new Error('Facebook Pixel script failed'));
          
          const firstScript = document.getElementsByTagName('script')[0];
          firstScript.parentNode?.insertBefore(script, firstScript);
        });
      }

      // Initialize the pixel
      (window as any).fbq('init', pixelId);
      pixelsInitialized.current.add(pixelId);
      console.log(`⚡ Pixel ${pixelId} initialized in ${(performance.now() - startTime).toFixed(0)}ms`);
      return true;
    } catch (error) {
      console.error(`Error initializing Facebook Pixel ${pixelId}:`, error);
      return false;
    }
  };

  const trackPurchaseEvent = async (receipt: any) => {
    const startTime = performance.now();
    
    try {
      // Get the checkout owner's user_id
      const checkoutUserId = receipt.checkouts?.user_id;
      
      if (!checkoutUserId) {
        console.error("❌ Cannot track - checkout has no user_id");
        return;
      }

      // Get Facebook Pixels ONLY for this user (owner of the checkout)
      const { data: pixels, error: pixelsError } = await supabase
        .from("facebook_pixels")
        .select("*")
        .eq("active", true)
        .eq("user_id", checkoutUserId);

      if (pixelsError) {
        console.error("Error loading pixels:", pixelsError);
        return;
      }

      // Filter to only include global pixels (no checkout_id) or matching checkout
      const filteredPixels = (pixels || []).filter(p => 
        !p.checkout_id || p.checkout_id === receipt.checkout_id
      );

      if (filteredPixels.length === 0) {
        console.log("No Facebook Pixels configured for this user/checkout");
        return;
      }

      console.log(`🎯 Found ${filteredPixels.length} Facebook Pixel(s) for user ${checkoutUserId}:`, 
        filteredPixels.map(p => ({ pixel_id: p.pixel_id, checkout_id: p.checkout_id || 'global' }))
      );

      // OPTIMIZED: Initialize and track on ALL pixels in parallel
      const trackingPromises = filteredPixels.map(async (pixel) => {
        const initialized = await initializeFacebookPixel(pixel.pixel_id);
        
        if (initialized && (window as any).fbq) {
          (window as any).fbq('trackSingle', pixel.pixel_id, 'Purchase', {
            value: receipt.amount,
            currency: 'AOA',
            content_name: receipt.checkouts?.name,
            content_ids: [receipt.checkout_id],
            content_type: 'product',
          });
          console.log(`⚡ Purchase tracked on ${pixel.pixel_id} in ${(performance.now() - startTime).toFixed(0)}ms`);
          return true;
        }
        return false;
      });

      const results = await Promise.all(trackingPromises);
      const successCount = results.filter(Boolean).length;

      console.log(`⚡ Total tracking time: ${(performance.now() - startTime).toFixed(0)}ms`);

      if (successCount > 0) {
        toast({
          title: "✅ Evento Purchase enviado!",
          description: `${successCount} pixel(s) rastrearam em ${(performance.now() - startTime).toFixed(0)}ms`,
        });
      }
    } catch (error) {
      console.error("Error tracking Purchase event:", error);
    }
  };

  const handleApproveReceipt = async (receiptId: string) => {
    try {
      // Find the receipt to get its data
      const receipt = receipts.find(r => r.id === receiptId);
      
      if (!receipt) {
        throw new Error("Recibo não encontrado");
      }

      // 1. Buscar transaction_id ANTES de apagar (para manter orderId consistente no UTMify)
      const { data: matchingTx } = await supabase
        .from("transactions")
        .select("id")
        .eq("checkout_id", receipt.checkout_id)
        .eq("customer_phone", receipt.customer_phone)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const matchingTransactionId = matchingTx?.id || null;
      console.log("🔗 Transaction ID for UTMify orderId:", matchingTransactionId || "none (will use receipt.id)");

      // 2. Update receipt status
      const { error: updateError } = await supabase
        .from("receipts")
        .update({ status: "validado" })
        .eq("id", receiptId);

      if (updateError) throw updateError;

      // Generate event_id for deduplication
      const eventId = `${receipt.checkout_id}_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      const startTime = performance.now();

      // 3. Fire client-side tracking and server-side CAPI + webhook in PARALLEL (fire-and-forget)
      // IMPORTANTE: notify-webhook é chamado ANTES de apagar transactions para que o UTMify
      // possa resolver o orderId correcto
      console.log("⚡ Sending client-side + CAPI + webhook in parallel...");

      // Track Purchase event on Facebook Pixels (client-side) - no await
      trackPurchaseEvent(receipt);

      // Send server-side conversion event to Facebook CAPI (fire-and-forget)
      invokeEmpire('send-facebook-conversion', {
        body: { 
          receiptId: receiptId,
          eventId: eventId,
          eventSourceUrl: window.location.href
        }
      }).then(({ error }) => {
        if (error) console.error("⚠️ CAPI error:", error);
        else console.log(`⚡ CAPI sent in ${(performance.now() - startTime).toFixed(0)}ms`);
      }).catch(err => console.error("⚠️ CAPI exception:", err));

      // Trigger webhook for purchase_confirmed WITH transactionId (fire-and-forget)
      invokeEmpire('notify-webhook', {
        body: { 
          receiptId: receiptId,
          transactionId: matchingTransactionId,
          eventType: 'purchase_confirmed'
        }
      }).then(({ error }) => {
        if (error) console.error("⚠️ Webhook error:", error);
        else console.log(`⚡ Webhook sent in ${(performance.now() - startTime).toFixed(0)}ms`);
      }).catch(err => console.error("⚠️ Webhook exception:", err));

      // 4. Apagar transactions duplicadas DEPOIS de enviar ao webhook/UTMify
      const { error: deleteError } = await supabase
        .from("transactions")
        .delete()
        .eq("checkout_id", receipt.checkout_id)
        .eq("customer_phone", receipt.customer_phone);

      if (deleteError) {
        console.error("Error removing duplicate transactions:", deleteError);
      }

      toast({
        title: "Venda aprovada!",
        description: "A venda foi validada e enviada ao Facebook Ads Manager.",
      });

      // Reload receipts
      await loadReceipts(true);
    } catch (error: any) {
      toast({
        title: "Erro ao aprovar venda",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleRejectReceipt = async (receiptId: string) => {
    try {
      // Find the receipt to get its data
      const receipt = receipts.find(r => r.id === receiptId);
      
      if (!receipt) {
        throw new Error("Recibo não encontrado");
      }

      // Update receipt status to rejected
      const { error: updateError } = await supabase
        .from("receipts")
        .update({ status: "rejeitado" })
        .eq("id", receiptId);

      if (updateError) throw updateError;

      // Remove duplicate transactions for the same customer+checkout
      const { error: deleteError } = await supabase
        .from("transactions")
        .delete()
        .eq("checkout_id", receipt.checkout_id)
        .eq("customer_phone", receipt.customer_phone);

      if (deleteError) {
        console.error("Error removing duplicate transactions:", deleteError);
      }

      // Trigger webhook for purchase_failed
      try {
        console.log("📤 Triggering purchase_failed webhook...");
        const { error: webhookError } = await invokeEmpire('notify-webhook', {
          body: { 
            receiptId: receiptId,
            eventType: 'purchase_failed'
          }
        });

        if (webhookError) {
          console.error("⚠️ Error triggering purchase_failed webhook:", webhookError);
        } else {
          console.log("✅ purchase_failed webhook triggered");
        }
      } catch (err) {
        console.error("⚠️ Exception triggering webhook:", err);
      }

      toast({
        title: "Venda rejeitada",
        description: "O comprovativo foi marcado como inválido.",
      });

      // Reload receipts
      await loadReceipts(true);
    } catch (error: any) {
      toast({
        title: "Erro ao rejeitar venda",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  // Helper to determine the payment method for a sale
  const getPaymentMethod = useCallback((sale: any): 'express' | 'reference' => {
    if (sale.type === 'receipt' || sale.file_url) return 'reference';
    const createdAt = sale.created_at ? new Date(sale.created_at) : null;
    const canUseMethod = createdAt ? createdAt >= PAYMENT_METHOD_ROLLOUT_AT : false;
    if (canUseMethod && sale.method === 'express') return 'express';
    return 'reference';
  }, []);

  // Entity-to-gateway mapping for known entities
  const ENTITY_GATEWAY_MAP: Record<string, string> = {
    '00525': 'ekwanza',
    '00516': 'paypay',
    '00509': 'unitelmoney',
  };

  const GATEWAY_LABELS: Record<string, string> = {
    'manual': 'Manual',
    'ekwanza': 'É-Kwanza',
    'paypay': 'PayPay',
    'unitelmoney': 'Unitel Money',
    'clickpay': 'ClickPay',
    'empire_pay': 'Empire Pay',
  };

  const GATEWAY_LOGOS: Record<string, string> = {
    'ekwanza': ekwanzaLogo,
    'paypay': paypayLogo,
    'unitelmoney': unitelMoneyLogo,
    'clickpay': clickpayLogo,
    'empire_pay': empireLogo,
  };

  // Helper to determine gateway/source for a sale
  const getSaleGateway = useCallback((sale: any): string => {
    // For transactions with explicit source
    if (sale.type === 'transaction') {
      const source = sale.source || 'manual';
      if (source === 'empire_pay') return 'empire_pay';
      if (source === 'clickpay') return 'clickpay';
    }

    // Check checkout's payment_gateway first
    const pgw = sale.checkouts?.payment_gateway;
    if (pgw === 'clickpay') return 'clickpay';
    if (pgw === 'empire_pay') return 'empire_pay';

    // Check checkout's payment_entity to map to gateway
    const entity = sale.checkouts?.payment_entity;
    if (entity && ENTITY_GATEWAY_MAP[entity]) {
      return ENTITY_GATEWAY_MAP[entity];
    }

    // Receipts with file_url are manual uploads
    if (sale.type === 'receipt' || sale.file_url) return 'manual';

    return 'manual';
  }, []);

  // Memoize: combine receipts + transactions, dedup, sort (date filtering is now server-side)
  const allSales = useMemo(() => {
    const receiptKeys = new Set(
      receipts.map(r => `${r.checkout_id}::${r.customer_phone}`)
    );
    
    const combined = [
      ...receipts.map(r => ({ ...r, type: 'receipt' })),
      ...transactions
        .filter(t => !receiptKeys.has(`${t.checkout_id}::${t.customer_phone}`))
        .map(t => ({ ...t, type: 'transaction' }))
    ];
    
    combined.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return combined;
  }, [receipts, transactions]);

  // Helper to check if status matches the filter group
  const statusMatchesFilter = useCallback((saleStatus: string, filterStatus: string) => {
    if (filterStatus === "all") return true;
    if (filterStatus === "pendente") return saleStatus === "aguardando" || saleStatus === "pending";
    if (filterStatus === "pago") return saleStatus === "validado" || saleStatus === "validated" || saleStatus === "paid" || saleStatus === "approved";
    if (filterStatus === "cancelado") return saleStatus === "cancelled" || saleStatus === "rejeitado" || saleStatus === "rejected" || saleStatus === "denied";
    return false;
  }, []);

  // Memoize filtered results (only client-side filters: search, method, gateway)
  const filteredReceipts = useMemo(() => {
    const searchLower = searchTerm.toLowerCase();
    
    return allSales.filter(sale => {
      const matchesSearch = !searchTerm ||
        sale.customer_name?.toLowerCase().includes(searchLower) ||
        sale.customer_email?.toLowerCase().includes(searchLower) ||
        sale.checkouts?.name?.toLowerCase().includes(searchLower);
      const matchesMethod = selectedMethod === "all" || getPaymentMethod(sale) === selectedMethod;
      const matchesGateway = selectedGateway === "all" || getSaleGateway(sale) === selectedGateway;
      
      return matchesSearch && matchesMethod && matchesGateway;
    });
  }, [allSales, searchTerm, selectedMethod, selectedGateway, getPaymentMethod, getSaleGateway]);

  const visibleReceipts = useMemo(() => filteredReceipts.slice(0, visibleCount), [filteredReceipts, visibleCount]);
  const hasMoreClientSide = visibleCount < filteredReceipts.length;
  const hasMoreServerSide = hasMoreReceipts || hasMoreTransactions;

  // Memoize stats
  const stats = useMemo(() => {
    // Stats are based on all loaded data (already server-side filtered)
    const salesForStats = allSales;

    let validated = 0, validatedValue = 0;
    let pending = 0, pendingValue = 0;
    let rejected = 0, rejectedValue = 0;
    let cancelled = 0, cancelledValue = 0;
    let totalValue = 0;

    for (const r of salesForStats) {
      const amt = r.amount;
      totalValue += amt;
      const s = r.status;
      if (s === "validado" || s === "paid" || s === "validated" || s === "approved") {
        validated++; validatedValue += amt;
      } else if (s === "aguardando" || s === "pending") {
        pending++; pendingValue += amt;
      } else if (s === "rejeitado" || s === "rejected" || s === "denied") {
        rejected++; rejectedValue += amt;
      } else if (s === "cancelled") {
        cancelled++; cancelledValue += amt;
      }
    }

    return {
      total: salesForStats.length,
      validated, validatedValue,
      pending, pendingValue,
      rejected, rejectedValue,
      cancelled, cancelledValue,
      totalValue
    };
  }, [allSales]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "validado":
      case "validated": 
      case "paid":
      case "approved":
        return "bg-green-500/20 text-green-500 border-green-500/30 hover:bg-green-500/30";
      case "aguardando":
      case "pending":
        return "bg-orange-500/20 text-orange-500 border-orange-500/30 hover:bg-orange-500/30";
      case "rejeitado":
      case "rejected":
      case "denied":
      case "cancelled":
        return "bg-red-500/20 text-red-500 border-red-500/30 hover:bg-red-500/30";
      default: 
        return "bg-muted/20 text-muted-foreground border-muted/30";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "paid": return "Pago";
      case "validated": case "validado": case "approved": return "Aprovado";
      case "pending": return "Pendente";
      case "aguardando": return "Aguardando";
      case "rejected": case "rejeitado": case "denied": return "Rejeitado";
      case "cancelled": return "Cancelado";
      default: return status;
    }
  };

  const formatCurrency = (value: number) => {
    return `${value.toLocaleString()},00 Kz`;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit", 
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Carregando...</p>
      </div>
    );
  }

  return (
    <PageTransition className="space-y-8">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button
          variant="outline"
          onClick={() => navigate("/dashboard")}
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Voltar
        </Button>
        <div>
          <h1 className="text-3xl font-bold text-empire-gold flex items-center gap-3">
            <ShoppingBag className="w-8 h-8" />
            Minhas Vendas
          </h1>
          <p className="text-muted-foreground">
            Acompanhe todas as vendas realizadas nos seus checkouts
          </p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Vendas Pagas */}
        <Card className="border-2 border-green-500/30 bg-gradient-to-br from-green-500/5 to-transparent hover:border-green-500/50 transition-all">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Vendas Pagas
            </CardTitle>
            <CheckCircle className="h-6 w-6 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-500 mb-1">
              {stats.validatedValue.toLocaleString()} KZ
            </div>
            <p className="text-xs text-muted-foreground">
              {stats.validated} vendas confirmadas
            </p>
          </CardContent>
        </Card>

        {/* Vendas Pendentes */}
        <Card className="border-2 border-orange-500/30 bg-gradient-to-br from-orange-500/5 to-transparent hover:border-orange-500/50 transition-all">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Vendas Pendentes
            </CardTitle>
            <Clock className="h-6 w-6 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-orange-500 mb-1">
              {stats.pendingValue.toLocaleString()} KZ
            </div>
            <p className="text-xs text-muted-foreground">
              {stats.pending} aguardando confirmação
            </p>
          </CardContent>
        </Card>

        {/* Vendas Canceladas (inclui canceladas após 1h) */}
        <Card className="border-2 border-red-500/30 bg-gradient-to-br from-red-500/5 to-transparent hover:border-red-500/50 transition-all">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Vendas Canceladas
            </CardTitle>
            <XCircle className="h-6 w-6 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-500 mb-1">
              {(stats.rejectedValue + stats.cancelledValue).toLocaleString()} KZ
            </div>
            <p className="text-xs text-muted-foreground">
              {stats.rejected + stats.cancelled} vendas não processadas
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-empire-gold">Filtros</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4">
            {/* Search and Checkout Filter */}
            <div className="flex flex-col md:flex-row gap-3">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por nome, email ou referência..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="empire-input pl-10"
                  />
                </div>
              </div>
              <div className="w-full md:w-64">
                <Select value={selectedCheckoutId} onValueChange={setSelectedCheckoutId}>
                  <SelectTrigger className="empire-input">
                    <Store className="w-4 h-4 mr-2 text-muted-foreground" />
                    <SelectValue placeholder="Filtrar por checkout" />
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
            </div>

            {/* Period Filter */}
            <div className="space-y-3">
              <span className="text-sm font-medium text-muted-foreground">Período:</span>
              <div className="flex flex-wrap gap-2">
                {[
                  { value: "all", label: "Todos" },
                  { value: "today", label: "Hoje" },
                  { value: "yesterday", label: "Ontem" },
                  { value: "last7", label: "7 dias" },
                  { value: "last30", label: "30 dias" },
                  { value: "thisMonth", label: "Este mês" },
                ].map((period) => (
                  <Button
                    key={period.value}
                    variant={selectedPeriod === period.value ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedPeriod(period.value)}
                    className={selectedPeriod === period.value ? "empire-button" : ""}
                  >
                    {period.label}
                  </Button>
                ))}
                
                {/* Custom Date Range Picker */}
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant={selectedPeriod === "custom" ? "default" : "outline"}
                      size="sm"
                      className={cn(
                        "min-w-[220px] justify-start",
                        selectedPeriod === "custom" && "empire-button"
                      )}
                    >
                      <CalendarIcon className="w-4 h-4 mr-2" />
                      {selectedPeriod === "custom" && customStartDate && customEndDate
                        ? `${format(customStartDate, 'dd/MM/yyyy')} – ${format(customEndDate, 'dd/MM/yyyy')}`
                        : "Personalizar período"
                      }
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <div className="flex flex-col sm:flex-row">
                      <div className="p-3 border-b sm:border-b-0 sm:border-r border-border">
                        <p className="text-xs font-medium text-muted-foreground mb-2 text-center">Data Início</p>
                        <CalendarComponent
                          mode="single"
                          selected={customStartDate}
                          onSelect={(date) => {
                            setCustomStartDate(date);
                            if (date && customEndDate && date <= customEndDate) {
                              setSelectedPeriod("custom");
                            }
                          }}
                          className={cn("pointer-events-auto")}
                          disabled={(date) => customEndDate ? date > customEndDate : false}
                        />
                      </div>
                      <div className="p-3">
                        <p className="text-xs font-medium text-muted-foreground mb-2 text-center">Data Fim</p>
                        <CalendarComponent
                          mode="single"
                          selected={customEndDate}
                          onSelect={(date) => {
                            setCustomEndDate(date);
                            if (customStartDate && date && customStartDate <= date) {
                              setSelectedPeriod("custom");
                            }
                          }}
                          className={cn("pointer-events-auto")}
                          disabled={(date) => customStartDate ? date < customStartDate : false}
                        />
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Status Filter */}
            <div className="space-y-3 pt-4 border-t border-border/30">
              <span className="text-sm font-medium text-muted-foreground">Status:</span>
              <div className="flex flex-wrap gap-2">
                {[
                  { value: "all", label: "Todos", icon: Filter },
                  { value: "pago", label: "Aprovado", icon: CheckCircle },
                  { value: "pendente", label: "Pendente", icon: Clock },
                  { value: "cancelado", label: "Cancelado", icon: Ban },
                ].map((status) => (
                  <Button
                    key={status.value}
                    variant={selectedStatus === status.value ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedStatus(status.value)}
                    className={selectedStatus === status.value ? "empire-button" : ""}
                  >
                    <status.icon className="w-4 h-4 mr-1" />
                    {status.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* Method Filter */}
            <div className="space-y-3 pt-4 border-t border-border/30">
              <span className="text-sm font-medium text-muted-foreground">Método:</span>
              <div className="flex flex-wrap gap-2">
                {[
                  { value: "all", label: "Todos", logo: null },
                  { value: "express", label: "Express", logo: expressLogo },
                  { value: "reference", label: "Referência", logo: referenceLogo },
                ].map((method) => (
                  <Button
                    key={method.value}
                    variant={selectedMethod === method.value ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedMethod(method.value)}
                    className={cn(
                      "flex items-center gap-1.5",
                      selectedMethod === method.value ? "empire-button" : ""
                    )}
                  >
                    {method.logo && (
                      <img
                        src={method.logo}
                        alt={method.label}
                        className="w-4 h-4 object-contain rounded-sm"
                      />
                    )}
                    {method.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* Gateway Filter - only show configured gateways */}
            {configuredGateways.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-border/30">
                <span className="text-sm font-medium text-muted-foreground">Gateway:</span>
                <div className="flex flex-wrap gap-2">
                  {[
                    { value: "all", label: "Todos" },
                    ...configuredGateways
                      .sort()
                      .map(gw => ({
                        value: gw,
                        label: GATEWAY_LABELS[gw] || gw,
                      })),
                  ].map((gw) => (
                    <Button
                      key={gw.value}
                      variant={selectedGateway === gw.value ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSelectedGateway(gw.value)}
                      className={cn(
                        "flex items-center gap-1.5",
                        selectedGateway === gw.value ? "empire-button" : ""
                      )}
                    >
                      {GATEWAY_LOGOS[gw.value] && (
                        <img
                          src={GATEWAY_LOGOS[gw.value]}
                          alt={gw.label}
                          className="w-4 h-4 object-contain rounded-sm"
                        />
                      )}
                      {gw.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Receipts List */}
      {/* Sales List */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-empire-gold">
            Vendas Realizadas ({filteredReceipts.length})
          </CardTitle>
          <CardDescription>
            A mostrar {Math.min(visibleCount, filteredReceipts.length)} de {filteredReceipts.length} vendas
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredReceipts.length === 0 ? (
            <div className="text-center py-12">
              <ShoppingBag className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-empire-gold mb-2">
                {searchTerm || selectedStatus !== "all" 
                  ? "Nenhum resultado encontrado" 
                  : "Nenhuma venda registrada"
                }
              </h3>
              <p className="text-muted-foreground">
                {searchTerm || selectedStatus !== "all"
                  ? "Tente ajustar os filtros de busca"
                  : "As vendas realizadas nos seus checkouts aparecerão aqui"
                }
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Data</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Produto</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Cliente</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Email</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Telefone</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Status</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Método</th>
                    <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">Valor</th>
                    <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleReceipts.map((receipt) => (
                    <tr key={receipt.id} className="border-b border-border/50 hover:bg-muted/5 transition-colors">
                      <td className="py-3 px-4 text-sm text-muted-foreground">
                        {formatDate(receipt.created_at)}
                      </td>
                      <td className="py-3 px-4 text-sm text-empire-light font-medium">
                        {receipt.checkouts?.name || 'N/A'}
                      </td>
                      <td className="py-3 px-4 text-sm text-empire-light">
                        {receipt.customer_name}
                      </td>
                      <td className="py-3 px-4 text-sm text-muted-foreground">
                        {receipt.customer_email || 'N/A'}
                      </td>
                      <td className="py-3 px-4 text-sm text-muted-foreground">
                        {receipt.customer_phone}
                      </td>
                      <td className="py-3 px-4">
                        <Badge className={getStatusColor(receipt.status)}>
                          {getStatusText(receipt.status)}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        {(() => {
                          // Receipts (comprovativo) são sempre Referência
                          if (receipt.type === 'receipt' || receipt.file_url) {
                            return (
                              <Badge className="bg-blue-500/20 text-blue-400 border-blue-500/30 border">
                                <CreditCard className="h-3 w-3 mr-1" />
                                Referência
                              </Badge>
                            );
                          }

                          // Só após a data de rollout é que confiamos no campo method
                          const createdAt = receipt.created_at ? new Date(receipt.created_at) : null;
                          const canUseMethod = createdAt ? createdAt >= PAYMENT_METHOD_ROLLOUT_AT : false;

                          if (canUseMethod && receipt.method === 'express') {
                            return (
                              <Badge className="bg-orange-500/20 text-orange-400 border-orange-500/30 border">
                                <Zap className="h-3 w-3 mr-1" />
                                Express
                              </Badge>
                            );
                          }

                          // Padrão: Referência
                          return (
                            <Badge className="bg-blue-500/20 text-blue-400 border-blue-500/30 border">
                              <CreditCard className="h-3 w-3 mr-1" />
                              Referência
                            </Badge>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-4 text-sm font-bold text-empire-gold text-right">
                        {formatCurrency(receipt.amount)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-2">
                          {receipt.file_url && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex items-center gap-2"
                              onClick={() => window.open(receipt.file_url, '_blank')}
                            >
                              <FileText className="w-4 h-4" />
                              Ver Comprovante
                            </Button>
                          )}
                          {receipt.file_url && (receipt.status === "aguardando" || receipt.status === "pending") && (
                            <>
                              <Button
                                variant="default"
                                size="sm"
                                className="empire-button flex items-center gap-2"
                                onClick={() => handleApproveReceipt(receipt.id)}
                              >
                                <CheckCircle className="w-4 h-4" />
                                Aprovar
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                className="flex items-center gap-2"
                                onClick={() => handleRejectReceipt(receipt.id)}
                              >
                                <XCircle className="w-4 h-4" />
                                Rejeitar
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {hasMoreClientSide && (
                <div className="flex justify-center mt-6">
                  <Button
                    variant="outline"
                    onClick={() => setVisibleCount(prev => prev + 20)}
                    className="empire-button px-8"
                  >
                    Mostrar mais ({filteredReceipts.length - visibleCount} restantes)
                  </Button>
                </div>
              )}
              {!hasMoreClientSide && hasMoreServerSide && (
                <div className="flex justify-center mt-6">
                  <Button
                    variant="outline"
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="empire-button px-8"
                  >
                    {loadingMore ? "Carregando..." : "Carregar mais vendas do servidor"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </PageTransition>
  );
};

export default Receipts;
export const Route = createFileRoute("/_authenticated/dashboard/vendas")({
  ssr: false,
  head: () => ({ meta: [{ title: "Vendas | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Vendas | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Receipts,
});
