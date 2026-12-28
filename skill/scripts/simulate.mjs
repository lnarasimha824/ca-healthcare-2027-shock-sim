// core/cli.ts
import { readFileSync } from "node:fs";

// data/ca_2027_rules.json
var ca_2027_rules_default = {
  schema_version: "1.0.0",
  audited_date: "2026-12-28",
  jurisdiction: "California",
  units: "Fields ending in _pct are percentage points (6.5 means 6.5%). Money is USD. Dates are ISO 8601.",
  disclaimer: "Planning model, not legal or financial advice. Preset financials are illustrative, not real facilities.",
  statewide_minimum_wage: {
    rate_2026: 16.9,
    rate_2027: 17.4,
    effective_date: "2027-01-01",
    exempt_multiplier: 2,
    annual_hours: 2080,
    exempt_annual_2026: 70304,
    exempt_annual_2027: 72384,
    source_url: "https://www.dir.ca.gov/dlse/faq_minimumwage.htm",
    release_url: "https://www.dir.ca.gov/DIRNews/2026/2026-66.html"
  },
  overtime: {
    premium_multiplier: 1.5,
    source_url: "https://www.dir.ca.gov/dlse/faq_overtime.htm"
  },
  sb525_healthcare_tiers: {
    exempt_multiplier: 1.5,
    exempt_rule: "max(1.5 * applicable_sb525_rate * 2080, 2.0 * statewide_min_wage * 2080)",
    source_url: "https://www.dir.ca.gov/dlse/Health-Care-Worker-Minimum-Wage-FAQ.htm",
    clinic_waiver_rules: {
      max_days_cash_on_hand: 45,
      days_cash_on_hand_comparison: "<",
      max_current_ratio: 1,
      current_ratio_comparison: "<=",
      requires_cpa_cashflow_attestation: true,
      delay_months_per_waiver: 12,
      final_waiver_cutoff: "2032-07-01",
      source_url: "https://www.dir.ca.gov/dlse/Health-Care-Worker-Minimum-Wage-Clinic-Waiver-FAQ.htm"
    },
    tiers: {
      large_system_or_large_county: {
        label: "Large Health System (10,000+ FTEs), Dialysis, or County over 5M Pop",
        rate_h1_2027: 25,
        rate_h2_2027: 25,
        next_step_date: "2028-01-01",
        next_step_note: "CPI inflation adjustment",
        waiver_eligible: false
      },
      medium_county_or_other: {
        label: "Medium County (250k-5M Pop) or Other Covered Facility",
        rate_h1_2027: 23,
        rate_h2_2027: 23,
        next_step_date: "2028-07-01",
        next_step_rate: 25,
        waiver_eligible: false
      },
      community_or_fqhc_clinic: {
        label: "Community Clinic, FQHC, Rural Health Clinic, or Associated Urgent Care",
        rate_h1_2027: 22,
        rate_h2_2027: 25,
        h2_effective_date: "2027-07-01",
        next_step_date: "2029-01-01",
        next_step_note: "CPI inflation adjustment",
        waiver_eligible: true,
        waived_rate_h2_2027: 22
      },
      safety_net_or_small_county: {
        label: "Safety-Net Hospital (High Medi-Cal/Medicare), Independent Rural, or County under 250k Pop",
        rate_h1_2027: 19.28,
        rate_h2_2027: 19.95,
        h2_effective_date: "2027-07-01",
        next_step_date: "2028-07-01",
        next_step_rate: 20.65,
        waiver_eligible: false
      }
    }
  },
  hr1_medi_cal_rules_2027: {
    retroactive_coverage: {
      effective_date: "2027-01-01",
      prior_months: 3,
      new_adult_magi_months: 1,
      all_other_groups_months: 2,
      authority: "ACWDL 26-07",
      source_url: "https://www.dhcs.ca.gov/wp-content/uploads/2026/04/ACWDL-26-07.pdf",
      statewide_savings_estimate: {
        published: "2026-07-01",
        total_funds_fy_2026_27: 346e5,
        total_funds_fy_2029_30_ongoing: 755e5,
        source_url: "https://www.dhcs.ca.gov/wp-content/uploads/2026/07/DHCS-FY-2026-27-Budget-Act-Highlights.pdf"
      }
    },
    six_month_renewals: {
      statutory_effective_date: "2027-01-01",
      first_cohort_renewal_month: "2027-03",
      first_six_month_renewal_due: "2027-09",
      jan_feb_2027_renewals: "Stay on 12 months; move to six-month renewals at their 2028 renewal",
      cure_period_days: 90,
      authority: "ACWDL 26-14",
      source_url: "https://www.dhcs.ca.gov/wp-content/uploads/2026/09/ACWDL-26-14.pdf",
      est_coverage_loss: {
        published: "2026-07-01",
        by_fy_2026_27: 0,
        by_fy_2029_30: 278600,
        source_url: "https://www.dhcs.ca.gov/wp-content/uploads/2026/07/DHCS-FY-2026-27-Budget-Act-Highlights.pdf"
      },
      superseded_est_coverage_loss: {
        note: "January 2026 DHCS estimate, replaced by the 2026-27 budget. Do not use in the model.",
        by_june_2027: 289e3,
        by_fy_2029_30: 4e5,
        source_url: "https://chcf.org/resource/medi-cal-h-r-1-era-resources-for-the-field"
      }
    },
    work_requirements: {
      effective_date: "2027-01-01",
      transition_disenrollment_floor_date: "2027-07-01",
      monthly_hours_threshold: 80,
      monthly_income_threshold_usd: 580,
      dhcs_est_subject_members: 48e5,
      dhcs_est_exempt_members: 22e5,
      authority: "ACWDL 26-29 (2026-12-16)",
      source_url: "https://www.dhcs.ca.gov/medi-cal/updates/work-rules/",
      guidance_url: "https://www.dhcs.ca.gov/wp-content/uploads/2026/12/ACWDL-2026-29.pdf",
      population_source_url: "https://www.chcf.org/resource/2026/06/05/hr1-work-requirement-affect-californians-medi-cal-policy-at-a-glance/",
      est_coverage_loss: {
        published: "2026-07-01",
        note: "Predates the hold on work-rule denials through 2027-06-30",
        by_fy_2026_27: 43e3,
        by_fy_2029_30: 11e5,
        source_url: "https://www.dhcs.ca.gov/wp-content/uploads/2026/07/DHCS-FY-2026-27-Budget-Act-Highlights.pdf"
      }
    },
    qualified_non_citizen_bridge: {
      federal_narrowing_date: "2026-10-01",
      ca_state_bridge_expiration: "2027-06-30",
      source_url: "https://www.dhcs.ca.gov/tracking-federal-impact-medi-cal-eligibility/"
    },
    state_overall_disenrollment_estimate: {
      published: "2026-07-01",
      by_fy_2026_27: 44e3,
      by_fy_2029_30: 13e5,
      source_url: "https://www.dhcs.ca.gov/wp-content/uploads/2026/07/DHCS-FY-2026-27-Budget-Act-Highlights.pdf"
    },
    lao_overall_disenrollment_estimate: {
      published: "2025-10-24",
      estimated_exits: 12e5,
      source_url: "https://lao.ca.gov/Publications/Report/5083",
      later_lao_estimate: {
        published: "2025-11-19",
        by_fy_2029_30: 16e5,
        source_url: "https://lao.ca.gov/Publications/Report/5092"
      }
    }
  },
  model_defaults: {
    note: "Modeling choices, not statutory values. Illustrative and user-adjustable.",
    compression_band_usd: 4,
    self_pay_recovery_rate_pct: 12,
    work_rule_gross_churn_pct: 12,
    six_month_renewal_gross_churn_pct: 8,
    six_month_renewal_2027_month_fraction: { numerator: 4, denominator: 12 },
    ex_parte_and_cure_recovery_pct: 45,
    uninsured_utilization_leakage_pct: 75,
    self_pay_collection_rate_pct: 12,
    work_rules_transition_delay: true,
    adjustable_ranges: {
      work_rule_gross_churn_pct: { min: 0, max: 35 },
      six_month_renewal_gross_churn_pct: { min: 0, max: 25 },
      ex_parte_and_cure_recovery_pct: { min: 0, max: 85 }
    }
  },
  default_presets: {
    medium_county_hospital: {
      name: "Medium-County Safety-Net Hospital (250k-5M Pop)",
      sb525_tier: "medium_county_or_other",
      annual_operating_revenue_usd: 285e6,
      baseline_operating_margin_pct: 1.2,
      days_cash_on_hand: 52,
      current_ratio: 1.15,
      medi_cal_revenue_share_pct: 48,
      magi_new_adult_share_of_medi_cal_pct: 34,
      retroactive_medi_cal_revenue_share_pct: 2.5,
      retroactive_share_note: "Illustrative provider-level assumption (user-adjustable); not a DHCS statutory constant",
      employer_payroll_burden_multiplier: 1.24,
      compression_pass_through_pct: 35,
      fte_bands: [
        { band: "Support / EVS / Dietary", fte_count: 210, current_hourly: 23 },
        { band: "CNA / Patient Access / Billing", fte_count: 280, current_hourly: 24.5 },
        { band: "MA / Tech / Phlebotomy", fte_count: 190, current_hourly: 27.5 }
      ],
      exempt_supervisors_at_risk: [
        { role: "Shift Leads / Clinic Coordinators", headcount: 26, current_annual_salary: 71800, projected_weekly_ot_hours: 4 }
      ]
    },
    ca_fqhc_clinic: {
      name: "California FQHC / Community Health Center",
      sb525_tier: "community_or_fqhc_clinic",
      annual_operating_revenue_usd: 62e6,
      baseline_operating_margin_pct: 1.8,
      days_cash_on_hand: 38,
      current_ratio: 0.96,
      medi_cal_revenue_share_pct: 64,
      magi_new_adult_share_of_medi_cal_pct: 41,
      retroactive_medi_cal_revenue_share_pct: 1.5,
      retroactive_share_note: "Illustrative provider-level assumption (user-adjustable); not a DHCS statutory constant",
      employer_payroll_burden_multiplier: 1.22,
      compression_pass_through_pct: 40,
      fte_bands: [
        { band: "Front Desk / Call Center / CHW", fte_count: 95, current_hourly: 22 },
        { band: "Medical Assistants / Dental Assistants", fte_count: 120, current_hourly: 23.75 },
        { band: "Lead MA / Care Navigators", fte_count: 48, current_hourly: 26.5 }
      ],
      exempt_supervisors_at_risk: [
        { role: "Site Supervisors / Practice Leads", headcount: 14, current_annual_salary: 73500, projected_weekly_ot_hours: 5 }
      ]
    },
    rural_safety_net_hospital: {
      name: "Rural Independent Safety-Net Hospital (Under 250k Pop)",
      sb525_tier: "safety_net_or_small_county",
      annual_operating_revenue_usd: 78e6,
      baseline_operating_margin_pct: -0.4,
      days_cash_on_hand: 29,
      current_ratio: 0.92,
      medi_cal_revenue_share_pct: 54,
      magi_new_adult_share_of_medi_cal_pct: 31,
      retroactive_medi_cal_revenue_share_pct: 3.5,
      retroactive_share_note: "Illustrative provider-level assumption (user-adjustable); not a DHCS statutory constant",
      employer_payroll_burden_multiplier: 1.21,
      compression_pass_through_pct: 30,
      fte_bands: [
        { band: "EVS / Dietary / Registration", fte_count: 75, current_hourly: 19.28 },
        { band: "CNA / Unit Clerks", fte_count: 90, current_hourly: 20.5 },
        { band: "ER Techs / Phlebotomy", fte_count: 45, current_hourly: 23 }
      ],
      exempt_supervisors_at_risk: [
        { role: "Dept Coordinators", headcount: 8, current_annual_salary: 70800, projected_weekly_ot_hours: 3 }
      ]
    }
  }
};

