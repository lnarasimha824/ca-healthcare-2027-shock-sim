/**
 * Deterministic 2027 California healthcare budget shock model.
 * No browser, DOM, Node or React dependencies. Statutory values come from the rules JSON.
 */
import rules from '../data/ca_2027_rules.json';

export type PresetKey = keyof typeof rules.default_presets;
export type TierKey = keyof typeof rules.sb525_healthcare_tiers.tiers;
export type HalfKey = 'H1' | 'H2';

export interface FteBand {
  band: string;
  fte_count: number;
  current_hourly: number;
}

export interface ExemptCohort {
  role: string;
  headcount: number;
  current_annual_salary: number;
  projected_weekly_ot_hours: number;
}

export interface FacilityInput {
  name: string;
  sb525_tier: TierKey;
  annual_operating_revenue_usd: number;
  baseline_operating_margin_pct: number;
  days_cash_on_hand: number;
  current_ratio: number;
  medi_cal_revenue_share_pct: number;
  magi_new_adult_share_of_medi_cal_pct: number;
  retroactive_medi_cal_revenue_share_pct: number;
  retroactive_share_note?: string;
  employer_payroll_burden_multiplier: number;
  compression_pass_through_pct: number;
  fte_bands: FteBand[];
  exempt_supervisors_at_risk: ExemptCohort[];
}

export interface PolicyToggles {
  apply_clinic_waiver: boolean;
  work_rules_transition_delay: boolean;
  compression_band_usd: number;
  self_pay_recovery_rate_pct: number;
  work_rule_gross_churn_pct: number;
  six_month_renewal_gross_churn_pct: number;
  ex_parte_and_cure_recovery_pct: number;
  uninsured_utilization_leakage_pct: number;
  self_pay_collection_rate_pct: number;
}

export interface HalfYearBreakdown {
  half: HalfKey;
  sb525_floor_usd: number;
  exempt_floor_usd: number;
  direct_wage_cost_usd: number;
  compression_cost_usd: number;
  exempt_cost_usd: number;
  labor_shock_usd: number;
  retroactive_bad_debt_usd: number;
  churn_uncompensated_care_usd: number;
  /** Non-returning patients. A short-run EBITDA hit because fixed costs stay. */
  churn_foregone_volume_usd: number;
  total_churn_erosion_usd: number;
  revenue_erosion_usd: number;
  ebitda_hit_usd: number;
}

export interface ExemptCohortResult {
  role: string;
  headcount: number;
  current_annual_salary: number;
  exempt_floor_h1_usd: number;
  exempt_floor_h2_usd: number;
  at_risk_h1: boolean;
  at_risk_h2: boolean;
  option_a_raise_cost_usd: number;
  option_b_reclassify_cost_usd: number;
  selected_option: 'raise' | 'reclassify' | 'none';
  selected_cost_usd: number;
}

export interface SimulationResult {
  facility_name: string;
  sb525_tier: TierKey;
  toggles: PolicyToggles;
  total_labor_shock_usd: number;
  direct_wage_cost_usd: number;
  compression_cost_usd: number;
  exempt_reclass_min_cost_usd: number;
  exempt_headcount_at_risk: number;
  total_revenue_erosion_usd: number;
  retroactive_bad_debt_usd: number;
  churn_uncompensated_care_usd: number;
  /** Non-returning patients. A short-run EBITDA hit because fixed costs stay. */
  churn_foregone_volume_usd: number;
  total_churn_erosion_usd: number;
  combined_ebitda_hit_usd: number;
  baseline_margin_pct: number;
  post_shock_margin_pct: number;
  margin_shift_bps: number;
  days_cash_on_hand_burn: number;
  waiver_financially_eligible: boolean;
  h1: HalfYearBreakdown;
  h2: HalfYearBreakdown;
  exempt_cohorts: ExemptCohortResult[];
  warnings: string[];
  source_urls: string[];
}

// Calendar arithmetic, not statutory values.
const HALVES: Record<HalfKey, { startMonth: number }> = { H1: { startMonth: 1 }, H2: { startMonth: 7 } };
const MONTHS_PER_YEAR = 12;
const WEEKS_PER_HALF = 26;
const DAYS_PER_YEAR = 365;
const HALF = 0.5;

const WAGE = rules.statewide_minimum_wage;
const SB525 = rules.sb525_healthcare_tiers;
const HR1 = rules.hr1_medi_cal_rules_2027;
const DEFAULTS = rules.model_defaults;
const HOURS_PER_HALF = WAGE.annual_hours * HALF;

const pct = (points: number): number => points / 100;
const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

