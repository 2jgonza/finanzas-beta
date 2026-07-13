/** Canonical wealth constants from master prompt §14–15 */

export const BTC_REVOLUT_VALUE = 979.48;
export const BTC_COLD_COST_BASIS = 1057.8;
export const BTC_COLD_PURCHASE_PRICE_USD = 69386;
/** USD/EUR aproximado en la fecha de compra (para calcular unidades) */
export const BTC_COLD_PURCHASE_USD_EUR = 1.05;
/** Spot EUR/BTC — julio 2026 (fuente mercado, actualizable) */
export const BTC_SPOT_EUR = 55827;

export const BTC_COLD_UNITS =
  Math.round((BTC_COLD_COST_BASIS / (BTC_COLD_PURCHASE_PRICE_USD / BTC_COLD_PURCHASE_USD_EUR)) * 1e8) / 1e8;

export function computeColdBtcCurrentValue(spotEur = BTC_SPOT_EUR): number {
  return Math.round(BTC_COLD_UNITS * spotEur * 100) / 100;
}

export const BTC_COLD_CURRENT_VALUE = computeColdBtcCurrentValue();

export const FIANZA_TOTAL = 2300;
export const FIANZA_BREAKDOWN = { fianza: 1150, deposito: 1150 } as const;

export const NEXUS_SHORT_TERM = 350;
export const NEXUS_LONG_TERM = 3089.23;

export const AMAZON_RECEIVABLE = 664.11;

export const RSU_GRANT_ID = 'NR1568121';
export const RSU_GRANT_DATE = '2024-07-29';
export const RSU_TOTAL_GRANTED = 177;
export const RSU_VESTED = 36;
export const RSU_PENDING_UNITS = 141;
export const RSU_AVAILABLE_UNITS = 18;
export const RSU_AVAILABLE_VALUE = 3868.7;
export const RSU_PENDING_VALUE = 30304.81;
export const RSU_TOTAL_ECONOMIC = 34173.51;

export const RSU_VESTING_CALENDAR = [
  { date: '2026-12-15', units: 35 },
  { date: '2027-06-15', units: 35 },
  { date: '2027-12-15', units: 35 },
  { date: '2028-06-15', units: 36 },
] as const;

export const ASSET_TYPE_LABELS: Record<string, string> = {
  btc: 'Bitcoin',
  cold_btc: 'Bitcoin (wallet fría)',
  rsu: 'RSUs',
  gold: 'Oro',
  deposit: 'Depósito / fianza',
  receivable: 'Cuenta por cobrar',
  long_term_info: 'Información',
};

export function formatAssetType(type: string): string {
  return ASSET_TYPE_LABELS[type] ?? type;
}
