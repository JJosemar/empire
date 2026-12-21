import { useMemo , memo} from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, TrendingDown, ArrowDown } from "lucide-react";

interface FunnelReportProps {
  accesses: any[];
  transactions: any[];
  receipts: any[];
  checkouts: any[];
}

const FunnelReportInner = ({ accesses, transactions, receipts, checkouts }: FunnelReportProps) => {
  const funnelData = useMemo(() => {
    const totalAccesses = accesses.length;
    const totalTransactions = transactions.length;
    const pendingReceipts = receipts.filter(r => r.status === 'pending' || r.status === 'aguardando').length;
    const validatedReceipts = receipts.filter(r => r.status === 'validated' || r.status === 'approved').length;

    // Use the maximum value as the base for percentage calculations
    const maxValue = Math.max(totalAccesses, totalTransactions, pendingReceipts, validatedReceipts, 1);

    // Calculate percentages relative to max value (for bar widths)
    const accessPercentage = (totalAccesses / maxValue) * 100;
    const transactionPercentage = (totalTransactions / maxValue) * 100;
    const pendingPercentage = (pendingReceipts / maxValue) * 100;
    const validatedPercentage = (validatedReceipts / maxValue) * 100;

    // Calculate conversion rates for display
    const accessToTransaction = totalAccesses > 0 ? Math.min((totalTransactions / totalAccesses) * 100, 100) : 0;
    const transactionToValidated = totalTransactions > 0 ? Math.min((validatedReceipts / totalTransactions) * 100, 100) : 0;
    const overallConversion = totalAccesses > 0 ? Math.min((validatedReceipts / totalAccesses) * 100, 100) : 0;

    return {
      stages: [
        { name: "Acessos ao Checkout", count: totalAccesses, percentage: 100, barWidth: accessPercentage },
        { name: "Transações Criadas", count: totalTransactions, percentage: accessToTransaction, barWidth: transactionPercentage },
        { name: "Pagamentos Pendentes", count: pendingReceipts, percentage: totalAccesses > 0 ? Math.min((pendingReceipts / totalAccesses) * 100, 100) : 0, barWidth: pendingPercentage },
        { name: "Vendas Pagas", count: validatedReceipts, percentage: overallConversion, barWidth: validatedPercentage },
      ],
      dropoffs: [
        { 
          from: "Acessos", 
          to: "Transações", 
          drop: Math.max(0, 100 - accessToTransaction),
          isAnomaly: accessToTransaction < 10 && totalAccesses > 50
        },
        { 
          from: "Transações", 
          to: "Vendas Pagas", 
          drop: Math.max(0, 100 - transactionToValidated),
          isAnomaly: transactionToValidated < 30 && totalTransactions > 10
        },
      ],
      overallConversion
    };
  }, [accesses, transactions, receipts]);

  // Anomaly detection
  const anomalies = useMemo(() => {
    const issues: string[] = [];
    
    funnelData.dropoffs.forEach(drop => {
      if (drop.isAnomaly) {
        issues.push(`Queda brusca de ${drop.from} para ${drop.to}: ${drop.drop.toFixed(1)}% de perda`);
      }
    });

    return issues;
  }, [funnelData]);

  return (
    <div className="space-y-6 min-w-0 overflow-hidden">
      {/* Anomaly Alerts */}
      {anomalies.length > 0 && (
        <Card className="border-destructive/50 bg-destructive/10">
          <CardHeader className="pb-3 px-3 sm:px-6">
            <CardTitle className="text-destructive flex items-center gap-2 text-base sm:text-lg">
              <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
              <span className="truncate">Alertas de Anomalia</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-3 sm:px-6">
            <ul className="space-y-2">
              {anomalies.map((anomaly, index) => (
                <li key={index} className="text-xs sm:text-sm text-destructive/80 flex items-start gap-2">
                  <span className="w-1.5 h-1.5 bg-destructive rounded-full mt-1.5 flex-shrink-0" />
                  <span className="break-words">{anomaly}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Funnel Visualization */}
      <Card className="empire-card">
        <CardHeader className="px-3 sm:px-6">
          <CardTitle className="text-empire-gold flex items-center gap-2 text-base sm:text-lg">
            <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
            Funil de Conversão
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            Performance desde o clique até a compra aprovada
          </CardDescription>
        </CardHeader>
        <CardContent className="px-3 sm:px-6">
          <div className="space-y-4">
            {funnelData.stages.map((stage, index) => {
              const widthPercentage = Math.max(5, Math.min(100, stage.barWidth));
              const isLast = index === funnelData.stages.length - 1;
              
              return (
                <div key={stage.name} className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1 text-xs sm:text-sm">
                    <span className="text-muted-foreground truncate">{stage.name}</span>
                    <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                      <span className="font-bold text-empire-gold">{stage.count}</span>
                      <span className="text-xs text-muted-foreground">
                        ({stage.percentage.toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                  <div className="relative h-8 sm:h-10 bg-muted/30 rounded-lg overflow-hidden">
                    <div 
                      className={`absolute inset-y-0 left-0 rounded-lg transition-all duration-500 ${
                        isLast ? 'bg-success' : 'bg-empire-gold/80'
                      }`}
                      style={{ width: `${widthPercentage}%` }}
                    />
                  </div>
                  {index < funnelData.stages.length - 1 && (
                    <div className="flex justify-center py-1">
                      <ArrowDown className="w-4 h-4 text-muted-foreground" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Overall Conversion */}
          <div className="mt-6 sm:mt-8 p-3 sm:p-4 bg-muted/30 rounded-lg text-center">
            <p className="text-xs sm:text-sm text-muted-foreground mb-1">Taxa de Conversão Geral</p>
            <p className="text-2xl sm:text-3xl font-bold text-empire-gold">
              {funnelData.overallConversion.toFixed(2)}%
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Dropoff Analysis */}
      <Card className="empire-card">
        <CardHeader className="px-3 sm:px-6">
          <CardTitle className="text-empire-gold text-base sm:text-lg">Análise de Perdas por Etapa</CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            Onde o dinheiro está sendo perdido
          </CardDescription>
        </CardHeader>
        <CardContent className="px-3 sm:px-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {funnelData.dropoffs.map((drop, index) => (
              <div 
                key={index} 
                className={`p-3 sm:p-4 rounded-lg ${
                  drop.isAnomaly ? 'bg-destructive/20 border border-destructive/50' : 'bg-muted/30'
                }`}
              >
                <div className="flex justify-between items-start mb-2 gap-2">
                  <span className="text-xs sm:text-sm text-muted-foreground">
                    {drop.from} → {drop.to}
                  </span>
                  {drop.isAnomaly && (
                    <AlertTriangle className="w-4 h-4 text-destructive flex-shrink-0" />
                  )}
                </div>
                <p className={`text-xl sm:text-2xl font-bold ${drop.isAnomaly ? 'text-destructive' : 'text-empire-gold'}`}>
                  -{drop.drop.toFixed(1)}%
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  taxa de abandono
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export const FunnelReport = memo(FunnelReportInner);
