# Data overhaul #73

Two independently reviewable drafts preserve the production provider stack. The history draft covers phases 1–2. This draft covers phases 3–6.

## 1–2. Historical inputs

The companion history draft adds the CC BY 4.0 nflverse 2024 regular-season archive and extends the current NFL importer. It records 18,112 player-game rows for 1,996 players across 272 finals. It keeps the archive separate from the app's normal payload. Replaying unchanged bytes added and changed zero records. Corrected rows replace the same player/game identity. Tests cover recorded zeros, missing fields, duplicates and incomplete replacement.

The NFL's official [2024 Arizona at Buffalo Week 1 gamebook](https://static.www.nfl.com/image/upload/v1725879718/gamecenter/7d40236a-1312-11ef-afd1-646009f18b2e.pdf) independently matched 30 fields for four player-games. The prior user audit of 42 player-games and the season-wide checks are internal validation. This spot check does not establish accuracy for every player.

The existing NBA provider returned CC0 revision 593. The isolated run checksummed four inputs and reconciled 37,246 player-games against 481 finals through December 28. No new feeds or model inputs were activated. FTN, newly expanded snap coverage and separately maintained schedule data stay out of the new NFL archive.

## 3. Provider comparison

At 18:52 UTC on December 29, the public display endpoints listed 16 priced NFL fixtures and 9 priced NBA fixtures. The probe read one matchup and four listed players per sport. It counted only timestamp-valid offers with the same Worker snapshot as the catalog. Static offers were checked for the same fixtures and players.

| Fixture | PropLine offers | PropLine alternate offers | Markets | Books | Quote age | Odds API snapshot |
| --- | ---: | ---: | ---: | --- | --- | ---: |
| Ravens at Bengals, Dec 31 | 713 | 538 | 38 | BetMGM, DraftKings, Fanatics, FanDuel | 171–271s | 0 |
| Bulls at Hawks, Dec 29 | 873 | 699 | 21 | BetMGM, DraftKings, Fanatics, FanDuel, theScore Bet | 134–221s | 0 |

No rollover was observed within this bounded sample. Zero static matches applies only to this player and time sample. The probe reads published display endpoints and emits aggregates. It does not request upstream offers or persist a payload. The [SportsGameOdds manual pregame comparison](https://github.com/PropEdgeCo/Prop-Edge/actions/runs/50067138491) failed without publishing usable coverage counts. Its error leaves credentials, quota and provider status unresolved. No replacement qualified. MoneyLine is excluded under the owner's card and upgrade constraint. DunkAPI's evaluated free file lacks player-level game histories. NBA, The Odds API and PropLine remain in service under their current terms and quotas.

## 4. Offer identity and availability

The published NBA pilot already checks one generation across the selected matchup. The profile comparison previously collapsed a standard offer, alternate or milestone sharing the same numerical threshold. Retain format and alternate identity in comparisons and new saved legs. Older legs without a variant can still resolve through the existing exact-price and ambiguity checks. Keep source times separate for movement and reject future-dated prices in the common live path. Existing expiry, quota and independent fallback rules remain in force. No new endpoint, scope, upstream polling or Worker code change.

## 5. Frozen projection audit

The repeatable offline audit reads the existing frozen distributions and exact player/game/stat outcomes. It reports point error, central interval coverage and CRPS from the frozen distributions. At fixed diagnostic cuts it reports Brier score and average predicted and observed proportions. These fixed cuts are reference thresholds. The separate existing line study tracks actual observed sportsbook lines. Exclude predictions before the current release, invalid timing, absent outcomes and detected corrections awaiting review. Archived predictions and released odds probabilities are unchanged.

| Sport | Verified graded results | Paired with frozen recent and season baselines | Markets beating both on this sample |
| --- | ---: | ---: | --- |
| NFL | 1,292 | 896 | Passing + rushing + receiving touchdowns, targets |
| NBA | 7,876 | 7,876 | Rebounds, rebounds + assists |

The largest market sample spans seven dates. NBA points averaged a 4.605 point miss versus 4.591 for the frozen season baseline on the same 1,147 cases. Neither sport has an approved published numerical hit probability. This short prospective cohort supports continued validation. It does not justify changing calibration, market eligibility or the point estimate formula.

## 6. Verification and rollout

```sh
python3 -B scripts/audit-quote-sample.py
python3 -B scripts/audit_frozen_projections.py
python3 -B scripts/test_ehr_v2.py
node --test worker/service.test.mjs
npx playwright test --retries=0
```

See the PR checks for the browser and publication results. Use existing approvals before any release. After an approved Pages merge, verify the new cache and a matched and withdrawn quote in NFL and NBA on the deployed site. Native sportsbook handoff requires a physical device. Existing Worker and data schedules remain in force. No purchases or subscriptions.
