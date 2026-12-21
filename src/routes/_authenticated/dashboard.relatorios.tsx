import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useMemo, useRef, lazy, Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  ArrowLeft,
  FileText,
  TrendingDown,
  Smartphone,
  Clock,
  ShoppingCart,
  DollarSign,
  BarChart3,
  Download,
  AlertTriangle,
  Lightbulb
} from "lucide-react";
import { useNavigate } from "@/lib/navigation";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/components/ui/use-toast";

// Lazy-loaded report components — only the active tab is loaded
const FunnelReport = lazy(() => import("@/components/reports/FunnelReport").then(m => ({ default: m.FunnelReport })));
const DevicesReport = lazy(() => import("@/components/reports/DevicesReport").then(m => ({ default: m.DevicesReport })));
const HoursHeatmapReport = lazy(() => import("@/components/reports/HoursHeatmapReport").then(m => ({ default: m.HoursHeatmapReport })));
const OrderBumpsReport = lazy(() => import("@/components/reports/OrderBumpsReport").then(m => ({ default: m.OrderBumpsReport })));
const FinancialReport = lazy(() => import("@/components/reports/FinancialReport").then(m => ({ default: m.FinancialReport })));
const CheckoutComparisonReport = lazy(() => import("@/components/reports/CheckoutComparisonReport").then(m => ({ default: m.CheckoutComparisonReport })));
import PageTransition from "@/components/PageTransition";

const ReportFallback = () => (
  <div className="flex items-center justify-center py-16">
    <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
  </div>
);


