import { describe, expect, it } from 'vitest';
import { getPresetInput, listPresets, simulateFacilityShock } from './model';

const run = (key: Parameters<typeof getPresetInput>[0], toggles = {}) =>
  simulateFacilityShock(getPresetInput(key), toggles);

function numbersIn(value: unknown): number[] {
  if (typeof value === 'number') return [value];
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(numbersIn);
  return [];
}

describe('required CLAUDE.md edge cases', () => {
  it('1: medium-county Jan 1 exempt threshold is the $72,384 statewide override', () => {
    expect(run('medium_county_hospital').h1.exempt_floor_usd).toBeCloseTo(72384, 6);
  });

  it('2: FQHC H2 exempt threshold is $78,000, or $72,384 with the waiver', () => {
    expect(run('ca_fqhc_clinic').h2.exempt_floor_usd).toBeCloseTo(78000, 6);
    expect(run('ca_fqhc_clinic', { apply_clinic_waiver: true }).h2.exempt_floor_usd).toBeCloseTo(72384, 6);
  });

  it('3: waiver screen passes for FQHC and fails for medium-county', () => {
    expect(run('ca_fqhc_clinic').waiver_financially_eligible).toBe(true);
    expect(run('medium_county_hospital').waiver_financially_eligible).toBe(false);
  });

  it.each(listPresets())('4: removing the transition delay strictly increases erosion (%s)', (key) => {
    expect(run(key, { work_rules_transition_delay: false }).total_revenue_erosion_usd).toBeGreaterThan(
      run(key, { work_rules_transition_delay: true }).total_revenue_erosion_usd,
    );
  });

  it('5: zero retroactive share zeroes retroactive bad debt without NaN', () => {
    const input = { ...getPresetInput('ca_fqhc_clinic'), retroactive_medi_cal_revenue_share_pct: 0 };
    const result = simulateFacilityShock(input);
    expect(result.retroactive_bad_debt_usd).toBe(0);
    expect(numbersIn(result).every(Number.isFinite)).toBe(true);
  });
});

describe('preset benchmarks', () => {
  it('6: medium-county labor shock is only the exempt salary override', () => {
    const result = run('medium_county_hospital');
    expect(result.direct_wage_cost_usd).toBe(0);
    expect(result.compression_cost_usd).toBe(0);
    // 26 leads x ($72,384 - $71,800) x 1.24 burden
    expect(result.exempt_reclass_min_cost_usd).toBeCloseTo(18828.16, 2);
    expect(result.total_labor_shock_usd).toBeCloseTo(18828.16, 2);
  });

  it.each(listPresets())('7: preset %s returns only finite numbers', (key) => {
    const numbers = numbersIn(run(key));
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every(Number.isFinite)).toBe(true);
  });

  it('7: FQHC H2 direct wage delta matches the $551,928 golden value', () => {
    const result = run('ca_fqhc_clinic');
    expect(result.h1.direct_wage_cost_usd).toBe(0);
    expect(result.h2.direct_wage_cost_usd).toBeCloseTo(551928, 2);
  });
});

