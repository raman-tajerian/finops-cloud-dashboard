# Fern demo data and reproducibility

This is the current implementation, not a proposed production model. Fjord Labs is fictional. All prices, emissions, telemetry, findings and controls are simulated or estimated. Reproduce these rules in a replacement backend to preserve cross-page consistency; do not treat them as validated cloud pricing, emissions or compliance methodology.

Sources: [`resources.ts`](../src/data/resources.ts), [`usage.ts`](../src/data/usage.ts), [`aggregate.ts`](../src/data/aggregate.ts), [`platformOps.ts`](../src/data/platformOps.ts), [`budgets.ts`](../src/data/budgets.ts), [`security.ts`](../src/data/security.ts), [`scenario.ts`](../src/lib/scenario.ts), [`currency.ts`](../src/data/currency.ts) and the [API contract](API_CONTRACT.md).

## Master dataset

`masterResources` contains **61 resources**. Each has these fields:

| Fields | Meaning |
| --- | --- |
| `id`, `name` | Stable resource identifier and fictional workload name |
| `provider`, `service`, `category`, `sku`, `region` | Cloud provider, named service, aggregate category, SKU and region |
| `environment`, `team` | Production/Staging/Development and Platform/Data/FinOps/Media |
| `tags` | `app` and `costCenter` strings |
| `monthlyCost` | Rounded USD sum of the last 30 daily observations |
| `cpuAvg`, `memAvg`, `status` | Simulated averages and Running/Idle/Warning status |
| `daily` | 184 daily USD amounts, oldest first, individually rounded to cents |

Catalog counts: AWS EC2 9, RDS 6, S3 6, EKS 4, Lambda 5; Azure VM 7, AKS 3, Blob 5, SQL DB 4; GCP Compute 6, GKE 2, BigQuery 4. SKU choices and service-specific monthly base ranges are defined in the ordered `specs` array in `resources.ts`.

`DEMO_TODAY = 2026-10-12` UTC. History is **12 April–12 October 2026**, inclusive. `dayAt(i) = DEMO_TODAY - (183-i) days`. No historical observation is later than the demo date. Forecasts are projections beyond that date, not additional history.

### Seeded generation

The ordered resource build uses **Mulberry32 seed 20261025**. It increments a signed 32-bit seed by `0x6d2b79f5`, applies the integer multiply/xor mixing in `mulberry32`, and divides the final unsigned integer by `4294967296`. Preserve call order, ordered specs and rounding if exact fixture reproduction matters.

Apps determine teams through `teamFor`. Environment selection uses `[Production, Production, Production, Staging, Development]`; monthly base multipliers are 1, 0.45 and 0.25 respectively. Idle is drawn at probability 0.13. Idle CPU is rounded `1 + random*4`, idle memory `3 + random*8`; other CPU is rounded `12 + random*70`, other memory `20 + random*65`.

For history index `d`, `t=d/183`, `growth=(random-0.4)*0.5` and `phase=random*6`:

```text
daily[d] = roundToCents(
  monthlyBase / 30
  × (1 + growth × (t - 0.5))
  × (1 + 0.08 × sin(d / 3.2 + phase))
  × (0.94 + random × 0.12)
  × spikeFactorIfApplicable
)
```

`blob-03` (blob-media-egress) has a 3.4× spike in its last four days; `s3-02` (nat-gw-prod-egress) has a 1.9× spike in its last three. Status is Idle when drawn idle; otherwise Warning for CPU >78 or a configured spike, else Running. Names are illustrative: the `s3-02` name does not make it an actual NAT gateway resource.

Other fixed seeds are used for savings history (4242 plus filter-dependent string lengths/provider count), security findings (20261026), security score history (20260401) and ID-hashed Kubernetes pods. Simulated request latency uses runtime `Math.random()` for a 300–800 ms delay; that does not change response numbers. Live activity/gauges are temporary simulation, not deterministic cost-history inputs.

## Filters, spend and period windows

Providers must match the selected list; environment and team must match unless set to `All`. Period selection changes cost windows, not the inventory membership.

Windows are `[start,end)` indexes. With `H=184`:

| App range value | Window | Days |
| --- | --- | --- |
| `7d` | Last seven observations, 6–12 October | 7 |
| `mtd` | 1–12 October | 12 |
| `q3` | 1 July–30 September 2026 | 92 |
| `custom` | Last 30 observations, 13 September–12 October | 30 |

The URL normalizer accepts `7d`, `mtd`, `q3`, `custom`; **`30d` is not a separate supported URL value**. `windowOf` uses its 30-day fallback for `custom`. There is no arbitrary date picker window in this calculation.

`resourceSpend = sum(daily[start:end])`; `totalSpend = sum(resourceSpend)` over selected resources. `previousOf` selects the immediately preceding equal-length window (`start=max(0,current.start-current.days)`, `end=current.start`). If a previous window reaches before stored history, missing history is not invented. Change percentage is `(current-previous)/previous*100`, or zero when previous is zero. The legacy `kpis.spend` numbers are rounded (percentage to one decimal); `overview.totalSpend.value` and `totals.total` retain aggregate precision.

