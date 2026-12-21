import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useMemo, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip as RadixTooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Globe, FileText, Smartphone, Monitor, Tablet, Link2, ExternalLink, Tag, ArrowRight, BarChart3, Trophy, TrendingUp, ShoppingCart, Eye } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from "recharts";
import { format, subDays, startOfDay, endOfDay, eachDayOfInterval, eachHourOfInterval } from "date-fns";
import { pt } from "date-fns/locale";

// Helper function to get date range based on selection
const getDateRange = (range: string): { start: Date; end: Date } => {
  const now = new Date();
  const today = startOfDay(now);
  
  switch (range) {
    case "today":
      return { start: today, end: endOfDay(now) };
    case "yesterday":
      const yesterday = subDays(today, 1);
      return { start: yesterday, end: endOfDay(yesterday) };
    case "7":
      return { start: subDays(today, 6), end: endOfDay(now) };
    case "14":
      return { start: subDays(today, 13), end: endOfDay(now) };
    case "30":
      return { start: subDays(today, 29), end: endOfDay(now) };
    case "90":
      return { start: subDays(today, 89), end: endOfDay(now) };
    default:
      return { start: subDays(today, 6), end: endOfDay(now) };
  }
};

interface ReceiptData {
  id: string;
  checkout_id: string;
  created_at: string;
  amount: number;
  status: string | null;
}

interface AccessData {
  id: string;
  checkout_id: string;
  accessed_at: string;
  user_agent: string | null;
  referrer: string | null;
  utm_source: string | null;
}

interface AnalyticsItem {
  name: string;
  count: number;
  percentage: number;
}

interface SourceToCheckoutItem {
  source: string;
  checkout: string;
  count: number;
  percentage: number;
}

