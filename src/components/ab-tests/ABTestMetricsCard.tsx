import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  TrendingUp, 
  TrendingDown, 
  AlertTriangle, 
  CheckCircle2, 
  AlertCircle,
  ShieldAlert,
  ArrowUpRight,
  ArrowDownRight,
  Package,
  CreditCard,
  Zap,
  BarChart3
} from "lucide-react";

interface VariationMetrics {
  id: string;
  name: string;
  isControl: boolean;
  impressions: number;
  conversions: number;
  revenue: number;
  orderbumpAccepted?: number;
  orderbumpRevenue?: number;
  upsellAccepted?: number;
  upsellRevenue?: number;
  gatewaySuccess?: number;
  gatewayErrors?: number;
  avgPaymentTime?: number;
  mainConversions?: number;
}

interface ABTestAlert {
  type: 'danger' | 'warning' | 'info' | 'success';
  title: string;
  message: string;
}

interface ABTestMetricsCardProps {
  testType: string;
  variations: VariationMetrics[];
  isSignificant: boolean;
  confidenceLevel: number;
}

const formatPercent = (value: number) => `${value.toFixed(2)}%`;
const formatCurrency = (value: number) => `€${value.toFixed(2)}`;
const formatNumber = (value: number) => value.toLocaleString();

// Detect alerts based on test type and metrics
function detectAlerts(testType: string, variations: VariationMetrics[]): ABTestAlert[] {
  const alerts: ABTestAlert[] = [];
  
  if (variations.length < 2) return alerts;
  
  const control = variations.find(v => v.isControl) || variations[0];
  const variant = variations.find(v => !v.isControl) || variations[1];
  if (!control || !variant) return alerts;
  
  if (testType === 'orderbump') {
    // Check if orderbump increases but main conversion drops
    const controlMainRate = control.impressions > 0 
      ? ((control.mainConversions || control.conversions) / control.impressions) * 100 
      : 0;
    const variantMainRate = variant.impressions > 0 
      ? ((variant.mainConversions || variant.conversions) / variant.impressions) * 100 
      : 0;
    const controlBumpRate = control.impressions > 0 
      ? ((control.orderbumpAccepted || 0) / control.impressions) * 100 
      : 0;
    const variantBumpRate = variant.impressions > 0 
      ? ((variant.orderbumpAccepted || 0) / variant.impressions) * 100 
      : 0;
    
    if (variantBumpRate > controlBumpRate && variantMainRate < controlMainRate - 3) {
      alerts.push({
        type: 'danger',
        title: '⚠️ PERIGOSO',
        message: `Order Bump aumentou ${(variantBumpRate - controlBumpRate).toFixed(1)}% mas conversão principal caiu ${(controlMainRate - variantMainRate).toFixed(1)}%`
      });
    }
  }
  
  if (testType === 'upsell') {
    // Check for potential cannibalization
    const controlTotalRevenue = control.revenue;
    const variantTotalRevenue = variant.revenue;
    const controlUpsellRevenue = control.upsellRevenue || 0;
    const variantUpsellRevenue = variant.upsellRevenue || 0;
    
    const upsellIncrease = variantUpsellRevenue - controlUpsellRevenue;
    const totalIncrease = variantTotalRevenue - controlTotalRevenue;
    
    if (upsellIncrease > 0 && totalIncrease < upsellIncrease * 0.5) {
      alerts.push({
        type: 'warning',
        title: '⚠️ Possível Canibalização',
        message: `Upsell cresceu €${upsellIncrease.toFixed(2)} mas receita total cresceu apenas €${totalIncrease.toFixed(2)}`
      });
    }
    
    if (upsellIncrease > 0 && totalIncrease >= upsellIncrease * 0.8) {
      alerts.push({
        type: 'success',
        title: '✅ Receita Incremental',
        message: 'Este upsell está gerando receita adicional sem canibalizar outros produtos'
      });
    }
  }
  
  if (testType === 'gateway') {
    const controlSuccessRate = control.impressions > 0 
      ? ((control.gatewaySuccess || control.conversions) / control.impressions) * 100 
      : 0;
    const variantSuccessRate = variant.impressions > 0 
      ? ((variant.gatewaySuccess || variant.conversions) / variant.impressions) * 100 
      : 0;
    
    if (variantSuccessRate < controlSuccessRate - 5) {
      alerts.push({
        type: 'danger',
        title: '⚠️ Taxa de Aprovação Baixa',
        message: `Gateway B tem taxa ${(controlSuccessRate - variantSuccessRate).toFixed(1)}% menor que controle`
      });
    }
    
    if ((variant.gatewayErrors || 0) > (control.gatewayErrors || 0) * 2) {
      alerts.push({
        type: 'warning',
        title: '⚠️ Muitos Erros',
        message: `Gateway B tem ${variant.gatewayErrors} erros vs ${control.gatewayErrors} do controle`
      });
    }
  }
  
  return alerts;
}