Provider/service/team breakdowns use the same selected-window spend. **`groupBy=service` groups by resource category** (Compute, Kubernetes, Storage, Database, Serverless, Analytics); individual named services are used elsewhere, including emissions and recommendations. `tag` grouping uses `app:<app>`. Breakdown rows sort by descending spend. Explorer rows contain current, previous, percentage change, percentage share and sampled daily sparklines.

`Resources.periodTotal` matches Overview's period spend. `monthlyTotal` sums already-rounded per-resource `monthlyCost`; it is **not** the selected-period total, and can differ slightly from an unrounded 30-day daily sum.

## Forecast and confidence band

`forecastMonth` always uses the demo month regardless of the selected spend window:

```text
rate = mean(last 7 daily aggregate totals)
sd = sqrt(mean((each last-7 total - rate)^2))
remaining = calendar days in demo month - demo day of month
forecastEom = MTD spend + rate × remaining
```

October has 31 days and 19 days remain. Overview and both budget builders share this function. The Overview forecast KPI's comparison is the preceding calendar month's spend (September), not an equal-length forecast.

Trend projections extend 19 days for MTD and seven days for other ranges. At future step `k`, forecast daily spend is `rate` and the band is `[max(0,rate-1.96*sd*sqrt(k)), rate+1.96*sd*sqrt(k)]`. The last historical point anchors the forecast to its actual daily total. This is an illustrative band, not a calibrated statistical prediction interval. For a non-MTD historical window such as Q3, projected labels still start after `DEMO_TODAY`, not directly after that window's endpoint.

## Idle waste, rightsizing and recommendations

Idle waste is the sum of `monthlyCost` for all selected Idle resources; idle count is their count. An oversized resource is **Running**, CPU average **<25%**, category Compute, Database or Kubernetes.

```text
rightsizeSaving(resource) =
  monthlyCost             if status is Idle
  monthlyCost × 0.40      if oversized
  0                       otherwise
```

The resource drawer uses this exact function; CPU below 25% can also show a manual-review suggestion with zero saving when no automated rule applies.

### Six-category priority order

First matching rule wins; each resource appears in at most one category. Savings are **monthly**, even when a seven-day or quarter spend window is selected.

| Order | Category | Eligibility | Monthly saving | Effort / risk / confidence |
| --- | --- | --- | --- | --- |
| 1 | Idle resources | Idle, not Storage | `rightsizeSaving` = full monthly cost | Low / Low / 95 |
| 2 | Unused volumes and IPs | Idle Storage | Full monthly cost | Low / Low / 90 |
| 3 | Right-sizing | Oversized predicate above | `rightsizeSaving` = 40% | Medium / Medium / 80 |
| 4 | Scheduling | Non-Production Compute/Kubernetes | Cost × 12/24 × 0.70 | Low / Low / 85 |
| 5 | Reserved / Savings Plans | Compute/Kubernetes with CPU ≥40%, not matched earlier | Cost × 0.30 × 0.50 | Medium / Low / 75 |
| 6 | Storage tiering | Storage SKU Standard or Hot, not matched earlier | Cost × 0.35 × 0.40 | Low / Medium / 70 |

The RI branch does not explicitly test Production; non-production compute was already captured by Scheduling. Category 1 in the implementation accepts any non-Storage Idle resource, including categories beyond its narrower descriptive label. “Unused volumes and IPs” is an illustrative category for the seeded storage resources, not discovered IP/volume inventory.

Group by category + named service + team, sum raw savings, **round each group once**, then sort descending. Overview Savings opportunity and Recommendations total sum those rounded groups. Impact is High Impact for savings ≥2,000 USD with non-Low effort, or ≥4,000 USD; otherwise Quick Win.

The savings target is `round(total*0.60)`. Tracker months are May–October: seed `4242 + providers.length*7 + team.length + env.length`; earlier potential is `round(total*(0.75+random*0.35))`, realized is `round(potential*(0.20+random*0.35))`. October potential is total and realized is rounded 10%. This is fictional realized history, not measured action results. Overview's **previous savings** compares only prior Idle and oversized savings, not a replay of all six rules.

Statuses, assignments and 7/30-day snoozes are in-memory session overlays, not aggregate mutations. Snooze ends are 19 October / 11 November 2026, calculated from `DEMO_TODAY`.

## Anomalies and AI context

Per resource, compare the latest three-day daily mean against the preceding 14-day mean:

```text
baseline = mean(daily[H-17:H-3])
recent = mean(daily[H-3:H])
change = (recent / baseline - 1) × 100 (zero if baseline is zero)
include if change ≥ 50
reported change = round(change)
impact = round((recent - baseline) × 30)
```

Impact is an estimated **monthly** excess, not the three-day excess. Date detection searches from `end-7` toward `end-1` for the first amount ≥1.4× baseline. Results sort by impact. Dashboard comparison counts use the same detection shifted seven days earlier. Anomalies are anchored to the demo date and affected by inventory filters, **not** re-detected inside the selected spend period.

