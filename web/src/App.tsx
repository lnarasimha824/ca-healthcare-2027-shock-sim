import { useMemo, useState, type ReactNode } from 'react';
import {
  getDefaultToggles,
  getPresetInput,
  simulateFacilityShock,
  type FacilityInput,
  type PresetKey,
  type SimulationResult,
} from '../../core/model';
import { HalfYears, Waterfall } from './Charts';
import Controls from './Controls';
import { bps, days, pct, usd, usdShort } from './format';
import { breakdownLines, download, toCsv, toMarkdown } from './report';
import Sources from './Sources';

const REPO = 'https://github.com/lnarasimha824/ca-healthcare-2027-shock-sim';
const PRESETS: { key: PresetKey; label: string }[] = [
  { key: 'medium_county_hospital', label: 'Medium-County Hospital' },
  { key: 'ca_fqhc_clinic', label: 'CA FQHC Clinic' },
  { key: 'rural_safety_net_hospital', label: 'Rural Safety-Net Hospital' },
];

export default function App() {
  const [preset, setPreset] = useState<PresetKey>('medium_county_hospital');
  const [input, setInput] = useState<FacilityInput>(() => getPresetInput('medium_county_hospital'));
  const [toggles, setToggles] = useState(getDefaultToggles);
  const [showControls, setShowControls] = useState(false);
  const result = useMemo(() => simulateFacilityShock(input, toggles), [input, toggles]);

  const choosePreset = (key: PresetKey) => {
    setPreset(key);
    setInput(getPresetInput(key));
    setToggles(getDefaultToggles());
  };
  const edited = JSON.stringify(input) !== JSON.stringify(getPresetInput(preset));
  const slug = preset.replace(/_/g, '-');

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-slate-900 pb-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">2027 CA Healthcare Budget Shock Simulator</h1>
          <p className="text-sm text-slate-600">SB 525 wage cliffs, the exempt salary threshold and H.R. 1 Medi-Cal erosion, split H1 / H2.</p>
        </div>
        <nav className="flex flex-wrap gap-4 text-sm text-slate-600">
          <a href={REPO} className="underline underline-offset-2 hover:text-slate-900">GitHub</a>
          <a href={`${REPO}/blob/main/skill/SKILL.md`} className="underline underline-offset-2 hover:text-slate-900">skill/SKILL.md</a>
          <Sources />
        </nav>
      </header>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Facility preset" className="flex flex-wrap gap-2">
          {PRESETS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={preset === key}
              onClick={() => choosePreset(key)}
              className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:border-slate-500 aria-pressed:border-slate-900 aria-pressed:bg-slate-900 aria-pressed:text-white"
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportButton onClick={() => download(`ca-2027-shock-${slug}.csv`, `\uFEFF${toCsv(input, result)}`, 'text/csv')}>
            Download CSV
          </ExportButton>
          <ExportButton onClick={() => download(`ca-2027-cfo-brief-${slug}.md`, toMarkdown(input, result), 'text/markdown')}>
            Download Markdown CFO Brief
          </ExportButton>
          <ExcelButton input={input} result={result} filename={`ca-2027-shock-${slug}.xlsx`} />
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {input.name}{edited ? ' (edited from preset)' : ''}. Illustrative financials, not a real facility. Planning model, not legal or financial advice.
      </p>

      <div className="mt-3 grid items-start gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="rounded-lg border border-slate-200 bg-white p-4">
          <button
            type="button"
            className="flex w-full justify-between text-sm font-semibold lg:hidden"
            aria-expanded={showControls}
            onClick={() => setShowControls((v) => !v)}
          >
            Adjust policy and facility <span aria-hidden>{showControls ? '−' : '+'}</span>
          </button>
          <div className={`${showControls ? 'mt-4 block' : 'hidden'} lg:mt-0 lg:block`}>
            <Controls input={input} toggles={toggles} result={result} onInput={setInput} onToggles={setToggles} />
          </div>
        </aside>

        <main className="min-w-0 space-y-4">
          <Kpis input={input} result={result} />
          {result.warnings.map((warning) => (
            <p key={warning} className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">⚠ {warning}</p>
          ))}
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Labor shock vs. revenue erosion"><Waterfall result={result} /></Card>
            <Card title="H1 vs. H2 2027">
              <HalfYears result={result} />
              <p className="mt-1 text-xs text-slate-500">
                SB 525 floor ${result.h1.sb525_floor_usd.toFixed(2)} → ${result.h2.sb525_floor_usd.toFixed(2)} on July 1.
              </p>
            </Card>
          </div>
          <ExemptCliff result={result} />
          <Card title="Scenario table">
            <Table
              head={['Line item', 'H1', 'H2', 'Full year']}
              rows={breakdownLines(result).map(({ label, field }) => [
                label,
                usd(result.h1[field]),
                usd(result.h2[field]),
                usd(result.h1[field] + result.h2[field]),
              ])}
            />
          </Card>
        </main>
      </div>
    </div>
  );
}

function ExportButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="disabled:opacity-50 rounded border border-slate-900 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-900 hover:text-white">
      {children}
    </button>
  );
}

function ExcelButton({ input, result, filename }: { input: FacilityInput; result: SimulationResult; filename: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const run = async () => {
    setState('busy');
    try {
      // Loaded on demand: the spreadsheet library is larger than the rest of the app.
      const { downloadWorkbook } = await import('./exportWorkbook');
      await downloadWorkbook(input, result, filename);
      setState('idle');
    } catch (error) {
      console.error(error);
      setState('failed');
    }
  };
  return (
    <>
      <ExportButton disabled={state === 'busy'} onClick={run}>
        Download Excel Workbook (.xlsx)
      </ExportButton>
      {state === 'failed' && <span role="alert" className="self-center text-xs text-red-700">Excel export failed. Reload and try again.</span>}
    </>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-slate-200 border-t-slate-900 bg-white p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      <p className="mt-0.5 text-xs text-slate-600">{note}</p>
    </div>
  );
}

function Kpis({ input, result: r }: { input: FacilityInput; result: SimulationResult }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi label="Combined 2027 EBITDA hit" value={usdShort(r.combined_ebitda_hit_usd)} note={usd(r.combined_ebitda_hit_usd)} />
      <Kpi
        label="Post-shock margin"
        value={pct(r.post_shock_margin_pct)}
        note={`${bps(r.margin_shift_bps)} from ${pct(r.baseline_margin_pct)}`}
      />
      <Kpi
        label="Days cash burn"
        value={days(r.days_cash_on_hand_burn)}
        note={`${days(input.days_cash_on_hand - r.days_cash_on_hand_burn)} remaining of ${input.days_cash_on_hand}`}
      />
      <Kpi
        label="Labor vs. revenue"
        value={`${usdShort(r.total_labor_shock_usd)} / ${usdShort(r.total_revenue_erosion_usd)}`}
        note="Labor shock / revenue erosion"
      />
    </div>
  );
}

function ExemptCliff({ result: r }: { result: SimulationResult }) {
  const atRisk = r.exempt_cohorts.filter((c) => c.selected_option !== 'none');
  return (
    <section className="rounded-lg border-2 border-slate-900 bg-white p-4">
      <h2 className="text-sm font-semibold">Exempt salary cliff</h2>
      <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <Stat term="Exempt floor H1" value={usd(r.h1.exempt_floor_usd)} />
        <Stat term="Exempt floor H2" value={usd(r.h2.exempt_floor_usd)} />
        <Stat term="Supervisors affected" value={String(r.exempt_headcount_at_risk)} />
        <Stat term="Lowest-cost compliance" value={usd(r.exempt_reclass_min_cost_usd)} />
      </dl>
      <div className="mt-3">
        {atRisk.length === 0 ? (
          <p className="text-sm text-slate-600">No supervisor cohort is below the exempt floor.</p>
        ) : (
          <Table
            head={['Cohort', 'Raise', 'Reclassify', 'Lower cost']}
            rows={atRisk.map((c) => [
              `${c.role} (${c.headcount} at ${usd(c.current_annual_salary)})`,
              usd(c.option_a_raise_cost_usd),
              usd(c.option_b_reclassify_cost_usd),
              c.selected_option === 'raise' ? 'Raise' : 'Reclassify',
            ])}
          />
        )}
      </div>
    </section>
  );
}

function Stat({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{term}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-xs text-slate-500">
            {head.map((h, i) => (
              <th key={h} className={`py-1 font-medium ${i === 0 ? 'text-left' : 'pl-3 text-right'}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-b border-slate-100 last:border-0">
              {row.map((value, i) => (
                <td key={i} className={`py-1 ${i === 0 ? 'text-left' : 'whitespace-nowrap pl-3 text-right'}`}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
