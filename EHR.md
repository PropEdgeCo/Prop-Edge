# Expected hit rate research · 19 December 2026

**Publication decision — withhold all EHR values.** There is no time-aligned archive of verified historical sportsbook thresholds, both prices, settlement rules and pregame information. The experiment below tests relative performance at reproducible research cutoffs only. No selection, payout or profit recommendations.

## Data audit

The mounted input was main 432a156c plus the start-time migration in PR 41. See [data terms](SOURCES.md) and [access restrictions](PRO_RESEARCH.md). No new provider requests. The inventory counts recorded numeric fields, including zeros. Reproduce per-field counts with the command below.

| Input | Observed coverage | Boundary |
|---|---|---|
| nflverse regular season, attributed CC BY 4.0 | 1,920 indexed players, 30,467 player games from 2025-09-04 to 2026-12-17, 62 stats across the union. 14,693 away, 14,741 home and 1,033 neutral. | Earlier history is limited to 12 fields for players in the current index. Survivorship and role changes matter. |
| NFL opportunities | 30,467 records each for attempts, targets and carries. 14,472 with offensive snaps, 496 with passing EPA, 1,487 with red-zone carries and 3,348 with red-zone targets. | Missing red-zone entries cannot be assumed to be zero. Snaps, advanced stats and depth snapshots lack consistent prior-season coverage. |
| NBA Eoin Moore CC0 archive | 677 players, 35,445 player games from 2025-10-21 to 2026-12-17, 16 fields, 17,773 home and 17,672 away. | Shot and free-throw attempts are workload proxies. No verified player minutes, possession-level pace or full usage series in the published logs. No inferred starter status. |
| Team and matchup | Schedule scores permit prior points allowed. NFL team context has passing and rushing yards allowed. Historical venue and days since last recorded appearance are available. | Season aggregates can include later games. No consistent time-stamped positional defense, team rest, participation, injury, lineup or trade archive. Do not use today's roster, statuses or full-season defense as historical features. |
| Market context | Display current exact American price as raw break-even rate with bookmaker margin. For positive odds use 100/(100+price), for negative use absolute price/(100+absolute price). | No retrospective Brier comparison to books without exact, licensed, timestamped paired observations. No price carryover on stale selections. No new redistribution rights assumed. |

Game dates establish ordering, not original publication or revision time. Historical tests use today's corrected files and are vulnerable to revisions, survivor selection and missing appearances. One player's games can span multiple seasons and teams.

## Offline experiment

Each sport and market has its own fit. Predict a strict over at a **research cutoff**, the fifth ordered value of the preceding ten appearances plus 0.5. This yields one non-integer threshold per observation, never a synthetic sportsbook quote. Require ten complete prior observations and positive relevant volume in at least five. Passing uses attempts, rush yards use carries, catches and receiving yards use targets, NBA points use shot attempts and threes use three-point attempts. Otherwise volume is the stat itself. This screen defines the experimental population and may exclude low-volume players. No same-game outcomes are features.

Train on the prior season, validate on the current season before November 1 for NFL and November 21 for NBA, then test on the remaining dates through December 17. Each split is global within the league. Earlier completed observations can enter later windows. The same players can recur. Test dates are held out from fitting and model selection. This is a chronological holdout, not a claim of statistically independent players.

Compare add-one-smoothed ten-game frequency, a normal tail based on prior sample mean and standard deviation (frequency fallback at zero variance), standardized L2 logistic regression and shallow histogram gradient boosting. Learned features are mean minus cutoff, sample deviation, change in volume between disjoint five-game windows, log days since previous appearance, home and neutral indicators. No stacking or hand-weighted confidence. Models use fixed settings in scripts/ehr.py. Choose by validation Brier score, then evaluate on held-out dates. No post-test tuning.

Lower Brier and natural-log loss are better. Ten equal-width calibration bins record counts, mean predictions and observed rates. ECE weights absolute bin gaps by count. A 1,000-draw date-cluster bootstrap estimates a descriptive 95% interval for paired Brier differences versus smoothed frequency. It preserves same-day dependence, but repeated players, small numbers of dates and multiple comparisons limit interpretation. The full JSON report includes every candidate and calibration bin. These are errors at research cutoffs, not live probabilities.