const AdminOffers = () => {
  const [loading, setLoading] = useState(true);
  const initialLoadRef = useRef(true);
  const [accesses, setAccesses] = useState<AccessData[]>([]);
  const [receipts, setReceipts] = useState<ReceiptData[]>([]);
  const [dateRange, setDateRange] = useState("7");
  const [checkouts, setCheckouts] = useState<Record<string, string>>({});

  useEffect(() => {
    fetchData();
  }, [dateRange]);

  const fetchData = async () => {
    if (initialLoadRef.current) setLoading(true);
    const { start: startDate, end: endDate } = getDateRange(dateRange);

    try {
      // Fetch all checkouts first
      const { data: checkoutsData } = await supabase
        .from("checkouts")
        .select("id, name");

      if (checkoutsData) {
        const checkoutMap: Record<string, string> = {};
        checkoutsData.forEach((c) => {
          checkoutMap[c.id] = c.name;
        });
        setCheckouts(checkoutMap);
      }

      // Fetch accesses with pagination to get all data (bypass 1000 limit)
      let allAccesses: AccessData[] = [];
      let from = 0;
      const pageSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await supabase
          .from("checkout_accesses")
          .select("*")
          .gte("accessed_at", startDate.toISOString())
          .lte("accessed_at", endDate.toISOString())
          .order("accessed_at", { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) {
          console.error("Error fetching accesses:", error);
          break;
        }

        if (data && data.length > 0) {
          allAccesses = [...allAccesses, ...data];
          from += pageSize;
          hasMore = data.length === pageSize;
        } else {
          hasMore = false;
        }
      }

      setAccesses(allAccesses);

      // Fetch receipts (sales) with pagination
      let allReceipts: ReceiptData[] = [];
      from = 0;
      hasMore = true;

      while (hasMore) {
        const { data, error } = await supabase
          .from("receipts")
          .select("id, checkout_id, created_at, amount, status")
          .gte("created_at", startDate.toISOString())
          .lte("created_at", endDate.toISOString())
          .order("created_at", { ascending: false })
          .range(from, from + pageSize - 1);

        if (error) {
          console.error("Error fetching receipts:", error);
          break;
        }

        if (data && data.length > 0) {
          allReceipts = [...allReceipts, ...data];
          from += pageSize;
          hasMore = data.length === pageSize;
        } else {
          hasMore = false;
        }
      }

      setReceipts(allReceipts);
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
      initialLoadRef.current = false;
    }
  };

  const getDomain = (referrer: string | null): string => {
    if (!referrer) return "Direto";
    try {
      const url = new URL(referrer);
      return url.hostname.replace("www.", "");
    } catch {
      return "Direto";
    }
  };

  const getDevice = (userAgent: string | null): string => {
    if (!userAgent) return "Desconhecido";
    const ua = userAgent.toLowerCase();
    if (/tablet|ipad/i.test(ua)) return "Tablet";
    if (/mobile|iphone|android/i.test(ua) && !/tablet/i.test(ua)) return "Mobile";
    return "Desktop";
  };

  const formatCount = (count: number): string => {
    if (count >= 1000) {
      return (count / 1000).toFixed(1) + "k";
    }
    return count.toString();
  };

  const calculateAnalytics = (
    accessor: (item: AccessData) => string
  ): AnalyticsItem[] => {
    const counts: Record<string, number> = {};
    accesses.forEach((access) => {
      const key = accessor(access);
      counts[key] = (counts[key] || 0) + 1;
    });

    const total = accesses.length;
    return Object.entries(counts)
      .map(([name, count]) => ({
        name,
        count,
        percentage: total > 0 ? (count / total) * 100 : 0,
      }))
      .sort((a, b) => b.count - a.count);
  };

  const sourceData = calculateAnalytics((a) => getDomain(a.referrer));
  const pageData = calculateAnalytics((a) => checkouts[a.checkout_id] || "Checkout");
  const deviceData = calculateAnalytics((a) => getDevice(a.user_agent));
  const urlData = calculateAnalytics((a) => a.referrer || "Acesso Direto");
  const utmData = calculateAnalytics((a) => a.utm_source || "Sem UTM");

  const calculateSourceToCheckout = (): SourceToCheckoutItem[] => {
    const counts: Record<string, number> = {};
    
    accesses.forEach((access) => {
      const source = getDomain(access.referrer);
      const checkout = checkouts[access.checkout_id] || "Checkout";
      const key = `${source}|||${checkout}`;
      counts[key] = (counts[key] || 0) + 1;
    });

    const total = accesses.length;
    return Object.entries(counts)
      .map(([key, count]) => {
        const [source, checkout] = key.split("|||");
        return {
          source,
          checkout,
          count,
          percentage: total > 0 ? (count / total) * 100 : 0,
        };
      })
      .sort((a, b) => b.count - a.count);
  };

  const sourceToCheckoutData = calculateSourceToCheckout();

  // Calculate best offer analysis
  const bestOfferAnalysis = useMemo(() => {
    const checkoutIds = Object.keys(checkouts);
    
    if (checkoutIds.length === 0) {
      return null;
    }

    const offerStats = checkoutIds.map(checkoutId => {
      const checkoutAccesses = accesses.filter(a => a.checkout_id === checkoutId).length;
      const checkoutSales = receipts.filter(r => r.checkout_id === checkoutId && r.status === 'validated').length;
      const checkoutRevenue = receipts
        .filter(r => r.checkout_id === checkoutId && r.status === 'validated')
        .reduce((sum, r) => sum + r.amount, 0);
      const conversionRate = checkoutAccesses > 0 ? (checkoutSales / checkoutAccesses) * 100 : 0;
      const avgTicket = checkoutSales > 0 ? checkoutRevenue / checkoutSales : 0;

      return {
        id: checkoutId,
        name: checkouts[checkoutId] || 'Checkout',
        accesses: checkoutAccesses,
        sales: checkoutSales,
        revenue: checkoutRevenue,
        conversionRate,
        avgTicket
      };
    }).filter(stat => stat.accesses > 0); // Only include checkouts with traffic

    if (offerStats.length === 0) {
      return null;
    }

    // Sort by conversion rate to find best performer
    const sortedByConversion = [...offerStats].sort((a, b) => b.conversionRate - a.conversionRate);
    const sortedByRevenue = [...offerStats].sort((a, b) => b.revenue - a.revenue);
    const sortedByAccesses = [...offerStats].sort((a, b) => b.accesses - a.accesses);

    const bestConversion = sortedByConversion[0];
    const bestRevenue = sortedByRevenue[0];
    const mostTraffic = sortedByAccesses[0];

    // Overall best is determined by a score: conversion * 0.5 + revenue weight * 0.3 + traffic * 0.2
    const maxRevenue = Math.max(...offerStats.map(o => o.revenue), 1);
    const maxAccesses = Math.max(...offerStats.map(o => o.accesses), 1);
    const maxConversion = Math.max(...offerStats.map(o => o.conversionRate), 1);

    const scoredOffers = offerStats.map(offer => ({
      ...offer,
      score: (offer.conversionRate / maxConversion) * 50 + 
             (offer.revenue / maxRevenue) * 30 + 
             (offer.accesses / maxAccesses) * 20
    })).sort((a, b) => b.score - a.score);

    return {
      best: scoredOffers[0],
      bestConversion,
      bestRevenue,
      mostTraffic,
      allOffers: scoredOffers
    };
  }, [accesses, receipts, checkouts]);

  const truncateUrl = (url: string, maxLength: number = 40): string => {
    if (url.length <= maxLength) return url;
    return url.substring(0, maxLength) + "...";
  };

  // Prepare chart data
  const { start: chartStart, end: chartEnd } = getDateRange(dateRange);
  
  // For today/yesterday, use hourly intervals; otherwise use daily
  const isHourlyView = dateRange === "today" || dateRange === "yesterday";
  
  const chartData = useMemo(() => {
    if (isHourlyView) {
      const hours = eachHourOfInterval({ start: chartStart, end: chartEnd });
      return hours.map((hour) => {
        const hourEnd = new Date(hour);
        hourEnd.setHours(hourEnd.getHours() + 1);
        
        const count = accesses.filter((a) => {
          const accessDate = new Date(a.accessed_at);
          return accessDate >= hour && accessDate < hourEnd;
        }).length;
        
        return {
          date: format(hour, "HH:mm", { locale: pt }),
          visitantes: count,
        };
      });
    } else {
      const days = eachDayOfInterval({ start: chartStart, end: chartEnd });
      return days.map((day) => {
        const dayStart = startOfDay(day);
        const dayEnd = endOfDay(day);
        
        const count = accesses.filter((a) => {
          const accessDate = new Date(a.accessed_at);
          return accessDate >= dayStart && accessDate <= dayEnd;
        }).length;
        
        return {
          date: format(day, "dd/MM", { locale: pt }),
          visitantes: count,
        };
      });
    }
  }, [accesses, dateRange, chartStart, chartEnd, isHourlyView]);

  const DeviceIcon = ({ device }: { device: string }) => {
    switch (device) {
      case "Mobile":
        return <Smartphone className="h-4 w-4" />;
      case "Tablet":
        return <Tablet className="h-4 w-4" />;
      default:
        return <Monitor className="h-4 w-4" />;
    }
  };

  if (loading && initialLoadRef.current) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-empire-gold" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-empire-gold to-empire-gold-light flex items-center justify-center shadow-lg">
            <BarChart3 className="h-6 w-6 text-empire-black" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Ofertas</h1>
            <p className="text-muted-foreground text-sm">Analytics de tráfego dos checkouts</p>
          </div>
        </div>
        <Select value={dateRange} onValueChange={setDateRange}>
          <SelectTrigger className="w-40 bg-secondary border-border text-foreground pointer-events-auto z-50">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-card border-border pointer-events-auto z-[100]">
            <SelectItem value="today">Hoje</SelectItem>
            <SelectItem value="yesterday">Ontem</SelectItem>
            <SelectItem value="7">Últimos 7 dias</SelectItem>
            <SelectItem value="14">Últimos 14 dias</SelectItem>
            <SelectItem value="30">Últimos 30 dias</SelectItem>
            <SelectItem value="90">Últimos 90 dias</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Desempenho por Checkout */}
      {bestOfferAnalysis && bestOfferAnalysis.allOffers.filter(o => o.sales > 0).length > 0 && (
        <Card className="empire-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg text-foreground flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-empire-gold" />
              Desempenho por Checkout
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Todos os checkouts com vendas no período selecionado, ordenados por score
            </p>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {bestOfferAnalysis.allOffers
                .filter(offer => offer.sales > 0)
                .map((offer, index) => {
                  const isFirst = index === 0;
                  return (
                    <div
                      key={offer.id}
                      className={`p-4 rounded-xl border ${
                        isFirst
                          ? 'bg-gradient-to-br from-empire-gold/20 to-empire-gold/5 border-empire-gold/30'
                          : 'bg-secondary/30 border-border'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-3">
                        <span className={`text-sm font-bold ${isFirst ? 'text-empire-gold' : 'text-muted-foreground'}`}>
                          #{index + 1}
                        </span>
                        {isFirst && <Trophy className="h-4 w-4 text-empire-gold" />}
                        <span className="text-sm font-semibold text-foreground truncate">{offer.name}</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                        <div className="p-2 rounded-lg bg-secondary/50">
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <Eye className="h-3 w-3" /> Acessos
                          </p>
                          <p className="text-lg font-bold text-foreground">{formatCount(offer.accesses)}</p>
                        </div>
                        <div className="p-2 rounded-lg bg-secondary/50">
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <ShoppingCart className="h-3 w-3" /> Vendas
                          </p>
                          <p className="text-lg font-bold text-foreground">{offer.sales}</p>
                        </div>
                        <div className="p-2 rounded-lg bg-secondary/50">
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <TrendingUp className="h-3 w-3" /> Conversão
                          </p>
                          <p className="text-lg font-bold text-empire-gold">{offer.conversionRate.toFixed(1)}%</p>
                        </div>
                        <div className="p-2 rounded-lg bg-secondary/50">
                          <p className="text-xs text-muted-foreground">Receita</p>
                          <p className="text-lg font-bold text-emerald-500">{formatCount(offer.revenue)} Kz</p>
                        </div>
                      </div>
                      <div className="w-full bg-secondary rounded-full h-2">
                        <div
                          className="h-2 rounded-full bg-empire-gold transition-all"
                          style={{ width: `${Math.min(offer.conversionRate, 100)}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-1">Taxa de conversão: {offer.conversionRate.toFixed(1)}%</p>
                    </div>
                  );
                })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Total Visitors */}
      <Card className="empire-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg text-muted-foreground">Total de Visitantes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-4xl font-bold text-foreground mb-4">
            {formatCount(accesses.length)}
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    color: "hsl(var(--foreground))"
                  }}
                  labelStyle={{ color: "hsl(var(--muted-foreground))" }}
                />
                <Line
                  type="monotone"
                  dataKey="visitantes"
                  stroke="hsl(var(--empire-gold))"
                  strokeWidth={2}
                  dot={{ fill: "hsl(var(--empire-gold))", strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* URLs de Origem - Full Width */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-lg text-foreground flex items-center gap-2">
            <Link2 className="h-5 w-5 text-empire-gold" />
            URLs de Origem
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 max-h-80 overflow-y-auto">
          {urlData.length === 0 ? (
            <p className="text-muted-foreground text-sm">Sem dados disponíveis</p>
          ) : (
            <TooltipProvider>
              {urlData.map((item) => (
                <div key={item.name} className="space-y-1">
                  <div className="flex items-center justify-between text-sm gap-2">
                    <RadixTooltip>
                      <TooltipTrigger asChild>
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="text-muted-foreground truncate">
                            {truncateUrl(item.name)}
                          </span>
                          {item.name !== "Acesso Direto" && (
                            <a
                              href={item.name}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-empire-gold hover:text-empire-gold-light flex-shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-md break-all">
                        <p>{item.name}</p>
                      </TooltipContent>
                    </RadixTooltip>
                    <span className="text-foreground font-medium flex-shrink-0">
                      {formatCount(item.count)}
                    </span>
                  </div>
                  <div className="h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </TooltipProvider>
          )}
        </CardContent>
      </Card>

      {/* Origem → Checkout */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-lg text-foreground flex items-center gap-2">
            <ArrowRight className="h-5 w-5 text-empire-gold" />
            Origem → Checkout
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            De onde os visitantes vêm e para qual checkout são redirecionados
          </p>
        </CardHeader>
        <CardContent className="space-y-3 max-h-80 overflow-y-auto">
          {sourceToCheckoutData.length === 0 ? (
            <p className="text-muted-foreground text-sm">Sem dados disponíveis</p>
          ) : (
            sourceToCheckoutData.map((item, index) => (
              <div key={`${item.source}-${item.checkout}-${index}`} className="space-y-1">
                <div className="flex items-center justify-between text-sm gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="text-muted-foreground truncate">{item.source}</span>
                    <ArrowRight className="h-3 w-3 text-empire-gold flex-shrink-0" />
                    <span className="text-foreground font-medium truncate">{item.checkout}</span>
                  </div>
                  <span className="text-foreground font-medium flex-shrink-0">
                    {formatCount(item.count)}
                  </span>
                </div>
                <div className="h-2 bg-secondary rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-pink-500 to-rose-500 rounded-full transition-all"
                    style={{ width: `${item.percentage}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* UTM/Campanhas - Full Width */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-lg text-foreground flex items-center gap-2">
            <Tag className="h-5 w-5 text-empire-gold" />
            Campanhas (UTM Source)
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Adicione <code className="bg-secondary px-1 rounded text-empire-gold">?utm_source=nome-campanha</code> aos seus links para rastrear origens
          </p>
        </CardHeader>
        <CardContent className="space-y-3 max-h-80 overflow-y-auto">
          {utmData.length === 0 ? (
            <p className="text-muted-foreground text-sm">Sem dados disponíveis</p>
          ) : (
            utmData.map((item) => (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground truncate max-w-[300px]">
                    {item.name}
                  </span>
                  <span className="text-foreground font-medium">
                    {formatCount(item.count)}
                  </span>
                </div>
                <div className="h-2 bg-secondary rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full transition-all"
                    style={{ width: `${item.percentage}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Analytics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Source */}
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="text-lg text-foreground flex items-center gap-2">
              <Globe className="h-5 w-5 text-empire-gold" />
              Origem (Domínios)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 max-h-64 overflow-y-auto">
            {sourceData.length === 0 ? (
              <p className="text-muted-foreground text-sm">Sem dados disponíveis</p>
            ) : (
              sourceData.map((item) => (
                <div key={item.name} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground truncate max-w-[200px]">
                      {item.name}
                    </span>
                    <span className="text-foreground font-medium">
                      {formatCount(item.count)}
                    </span>
                  </div>
                  <div className="h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-empire-gold to-empire-gold-light rounded-full transition-all"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Page */}
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="text-lg text-foreground flex items-center gap-2">
              <FileText className="h-5 w-5 text-empire-gold" />
              Página
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 max-h-64 overflow-y-auto">
            {pageData.length === 0 ? (
              <p className="text-muted-foreground text-sm">Sem dados disponíveis</p>
            ) : (
              pageData.map((item) => (
                <div key={item.name} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground truncate max-w-[200px]">
                      {item.name}
                    </span>
                    <span className="text-foreground font-medium">
                      {formatCount(item.count)}
                    </span>
                  </div>
                  <div className="h-2 bg-secondary rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full transition-all"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Device */}
        <Card className="empire-card md:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg text-foreground flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-empire-gold" />
              Dispositivo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {deviceData.length === 0 ? (
                <p className="text-muted-foreground text-sm col-span-3">Sem dados disponíveis</p>
              ) : (
                deviceData.map((item) => (
                  <div
                    key={item.name}
                    className="p-4 rounded-xl bg-secondary/50 border border-border hover:border-empire-gold/30 transition-colors"
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-empire-gold to-empire-gold-light flex items-center justify-center">
                        <DeviceIcon device={item.name} />
                      </div>
                      <div>
                        <p className="text-foreground font-medium">{item.name}</p>
                        <p className="text-muted-foreground text-sm">
                          {item.percentage.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                    <p className="text-2xl font-bold text-empire-gold">
                      {formatCount(item.count)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AdminOffers;
export const Route = createFileRoute("/_authenticated/admin/ofertas")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Ofertas | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Ofertas | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminOffers,
});
