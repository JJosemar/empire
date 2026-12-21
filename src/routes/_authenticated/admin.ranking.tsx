import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useMemo, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Trophy, Medal, Search, DollarSign, Users, TrendingUp, Target } from "lucide-react";
import { formatCurrencyKz } from "@/lib/utils";
import { subDays } from "date-fns";

interface UserRanking {
  userId: string;
  name: string;
  email: string;
  revenue: number;
  sales: number;
  checkouts: number;
  accesses: number;
  conversionRate: number;
  avgTicket: number;
}

const periodOptions = [
  { label: "Hoje", value: 1 },
  { label: "Ontem", value: -1 },
  { label: "7 dias", value: 7 },
  { label: "30 dias", value: 30 },
  { label: "90 dias", value: 90 },
  { label: "Todo o período", value: 0 },
];

const PAGE_SIZE = 1000;

async function fetchAllRows<T>(
  buildQuery: (from: number, to: number) => any
): Promise<T[]> {
  const all: T[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await buildQuery(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error("Pagination fetch error:", error);
      break;
    }
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return all;
}

const AdminRanking = () => {
  const [loading, setLoading] = useState(true);
  const initialLoadRef = useRef(true);
  const [rankings, setRankings] = useState<UserRanking[]>([]);
  const [period, setPeriod] = useState(1);
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetchRankings();
  }, [period]);

  const fetchRankings = async () => {
    if (initialLoadRef.current) setLoading(true);
    try {
      // Fetch profiles (under 1000, no pagination needed)
      const { data: profiles } = await supabase.from("profiles").select("id, full_name, email");

      // Fetch checkouts (under 1000, no pagination needed)
      const { data: checkouts } = await supabase.from("checkouts").select("id, user_id");

      // Fetch ALL receipts (approved) with pagination
      // Calculate date range based on period
      let dateFrom: string | null = null;
      let dateTo: string | null = null;

      if (period === -1) {
        // Ontem: from start of yesterday to end of yesterday
        const yesterday = subDays(new Date(), 1);
        dateFrom = new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate()).toISOString();
        dateTo = new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate(), 23, 59, 59, 999).toISOString();
      } else if (period === 1) {
        // Hoje: from start of today
        const today = new Date();
        dateFrom = new Date(today.getFullYear(), today.getMonth(), today.getDate()).toISOString();
      } else if (period > 0) {
        dateFrom = subDays(new Date(), period).toISOString();
      }

      const receipts = await fetchAllRows<{ checkout_id: string; amount: number; created_at: string; status: string }>(
        (from, to) => {
          let q = supabase
            .from("receipts")
            .select("checkout_id, amount, created_at, status")
            .in("status", ["approved", "validated", "validado"])
            .range(from, to);
          if (dateFrom) q = q.gte("created_at", dateFrom);
          if (dateTo) q = q.lte("created_at", dateTo);
          return q;
        }
      );

      // Fetch ALL accesses with pagination
      const accesses = await fetchAllRows<{ checkout_id: string; accessed_at: string }>(
        (from, to) => {
          let q = supabase
            .from("checkout_accesses")
            .select("checkout_id, accessed_at")
            .range(from, to);
          if (dateFrom) q = q.gte("accessed_at", dateFrom);
          if (dateTo) q = q.lte("accessed_at", dateTo);
          return q;
        }
      );

      if (!profiles || !checkouts) {
        setRankings([]);
        setLoading(false);
        return;
      }

      // Map checkout_id -> user_id
      const checkoutUserMap: Record<string, string> = {};
      const userCheckoutCount: Record<string, number> = {};
      checkouts.forEach((c) => {
        checkoutUserMap[c.id] = c.user_id;
        userCheckoutCount[c.user_id] = (userCheckoutCount[c.user_id] || 0) + 1;
      });

      // Aggregate receipts by user
      const userStats: Record<string, { revenue: number; sales: number }> = {};
      receipts.forEach((r) => {
        const userId = checkoutUserMap[r.checkout_id];
        if (!userId) return;
        if (!userStats[userId]) userStats[userId] = { revenue: 0, sales: 0 };
        userStats[userId].revenue += Number(r.amount) || 0;
        userStats[userId].sales += 1;
      });

      // Aggregate accesses by user
      const userAccesses: Record<string, number> = {};
      accesses.forEach((a) => {
        const userId = checkoutUserMap[a.checkout_id];
        if (!userId) return;
        userAccesses[userId] = (userAccesses[userId] || 0) + 1;
      });

      // Build ranking
      const result: UserRanking[] = profiles
        .filter((p) => userStats[p.id]?.sales > 0)
        .map((p) => {
          const stats = userStats[p.id] || { revenue: 0, sales: 0 };
          const acc = userAccesses[p.id] || 0;
          return {
            userId: p.id,
            name: p.full_name || "Sem nome",
            email: p.email || "",
            revenue: stats.revenue,
            sales: stats.sales,
            checkouts: userCheckoutCount[p.id] || 0,
            accesses: acc,
            conversionRate: acc > 0 ? (stats.sales / acc) * 100 : 0,
            avgTicket: stats.sales > 0 ? stats.revenue / stats.sales : 0,
          };
        })
        .sort((a, b) => b.revenue - a.revenue);

      setRankings(result);
    } catch (err) {
      console.error("Error fetching rankings:", err);
    } finally {
      setLoading(false);
      initialLoadRef.current = false;
    }
  };

  const filtered = useMemo(() => {
    if (!search.trim()) return rankings;
    const q = search.toLowerCase();
    return rankings.filter(
      (r) => r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q)
    );
  }, [rankings, search]);

  const totalRevenue = rankings.reduce((s, r) => s + r.revenue, 0);
  const avgRevenue = rankings.length > 0 ? totalRevenue / rankings.length : 0;
  const bestTicket = rankings.length > 0
    ? rankings.reduce((best, r) => (r.avgTicket > best.avgTicket ? r : best), rankings[0])
    : null;

  const medalColors = ["text-yellow-400", "text-gray-400", "text-amber-600"];

  if (loading && initialLoadRef.current) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Trophy className="w-6 h-6 text-empire-gold" />
            Ranking de Faturamento
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Desempenho de todos os utilizadores da plataforma
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {periodOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setPeriod(opt.value)}
              className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${
                period === opt.value
                  ? "bg-empire-gold/20 border-empire-gold/50 text-empire-gold font-semibold"
                  : "border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="empire-card">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-empire-gold/10">
              <DollarSign className="w-5 h-5 text-empire-gold" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Faturado</p>
              <p className="text-lg font-bold">{formatCurrencyKz(totalRevenue)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="empire-card">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-empire-gold/10">
              <Users className="w-5 h-5 text-empire-gold" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Média por Utilizador</p>
              <p className="text-lg font-bold">{formatCurrencyKz(avgRevenue)}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="empire-card">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-empire-gold/10">
              <Target className="w-5 h-5 text-empire-gold" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Maior Ticket Médio</p>
              <p className="text-lg font-bold">
                {bestTicket ? formatCurrencyKz(bestTicket.avgTicket) : "—"}
              </p>
              {bestTicket && (
                <p className="text-[10px] text-muted-foreground truncate max-w-[150px]">
                  {bestTicket.name}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top 3 Podium */}
      {rankings.length >= 3 && (
        <div className="grid grid-cols-3 gap-4">
          {[1, 0, 2].map((pos) => {
            const user = rankings[pos];
            if (!user) return null;
            const isFirst = pos === 0;
            return (
              <Card
                key={user.userId}
                className={`empire-card text-center ${
                  isFirst ? "border-empire-gold/40 shadow-lg order-first sm:order-none sm:col-start-2 sm:row-start-1" : ""
                } ${pos === 1 ? "sm:col-start-1 sm:row-start-1" : ""} ${pos === 2 ? "sm:col-start-3 sm:row-start-1" : ""}`}
              >
                <CardContent className="p-4 flex flex-col items-center gap-2">
                  <Medal className={`w-8 h-8 ${medalColors[pos]} ${isFirst ? "w-10 h-10" : ""}`} />
                  <span className="text-xs font-bold text-muted-foreground">#{pos + 1}</span>
                  <p className={`font-semibold truncate max-w-full ${isFirst ? "text-empire-gold text-lg" : "text-sm"}`}>
                    {user.name}
                  </p>
                  <p className="text-xs text-muted-foreground truncate max-w-full">{user.email}</p>
                  <p className={`font-bold ${isFirst ? "text-xl text-empire-gold" : "text-base"}`}>
                    {formatCurrencyKz(user.revenue)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">{user.sales} vendas</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Search + Table */}
      <Card className="empire-card">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-empire-gold" />
              Ranking Completo
            </CardTitle>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Pesquisar utilizador..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">
              Nenhum utilizador encontrado com vendas neste período.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Utilizador</TableHead>
                    <TableHead className="text-right">Receita</TableHead>
                    <TableHead className="text-right">Vendas</TableHead>
                    <TableHead className="text-right hidden md:table-cell">Checkouts</TableHead>
                    <TableHead className="text-right hidden lg:table-cell">Ticket Médio</TableHead>
                    <TableHead className="text-right hidden lg:table-cell">Conversão</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((user) => {
                    const globalIndex = rankings.findIndex((r) => r.userId === user.userId);
                    const pos = globalIndex + 1;
                    return (
                      <TableRow key={user.userId} className={pos <= 3 ? "bg-empire-gold/5" : ""}>
                        <TableCell className="font-bold">
                          {pos <= 3 ? (
                            <Medal className={`w-4 h-4 inline ${medalColors[pos - 1]}`} />
                          ) : (
                            pos
                          )}
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium text-sm truncate max-w-[200px]">{user.name}</p>
                            <p className="text-[11px] text-muted-foreground truncate max-w-[200px]">{user.email}</p>
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-semibold">{formatCurrencyKz(user.revenue)}</TableCell>
                        <TableCell className="text-right">{user.sales}</TableCell>
                        <TableCell className="text-right hidden md:table-cell">{user.checkouts}</TableCell>
                        <TableCell className="text-right hidden lg:table-cell">{formatCurrencyKz(user.avgTicket)}</TableCell>
                        <TableCell className="text-right hidden lg:table-cell">{user.conversionRate.toFixed(1)}%</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminRanking;

export const Route = createFileRoute("/_authenticated/admin/ranking")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Ranking | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Ranking | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminRanking,
});