// core/model.ts
var HALVES = { H1: { startMonth: 1 }, H2: { startMonth: 7 } };
var MONTHS_PER_YEAR = 12;
var WEEKS_PER_HALF = 26;
var DAYS_PER_YEAR = 365;
var HALF = 0.5;
var WAGE = ca_2027_rules_default.statewide_minimum_wage;
var SB525 = ca_2027_rules_default.sb525_healthcare_tiers;
var HR1 = ca_2027_rules_default.hr1_medi_cal_rules_2027;
var DEFAULTS = ca_2027_rules_default.model_defaults;
var HOURS_PER_HALF = WAGE.annual_hours * HALF;
var pct = (points) => points / 100;
var sum = (values) => values.reduce((a, b) => a + b, 0);
function listPresets() {
  return Object.keys(ca_2027_rules_default.default_presets);
}
function getPresetInput(presetKey) {
  if (!listPresets().includes(presetKey)) {
    throw new Error(`Unknown preset "${presetKey}". Valid presets: ${listPresets().join(", ")}`);
  }
  return JSON.parse(JSON.stringify(ca_2027_rules_default.default_presets[presetKey]));
}
function getDefaultToggles() {
  return {
    apply_clinic_waiver: false,
    work_rules_transition_delay: DEFAULTS.work_rules_transition_delay,
    compression_band_usd: DEFAULTS.compression_band_usd,
    self_pay_recovery_rate_pct: DEFAULTS.self_pay_recovery_rate_pct,
    work_rule_gross_churn_pct: DEFAULTS.work_rule_gross_churn_pct,
    six_month_renewal_gross_churn_pct: DEFAULTS.six_month_renewal_gross_churn_pct,
    ex_parte_and_cure_recovery_pct: DEFAULTS.ex_parte_and_cure_recovery_pct,
    uninsured_utilization_leakage_pct: DEFAULTS.uninsured_utilization_leakage_pct,
    self_pay_collection_rate_pct: DEFAULTS.self_pay_collection_rate_pct
  };
}
function checkNumber(value, field, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    const range = max === Number.MAX_SAFE_INTEGER ? `>= ${min}` : `between ${min} and ${max}`;
    const bound = min === -Number.MAX_SAFE_INTEGER ? `<= ${max}` : range;
    throw new Error(`Invalid ${field}: expected a number ${bound}, got ${JSON.stringify(value)}`);
  }
}
function checkKeys(value, allowed, where) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Invalid ${where}: expected an object`);
  }
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) throw new Error(`Unknown field(s) in ${where}: ${unknown.join(", ")}`);
}
function validateInput(input) {
  checkKeys(
    input,
    [
      "name",
      "sb525_tier",
      "annual_operating_revenue_usd",
      "baseline_operating_margin_pct",
      "days_cash_on_hand",
      "current_ratio",
      "medi_cal_revenue_share_pct",
      "magi_new_adult_share_of_medi_cal_pct",
      "retroactive_medi_cal_revenue_share_pct",
      "retroactive_share_note",
      "employer_payroll_burden_multiplier",
      "compression_pass_through_pct",
      "fte_bands",
      "exempt_supervisors_at_risk"
    ],
    "facility input"
  );
  if (typeof input.name !== "string") throw new Error("Invalid name: expected a string");
  if (!Object.keys(SB525.tiers).includes(input.sb525_tier)) {
    throw new Error(`Invalid sb525_tier "${input.sb525_tier}". Valid tiers: ${Object.keys(SB525.tiers).join(", ")}`);
  }
  checkNumber(input.annual_operating_revenue_usd, "annual_operating_revenue_usd", 1);
  checkNumber(input.baseline_operating_margin_pct, "baseline_operating_margin_pct", -Number.MAX_SAFE_INTEGER, 99.9);
  checkNumber(input.days_cash_on_hand, "days_cash_on_hand");
  checkNumber(input.current_ratio, "current_ratio");
  checkNumber(input.medi_cal_revenue_share_pct, "medi_cal_revenue_share_pct", 0, 100);
  checkNumber(input.magi_new_adult_share_of_medi_cal_pct, "magi_new_adult_share_of_medi_cal_pct", 0, 100);
  checkNumber(input.retroactive_medi_cal_revenue_share_pct, "retroactive_medi_cal_revenue_share_pct", 0, 100);
  checkNumber(input.employer_payroll_burden_multiplier, "employer_payroll_burden_multiplier", 1);
  checkNumber(input.compression_pass_through_pct, "compression_pass_through_pct", 0, 100);
  if (!Array.isArray(input.fte_bands)) throw new Error("Invalid fte_bands: expected an array");
  if (!Array.isArray(input.exempt_supervisors_at_risk)) {
    throw new Error("Invalid exempt_supervisors_at_risk: expected an array");
  }
  input.fte_bands.forEach((band, i) => {
    checkKeys(band, ["band", "fte_count", "current_hourly"], `fte_bands[${i}]`);
    checkNumber(band.fte_count, `fte_bands[${i}].fte_count`);
    checkNumber(band.current_hourly, `fte_bands[${i}].current_hourly`);
  });
  input.exempt_supervisors_at_risk.forEach((cohort, i) => {
    const where = `exempt_supervisors_at_risk[${i}]`;
    checkKeys(cohort, ["role", "headcount", "current_annual_salary", "projected_weekly_ot_hours"], where);
    checkNumber(cohort.headcount, `${where}.headcount`);
    checkNumber(cohort.current_annual_salary, `${where}.current_annual_salary`);
    checkNumber(cohort.projected_weekly_ot_hours, `${where}.projected_weekly_ot_hours`);
  });
}
function validateToggles(toggles) {
  checkKeys(toggles, Object.keys(getDefaultToggles()), "toggles");
  for (const [field, value] of Object.entries(toggles)) {
    if (typeof value === "boolean") continue;
    const range = DEFAULTS.adjustable_ranges[field];
    const isPct = field.endsWith("_pct");
    checkNumber(value, field, range?.min ?? 0, range?.max ?? (isPct ? 100 : Number.MAX_SAFE_INTEGER));
  }
}
function tierFloor(tierKey, half, waiverApplied) {
  const tier = SB525.tiers[tierKey];
  if (half === "H1") return tier.rate_h1_2027;
  return waiverApplied && tier.waived_rate_h2_2027 !== void 0 ? tier.waived_rate_h2_2027 : tier.rate_h2_2027;
}
function exemptFloorUsd(applicableSb525Rate) {
  return Math.max(
    SB525.exempt_multiplier * applicableSb525Rate * WAGE.annual_hours,
    WAGE.exempt_multiplier * WAGE.rate_2027 * WAGE.annual_hours
  );
}
function isWaiverEligible(input) {
  const waiver = SB525.clinic_waiver_rules;
  return input.days_cash_on_hand < waiver.max_days_cash_on_hand && input.current_ratio <= waiver.max_current_ratio && SB525.tiers[input.sb525_tier].waiver_eligible;
}
function wageCosts(input, floor, floorJump, bandUsd) {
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
function exemptHalfCost(cohort, sb525Rate, burden) {
  const floor = exemptFloorUsd(sb525Rate);
  if (cohort.current_annual_salary >= floor) return { atRisk: false, raise: 0, reclassify: 0 };
  const loadedHeads = cohort.headcount * burden;
  const hourly = Math.max(cohort.current_annual_salary / WAGE.annual_hours, sb525Rate);
  const straightPay = hourly * HOURS_PER_HALF;
  const overtimePay = cohort.projected_weekly_ot_hours * WEEKS_PER_HALF * hourly * ca_2027_rules_default.overtime.premium_multiplier;
  return {
    atRisk: true,
    raise: (floor - cohort.current_annual_salary) * HALF * loadedHeads,
    reclassify: (straightPay + overtimePay - cohort.current_annual_salary * HALF) * loadedHeads
  };
}
function workRuleExposure(transitionDelay) {
  const work = HR1.work_requirements;
  const start = transitionDelay ? work.transition_disenrollment_floor_date : work.effective_date;
  const startMonth = Number(start.slice(5, 7));
  const exposure = (half) => HALVES[half].startMonth >= startMonth ? HALF : 0;
  return { H1: exposure("H1"), H2: exposure("H2") };
}
function revenueErosion(input, t) {
  const mediCalRev = input.annual_operating_revenue_usd * pct(input.medi_cal_revenue_share_pct);
  const magiShare = pct(input.magi_new_adult_share_of_medi_cal_pct);
  const retro = HR1.retroactive_coverage;
  const magiCut = (retro.prior_months - retro.new_adult_magi_months) / retro.prior_months;
  const otherCut = (retro.prior_months - retro.all_other_groups_months) / retro.prior_months;
  const retroAtRisk = mediCalRev * pct(input.retroactive_medi_cal_revenue_share_pct);
  const retroBadDebt = retroAtRisk * (magiShare * magiCut + (1 - magiShare) * otherCut) * (1 - pct(t.self_pay_recovery_rate_pct));
  const magiRev = mediCalRev * magiShare;
  const unrecovered = 1 - pct(t.ex_parte_and_cure_recovery_pct);
  const workNet = pct(t.work_rule_gross_churn_pct) * unrecovered;
  const renewalNet = pct(t.six_month_renewal_gross_churn_pct) * unrecovered;
  const exposure = workRuleExposure(t.work_rules_transition_delay);
  const workAnnualization = exposure.H1 + exposure.H2;
  const fraction = DEFAULTS.six_month_renewal_2027_month_fraction;
  if (fraction.numerator > MONTHS_PER_YEAR * HALF) throw new Error("Six-month renewal fraction must fit in H2");
  const renewalLost = magiRev * (1 - workNet * workAnnualization) * renewalNet * (fraction.numerator / fraction.denominator);
  const leakage = pct(t.uninsured_utilization_leakage_pct);
  const uncompensatedShare = leakage * (1 - pct(t.self_pay_collection_rate_pct));
  const foregoneShare = 1 - leakage;
  const lost = {
    H1: magiRev * workNet * exposure.H1,
    H2: magiRev * workNet * exposure.H2 + renewalLost
  };
  return {
    H1: {
      retro: retroBadDebt * HALF,
      uncompensated: lost.H1 * uncompensatedShare,
      foregone: lost.H1 * foregoneShare
    },
    H2: {
      retro: retroBadDebt * HALF,
      uncompensated: lost.H2 * uncompensatedShare,
      foregone: lost.H2 * foregoneShare
    }
  };
}
function sourceUrls() {
  return [
    .../* @__PURE__ */ new Set([
      WAGE.source_url,
      WAGE.release_url,
      ca_2027_rules_default.overtime.source_url,
      SB525.source_url,
      SB525.clinic_waiver_rules.source_url,
      HR1.retroactive_coverage.source_url,
      HR1.six_month_renewals.source_url,
      HR1.work_requirements.source_url,
      HR1.work_requirements.guidance_url
    ])
  ];
}
function simulateFacilityShock(input, toggles = {}) {
  const t = { ...getDefaultToggles(), ...toggles };
  validateInput(input);
  validateToggles(t);
  const eligible = isWaiverEligible(input);
  const warnings = [];
  if (t.apply_clinic_waiver && !SB525.tiers[input.sb525_tier].waiver_eligible) {
    warnings.push("Clinic waiver has no effect: this SB 525 tier is not waiver-eligible.");
  } else if (t.apply_clinic_waiver && !eligible) {
    warnings.push(
      "Waiver applied, but this facility fails the financial screen. Results assume DIR approval it is unlikely to get."
    );
  } else if (t.apply_clinic_waiver) {
    warnings.push(
      "Passing the financial screen is not approval. DIR also requires a CPA cash-flow attestation, and any parent company must meet the tests."
    );
  }
  const burden = input.employer_payroll_burden_multiplier;
  const floors = {
    H1: tierFloor(input.sb525_tier, "H1", t.apply_clinic_waiver),
    H2: tierFloor(input.sb525_tier, "H2", t.apply_clinic_waiver)
  };
  const jumps = { H1: 0, H2: Math.max(0, floors.H2 - floors.H1) };
  const exemptCohorts = [];
  const exemptByHalf = { H1: 0, H2: 0 };
  for (const cohort of input.exempt_supervisors_at_risk) {
    const h12 = exemptHalfCost(cohort, floors.H1, burden);
    const h22 = exemptHalfCost(cohort, floors.H2, burden);
    const raise = h12.raise + h22.raise;
    const reclassify = h12.reclassify + h22.reclassify;
    const atRisk = h12.atRisk || h22.atRisk;
    const selected = !atRisk ? "none" : raise <= reclassify ? "raise" : "reclassify";
    if (selected !== "none") {
      exemptByHalf.H1 += selected === "raise" ? h12.raise : h12.reclassify;
      exemptByHalf.H2 += selected === "raise" ? h22.raise : h22.reclassify;
    }
    exemptCohorts.push({
      role: cohort.role,
      headcount: cohort.headcount,
      current_annual_salary: cohort.current_annual_salary,
      exempt_floor_h1_usd: exemptFloorUsd(floors.H1),
      exempt_floor_h2_usd: exemptFloorUsd(floors.H2),
      at_risk_h1: h12.atRisk,
      at_risk_h2: h22.atRisk,
      option_a_raise_cost_usd: raise,
      option_b_reclassify_cost_usd: reclassify,
      selected_option: selected,
      selected_cost_usd: selected === "none" ? 0 : Math.min(raise, reclassify)
    });
  }
  const erosion = revenueErosion(input, t);
  const breakdown = (half) => {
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
      ebitda_hit_usd: labor + revenue
    };
  };
  const h1 = breakdown("H1");
  const h2 = breakdown("H2");
  const year = (pick) => pick(h1) + pick(h2);
  const revenueUsd = input.annual_operating_revenue_usd;
  const marginPct = input.baseline_operating_margin_pct;
  const hit = year((h) => h.ebitda_hit_usd);
  const churnUncompensated = year((h) => h.churn_uncompensated_care_usd);
  const churnForegone = year((h) => h.churn_foregone_volume_usd);
  const dailyOperatingExpense = revenueUsd * (1 - pct(marginPct)) / DAYS_PER_YEAR;
  return {
    facility_name: input.name,
    sb525_tier: input.sb525_tier,
    toggles: t,
    total_labor_shock_usd: year((h) => h.labor_shock_usd),
    direct_wage_cost_usd: year((h) => h.direct_wage_cost_usd),
    compression_cost_usd: year((h) => h.compression_cost_usd),
    exempt_reclass_min_cost_usd: sum(exemptCohorts.map((c) => c.selected_cost_usd)),
    exempt_headcount_at_risk: sum(exemptCohorts.filter((c) => c.selected_option !== "none").map((c) => c.headcount)),
    total_revenue_erosion_usd: year((h) => h.revenue_erosion_usd),
    retroactive_bad_debt_usd: year((h) => h.retroactive_bad_debt_usd),
    churn_uncompensated_care_usd: churnUncompensated,
    churn_foregone_volume_usd: churnForegone,
    total_churn_erosion_usd: churnUncompensated + churnForegone,
    combined_ebitda_hit_usd: hit,
    baseline_margin_pct: marginPct,
    post_shock_margin_pct: marginPct - hit / revenueUsd * 100,
    margin_shift_bps: -(hit / revenueUsd) * 1e4,
    days_cash_on_hand_burn: hit / dailyOperatingExpense,
    waiver_financially_eligible: eligible,
    h1,
    h2,
    exempt_cohorts: exemptCohorts,
    warnings,
    source_urls: sourceUrls()
  };
}

// core/cli.ts
var USAGE = `Usage: simulate.mjs (--preset <name> | --input <file>) [options]

  --preset <name>          ${listPresets().join(" | ")}
  --input <file>           JSON file: a full facility, or overrides on top of --preset
                           (or of a "preset" key inside the file)
  --waiver                 Apply the SB 525 clinic waiver
  --no-transition-delay    Apply work-rule churn from January instead of July
  --format <json|markdown> Output format (default: json)
  --help                   Show this help
