# CLAUDE.md — 2027 CA Healthcare Budget Shock Simulator

## Hard Rules
- $0 budget, zero backend, zero database, zero live web scraping.
- Single source of truth: ALL statutory rates and thresholds live in `data/ca_2027_rules.json`. Never hardcode rates in TypeScript or React components.
- Single calculation core: `core/model.ts` must have ZERO browser/DOM/React dependencies. Both `web/` and `skill/scripts/simulate.mjs` import `core/model.ts`.
- Keep code compact, strictly typed, and unit-tested with Vitest.
- `skill/references/ca_2027_rules.json` is a byte-for-byte copy. Edit `data/`, then copy.
- Unsourced, user-adjustable defaults (churn, recovery, leakage, collection, compression band) and their ranges live in `model_defaults` in the same JSON. Numbers in this file are explanatory.
- Fields ending in `_pct` are percentage points: 6.5 means 6.5%, so divide by 100.
- Save every file as UTF-8 without BOM.

## Commands
- `npm test`, `npm run typecheck`, `npm run build:skill`

## Deterministic Financial Model Spec (`core/model.ts`)
Split calendar year 2027 into two halves (`H1: Jan-Jun = 0.5 yr`, `H2: Jul-Dec = 0.5 yr`) to capture exact July 1 statutory cliffs.

1. **SB 525 Direct Wage Floor & Compression (H1 and H2 separately):**
   - Effective hourly floor for half `h`: if tier is `community_or_fqhc_clinic` AND `apply_clinic_waiver === true`, use `waived_rate_h2_2027` ($22.00) in H2; else tier's statutory rate.
   - If the waiver is applied but `waiver_financially_eligible` is false, calculate anyway and return a warning.
   - For each FTE band: `direct_delta = max(0, floor - current_hourly)`.
   - Compression ripple: if `current_hourly >= floor` AND `current_hourly <= floor + 4.00`, apply `compression_delta = base_floor_jump * (compression_pass_through_pct / 100) * taper`, where `taper = max(0, 1 - (current_hourly - floor) / 4.00)`.
   - `base_floor_jump` is the rise in the tier floor since the prior half. The current floors took effect 2026-07-01, so it is 0 in H1, and 0 all year for a tier with a flat floor.
   - Compression therefore triggers ONLY when a tier's hourly floor rises in 2027. `compression_pass_through_pct` stays on all 3 presets as a saved parameter even where it has no 2027 effect. Medium-County has $0 hourly and compression shock in 2027: its 2027 labor hit comes purely from the Jan 1 $72,384 statewide exempt salary override, and its SB 525 step to $25 takes effect July 1, 2028.
   - Bands below the new floor get `direct_delta` only.
   - Loaded cost per half = `FTE * 1040 * (direct_delta + compression_delta) * employer_payroll_burden_multiplier`.

2. **DIR Dual Exempt-Salary Cliff (H1 and H2 separately):**
   - `exempt_floor(h) = max(1.5 * applicable_sb525_rate(h) * 2080, 2.0 * 17.40 * 2080)`.
   - For each exempt supervisor cohort below `exempt_floor(h)`:
     - Option A (Raise to remain exempt): `(exempt_floor(h) - current_annual_salary) * 0.5 * headcount * burden`.
     - Option B (Reclassify to hourly + OT): convert `current_annual_salary / 2080` (floored at `applicable_sb525_rate(h)`), add `projected_weekly_ot_hours * 26 * hourly * 1.5`, multiply by `headcount * burden`, subtract baseline loaded salary half.
     - Model reports BOTH options and auto-selects the lower-cost compliance path while flagging total headcount at risk.

3. **DIR/HCAI Clinic Waiver Eligibility Detector:**
   - Flag `waiver_financially_eligible = (days_cash_on_hand < 45) && (current_ratio <= 1.0) && (tier.waiver_eligible === true)`.
   - The cash test is strict: exactly 45 days fails. This is a financial screen, not approval. DIR also requires a CPA cash-flow attestation, and the parent company must meet the tests too.