describe('formula detail', () => {
  it('tapers compression only when the floor rises', () => {
    // Band at $26.50: 48 FTE x 1040 h x $3 jump x 40% x 0.625 taper x 1.22 burden
    expect(run('ca_fqhc_clinic').h2.compression_cost_usd).toBeCloseTo(45676.8, 2);
    expect(run('ca_fqhc_clinic').h1.compression_cost_usd).toBe(0);
    expect(run('ca_fqhc_clinic', { apply_clinic_waiver: true }).compression_cost_usd).toBe(0);
  });

  it('reports both exempt paths and picks the cheaper one', () => {
    const [cohort] = run('ca_fqhc_clinic').exempt_cohorts;
    // Raise: ($78,000 - $73,500) x 0.5 x 14 x 1.22, H2 only
    expect(cohort.option_a_raise_cost_usd).toBeCloseTo(38430, 2);
    // Reclassify: hourly = 73500/2080; 130 OT hours at 1.5x on top of unchanged straight pay
    expect(cohort.option_b_reclassify_cost_usd).toBeCloseTo((73500 / 2080) * 130 * 1.5 * 14 * 1.22, 2);
    expect(cohort.selected_option).toBe('raise');
    expect(run('ca_fqhc_clinic').exempt_headcount_at_risk).toBe(14);
  });

  it('selects reclassification when expected overtime is low', () => {
    const input = getPresetInput('ca_fqhc_clinic');
    input.exempt_supervisors_at_risk[0].projected_weekly_ot_hours = 0;
    const result = simulateFacilityShock(input);
    expect(result.exempt_cohorts[0].selected_option).toBe('reclassify');
    expect(result.exempt_reclass_min_cost_usd).toBeCloseTo(0, 6);
  });

  it('computes FQHC revenue erosion from the H.R. 1 formulas', () => {
    const mediCal = 62_000_000 * 0.64;
    const magi = mediCal * 0.41;
    const retro = mediCal * 0.015 * (0.41 * (2 / 3) + 0.59 * (1 / 3)) * 0.88;
    const work = magi * 0.066 * 0.5;
    const renewal = magi * (1 - 0.066 * 0.5) * 0.044 * (4 / 12);
    const result = run('ca_fqhc_clinic');
    expect(result.retroactive_bad_debt_usd).toBeCloseTo(retro, 2);
    expect(result.churn_uncompensated_care_usd).toBeCloseTo((work + renewal) * 0.75 * 0.88, 2);
    expect(result.churn_foregone_volume_usd).toBeCloseTo((work + renewal) * 0.25, 2);
    // Together: all lost revenue, net of self-pay collections.
    expect(result.total_revenue_erosion_usd).toBeCloseTo(retro + (work + renewal) * 0.91, 2);
    expect(result.h1.churn_uncompensated_care_usd).toBe(0);
    expect(result.h1.churn_foregone_volume_usd).toBe(0);
  });

  it.each(listPresets())('splits churn loss into two buckets totalling 91%% of lost revenue (%s)', (key) => {
    const result = run(key);
    expect(result.total_churn_erosion_usd).toBe(result.churn_uncompensated_care_usd + result.churn_foregone_volume_usd);
    for (const half of [result.h1, result.h2]) {
      expect(half.total_churn_erosion_usd).toBe(half.churn_uncompensated_care_usd + half.churn_foregone_volume_usd);
    }
    // At full collection loss nothing is netted off, so this run's churn equals the lost revenue.
    const lost = run(key, { self_pay_collection_rate_pct: 0 }).total_churn_erosion_usd;
    expect(result.total_churn_erosion_usd / lost).toBeCloseTo(0.91, 10);
    expect(result.churn_uncompensated_care_usd / lost).toBeCloseTo(0.66, 10);
    expect(result.churn_foregone_volume_usd / lost).toBeCloseTo(0.25, 10);
  });

  it('applies the cash test strictly and the current ratio inclusively', () => {
    const base = getPresetInput('ca_fqhc_clinic');
    const eligible = (patch: object) => simulateFacilityShock({ ...base, ...patch }).waiver_financially_eligible;
    expect(eligible({ days_cash_on_hand: 45 })).toBe(false);
    expect(eligible({ days_cash_on_hand: 44.9, current_ratio: 1.0 })).toBe(true);
    expect(eligible({ current_ratio: 1.01 })).toBe(false);
  });

  it('warns when the waiver is applied without passing the screen', () => {
    const input = { ...getPresetInput('ca_fqhc_clinic'), days_cash_on_hand: 60 };
    const result = simulateFacilityShock(input, { apply_clinic_waiver: true });
    expect(result.h2.sb525_floor_usd).toBe(22);
    expect(result.warnings.join(' ')).toContain('fails the financial screen');
  });

  it('rejects malformed input and out-of-range toggles', () => {
    const base = getPresetInput('ca_fqhc_clinic');
    expect(() => simulateFacilityShock({ ...base, annual_operating_revenue_usd: 0 })).toThrow(/revenue/);
    expect(() => simulateFacilityShock({ ...base, days_cash: 1 } as never)).toThrow(/Unknown field/);
    expect(() => simulateFacilityShock(base, { work_rule_gross_churn_pct: 36 })).toThrow(/between 0 and 35/);
  });
});