| Market | Train / validation / test | Selected | Brier | Frequency Brier | Log loss | ECE | Delta interval |
|---|---:|---|---:|---:|---:|---:|---|
| nfl/passing_yards | 141 / 177 / 180 | normal | 0.2556 | 0.2520 | 0.7054 | 0.0793 | -0.0106 to 0.0204 |
| nfl/rushing_yards | 577 / 648 / 624 | logistic | 0.2428 | 0.2486 | 0.6787 | 0.0248 | -0.0118 to 0.0002 |
| nfl/receiving_yards | 1125 / 1395 / 1387 | logistic | 0.2453 | 0.2498 | 0.6838 | 0.0262 | -0.0098 to 0.0006 |
| nfl/carries | 577 / 648 / 624 | logistic | 0.2448 | 0.2456 | 0.6860 | 0.0600 | -0.0183 to 0.0196 |
| nfl/targets | 1125 / 1395 / 1387 | normal | 0.2364 | 0.2380 | 0.6661 | 0.0706 | -0.0059 to 0.0033 |
| nfl/receptions | 1125 / 1395 / 1387 | normal | 0.2363 | 0.2356 | 0.6662 | 0.0615 | -0.0044 to 0.0052 |
| nba/points | 21096 / 4719 / 3413 | logistic | 0.2401 | 0.2489 | 0.6731 | 0.0249 | -0.0116 to -0.0062 |
| nba/rebounds | 20718 / 4636 / 3347 | logistic | 0.2368 | 0.2440 | 0.6661 | 0.0261 | -0.0098 to -0.0044 |
| nba/assists | 18592 / 4238 / 2961 | logistic | 0.2281 | 0.2346 | 0.6481 | 0.0225 | -0.0090 to -0.0040 |
| nba/threes | 18507 / 4105 / 2966 | logistic | 0.2251 | 0.2307 | 0.6414 | 0.0062 | -0.0101 to -0.0009 |
| nba/field_goal_attempts | 21096 / 4719 / 3413 | logistic | 0.2374 | 0.2502 | 0.6673 | 0.0229 | -0.0161 to -0.0091 |
| nba/turnovers | 16203 / 3673 / 2589 | logistic | 0.2218 | 0.2248 | 0.6346 | 0.0200 | -0.0047 to -0.0012 |

## Prospective protocol

The isolated batch issued 2026-12-19 14:36:43 UTC contains 3,283 forecasts for December 20–27. SHA-256 of the private file is `d58d8db76ebaaf9a5c83e6784c99e1d1468859ae2f2ad8a654041b446e75c922`. All are pending at issue. This is a workspace-only experimental file, not a durable hosted service. It contains no provider quotes. A hash identifies the file and cannot recover a lost batch. Preserve the original outside the public checkout. No results may be claimed until future data arrive.

Forecasts are frozen for the next future scheduled date of a player's last observed team only when the current listing agrees, a time is assigned, a same-day game does not intervene and all histories precede the issue day. Inclusion is conditional on appearance. It does not confirm roster availability. Score a strict over only after the game date with one exact league, player, date, team, opponent and stat match. Late, moved, missing, void or unmatched records remain unresolved without verified settlement evidence. Exclude pushes. Re-scoring reads the unchanged batch and produces a new summary, never appending duplicate outcomes. Do not pool overlapping runs. The existing public point-estimate ledger uses a different target and cannot validate EHR.

Use Python 3.12 with NumPy 2.3.5, SciPy 1.17.0 and scikit-learn 1.8.0 for offline evaluation. The website and Worker have no added runtime dependencies. In a checkout containing the scripts and schedule times, run:

```sh
python3 scripts/audit-history.py
python3 scripts/ehr_data.py
python3 scripts/test_ehr.py
python3 scripts/ehr.py > /tmp/propedge-validation.json
# To start a NEW private batch, choose a new path outside the checkout.
python3 scripts/ehr.py --freeze ../private-batch.json > /tmp/propedge-experiment.json
# After refreshing verified logs, check the original file hash and score it.
python3 scripts/ehr.py --score ../private-batch.json
npx playwright test --retries=0 tests/ehr.spec.js
```

