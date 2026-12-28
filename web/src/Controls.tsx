import { useEffect, useState } from 'react';
import type { FacilityInput, PolicyToggles, SimulationResult } from '../../core/model';
import rules from '../../data/ca_2027_rules.json';

type NumericKey = {
  [K in keyof FacilityInput]-?: FacilityInput[K] extends number ? K : never;
}[keyof FacilityInput];

interface FieldSpec {
  key: NumericKey;
  label: string;
  /** Slider range. The number box accepts anything inside `limit`. */
  slider: [number, number];
  limit: [number, number];
  step: number;
  /** Display scale, so revenue reads in millions. */
  scale?: number;
}

const ANY = Number.MAX_SAFE_INTEGER;
const FIELDS: FieldSpec[] = [
  { key: 'annual_operating_revenue_usd', label: 'Operating revenue ($M)', slider: [10, 1000], limit: [1, ANY], step: 1, scale: 1_000_000 },
  { key: 'baseline_operating_margin_pct', label: 'Baseline margin (%)', slider: [-10, 10], limit: [-100, 99.9], step: 0.1 },
  { key: 'days_cash_on_hand', label: 'Days cash on hand', slider: [0, 200], limit: [0, ANY], step: 1 },
  { key: 'current_ratio', label: 'Current ratio', slider: [0, 3], limit: [0, ANY], step: 0.01 },
  { key: 'medi_cal_revenue_share_pct', label: 'Medi-Cal revenue share (%)', slider: [0, 100], limit: [0, 100], step: 1 },
  { key: 'magi_new_adult_share_of_medi_cal_pct', label: 'MAGI new adult share of Medi-Cal (%)', slider: [0, 100], limit: [0, 100], step: 1 },
  { key: 'retroactive_medi_cal_revenue_share_pct', label: 'Retroactive share of Medi-Cal (%)', slider: [0, 10], limit: [0, 100], step: 0.1 },
  { key: 'employer_payroll_burden_multiplier', label: 'Payroll burden multiplier', slider: [1, 1.6], limit: [1, 3], step: 0.01 },
  { key: 'compression_pass_through_pct', label: 'Compression pass-through (%)', slider: [0, 100], limit: [0, 100], step: 1 },
];

function NumberField({ spec, value, onChange }: { spec: FieldSpec; value: number; onChange: (v: number) => void }) {
  const scale = spec.scale ?? 1;
  const shown = value / scale;
  const [text, setText] = useState(String(shown));
  // Follow outside changes (preset switch, slider) without clobbering typing such as "1." or "-".
  useEffect(() => {
    setText((current) => (current !== '' && Number(current) === shown ? current : String(shown)));
  }, [shown]);
  const valid = (n: number) => Number.isFinite(n) && n >= spec.limit[0] && n <= spec.limit[1];
  const invalid = text.trim() === '' || !valid(Number(text));
  const id = `field-${spec.key}`;
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-xs text-slate-600">{spec.label}</label>
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={spec.step}
          value={text}
          aria-invalid={invalid}
          onChange={(e) => {
            setText(e.target.value);
            const next = Number(e.target.value);
            if (e.target.value.trim() !== '' && valid(next)) onChange(next * scale);
          }}
          onBlur={() => setText(String(shown))}
          className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-sm aria-invalid:border-red-600"
        />
      </div>
      <input
        type="range"
        aria-label={spec.label}
        min={spec.slider[0]}
        max={spec.slider[1]}
        step={spec.step}
        value={shown}
        onChange={(e) => onChange(Number(e.target.value) * scale)}
        className="w-full accent-slate-800"
      />
    </div>
  );
}

function Toggle(props: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-start gap-2 text-sm font-medium ${props.disabled ? 'text-slate-400' : ''}`}>
      <input
        type="checkbox"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onChange(e.target.checked)}
        className="mt-0.5 size-4 accent-slate-800"
      />
      {props.label}
    </label>
  );
}

interface Props {
  input: FacilityInput;
  toggles: PolicyToggles;
  result: SimulationResult;
  onInput: (input: FacilityInput) => void;
  onToggles: (toggles: PolicyToggles) => void;
}

export default function Controls({ input, toggles, result, onInput, onToggles }: Props) {
  const waiver = rules.sb525_healthcare_tiers.clinic_waiver_rules;
  const tier = rules.sb525_healthcare_tiers.tiers[input.sb525_tier];
  const eligible = result.waiver_financially_eligible;
  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Policy</h2>
        <div>
          <Toggle
            label="FQHC SB 525 clinic waiver"
            checked={toggles.apply_clinic_waiver}
            disabled={!tier.waiver_eligible}
            onChange={(v) => onToggles({ ...toggles, apply_clinic_waiver: v })}
          />
          <div
            className={`mt-1.5 rounded border px-2 py-1.5 text-xs ${eligible ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-slate-50 text-slate-600'}`}
          >
            <p className="font-semibold">{eligible ? '✓ Passes financial screen' : '✗ Does not pass financial screen'}</p>
            <p>
              DCOH {input.days_cash_on_hand} {waiver.days_cash_on_hand_comparison} {waiver.max_days_cash_on_hand}:{' '}
              {input.days_cash_on_hand < waiver.max_days_cash_on_hand ? 'yes' : 'no'} · CR {input.current_ratio} ≤{' '}
              {waiver.max_current_ratio.toFixed(1)}: {input.current_ratio <= waiver.max_current_ratio ? 'yes' : 'no'}
              {!tier.waiver_eligible && ' · tier not waiver-eligible'}
            </p>
          </div>
        </div>
        <Toggle
          label="DHCS work-rule transition delay (June 30, 2027 floor)"
          checked={toggles.work_rules_transition_delay}
          onChange={(v) => onToggles({ ...toggles, work_rules_transition_delay: v })}
        />
      </section>
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Facility</h2>
        {FIELDS.map((spec) => (
          <NumberField
            key={spec.key}
            spec={spec}
            value={input[spec.key]}
            onChange={(v) => onInput({ ...input, [spec.key]: v })}
          />
        ))}
        <p className="text-xs text-slate-500">
          Wage bands and supervisor cohorts come from the preset. Retroactive shares are illustrative assumptions.
        </p>
      </section>
    </div>
  );
}
