// Statistical calculations for A/B testing

interface VariationStats {
  impressions: number;
  conversions: number;
  revenue: number;
  // Type-specific metrics
  orderbumpAccepted?: number;
  orderbumpRevenue?: number;
  upsellAccepted?: number;
  upsellRevenue?: number;
  gatewaySuccess?: number;
  gatewayErrors?: number;
  avgPaymentTime?: number;
  mainConversions?: number;
}

interface StatisticalResult {
  zScore: number;
  pValue: number;
  isSignificant: boolean;
  confidenceLevel: number;
  uplift: number;
  upliftRevenue: number;
  conversionRateA: number;
  conversionRateB: number;
  revenuePerVisitorA: number;
  revenuePerVisitorB: number;
}

interface TypeSpecificResult extends StatisticalResult {
  // OrderBump specific
  orderbumpAcceptanceRateA?: number;
  orderbumpAcceptanceRateB?: number;
  orderbumpUplift?: number;
  orderbumpRevenuePerVisitorA?: number;
  orderbumpRevenuePerVisitorB?: number;
  // Upsell specific
  upsellAcceptanceRateA?: number;
  upsellAcceptanceRateB?: number;
  upsellUplift?: number;
  upsellRevenueA?: number;
  upsellRevenueB?: number;
  revenuePerBuyerA?: number;
  revenuePerBuyerB?: number;
  // Gateway specific
  gatewaySuccessRateA?: number;
  gatewaySuccessRateB?: number;
  gatewayUplift?: number;
  gatewayErrorsA?: number;
  gatewayErrorsB?: number;
  avgPaymentTimeA?: number;
  avgPaymentTimeB?: number;
}

// Normal CDF approximation using the error function
function normalCDF(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x) / Math.sqrt(2);

  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

  return 0.5 * (1.0 + sign * y);
}

export function calculateStatisticalSignificance(
  statsA: VariationStats,
  statsB: VariationStats,
  requiredConfidence: number = 95
): StatisticalResult {
  const { impressions: nA, conversions: cA, revenue: rA } = statsA;
  const { impressions: nB, conversions: cB, revenue: rB } = statsB;

  // Avoid division by zero
  if (nA === 0 || nB === 0) {
    return {
      zScore: 0,
      pValue: 1,
      isSignificant: false,
      confidenceLevel: 0,
      uplift: 0,
      upliftRevenue: 0,
      conversionRateA: 0,
      conversionRateB: 0,
      revenuePerVisitorA: 0,
      revenuePerVisitorB: 0,
    };
  }

  // Conversion rates
  const pA = cA / nA;
  const pB = cB / nB;

  // Revenue per visitor
  const rpvA = rA / nA;
  const rpvB = rB / nB;

  // Pooled probability
  const pPooled = (cA + cB) / (nA + nB);

  // Standard error
  const se = Math.sqrt(pPooled * (1 - pPooled) * (1 / nA + 1 / nB));

  // Z-score
  const zScore = se === 0 ? 0 : (pB - pA) / se;

  // P-value (two-tailed)
  const pValue = 2 * (1 - normalCDF(Math.abs(zScore)));

  // Confidence level
  const confidenceLevel = (1 - pValue) * 100;

  // Is significant?
  const isSignificant = pValue < (100 - requiredConfidence) / 100;

  // Uplift percentages
  const uplift = pA === 0 ? 0 : ((pB - pA) / pA) * 100;
  const upliftRevenue = rpvA === 0 ? 0 : ((rpvB - rpvA) / rpvA) * 100;

  return {
    zScore,
    pValue,
    isSignificant,
    confidenceLevel,
    uplift,
    upliftRevenue,
    conversionRateA: pA * 100,
    conversionRateB: pB * 100,
    revenuePerVisitorA: rpvA,
    revenuePerVisitorB: rpvB,
  };
}