Alerts use exactly these IDs, amounts and percentages. `expected=round(baseline*3)`, `actual=round(recent*3)`; the 21-day chart has rounded daily actual values and a constant rounded ±15% baseline band. Probable causes are a fixed service mapping in `budgets.ts`, not causal discovery.

`buildAnomalyContext` uses the same filtered dashboard aggregate for AI totals and anomalies. The separate server route passes this demo context and an optional note to AI Gateway when configured; it does not switch context to a live backend through `VITE_API_BASE_URL`. Generated advice is not a scan or executed remediation.

## Unit costs

Active users and API requests are workspace-wide daily series in `src/data/usage.ts`, independent of cost and resource filter membership. Both have 184 observations ending on DEMO_TODAY, with separate Mulberry32 seeds (20261104 users, 20261105 requests), ±2% daily noise and growth `1.02^((index-183)/30)` (about 2% per month).

Users: base 2,250,000 × growth × weekday factor (1.04 Mon–Fri, 0.86 weekend) × noise, rounded to an integer. Requests: base 72,000,000 × growth × weekday factor (1.08 Mon–Fri, 0.78 weekend) × noise, rounded to an integer.

Each `UsageDay` is `{date: ISO yyyy-mm-dd, activeUsers: integer, apiRequests: integer}`. Noise is `0.98 + seededDraw*0.04`. These histories do not consume the resource-cost generator, so adding usage does not change any cost, savings, anomaly, emissions or security total. Default MTD unit costs display approximately **$0.0289/user** and **$0.000076/request** (USD, rounded for display).

`costPerUser = selectedSpend / mean(activeUsers[start:end])`; `costPerRequest = selectedSpend / sum(apiRequests[start:end])`. Previous-period comparisons use exactly these formulas on `previousOf(window)`, dividing average users by actual stored days when history is truncated. Overview, Explorer and all report templates share `buildUnitEconomics`. Resource filters change only the numerator. Zero denominators return numeric zero in contracts; unavailable UI comparisons show `—`. Zero-resource selections show the same Reset filters empty state across all resource-dependent pages, including the simulator and Reports.

Deployment and session costs retain monthly-equivalent spend `selectedSpend / window.days * 30` divided by their unchanged fixed per-30-day volumes:

| Unit | Denominator |
| --- | --- |
| Deployment | 125,000 |
| Session | 13,600,000 |

Filters change spend but **do not scale the business-volume denominators**. Daily burn is selected spend divided by selected window days.

Unit spark arrays divide each day's spend by that day's users or requests. They are daily ratios, not cumulative selected-window ratios; averaging those daily ratios is not the formula for either headline KPI. Report DTOs include exact unit-cost values; executive CSV/print sections display four decimals for the user cost and six for request cost at default scale. Existing report financial totals retain their two-decimal aggregate rounding.

## Zero-result filters and unavailable ratios

Shell checks `dashboard.resources.length` from the typed query after loading. With no matching resources, Overview, Explorer, Resources, Recommendations, Kubernetes, Budgets, Sustainability, Security and Reports show one “No resources match these filters.” state with “Reset filters”. The simulator is inside a resource-dependent page and is not rendered. Reset restores default global filters without changing the route or display currency. Settings and Integrations are not resource-gated.

The pure builders still return their typed responses: numeric zero for guarded zero-denominator costs, carbon shares and simulator savings percentage; no NaN/Infinity placeholders are serialized. Account-level security findings follow provider selection and may remain in the raw Security DTO even when environment/team selects no resources; the page-level gate hides that response rather than changing security rules. Likewise legacy topology/telemetry fixtures are not evidence of matching inventory. Overview's unavailable previous-period percentage and zero-budget percentages display “—”; not every numeric zero is rendered as a dash. A resource selection with resources but no Kubernetes clusters uses the Kubernetes-specific no-clusters state.

For the supplied nonnegative dataset and supported windows, `realism.test.ts` recursively checks every numeric field from all filter-aware builders and simulator results for all actual zero-resource provider/environment/team combinations across four ranges: no NaN, Infinity or negative zero. Migration explicitly returns zero when moved spend is zero, avoiding `0 × negative cost difference = -0`.

## CO2e and regional cost index

`carbonTons = costUsd * 2.2 kWh/USD * intensity(gCO2e/kWh) / 1,000,000`. Unknown intensity falls back to 300. Overview GreenOps and Sustainability call this shared formula.

| Region | gCO2e/kWh | Cost index |
| --- | --- | --- |
| us-east-1 | 379 | 1.00 |
| us-west-2 | 240 | 1.04 |
| eu-west-1 | 290 | 1.08 |
| eu-north-1 | 28 | 1.02 |
| westeurope | 268 | 1.05 |
| northeurope | 210 | 1.01 |
| europe-west1 | 112 | 1.03 |
| us-central1 | 410 | 0.98 |

Ratings: A <100, B <200, C <300, D otherwise. All table values are fixed demo assumptions. Unknown cost indices fall back to 1.

Provider, named service, region and daily carbon totals sum resource footprints over the selected window. `kgPerThousandUsd=totalTons*1000/(totalSpend/1000)`. A/B spend share is `AB-region spend/totalSpend*100` (**percentage, not 0–1**). Zero denominators yield zero.

