/** Export builders. They only format figures returned by the core model. */
import type { FacilityInput, HalfYearBreakdown, SimulationResult } from '../../core/model';
import rules from '../../data/ca_2027_rules.json';
import { bps, days, pct, usd } from './format';

type HalfField = Exclude<keyof HalfYearBreakdown, 'half'>;

export interface Line {
  label: string;
  field: HalfField;
}

export function erosionLabels(r: SimulationResult) {
  const leakage = r.toggles.uninsured_utilization_leakage_pct;
  const uncompensated = (leakage * (100 - r.toggles.self_pay_collection_rate_pct)) / 100;
  return {
    retro: 'Retroactive bad debt',
    uncompensated: `Uncompensated care (${uncompensated.toFixed(0)}% of lost churn revenue)`,
    foregone: `Foregone volume (${(100 - leakage).toFixed(0)}% of lost churn revenue)`,
  };
}

export function breakdownLines(r: SimulationResult): Line[] {
  const label = erosionLabels(r);
  return [
    { label: 'Direct wage floor', field: 'direct_wage_cost_usd' },
    { label: 'Compression', field: 'compression_cost_usd' },
    { label: 'Exempt salary cliff', field: 'exempt_cost_usd' },
    { label: 'Labor shock', field: 'labor_shock_usd' },
    { label: label.retro, field: 'retroactive_bad_debt_usd' },
    { label: label.uncompensated, field: 'churn_uncompensated_care_usd' },
    { label: label.foregone, field: 'churn_foregone_volume_usd' },
    { label: 'Revenue erosion', field: 'revenue_erosion_usd' },
    { label: 'EBITDA hit', field: 'ebitda_hit_usd' },
  ];
}

const yesNo = (value: boolean): string => (value ? 'yes' : 'no');

export function inputRows(input: FacilityInput): [string, string | number][] {
  return [
    ['SB 525 tier', input.sb525_tier],
    ['Annual operating revenue (USD)', input.annual_operating_revenue_usd],
    ['Baseline operating margin (%)', input.baseline_operating_margin_pct],
    ['Days cash on hand', input.days_cash_on_hand],
    ['Current ratio', input.current_ratio],
    ['Medi-Cal revenue share (%)', input.medi_cal_revenue_share_pct],
    ['MAGI new adult share of Medi-Cal (%)', input.magi_new_adult_share_of_medi_cal_pct],
    ['Retroactive Medi-Cal revenue share (%)', input.retroactive_medi_cal_revenue_share_pct],
    ['Payroll burden multiplier', input.employer_payroll_burden_multiplier],
    ['Compression pass-through (%)', input.compression_pass_through_pct],
  ];
}

