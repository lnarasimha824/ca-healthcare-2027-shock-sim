/** Styled two-tab Excel export. It formats figures from the core model and adds no calculations of its own beyond H1 + H2. */
import ExcelJS from 'exceljs';
import type { FacilityInput, SimulationResult } from '../../core/model';
import rules from '../../data/ca_2027_rules.json';
import { bps, days, pct, usd } from './format';
import { breakdownLines, erosionLabels, inputRows } from './report';
import { AGENCIES, agencyUrls } from './sourceUrls';

// Presentation thresholds for the risk colors, not statutory values.
const HEALTHY_MARGIN_PCT = 0.5;
const LOW_CASH_DAYS = 30;
const H2_SPIKE_RATIO = 1.5;

const FILLS = {
  red: { fill: 'FEE2E2', text: '991B1B' },
  amber: { fill: 'FEF3C7', text: '92400E' },
  green: { fill: 'DCFCE7', text: '166534' },
  slate: { fill: 'F1F5F9', text: '0F172A' },
} as const;
const INPUT_BLUE = '1D4ED8';
const MUTED = '64748B';
const INK = '0F172A';
const WHITE = 'FFFFFF';

type Risk = 'red' | 'amber' | 'green' | null;
const STATUS: Record<'red' | 'amber' | 'green', string> = { red: 'Critical', amber: 'Watch', green: 'Buffer' };

const USD = '$#,##0;-$#,##0';
const USD_CENTS = '$#,##0.00';
const PCT = '0.00%';
const PCT_1 = '0.0%';

const argb = (hex: string) => ({ argb: `FF${hex}` });
const solid = (hex: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: argb(hex) });
const thin: Partial<ExcelJS.Border> = { style: 'thin', color: argb('CBD5E1') };
const BORDER: Partial<ExcelJS.Borders> = { top: thin, left: thin, bottom: thin, right: thin };

interface Style {
  bold?: boolean;
  color?: string;
  fill?: string;
  size?: number;
  numFmt?: string;
  align?: 'left' | 'right' | 'center';
  border?: boolean;
}

function paint(cell: ExcelJS.Cell, style: Style = {}): void {
  cell.font = { name: 'Calibri', size: style.size ?? 11, bold: style.bold, color: argb(style.color ?? INK) };
  cell.alignment = { vertical: 'top', wrapText: true, horizontal: style.align };
  if (style.fill) cell.fill = solid(style.fill);
  if (style.numFmt) cell.numFmt = style.numFmt;
  if (style.border !== false) cell.border = BORDER;
}

/** Excel does not reliably auto-size wrapped or merged cells, so estimate the height. */
function fitHeight(row: ExcelJS.Row, cells: [text: string, widthChars: number][]): void {
  const lines = Math.max(
    1,
    ...cells.map(([text, width]) =>
      text.split('\n').reduce((total, part) => total + Math.max(1, Math.ceil(part.length / Math.max(1, width - 3))), 0),
    ),
  );
  row.height = lines * 15 + 3;
}

/** Appends rows to a sheet with fixed column widths. */
function writer(sheet: ExcelJS.Worksheet, widths: number[]) {
  widths.forEach((width, i) => (sheet.getColumn(i + 1).width = width));
  const span = (from: number, to: number) => widths.slice(from - 1, to).reduce((a, b) => a + b, 0);
  let next = 1;

  return {
    gap: () => void next++,
    /** `merge` lists [first, last] column pairs, 1-based. */
    row(values: ExcelJS.CellValue[], styles: (Style | undefined)[] = [], merge: [number, number][] = []): ExcelJS.Row {
      const row = sheet.getRow(next);
      values.forEach((value, i) => {
        const cell = row.getCell(i + 1);
        cell.value = value;
        paint(cell, styles[i]);
      });
      for (const [from, to] of merge) sheet.mergeCells(next, from, next, to);
      const texts: [string, number][] = [];
      values.forEach((value, i) => {
        const column = i + 1;
        const merged = merge.find(([from, to]) => column >= from && column <= to);
        if (merged && merged[0] !== column) return;
        if (typeof value === 'string') texts.push([value, merged ? span(merged[0], merged[1]) : widths[i]]);
      });
      fitHeight(row, texts);
      next++;
      return row;
    },
    section(title: string): void {
      this.gap();
      const row = this.row(
        widths.map((_, i) => (i === 0 ? title : null)),
        widths.map(() => ({ bold: true, color: WHITE, fill: INK, size: 12 })),
        [[1, widths.length]],
      );
      row.height = 22;
      row.eachCell((cell) => (cell.alignment = { ...cell.alignment, vertical: 'middle' }));
    },
    header(values: string[], merge: [number, number][] = []): void {
      this.row(values, values.map((_, i) => ({ bold: true, fill: 'E2E8F0', align: i === 0 ? 'left' : 'center' })), merge);
    },
  };
}

