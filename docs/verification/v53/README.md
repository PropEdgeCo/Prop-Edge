# Player research · v53

[WebKit NFL phone](NFL390.png) · [NBA phone](NBA390.png) · [NFL desktop](NFL1440.png) · [NBA desktop](NBA1440.png)

These are pre-merge WebKit previews with local branch assets and public Worker responses on Dec 21. Prices are time-specific. The roster is the most recent recorded team, never a confirmed lineup. Photos require existing coverage. Open EHR, select the game, filter by team, position or category and choose a book threshold. The player chart and add/remove controls use the selected quote. The projection stays in the stat's units. Accuracy contains the validation details.

## Reproduction and release decision

Use source data at 65df6623 and this branch's scripts with the pe2.0 training environment (see EHR_V2.md). Run python3 scripts/ehr_baselines.py and compare data/ehr-v2/baselines.json. Run python3 scripts/test_ehr_v2.py, python3 scripts/test_ehr_simulation.py, node scripts/audit-projections.cjs and npx playwright test --retries=0. The forward workflow uses only Python's standard library and git with existing data.

Keep the pe2.0 chronological fit/calibration/validation/test splits per market. Select by validation mean absolute error (MAE). Compare season, recent 20, pooled and robust regression using past form, workload, opponent and context where available. A separate NBA trial models season residuals after ten current-season observations. Scale historical calibration residuals by volatility, quantize 200 equal masses and integrate them exactly. No invented injury or lineup inputs. Reuse of prior test dates makes this follow-up exploratory. Differences are small and need fresh prospective confirmation.

| Trial | Test player-games | MAE | Season MAE | Stat release |
|---|---:|---:|---:|---|
| NFL receiving yards |1414|18.178|18.346|Yes|
| NFL passing TD |182|1.027|1.044|Yes|
| NFL passing + rushing + receiving TD |381|0.836|0.853|Yes|
| NBA points |3646|4.606|4.512|No|
| NBA points, role subset |3296|4.698|4.618|No|

All three new releases use calibrated recent-20 baselines. Existing attempts, completions, receptions and targets retain their prior models. No NBA market qualified. Each release must beat last game, L5 and season MAE, beat empirical L10 distribution error, have 70–90% interval coverage and meet existing date and sample minima. Existing four releases remain frozen. These checks qualify a projected stat only.

For research thresholds use the fifth ordered value of ten prior games and ±0.5. Score over, under and equal separately against realized outcomes. See thresholdStudy in the generated artifact. Real sportsbook study uses first eligible pregame git observation per exact selection within a rolling 72-hour window (up to 128 commits in Actions). It requires an already committed forecast, matching fixture, player and team, and a current standard numeric quote. Excludes binary/milestone formats. Pushes are separate and scored probabilities condition on a decision. Reported counts include related alternate lines, not independent games. Aggregates roll off, git history retains prior reports. Delayed data can miss the window. No qualifying real-line sample at preflight. No public PE EHR percentages or profit claims.

Forecast runs every four hours at minute 23 UTC, on model publication and on manual dispatch. Only the next confirmed game inside 24 hours is eligible. Scheduling delays, stale histories, incomplete identities, withheld models and unconfirmed times can leave gaps. No new upstream job or service. Verify the next main workflow and the service worker after approved merge.
