# PropEdge EHR • pregame distributions • pe2.0

## What the number means

The gold number is an experimental mean in the player's stat units. The gap subtracts the displayed threshold, including the actual target for a milestone. It stays independent of the selected book, side, price and alternate. A larger projected mean does not imply a majority of simulated outcomes clear a line. Past hit counts exclude pushes, while an American price gives a break-even rate that can include margin.

The original release qualified four NFL markets. Later studies qualified three more NFL markets and seven NBA markets under the existing point-projection gates. The active catalog is the `released` field in the [NFL ledger](data/ehr-v2/nfl.json) and [NBA ledger](data/ehr-v2/nba.json). See [EHR progress](EHR_PROGRESS.md) for the later model studies. Date-resampled 95% intervals for the change in average absolute error for the four original releases all contain zero. There are no public win probabilities or combined slip odds. A probability release requires a new version and predeclared prospective tests using independently licensed pregame lines, prices, participation rules, voids and settlement outcomes.

## Inputs and blind spots

The pinned source is commit 35f3d25ddbf3cca64e46b5f460dbd18e94af2886. The regular-season inputs are [nflverse and Eoin Moore](SOURCES.md), with attribution and license details in that file. The scripts read existing public files locally. No odds payload, new scraping, subscription, token, training server or private user data is involved.

- NBA has 35,695 player games across 677 indexed players. NFL has 30,603 across 1,925. Corrected histories and present-day indexes limit point-in-time fidelity. Previous-season NFL context only has 12 fields. Dates are game dates, not historical ingestion timestamps. Missing logs, inactive players and unsettled outcomes are never automatically misses.
- All 21 modeled NBA and 18 NFL markets are listed in the progress file. Three defensive series lack prior-season fitting data. Additional defensive, kicking, fumble, longest-play and period props lack matched history across seasons. Binary milestones, first-scorer events and double-doubles need different targets and participation rules. A threshold milestone on a supported count can use its distribution. Non-catalog box score fields remain historical context.
- Roster status, injury designations and lineup news cannot be reconstructed consistently before each historical game. The NFL publisher requires confirmed active roster identity, last-team agreement, a timed event within 24 hours and no matching Out designation. The UI checks current known outs. It assumes participation and cannot guarantee a starting role. Earlier seasons lack comparable positional defense, snap, red zone, minutes, usage, pace and lineup inputs. Team defensive context measures deviations from prior player form among eligible players, not a defense-versus-position rating. No injury adjustments, team-total estimates or confidence multipliers are invented.

## Estimation

1. Use prior dated games only. Require ten numeric player outcomes and workloads, positive workload in five or more, a current-season observation, and known venue. Workload is attempts, targets or carries where available, otherwise the market's own activity, a proxy that favors active players. The ordered features in scripts/ehr_features.py use the previous game, L5/10/15/20, season mean, L10 population deviation, difference of five-game means, L5/10 workload, ten-game outcome per opportunity, venue, log of one plus days since play, venue and opponent splits relative to L10, opponent's trailing ten dated mean deviations and trend times workload change. Incomplete long windows use L10. Empty split deviations are zero. Same-day opponents update together after scoring.
2. Fit on the earlier part of the prior season. Reserve its last quarter of eligible dates for residuals and nonnegative ensemble coefficients. Validate in the current season before November 21 for NBA or November 1 for NFL. Test on later dates with rolling historical inputs and fixed coefficients. Standardization and ridge penalty search stay inside training. Compare cross-validated ridge, Bayesian ridge, random forest, gradient boosting, CPU XGBoost and nonnegative blending in that order. Select the first model within one date-cluster standard error of the best validation distribution score. Importance measures the validation error increase from permuting one feature, without causal interpretation.
3. For linear forecasts compute bias plus the dot product of raw features and stored weights. Calibration residuals divide observed minus predicted by one plus the prior ten-game deviation. Fit either empirical quantiles or a Gaussian to these normalized residuals. Evaluate 200 equally spaced probability midpoints. Add each offset times one plus current deviation to the forecast, round to integer and floor counts at zero. Yardage may be negative. These residuals reflect historical variability indirectly. They do not simulate individual possessions, starting choices or injury events.
4. Each mass has weight 1/200. Use the exact mean, median, population variance and 10th and 90th quantiles. Exact over, under and push masses count strict greater, strict less and equality. Offline Monte Carlo uses the same seeded 10,000 draws for each alternate, with sampling standard error sqrt(p(1-p)/10000). This describes numerical noise only. Exact integration avoids client-side sampling cost. No independence multiplication.
5. Require 100/30/75/100 fit, calibration, validation and test cases and at least ten test dates. Require lower held-out absolute error than the previous game, L5 and season, lower CRPS than equal mass on the last ten games, and 70–90% observed coverage for the central 80% range. This is a release screen. Prior research saw overlapping dates, so prospective testing is necessary. Holdouts were not reused to tune failed markets. Nonlinear finalists all missed at least one statistical criterion and have no production scorer.