Greener suggestions select the lowest-intensity destination represented for the **same provider in the full dataset**, strictly below source intensity; eligible workloads sort by current emissions, limited to three. `suggestedTons=currentTons*targetIntensity/sourceIntensity`, reduction is the difference, reduction percentage is `(1-target/source)*100`, cost change is `(targetCostIndex/sourceCostIndex-1)*100`. This suggestion's emissions calculation holds spend constant; unlike the simulator, it does not apply the cost ratio to emissions. It is not a region compatibility or migration feasibility check.

## Kubernetes derivation

Selected Kubernetes-category resources (EKS/AKS/GKE) become clusters; costs are rounded last-30-day resource costs regardless of selected period. `nodes=max(3,round(monthlyCost/350))`, `podsTotal=nodes*14`. Bad pods (Failed **or** Pending) total `round(podsTotal*rate)`, rate 4% for Warning, 1% otherwise. `podsHealthy+podsFailed=podsTotal`; the `podsFailed` field includes Pending pods.

An ID hash starts at 7 and folds characters with `seed=seed*31+charCode` as a signed integer. Mulberry32 drives Fisher–Yates shuffling to select bad pods, their 50/50 Failed/Pending split, and restarts (bad 3–11, healthy 0–2). Pods are allocated to namespaces by cumulative weight.

| Namespace | Cost weight | Efficiency factor |
| --- | --- | --- |
| prod-api | 35% | 1.15 |
| data | 25% | 1.00 |
| web | 20% | 0.90 |
| monitoring | 10% | 0.60 |
| system | 10% | 0.50 |

Namespace cost is cluster cost × weight, without per-namespace rounding; weights sum to 1. Efficiency is `min(100,round((cpuAvg+memAvg)/2*factor))`; <30 means over-provisioned. CPU/memory gauges and approximately eight-second activity feed are client-side **Demo telemetry**, not real polling. Dashboard's legacy `cluster`/`ticker` fields are fixed illustrative fixtures in `operations.ts`, distinct from the derived `/kubernetes` payload.

## Budgets and alerts

`spendToDate` is the selected-window total, even though its name suggests MTD. Forecast is shared `forecastMonth`, always October month-end. Default monthly amount is `round(Q3 selected-inventory spend / 3 * 1.05)`. Budget scopes apply global filters first, then All/provider/team/environment membership. Scope defaults and forecasts follow the same rules.

Budget amounts can be overridden in session-only demo forms. Progress tone: success below 80%, warning at ≥80%, critical at ≥100%. It is a presentation threshold, not a real alert dispatch. Creation/editing, rules and delivery channels do not create persistent server records or send messages.

## What-if simulator

All sliders are percentages of eligible spend. `baseline=Overview selected-period spend`, not a fixed monthly amount; `days=window.days`. The UI can label a projected monthly cost, but the underlying baseline/projection use the **selected period**.

```text
computeSpend = selected-period Compute + Kubernetes spend
RI saving = computeSpend × RI-slider/100 × 0.30
migrateSpend = selected-period spend in us-east-1
costRatio = eu-north-1 index / us-east-1 index = 1.02
moved = migrateSpend × migration-slider/100
migration saving = moved × (1 - costRatio)
rightsizeEligible = sum(rightsizeSaving(resource)) × days/30
rightsizing saving = rightsizeEligible × rightsizing-slider/100
total saving = RI saving + migration saving + rightsizing saving
projected = baseline - total saving
saving percentage = total saving / baseline × 100 (zero if baseline is zero)
carbon reduction tons = moved × 2.2 × (379 - 28 × costRatio) / 1,000,000
```

The current migration target costs 2% more in the model, so migration saving is negative for nonzero moved spend and zero otherwise. Levers add independently without deduplicating overlapping eligible workloads; these are estimates, not an optimization solver or executed changes.

## Security findings, score and compliance

Seed **20261026** processes full master inventory before filtering. Each eligible resource/rule pair draws once; a finding is emitted if draw < rate. If no draw selects a resource for a rule, the eligible resource with the lowest draw is selected, guaranteeing at least one per eligible rule. Rates are probabilities, not exact quotas. Detected dates consume the same generator and are 0–89 days before demo today; call order therefore matters.

| Rule | Eligible services / account | Selection | Severity |
| --- | --- | --- | --- |
| `ssh-open` | EC2, Azure VM, GCP Compute | 6% plus fallback | Critical |
| `public-bucket` | S3, Blob | 5% plus fallback | High |
| `unencrypted-db` | RDS, SQL DB | 8% plus fallback | High |
| `outdated-k8s` | EKS, AKS, GKE | 20% plus fallback | Low |
| `iam-overpermissive` | Account-level | One per provider (3 total) | Medium |
| `unused-keys` | Account-level | One per provider (3 total) | Medium |
| `no-mfa-root` | Account-level | Azure only (1 total) | Critical |

Resource findings refer to existing IDs; account findings have `resourceId=null` and follow provider filters only, not environment/team. Findings start Open. Open and In progress count against score; Resolved and Accepted risk do not.

