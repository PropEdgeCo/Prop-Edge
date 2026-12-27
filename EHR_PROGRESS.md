# EHR engine replacement • v2

Base 35f3d25d, after PR 50. Work on feature/ehr-engine-v2. No deployment, paid activity or sportsbook access.

## Audit complete
- Traced line-model.js, props.js, slip-research.js, ehr.js, research.js, propline.js, scripts/forward.js, scripts/validate.js and versioned shell. The legacy estimate is the recent five-game mean gated by in-sample absolute error vs last game. The other EHR dashboard tests derived thresholds. Neither justifies sportsbook probabilities. Retain as historical controls only.
- Reuse scripts/ehr_data.py, historical scoring utilities, prior distribution research and verified regular-season logs. NFL nflverse CC BY 4.0 and NBA Eoin Moore CC0 per SOURCES.md. No price archive, contemporaneous lineup, reliable minutes/pace, positional defense or consistent prior-year snaps/red-zone coverage. Do not infer unknowns. Corrected logs and current indexes imply survivorship/revision risk.
- Gate specified before fitting. Fit previous season, calibrate residuals on its last quarter of eligible dates. Select on early current season, evaluate once on dates from Nov 21 NBA or Nov 1 NFL. Require 100 fitting, 30 residual, 75 validation and 100 later cases, ten distinct test dates, improvement in test MAE vs last game, season and L5, distribution error below empirical L10, and 80% interval coverage between 70% and 90%. No public threshold percentages until separately validated on prospective, licensed, timestamped sportsbook outcomes. These are conservative release criteria, not model weights. Test dates overlap previous experiments, so prospective confirmation remains necessary.
- Next steps in order: points, rebounds/assists/combos, NFL yards, remaining catalog, production UI replacement, regression and PR.

## NBA points evaluated
- Bayesian ridge with empirical errors selected by validation. Fit/calibrate/select/test 15,220 / 5,876 / 4,328 / 3,646. Held-out MAE 4.602 vs L5 4.746, season 4.512. CRPS 3.179 vs 3.327 and coverage 85.27%. Fails the predeclared season comparison. Keep off the public projection cards. Next prospective data must be independent.
- Reproduce with scripts/ehr_train.py 1. Trained results cached under data/ehr-v2. XGBoost CPU 3.1.3 installed locally only. Continue through groups 2–5 in order.
## Group 1 • training results
Counts in order are fit, residual calibration, validation and test.
- points bayes/empirical [15220, 5876, 4328, 3646] Held-out error or coverage gate failed

## Group 2 • training results
Counts in order are fit, residual calibration, validation and test.
- rebounds ensemble/empirical [15021, 5697, 4252, 3573] Nonlinear scorer pending portability checks
- assists bayes/empirical [13421, 5171, 3886, 3161] Held-out error or coverage gate failed
- points_assists ensemble/empirical [15143, 5842, 4326, 3626] Nonlinear scorer pending portability checks
- points_rebounds ridge/empirical [15241, 5886, 4336, 3651] Held-out error or coverage gate failed
- rebounds_assists ridge/empirical [15208, 5844, 4301, 3626] Held-out error or coverage gate failed
- points_rebounds_assists ridge/empirical [15264, 5901, 4337, 3654] Held-out error or coverage gate failed

## Group 3 • training results
Counts in order are fit, residual calibration, validation and test.
- passing_yards ensemble/normal [102, 39, 148, 182] Nonlinear scorer pending portability checks
- rushing_yards ridge/empirical [400, 177, 531, 636] Held-out error or coverage gate failed
- receiving_yards bayes/empirical [752, 373, 1158, 1414] Held-out error or coverage gate failed