These commands are operator-local. Never place individual probabilities, provider responses or credentials in Pages, PRs or CI artifacts. A new run on a newer dataset is a different experiment. Before exposing any estimate, secure rights to retain exact line histories, pre-register the market, population, cutoff and evaluation period, check calibration and error by sport, market, line range and season on fresh prospective cohorts, compare to historical and same-time margin-adjusted book baselines, and obtain a separate review. A single favorable retrospective result is insufficient.

## Slip interpretation

Expand **Stat breakdown** on a reviewed selection. Only the existing profile loader is used. The date cutoff excludes the current Eastern date and any games on or after the selected event. Lookbacks take the last 5, 10, 15 and 20 recorded regular-season appearances and the current season first, then remove missing stats and pushes from decisions. A recorded zero counts. Alternate thresholds and binary/milestone outcomes use the existing normalized numeric boundary and side. Unsupported periods, missing IDs and unverified history stay unavailable. The Wilson interval describes historical decisions under a simplifying independence assumption. It is not an individual prediction interval. A price change, expiry or missing quote suppresses the implied-rate display.

**Shared games** intersects exact historical dates and team pairs for the same booked event. Duplicate keys, ambiguous logs, missing outcomes and pushes cannot count as joint hits. It reports observed counts only. Shared usage, opponent, injuries and game script can move legs together or in opposite directions. Player roles can change across meetings. Neither same-player nor same-game nor mixed-event slips get multiplied probabilities. Mixed events have no validated joint model. Full charts, editing, saved picks and stale-quote checks remain in the existing flow.

## Public dashboard · v47

Home → Expected hit rate opens the aggregate accuracy and calibration report. The selector spans twelve NFL and NBA experiments. The selected model and frequency baseline are evaluated on the same held-out dates. Calibration band percentages describe groups of test cases. Small bands can be especially unstable. The public snapshot is dated December 19, 2026. Pending counts describe the original private batch at issue and are not live results.

No line-level model is approved. The gold EHR control opens an explanation and recorded outcomes for the selected book, player, side, event and normalized line. Changing the line or book creates a new control bound to the new offer. A missing or expired offer cannot supply a current implied rate. Historical counts and Wilson intervals do not enable an EHR percentage. The dashboard has no scoring endpoint or model weights.

Reproduce the archived dashboard from the original history tree using the operator environment with the dependencies listed above. Keep the private input outside the checkout. Use the original issue-day aggregate score for the frozen snapshot. Later re-scores must be reviewed separately.

```sh
archive=$(mktemp -d)
git archive 432a156c data/nba data/nfl | tar -x -C "$archive"
mkdir "$archive/scripts"
cp scripts/ehr.py scripts/ehr_data.py "$archive/scripts/"
python3 "$archive/scripts/ehr.py" > "$archive/held.json"
PYTHONPATH=scripts python3 - <<'PYTHON' > "$archive/issued.json"
import hashlib, json
from pathlib import Path
from ehr import score
batch = Path("../ehr-private/20261219.json").read_bytes()
assert hashlib.sha256(batch).hexdigest() == "d58d8db76ebaaf9a5c83e6784c99e1d1468859ae2f2ad8a654041b446e75c922"
doc = json.loads(batch)
print(json.dumps(score(doc, doc["issued"][:10])))
PYTHON
python3 scripts/ehr_public.py "$archive/held.json" "$archive/issued.json" > "$archive/public.json"
cmp "$archive/public.json" data/ehr-validation.json
```

The exporter takes aggregate reports only. It checks bin populations and weighted calibration error, and stops on settled prospective results. Future refreshes must update the snapshot date, investigate new outcomes, and undergo review. A changed dataset produces a different experiment.

## v49 distribution experiment

**Publication remains blocked for every player and every sportsbook line.** The previous classifier benchmark tested smoothed frequency, normal, logistic and boosted classifiers on derived cutoffs. Its weights were fitted, with no evidence of a hand-weighted production probability. The fifth-lowest-of-ten threshold and five positive workload observations are research eligibility choices. The old classifier cannot supply a coherent outcome distribution for multiple thresholds. The public v49 experiment is separate and adds aggregate evidence to Accuracy & calibration. The player page reports recorded outcomes only. No simulated number is a published player estimate.

### Method and audit