`score=max(0,100-(8*Critical + 4*High + 1.5*Medium + 0.5*Low))` for open findings. `fmtScore` always displays one decimal. May–October trend is seeded with 20260401: monthly drift `round((random-0.35)*14)` is accumulated backward from current score and clamped 0–100; October equals computed score, not a historical measurement.

Framework lists: CIS 10 controls, SOC 2 10, ISO 27001 11, GDPR 10. Each control's authoritative `rules` array is in `COMPLIANCE_FRAMEWORKS` in `security.ts`; labels do not imply additional checks. Mapped control IDs:

| Framework | Control → rule(s); all other listed controls are not assessed |
| --- | --- |
| CIS | cis-1.5 → no-mfa-root; cis-1.12 → unused-keys; cis-2.2 and cis-3.1 → unencrypted-db; cis-4.1 → ssh-open |
| SOC 2 | cc6.1 → no-mfa-root; cc6.6 → ssh-open; cc6.7 → public-bucket; a1.2 and c1.1 → unencrypted-db |
| ISO 27001 | a5.15 → iam-overpermissive; a5.17 → unused-keys; a8.2 → no-mfa-root; a8.24 → unencrypted-db |
| GDPR | art5.1f → public-bucket; art25 and art32.1a → unencrypted-db; art32.1b → ssh-open; art32.1d → outdated-k8s |

No mapped rule means **not assessed**, excluded from pass percentage. A mapped control fails if any mapped finding is Open/In progress; otherwise passes. `passed+failed+notAssessed=total`, `assessed=passed+failed`, `passPct=passed/assessed*100` (zero when none assessed). The client computes results against session status overlays; API controls themselves have no status field. These mappings are simplified examples, not a compliance audit.

## Currency conversion

All cost data/aggregates stay USD. Fixed units per USD: **USD 1, EUR 0.92, SEK 10.55, GBP 0.79**. Convert once at display time: `converted=usd*rate`; never aggregate rounded display amounts. Unknown/case-mismatched currency values normalize to USD. `cur` is a display-only URL parameter and is not sent to the read API.

`fmtMoney` uses `Intl.NumberFormat('en-US')`, default zero decimals, explicit currency, and optional sign; negatives use a Unicode minus. Compact formatting uses one maximum decimal. Report CSV/print output formats money for display; JSON retains USD numeric values with display-currency metadata rather than rewriting the underlying totals. Rates are not live FX.

## Invariants checked by tests

The suite is an implementation regression check, not proof of real-world correctness. Numeric comparisons use precision tolerances where sums can differ in floating-point order.

| Invariant | Test file(s) in `src/test` |
| --- | --- |
| Provider/service-category/team totals and Explorer grouping equal Overview spend for matching filters | `aggregate.test.ts` |
| Resources inventory count and period total equal dashboard; monthly costs sum to monthlyTotal | `resources.test.ts`, `aggregate.test.ts` |
| Recommendation rounded group total equals Overview Savings opportunity; first-match rules avoid double counting | `savings-budgets.test.ts`, `aggregate.test.ts` |
| Drawer rightsizing uses the same saving function as recommendations | `resources.test.ts` |
| Carbon sums per region/provider/service equal total and Overview GreenOps; destination intensity is strictly lower | `aggregate.test.ts` |
| Kubernetes cluster count/cost, node/pod formulas, namespace cost sum, healthy+bad totals and determinism | `platform-ops.test.ts` |
| Budget selected-period spend and forecast equal Overview; default amount equals rounded Q3/3 ×1.05; 80/100 tone boundaries | `platform-ops.test.ts`, `savings-budgets.test.ts`, `audit-fixes.test.tsx` |
| Scenario baseline equals Overview, no-op has zero saving, and 50% RI applies 30% to shifted compute spend (migration/rightsizing output formulas are documented from code, not independently asserted here) | `platform-ops.test.ts` |
| AI context total and anomaly count/amount/change match Overview across filter combinations | `anomaly-context.test.ts` |
| Security severity totals, weighted score, Critical resolution +8, valid references, determinism and per-rule coverage | `security.test.ts` |
| Compliance passed+failed+not-assessed equals control count; unmapped controls are not assessed | `security.test.ts`, `demo-date.test.ts` |
| Demo date/history endpoint, no future history, fixed 7/30-day snooze dates | `demo-date.test.ts` |
| Report totals reconcile; integration tests are format-only; key strings are fake | `reports-integrations.test.ts` |
| USD conversion rates, currency fallback/sign formatting and active currency store | `currency.test.ts` |
| Reduced-motion mapping/session switch, error-boundary isolation and removal of obsolete budget/date constants | `audit-fixes.test.tsx` |
| Usage determinism, 184 dates ending on DEMO_TODAY, positive usage and plausible default unit-cost ranges | `realism.test.ts` |
| Exact current/previous unit costs equal spend / average users or total requests for four filter combinations × four windows | `realism.test.ts` |
| Overview, Explorer and all four report template responses have identical unit costs; default unit-cost changes differ from spend and each other | `realism.test.ts` |
| Every real zero-resource combination yields finite, non-negative-zero numeric fields across all filter-aware aggregates and simulator results; zero-day usage fallbacks are safe | `realism.test.ts` |