## Group 4 • training results
Counts in order are fit, residual calibration, validation and test.
- threes ridge/empirical [13376, 5131, 3768, 3159] Held-out error or coverage gate failed
- steals bayes/empirical [9159, 3390, 2598, 2113] Held-out error or coverage gate failed
- blocks bayes/empirical [4264, 1438, 1277, 1024] Held-out error or coverage gate failed
- turnovers bayes/empirical [11791, 4412, 3379, 2770] Held-out error or coverage gate failed
- offensive_rebounds bayes/empirical [9709, 3690, 2902, 2425] Held-out error or coverage gate failed
- defensive_rebounds bayes/empirical [14708, 5570, 4151, 3459] Held-out error or coverage gate failed
- field_goals bayes/empirical [15220, 5876, 4328, 3646] Held-out error or coverage gate failed
- field_goal_attempts bayes/empirical [15220, 5876, 4328, 3646] Held-out error or coverage gate failed
- three_attempts bayes/empirical [13376, 5131, 3768, 3159] Held-out error or coverage gate failed
- twos_made bayes/empirical [14758, 5655, 4258, 3528] Held-out error or coverage gate failed
- twos_attempted bayes/empirical [14758, 5655, 4258, 3528] Held-out error or coverage gate failed
- free_throws ridge/empirical [9861, 3713, 2899, 2341] Held-out error or coverage gate failed
- free_throw_attempts ridge/empirical [9861, 3713, 2899, 2341] Held-out error or coverage gate failed
- steals_blocks boost/empirical [12157, 4527, 3528, 2850] Nonlinear scorer pending portability checks

## Group 5 • training results
Counts in order are fit, residual calibration, validation and test.
- attempts ridge/empirical [102, 39, 148, 182] PASS
- completions bayes/empirical [102, 39, 148, 182] PASS
- passing_tds ensemble/normal [102, 39, 148, 182] Nonlinear scorer pending portability checks
- passing_interceptions ridge/empirical [102, 39, 148, 182] Held-out error or coverage gate failed
- carries bayes/empirical [400, 177, 531, 636] Held-out error or coverage gate failed
- rushing_tds bayes/normal [400, 177, 531, 636] Held-out error or coverage gate failed
- targets ridge/empirical [752, 373, 1158, 1414] PASS
- receptions bayes/empirical [752, 373, 1158, 1414] PASS
- receiving_tds bayes/empirical [752, 373, 1158, 1414] Held-out error or coverage gate failed
- passing_rushing_yards forest/empirical [381, 168, 519, 622] Nonlinear scorer pending portability checks
- rushing_receiving_yards bayes/empirical [861, 417, 1308, 1557] Held-out error or coverage gate failed
- passing_rushing_receiving_tds ridge/normal [247, 94, 337, 381] Held-out error or coverage gate failed
- def_sacks None None No previous-season training records
- def_tackles_solo None None No previous-season training records
- def_interceptions None None No previous-season training records


## Distribution and interface checkpoint
- 39 market audits, 36 held-out evaluations. Four passed the experimental stat gate (NFL attempts, completions, targets, receptions). None qualified for public threshold probabilities. Every nonlinear winner also fails a statistical check. No production tree runner needed.
- Public pregame freeze on Dec 20 produced 448 NFL records. Local private validation includes 4,525 NBA and 1,379 NFL linear model forecasts outside the repository. No prospective outcomes yet. Only public, approved markets use the automatic workflow.
- Shell v52 uses the same versioned pregame lookup on profiles, slips, comparison, matchup, cheatsheet and lab screens. Legacy dashboard explicitly archived. Unsupported markets retain price and historical evidence. Next verify simulations, public ledger integrity and cross-browser behavior.

## Reproduction checkpoint
- Verified 64,925 later player-market cases for 30 portable models against cached errors, coverage, distribution scores, Brier, log loss and calibration. Bootstrap intervals include zero improvement against season averages for all four experimental releases. See data/ehr-v2/replay.json. No claims of reliable advantage.
- 5 standard library tests and 3 numerical tests passed. Seed 48, 10,000 draws per line, largest discrepancy at the 448 frozen medians was 1.07 percentage points. Published summary uses exact discrete integration.
- Targeted desktop suite 30/30. Lookup matched 448/448 with changed fixture negatives. Chromium axe and overflow checks on the NBA comparison dialog clean at 320, 390, 430, 820, 1440. First full run started before prior-year history loaded in a new fixture test. Isolated corrected test passed. Full CI required before review.