export function toCsv(input: FacilityInput, r: SimulationResult): string {
  const cell = (value: string | number): string => {
    let text = String(value);
    // Keep a typed facility name from being run as a spreadsheet formula.
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const cents = (value: number): number => Math.round(value * 100) / 100;
  const rows: (string | number)[][] = [
    ['Facility', r.facility_name],
    ['Clinic waiver applied', yesNo(r.toggles.apply_clinic_waiver)],
    ['Work-rule transition delay', yesNo(r.toggles.work_rules_transition_delay)],
    [],
    ['Input', 'Value'],
    ...inputRows(input),
    [],
    ['KPI', 'Value'],
    ['Total labor shock (USD)', cents(r.total_labor_shock_usd)],
    ['Total revenue erosion (USD)', cents(r.total_revenue_erosion_usd)],
    ['Total churn erosion (USD)', cents(r.total_churn_erosion_usd)],
    ['Combined EBITDA hit (USD)', cents(r.combined_ebitda_hit_usd)],
    ['Baseline margin (%)', r.baseline_margin_pct],
    ['Post-shock margin (%)', cents(r.post_shock_margin_pct)],
    ['Margin shift (bps)', cents(r.margin_shift_bps)],
    ['Days cash burn', cents(r.days_cash_on_hand_burn)],
    ['Exempt headcount at risk', r.exempt_headcount_at_risk],
    ['Waiver financial screen passed', yesNo(r.waiver_financially_eligible)],
    [],
    ['Line item (USD)', 'H1 2027', 'H2 2027', 'Full year'],
    ...breakdownLines(r).map(({ label, field }) => [
      label,
      cents(r.h1[field]),
      cents(r.h2[field]),
      cents(r.h1[field] + r.h2[field]),
    ]),
    ['SB 525 hourly floor', r.h1.sb525_floor_usd, r.h2.sb525_floor_usd],
    ['Exempt salary floor', r.h1.exempt_floor_usd, r.h2.exempt_floor_usd],
  ];
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

export function toMarkdown(input: FacilityInput, r: SimulationResult): string {
  const table = (head: string[], rows: (string | number)[][]): string[] =>
    [head, head.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`);
  const atRisk = r.exempt_cohorts.filter((c) => c.selected_option !== 'none');
  return [
    `# CFO Variance Brief: ${r.facility_name}, CY2027`,
    '',
    '## Executive verdict',
    '',
    `Combined 2027 EBITDA hit of **${usd(r.combined_ebitda_hit_usd)}**. Operating margin moves from ${pct(r.baseline_margin_pct)} to ${pct(r.post_shock_margin_pct)} (${bps(r.margin_shift_bps)}), burning ${days(r.days_cash_on_hand_burn)} of cash. Labor shock is ${usd(r.total_labor_shock_usd)}; revenue erosion is ${usd(r.total_revenue_erosion_usd)}.`,
    '',
    '## H1 vs H2',
    '',
    ...table(
      ['Line item', 'H1 (Jan-Jun)', 'H2 (Jul-Dec)', 'Full year'],
      [
        ['SB 525 hourly floor', `$${r.h1.sb525_floor_usd.toFixed(2)}`, `$${r.h2.sb525_floor_usd.toFixed(2)}`, 'n/a'],
        ['Exempt salary floor', usd(r.h1.exempt_floor_usd), usd(r.h2.exempt_floor_usd), 'n/a'],
        ...breakdownLines(r).map(({ label, field }) => [
          label,
          usd(r.h1[field]),
          usd(r.h2[field]),
          usd(r.h1[field] + r.h2[field]),
        ]),
      ],
    ),
    '',
    '## Exempt salary cliff',
    '',
    ...(atRisk.length === 0
      ? ['No cohort is below the exempt floor.']
      : atRisk.map(
          (c) =>
            `- ${c.role} (${c.headcount} at ${usd(c.current_annual_salary)}): raise ${usd(c.option_a_raise_cost_usd)} vs reclassify ${usd(c.option_b_reclassify_cost_usd)}. Lower cost: **${c.selected_option}**.`,
        )),
    '',
    '## Clinic waiver',
    '',
    `Financial screen: **${r.waiver_financially_eligible ? 'passes' : 'does not pass'}**. Applied: ${yesNo(r.toggles.apply_clinic_waiver)}. Passing the screen is not DIR approval.`,
    '',
    '## Inputs and assumptions',
    '',
    ...table(['Input', 'Value'], inputRows(input)),
    '',
    `- Work-rule transition delay: ${yesNo(r.toggles.work_rules_transition_delay)}`,
    `- Work-rule gross churn ${r.toggles.work_rule_gross_churn_pct}%, six-month renewal gross churn ${r.toggles.six_month_renewal_gross_churn_pct}%, ex parte and cure recovery ${r.toggles.ex_parte_and_cure_recovery_pct}%`,
    `- Uninsured leakage ${r.toggles.uninsured_utilization_leakage_pct}%, self-pay collection ${r.toggles.self_pay_collection_rate_pct}%, retro self-pay recovery ${r.toggles.self_pay_recovery_rate_pct}%`,
    ...(r.warnings.length > 0 ? ['', '## Warnings', '', ...r.warnings.map((w) => `- ${w}`)] : []),
    '',
    '## Sources',
    '',
    `Rules audited ${rules.audited_date}.`,
    '',
    ...r.source_urls.map((url) => `- ${url}`),
    '',
    '_Planning model, not legal or financial advice. Preset financials are illustrative._',
  ].join('\n');
}

export function download(filename: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
