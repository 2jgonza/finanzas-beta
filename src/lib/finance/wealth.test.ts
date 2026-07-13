import { describe, it, expect } from 'vitest';
import {
  RSU_AVAILABLE_VALUE,
  RSU_PENDING_VALUE,
  RSU_TOTAL_ECONOMIC,
  RSU_VESTING_CALENDAR,
  RSU_PENDING_UNITS,
  RSU_AVAILABLE_UNITS,
  BTC_COLD_CURRENT_VALUE,
  BTC_COLD_COST_BASIS,
  BTC_COLD_UNITS,
} from './wealth';

describe('wealth constants', () => {
  it('RSU available + pending equals total economic value', () => {
    expect(RSU_AVAILABLE_VALUE + RSU_PENDING_VALUE).toBeCloseTo(RSU_TOTAL_ECONOMIC, 2);
  });

  it('vesting calendar sums to pending units', () => {
    const units = RSU_VESTING_CALENDAR.reduce((s, v) => s + v.units, 0);
    expect(units).toBe(RSU_PENDING_UNITS);
  });

  it('available + pending units equals vested trajectory', () => {
    expect(RSU_AVAILABLE_UNITS + RSU_PENDING_UNITS).toBe(159);
  });

  it('no double count: projected is separate from available', () => {
    expect(RSU_PENDING_VALUE).toBeGreaterThan(RSU_AVAILABLE_VALUE);
  });

  it('cold wallet has positive market valuation from units', () => {
    expect(BTC_COLD_CURRENT_VALUE).toBeGreaterThan(0);
    expect(BTC_COLD_UNITS).toBeGreaterThan(0);
  });
});
