import { useMemo, useState , memo} from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { ShoppingCart, DollarSign, TrendingUp, Package, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";

interface OrderBumpsReportProps {
  orderbumps: any[];
  receipts: any[];
  transactions: any[];
}

const COLORS = ['#D4AF37', '#22c55e', '#3b82f6', '#a855f7', '#f97316'];

const OrderBumpsReportInner = ({ orderbumps, receipts, transactions }: OrderBumpsReportProps) => {
  const ITEMS_PER_PAGE = 10;
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE);
  const bumpStats = useMemo(() => {
    const validatedReceipts = receipts.filter(r => r.status === 'validated' || r.status === 'approved');
    const totalSales = validatedReceipts.length;

    // Analyze selected_offers from receipts
    const bumpAcceptances: Record<string, { count: number; revenue: number; name: string }> = {};
    
    validatedReceipts.forEach(receipt => {
      const selectedOffers = receipt.selected_offers || [];
      if (Array.isArray(selectedOffers)) {
        selectedOffers.forEach((offer: any) => {
          const offerId = offer.id || offer.name;
          if (!bumpAcceptances[offerId]) {
            bumpAcceptances[offerId] = {
              count: 0,
              revenue: 0,
              name: offer.name || offerId
            };
          }
          bumpAcceptances[offerId].count++;
          bumpAcceptances[offerId].revenue += Number(offer.price || offer.value || 0);
        });
      }
    });

    // Create bump data from orderbumps config + actual usage
    const bumpData = orderbumps.map(bump => {
      const acceptance = bumpAcceptances[bump.id] || bumpAcceptances[bump.name] || { count: 0, revenue: 0 };
      const acceptanceRate = totalSales > 0 ? (acceptance.count / totalSales) * 100 : 0;
      
      return {
        id: bump.id,
        name: bump.name,
        price: Number(bump.value),
        acceptances: acceptance.count,
        acceptanceRate,
        revenue: acceptance.revenue || (acceptance.count * Number(bump.value)),
        active: bump.active
      };
    });

    // Calculate totals
    const totalBumpRevenue = bumpData.reduce((sum, b) => sum + b.revenue, 0);
    const totalAcceptances = bumpData.reduce((sum, b) => sum + b.acceptances, 0);
    const avgAcceptanceRate = bumpData.length > 0 
      ? bumpData.reduce((sum, b) => sum + b.acceptanceRate, 0) / bumpData.length 
      : 0;

    return {
      bumpData: bumpData.sort((a, b) => b.revenue - a.revenue),
      totalBumpRevenue,
      totalAcceptances,
      avgAcceptanceRate,
      totalSales
    };
  }, [orderbumps, receipts]);

  const formatCurrency = (value: number) => {
    return `${value.toLocaleString('pt-AO')},00 Kz`;
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="empire-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
              <Package className="w-4 h-4" />
              OrderBumps Ativos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-empire-gold">
              {orderbumps.filter(b => b.active).length}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              de {orderbumps.length} configurados
            </p>
          </CardContent>
        </Card>

        <Card className="empire-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
              <ShoppingCart className="w-4 h-4" />
              Total de Aceitações
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-empire-gold">
              {bumpStats.totalAcceptances}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              em {bumpStats.totalSales} vendas
            </p>
          </CardContent>
        </Card>

        <Card className="empire-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              Taxa Média
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-empire-gold">
              {bumpStats.avgAcceptanceRate.toFixed(1)}%
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              de aceitação
            </p>
          </CardContent>
        </Card>

        <Card className="empire-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
              <DollarSign className="w-4 h-4" />
              Receita Adicional
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-success">
              {formatCurrency(bumpStats.totalBumpRevenue)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              via OrderBumps
            </p>
          </CardContent>
        </Card>
      </div>

      {/* OrderBumps Performance Table */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-empire-gold">Performance por OrderBump</CardTitle>
          <CardDescription>
            Detalhamento de aceitação e receita por bump
            {bumpStats.bumpData.length > 0 && (
              <span className="ml-2 text-xs">
                (A mostrar {Math.min(visibleCount, bumpStats.bumpData.length)} de {bumpStats.bumpData.length})
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {bumpStats.bumpData.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>Nenhum OrderBump configurado ainda</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-3 px-2 text-sm text-muted-foreground">Nome</th>
                      <th className="text-center py-3 px-2 text-sm text-muted-foreground">Preço</th>
                      <th className="text-center py-3 px-2 text-sm text-muted-foreground">Aceitações</th>
                      <th className="text-center py-3 px-2 text-sm text-muted-foreground">Taxa</th>
                      <th className="text-right py-3 px-2 text-sm text-muted-foreground">Receita</th>
                      <th className="text-center py-3 px-2 text-sm text-muted-foreground">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bumpStats.bumpData.slice(0, visibleCount).map((bump) => (
                      <tr key={bump.id} className="border-b border-border/50 hover:bg-muted/20">
                        <td className="py-3 px-2">
                          <span className="font-medium">{bump.name}</span>
                        </td>
                        <td className="py-3 px-2 text-center text-muted-foreground">
                          {formatCurrency(bump.price)}
                        </td>
                        <td className="py-3 px-2 text-center">
                          <span className="text-empire-gold font-bold">{bump.acceptances}</span>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <span className={bump.acceptanceRate > 20 ? 'text-success' : 'text-muted-foreground'}>
                            {bump.acceptanceRate.toFixed(1)}%
                          </span>
                        </td>
                        <td className="py-3 px-2 text-right">
                          <span className="text-success font-medium">{formatCurrency(bump.revenue)}</span>
                        </td>
                        <td className="py-3 px-2 text-center">
                          <span className={`px-2 py-1 rounded-full text-xs ${
                            bump.active ? 'bg-success/20 text-success' : 'bg-muted text-muted-foreground'
                          }`}>
                            {bump.active ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {visibleCount < bumpStats.bumpData.length && (
                <div className="flex justify-center mt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setVisibleCount(prev => prev + ITEMS_PER_PAGE)}
                    className="gap-2"
                  >
                    <ChevronDown className="w-4 h-4" />
                    Mostrar mais
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Charts */}
      {bumpStats.bumpData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Revenue by Bump */}
          <Card className="empire-card">
            <CardHeader>
              <CardTitle className="text-empire-gold">Receita por OrderBump</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={bumpStats.bumpData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" tick={{ fontSize: 12 }} />
                  <YAxis stroke="hsl(var(--muted-foreground))" />
                  <Tooltip 
                    formatter={(value: number) => formatCurrency(value)}
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                  />
                  <Bar dataKey="revenue" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Acceptance Distribution */}
          <Card className="empire-card">
            <CardHeader>
              <CardTitle className="text-empire-gold">Distribuição de Aceitações</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={bumpStats.bumpData.filter(b => b.acceptances > 0)}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, acceptances }) => `${name}: ${acceptances}`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="acceptances"
                  >
                    {bumpStats.bumpData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export const OrderBumpsReport = memo(OrderBumpsReportInner);
