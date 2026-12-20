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
