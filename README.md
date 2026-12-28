# 2027 California Healthcare Budget Shock Simulator

**To:** Health system, county and FQHC finance leaders
**Re:** Calendar 2027 operating margin exposure
**Live demo:** https://lnarasimha824.github.io/ca-healthcare-2027-shock-sim/

## The 2027 California margin vise

Labor cost steps up while Medi-Cal revenue erodes. On January 1 the exempt salary threshold rises to $72,384 and H.R. 1 shortens retroactive Medi-Cal coverage. On July 1 the SB 525 clinic floor moves from $22 to $25, taking the clinic exempt threshold to $78,000. Work-requirement disenrollment (from July under the default transition delay) and six-month renewals (from September) then load the second half. This model prices both sides for H1 and H2.

## Baseline results

Illustrative preset facilities, default assumptions, calendar 2027.

| Scenario | Labor shock | Revenue erosion | EBITDA hit | Operating margin | Days cash burned |
| --- | ---: | ---: | ---: | ---: | ---: |
| Medium-County Hospital | $18,828 | $3,341,338 | $3,360,166 | 1.20% → 0.02% (-118 bps) | 4.4 |
| CA FQHC Clinic | $636,035 | $944,696 | $1,580,730 | 1.80% → -0.75% (-255 bps) | 9.5 |
| CA FQHC Clinic with waiver | $0 | $944,696 | $944,696 | 1.80% → 0.28% (-152 bps) | 5.7 |
| Rural Safety-Net Hospital | $100,905 | $1,127,113 | $1,228,018 | -0.40% → -1.97% (-157 bps) | 5.7 |

- **Revenue erosion is the larger risk.** It is about 99% of the medium-county hit, 92% of the rural hit and 60% of the FQHC hit.
- **The FQHC carries the July 1 cliff.** The clinic waiver removes its $636,035 labor shock, 40% of the total hit. Passing the financial screen is not DIR approval.
- **A small labor number is still a compliance deadline.** The medium-county preset's whole labor shock is 26 supervisors below the $72,384 exempt threshold on January 1.

## Use it

### A. Live web app

Open the [live demo](https://lnarasimha824.github.io/ca-healthcare-2027-shock-sim/), pick a preset, override the facility figures, then download a 2-tab color-coded Excel workbook, a CSV or a Markdown CFO brief. The calculation runs in your browser.

### B. Drop-in AI agent skill

From a clone of this repository (bash or zsh):

```bash
mkdir -p ~/.claude/skills
cp -r skill/ ~/.claude/skills/ca-healthcare-2027-shock-sim
```

Then ask your agent to stress-test a 2027 budget. See [skill/SKILL.md](skill/SKILL.md).

### C. Zero-dependency CLI

Needs only Node.js; no `npm install`.

```bash
node skill/scripts/simulate.mjs --preset ca_fqhc_clinic --format markdown
```

Presets: `medium_county_hospital`, `ca_fqhc_clinic`, `rural_safety_net_hospital`. Add `--waiver`, `--no-transition-delay`, or `--input <file>` for your own facility.

## Model boundaries and assumptions

- **Planning model, not legal or financial advice.** Preset financials are illustrative, not real facilities.
- **Short-run fixed costs.** The 25% of lost churn revenue from patients who never return (foregone volume) counts fully against EBITDA because fixed costs stay. It overstates the hit if you can cut cost with volume.
- **The other churn share.** 75% of disenrolled patients still present for care and 12% of that is collected, so 66% of lost revenue is uncompensated care.
- **Retroactive shares are illustrative.** The share of Medi-Cal revenue billed retroactively is a user-adjustable assumption, not a DHCS constant.
- **Churn, recovery and collection rates are unsourced defaults** held in `model_defaults`. Neither the CLI nor the web app can change them.
- **CLI boundary.** The only scenario switches are `--waiver` and `--no-transition-delay`.
- **Compression** applies only when a tier's hourly floor rises during 2027.
- **State coverage-loss estimates are context, not inputs.** FY 2029-30 figures are never used as 2027 rates.

## Primary sources

Rules audited 2026-12-28. All values are in [data/ca_2027_rules.json](data/ca_2027_rules.json).

| Rule | Source |
| --- | --- |
| Minimum wage and exempt salary threshold | [DIR minimum wage FAQ](https://www.dir.ca.gov/dlse/faq_minimumwage.htm), [DIR release 2026-66](https://www.dir.ca.gov/DIRNews/2026/2026-66.html) |
| Overtime premium | [DIR overtime FAQ](https://www.dir.ca.gov/dlse/faq_overtime.htm) |
| SB 525 wage tiers | [DIR health care minimum wage FAQ](https://www.dir.ca.gov/dlse/Health-Care-Worker-Minimum-Wage-FAQ.htm) |
| Clinic waiver | [DIR clinic waiver FAQ](https://www.dir.ca.gov/dlse/Health-Care-Worker-Minimum-Wage-Clinic-Waiver-FAQ.htm) |
| Retroactive coverage | [DHCS ACWDL 26-07](https://www.dhcs.ca.gov/wp-content/uploads/2026/04/ACWDL-26-07.pdf) |
| Six-month renewals | [DHCS ACWDL 26-14](https://www.dhcs.ca.gov/wp-content/uploads/2026/09/ACWDL-26-14.pdf) |
| Work requirements | [DHCS work rules](https://www.dhcs.ca.gov/medi-cal/updates/work-rules/), [DHCS ACWDL 26-29](https://www.dhcs.ca.gov/wp-content/uploads/2026/12/ACWDL-2026-29.pdf) |
| Statewide disenrollment estimates (context) | [LAO report 5083](https://lao.ca.gov/Publications/Report/5083), [LAO report 5092](https://lao.ca.gov/Publications/Report/5092) |

## Develop

```bash
npm ci && npm ci --prefix web
npm test && npm run typecheck && npm run build:skill
npm run dev --prefix web
```

One calculation core, [core/model.ts](core/model.ts), feeds both the web app and the CLI. MIT license.