4. **H.R. 1 / DHCS Medi-Cal Revenue Erosion (2027):**
   - `medi_cal_rev = annual_operating_revenue_usd * (medi_cal_revenue_share_pct / 100)`.
   - **Retroactive Coverage Loss (full year, Jan 1 effective):**
     - MAGI New Adult share loses 2 of 3 prior retroactive months (66.7% window reduction); all other Medi-Cal loses 1 of 3 months (33.3%).
     - `retro_rev_at_risk = medi_cal_rev * (retroactive_medi_cal_revenue_share_pct / 100)`.
     - Apply weighted window cut multiplied by `(1 - self_pay_recovery_rate_pct / 100)` (default recovery 12%) to yield incremental bad debt / uncompensated care.
   - **Work Requirement & 6-Month Renewal Churn:**
     - `magi_rev = medi_cal_rev * (magi_new_adult_share_of_medi_cal_pct / 100)`.
     - `work_net = work_rule_gross_churn_pct / 100 * (1 - ex_parte_and_cure_recovery_pct / 100)` (defaults 12% and 45%).
     - `renewal_net = six_month_renewal_gross_churn_pct / 100 * (1 - ex_parte_and_cure_recovery_pct / 100)` (default gross 8%).
     - If `work_rules_transition_delay === true` (default: DHCS June 30 floor), work-rule churn hits H2 only (`0.5` annualization); if `false`, hits full year (`1.0`).
   - **Six-month renewal churn:** no incremental disenrollment before September 2027 (ACWDL 26-14). The 2027 impact is 4/12 of a year (Sep-Dec), all in H2 (`six_month_renewal_2027_month_fraction`).
     - Net out overlap so no one is lost twice: `renewal_lost_rev = magi_rev * (1 - work_net * work_annualization) * renewal_net * 4/12`.
   - **Uninsured utilization leakage:** `uninsured_utilization_leakage_pct` (75%) of disenrolled patients still present for acute/ED/clinic care as uncompensated self-pay, collected at `self_pay_collection_rate_pct` (12%).
   - **Churn erosion counts all lost revenue**, offset only by self-pay collections (91% at defaults), reported in two parts that sum to `total_churn_erosion_usd`: `churn_uncompensated_care_usd = lost_rev * leakage * (1 - collection)` (66%, care delivered but unpaid) and `churn_foregone_volume_usd = lost_rev * (1 - leakage)` (25%, volume that never returns; a short-run EBITDA impact because fixed costs stay).

5. **Executive KPIs Output:**
   - `total_labor_shock_usd`, `exempt_reclass_min_cost_usd`, `total_revenue_erosion_usd`, `churn_uncompensated_care_usd`, `churn_foregone_volume_usd`, `total_churn_erosion_usd`, `combined_ebitda_hit_usd`, `baseline_margin_pct`, `post_shock_margin_pct`, `margin_shift_bps`, `days_cash_on_hand_burn`, `waiver_financially_eligible`, and itemized H1 vs H2 breakdown.
   - `days_cash_on_hand_burn = combined_ebitda_hit_usd / daily_operating_expense`, where `daily_operating_expense = annual_operating_revenue_usd * (1 - baseline_margin_pct / 100) / 365`.

## State coverage-loss estimates (context, not model inputs)
- Work rules: 43,000 in FY 2026-27; 1.1M by FY 2029-30. Six-month renewals: 0 in FY 2026-27; 278,600 by FY 2029-30.
- Never use the FY 2029-30 figures as 2027 rates.
- Preset retroactive shares are illustrative provider-level assumptions, not DHCS statutory constants.

## CLI Contract
`core/cli.ts` builds to `skill/scripts/simulate.mjs`. Flags: `--preset <name>`, `--input <file>`, `--waiver`, `--no-transition-delay`, `--format <json|markdown>`.

## Required Vitest Edge Cases (`core/model.test.ts`)
1. Medium-county hospital Jan 1 exempt threshold MUST equal $72,384 (overriding 1.5 * $23 * 2080 = $71,760).
2. FQHC H2 exempt threshold MUST jump to $78,000 without waiver, and stay at $72,384 with waiver enabled.
3. FQHC preset (`days_cash = 38`, `current_ratio = 0.96`) MUST flag `waiver_financially_eligible === true`; Medium-County preset MUST flag `false`.
4. Toggling `work_rules_transition_delay` from `true` to `false` MUST strictly increase annualized revenue erosion.
5. Setting `retroactive_medi_cal_revenue_share_pct = 0` MUST zero out retroactive bad debt cleanly with no NaN.