export function calculateTypeSpecificMetrics(
  statsA: VariationStats,
  statsB: VariationStats,
  testType: string,
  requiredConfidence: number = 95
): TypeSpecificResult {
  const baseResult = calculateStatisticalSignificance(statsA, statsB, requiredConfidence);
  
  const result: TypeSpecificResult = { ...baseResult };
  
  switch (testType) {
    case 'orderbump': {
      const orderbumpRateA = statsA.impressions > 0 
        ? (statsA.orderbumpAccepted || 0) / statsA.impressions * 100 
        : 0;
      const orderbumpRateB = statsB.impressions > 0 
        ? (statsB.orderbumpAccepted || 0) / statsB.impressions * 100 
        : 0;
      
      result.orderbumpAcceptanceRateA = orderbumpRateA;
      result.orderbumpAcceptanceRateB = orderbumpRateB;
      result.orderbumpUplift = orderbumpRateA > 0 
        ? ((orderbumpRateB - orderbumpRateA) / orderbumpRateA) * 100 
        : 0;
      result.orderbumpRevenuePerVisitorA = statsA.impressions > 0 
        ? (statsA.orderbumpRevenue || 0) / statsA.impressions * 100 
        : 0;
      result.orderbumpRevenuePerVisitorB = statsB.impressions > 0 
        ? (statsB.orderbumpRevenue || 0) / statsB.impressions * 100 
        : 0;
      break;
    }
    
    case 'upsell': {
      const upsellRateA = statsA.conversions > 0 
        ? (statsA.upsellAccepted || 0) / statsA.conversions * 100 
        : 0;
      const upsellRateB = statsB.conversions > 0 
        ? (statsB.upsellAccepted || 0) / statsB.conversions * 100 
        : 0;
      
      result.upsellAcceptanceRateA = upsellRateA;
      result.upsellAcceptanceRateB = upsellRateB;
      result.upsellUplift = upsellRateA > 0 
        ? ((upsellRateB - upsellRateA) / upsellRateA) * 100 
        : 0;
      result.upsellRevenueA = statsA.upsellRevenue || 0;
      result.upsellRevenueB = statsB.upsellRevenue || 0;
      result.revenuePerBuyerA = statsA.conversions > 0 ? statsA.revenue / statsA.conversions : 0;
      result.revenuePerBuyerB = statsB.conversions > 0 ? statsB.revenue / statsB.conversions : 0;
      break;
    }
    
    case 'gateway': {
      const gatewayRateA = statsA.impressions > 0 
        ? (statsA.gatewaySuccess || statsA.conversions) / statsA.impressions * 100 
        : 0;
      const gatewayRateB = statsB.impressions > 0 
        ? (statsB.gatewaySuccess || statsB.conversions) / statsB.impressions * 100 
        : 0;
      
      result.gatewaySuccessRateA = gatewayRateA;
      result.gatewaySuccessRateB = gatewayRateB;
      result.gatewayUplift = gatewayRateA > 0 
        ? ((gatewayRateB - gatewayRateA) / gatewayRateA) * 100 
        : 0;
      result.gatewayErrorsA = statsA.gatewayErrors || 0;
      result.gatewayErrorsB = statsB.gatewayErrors || 0;
      result.avgPaymentTimeA = statsA.avgPaymentTime || 0;
      result.avgPaymentTimeB = statsB.avgPaymentTime || 0;
      break;
    }
  }
  
  return result;
}

export function getMinimumSampleSize(
  baselineConversionRate: number,
  minimumDetectableEffect: number = 0.1, // 10% relative improvement
  power: number = 0.8,
  significance: number = 0.05
): number {
  // Simplified sample size calculation
  const p1 = baselineConversionRate;
  const p2 = p1 * (1 + minimumDetectableEffect);

  const pBar = (p1 + p2) / 2;
  const qBar = 1 - pBar;

  // Z-scores for significance and power
  const zAlpha = 1.96; // 95% significance
  const zBeta = 0.84; // 80% power

  const n =
    (2 * pBar * qBar * Math.pow(zAlpha + zBeta, 2)) /
    Math.pow(p2 - p1, 2);

  return Math.ceil(n);
}

