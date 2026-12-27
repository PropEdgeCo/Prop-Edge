# December 27 game-day audit

All games use the Eastern calendar date. Measurements refer to the pregame slate on December 27, 2026. Public site checks used v65. The screenshots and corrected counts are for the v66 candidate on the same public data at `96c14a1d`. These snapshots cannot establish future availability.

## Production data

- [NBA history refresh](https://github.com/PropEdgeCo/Prop-Edge/actions/runs/52122693096) advanced the last day from December 25 to 26. [Forecast update](https://github.com/PropEdgeCo/Prop-Edge/actions/runs/52122777497) and [Pages publication](https://github.com/PropEdgeCo/Prop-Edge/actions/runs/52122816625) succeeded. No Worker release or DNS change.
- At 14:40 UTC the public Worker reported current data for all 9 NFL and 12 NBA matchups, each with priced players. The separate [operator sample](https://github.com/PropEdgeCo/Prop-Edge/actions/runs/52122516254) covers multiple dates. Static book snapshots were expired. Their counts cannot be used to describe live coverage.
- The v65 matchup view included 3 Pat Freiermuth rows on CAR–PIT despite a 07:01 UTC Out report, plus 10 NBA rows behind the latest game logs for four players. The matchup view did not use the player screen's history check. The report matcher expects NFL in upper case. The candidate rechecks the exact event, active report and played date. New NBA indexes distinguish playing from a DNP. Older indexes can confirm a played date only when the player appeared in their last listing. The per-player screen still checks the actual log.
- At 14:36 UTC, the v66 checks accepted 2,249 NBA player-market rows for 333 players across 12 games and 521 NFL rows for 165 players across 9 games. Expanding every matchup in Chromium agreed with the checked sums. The frozen ledger is preserved for grading. A released estimate is a projected statistic. This change releases no EHR percentages or additional markets.

| Matchup | v65 | v66 | WebKit phone | Chromium tablet | Chromium desktop |
|---|---:|---:|---|---|---|
| CAR at PIT | 60 | 57 | [390 px](mobile-NFL.jpg) | [768 px](tablet-NFL.jpg) | [1280 px](desktop-NFL.jpg) |
| Bucks at Magic | 193 | 186 | [390 px](mobile-NBA.jpg) | [768 px](tablet-NBA.jpg) | [1280 px](desktop-NBA.jpg) |

Open Games, select the date, expand Matchup research and press Enter on PE Projections. Verified all six captures with external requests blocked, no horizontal overflow and no withdrawn rows. These are browser emulations. The screenshots contain only public Pages research.

## Sportsbook transfers

On production, selected two different games in each slip and checked that both legs still matched the displayed offers at transfer. No sportsbook account was used or wager placed.

| Book | NFL | NBA |
|---|---|---|
| FanDuel | Mobile WebKit, two market/selection pairs, copy unchanged | Desktop Chromium, two selections |
| DraftKings | Desktop Chromium, two outcomes | Mobile WebKit, two outcomes, copy unchanged |

The returned hosts were sportsbook.fanduel.com and sportsbook.draftkings.com. Installed-app opening, prefill, same-game acceptance and every alternate were not tested live. One earlier DraftKings NFL request returned HTTP 409. A different exact slip succeeded. The general conflict response does not identify its cause. Some FanDuel offers lacked transfer references. The candidate identifies those offers before selection and keeps them available for research. Changing the ranking of equivalent pairs never changes an existing leg. The five-minute transfer gate and ten-minute quote expiry remain unchanged.

## Production game board

Between 14:32 and 14:42 UTC, Chromium opened the Parlay slate on Pages and selected each game with no player search. The default market rendered priced rows in all 21 games. The initial Timberwolves–Warriors load timed out after 18 seconds, then displayed eight points rows in a new session. The cause was not established. No claim of uninterrupted availability.

- NFL passing yards had 18 visible rows across 9 games. Both books appeared for all 9 games. The passing yards model did not pass release checks, so no projection should appear there.
- Switching to receiving yards at 14:43 UTC showed both books and 6 projected statistics in 10 visible player rows across ARI–NO and CAR–PIT. Each matched the browser lookup.
- NBA points had 93 rows with 92 projected statistics. DraftKings appeared for all 12 games. FanDuel appeared for 9 in the loaded points offers including alternates. Thunder–Rockets, Timberwolves–Warriors and Grizzlies–Lakers lacked FanDuel prices in the loaded sample. Bucks–Magic had only alternate FanDuel points lines in that sample.
- These are the first groups of up to eight players loaded per matchup. An available quote is not necessarily transferable. No raw provider data, signed links or private identifiers are preserved here.

## Reproduction and release

Use the candidate scripts against the indicated data revision. The optional UTC check compares each upcoming forecast to the latest actual logs on disk and the exact designation, and fails on disagreement between the matchup and individual checks. It cannot reconstruct past reports from a newer snapshot.

```sh
python3 scripts/audit-history.py
node scripts/audit-projections.cjs
node scripts/audit-projections.cjs --as-of=2026-12-27T14:36:00Z
python3 scripts/quality-data.py
node scripts/quality-links.cjs
actionlint .github/workflows/forward.yml
npx playwright test --retries=0
```

Local history reconciliation checked 15,916 NFL and 36,888 NBA player games against 230 and 465 finals respectively. The issue-time check reproduced 4,102 NBA and 656 NFL rows on the snapshot across dates. Quality checks verified 35 model studies and 76 linked offers offline. Actionlint passed. See PR checks for final browser, accessibility, security and Lighthouse results.

After approval, verify Pages installation and upgrade to v66, the new lastPlayedDate on the next NBA publication, and the follow-up forecast job after successful data runs. Direct-publish mode uses the default branch commit at workflow dispatch and does not consume upstream artifacts. Review mode keeps the timed and manual routes. A scheduled run every four hours remains a fallback. Both league refreshes can run on merge. Revert through a reviewed PR with a new shell version if needed. No provider, Worker, pricing, DNS, secret or model-weight changes. Additional spend is $0.
