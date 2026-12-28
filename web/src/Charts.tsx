import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SimulationResult } from '../../core/model';
import { usd, usdShort } from './format';
import { erosionLabels } from './report';

// Validated categorical pair; the total is a neutral ink.
const LABOR = '#257de0';
const REVENUE = '#f47230';
const TOTAL = '#334155';
const AXIS = { fontSize: 11, fill: '#475569' };

const money = (value: unknown): string =>
  Array.isArray(value) ? usd(Number(value[1]) - Number(value[0])) : usd(Number(value));

export function Waterfall({ result: r }: { result: SimulationResult }) {
  const label = erosionLabels(r);
  const steps = [
    { name: 'Direct wage', value: r.direct_wage_cost_usd, fill: LABOR },
    { name: 'Compression', value: r.compression_cost_usd, fill: LABOR },
    { name: 'Exempt cliff', value: r.exempt_reclass_min_cost_usd, fill: LABOR },
    { name: 'Retro bad debt', value: r.retroactive_bad_debt_usd, fill: REVENUE },
    { name: 'Uncomp. care', value: r.churn_uncompensated_care_usd, fill: REVENUE },
    { name: 'Foregone vol.', value: r.churn_foregone_volume_usd, fill: REVENUE },
  ];
  let running = 0;
  const data = steps.map((step) => {
    const start = running;
    running += step.value;
    return { ...step, range: [start, running] };
  });
  data.push({ name: 'Total hit', value: running, fill: TOTAL, range: [0, running] });

  return (
    <figure>
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-slate-600">
        <Key color={LABOR} text="Labor shock" />
        <Key color={REVENUE} text="Revenue erosion" />
        <Key color={TOTAL} text="Combined" />
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 0 }}>
          <CartesianGrid horizontal={false} stroke="#e2e8f0" />
          <XAxis type="number" tickFormatter={usdShort} tick={AXIS} />
          <YAxis type="category" dataKey="name" width={96} tick={AXIS} />
          <Tooltip formatter={(value) => [money(value), 'Amount']} />
          <Bar dataKey="range" radius={2} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.name} fill={d.fill} />
            ))}
            <LabelList dataKey="value" position="right" fontSize={11} fill="#0f172a" formatter={(v) => usdShort(Number(v))} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <figcaption className="mt-1 text-xs text-slate-500">
        {label.uncompensated}. {label.foregone}.
      </figcaption>
    </figure>
  );
}

export function HalfYears({ result: r }: { result: SimulationResult }) {
  const data = [r.h1, r.h2].map((h) => ({
    name: h.half === 'H1' ? 'H1 (Jan–Jun)' : 'H2 (Jul–Dec)',
    labor: h.labor_shock_usd,
    revenue: h.revenue_erosion_usd,
  }));
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <CartesianGrid vertical={false} stroke="#e2e8f0" />
        <XAxis dataKey="name" tick={AXIS} />
        <YAxis tickFormatter={usdShort} tick={AXIS} width={60} />
        <Tooltip formatter={money} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="labor" name="Labor shock" stackId="h" fill={LABOR} stroke="#fff" strokeWidth={1} maxBarSize={72} isAnimationActive={false} />
        <Bar dataKey="revenue" name="Revenue erosion" stackId="h" fill={REVENUE} stroke="#fff" strokeWidth={1} maxBarSize={72} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function Key({ color, text }: { color: string; text: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="size-2.5 rounded-sm" style={{ background: color }} />
      {text}
    </span>
  );
}