export function determineWinner(
  variationsWithStats: Array<{
    id: string;
    name: string;
    isControl: boolean;
    impressions: number;
    conversions: number;
    revenue: number;
  }>,
  metricPrimary: 'conversion' | 'revenue' | 'avg_ticket',
  requiredConfidence: number = 95
): { winnerId: string | null; reason: string } {
  if (variationsWithStats.length < 2) {
    return { winnerId: null, reason: 'Necessário pelo menos 2 variações' };
  }

  const control = variationsWithStats.find((v) => v.isControl) || variationsWithStats[0];
  if (!control) {
    return { winnerId: null, reason: 'Necessário pelo menos 2 variações' };
  }
  const variations = variationsWithStats.filter((v) => v.id !== control.id);

  let bestVariation = control;
  let bestStats: StatisticalResult | null = null;

  for (const variation of variations) {
    const stats = calculateStatisticalSignificance(
      {
        impressions: control.impressions,
        conversions: control.conversions,
        revenue: control.revenue,
      },
      {
        impressions: variation.impressions,
        conversions: variation.conversions,
        revenue: variation.revenue,
      },
      requiredConfidence
    );

    if (stats.isSignificant) {
      let isBetter = false;

      switch (metricPrimary) {
        case 'conversion':
          isBetter = stats.conversionRateB > stats.conversionRateA;
          break;
        case 'revenue':
          isBetter = stats.revenuePerVisitorB > stats.revenuePerVisitorA;
          break;
        case 'avg_ticket':
          const avgTicketControl = control.conversions > 0 ? control.revenue / control.conversions : 0;
          const avgTicketVariation = variation.conversions > 0 ? variation.revenue / variation.conversions : 0;
          isBetter = avgTicketVariation > avgTicketControl;
          break;
      }

      if (isBetter) {
        bestVariation = variation;
        bestStats = stats;
      }
    }
  }

  if (bestVariation.id === control.id) {
    return { winnerId: null, reason: 'Nenhuma variação superou o controle com significância estatística' };
  }

  return {
    winnerId: bestVariation.id,
    reason: `Variação ${bestVariation.name} venceu com ${bestStats?.confidenceLevel.toFixed(1)}% de confiança e +${bestStats?.uplift.toFixed(1)}% de uplift`,
  };
}

// Check if a test should auto-apply winner
export function shouldAutoApplyWinner(
  testType: string,
  control: VariationStats,
  variant: VariationStats,
  confidenceLevel: number,
  requiredConfidence: number = 95
): { shouldApply: boolean; warnings: string[] } {
  const warnings: string[] = [];
  
  // Basic significance check
  if (confidenceLevel < requiredConfidence) {
    return { shouldApply: false, warnings: ['Confiança estatística insuficiente'] };
  }
  
  // Type-specific checks
  if (testType === 'orderbump') {
    // Check if main conversion dropped significantly
    const controlMainRate = control.impressions > 0 
      ? (control.mainConversions || control.conversions) / control.impressions 
      : 0;
    const variantMainRate = variant.impressions > 0 
      ? (variant.mainConversions || variant.conversions) / variant.impressions 
      : 0;
    
    if (variantMainRate < controlMainRate * 0.95) {
      warnings.push('Conversão principal caiu mais de 5%');
      return { shouldApply: false, warnings };
    }
  }
  
  if (testType === 'upsell') {
    // Check for cannibalization
    const upsellIncrease = (variant.upsellRevenue || 0) - (control.upsellRevenue || 0);
    const totalIncrease = variant.revenue - control.revenue;
    
    if (upsellIncrease > 0 && totalIncrease < upsellIncrease * 0.5) {
      warnings.push('Possível canibalização detectada');
    }
  }
  
  if (testType === 'gateway') {
    // Check for high error rate
    const variantErrorRate = variant.impressions > 0 
      ? (variant.gatewayErrors || 0) / variant.impressions 
      : 0;
    
    if (variantErrorRate > 0.05) {
      warnings.push('Taxa de erros do gateway acima de 5%');
      return { shouldApply: false, warnings };
    }
  }
  
  return { shouldApply: true, warnings };
}