export function listPresets(): PresetKey[] {
  return Object.keys(rules.default_presets) as PresetKey[];
}

export function getPresetInput(presetKey: PresetKey): FacilityInput {
  if (!listPresets().includes(presetKey)) {
    throw new Error(`Unknown preset "${presetKey}". Valid presets: ${listPresets().join(', ')}`);
  }
  // Deep copy so callers can edit the result without changing the source rules.
  return JSON.parse(JSON.stringify(rules.default_presets[presetKey])) as FacilityInput;
}

export function getDefaultToggles(): PolicyToggles {
  return {
    apply_clinic_waiver: false,
    work_rules_transition_delay: DEFAULTS.work_rules_transition_delay,
    compression_band_usd: DEFAULTS.compression_band_usd,
    self_pay_recovery_rate_pct: DEFAULTS.self_pay_recovery_rate_pct,
    work_rule_gross_churn_pct: DEFAULTS.work_rule_gross_churn_pct,
    six_month_renewal_gross_churn_pct: DEFAULTS.six_month_renewal_gross_churn_pct,
    ex_parte_and_cure_recovery_pct: DEFAULTS.ex_parte_and_cure_recovery_pct,
    uninsured_utilization_leakage_pct: DEFAULTS.uninsured_utilization_leakage_pct,
    self_pay_collection_rate_pct: DEFAULTS.self_pay_collection_rate_pct,
  };
}

function checkNumber(value: unknown, field: string, min = 0, max = Number.MAX_SAFE_INTEGER): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    const range = max === Number.MAX_SAFE_INTEGER ? `>= ${min}` : `between ${min} and ${max}`;
    const bound = min === -Number.MAX_SAFE_INTEGER ? `<= ${max}` : range;
    throw new Error(`Invalid ${field}: expected a number ${bound}, got ${JSON.stringify(value)}`);
  }
}