## Validation record

[Market artifacts](data/ehr-v2) contain sample counts, splits, errors, RMSE, interval width and coverage, CRPS, calibration bins, log loss, Brier score, training settings, permutation importance and baselines. CRPS is mean absolute distance to the observation less half the expected distance between two draws. Threshold diagnostics use the fifth smallest recent value plus 0.5, never a quoted line. Log scoring clips probabilities away from zero and one by 1e-8. The historical frequency control adds one hit and one miss. The v1 aggregate classification study remains [archived](EHR.md). The legacy five-game projection only enters the paired subset when its past absolute error beat repeating the prior game.

All 30 linear finalists have raw weights, bias and 200 offsets in their market JSON. [Replay](data/ehr-v2/replay.json) matches 64,925 later player-market scores. It includes the legacy subset sizes and errors, mean absolute error differences against season and reliability bands with count, mean prediction, observed frequency and 95% bootstrap limits. The bootstrap resamples 2,000 whole date blocks. Intervals can be unstable in sparse bins and do not account for all repeated players across dates. The 448 pregame forecasts from the first run had no graded prospective results at issue. Forecasts are conditional on recorded participation.

| Market | Test cases | Mean miss | Season miss | L5 miss | 80% coverage | Change vs season, 95% interval |
|---|---:|---:|---:|---:|---:|---:|
| nba-points | 3646 | 4.602 | 4.512 | 4.746 | 85.3% | +0.062 to +0.126 |
| nfl-attempts | 182 | 8.086 | 8.305 | 8.253 | 85.2% | -1.096 to +0.604 |
| nfl-completions | 182 | 5.470 | 5.640 | 5.568 | 81.3% | -0.824 to +0.473 |
| nfl-targets | 1414 | 1.718 | 1.734 | 1.751 | 85.9% | -0.054 to +0.018 |
| nfl-receptions | 1414 | 1.344 | 1.352 | 1.362 | 88.3% | -0.030 to +0.022 |

## Reproduction and operations

Run on a disposable checkout with the pinned data revision and Python 3.12. Training writes model artifacts. Never retrain a published version on changed data. Increment VERSION and shell before a new release. The first three checks below work without installing training dependencies.

```sh
python3 scripts/ehr_data.py
python3 scripts/test_ehr_v2.py
node scripts/audit-projections.cjs
python3 -m pip install -r scripts/ehr-requirements.txt
for phase in 1 2 3 4 5; do python3 scripts/ehr_train.py "$phase" || exit 1; done
python3 scripts/ehr_replay.py --verify > /tmp/pe2-replay.json
cmp /tmp/pe2-replay.json data/ehr-v2/replay.json
python3 scripts/test_ehr_simulation.py
npx playwright test --retries=0
```

For offline cutoffs run `python3 scripts/ehr_replay.py LEAGUE PLAYER_ID DATE MARKET LINE [LINE ...]` on an existing frozen record. These are unvalidated research scenarios. Do not distribute them as picks.

The existing main-only forward workflow runs the standard-library publisher at 12:23 and 18:23 UTC. Its first eligible issue time is immutable by version, league, player, date, teams and market. Grade once after the local date changes and the player's exact team, opponent, day and statistic are recorded. A missing record stays unresolved. Recheck postponed fixtures manually. The private flag stores unapproved linear research outside the checkout on a developer machine. It is not automated or uploaded. Track file growth and archive completed seasons before expanding releases.

After owner approval verify Pages shell v52, the model and slate timestamps and a new workflow run. On a release fault disable the forward schedule, remove affected release flags and regenerate the snapshots. Keep earlier forecasts and grades for audit. Roll back the shell with a new cache version and keep old scoring disabled. Do not use v1 as a fallback.
