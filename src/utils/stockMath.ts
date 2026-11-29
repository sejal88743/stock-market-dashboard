import {CasePscBreakdown} from '../types/stock';

/**
 * Calculates CASE and PSC from total Units and UPC (units per case/box).
 * - If Units / UPC < 1 (or < 0), CASE shows 0 and all Units show in PSC.
 * - Example: Units=22, UPC=12 => CASE=1, PSC=10
 * - Example: Units=10, UPC=24 => CASE=0, PSC=10
 */
export function calculateCasePsc(units: number, upc: number): CasePscBreakdown {
  if (!Number.isFinite(units)) {
    return {cases: 0, psc: 0};
  }
  if (!Number.isFinite(upc) || upc <= 0) {
    return {cases: 0, psc: units};
  }
  const rawCases = Math.floor(units / upc);
  if (rawCases < 1) {
    return {cases: 0, psc: units};
  }
  return {
    cases: rawCases,
    psc: units - rawCases * upc,
  };
}

export function calculateTotalUnits(cases: number, psc: number, upc: number): number {
  const safeCases = Number.isFinite(cases) ? cases : 0;
  const safePsc = Number.isFinite(psc) ? psc : 0;
  const safeUpc = Number.isFinite(upc) && upc > 0 ? upc : 0;
  return safeCases * safeUpc + safePsc;
}

export function calculateStockValue(units: number, purRate: number): number {
  const safeUnits = Number.isFinite(units) ? units : 0;
  const safeRate = Number.isFinite(purRate) ? purRate : 0;
  return Math.round(safeUnits * safeRate * 100) / 100;
}

export function formatCurrency(value: number): string {
  if (!Number.isFinite(value)) return '0.00';
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatInt(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Math.round(value).toLocaleString('en-IN');
}
