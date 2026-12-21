import { useMemo, useState , memo} from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { DollarSign, Download, TrendingUp, CreditCard, FileText } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

interface FinancialReportProps {
  receipts: any[];
  transactions: any[];
}

const COLORS = ['#D4AF37', '#22c55e', '#3b82f6'];

const FinancialReportInner = ({ receipts, transactions }: FinancialReportProps) => {
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);

  const financialData = useMemo(() => {
    const validatedReceipts = receipts.filter(r => r.status === 'validated' || r.status === 'approved');
    const pendingReceipts = receipts.filter(r => r.status === 'pending' || r.status === 'aguardando');
    const rejectedReceipts = receipts.filter(r => r.status === 'rejected' || r.status === 'denied');

    // Calculate revenue
    const grossRevenue = validatedReceipts.reduce((sum, r) => sum + Number(r.amount), 0);
    const pendingRevenue = pendingReceipts.reduce((sum, r) => sum + Number(r.amount), 0);
    
    // Platform fee - pending implementation
    const platformFee = 0;
    const netRevenue = grossRevenue;

    // Payment method breakdown (from transactions)
    const methodCounts: Record<string, { count: number; amount: number }> = {};
    transactions.forEach(t => {
      const method = t.method || 'express';
      if (!methodCounts[method]) {
        methodCounts[method] = { count: 0, amount: 0 };
      }
      methodCounts[method].count++;
      methodCounts[method].amount += Number(t.amount);
    });

    const paymentMethods = Object.entries(methodCounts).map(([method, data]) => ({
      name: method === 'express' ? 'Express' : method === 'reference' ? 'Referência' : method,
      count: data.count,
      amount: data.amount
    }));

    // Cumulative revenue over time
    const sortedReceipts = [...validatedReceipts].sort((a, b) => 
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

    let cumulative = 0;
    const cumulativeData = sortedReceipts.map(r => {
      cumulative += Number(r.amount);
      return {
        date: new Date(r.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
        valor: cumulative
      };
    });

    // Daily revenue for the last 30 days
    const dailyRevenue: Record<string, number> = {};
    validatedReceipts.forEach(r => {
      const date = new Date(r.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      dailyRevenue[date] = (dailyRevenue[date] || 0) + Number(r.amount);
    });

    return {
      grossRevenue,
      netRevenue,
      platformFee,
      pendingRevenue,
      validatedCount: validatedReceipts.length,
      pendingCount: pendingReceipts.length,
      rejectedCount: rejectedReceipts.length,
      paymentMethods,
      cumulativeData,
      dailyRevenue: Object.entries(dailyRevenue).map(([date, valor]) => ({ date, valor }))
    };
  }, [receipts, transactions]);

  const formatCurrency = (value: number) => {
    return `${value.toLocaleString('pt-AO')},00 Kz`;
  };

  const exportToCSV = () => {
    setExporting(true);
    try {
      const validatedReceipts = receipts.filter(r => r.status === 'validated' || r.status === 'approved');
      
      const headers = ['Data', 'Cliente', 'Telefone', 'Email', 'Valor', 'Status', 'Checkout'];
      const rows = validatedReceipts.map(r => [
        new Date(r.created_at).toLocaleDateString('pt-BR'),
        r.customer_name,
        r.customer_phone,
        r.customer_email || '',
        r.amount,
        r.status,
        r.checkouts?.name || ''
      ]);

      const csvContent = [headers, ...rows]
        .map(row => row.map(cell => `"${cell}"`).join(','))
        .join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `relatorio-financeiro-${new Date().toISOString().split('T')[0]}.csv`;
      link.click();

      toast({
        title: "Exportação concluída",
        description: "O arquivo CSV foi baixado com sucesso."
      });
    } catch (error) {
      toast({
        title: "Erro na exportação",
        description: "Não foi possível exportar os dados.",
        variant: "destructive"
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="empire-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
              <DollarSign className="w-4 h-4" />
              Receita Bruta
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-empire-gold">
              {formatCurrency(financialData.grossRevenue)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {financialData.validatedCount} vendas aprovadas
            </p>
          </CardContent>
        </Card>

        <Card className="empire-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              Receita Líquida
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-success">
              {formatCurrency(financialData.netRevenue)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              após taxas (3%)
            </p>
          </CardContent>
        </Card>

        <Card className="empire-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
              <CreditCard className="w-4 h-4" />
              Pendente
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-yellow-500">
              {formatCurrency(financialData.pendingRevenue)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {financialData.pendingCount} vendas aguardando
            </p>
          </CardContent>
        </Card>

        <Card className="empire-card opacity-50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Taxa da Plataforma
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-muted-foreground">
              Em breve
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              funcionalidade pendente
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Export Button */}
      <div className="flex justify-end gap-2">
        <Button 
          variant="outline" 
          onClick={exportToCSV}
          disabled={exporting}
        >
          <Download className="w-4 h-4 mr-2" />
          Exportar CSV
        </Button>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cumulative Revenue */}
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="text-empire-gold">Acúmulo de Receita</CardTitle>
            <CardDescription>Evolução do faturamento ao longo do tempo</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={financialData.cumulativeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" tick={{ fontSize: 12 }} />
                <YAxis stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => `${(v/1000).toFixed(0)}K`} />
                <Tooltip 
                  formatter={(value: number) => formatCurrency(value)}
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--card))', 
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px'
                  }}
                />
                <Area 
                  type="monotone" 
                  dataKey="valor" 
                  stroke="hsl(var(--empire-gold))" 
                  fill="hsl(var(--empire-gold) / 0.3)" 
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Payment Methods */}
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="text-empire-gold">Métodos de Pagamento</CardTitle>
            <CardDescription>Distribuição por método</CardDescription>
          </CardHeader>
          <CardContent>
            {financialData.paymentMethods.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={financialData.paymentMethods}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, count }) => `${name}: ${count}`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="count"
                  >
                    {financialData.paymentMethods.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value: number, name: string, props: any) => [
                      `${value} transações - ${formatCurrency(props.payload.amount)}`,
                      name
                    ]}
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-[300px] text-muted-foreground">
                Sem dados de métodos de pagamento
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Revenue Breakdown */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-empire-gold">Detalhamento Financeiro</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex justify-between items-center p-3 bg-muted/30 rounded-lg">
              <span className="text-muted-foreground">Receita Bruta</span>
              <span className="font-bold text-empire-gold">{formatCurrency(financialData.grossRevenue)}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-muted/20 rounded-lg opacity-50">
              <span className="text-muted-foreground">Taxa da Plataforma</span>
              <span className="font-bold text-muted-foreground">Em breve</span>
            </div>
            <div className="border-t border-border my-2" />
            <div className="flex justify-between items-center p-3 bg-success/20 rounded-lg">
              <span className="font-medium">Receita Líquida</span>
              <span className="font-bold text-success text-xl">{formatCurrency(financialData.netRevenue)}</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export const FinancialReport = memo(FinancialReportInner);
