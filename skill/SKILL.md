---
name: ca-healthcare-2027-shock-sim
description: Use whenever a user asks to model, stress-test or forecast 2027 California hospital, county health system or FQHC budget impacts from SB 525 health care minimum wage tiers, the Jan 1, 2027 $72,384 exempt salary threshold, or H.R. 1 / DHCS Medi-Cal retroactive coverage, six-month renewal and work requirement changes.
---

# 2027 California Healthcare Budget Shock Simulator

Runs a deterministic model of calendar 2027, split into H1 (Jan-Jun) and H2 (Jul-Dec), and writes a CFO Variance Brief from its output. Requires Node.js.

## Determinism rule (mandatory)

- **NEVER calculate dollar impacts, margins, days of cash or floors yourself.** No mental math, no estimates, no scaling a previous result.
- **ALWAYS run `node scripts/simulate.mjs`** from this skill's directory and take every reported figure from its JSON. Rounding for display is the only change allowed.
- For a what-if, rerun the script and show the two results side by side. Do not subtract or add figures the script did not return.
- If the script cannot run or exits with an error, say so and report no figures.
- Never copy, edit, or hot-patch `scripts/simulate.mjs` to bypass unsupported parameters; report the boundary and run only supported flags/inputs.

## Steps

1. Pick the closest preset, or collect the facility's own figures.
2. Run the script with `--format json`. For custom figures, write a temporary JSON file outside this folder and pass its absolute path to `--input`.
3. For a clinic-tier facility, run again with `--waiver`. For work-rule timing risk, run again with `--no-transition-delay`.
4. Fill in the brief template below.

State which inputs are the user's and which came from a preset. Preset financials are illustrative, not real facilities.

## CLI

```
node scripts/simulate.mjs (--preset <name> | --input <file>) [options]
```

| Flag | Effect |
| --- | --- |
| `--preset <name>` | Start from a built-in facility |
| `--input <file>` | JSON facility, or overrides on top of a preset |
| `--waiver` | Apply the SB 525 clinic waiver |
| `--no-transition-delay` | Apply work-rule churn from January instead of July |
| `--format <json\|markdown>` | Output format (default `json`) |
| `--help` | Usage |

| Preset key | Facility | `sb525_tier` |
| --- | --- | --- |
| `medium_county_hospital` | Medium-county safety-net hospital | `medium_county_or_other` |
| `ca_fqhc_clinic` | FQHC / community health center | `community_or_fqhc_clinic` |
| `rural_safety_net_hospital` | Rural independent safety-net hospital | `safety_net_or_small_county` |

## Custom input JSON

With `--preset` (or a `"preset"` key in the file), include only the fields to override. Arrays replace the preset's array entirely. Without a preset, every field is required. Unknown fields are rejected.

```json
{
  "preset": "ca_fqhc_clinic",
  "name": "Example Community Clinic",
  "sb525_tier": "community_or_fqhc_clinic",
  "annual_operating_revenue_usd": 40000000,
  "baseline_operating_margin_pct": 0.8,
  "days_cash_on_hand": 41,
  "current_ratio": 0.98,
  "medi_cal_revenue_share_pct": 60,
  "magi_new_adult_share_of_medi_cal_pct": 38,
  "retroactive_medi_cal_revenue_share_pct": 1.5,
  "employer_payroll_burden_multiplier": 1.22,
  "compression_pass_through_pct": 40,
  "fte_bands": [{ "band": "Medical Assistants", "fte_count": 80, "current_hourly": 23.5 }],
  "exempt_supervisors_at_risk": [
    { "role": "Site Leads", "headcount": 9, "current_annual_salary": 74000, "projected_weekly_ot_hours": 4 }
  ]
}
```

- Fields ending in `_pct` are percentage points: `6.5` means 6.5%.
- `sb525_tier` also accepts `large_system_or_large_county`.
- `retroactive_share_note` is an optional string.
- Churn, recovery, leakage, collection and compression-band assumptions are fixed defaults here. They cannot be set from the CLI or the input file. Say so if a user asks to change them.

## Reading the output

- Totals: `total_labor_shock_usd`, `total_revenue_erosion_usd`, `combined_ebitda_hit_usd`, `post_shock_margin_pct`, `margin_shift_bps`, `days_cash_on_hand_burn`.
- Churn: `churn_uncompensated_care_usd` (disenrolled patients who return and mostly do not pay) plus `churn_foregone_volume_usd` (patients who never return) equals `total_churn_erosion_usd`. Foregone volume is a short-run EBITDA impact because fixed costs stay.
- `total_revenue_erosion_usd` is churn erosion plus `retroactive_bad_debt_usd`.
- `h1` and `h2` hold the half-year breakdown; `exempt_cohorts` holds both compliance paths; `toggles` records the assumptions used.
- Always repeat every entry in `warnings`.

## CFO Variance Brief template

```markdown
# CFO Variance Brief: <facility_name>, CY2027

## Executive Verdict
<2-3 sentences: combined EBITDA hit, margin before and after (bps), days of cash burned, largest driver.>

## H1 vs H2 Margin Vise
| Line item | H1 (Jan-Jun) | H2 (Jul-Dec) | Full year |
| --- | --- | --- | --- |
| SB 525 hourly floor | | | n/a |
| Exempt salary floor | | | n/a |
| Direct wage floor | | | |
| Compression | | | |
| Exempt salary cliff | | | |
| Retroactive coverage bad debt | | | |
| Churn: uncompensated care | | | |
| Churn: foregone volume | | | |
| Total churn erosion | | | |
| **EBITDA hit** | | | |

## Exempt Salary Cliff Action
<Per cohort: headcount, current salary, raise cost vs reclassify cost, selected path. Or "no cohort below the floor".>

## DIR/HCAI Clinic Waiver Status
<Screen result, whether applied, figures with and without if both were run.>

## Policy Sensitivity Notes
<Transition delay, assumptions in `toggles`, preset-derived inputs, warnings.>

## Primary Source Citations
<URLs, each with the rule it supports.>

_Planning model, not legal or financial advice._
```

Full-year cells use the top-level JSON fields (`direct_wage_cost_usd`, `exempt_reclass_min_cost_usd`, `combined_ebitda_hit_usd`, and so on).

## Waiver wording

`waiver_financially_eligible` means the facility passes a financial screen: clinic tier, days cash on hand under 45, and current ratio at most 1.0. It is **not approval**. DIR also requires a CPA cash-flow attestation, and any parent company must meet the tests.

## Sources

Cite from `source_urls` in the output and from `references/ca_2027_rules.json`, which holds the statutory values, effective dates, authorities (such as ACWDL letters) and `audited_date`. Quote the audited date. Never cite a URL that is in neither place. Statewide coverage-loss estimates in that file are context, not model inputs; never apply FY 2029-30 figures to 2027.

The script has the rules compiled into it, so editing the reference file does not change results.