const Reports = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const [dateRange, setDateRange] = useState("30d");
  const [loading, setLoading] = useState(true);
  const initialLoadRef = useRef(true);
  const [checkouts, setCheckouts] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [accesses, setAccesses] = useState<any[]>([]);
  const [orderbumps, setOrderbumps] = useState<any[]>([]);
  const [selectedCheckout, setSelectedCheckout] = useState<string>("all");

  useEffect(() => {
    if (user?.id) {
      loadData();
    }
  }, [user?.id]);

  const loadData = async () => {
    if (!user?.id) return;
    
    try {
      if (initialLoadRef.current) setLoading(true);
      
      // Load all data in parallel
      const [checkoutsRes, transactionsRes, receiptsRes, accessesRes, orderbumpsRes] = await Promise.all([
        supabase.from("checkouts").select("*").eq("user_id", user.id),
        supabase.from("transactions").select("*, checkouts!inner(user_id, name)").eq("checkouts.user_id", user.id),
        supabase.from("receipts").select("*, checkouts!inner(user_id, name)").eq("checkouts.user_id", user.id),
        supabase.from("checkout_accesses").select("*, checkouts!inner(user_id, name)").eq("checkouts.user_id", user.id),
        supabase.from("orderbumps").select("*").eq("user_id", user.id)
      ]);

      if (checkoutsRes.error) throw checkoutsRes.error;
      if (transactionsRes.error) throw transactionsRes.error;
      if (receiptsRes.error) throw receiptsRes.error;
      if (accessesRes.error) throw accessesRes.error;
      if (orderbumpsRes.error) throw orderbumpsRes.error;

      setCheckouts(checkoutsRes.data || []);
      setTransactions(transactionsRes.data || []);
      setReceipts(receiptsRes.data || []);
      setAccesses(accessesRes.data || []);
      setOrderbumps(orderbumpsRes.data || []);
    } catch (error: any) {
      toast({
        title: "Erro ao carregar dados",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      initialLoadRef.current = false;
    }
  };

  // Filter data by date range
  const filteredData = useMemo(() => {
    const now = new Date();
    let startDate = new Date();
    let endDate = new Date(now);

    switch (dateRange) {
      case "yesterday":
        startDate.setDate(now.getDate() - 1);
        startDate.setHours(0, 0, 0, 0);
        endDate.setDate(now.getDate() - 1);
        endDate.setHours(23, 59, 59, 999);
        break;
      case "7d":
        startDate.setDate(now.getDate() - 7);
        break;
      case "30d":
        startDate.setDate(now.getDate() - 30);
        break;
      case "90d":
        startDate.setDate(now.getDate() - 90);
        break;
      case "all":
        startDate = new Date(0);
        break;
      default:
        startDate.setDate(now.getDate() - 30);
    }

    const filterByDate = (items: any[], dateField: string) => {
      return items.filter(item => {
        const itemDate = new Date(item[dateField]);
        const matchesDate = itemDate >= startDate && itemDate <= endDate;
        const matchesCheckout = selectedCheckout === "all" || item.checkout_id === selectedCheckout;
        return matchesDate && matchesCheckout;
      });
    };

    return {
      transactions: filterByDate(transactions, 'created_at'),
      receipts: filterByDate(receipts, 'created_at'),
      accesses: filterByDate(accesses, 'accessed_at'),
    };
  }, [dateRange, selectedCheckout, transactions, receipts, accesses]);

  const dateRangeOptions = [
    { value: "yesterday", label: "Ontem" },
    { value: "7d", label: "7 dias" },
    { value: "30d", label: "30 dias" },
    { value: "90d", label: "90 dias" },
    { value: "all", label: "Todo o período" }
  ];

  if (loading && initialLoadRef.current) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Carregando relatórios...</p>
      </div>
    );
  }

  return (
    <PageTransition className="space-y-6 min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/dashboard")}
            className="w-fit"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar
          </Button>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-empire-gold flex items-center gap-2 sm:gap-3">
              <FileText className="w-6 h-6 sm:w-7 sm:h-7 md:w-8 md:h-8 flex-shrink-0" />
              <span className="truncate">Relatórios Avançados</span>
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Visão estratégica e análise comportamental
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {dateRangeOptions.map((option) => (
              <Button
                key={option.value}
                variant={dateRange === option.value ? "default" : "outline"}
                size="sm"
                onClick={() => setDateRange(option.value)}
                className={`text-xs sm:text-sm ${dateRange === option.value ? "empire-button" : ""}`}
              >
                {option.label}
              </Button>
            ))}
          </div>
          
          <Select value={selectedCheckout} onValueChange={setSelectedCheckout}>
            <SelectTrigger className="w-full sm:w-[200px]">
              <SelectValue placeholder="Todos os checkouts" />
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

      {/* Report Tabs */}
      <Tabs defaultValue="funnel" className="space-y-6 min-w-0">
        <TabsList className="grid w-full grid-cols-3 sm:grid-cols-3 md:grid-cols-6 h-auto gap-1 bg-muted/50 p-1.5">
          <TabsTrigger value="funnel" className="flex items-center justify-center gap-1 sm:gap-2 text-xs py-2 px-1 sm:px-2 rounded-lg transition-all duration-300 ease-out data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/25 data-[state=active]:ring-1 data-[state=active]:ring-emerald-400/30 data-[state=active]:scale-[1.02] hover:bg-emerald-600/10">
            <TrendingDown className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
            <span className="hidden sm:inline truncate">Funil</span>
          </TabsTrigger>
          <TabsTrigger value="devices" className="flex items-center justify-center gap-1 sm:gap-2 text-xs py-2 px-1 sm:px-2 rounded-lg transition-all duration-300 ease-out data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/25 data-[state=active]:ring-1 data-[state=active]:ring-emerald-400/30 data-[state=active]:scale-[1.02] hover:bg-emerald-600/10">
            <Smartphone className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
            <span className="hidden sm:inline truncate">Dispositivos</span>
          </TabsTrigger>
          <TabsTrigger value="hours" className="flex items-center justify-center gap-1 sm:gap-2 text-xs py-2 px-1 sm:px-2 rounded-lg transition-all duration-300 ease-out data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/25 data-[state=active]:ring-1 data-[state=active]:ring-emerald-400/30 data-[state=active]:scale-[1.02] hover:bg-emerald-600/10">
            <Clock className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
            <span className="hidden sm:inline truncate">Horários</span>
          </TabsTrigger>
          <TabsTrigger value="orderbumps" className="flex items-center justify-center gap-1 sm:gap-2 text-xs py-2 px-1 sm:px-2 rounded-lg transition-all duration-300 ease-out data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/25 data-[state=active]:ring-1 data-[state=active]:ring-emerald-400/30 data-[state=active]:scale-[1.02] hover:bg-emerald-600/10">
            <ShoppingCart className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
            <span className="hidden sm:inline truncate">OrderBumps</span>
          </TabsTrigger>
          <TabsTrigger value="financial" className="flex items-center justify-center gap-1 sm:gap-2 text-xs py-2 px-1 sm:px-2 rounded-lg transition-all duration-300 ease-out data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/25 data-[state=active]:ring-1 data-[state=active]:ring-emerald-400/30 data-[state=active]:scale-[1.02] hover:bg-emerald-600/10">
            <DollarSign className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
            <span className="hidden sm:inline truncate">Financeiro</span>
          </TabsTrigger>
          <TabsTrigger value="comparison" className="flex items-center justify-center gap-1 sm:gap-2 text-xs py-2 px-1 sm:px-2 rounded-lg transition-all duration-300 ease-out data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-600 data-[state=active]:to-emerald-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/25 data-[state=active]:ring-1 data-[state=active]:ring-emerald-400/30 data-[state=active]:scale-[1.02] hover:bg-emerald-600/10">
            <BarChart3 className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0" />
            <span className="hidden sm:inline truncate">Comparativo</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="funnel">
          <Suspense fallback={<ReportFallback />}>
            <FunnelReport 
              accesses={filteredData.accesses}
              transactions={filteredData.transactions}
              receipts={filteredData.receipts}
              checkouts={checkouts}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value="devices">
          <Suspense fallback={<ReportFallback />}>
            <DevicesReport 
              accesses={filteredData.accesses}
              receipts={filteredData.receipts}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value="hours">
          <Suspense fallback={<ReportFallback />}>
            <HoursHeatmapReport 
              accesses={filteredData.accesses}
              receipts={filteredData.receipts}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value="orderbumps">
          <Suspense fallback={<ReportFallback />}>
            <OrderBumpsReport 
              orderbumps={selectedCheckout === "all" 
                ? orderbumps 
                : orderbumps.filter(b => b.checkout_id === selectedCheckout)
              }
              receipts={filteredData.receipts}
              transactions={filteredData.transactions}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value="financial">
          <Suspense fallback={<ReportFallback />}>
            <FinancialReport 
              receipts={filteredData.receipts}
              transactions={filteredData.transactions}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value="comparison">
          <Suspense fallback={<ReportFallback />}>
            <CheckoutComparisonReport 
              checkouts={selectedCheckout === "all" 
                ? checkouts 
                : checkouts.filter(c => c.id === selectedCheckout)
              }
              accesses={filteredData.accesses}
              transactions={filteredData.transactions}
              receipts={filteredData.receipts}
              orderbumps={selectedCheckout === "all" 
                ? orderbumps 
                : orderbumps.filter(b => b.checkout_id === selectedCheckout)
              }
              dateRange={dateRange}
            />
          </Suspense>
        </TabsContent>
      </Tabs>
    </PageTransition>
  );
};

export default Reports;

export const Route = createFileRoute("/_authenticated/dashboard/relatorios")({
  ssr: false,
  head: () => ({ meta: [{ title: "Relatórios | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Relatórios | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Reports,
});
