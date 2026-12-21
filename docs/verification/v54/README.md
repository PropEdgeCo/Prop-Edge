# NBA projection extension · v54

[WebKit phone](NBA390.png) · [Wide layout](NBA1440.png). Pre-merge previews with public quote requests. The line shown is time-specific. Participation is conditional, with no confirmed lineup assumed.

## Independent sample

The protocol in 5c89dd57 precedes model evaluation. Use the existing [Kaggle dataset](https://www.kaggle.com/datasets/eoinamoore/historical-nba-data-and-player-box-scores), verified CC0 metadata. The local input snapshot predates this trial. Extract the two CSVs without extensions into a private temporary directory. Input SHA256 values follow.

- Games 115cb1ef7fd2cac27a34ab3d54aa05817bfebda04ca96a6746e4ad436f123119
- PlayerStatistics 38484ed3ecd715a61b2c3aa1abac25d58d88746c1897127c4ca1795c679a9a04

With scripts/ehr-requirements.txt installed, run from the checkout in a disposable worktree. New source revisions may change results. No upstream credentials needed.

    python3 scripts/ehr_archive.py /tmp > /tmp/pe54archive.json
    OPENBLAS_NUM_THREADS=1 python3 scripts/ehr_season.py /tmp/pe54archive.json
    git diff --exit-code data/ehr-v2/season.json
    python3 scripts/ehr_publish.py
    python3 scripts/ehr_lines.py
    python3 scripts/test_ehr_v2.py
    python3 scripts/test_ehr_simulation.py
    node scripts/audit-projections.cjs
    npx playwright test --retries=0

Team scores reconcile for 4,854 games. Exclude the 66 separately labeled Cup games. Require ten previous same-season appearances. Estimate deviation from season average via ridge fitted on 2021–22 and 2022–23 using past workload, form, opponent, venue, variance and rest. No assumed minutes or unreported injuries. Calibrate empirical residuals on Oct–Dec 2023 and choose the penalty by validation MAE on Jan–Apr 2024. Hold out 2024–25. Use the pe2.0 count, error, coverage and distribution gates, including a strict win over season, L5 and last game. Store results and calibration tables in data/ehr-v2/season.json.

| Stat | Player-games | Mean absolute error | Season benchmark | Eligible |
|---|---:|---:|---:|---|
| Points |20760|4.7404|4.7915|Yes|
| Rebounds |20301|1.9738|1.9947|Yes|
| Assists |18523|1.4619|1.4627|Yes|
| Threes |18035|1.0515|1.0364|No|
| Points + assists |20588|5.2267|5.3308|Yes|
| Points + rebounds |20785|5.7009|5.8161|Yes|
| Rebounds + assists |20638|2.7042|2.7496|Yes|
| Points + rebounds + assists |20841|6.1944|6.3549|Yes|

Small gains, especially assists, can be chance. The test predates today's rosters. No current season superiority or betting advantage is established. The 200-point distribution gives exact strict over, under and equality masses for each line. Research lines were fixed at the fifth smallest prior-ten result and ±0.5. Real-line performance is separate. No market has prospective authorization for percentages.

The scheduled job runs every four hours. It observes comparison cards already committed before start, with exact identity and a maximum 15-minute validity window. Discovery covers recent 72 hours within checkout history. Daily commit pointers allow regrading for late arrivals on the same lines without storing raw quotes. Preserve totals after closure, count alternate lines separately from unique player-games and leave unresolved outcomes ungraded. No binary or milestone conversion. A missing git object or unavailable origin can delay grading. NBA distributions move to dated archives after three days if settled, or after 15 days unresolved. Player pages keep recent records while Accuracy includes archived counts. The 2026 season is explicitly scoped. Revalidate before next season. Use a fresh cache version for any rollback.