## Verification scope

Documentation was checked against current source on **4 November 2026**. This documentation-only rerun (`bun run test`) passed **172 tests across 13 files**. The automatic build log reports `build OK` at **09:36:28 UTC**. Manual builds and separate typechecks were not run under the workspace rules; the automatic build is not claimed as a standalone typecheck. No application source, data, styling, routes or tests were modified for this documentation refresh. A compatible production HTTP backend, successful Gateway generation, blanket secret-rejection guarantees and real cloud/report delivery were not verified; cloud/report delivery and production authentication are not built.

## Fern score and daily briefing

Read-only deterministic builders in `src/data/insights.ts`, exposed by the typed API, reuse existing aggregates without changing totals.

- **Waste:** clamp(100 − idleWaste / selectedSpend × 500, 0, 100). At 20% waste the score is zero. Idle waste retains the existing monthly aggregate; spend retains the selected window. This intentionally follows existing aggregates rather than silently normalizing either value.
- **Security:** the existing filtered weighted security score, clamped to 0–100.
- **Budget:** forecast utilization = shared end-of-month forecast / default company monthly budget. Score is 100 through 90% utilization, linear between 90% and 130%, and zero at/above 130%: clamp((1.30 − utilization) × 250, 0, 100). The amount is the existing rounded Q3/3 × 105% default. A zero amount with spend gives zero score.
- **Anomalies:** clamp(100 − 25 × existing active anomaly count, 0, 100).
- **Fern:** round(0.35 × waste + 0.25 × security + 0.20 × budget + 0.20 × anomaly). No resources or nonpositive spend returns null for all scores, displayed as `—`. No NaN/Infinity is serialized.

The “What affects your score” drawer documents all four rules, weights and existing destination tabs. No source aggregate or demo-session action is mutated. Like the existing read APIs, this assessment uses the default aggregate state, not session-only budget/status overlays.

Briefing rules, in stable order (one entry per rule, skipped when unavailable):
1. Biggest absolute cost delta among Overview movers (increase or decrease); figure is abs(delta), with the previous-period comparison and the workload name. Ties use resource ID. Link: Cost Explorer → Compare periods.
2. Largest saving group from `buildSavings().items[0]`; figure is its monthly saving. Link: Recommendations → Open.
3. Largest forecast excess among existing built-in budget scopes (All, AWS, Azure, Platform, Production), with positive default amount and forecast > amount. Figure is forecast − defaultAmount, not selected-period spend. Ties use scope key. Link: Budgets → Budgets.
4. Count of Critical Open/In progress security findings. Link: Security → Findings.
5. Greatest estimated reduction among the existing greener-region suggestions; figure is the unchanged reductionTons for the selected window. Ties use resource ID. Link: Sustainability → Greener regions.

Sentence templates contain one `{figure}` token and no separately generated numeric claims; the UI substitutes the shared money/count/emissions formatter and shows the same formatted figure beside the sentence. All API money stays USD; currency changes affect only presentation. Narrow selections may yield fewer than three insights rather than inventing missing data. No resources returns no insights; if no rule applies the card says “Nothing needs attention”. The briefing is a deterministic demo assessment, not live monitoring or AI generation. Regression coverage: `src/test/insights.test.ts` checks formulas, boundaries, empty fallbacks, reconciliation, sentence figures and repeatability.


## Commitments, team showback and notifications

All three are pure read projections in `src/data/workspaces.ts`; none edits history, Overview savings or existing totals.

### Commitments
Eligible services: EC2, Azure VM, GCP Compute, EKS, AKS, GKE. Provider order AWS/Azure/GCP uses independent Mulberry32 seeds `20261012 + providerIndex`. First draw sets coverage: round((0.35 + (draw−0.5)×0.10)×10000)/100 percent, a nominal 35% with ±5 percentage points. Second draw sets utilization: round((0.75+draw×0.25)×10000)/100 percent. Third draw sets daysRemaining=15+floor(draw×166), expiration=DEMO_TODAY+daysRemaining, expiringSoon iff <=30 days. Parameters stay stable across filters, while covered amounts reflect only filtered eligible inventory.

Headline eligible spend uses selected-period totalOf; committed spend sums each provider's selected spend × coverage/100; coverage=committed/eligible×100 (zero when unavailable). Row amounts use last-30-day monthlyCost. Stable monthly baseline sums min(monthlyCost, lowest daily amount of last 30 days ×30) for non-idle eligible resources. Uncovered stable=stable×(1−coverage/100); estimated monthly saving=uncovered×30%. For an explicit illustrative payment assumption, upfront=one month uncovered×70%, break-even=upfront/monthly saving (2.33 months with this model). Zero-saving proposals are skipped. This is not real commitment pricing or a purchase workflow, and new projected savings are not added to existing recommendation totals.

