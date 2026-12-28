/// <reference types="node" />
/** Standalone CLI for the shock model. Bundled to skill/scripts/simulate.mjs. */
import { readFileSync } from 'node:fs';
import {
  getPresetInput,
  listPresets,
  simulateFacilityShock,
  type FacilityInput,
  type PolicyToggles,
  type PresetKey,
  type SimulationResult,
} from './model';

const USAGE = `Usage: simulate.mjs (--preset <name> | --input <file>) [options]

  --preset <name>          ${listPresets().join(' | ')}
  --input <file>           JSON file: a full facility, or overrides on top of --preset
                           (or of a "preset" key inside the file)
  --waiver                 Apply the SB 525 clinic waiver
  --no-transition-delay    Apply work-rule churn from January instead of July
  --format <json|markdown> Output format (default: json)
  --help                   Show this help
`;

interface Args {
  preset?: string;
  input?: string;
  format: 'json' | 'markdown';
  toggles: Partial<PolicyToggles>;
  help: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = { format: 'json', toggles: {}, help: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = (): string => {
      const next = argv[++i];
      if (next === undefined || next.startsWith('--')) throw new Error(`Flag ${flag} needs a value`);
      return next;
    };
    switch (flag) {
      case '--preset':
        args.preset = value();
        break;
      case '--input':
        args.input = value();
        break;
      case '--format': {
        const format = value();
        if (format !== 'json' && format !== 'markdown') throw new Error(`Invalid format "${format}"`);
        args.format = format;
        break;
      }
      case '--waiver':
        args.toggles.apply_clinic_waiver = true;
        break;
      case '--no-transition-delay':
        args.toggles.work_rules_transition_delay = false;
        break;
      case '--help':
        args.help = true;
        break;
      default:
        throw new Error(`Unknown flag "${flag}"`);
    }
  }
  return args;
}

function loadFacility({ preset, input }: Args): FacilityInput {
  let overrides: Record<string, unknown> = {};
  if (input !== undefined) {
    // Windows PowerShell writes a BOM by default, which JSON.parse rejects.
    const parsed: unknown = JSON.parse(readFileSync(input, 'utf8').replace(/^\uFEFF/, ''));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('--input file must contain a JSON object');
    }
    overrides = { ...parsed };
  }
  const base = preset ?? (overrides.preset as string | undefined);
  delete overrides.preset;
  if (base === undefined && input === undefined) throw new Error('Provide --preset or --input');
  const facility = base === undefined ? {} : getPresetInput(base as PresetKey);
  return { ...facility, ...overrides } as FacilityInput;
}

const usd = (value: number): string => `${value < 0 ? '-' : ''}$${Math.round(Math.abs(value)).toLocaleString('en-US')}`;

function toMarkdown(r: SimulationResult): string {
  const row = (label: string, a: number, b: number): string => `| ${label} | ${usd(a)} | ${usd(b)} | ${usd(a + b)} |`;
  const lines = [
    `# 2027 Budget Shock Brief: ${r.facility_name}`,
    '',
    `SB 525 tier: \`${r.sb525_tier}\` | Clinic waiver applied: ${r.toggles.apply_clinic_waiver ? 'yes' : 'no'} | Work-rule transition delay: ${r.toggles.work_rules_transition_delay ? 'yes' : 'no'}`,
    '',
    '## Executive KPIs',
    '',
    '| KPI | Value |',
    '| --- | --- |',
    `| Total labor shock | ${usd(r.total_labor_shock_usd)} |`,
    `| Total revenue erosion | ${usd(r.total_revenue_erosion_usd)} |`,
    `| Churn: uncompensated care (returning uninsured) | ${usd(r.churn_uncompensated_care_usd)} |`,
    `| Churn: foregone volume (never returns) | ${usd(r.churn_foregone_volume_usd)} |`,
    `| Total churn erosion | ${usd(r.total_churn_erosion_usd)} |`,
    `| Combined EBITDA hit | ${usd(r.combined_ebitda_hit_usd)} |`,
    `| Operating margin | ${r.baseline_margin_pct.toFixed(2)}% -> ${r.post_shock_margin_pct.toFixed(2)}% (${Math.round(r.margin_shift_bps)} bps) |`,
    `| Days cash on hand burn | ${r.days_cash_on_hand_burn.toFixed(1)} days |`,
    '',
    '## H1 vs H2 2027',
    '',
    '| Line item | H1 (Jan-Jun) | H2 (Jul-Dec) | Full year |',
    '| --- | --- | --- | --- |',
    `| SB 525 hourly floor | $${r.h1.sb525_floor_usd.toFixed(2)} | $${r.h2.sb525_floor_usd.toFixed(2)} | |`,
    `| Exempt salary floor | ${usd(r.h1.exempt_floor_usd)} | ${usd(r.h2.exempt_floor_usd)} | |`,
    row('Direct wage floor', r.h1.direct_wage_cost_usd, r.h2.direct_wage_cost_usd),
    row('Compression', r.h1.compression_cost_usd, r.h2.compression_cost_usd),
    row('Exempt salary cliff', r.h1.exempt_cost_usd, r.h2.exempt_cost_usd),
    row('Retroactive coverage bad debt', r.h1.retroactive_bad_debt_usd, r.h2.retroactive_bad_debt_usd),
    row('Churn uncompensated care', r.h1.churn_uncompensated_care_usd, r.h2.churn_uncompensated_care_usd),
    row('Churn foregone volume', r.h1.churn_foregone_volume_usd, r.h2.churn_foregone_volume_usd),
    row('Total churn erosion', r.h1.total_churn_erosion_usd, r.h2.total_churn_erosion_usd),
    row('**EBITDA hit**', r.h1.ebitda_hit_usd, r.h2.ebitda_hit_usd),
    '',
    'Total churn erosion is the sum of the two churn lines above it. Foregone volume is a short-run EBITDA impact: the revenue is lost while fixed costs remain.',
    '',
    '## Exempt salary cliff',
    '',
  ];

  if (r.exempt_headcount_at_risk === 0) {
    lines.push('No exempt cohort falls below the 2027 floor.');
  } else {
    lines.push(`**WARNING: ${r.exempt_headcount_at_risk} exempt staff fall below the 2027 salary floor.**`, '');
    for (const c of r.exempt_cohorts.filter((c) => c.selected_option !== 'none')) {
      lines.push(
        `- ${c.role} (${c.headcount} at ${usd(c.current_annual_salary)}): raise ${usd(c.option_a_raise_cost_usd)} vs reclassify ${usd(c.option_b_reclassify_cost_usd)}. Lower cost: **${c.selected_option}**.`,
      );
    }
  }

  lines.push(
    '',
    '## Clinic waiver',
    '',
    `Financial screen: **${r.waiver_financially_eligible ? 'PASSES' : 'DOES NOT PASS'}**. Applied in this run: ${r.toggles.apply_clinic_waiver ? 'yes' : 'no'}.`,
  );
  if (r.warnings.length > 0) lines.push('', '## Warnings', '', ...r.warnings.map((w) => `- ${w}`));
  lines.push('', '## Sources', '', ...r.source_urls.map((url) => `- ${url}`));
  lines.push('', '_Planning model, not legal or financial advice. Preset financials are illustrative._');
  return lines.join('\n');
}

try {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(USAGE);
  } else {
    const result = simulateFacilityShock(loadFacility(args), args.toggles);
    const output = args.format === 'markdown' ? toMarkdown(result) : JSON.stringify(result, null, 2);
    process.stdout.write(`${output}\n`);
  }
} catch (error) {
  process.stderr.write(`Error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exitCode = 1;
}
