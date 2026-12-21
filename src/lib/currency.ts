/**
 * Currency formatting — single source of truth.
 *
 * Regra única para exibir valores monetários em todo o app:
 *  - AOA (Kwanza) → "1.234,56 Kz" (locale pt-AO, sufixo "Kz", nunca "€" ou "AOA").
 *  - Qualquer outra moeda ISO → Intl.NumberFormat com `currencyDisplay: 'code'`
 *    (ex.: "USD 1,234.56", "EUR 1.234,56"), 2 casas decimais.
 *
 * Use SEMPRE estas helpers em cards, tabelas, detalhes, gráficos e checkout.
 * Não chamar `toLocaleString` ou `Intl.NumberFormat` diretamente nos componentes.
 */

export type CurrencyCode = string; // ISO-4217 (AOA, USD, EUR, ...)

/** Resolve a moeda real a partir de um checkout (internacional usa stripe_currency). */
export function resolveCheckoutCurrency(checkout: any | null | undefined): CurrencyCode {
  if (!checkout) return "AOA";
  if (checkout.is_international) {
    return (checkout.stripe_currency || "USD").toString().toUpperCase();
  }
  return "AOA";
}

/** Formata um valor monetário na moeda indicada. NUNCA usar fora desta camada. */
export function formatMoney(value: number | null | undefined, currency: CurrencyCode = "AOA"): string {
  const n = Number.isFinite(Number(value)) ? Number(value) : 0;
  const code = (currency || "AOA").toUpperCase();

  if (code === "AOA") {
    // Sempre "X,XX Kz" no formato pt-AO, sem símbolo € e sem o código "AOA".
    return `${n.toLocaleString("pt-AO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Kz`;
  }

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      currencyDisplay: "code",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${code} ${n.toFixed(2)}`;
  }
}

/** Atalho: formata um valor usando a moeda derivada do checkout. */
export function formatCheckoutMoney(checkout: any, value: number | null | undefined): string {
  return formatMoney(value, resolveCheckoutCurrency(checkout));
}

/**
 * Conversão simples entre moedas usando uma taxa pré-calculada (base → target).
 * Mantém a regra de formatação acima — devolve já a string formatada.
 */
export function convertAndFormat(
  value: number,
  rate: number,
  targetCurrency: CurrencyCode,
): string {
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
  return formatMoney(Number(value) * safeRate, targetCurrency);
}