### Team showback
Team current spend, previous spend and change use `buildExplore(...,team)` rows unchanged; summing visible teams equals total spend under identical filters. With All, Platform/Data/FinOps/Media are returned; a specific global team narrows the list. Resource rows use the same filtered Resources builder; top three sort descending monthlyCost. Trend is the team's filtered daily dashboard series. Budget amount=round(scoped Q3 spend/3×1.05), usage=shared EOM forecast/budget×100 (zero numeric fallback, UI dash for unavailable budgets). No session budget edits change defaults. Team detail URLs retain global filters and use the same `/teams` DTO. Showback CSV exports each visible team's exact USD spend, previous spend, budget, forecast and usage alongside display-formatted spend.

### Notifications
Fixed order: anomalies, budgets, security, recommendations. One row per shared detected anomaly, one per Open/In progress security finding, one per saving group. Built-in budget keys are All:All, Provider:AWS, Provider:Azure, Team:Platform, Environment:Production, matching existing default cards. A scope emits a row if defaultAmount>0 and forecast/defaultAmount>=80%; use only highest crossed threshold (100% if forecast>=amount, otherwise 80%), not both. Figures are the source monthly anomaly impact, forecast, count=1 for a finding, or monthly group saving. Source IDs and type form stable notification IDs (budget also includes threshold). Dates are not invented.

No resources means zero notifications, including account-level security rows. Read flags are ID-keyed in the existing in-memory session store, never localStorage; mark-all affects the current filter's notification IDs and preserves other read flags. The bell unread count uses the exact same filtered DTO and read map as the page. Session-only remediation/status changes do not mutate source read aggregates. Tests in `workspaces.test.ts` cover bounds, dates, 30% discount, break-even, team reconciliation, source notification counts, deterministic output, read behavior and empty fallbacks.


## Model Insights — deterministic demo only

`src/data/ml.ts` is a pure TypeScript implementation, called by the typed API. No ML library, real training, artifact or deployment. All calculations are read-only; Active anomalies and financial totals are unchanged. Group filtered resources by provider + named service, sum their daily costs, and retain the history through `windowOf(range).end`. Detection displays only the selected window; fitting uses earlier data (no future leakage). Forecast uses the history available at that end and projects 14 days forward. Telemetry covers the last 30 days ending there, independent of how short the selected display window is.

### Configurations
| Version | Window | Alpha | Sensitivity k | Illustrative trained date |
| --- | --- | --- | --- | --- |
| v1 | 28 | 0.30 | 4.5 | 2026-07-29 |
| v2 | 42 | 0.20 | 3.5 | 2026-08-19 |
| v3 (default active) | 56 | 0.30 | 3.0 | 2026-09-09 |
| v4 | 84 | 0.15 | 2.5 | 2026-09-30 |
Dates are DEMO_TODAY −75 +21×versionIndex days. Active configuration is labelled Production (demo only); v4 is Staging unless active, other inactive versions Archived. Promotion/rollback share the in-memory session store and affect all four version-keyed queries. No persistence or real deployment.

### Detection and forecast
Baseline uses preceding 14 observations: population standard deviation, |actual−mean|/std >3. Constant baseline flags differing actual values. Both detectors require 14 earlier days. Seasonal model uses up to windowDays earlier observations: weekday offsets = weekday median − overall median; deseasonalize by subtracting offsets, initialize level with first value, then level = alpha×value +(1−alpha)×level. Expected = max(0, level + weekday offset). Spread = max(1.4826×MAD of deseasonalized observations, 1%×mean cost, 0.01 USD). Expected band = [max(0,expected−k×spread),expected+k×spread]. Actual outside the band means a model flag.
Score=clamp(|actual−expected|/spread×10,0,100). Distance=max(low−actual,actual−high,0). Confidence=clamp(distance/(distance+spread)×100,0,100): a heuristic, not correctness probability. Severity: High score≥70, Medium≥40, else Low. DetectedBy is model/baseline/both, with counts that sum to table rows. Baseline-only items can be inside the model band and have zero model confidence.
Forecast=nonnegative last fitted level + weekday offset. Future half-width=k×spread×sqrt(1+horizonDay/7); baseline=last seven observations mean. Backtest withholds last 14 observations before fitting, uses fixed-origin predictions with no feedback from held-out values. MAPE=mean(|actual−prediction|/actual)×100 for positive actuals; no valid actuals yields zero. Bands are not calibrated confidence intervals.

### Synthetic evaluation
Mulberry32 seed 20261012; six series ×365 dates ending DEMO_TODAY. Service level=100+35×serviceIndex, Sunday −22%, other weekdays +6%, linear trend 0.0002×dayIndex, uniform ±5% noise. After generating all base values, inject exactly 20 single-day anomalies with seeded series/date and multiplicative magnitude 1.3–3.1; indices 90–359, same-series events at least eight days apart. Parameters differ by version and metrics are recomputed, not hardcoded. Score predictions only on indices 90–364 after warm-up.
A same-service prediction within ±1 day of an injected event is a hit, matched once per prediction/event in chronological order; duplicate alerts count as false positives. Precision=hits/predictions, recall=hits/20, F1=2PR/(P+R); zero denominators yield zero. Baseline evaluated identically. Synthetic metrics do not establish real-world accuracy; baseline may outperform the seasonal demo model.

