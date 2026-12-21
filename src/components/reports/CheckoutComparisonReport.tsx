import { useMemo , memo} from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { BarChart3, Trophy, TrendingUp, ShoppingCart, Download, Lightbulb, Target, Zap } from "lucide-react";

interface CheckoutComparisonReportProps {
  checkouts: any[];
  accesses: any[];
  transactions: any[];
  receipts: any[];
  orderbumps: any[];
  dateRange: string;
}

const CheckoutComparisonReportInner = ({ 
  checkouts, 
  accesses, 
  transactions, 
  receipts, 
  orderbumps,
  dateRange 
}: CheckoutComparisonReportProps) => {
  const comparisonData = useMemo(() => {
    // Filter by date range
    const now = new Date();
    let startDate = new Date();
    
    switch (dateRange) {
      case "7d": startDate.setDate(now.getDate() - 7); break;
      case "30d": startDate.setDate(now.getDate() - 30); break;
      case "90d": startDate.setDate(now.getDate() - 90); break;
      default: startDate = new Date(0);
    }

    const filterByDate = (items: any[], dateField: string) => {
      return items.filter(item => {
        const itemDate = new Date(item[dateField]);
        return itemDate >= startDate && itemDate <= now;
      });
    };

    const filteredAccesses = filterByDate(accesses, 'accessed_at');
    const filteredReceipts = filterByDate(receipts, 'created_at');
    const filteredTransactions = filterByDate(transactions, 'created_at');

    // Calculate stats per checkout
    const checkoutStats = checkouts.map(checkout => {
      const checkoutAccesses = filteredAccesses.filter(a => a.checkout_id === checkout.id);
      const checkoutTransactions = filteredTransactions.filter(t => t.checkout_id === checkout.id);
      const checkoutReceipts = filteredReceipts.filter(r => r.checkout_id === checkout.id);
      const validatedReceipts = checkoutReceipts.filter(r => r.status === 'validated' || r.status === 'approved');
      
      const totalAccesses = checkoutAccesses.length;
      const totalSales = validatedReceipts.length;
      const conversionRate = totalAccesses > 0 ? (totalSales / totalAccesses) * 100 : 0;
      const revenue = validatedReceipts.reduce((sum, r) => sum + Number(r.amount), 0);
      
      // Calculate average time to purchase (from first access to sale)
      let avgTimeToConvert = 0;
      if (validatedReceipts.length > 0 && checkoutAccesses.length > 0) {
        // This is an approximation
        const firstAccess = new Date(Math.min(...checkoutAccesses.map(a => new Date(a.accessed_at).getTime())));
        const firstSale = new Date(Math.min(...validatedReceipts.map(r => new Date(r.created_at).getTime())));
        avgTimeToConvert = (firstSale.getTime() - firstAccess.getTime()) / (1000 * 60); // in minutes
      }

      // Count orderbumps acceptance
      const checkoutBumps = orderbumps.filter(b => b.checkout_id === checkout.id);
      let bumpAcceptances = 0;
      validatedReceipts.forEach(r => {
        if (r.selected_offers && Array.isArray(r.selected_offers)) {
          bumpAcceptances += r.selected_offers.length;
        }
      });

      return {
        id: checkout.id,
        name: checkout.name.length > 15 ? checkout.name.substring(0, 15) + '...' : checkout.name,
        fullName: checkout.name,
        acessos: totalAccesses,
        vendas: totalSales,
        conversao: Number(conversionRate.toFixed(1)),
        receita: revenue,
        tempoMedio: Math.round(avgTimeToConvert),
        orderbumps: bumpAcceptances,
        bumpRate: totalSales > 0 ? (bumpAcceptances / totalSales) * 100 : 0
      };
    }).filter(c => c.acessos > 0 || c.vendas > 0);

    // Find best performers
    const bestConversion = [...checkoutStats].sort((a, b) => b.conversao - a.conversao)[0];
    const bestRevenue = [...checkoutStats].sort((a, b) => b.receita - a.receita)[0];
    const mostAccesses = [...checkoutStats].sort((a, b) => b.acessos - a.acessos)[0];
    const bestBumpRate = [...checkoutStats].sort((a, b) => b.bumpRate - a.bumpRate)[0];

    // Calculate totals for insights
    const totalAccesses = filteredAccesses.length;
    const validatedAllReceipts = filteredReceipts.filter(r => r.status === 'validated' || r.status === 'approved');
    const totalSales = validatedAllReceipts.length;
    const totalRevenue = validatedAllReceipts.reduce((sum, r) => sum + Number(r.amount), 0);
    const overallConversionRate = totalAccesses > 0 ? (totalSales / totalAccesses) * 100 : 0;
    const avgTicket = totalSales > 0 ? totalRevenue / totalSales : 0;

    return {
      checkoutStats: checkoutStats.sort((a, b) => b.receita - a.receita),
      leaders: {
        conversion: bestConversion,
        revenue: bestRevenue,
        accesses: mostAccesses,
        bumps: bestBumpRate
      },
      totals: {
        accesses: totalAccesses,
        sales: totalSales,
        revenue: totalRevenue,
        conversionRate: overallConversionRate,
        avgTicket
      }
    };
  }, [checkouts, accesses, transactions, receipts, orderbumps, dateRange]);

  const formatCurrency = (value: number) => {
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M Kz`;
    if (value >= 1000) return `${(value / 1000).toFixed(0)}K Kz`;
    return `${value.toLocaleString('pt-AO')},00 Kz`;
  };

  const formatCurrencyFull = (value: number) => {
    return `${value.toLocaleString()},00 Kz`;
  };

  if (comparisonData.checkoutStats.length === 0) {
    return (
      <Card className="empire-card">
        <CardContent className="py-12 text-center">
          <BarChart3 className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Sem dados suficientes para comparação</p>
          <p className="text-sm text-muted-foreground mt-2">
            Os checkouts precisam ter acessos ou vendas no período selecionado
          </p>
        </CardContent>
      </Card>
    );
  }

  // Generate insights based on data
  const generateInsights = () => {
    const insights = [];
    const { totals, leaders, checkoutStats } = comparisonData;

    // Performance insight
    if (totals.conversionRate >= 5) {
      insights.push({
        type: 'success',
        icon: <TrendingUp className="w-4 h-4" />,
        title: '📈 Ótima Performance',
        description: `Taxa de conversão de ${totals.conversionRate.toFixed(1)}% está ${totals.conversionRate >= 7 ? 'acima' : 'na'} média do mercado (3-5%)`
      });
    } else if (totals.conversionRate > 0) {
      insights.push({
        type: 'warning',
        icon: <Target className="w-4 h-4" />,
        title: '🎯 Espaço para Melhorar',
        description: `Taxa de conversão de ${totals.conversionRate.toFixed(1)}% pode ser otimizada. A média do mercado é 3-5%`
      });
    }

    // Best performer insight
    if (leaders.conversion && leaders.revenue) {
      if (leaders.conversion.id === leaders.revenue.id) {
        insights.push({
          type: 'gold',
          icon: <Trophy className="w-4 h-4" />,
          title: '🏆 Checkout Campeão',
          description: `"${leaders.conversion.fullName}" lidera em conversão (${leaders.conversion.conversao}%) e receita`
        });
      } else {
        insights.push({
          type: 'gold',
          icon: <Lightbulb className="w-4 h-4" />,
          title: '💡 Oportunidade',
          description: `"${leaders.conversion.fullName}" tem a melhor conversão. Considere aplicar suas estratégias nos outros checkouts`
        });
      }
    }

    // Volume insight
    if (totals.accesses === 0) {
      insights.push({
        type: 'info',
        icon: <Zap className="w-4 h-4" />,
        title: '⚡ Comece Agora',
        description: 'Partilhe seus checkouts para começar a gerar vendas'
      });
    } else if (totals.sales > 0) {
      insights.push({
        type: 'info',
        icon: <Zap className="w-4 h-4" />,
        title: '⚡ Ação Recomendada',
        description: `Você tem ${totals.sales} vendas validadas gerando ${formatCurrency(totals.revenue)}`
      });
    }

    // OrderBump insight
    if (leaders.bumps && leaders.bumps.orderbumps > 0) {
      const avgBumpRate = checkoutStats.reduce((sum, c) => sum + c.bumpRate, 0) / checkoutStats.length;
      insights.push({
        type: 'gold',
        icon: <ShoppingCart className="w-4 h-4" />,
        title: '🛒 OrderBumps',
        description: `Taxa média de aceitação: ${avgBumpRate.toFixed(1)}%. "${leaders.bumps.fullName}" lidera com ${leaders.bumps.orderbumps} aceites`
      });
    }

    return insights;
  };

  const insights = generateInsights();

  return (
    <div className="space-y-6">
      {/* Leaders Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {comparisonData.leaders.revenue && (
          <Card className="empire-card border-empire-gold/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
                <Trophy className="w-4 h-4 text-empire-gold" />
                Maior Receita
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-bold text-empire-gold truncate" title={comparisonData.leaders.revenue.fullName}>
                {comparisonData.leaders.revenue.name}
              </p>
              <p className="text-lg font-bold text-success">
                {formatCurrency(comparisonData.leaders.revenue.receita)}
              </p>
            </CardContent>
          </Card>
        )}

        {comparisonData.leaders.conversion && (
          <Card className="empire-card border-success/30">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-success" />
                Melhor Conversão
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-bold text-empire-gold truncate" title={comparisonData.leaders.conversion.fullName}>
                {comparisonData.leaders.conversion.name}
              </p>
              <p className="text-lg font-bold text-success">
                {comparisonData.leaders.conversion.conversao}%
              </p>
            </CardContent>
          </Card>
        )}

        {comparisonData.leaders.accesses && (
          <Card className="empire-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                Mais Acessos
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-bold text-empire-gold truncate" title={comparisonData.leaders.accesses.fullName}>
                {comparisonData.leaders.accesses.name}
              </p>
              <p className="text-lg font-bold">
                {comparisonData.leaders.accesses.acessos} acessos
              </p>
            </CardContent>
          </Card>
        )}

        {comparisonData.leaders.bumps && comparisonData.leaders.bumps.orderbumps > 0 && (
          <Card className="empire-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
                <ShoppingCart className="w-4 h-4" />
                Mais OrderBumps
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-bold text-empire-gold truncate" title={comparisonData.leaders.bumps.fullName}>
                {comparisonData.leaders.bumps.name}
              </p>
              <p className="text-lg font-bold">
                {comparisonData.leaders.bumps.orderbumps} aceites
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Performance por Checkout */}
      <Card className="empire-card">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-empire-gold">Performance por Checkout</CardTitle>
              <CardDescription>
                Análise de conversão e taxa de sucesso
              </CardDescription>
            </div>
            <Button variant="outline" size="sm">
              <Download className="w-4 h-4 mr-2" />
              Exportar
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {comparisonData.checkoutStats.map((item, index) => (
              <div key={item.id} className="border border-border rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    {index === 0 && <Trophy className="w-4 h-4 text-empire-gold" />}
                    <h4 className="font-semibold text-empire-light" title={item.fullName}>{item.fullName}</h4>
                  </div>
                  <Badge className={
                    item.conversao >= 10 ? "bg-success/20 text-success border-success/30" :
                    item.conversao >= 5 ? "bg-yellow-500/20 text-yellow-400 border-yellow-500/30" :
                    "bg-muted/20 text-muted-foreground border-muted/30"
                  }>
                    {item.conversao}% conversão
                  </Badge>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 text-xs sm:text-sm">
                  <div className="text-center p-3 bg-card rounded-lg border border-border">
                    <div className="text-lg sm:text-2xl font-bold text-empire-gold">{item.acessos}</div>
                    <div className="text-muted-foreground text-xs">Acessos</div>
                  </div>
                  <div className="text-center p-3 bg-card rounded-lg border border-border">
                    <div className="text-lg sm:text-2xl font-bold text-success">{item.vendas}</div>
                    <div className="text-muted-foreground text-xs">Vendas</div>
                  </div>
                  <div className="text-center p-3 bg-card rounded-lg border border-border">
                    <div className="text-lg sm:text-2xl font-bold text-empire-gold">
                      {formatCurrencyFull(item.receita)}
                    </div>
                    <div className="text-muted-foreground text-xs">Receita</div>
                  </div>
                  <div className="text-center p-3 bg-card rounded-lg border border-border">
                    <div className="text-lg sm:text-2xl font-bold text-muted-foreground">{item.orderbumps}</div>
                    <div className="text-muted-foreground text-xs">OrderBumps</div>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-muted-foreground mb-1">
                    <span>Taxa de conversão</span>
                    <span>{item.conversao}%</span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-2">
                    <div 
                      className="h-2 rounded-full bg-empire-gold" 
                      style={{ width: `${Math.min(item.conversao * 5, 100)}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Insights e Recomendações */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-empire-gold">Insights e Recomendações</CardTitle>
          <CardDescription>
            Análise automática dos dados
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {insights.length > 0 ? (
            insights.map((insight, index) => (
              <div 
                key={index} 
                className={`border-l-4 pl-4 ${
                  insight.type === 'success' ? 'border-success' :
                  insight.type === 'warning' ? 'border-yellow-500' :
                  insight.type === 'gold' ? 'border-empire-gold' :
                  'border-muted-foreground'
                }`}
              >
                <h4 className={`font-semibold flex items-center gap-2 ${
                  insight.type === 'success' ? 'text-success' :
                  insight.type === 'warning' ? 'text-yellow-400' :
                  insight.type === 'gold' ? 'text-empire-gold' :
                  'text-muted-foreground'
                }`}>
                  {insight.title}
                </h4>
                <p className="text-sm text-muted-foreground">
                  {insight.description}
                </p>
              </div>
            ))
          ) : (
            <p className="text-muted-foreground text-center py-4">
              Adicione mais dados para gerar insights automáticos
            </p>
          )}
        </CardContent>
      </Card>

      {/* Comparison Table */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-empire-gold">Comparativo de Checkouts</CardTitle>
          <CardDescription>Performance detalhada de cada checkout</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-2 text-sm text-muted-foreground">Checkout</th>
                  <th className="text-center py-3 px-2 text-sm text-muted-foreground">Acessos</th>
                  <th className="text-center py-3 px-2 text-sm text-muted-foreground">Vendas</th>
                  <th className="text-center py-3 px-2 text-sm text-muted-foreground">Conversão</th>
                  <th className="text-center py-3 px-2 text-sm text-muted-foreground">OrderBumps</th>
                  <th className="text-right py-3 px-2 text-sm text-muted-foreground">Receita</th>
                </tr>
              </thead>
              <tbody>
                {comparisonData.checkoutStats.map((checkout, index) => (
                  <tr key={checkout.id} className="border-b border-border/50 hover:bg-muted/20">
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-2">
                        {index === 0 && <Trophy className="w-4 h-4 text-empire-gold" />}
                        <span className="font-medium truncate max-w-[150px]" title={checkout.fullName}>
                          {checkout.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-center">{checkout.acessos}</td>
                    <td className="py-3 px-2 text-center text-success font-medium">{checkout.vendas}</td>
                    <td className="py-3 px-2 text-center">
                      <span className={checkout.conversao > 5 ? 'text-success font-bold' : ''}>
                        {checkout.conversao}%
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center text-muted-foreground">{checkout.orderbumps}</td>
                    <td className="py-3 px-2 text-right font-bold text-empire-gold">
                      {formatCurrency(checkout.receita)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Comparison Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue Comparison */}
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="text-empire-gold">Receita por Checkout</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={comparisonData.checkoutStats.slice(0, 10)} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => formatCurrency(v)} />
                <YAxis dataKey="name" type="category" width={100} stroke="hsl(var(--muted-foreground))" tick={{ fontSize: 11 }} />
                <Tooltip 
                  formatter={(value: number) => formatCurrency(value)}
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--card))', 
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px'
                  }}
                />
                <Bar dataKey="receita" fill="hsl(var(--empire-gold))" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Conversion Comparison */}
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="text-empire-gold">Acessos vs Vendas</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={comparisonData.checkoutStats.slice(0, 10)}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" tick={{ fontSize: 10 }} />
                <YAxis stroke="hsl(var(--muted-foreground))" />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--card))', 
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px'
                  }}
                />
                <Legend />
                <Bar dataKey="acessos" fill="hsl(var(--empire-gold))" name="Acessos" />
                <Bar dataKey="vendas" fill="hsl(var(--success))" name="Vendas" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export const CheckoutComparisonReport = memo(CheckoutComparisonReportInner);