The input snapshot is b430abf1. Use the licensed logs and restrictions listed above. Fit each league and market independently. Require ten consecutive recorded observations with known values, venue and sufficient activity. Missing values are never filled as losses. Training uses games before September 2026 for NFL and October 2026 for NBA. The final quarter of training dates supplies out-of-fit residuals. Validation ends before November 1 for NFL and November 21 for NBA. All later games are held out of fitting and selection. These dates overlap prior PropEdge experiments and are not a pristine prospective sample. The latest inputs end on December 17 and 18 respectively.

Three candidate distributions use 200 equally weighted quantiles per case. Empirical resampling repeats each prior-ten result equally. Rounded Gaussian uses prior-ten sample variance. Linear regression learns standardized coefficients and shifts the training residual distribution to the predicted mean. Discrete outcomes are rounded, with nonnegative support except yardage. No arbitrary confidence weights. Regression predictors include mean, sample deviation, change in workload, log days since appearance, home and neutral indicators, within-season and recent deviations from mean and historical opponent residual. The latter averages eligible opposing player departures from prior means within each game date, then over up to ten prior dates. Only prior dates contribute. No prior context gives a neutral deviation. This proxy is sensitive to coverage and roles. Coefficients show conditional associations, not causal importance. No unsupported pace, lineup, injury, positional or retrospective full-season defense adjustments.

Choose the smallest validation continuous ranked probability score (CRPS) per market. Lower is better. Use exact grid masses to score held-out overs at the research cutoff. Report Brier, clipped log loss, calibration bins, absolute median error, central interval coverage, width and CRPS. Compare against the empirical distribution and smoothed frequency. Day-cluster resampling estimates uncertainty of Brier differences and band-level historical rates. Dependence across dates remains. Neither band rates nor Monte Carlo error supply individual forecast confidence. No independence multiplication.

For a private selection, use distribution(grid, line, seed=seed) on its saved grid. Use the same seed for alternates. The histogram, mean, median, discrete central 90% interval and separate strict over, under and push masses describe an appearance. A missing appearance or unknown settlement is unresolved. An integer tie is a push. The 10,000 draws approximate the grid and do not create new evidence. Model error and tail behavior remain material. No live deployment or provider calls are needed.

### Evidence

The 25,618 held-out player-market cases overlap across players and markets. Regression won validation CRPS for all six NBA markets. The NFL selected empirical rushing yards and Gaussian for the other five. Held-out NBA points Brier was 0.2385 vs 0.2492 for smoothed history. NFL receiving yards was worse at 0.2626 vs 0.2498. See data/simulation-validation.json for all markets. Central 90% coverage was only 80.8% for rushing yards. No evidence here establishes accuracy at actual sportsbook thresholds, for combined slips or against bookmaker prices.

On December 20 UTC, 1,281 future cases were frozen privately with 12,810,000 draws. All were pending at initial scoring. The average absolute over-rate difference from the grid was 0.00388 and maximum 0.0163. Keep the private file outside Pages, never upload to Actions or commit it. The workspace copy requires retention for future scoring. No automated public forecasts.

Paired research-cutoff overs on identical dates and teams gave same-player phi 0.597 for NFL receiving yards and receptions (1,387 pairs in 101 games) and 0.117 for NBA points and assists (3,170 in 175 games). Teammate values were 0.021 and 0.027, opposing player values −0.007 and 0.008 respectively. These pooled counts reuse games and obscure matchup variation. They cannot validate independence or a joint forecast.

### Reproduction

Use Python with NumPy 2.3.5, SciPy 1.17.0 and scikit-learn 1.8.0. The following commands use the checked-out snapshot. Changing inputs will change the output.

```sh
python3 scripts/test_ehr.py
python3 scripts/test_simulation.py
python3 scripts/simulation.py > /tmp/aggregate.json
python3 scripts/simulation_public.py < /tmp/aggregate.json | cmp - data/simulation-validation.json
python3 scripts/simulation_pairs.py
# Separate new issuance only, with a new filename outside the repository
python3 scripts/simulation.py --freeze ../new-private.json > /tmp/aggregate-new.json
python3 scripts/simulation.py --score ../new-private.json
```

Before releasing a market, collect permitted pregame threshold, price and settlement records, preserve an independent chronological evaluation and verify calibration, uncertainty, missing participation, alternate thresholds and subgroup stability prospectively. Never backdate a prediction.