### Planned pipeline and monitoring
Eight seeded runs start at DEMO_TODAY −3×runIndex days, cycle candidate v1–v4 and schedule/push/manual triggers. Seed 20260912 supplies stage durations (5–119s). Quality gate: candidate F1≥active F1−0.02 AND candidate recall≥0.70. Fail at Quality gate skips Package/Deploy/Monitor; earlier stages are illustrative Passed. Run gate status always comes from computed registry metrics, not manual labels; recomputed when active model changes.
Latency p95=8–20ms from the same PRNG after durations: simulated, not measured. Daily flags count model detector flags on each filtered provider/service, over last 30 days at selected period end. Drift compares the preceding configuration-sized training window (ending before last 14 days) to last 14 observed costs: abs(meanRecent−meanTraining)/max(sqrt((varianceTraining+varianceRecent)/2),abs(meanTraining)×0.01,0.01). Display maximum across services and each score. Warning and Retrain recommended only when >0.5 (not ≥). Constant/empty windows remain finite; identical windows yield zero.

`src/test/ml.test.ts` covers reproducibility, one-to-one metrics, gate pass/fail/boundaries, drift, promotion/rollback, filtered spend reconciliation, warm-up, bands, flags/gates and safe zero-resource values. The production GitHub Actions / ML.NET / Docker / Terraform pipeline is planned, not running.

## Anomaly workflow, audit log and demo roles — session-only demo

Sources: [`src/data/anomalies.ts`](../src/data/anomalies.ts), [`src/data/audit.ts`](../src/data/audit.ts), [`src/lib/workflow.ts`](../src/lib/workflow.ts), [`src/lib/permissions.ts`](../src/lib/permissions.ts). Nothing here is persisted or sent; a reload restores the default state.

### Anomaly investigation
- The list is the existing rule-based detector output (`detectAnomalies`: last 3 days at least 50% above the prior 14-day baseline). No anomaly is added or removed and no amount changes.
- **Severity** = share of impact in the filtered total spend (`overview.totalSpend.value` for the selected period): High when `impact × 100 ≥ totalSpend × 5`, Medium when `impact × 100 ≥ totalSpend × 1`, otherwise Low. Zero, negative or non-finite spend or impact gives Low.
- **Age** = whole days from the first detected day to `DEMO_TODAY`; `detectedAt` is that day as an ISO date.
- **Status** New, Investigating, Resolved or False positive; default New. **Assignee** is a member id from Settings › Team members, default unassigned.
- **Active anomalies** = anomalies whose status is New or Investigating. In the default state this equals the detector count. The same projection feeds the Overview KPI, banner, anomaly card and trend sentence, the Budgets & Alerts count and sidebar badge, Notifications and the bell, the Fern score anomaly input (`100 − 25 × active`), the AI analyst picker and the executive report's `activeAnomalies` total. Cost-trend markers stay, because they show what was detected.
- **Comments** are trimmed, limited to 500 characters and listed newest first with the demo user and timestamp.
- **Timeline** = the detection event followed by status changes, assignments and comments, oldest first.
- **Timestamps** never read the real clock: session event *n* is stamped `DEMO_TODAY` 09:00 UTC + *n* minutes.

### Audit log
- Ten fixed seeded events, 1 to 13 days before `DEMO_TODAY`, labelled "Demo history", so the log is never empty.
- `recordAudit` appends exactly one event for: anomaly status change, anomaly assignment, anomaly comment, budget created, budget deleted, recommendation status change, report generated, role changed (demo role or a member's role). Unchanged values and blocked actions write nothing.
- The table and the CSV export are built from the same rows; cells starting with `=`, `+`, `-` or `@` are prefixed with `'` in the CSV.

### Demo roles
| Action | Viewer | Editor | Admin |
| --- | --- | --- | --- |
| Read everything, export, generate reports, own profile and appearance | yes | yes | yes |
| Anomaly status/assignee/comments, budgets, recommendation and finding statuses, alert rules, integrations, report schedules, workspace settings, cost allocation, notification preferences, model promotion and rollback | no | yes | yes |
| Settings › Team members, API keys, member role changes | no | no | yes |

`can(action)` is the single check. Controls are disabled with a "Requires Editor role" or "Requires Admin role" tooltip, and every action also checks `can` in code. The demo role switcher itself is always available so the demo cannot lock itself; switching is recorded in the audit log. Default role: Admin.

### Invariants checked by tests (`src/test/workflow.test.ts`)
- Active anomalies equals New plus Investigating, equals the existing count in the default state for several filter combinations, and moves identically on Overview, Budgets, Notifications, Fern score and reports when a status changes; money totals do not move.
- Severity is correct at exactly 1% and 5% and returns Low without NaN, Infinity or negative zero for zero-resource filters.
- Every workflow action writes exactly one audit event with the right action and target; no-ops write none.
- `can` matches the table for every role and action; blocked actions leave the session state untouched when called directly.
- The timeline is chronological; the audit CSV has the same rows as the table.