`;
function parseArgs(argv) {
  const args = { format: "json", toggles: {}, help: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = () => {
      const next = argv[++i];
      if (next === void 0 || next.startsWith("--")) throw new Error(`Flag ${flag} needs a value`);
      return next;
    };
    switch (flag) {
      case "--preset":
        args.preset = value();
        break;
      case "--input":
        args.input = value();
        break;
      case "--format": {
        const format = value();
        if (format !== "json" && format !== "markdown") throw new Error(`Invalid format "${format}"`);
        args.format = format;
        break;
      }
      case "--waiver":
        args.toggles.apply_clinic_waiver = true;
        break;
      case "--no-transition-delay":
        args.toggles.work_rules_transition_delay = false;
        break;
      case "--help":
        args.help = true;
        break;
      default:
        throw new Error(`Unknown flag "${flag}"`);
    }
  }
  return args;
}
function loadFacility({ preset, input }) {
  let overrides = {};
  if (input !== void 0) {
    const parsed = JSON.parse(readFileSync(input, "utf8").replace(/^\uFEFF/, ""));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new Error("--input file must contain a JSON object");
    }
    overrides = { ...parsed };
  }
  const base = preset ?? overrides.preset;
  delete overrides.preset;
  if (base === void 0 && input === void 0) throw new Error("Provide --preset or --input");
  const facility = base === void 0 ? {} : getPresetInput(base);
  return { ...facility, ...overrides };
}
var usd = (value) => `${value < 0 ? "-" : ""}$${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
function toMarkdown(r) {
  const row = (label, a, b) => `| ${label} | ${usd(a)} | ${usd(b)} | ${usd(a + b)} |`;
  const lines = [
    `# 2027 Budget Shock Brief: ${r.facility_name}`,
    "",
    `SB 525 tier: \`${r.sb525_tier}\` | Clinic waiver applied: ${r.toggles.apply_clinic_waiver ? "yes" : "no"} | Work-rule transition delay: ${r.toggles.work_rules_transition_delay ? "yes" : "no"}`,
    "",
    "## Executive KPIs",
    "",
    "| KPI | Value |",
    "| --- | --- |",
    `| Total labor shock | ${usd(r.total_labor_shock_usd)} |`,
    `| Total revenue erosion | ${usd(r.total_revenue_erosion_usd)} |`,
    `| Churn: uncompensated care (returning uninsured) | ${usd(r.churn_uncompensated_care_usd)} |`,
    `| Churn: foregone volume (never returns) | ${usd(r.churn_foregone_volume_usd)} |`,
    `| Total churn erosion | ${usd(r.total_churn_erosion_usd)} |`,
    `| Combined EBITDA hit | ${usd(r.combined_ebitda_hit_usd)} |`,
    `| Operating margin | ${r.baseline_margin_pct.toFixed(2)}% -> ${r.post_shock_margin_pct.toFixed(2)}% (${Math.round(r.margin_shift_bps)} bps) |`,
    `| Days cash on hand burn | ${r.days_cash_on_hand_burn.toFixed(1)} days |`,
    "",
    "## H1 vs H2 2027",
    "",
    "| Line item | H1 (Jan-Jun) | H2 (Jul-Dec) | Full year |",
    "| --- | --- | --- | --- |",
    `| SB 525 hourly floor | $${r.h1.sb525_floor_usd.toFixed(2)} | $${r.h2.sb525_floor_usd.toFixed(2)} | |`,
    `| Exempt salary floor | ${usd(r.h1.exempt_floor_usd)} | ${usd(r.h2.exempt_floor_usd)} | |`,
    row("Direct wage floor", r.h1.direct_wage_cost_usd, r.h2.direct_wage_cost_usd),
    row("Compression", r.h1.compression_cost_usd, r.h2.compression_cost_usd),
    row("Exempt salary cliff", r.h1.exempt_cost_usd, r.h2.exempt_cost_usd),
    row("Retroactive coverage bad debt", r.h1.retroactive_bad_debt_usd, r.h2.retroactive_bad_debt_usd),
    row("Churn uncompensated care", r.h1.churn_uncompensated_care_usd, r.h2.churn_uncompensated_care_usd),
    row("Churn foregone volume", r.h1.churn_foregone_volume_usd, r.h2.churn_foregone_volume_usd),
    row("Total churn erosion", r.h1.total_churn_erosion_usd, r.h2.total_churn_erosion_usd),
    row("**EBITDA hit**", r.h1.ebitda_hit_usd, r.h2.ebitda_hit_usd),
    "",
    "Total churn erosion is the sum of the two churn lines above it. Foregone volume is a short-run EBITDA impact: the revenue is lost while fixed costs remain.",
    "",
    "## Exempt salary cliff",
    ""
  ];
  if (r.exempt_headcount_at_risk === 0) {
    lines.push("No exempt cohort falls below the 2027 floor.");
  } else {
    lines.push(`**WARNING: ${r.exempt_headcount_at_risk} exempt staff fall below the 2027 salary floor.**`, "");
    for (const c of r.exempt_cohorts.filter((c2) => c2.selected_option !== "none")) {
      lines.push(
        `- ${c.role} (${c.headcount} at ${usd(c.current_annual_salary)}): raise ${usd(c.option_a_raise_cost_usd)} vs reclassify ${usd(c.option_b_reclassify_cost_usd)}. Lower cost: **${c.selected_option}**.`
      );
    }
  }
  lines.push(
    "",
    "## Clinic waiver",
    "",
    `Financial screen: **${r.waiver_financially_eligible ? "PASSES" : "DOES NOT PASS"}**. Applied in this run: ${r.toggles.apply_clinic_waiver ? "yes" : "no"}.`
  );
  if (r.warnings.length > 0) lines.push("", "## Warnings", "", ...r.warnings.map((w) => `- ${w}`));
  lines.push("", "## Sources", "", ...r.source_urls.map((url) => `- ${url}`));
  lines.push("", "_Planning model, not legal or financial advice. Preset financials are illustrative._");
  return lines.join("\n");
}
try {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(USAGE);
  } else {
    const result = simulateFacilityShock(loadFacility(args), args.toggles);
    const output = args.format === "markdown" ? toMarkdown(result) : JSON.stringify(result, null, 2);
    process.stdout.write(`${output}
`);
  }
} catch (error) {
  process.stderr.write(`Error: ${error instanceof Error ? error.message : String(error)}

${USAGE}`);
  process.exitCode = 1;
}