## PR #51 • integration verification
- Browser audit on the Dec 20 snapshot confirmed matching EHR attempts and completions for Jared Goff and Joe Burrow in the 320px comparison table. Goff's attempts mean was 29.67 with 27 distinct simulated outcomes. The profile correctly left the book price empty. No automated axe violations in the expanded profile or horizontal overflow.
- Fixed the profile label for current versus expired reference lines and loaded the snapshot alongside player history. All three affected desktop cases passed including alternate thresholds. Local history audit, history tests, injuries, publication, touchdowns and 19 Worker tests passed.
- [PR #51](https://github.com/PropEdgeCo/Prop-Edge/pull/51) tracks final clean CI, including Android and WebKit. Follow its head checks for the definitive result. Physical-device review, later prospective outcomes and approved rollout remain open. No provider or infrastructure changes needed.

## Player-first correction • pe2.1 preflight
- Main 65df6623. The 19:06 UTC job on Dec 20 succeeded. It could only freeze events inside 24 hours and could only grade on a later Eastern date. At that point Dec 21 evening games were outside its window. NBA was entirely blocked by model qualification, independently of scheduling.
- Keep pe2.0 releases frozen. Evaluate calibrated historical baselines for failed priority markets using the same dates and point gates. Compare season, recent 20 and calibrated low-dimensional regressions using validation MAE, with residuals from prior-season calibration. Keep test days fixed. This is a follow-up study on previously seen dates. Require new prospective evidence for claims of superiority.
- Evaluate over/under/push at pregame L10 median and bracketing thresholds. No public threshold probabilities pending independently licensed, prospective sportsbook testing. Record timestamped public snapshot selections separately and preserve unresolved cases. Never convert gold stat estimates to percentages.
- Seasonal baseline trial completed for 19 priority markets. Three new NFL gates passed. NBA early validation includes short season histories while training needs at least 10 games. To avoid this mismatch, separately test one NBA residual calibration limited to players with 10 current-season games. Fit season error as a function of season level, current-season attempts and recent activity deltas, form, variance, venue, rest and opponent. Keep all existing error, chronological and coverage gates. No further selection on later dates. Document shared evaluation dates as exploratory.

### Player research milestone · Dec 21 2026
- 19 primary baseline trials and 8 NBA role trials completed. NFL receiving yards, passing TDs and combined passing/rushing/receiving TDs qualified alongside the four prior markets. NBA points test MAE 4.606 versus season 4.512, restricted role 4.698 versus 4.618. All NBA models remain withheld. No percentage release.
- Froze 62 upcoming NE at KC estimates, graded 396 of 448 previous forecasts. 52 still lack a verified grade. Added six daily runs, next-game selection, and separate actual-line observations on committed pregame snapshots. Zero qualifying prospective line snapshots before deployment.
- Player-first view, team/position/stat filters, profile return, line selection and separate Accuracy tested. Desktop targeted EHR/builder 20 passed. WebKit preview 320/390/430/820/1440px fit, axe on both 390px previews found no violations. Physical iPhone and post-merge publication still require verification.
- WebKit iPhone targeted 3/3, publication and quote checks 6/6, simulation 3/3, audit 114 matched and 396 graded/archived. See docs/verification/v53 for screenshots, decisions, roll-off limits and reproducible commands. Full regression tracked on the PR.
- PR #52 first regression found an NBA roster issue in both browsers (269 passed, 2 failed). Reproduced Luka hidden by the previous game's starter filter. Default NBA search now uses the entire team and restores the previous role on clear. Explicit role and position choices stay active. Also verified a real 24+ attempts alternate in WebKit, add, chart return, same selection and remove. Two independent script reruns matched all 27 trial objects and each other byte-for-byte.

### Independent NBA extension · protocol before evaluation
- #52 merged at 3923332a, forward run 50806074607 succeeded. Earlier trials repeatedly used 2026 dates. Use the existing CC0 source's separate 2021–25 seasons. Train on 2021–23, calibrate residuals on 2023–24 through Dec, validate on Jan–Apr 2024, test once on the full 2024–25 regular season. Require ten prior appearances this season. No prior-season carryover. Require the same pe2.0 release thresholds. No test-based tuning.
- Fit a season-anchored residual regression for the eight priority NBA stats. Use season and recent form, workload proxies (attempts, free throws, assists, rebounds and turnovers), opponent, rest and variance from prior appearances. Compare ridge penalties on validation only. Fit empirical residual distributions, test fifth-order L10 and ±0.5 thresholds. Count stats use the existing pe2.0 integer grid. Do not release sportsbook percentages from historical thresholds.
- Replace rolling-only quote tracking with retained observation pointers to eligible pregame commits and cumulative grading. Do not archive raw odds.

### v54 · Independent season study and publication
- Verified merged v53 Pages against 7ddf8018 (sw.js, index.html, ehr.js and NFL ledger byte matches). Desktop, Pixel and iPhone emulation displayed both leagues and opened builder. WebKit confirmed active v53 cache. Main tests and publication passed.
- Reconciled 4,854 labeled regular-season games. 66 NBA Cup labels in 2023–24 excluded. Seven NBA stat models passed the predeclared gates. Three-pointers failed. The Dec 21 run produced 1,800 eligible forecasts, 265 players, 10 fixtures. All forecasts matched browser lookup. No forward NBA grades yet.
- Preserve first eligible quote by revision, replay delayed results for 14 days, retain daily aggregates and report unique player-games separately. No licensed qualifying quote observations yet. Do not publish PE EHR percentages without independent evidence.
- WebKit screenshots and reproducibility in docs/verification/v54. Audit 1,800 NBA + 114 NFL ungraded, 396 prior NFL grades. Publication tests 8/8 and simulation 3/3. Target player test passed in all three projects. CI, prospective outcome monitoring and post-merge v54 verification remain.
- Training rerun produced a byte-identical season.json. WebKit real FanDuel 30+ NBA alternate preserved the same stat and exact selection on profile return, then removed cleanly. Production v53 Chromium activated and reloaded offline with the environment CA in a temporary test profile. The first #53 regression caught the new projection displacing the historical comparison row in all three browser projects. Keep each historical stat first, followed by its own dated projection. No historical assertion changed.

### Dec 27 game-day audit

Reconciled the refreshed 96c14a1d snapshot with real browser logs at 14:36 UTC. Matchup counts after exact Out and played-date checks are 521 NFL and 2,249 NBA. Preserved frozen rows for grading. No model, probability gate or calibration changes. See [v66 reproduction](docs/verification/v66/README.md) for the optional as-of audit and limitations. Verify the automatic post-refresh job and migrated clients after owner approval.


### Production stability audit

- The Games matchup disclosure only rechecked projection eligibility on a toggle or injury report update. An open disclosure could retain an expired estimate past kickoff. The disclosure now schedules a redraw at the first visible kickoff and rechecks the same player, team, history and report gates. The shared model gate rejects inconsistent opponents and the NBA matchup index withholds rows for ambiguous player IDs.
- At 15:30 UTC the public Pages EHR ledgers for both leagues matched the checkout byte for byte. Applying browser eligibility against the published records withheld 10 NBA rows and 3 NFL rows, leaving 2,249 NBA rows across 12 fixtures and 521 NFL rows across 9 fixtures. Seven statistical markets per league are released under the existing gates. All expected-hit probabilities remain withheld.
- `node scripts/audit-projections.cjs` matched 4,102 NBA and 656 NFL forecasts at issue time. `python3 scripts/audit-history.py` reconciled 36,888 NBA and 15,916 NFL player game records against 465 and 230 team-pair finals. `python3 scripts/test_ehr_v2.py` passed 8 tests. `python3 scripts/quality-data.py --as-of 2026-12-27T15:29:00Z` passed 35 model studies, three line thresholds and three negative controls. These checks cover internal consistency against the published archives. They do not independently verify every box score or establish predictive accuracy at sportsbook thresholds.
