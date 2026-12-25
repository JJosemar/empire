import { useMemo , memo} from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Lightbulb, Clock, TrendingUp, TrendingDown } from "lucide-react";

interface HoursHeatmapReportProps {
  accesses: any[];
  receipts: any[];
}

const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

const HoursHeatmapReportInner = ({ accesses, receipts }: HoursHeatmapReportProps) => {
  const heatmapData = useMemo(() => {
    // Initialize grid
    const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
    const salesGrid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
    
    // Count accesses per hour/day
    accesses.forEach(access => {
      const date = new Date(access.accessed_at);
      const day = date.getDay();
      const hour = date.getHours();
      const row = grid[day];
      if (row) row[hour] = (row[hour] ?? 0) + 1;
    });

    // Count validated sales per hour/day
    const validatedReceipts = receipts.filter(r => r.status === 'validated' || r.status === 'approved');
    validatedReceipts.forEach(receipt => {
      const date = new Date(receipt.created_at);
      const day = date.getDay();
      const hour = date.getHours();
      const salesRow = salesGrid[day];
      if (salesRow) salesRow[hour] = (salesRow[hour] ?? 0) + 1;
    });

    // Find max for color scaling
    const maxAccesses = Math.max(...grid.flat(), 1);
    const maxSales = Math.max(...salesGrid.flat(), 1);

    // Calculate hourly totals
    const hourlyTotals = HOURS.map(hour => {
      const totalAccesses = DAYS.reduce((sum, _, day) => sum + (grid[day]?.[hour] ?? 0), 0);
      const totalSales = DAYS.reduce((sum, _, day) => sum + (salesGrid[day]?.[hour] ?? 0), 0);
      return { hour, accesses: totalAccesses, sales: totalSales };
    });

    // Best and worst hours
    const sortedByAccesses = [...hourlyTotals].sort((a, b) => b.accesses - a.accesses);
    const sortedBySales = [...hourlyTotals].sort((a, b) => b.sales - a.sales);
    
    const bestHours = sortedBySales.slice(0, 3).filter(h => h.sales > 0);
    const worstHours = sortedByAccesses.filter(h => h.accesses > 0 && h.sales === 0).slice(0, 3);

    return { grid, salesGrid, maxAccesses, maxSales, hourlyTotals, bestHours, worstHours };
  }, [accesses, receipts]);

  const getHeatColor = (value: number, max: number) => {
    if (value === 0) return 'bg-muted/30';
    const intensity = value / max;
    if (intensity > 0.75) return 'bg-empire-gold';
    if (intensity > 0.5) return 'bg-empire-gold/75';
    if (intensity > 0.25) return 'bg-empire-gold/50';
    return 'bg-empire-gold/25';
  };

  const formatHour = (hour: number) => `${hour.toString().padStart(2, '0')}h`;

  return (
    <div className="space-y-6 min-w-0 overflow-hidden">
      {/* Recommendations */}
      {(heatmapData.bestHours.length > 0 || heatmapData.worstHours.length > 0) && (
        <Card className="empire-card border-empire-gold/30">
          <CardHeader className="pb-3 px-3 sm:px-6">
            <CardTitle className="text-empire-gold flex items-center gap-2 text-base sm:text-lg">
              <Lightbulb className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
              Recomendações Automáticas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 px-3 sm:px-6">
            {heatmapData.bestHours.length > 0 && (
              <div className="p-3 sm:p-4 bg-success/10 rounded-lg border border-success/30">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp className="w-4 h-4 text-success flex-shrink-0" />
                  <span className="font-medium text-success text-sm sm:text-base">Horários de Pico</span>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Lance anúncios mais fortes entre{' '}
                  <span className="font-bold text-success">
                    {heatmapData.bestHours.map(h => formatHour(h.hour)).join(', ')}
                  </span>{' '}
                  — maior taxa de compra.
                </p>
              </div>
            )}
            
            {heatmapData.worstHours.length > 0 && (
              <div className="p-3 sm:p-4 bg-destructive/10 rounded-lg border border-destructive/30">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingDown className="w-4 h-4 text-destructive flex-shrink-0" />
                  <span className="font-medium text-destructive text-sm sm:text-base">Horários Mortos</span>
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Entre{' '}
                  <span className="font-bold text-destructive">
                    {heatmapData.worstHours.map(h => formatHour(h.hour)).join(', ')}
                  </span>{' '}
                  há acessos mas nenhuma venda — considere reduzir a escala.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Heatmap */}
      <Card className="empire-card">
        <CardHeader className="px-3 sm:px-6">
          <CardTitle className="text-empire-gold flex items-center gap-2 text-base sm:text-lg">
            <Clock className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
            Mapa de Calor - Acessos
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            Distribuição de acessos por hora e dia da semana
          </CardDescription>
        </CardHeader>
        <CardContent className="px-3 sm:px-6">
          <div className="overflow-x-auto -mx-3 sm:mx-0 px-3 sm:px-0">
            <div className="min-w-[500px]">
              {/* Header with hours */}
              <div className="flex mb-2">
                <div className="w-10 sm:w-12" />
                {HOURS.filter(h => h % 3 === 0).map(hour => (
                  <div key={hour} className="flex-1 text-center text-[10px] sm:text-xs text-muted-foreground">
                    {formatHour(hour)}
                  </div>
                ))}
              </div>

              {/* Grid */}
              {DAYS.map((day, dayIndex) => (
                <div key={day} className="flex mb-1">
                  <div className="w-10 sm:w-12 text-[10px] sm:text-xs text-muted-foreground flex items-center">
                    {day}
                  </div>
                  <div className="flex-1 flex gap-0.5">
                    {HOURS.map(hour => (
                      <div
                        key={hour}
                        className={`flex-1 h-5 sm:h-6 rounded-sm ${getHeatColor(heatmapData.grid[dayIndex]?.[hour] ?? 0, heatmapData.maxAccesses)} transition-colors`}
                        title={`${day} ${formatHour(hour)}: ${heatmapData.grid[dayIndex]?.[hour] ?? 0} acessos`}
                      />
                    ))}
                  </div>
                </div>
              ))}

              {/* Legend */}
              <div className="flex items-center justify-end gap-2 mt-4 text-[10px] sm:text-xs text-muted-foreground">
                <span>Menos</span>
                <div className="flex gap-0.5 sm:gap-1">
                  <div className="w-3 h-3 sm:w-4 sm:h-4 rounded bg-muted/30" />
                  <div className="w-3 h-3 sm:w-4 sm:h-4 rounded bg-empire-gold/25" />
                  <div className="w-3 h-3 sm:w-4 sm:h-4 rounded bg-empire-gold/50" />
                  <div className="w-3 h-3 sm:w-4 sm:h-4 rounded bg-empire-gold/75" />
                  <div className="w-3 h-3 sm:w-4 sm:h-4 rounded bg-empire-gold" />
                </div>
                <span>Mais</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Hourly Summary */}
      <Card className="empire-card">
        <CardHeader className="px-3 sm:px-6">
          <CardTitle className="text-empire-gold text-base sm:text-lg">Resumo por Hora</CardTitle>
          <CardDescription className="text-xs sm:text-sm">Total de acessos e vendas por hora do dia</CardDescription>
        </CardHeader>
        <CardContent className="px-3 sm:px-6">
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12 gap-1.5 sm:gap-2">
            {heatmapData.hourlyTotals.map(({ hour, accesses: acc, sales }) => (
              <div 
                key={hour} 
                className={`p-1.5 sm:p-2 rounded-lg text-center ${
                  sales > 0 ? 'bg-success/20 border border-success/30' : 'bg-muted/30'
                }`}
              >
                <p className="text-[10px] sm:text-xs text-muted-foreground">{formatHour(hour)}</p>
                <p className="text-xs sm:text-sm font-bold text-empire-gold">{acc}</p>
                {sales > 0 && (
                  <p className="text-[10px] sm:text-xs text-success font-medium">{sales}</p>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export const HoursHeatmapReport = memo(HoursHeatmapReportInner);