function landscape(sheet: ExcelJS.Worksheet): void {
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

const riskStyle = (risk: Risk, extra: Style = {}): Style =>
  risk ? { ...extra, fill: FILLS[risk].fill, color: FILLS[risk].text, bold: true } : extra;

const yesNo = (value: boolean): string => (value ? 'Yes' : 'No');

function summarySheet(book: ExcelJS.Workbook, input: FacilityInput, r: SimulationResult): void {
  const sheet = book.addWorksheet('Executive Summary & P&L');
  const out = writer(sheet, [50, 28, 22, 20, 30]);
  landscape(sheet);

  const banner = (text: string, style: Style) =>
    out.row([text, null, null, null, null], Array(5).fill({ border: false, color: WHITE, fill: INK, ...style }), [[1, 5]]);
  banner(`${r.facility_name} | CY2027 Budget Shock`, { bold: true, size: 16 }).height = 26;
  banner(
    `Clinic waiver applied: ${yesNo(r.toggles.apply_clinic_waiver)} | Work-rule transition delay: ${yesNo(r.toggles.work_rules_transition_delay)} | Planning model, not legal or financial advice`,
    {},
  );
  banner(
    `Verdict: 2027 EBITDA hit of ${usd(r.combined_ebitda_hit_usd)} moves operating margin from ${pct(r.baseline_margin_pct)} to ${pct(r.post_shock_margin_pct)} (${bps(r.margin_shift_bps)}) and burns ${days(r.days_cash_on_hand_burn)} of cash. Labor shock ${usd(r.total_labor_shock_usd)}; revenue erosion ${usd(r.total_revenue_erosion_usd)}.`,
    { bold: true },
  );
  sheet.views = [{ state: 'frozen', ySplit: 3 }];

  // KPI table. Every color is paired with a status word and a reason.
  out.section('Key performance indicators');
  out.header(['Metric', 'Value', 'Status', 'Why'], [[4, 5]]);
  const kpi = (label: string, value: number | string, numFmt: string | undefined, risk: Risk, why: string) =>
    out.row(
      [label, value, risk ? STATUS[risk] : '-', why, null],
      [riskStyle(risk), riskStyle(risk, { numFmt, align: 'right' }), riskStyle(risk, { align: 'center' }), {}, {}],
      [[4, 5]],
    );

  const baselineIncome = (input.annual_operating_revenue_usd * input.baseline_operating_margin_pct) / 100;
  const margin = r.post_shock_margin_pct;
  const marginRisk: Risk = margin < 0 ? 'red' : margin > HEALTHY_MARGIN_PCT ? 'green' : 'amber';
  const wipesOut = r.combined_ebitda_hit_usd > 0 && r.combined_ebitda_hit_usd >= baselineIncome;
  const remaining = input.days_cash_on_hand - r.days_cash_on_hand_burn;
  const spike = r.h2.ebitda_hit_usd > H2_SPIKE_RATIO * r.h1.ebitda_hit_usd;

  kpi('Combined 2027 EBITDA hit', r.combined_ebitda_hit_usd, USD, wipesOut ? 'red' : null,
    wipesOut ? `At or above baseline operating income of ${usd(baselineIncome)}` : `Below baseline operating income of ${usd(baselineIncome)}`);
  kpi('Baseline operating margin', r.baseline_margin_pct / 100, PCT, null, 'Starting point, from inputs');
  kpi('Post-shock operating margin', margin / 100, PCT, marginRisk,
    margin < 0 ? 'Operating at a loss' : margin > HEALTHY_MARGIN_PCT ? `Above ${HEALTHY_MARGIN_PCT}%` : `Between 0% and ${HEALTHY_MARGIN_PCT}%`);
  kpi('Margin shift (basis points)', r.margin_shift_bps, '#,##0;-#,##0', null, '100 basis points = 1 percentage point');
  kpi('Days cash on hand burned', r.days_cash_on_hand_burn, '0.0 "days"', null, 'EBITDA hit divided by daily operating expense');
  kpi('Remaining days cash on hand', remaining, '0.0 "days"', remaining < LOW_CASH_DAYS ? 'red' : null,
    remaining < LOW_CASH_DAYS ? `Below ${LOW_CASH_DAYS} days` : `At or above ${LOW_CASH_DAYS} days`);
  kpi('Total labor shock', r.total_labor_shock_usd, USD, r.total_labor_shock_usd === 0 ? 'green' : null,
    r.total_labor_shock_usd === 0 ? 'No added wage cost in this scenario' : 'Wage floors, compression and exempt salaries');
  kpi('Total revenue erosion', r.total_revenue_erosion_usd, USD, null, 'Medi-Cal retroactive coverage and disenrollment');
  kpi('H2 EBITDA hit', r.h2.ebitda_hit_usd, USD, spike ? 'amber' : null,
    spike ? `More than ${H2_SPIKE_RATIO}x the H1 hit of ${usd(r.h1.ebitda_hit_usd)}` : `H1 hit is ${usd(r.h1.ebitda_hit_usd)}`);
  kpi('Exempt headcount at risk', r.exempt_headcount_at_risk, '#,##0', r.exempt_headcount_at_risk > 0 ? 'amber' : null,
    r.exempt_headcount_at_risk > 0 ? 'Raise or reclassify before the threshold applies' : 'No supervisors below the threshold');

  // P&L
  out.section('H1 vs H2 2027 cost and revenue impact (positive = reduces EBITDA)');
  out.header(['Line item', 'H1 (Jan-Jun)', 'H2 (Jul-Dec)', 'Full year']);
  const subtotals = new Set(['labor_shock_usd', 'revenue_erosion_usd', 'ebitda_hit_usd']);
  for (const { label, field } of breakdownLines(r)) {
    const style: Style = subtotals.has(field) ? { bold: true, fill: FILLS.slate.fill } : {};
    out.row(
      [label, r.h1[field], r.h2[field], r.h1[field] + r.h2[field]],
      [style, { ...style, numFmt: USD }, { ...style, numFmt: USD }, { ...style, numFmt: USD }],
    );
  }
  const notApplicable: Style = { color: MUTED, align: 'right' };
  out.row(
    ['SB 525 hourly floor', r.h1.sb525_floor_usd, r.h2.sb525_floor_usd, 'n/a'],
    [{}, { numFmt: USD_CENTS }, { numFmt: USD_CENTS }, notApplicable],
  );
  out.row(
    ['Exempt salary floor', r.h1.exempt_floor_usd, r.h2.exempt_floor_usd, 'n/a'],
    [{}, { numFmt: USD }, { numFmt: USD }, notApplicable],
  );

  out.section('Exempt salary cliff: raise vs. reclassify (full-year cost)');
  const atRisk = r.exempt_cohorts.filter((c) => c.selected_option !== 'none');
  if (atRisk.length === 0) {
    out.row(['No supervisor cohort is below the exempt floor.'], [riskStyle('green')], [[1, 5]]);
  } else {
    out.header(['Cohort', 'Raise to stay exempt', 'Reclassify + overtime', 'Lower cost', 'Decision']);
    for (const c of atRisk) {
      out.row(
        [
          `${c.role} (${c.headcount} at ${usd(c.current_annual_salary)})`,
          c.option_a_raise_cost_usd,
          c.option_b_reclassify_cost_usd,
          c.selected_cost_usd,
          c.selected_option === 'raise' ? 'Raise salaries' : 'Reclassify to hourly',
        ],
        [{}, { numFmt: USD }, { numFmt: USD }, { numFmt: USD, bold: true }, riskStyle('amber')],
      );
    }
  }

  out.section('DIR clinic waiver');
  const eligible = r.waiver_financially_eligible;
  const applied = r.toggles.apply_clinic_waiver;
  const tierAllows = rules.sb525_healthcare_tiers.tiers[input.sb525_tier].waiver_eligible;
  out.row(['Financial screen', eligible ? 'Passes' : 'Does not pass'], [{}, riskStyle(eligible ? 'green' : null)]);
  out.row(['Waiver applied in this scenario', yesNo(applied)], [{}, riskStyle(applied && tierAllows ? (eligible ? 'green' : 'amber') : null)]);
  const notes = r.warnings.length > 0 ? r.warnings : ['Passing the screen is not DIR approval.'];
  for (const note of notes) out.row([note], [riskStyle(r.warnings.length > 0 ? 'amber' : null)], [[1, 5]]);

  // Inputs
  out.section('Inputs and assumptions (blue = scenario input)');
  out.header(['Input', 'Value']);
  const blue = (label: string, value: string | number, numFmt?: string) =>
    out.row([label, value], [{}, { color: INPUT_BLUE, numFmt, align: 'right' }]);
  // Percentage points become true Excel decimals, so the label needs no "(%)".
  const percent = (label: string, points: number, numFmt = PCT_1) => blue(label, points / 100, numFmt);
  const formats: Record<string, string> = {
    'Days cash on hand': '#,##0',
    'Current ratio': '0.00',
    'Payroll burden multiplier': '0.00',
  };
  for (const [label, value] of inputRows(input)) {
    if (label.endsWith(' (%)') && typeof value === 'number') {
      percent(label.slice(0, -4), value, label.startsWith('Baseline operating margin') ? PCT : PCT_1);
    } else {
      blue(label, value, label.includes('(USD)') ? USD : formats[label]);
    }
  }
  blue('Clinic waiver applied', yesNo(applied));
  blue('Work-rule transition delay', yesNo(r.toggles.work_rules_transition_delay));
  const t = r.toggles;
  percent('Work-rule gross churn', t.work_rule_gross_churn_pct);
  percent('Six-month renewal gross churn', t.six_month_renewal_gross_churn_pct);
  percent('Ex parte and cure recovery', t.ex_parte_and_cure_recovery_pct);
  percent('Uninsured utilization leakage', t.uninsured_utilization_leakage_pct);
  percent('Self-pay collection rate', t.self_pay_collection_rate_pct);
  percent('Retroactive self-pay recovery', t.self_pay_recovery_rate_pct);
  blue('Compression band above floor (USD per hour)', t.compression_band_usd, USD_CENTS);
  if (input.fte_bands.length > 0) {
    out.header(['Wage band', 'FTE', 'Current hourly']);
    for (const b of input.fte_bands) {
      out.row([b.band, b.fte_count, b.current_hourly], [{}, { color: INPUT_BLUE }, { color: INPUT_BLUE, numFmt: USD_CENTS }]);
    }
  }
  if (input.exempt_supervisors_at_risk.length > 0) {
    out.header(['Supervisor cohort', 'Headcount', 'Annual salary', 'Weekly OT hours']);
    for (const c of input.exempt_supervisors_at_risk) {
      out.row(
        [c.role, c.headcount, c.current_annual_salary, c.projected_weekly_ot_hours],
        [{}, { color: INPUT_BLUE }, { color: INPUT_BLUE, numFmt: USD }, { color: INPUT_BLUE }],
      );
    }
  }
}

function definitions(r: SimulationResult): [string, string][] {
  const wage = rules.statewide_minimum_wage;
  const sb = rules.sb525_healthcare_tiers;
  const waiver = sb.clinic_waiver_rules;
  const hr1 = rules.hr1_medi_cal_rules_2027;
  const retro = hr1.retroactive_coverage;
  const renewal = rules.model_defaults.six_month_renewal_2027_month_fraction;
  const label = erosionLabels(r);
  const months = (n: number) => `${n} month${n === 1 ? '' : 's'}`;
  return [
    ['EBITDA hit', 'Money taken out of 2027 operating earnings: labor shock plus revenue erosion.'],
    ['Operating margin', 'Operating income as a share of operating revenue, before and after the shock.'],
    ['Days cash on hand', 'How many days of operating expense the cash covers. "Burned" is the EBITDA hit expressed in those days.'],
    ['H1 / H2', 'H1 is January to June 2027; H2 is July to December. The split captures the July 1 wage step.'],
    ['SB 525 wage tiers', `California's health care minimum wage. Hourly floor by tier, H1 then H2:\n${Object.values(sb.tiers)
      .map((t) => `${t.label}: ${usd2(t.rate_h1_2027)} then ${usd2(t.rate_h2_2027)}`)
      .join('\n')}`],
    ['Direct wage floor', 'Cost of raising every worker below the new floor up to it, including payroll taxes and benefits.'],
    ['Compression', `Raises for workers just above a floor (within ${usd2(r.toggles.compression_band_usd)}) to keep pay differences. It only applies when a floor rises during 2027.`],
    ['DIR dual exempt salary floor', `A salaried supervisor stays exempt from overtime only if paid at least the higher of ${sb.exempt_multiplier}x the health care wage or ${wage.exempt_multiplier}x the state minimum wage (${usd2(wage.rate_2027)}), times ${wage.annual_hours} hours.`],
    ['Exempt salary cliff', 'For supervisors below that floor, the model prices raising salaries and reclassifying to hourly with overtime, then picks the cheaper path.'],
    [label.retro, `Care that Medi-Cal used to pay for retroactively. From ${retro.effective_date}, the look-back shrinks from ${months(retro.prior_months)} to ${months(retro.new_adult_magi_months)} for new adult (MAGI) members and ${months(retro.all_other_groups_months)} for everyone else.`],
    [label.uncompensated, 'Patients who lose Medi-Cal but still come for care, mostly without paying.'],
    [label.foregone, 'Patients who lose Medi-Cal and do not come back. It hits EBITDA in the short run because fixed costs stay.'],
    ['Work requirements', `Members can lose coverage for not meeting work rules (effective ${hr1.work_requirements.effective_date}). With the transition delay on, losses start ${hr1.work_requirements.transition_disenrollment_floor_date}.`],
    ['Six-month renewal timing', `Renewals move from yearly to every six months. The first six-month renewals are due ${hr1.six_month_renewals.first_six_month_renewal_due} (September 2027), so only ${renewal.numerator} of ${renewal.denominator} months affect 2027.`],
    ['DIR clinic waiver screen', `A clinic may ask DIR to delay the wage step if days cash on hand is ${waiver.days_cash_on_hand_comparison} ${waiver.max_days_cash_on_hand} and current ratio is ${waiver.current_ratio_comparison} ${waiver.max_current_ratio.toFixed(1)}. It is a screen, not approval: DIR also requires a CPA cash-flow attestation, and any parent company must pass too.`],
  ];
}

const usd2 = (value: number): string => `$${value.toFixed(2)}`;

function legendSheet(book: ExcelJS.Workbook, r: SimulationResult): void {
  const sheet = book.addWorksheet('Color Legend & Definitions');
  const out = writer(sheet, [34, 62, 62]);
  landscape(sheet);

  out.row(['How to read this workbook'], [{ bold: true, size: 16, border: false }], [[1, 3]]).height = 24;
  out.row(
    ['Start with the verdict and the colored KPIs on the first tab, then check the H1 vs H2 table. Figures are fixed values from the web simulator: editing a cell does not recalculate. To change the scenario, change it in the simulator and download again.'],
    [{ border: false }],
    [[1, 3]],
  );

  out.section('Color legend');
  out.header(['Color', 'What it means', 'Executive action']);
  const swatch = (label: string, style: Style, meaning: string, action: string) =>
    out.row([label, meaning, action], [{ ...style, align: 'center' }]);
  swatch('Red: Critical Risk', { fill: FILLS.red.fill, color: FILLS.red.text, bold: true },
    `Post-shock margin below 0%, EBITDA hit at or above baseline operating income, or remaining days cash below ${LOW_CASH_DAYS}.`,
    'Escalate now: build a mitigation plan and a cash forecast, and brief the board.');
  swatch('Amber: Action / Watch', { fill: FILLS.amber.fill, color: FILLS.amber.text, bold: true },
    `Post-shock margin from 0% to ${HEALTHY_MARGIN_PCT}%, supervisors below the exempt floor, H2 hit over ${H2_SPIKE_RATIO}x H1, or a waiver warning.`,
    'Assign an owner and a date: decide raise or reclassify, and phase budgets by half.');
  swatch('Green: Buffer / Relief', { fill: FILLS.green.fill, color: FILLS.green.text, bold: true },
    `Post-shock margin above ${HEALTHY_MARGIN_PCT}%, no labor shock, or the clinic waiver screen passed / applied.`,
    'Keep monitoring. Confirm any waiver with DIR before budgeting on it.');
  swatch('Blue text: Scenario Input', { color: INPUT_BLUE, bold: true },
    'A scenario input or assumption, adjustable in the simulator or its rules file, as opposed to a calculated result.',
    'Replace preset figures with your own before relying on results.');
  swatch('Slate fill: Calculated Subtotal', { fill: FILLS.slate.fill, bold: true },
    'A subtotal or total of the lines above it.', 'Use these lines in budget summaries.');

  out.section('Definitions and methodology');
  out.header(['Term', 'Plain English'], [[2, 3]]);
  for (const [term, text] of definitions(r)) out.row([term, text, null], [{ bold: true }], [[2, 3]]);

  out.section(`Primary sources (rules audited ${rules.audited_date})`);
  out.header(['Agency', 'URL'], [[2, 3]]);
  for (const { name, host } of AGENCIES) {
    for (const url of agencyUrls(host)) {
      out.row([name, { text: url, hyperlink: url }, null], [{}, { color: INPUT_BLUE }], [[2, 3]]).height = 18;
    }
  }
}

export function buildWorkbook(input: FacilityInput, r: SimulationResult): ExcelJS.Workbook {
  const book = new ExcelJS.Workbook();
  summarySheet(book, input, r);
  legendSheet(book, r);
  return book;
}

export async function downloadWorkbook(input: FacilityInput, r: SimulationResult, filename: string): Promise<void> {
  const data = await buildWorkbook(input, r).xlsx.writeBuffer();
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