function checkKeys(value: unknown, allowed: string[], where: string): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Invalid ${where}: expected an object`);
  }
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) throw new Error(`Unknown field(s) in ${where}: ${unknown.join(', ')}`);
}

function validateInput(input: FacilityInput): void {
  checkKeys(
    input,
    [
      'name',
      'sb525_tier',
      'annual_operating_revenue_usd',
      'baseline_operating_margin_pct',
      'days_cash_on_hand',
      'current_ratio',
      'medi_cal_revenue_share_pct',
      'magi_new_adult_share_of_medi_cal_pct',
      'retroactive_medi_cal_revenue_share_pct',
      'retroactive_share_note',
      'employer_payroll_burden_multiplier',
      'compression_pass_through_pct',
      'fte_bands',
      'exempt_supervisors_at_risk',
    ],
    'facility input',
  );
  if (typeof input.name !== 'string') throw new Error('Invalid name: expected a string');
  if (!Object.keys(SB525.tiers).includes(input.sb525_tier)) {
    throw new Error(`Invalid sb525_tier "${input.sb525_tier}". Valid tiers: ${Object.keys(SB525.tiers).join(', ')}`);
  }
  checkNumber(input.annual_operating_revenue_usd, 'annual_operating_revenue_usd', 1);
  // A margin of 100% or more would leave no operating expense to measure days of cash against.
  checkNumber(input.baseline_operating_margin_pct, 'baseline_operating_margin_pct', -Number.MAX_SAFE_INTEGER, 99.9);
  checkNumber(input.days_cash_on_hand, 'days_cash_on_hand');
  checkNumber(input.current_ratio, 'current_ratio');
  checkNumber(input.medi_cal_revenue_share_pct, 'medi_cal_revenue_share_pct', 0, 100);
  checkNumber(input.magi_new_adult_share_of_medi_cal_pct, 'magi_new_adult_share_of_medi_cal_pct', 0, 100);
  checkNumber(input.retroactive_medi_cal_revenue_share_pct, 'retroactive_medi_cal_revenue_share_pct', 0, 100);
  checkNumber(input.employer_payroll_burden_multiplier, 'employer_payroll_burden_multiplier', 1);
  checkNumber(input.compression_pass_through_pct, 'compression_pass_through_pct', 0, 100);
  if (!Array.isArray(input.fte_bands)) throw new Error('Invalid fte_bands: expected an array');
  if (!Array.isArray(input.exempt_supervisors_at_risk)) {
    throw new Error('Invalid exempt_supervisors_at_risk: expected an array');
  }
  input.fte_bands.forEach((band, i) => {
    checkKeys(band, ['band', 'fte_count', 'current_hourly'], `fte_bands[${i}]`);
    checkNumber(band.fte_count, `fte_bands[${i}].fte_count`);
    checkNumber(band.current_hourly, `fte_bands[${i}].current_hourly`);
  });
  input.exempt_supervisors_at_risk.forEach((cohort, i) => {
    const where = `exempt_supervisors_at_risk[${i}]`;
    checkKeys(cohort, ['role', 'headcount', 'current_annual_salary', 'projected_weekly_ot_hours'], where);
    checkNumber(cohort.headcount, `${where}.headcount`);
    checkNumber(cohort.current_annual_salary, `${where}.current_annual_salary`);
    checkNumber(cohort.projected_weekly_ot_hours, `${where}.projected_weekly_ot_hours`);
  });
}

function validateToggles(toggles: PolicyToggles): void {
  checkKeys(toggles, Object.keys(getDefaultToggles()), 'toggles');
  for (const [field, value] of Object.entries(toggles)) {
    if (typeof value === 'boolean') continue;
    const range = (DEFAULTS.adjustable_ranges as Record<string, { min: number; max: number } | undefined>)[field];
    const isPct = field.endsWith('_pct');
    checkNumber(value, field, range?.min ?? 0, range?.max ?? (isPct ? 100 : Number.MAX_SAFE_INTEGER));
  }
}

function tierFloor(tierKey: TierKey, half: HalfKey, waiverApplied: boolean): number {
  const tier: { rate_h1_2027: number; rate_h2_2027: number; waived_rate_h2_2027?: number } = SB525.tiers[tierKey];
  if (half === 'H1') return tier.rate_h1_2027;
  return waiverApplied && tier.waived_rate_h2_2027 !== undefined ? tier.waived_rate_h2_2027 : tier.rate_h2_2027;
}

export function exemptFloorUsd(applicableSb525Rate: number): number {
  return Math.max(
    SB525.exempt_multiplier * applicableSb525Rate * WAGE.annual_hours,
    WAGE.exempt_multiplier * WAGE.rate_2027 * WAGE.annual_hours,
  );
}

function isWaiverEligible(input: FacilityInput): boolean {
  const waiver = SB525.clinic_waiver_rules;
  return (
    input.days_cash_on_hand < waiver.max_days_cash_on_hand &&
    input.current_ratio <= waiver.max_current_ratio &&
    SB525.tiers[input.sb525_tier].waiver_eligible
  );
}

interface WageCosts {
  direct: number;
  compression: number;
}

function wageCosts(input: FacilityInput, floor: number, floorJump: number, bandUsd: number): WageCosts {
  const perHourToHalf = HOURS_PER_HALF * input.employer_payroll_burden_multiplier;
  let direct = 0;
  let compression = 0;
  for (const { fte_count, current_hourly } of input.fte_bands) {
    if (current_hourly < floor) {
      direct += fte_count * (floor - current_hourly) * perHourToHalf;
    } else if (bandUsd > 0 && current_hourly <= floor + bandUsd) {
      const taper = Math.max(0, 1 - (current_hourly - floor) / bandUsd);
      compression += fte_count * floorJump * pct(input.compression_pass_through_pct) * taper * perHourToHalf;
    }
  }
  return { direct, compression };
}

/** Cost of one exempt cohort in one half under both compliance paths. */
function exemptHalfCost(
  cohort: ExemptCohort,
  sb525Rate: number,
  burden: number,
): { atRisk: boolean; raise: number; reclassify: number } {
  const floor = exemptFloorUsd(sb525Rate);
  if (cohort.current_annual_salary >= floor) return { atRisk: false, raise: 0, reclassify: 0 };

  const loadedHeads = cohort.headcount * burden;
  const hourly = Math.max(cohort.current_annual_salary / WAGE.annual_hours, sb525Rate);
  const straightPay = hourly * HOURS_PER_HALF;
  const overtimePay =
    cohort.projected_weekly_ot_hours * WEEKS_PER_HALF * hourly * rules.overtime.premium_multiplier;
  return {
    atRisk: true,
    raise: (floor - cohort.current_annual_salary) * HALF * loadedHeads,
    reclassify: (straightPay + overtimePay - cohort.current_annual_salary * HALF) * loadedHeads,
  };
}

/** Share of 2027 during which work-rule disenrollment applies, split by half. */
function workRuleExposure(transitionDelay: boolean): Record<HalfKey, number> {
  const work = HR1.work_requirements;
  const start = transitionDelay ? work.transition_disenrollment_floor_date : work.effective_date;
  const startMonth = Number(start.slice(5, 7));
  const exposure = (half: HalfKey): number =>
    HALVES[half].startMonth >= startMonth ? HALF : 0;
  return { H1: exposure('H1'), H2: exposure('H2') };
}

function revenueErosion(input: FacilityInput, t: PolicyToggles) {
  const mediCalRev = input.annual_operating_revenue_usd * pct(input.medi_cal_revenue_share_pct);
  const magiShare = pct(input.magi_new_adult_share_of_medi_cal_pct);

  // Retroactive coverage: share of the old look-back window that each group loses.
  const retro = HR1.retroactive_coverage;
  const magiCut = (retro.prior_months - retro.new_adult_magi_months) / retro.prior_months;
  const otherCut = (retro.prior_months - retro.all_other_groups_months) / retro.prior_months;
  const retroAtRisk = mediCalRev * pct(input.retroactive_medi_cal_revenue_share_pct);
  const retroBadDebt =
    retroAtRisk * (magiShare * magiCut + (1 - magiShare) * otherCut) * (1 - pct(t.self_pay_recovery_rate_pct));

  // Churn: work rules, then six-month renewals net of anyone already lost to work rules.
  const magiRev = mediCalRev * magiShare;
  const unrecovered = 1 - pct(t.ex_parte_and_cure_recovery_pct);
  const workNet = pct(t.work_rule_gross_churn_pct) * unrecovered;
  const renewalNet = pct(t.six_month_renewal_gross_churn_pct) * unrecovered;
  const exposure = workRuleExposure(t.work_rules_transition_delay);
  const workAnnualization = exposure.H1 + exposure.H2;
  const fraction = DEFAULTS.six_month_renewal_2027_month_fraction;
  if (fraction.numerator > MONTHS_PER_YEAR * HALF) throw new Error('Six-month renewal fraction must fit in H2');
  const renewalLost =
    magiRev * (1 - workNet * workAnnualization) * renewalNet * (fraction.numerator / fraction.denominator);

  // All Medi-Cal revenue from disenrolled patients is lost, offset only by self-pay collections.
  // It splits into care still delivered but unpaid, and volume that never comes back.
  const leakage = pct(t.uninsured_utilization_leakage_pct);
  const uncompensatedShare = leakage * (1 - pct(t.self_pay_collection_rate_pct));
  const foregoneShare = 1 - leakage;
  const lost = {
    H1: magiRev * workNet * exposure.H1,
    H2: magiRev * workNet * exposure.H2 + renewalLost,
  };

  return {
    H1: {
      retro: retroBadDebt * HALF,
      uncompensated: lost.H1 * uncompensatedShare,
      foregone: lost.H1 * foregoneShare,
    },
    H2: {
      retro: retroBadDebt * HALF,
      uncompensated: lost.H2 * uncompensatedShare,
      foregone: lost.H2 * foregoneShare,
    },
  };
}

function sourceUrls(): string[] {
  return [
    ...new Set([
      WAGE.source_url,
      WAGE.release_url,
      rules.overtime.source_url,
      SB525.source_url,
      SB525.clinic_waiver_rules.source_url,
      HR1.retroactive_coverage.source_url,
      HR1.six_month_renewals.source_url,
      HR1.work_requirements.source_url,
      HR1.work_requirements.guidance_url,
    ]),
  ];
}

export function simulateFacilityShock(
  input: FacilityInput,
  toggles: Partial<PolicyToggles> = {},
): SimulationResult {
  const t: PolicyToggles = { ...getDefaultToggles(), ...toggles };
  validateInput(input);
  validateToggles(t);

  const eligible = isWaiverEligible(input);
  const warnings: string[] = [];
  if (t.apply_clinic_waiver && !SB525.tiers[input.sb525_tier].waiver_eligible) {
    warnings.push('Clinic waiver has no effect: this SB 525 tier is not waiver-eligible.');
  } else if (t.apply_clinic_waiver && !eligible) {
    warnings.push(
      'Waiver applied, but this facility fails the financial screen. Results assume DIR approval it is unlikely to get.',
    );
  } else if (t.apply_clinic_waiver) {
    warnings.push(
      'Passing the financial screen is not approval. DIR also requires a CPA cash-flow attestation, and any parent company must meet the tests.',
    );
  }

  const burden = input.employer_payroll_burden_multiplier;
  const floors = {
    H1: tierFloor(input.sb525_tier, 'H1', t.apply_clinic_waiver),
    H2: tierFloor(input.sb525_tier, 'H2', t.apply_clinic_waiver),
  };
  // The floors in force on Jan 1 took effect the prior July, so H1 has no jump.
  const jumps = { H1: 0, H2: Math.max(0, floors.H2 - floors.H1) };

  const exemptCohorts: ExemptCohortResult[] = [];
  const exemptByHalf = { H1: 0, H2: 0 };
  for (const cohort of input.exempt_supervisors_at_risk) {
    const h1 = exemptHalfCost(cohort, floors.H1, burden);
    const h2 = exemptHalfCost(cohort, floors.H2, burden);
    const raise = h1.raise + h2.raise;
    const reclassify = h1.reclassify + h2.reclassify;
    const atRisk = h1.atRisk || h2.atRisk;
    // One path for the whole year; a tie keeps the cohort exempt.
    const selected = !atRisk ? 'none' : raise <= reclassify ? 'raise' : 'reclassify';
    if (selected !== 'none') {
      exemptByHalf.H1 += selected === 'raise' ? h1.raise : h1.reclassify;
      exemptByHalf.H2 += selected === 'raise' ? h2.raise : h2.reclassify;
    }
    exemptCohorts.push({
      role: cohort.role,
      headcount: cohort.headcount,
      current_annual_salary: cohort.current_annual_salary,
      exempt_floor_h1_usd: exemptFloorUsd(floors.H1),
      exempt_floor_h2_usd: exemptFloorUsd(floors.H2),
      at_risk_h1: h1.atRisk,
      at_risk_h2: h2.atRisk,
      option_a_raise_cost_usd: raise,
      option_b_reclassify_cost_usd: reclassify,
      selected_option: selected,
      selected_cost_usd: selected === 'none' ? 0 : Math.min(raise, reclassify),
    });
  }

  const erosion = revenueErosion(input, t);
  const breakdown = (half: HalfKey): HalfYearBreakdown => {
    const wages = wageCosts(input, floors[half], jumps[half], t.compression_band_usd);
    const labor = wages.direct + wages.compression + exemptByHalf[half];
    const churn = erosion[half].uncompensated + erosion[half].foregone;
    const revenue = erosion[half].retro + churn;
    return {
      half,
      sb525_floor_usd: floors[half],
      exempt_floor_usd: exemptFloorUsd(floors[half]),
      direct_wage_cost_usd: wages.direct,
      compression_cost_usd: wages.compression,
      exempt_cost_usd: exemptByHalf[half],
      labor_shock_usd: labor,
      retroactive_bad_debt_usd: erosion[half].retro,
      churn_uncompensated_care_usd: erosion[half].uncompensated,
      churn_foregone_volume_usd: erosion[half].foregone,
      total_churn_erosion_usd: churn,
      revenue_erosion_usd: revenue,
      ebitda_hit_usd: labor + revenue,
    };
  };
  const h1 = breakdown('H1');
  const h2 = breakdown('H2');
  const year = (pick: (h: HalfYearBreakdown) => number): number => pick(h1) + pick(h2);

  const revenueUsd = input.annual_operating_revenue_usd;
  const marginPct = input.baseline_operating_margin_pct;
  const hit = year((h) => h.ebitda_hit_usd);
  const churnUncompensated = year((h) => h.churn_uncompensated_care_usd);
  const churnForegone = year((h) => h.churn_foregone_volume_usd);
  const dailyOperatingExpense = (revenueUsd * (1 - pct(marginPct))) / DAYS_PER_YEAR;

  return {
    facility_name: input.name,
    sb525_tier: input.sb525_tier,
    toggles: t,
    total_labor_shock_usd: year((h) => h.labor_shock_usd),
    direct_wage_cost_usd: year((h) => h.direct_wage_cost_usd),
    compression_cost_usd: year((h) => h.compression_cost_usd),
    exempt_reclass_min_cost_usd: sum(exemptCohorts.map((c) => c.selected_cost_usd)),
    exempt_headcount_at_risk: sum(exemptCohorts.filter((c) => c.selected_option !== 'none').map((c) => c.headcount)),
    total_revenue_erosion_usd: year((h) => h.revenue_erosion_usd),
    retroactive_bad_debt_usd: year((h) => h.retroactive_bad_debt_usd),
    churn_uncompensated_care_usd: churnUncompensated,
    churn_foregone_volume_usd: churnForegone,
    total_churn_erosion_usd: churnUncompensated + churnForegone,
    combined_ebitda_hit_usd: hit,
    baseline_margin_pct: marginPct,
    post_shock_margin_pct: marginPct - (hit / revenueUsd) * 100,
    margin_shift_bps: -(hit / revenueUsd) * 10000,
    days_cash_on_hand_burn: hit / dailyOperatingExpense,
    waiver_financially_eligible: eligible,
    h1,
    h2,
    exempt_cohorts: exemptCohorts,
    warnings,
    source_urls: sourceUrls(),
  };
}