export const ABTestMetricsCard = ({ testType, variations, isSignificant, confidenceLevel }: ABTestMetricsCardProps) => {
  if (variations.length < 2) return null;
  
  const control = variations.find(v => v.isControl) || variations[0];
  const variant = variations.find(v => !v.isControl) || variations[1];
  const alerts = detectAlerts(testType, variations);
  
  const renderMetricRow = (
    label: string, 
    controlValue: string, 
    variantValue: string, 
    diff: number, 
    isPositiveGood: boolean = true
  ) => {
    const isPositive = diff > 0;
    const isGood = isPositiveGood ? isPositive : !isPositive;
    
    return (
      <div className="flex items-center justify-between py-2 border-b border-border/30 last:border-0">
        <span className="text-sm text-muted-foreground">{label}</span>
        <div className="flex items-center gap-4">
          <span className="text-sm font-medium w-20 text-center">{controlValue}</span>
          <span className="text-muted-foreground">vs</span>
          <span className="text-sm font-medium w-20 text-center">{variantValue}</span>
          <Badge 
            className={`w-20 justify-center ${
              isGood 
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' 
                : 'bg-red-500/20 text-red-400 border-red-500/30'
            }`}
          >
            {isPositive ? '+' : ''}{diff.toFixed(1)}%
            {isGood ? <ArrowUpRight className="w-3 h-3 ml-1" /> : <ArrowDownRight className="w-3 h-3 ml-1" />}
          </Badge>
        </div>
      </div>
    );
  };

  const renderOrderBumpMetrics = () => {
    const controlBumpRate = control.impressions > 0 
      ? (control.orderbumpAccepted || 0) / control.impressions * 100 
      : 0;
    const variantBumpRate = variant.impressions > 0 
      ? (variant.orderbumpAccepted || 0) / variant.impressions * 100 
      : 0;
    const bumpRateDiff = controlBumpRate > 0 
      ? ((variantBumpRate - controlBumpRate) / controlBumpRate) * 100 
      : 0;
    
    const controlBumpRevenue = control.orderbumpRevenue || 0;
    const variantBumpRevenue = variant.orderbumpRevenue || 0;
    const bumpRevenueDiff = controlBumpRevenue > 0 
      ? ((variantBumpRevenue - controlBumpRevenue) / controlBumpRevenue) * 100 
      : 0;
    
    const controlRpv = control.impressions > 0 ? controlBumpRevenue / control.impressions * 100 : 0;
    const variantRpv = variant.impressions > 0 ? variantBumpRevenue / variant.impressions * 100 : 0;
    const rpvDiff = controlRpv > 0 ? ((variantRpv - controlRpv) / controlRpv) * 100 : 0;

    return (
      <>
        {renderMetricRow(
          '% Aceitação Bump',
          formatPercent(controlBumpRate),
          formatPercent(variantBumpRate),
          bumpRateDiff
        )}
        {renderMetricRow(
          'Receita Bump',
          formatCurrency(controlBumpRevenue),
          formatCurrency(variantBumpRevenue),
          bumpRevenueDiff
        )}
        {renderMetricRow(
          'Receita/100 visitantes',
          formatCurrency(controlRpv),
          formatCurrency(variantRpv),
          rpvDiff
        )}
      </>
    );
  };

  const renderUpsellMetrics = () => {
    const controlUpsellRate = control.conversions > 0 
      ? (control.upsellAccepted || 0) / control.conversions * 100 
      : 0;
    const variantUpsellRate = variant.conversions > 0 
      ? (variant.upsellAccepted || 0) / variant.conversions * 100 
      : 0;
    const upsellRateDiff = controlUpsellRate > 0 
      ? ((variantUpsellRate - controlUpsellRate) / controlUpsellRate) * 100 
      : 0;
    
    const controlUpsellRevenue = control.upsellRevenue || 0;
    const variantUpsellRevenue = variant.upsellRevenue || 0;
    const upsellRevenueDiff = controlUpsellRevenue > 0 
      ? ((variantUpsellRevenue - controlUpsellRevenue) / controlUpsellRevenue) * 100 
      : 0;
    
    const controlAvgPerBuyer = control.conversions > 0 ? control.revenue / control.conversions : 0;
    const variantAvgPerBuyer = variant.conversions > 0 ? variant.revenue / variant.conversions : 0;
    const avgPerBuyerDiff = controlAvgPerBuyer > 0 
      ? ((variantAvgPerBuyer - controlAvgPerBuyer) / controlAvgPerBuyer) * 100 
      : 0;

    return (
      <>
        {renderMetricRow(
          'Taxa Aceitação Upsell',
          formatPercent(controlUpsellRate),
          formatPercent(variantUpsellRate),
          upsellRateDiff
        )}
        {renderMetricRow(
          'Receita Upsell',
          formatCurrency(controlUpsellRevenue),
          formatCurrency(variantUpsellRevenue),
          upsellRevenueDiff
        )}
        {renderMetricRow(
          'Receita Total Funil',
          formatCurrency(control.revenue),
          formatCurrency(variant.revenue),
          control.revenue > 0 ? ((variant.revenue - control.revenue) / control.revenue) * 100 : 0
        )}
        {renderMetricRow(
          'Receita/Comprador',
          formatCurrency(controlAvgPerBuyer),
          formatCurrency(variantAvgPerBuyer),
          avgPerBuyerDiff
        )}
      </>
    );
  };

  const renderGatewayMetrics = () => {
    const controlSuccessRate = control.impressions > 0 
      ? (control.gatewaySuccess || control.conversions) / control.impressions * 100 
      : 0;
    const variantSuccessRate = variant.impressions > 0 
      ? (variant.gatewaySuccess || variant.conversions) / variant.impressions * 100 
      : 0;
    const successRateDiff = controlSuccessRate > 0 
      ? ((variantSuccessRate - controlSuccessRate) / controlSuccessRate) * 100 
      : 0;
    
    const controlErrors = control.gatewayErrors || 0;
    const variantErrors = variant.gatewayErrors || 0;
    const errorsDiff = controlErrors > 0 
      ? ((variantErrors - controlErrors) / controlErrors) * 100 
      : 0;
    
    const controlAvgTime = control.avgPaymentTime || 0;
    const variantAvgTime = variant.avgPaymentTime || 0;
    const timeDiff = controlAvgTime > 0 
      ? ((variantAvgTime - controlAvgTime) / controlAvgTime) * 100 
      : 0;

    return (
      <>
        {renderMetricRow(
          'Taxa Aprovação',
          formatPercent(controlSuccessRate),
          formatPercent(variantSuccessRate),
          successRateDiff
        )}
        {renderMetricRow(
          'Receita Líquida',
          formatCurrency(control.revenue),
          formatCurrency(variant.revenue),
          control.revenue > 0 ? ((variant.revenue - control.revenue) / control.revenue) * 100 : 0
        )}
        {renderMetricRow(
          'Erros/Falhas',
          formatNumber(controlErrors),
          formatNumber(variantErrors),
          errorsDiff,
          false
        )}
        {renderMetricRow(
          'Tempo Médio Pgto',
          `${controlAvgTime}s`,
          `${variantAvgTime}s`,
          timeDiff,
          false
        )}
      </>
    );
  };

  const renderDefaultMetrics = () => {
    const controlRate = control.impressions > 0 ? control.conversions / control.impressions * 100 : 0;
    const variantRate = variant.impressions > 0 ? variant.conversions / variant.impressions * 100 : 0;
    const conversionDiff = controlRate > 0 ? ((variantRate - controlRate) / controlRate) * 100 : 0;
    
    const controlRpv = control.impressions > 0 ? control.revenue / control.impressions : 0;
    const variantRpv = variant.impressions > 0 ? variant.revenue / variant.impressions : 0;
    const rpvDiff = controlRpv > 0 ? ((variantRpv - controlRpv) / controlRpv) * 100 : 0;

    return (
      <>
        {renderMetricRow(
          'Taxa de Conversão',
          formatPercent(controlRate),
          formatPercent(variantRate),
          conversionDiff
        )}
        {renderMetricRow(
          'Receita Total',
          formatCurrency(control.revenue),
          formatCurrency(variant.revenue),
          control.revenue > 0 ? ((variant.revenue - control.revenue) / control.revenue) * 100 : 0
        )}
        {renderMetricRow(
          'Receita/Visitante',
          formatCurrency(controlRpv),
          formatCurrency(variantRpv),
          rpvDiff
        )}
      </>
    );
  };

  const getTestTypeIcon = () => {
    switch (testType) {
      case 'orderbump': return <Package className="w-4 h-4" />;
      case 'upsell': return <Zap className="w-4 h-4" />;
      case 'gateway': return <CreditCard className="w-4 h-4" />;
      default: return <BarChart3 className="w-4 h-4" />;
    }
  };

  const getTestTypeLabel = () => {
    switch (testType) {
      case 'orderbump': return 'Métricas do Order Bump';
      case 'upsell': return 'Métricas do Upsell';
      case 'gateway': return 'Métricas do Gateway';
      case 'checkout_layout': return 'Métricas do Layout';
      case 'checkout_colors': return 'Métricas de Cores';
      case 'checkout_cta': return 'Métricas do CTA';
      case 'banner': return 'Métricas do Banner';
      default: return 'Métricas do Teste';
    }
  };

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          {getTestTypeIcon()}
          {getTestTypeLabel()}
          <div className="ml-auto flex items-center gap-2">
            {isSignificant ? (
              <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30">
                <CheckCircle2 className="w-3 h-3 mr-1" />
                Significativo
              </Badge>
            ) : (
              <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30">
                <AlertTriangle className="w-3 h-3 mr-1" />
                Aguardando dados
              </Badge>
            )}
            <Badge variant="outline">{confidenceLevel.toFixed(1)}% confiança</Badge>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Column Headers */}
        <div className="flex items-center justify-between text-xs text-muted-foreground pb-2 border-b border-border/30">
          <span>Métrica</span>
          <div className="flex items-center gap-4">
            <span className="w-20 text-center">Controle</span>
            <span className="w-4"></span>
            <span className="w-20 text-center">Variação B</span>
            <span className="w-20 text-center">Diferença</span>
          </div>
        </div>

        {/* Type-specific metrics */}
        {testType === 'orderbump' && renderOrderBumpMetrics()}
        {testType === 'upsell' && renderUpsellMetrics()}
        {testType === 'gateway' && renderGatewayMetrics()}
        {!['orderbump', 'upsell', 'gateway'].includes(testType) && renderDefaultMetrics()}

        {/* Alerts */}
        {alerts.length > 0 && (
          <div className="space-y-2 pt-2">
            {alerts.map((alert, index) => (
              <div 
                key={index}
                className={`p-3 rounded-lg border ${
                  alert.type === 'danger' 
                    ? 'bg-red-500/10 border-red-500/30' 
                    : alert.type === 'warning'
                    ? 'bg-amber-500/10 border-amber-500/30'
                    : alert.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-blue-500/10 border-blue-500/30'
                }`}
              >
                <div className="flex items-start gap-2">
                  {alert.type === 'danger' && <ShieldAlert className="w-4 h-4 text-red-400 mt-0.5" />}
                  {alert.type === 'warning' && <AlertCircle className="w-4 h-4 text-amber-400 mt-0.5" />}
                  {alert.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5" />}
                  {alert.type === 'info' && <AlertTriangle className="w-4 h-4 text-blue-400 mt-0.5" />}
                  <div>
                    <p className={`text-sm font-medium ${
                      alert.type === 'danger' ? 'text-red-400' 
                      : alert.type === 'warning' ? 'text-amber-400'
                      : alert.type === 'success' ? 'text-emerald-400'
                      : 'text-blue-400'
                    }`}>
                      {alert.title}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">{alert.message}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default ABTestMetricsCard;