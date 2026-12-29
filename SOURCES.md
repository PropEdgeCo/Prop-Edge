# Source and access review · 2026-12-16 UTC

| Source | Evidence and scope |
| --- | --- |
| [nflverse-data](https://github.com/nflverse/nflverse-data/blob/main/LICENSE.md) | Repository declares [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). PROP EDGE combines weekly statistics, roster and weekly roster files, and derives summaries, red-zone counts and ranks. Both roster files have the same publisher. ACT is a roster designation and does not guarantee game participation. |
| [nflverse](https://nflverse.nflverse.com/) and [nfldata](https://github.com/nflverse/nfldata) | nflverse cautions that underlying data belong to respective owners. No standalone schedule license identified. [PFR-origin snaps](https://github.com/nflverse/nflreadr/blob/main/R/load_snap_counts.R) have separate upstream considerations. Sports Reference's data-use page denied access here. Upstream clearance remains unresolved. |
| [Eoin A Moore NBA archive](https://www.kaggle.com/datasets/eoinamoore/historical-nba-data-and-player-box-scores) | Publisher declares CC0. NBA imports verify the declaration and reconcile points. Last team box-score listings can include DNPs and omit injured players. No independent assurance of all upstream rights or active roster membership. |
| [BALLDONTLIE terms](https://www.balldontlie.io/terms) and [NFL](https://nfl.balldontlie.io/) / [NBA](https://nba.balldontlie.io/) API tables | Section 6 allows app display and restricts substitute data feeds. Free Games access includes score snapshots. Active Players and player game stats are outside free coverage. Personal browser requests are manual. |
| [The Odds API](https://the-odds-api.com/) and [terms](https://the-odds-api.com/terms-and-conditions.html) | Starter advertises 500 credits monthly. US moneyline comparison within the app. No standalone resale, exported odds file or shared API endpoint. Provider requires its key in the HTTPS query string, which may appear in network logs. |
| ESPN | Unverified redistribution terms. Legacy experimental controls disabled. |

Use only your own free-tier key in the matching provider field on the deployed site. Never commit keys, send them in chat or activate a paid plan. Personal refreshes go directly to that provider. Browser code stores no keys. Free plans, limits, delays and coverage can change. Snapshot tests use mock responses. Browser cross-origin support and authentication requirements were checked without a real key. Authenticated requests for both sports succeeded in GitHub Actions run 49689144155 on December 16, 2026 UTC.

## Scheduled cards
The optional repository-secret workflow adds scheduled requests to the personal browser option described above. Six runs per day, two sports, one US moneyline market and one region total up to 372 scheduled credits per 31 days, excluding manual runs, workflow updates or other use. Use only free plans. If a provider is absent it is skipped. The published website includes only timestamped presentation cards for scores and derived best-price comparisons across at least two books. No raw response archive. Cards over six hours old are hidden on load. Prices are snapshots and may have changed. Previously published card versions remain in Git history.

## Photography and typography
See Photography & licenses in index.html for individual Wikimedia Commons file links, photographers and image-specific licenses. The local WebP copies are resized, compressed and cropped in the layout. CC BY-SA adaptations retain the indicated license. No endorsement implied. Teko from Google Fonts uses the bundled SIL Open Font License in assets/OFL.txt.

Player bios use the nflverse season roster and Eoin A Moore Players.csv. Measurements and jerseys are as listed, not guarantees of current measurements or assignment. The additional 24 archive photos are individually attributed in the footer. Selection reflects prominent NFL and NBA players, not measured betting activity.

The 30 square portraits use player IDs as filenames. The football and basketball covers use wider crops of the credited Jalen Hurts and Stephen Curry photographs. The years in arena.js and the photography credits describe the source photos. These are archival images, not official team headshots.

## Team views
- NFL first team uses the [nflverse depth chart release](https://github.com/nflverse/nflverse-data/releases/tag/depth_charts) under the repository's CC BY 4.0 declaration. We match the latest snapshot by team and GSIS ID to players marked active in both roster sources. First team means rank one for a listed position within the selected unit. Published formations can have more or fewer than eleven names, including return and specialist roles. This is a dated depth chart, not confirmation of who will start a particular game. If the chart cannot be retrieved or is more than a week behind the roster, active listings remain available.
- NBA starters use the CC0 PlayerStatistics startingPosition field from the team's latest recorded regular-season box score, matched on team, date and person ID. We show the starter filter only when five recognized positions are present. Last game includes listed players who did not play. All listings can include former players.
- Game logs display an approximation sign on rounded values. Tap to see the source precision. Hit rates and summaries use unrounded records.

## NFL player lines · 2026-12-16 UTC

[Provider terms](https://the-odds-api.com/terms-and-conditions.html) allow display in user-facing analytical tools and prohibit standalone data redistribution. The integration renders a game-specific HTML selection control for the app. No provider response archive, public odds API or download feature. The existing Actions secret is scoped to the provider step. The request uses HTTPS, refuses redirects and logs aggregate counts and credit headers. Verify final availability and settlement with the operator.

[Event API](https://the-odds-api.com/liveapi/guides/v4/) and [market catalog](https://the-odds-api.com/sports-odds-data/betting-markets.html) document event-specific props and alternates. [Read-only pilot](https://github.com/Jakep04/Prop-Edge/actions/runs/49824644197) matched the December 17 SF at LAC fixture by home team, away team and Eastern date. Checked the response event ID, sport, teams and kickoff. Required an unambiguous player name on those teams with a confirmed weekly roster entry. Names are not stable provider IDs. Roster status does not guarantee participation.

| Market | Main outcomes | Alternate outcomes |
| --- | ---: | ---: |
| Passing yards | 46 | 274 |
| Rushing yards | 115 | 463 |
| Receiving yards | 203 | 775 |

Counts include sides across 12 returned books and 12 matched players. These are provider observations, not independent validation of prices with each book. Regions us and us2 cover a subset of books. The app accepts additional returned over/under markets and only grades mapped statistics. The pilot requests six market keys. Distinct sportsbook rules, market suspensions and local availability require operator confirmation.

[Bookmaker deep links](https://the-odds-api.com/releases/deep-links.html) document individual outcomes and events. No verified third-party FanDuel full-slip prefill mechanism was established. Homepages and Copy picks do not prefill selections.

## Section 3 · full-slip and single-pick evidence

[SharpSports coverage](https://docs.sharpsports.io/docs/book-compatability) lists FanDuel. Its [straight-to-sportsbook guide](https://docs.sharpsports.io/docs/straight-to-sportsbook) documents a single provider-hosted parlay URL with ordered MarketSelection IDs and corresponding explicit lines. This is a provider redirect. It does not establish access to FanDuel’s native Share link generator. The [marketSelection list](https://docs.sharpsports.io/reference/marketselection-list) requires a private key and directs developers to a betPlace subscription. No existing entitlement or zero-cost production access was verified. The [routing guide](https://docs.sharpsports.io/docs/creating-links-for-markets) distinguishes mobile webviews from mobile web and flags the latter as unsupported. Safari-to-app handoff needs separate verification. Direct FanDuel partner pages returned HTTP 403 here.

[The Odds API](https://the-odds-api.com/releases/deep-links.html) supplies individual links with includeLinks and identifier metadata with includeSids. The [branch check](https://github.com/Jakep04/Prop-Edge/actions/runs/49827300658) used two credits for FanDuel passing yards and alternates in SF at LAC. The provider returned 24 matched outcomes across two players. All 24 selection URLs passed domain, parameter and supplied identifier checks. No destination was opened. This does not establish app behavior or multi-leg support. Never concatenate URLs or treat those identifiers as SharpSports IDs.

## Direct FanDuel link experiment

The [second test run](https://github.com/PropEdgeCo/Prop-Edge/actions/runs/49876825042) produced two indexed links from current individual selections. The tester reported both worked. Each contained two passing-yard selections including one alternate. One spanned two games and the other used one game. This is limited user feedback. FanDuel's [iOS association file](https://sportsbook.fanduel.com/.well-known/apple-app-site-association) covers the sportsbook domain but does not document the indexed query format or guarantee app behavior.

The integrated flow is experimental. Review every leg in FanDuel, especially same-game combinations and alternate thresholds. The link carries market and selection identifiers. It cannot lock prices, guarantee availability, verify the resulting slip or submit a wager. Copy picks remains available separately. No SharpSports subscription or new API key is required.

## Three-book NFL and NBA snapshots

The [provider catalog](https://the-odds-api.com/sports-odds-data/bookmaker-apis.html) lists DraftKings, FanDuel and theScore Bet (formerly ESPN BET, still keyed as espnbet). The [market list](https://the-odds-api.com/sports-odds-data/betting-markets.html) includes NBA points, rebounds and assists with alternates. NBA names must uniquely match one participant team in current-season records for a scheduled game. Last-recorded teams cannot guarantee active status.

The December 16, 2026 [three-book check](https://github.com/PropEdgeCo/Prop-Edge/actions/runs/49882210622) matched 665 NFL outcomes and 1,216 NBA outcomes across one game per sport. Counts include both sides and alternate thresholds. Availability varies by event and book.

## Full schedule availability

The builder uses the existing league boards, last recorded team affiliations and player archives independently of sportsbook coverage. A listed player is not necessarily active for a game. The Odds API supplies pregame snapshots. Each run targets a single Eastern date per league and requires a matching fixture more than 15 minutes from start. A full request includes three main and three alternate markets per game. On busy slates, regular scheduled runs prioritize one main market per game (NBA points or NFL passing yards) before spending extra credits on alternate lines. Manual and pregame retries retain paired markets. It protects the scheduled moneyline budget, daily NBA baseline and Thursday/Sunday NFL baseline. Later attempts use surplus credits. Missing or invalid balances stop further paid-by-credit requests.

The browser checks a static revision file and reloads changed cards. This does not request provider data. Quotes expire 15 minutes after the market timestamp or at game start, whichever comes first. Publication delays can leave a game with no usable prices. No continuous live feed or complete book coverage is implied.

### Pregame scheduling update

The existing six score runs and three moneyline windows are unchanged. Additional scheduled runs use The Odds API event list to find games on the current Eastern date starting more than 15 and at most 75 minutes away. Extra prop checks use surplus only and request at most two markets per league, passing yards and its alternate for NFL or points and its alternate for NBA. Regular prop runs spread the available budget across remaining days and may cover a subset of games. A manual date run can still request the full slate within the reserve.

While a profile or parlay is visible, the browser checks the publication marker every 20 seconds. This supersedes the earlier one-minute interval. A scheduled check does not guarantee fresh offers. Actions delays, provider timestamps, monthly credits and publication time all affect availability.

## External box-score sample · December 16, 2026

Compared the local NFL and NBA archives to final ESPN box scores using the [NFL schedule](https://www.espn.com/nfl/scoreboard/_/dates/20261213) and [NBA schedule](https://www.espn.com/nba/scoreboard/_/date/20261215). For local verification only, inspected the corresponding site summary responses. No ESPN payload is shipped or fetched by this audit from the app. The two publishers may share upstream sources.

- NFL events 401873110 through 401873122 on Dec 13. All 350 reported passing, rushing and receiving yardage values checked against corresponding local rows matched. Eleven values needed the eight reviewed name variants recorded in the audit script.
- NBA events 401910115 and 401910116 on Dec 15. All 126 points, rebounds and assists values for players with reported stats matched.

For Python 3.11+ supply local final summary files named by event ID to `python3 scripts/check-boxes.py nfl /path/to/4018731{10..22}.json` and `python3 scripts/check-boxes.py nba /path/to/40191011{5,6}.json` in Bash. Matching requires a unique player for the date, team and opponent. Name exceptions apply only to the stated events. This sample does not test missing rows on the comparison site, advanced metrics, every player or projection accuracy.

## Game tracker and observed prices

PROP EDGE requests both leagues through the existing [NFL](https://nfl.balldontlie.io/) and [NBA](https://nba.balldontlie.io/) Games endpoints. The free tier lists games and five requests per minute, excluding individual game player stats. Each scheduled run makes one game request per league, including adjacent dates for UTC starts and games crossing Eastern midnight. The Games tracker checks for published scores once per minute when visible, hides snapshots aged 15 minutes or older and links to [NFL scores](https://www.nfl.com/scores) or [NBA games](https://www.nba.com/games). Publication can be delayed or skipped. Neither a time stamp nor a score establishes player production.

The price tracker compares observations in the same open page for up to 24 hours before start. It keeps the current odds provider active. Comparison requires the same league, event, date, teams, player, market, sportsbook and side. For alternate lines the threshold must also match. The previous price cannot be added to a slip. Price tracking does not measure changes between observations.

[FanDuel terms](https://www.fanduel.com/terms) require express written permission for automated access except RSS. [DraftKings NJ terms](https://sportsbook.draftkings.com/legal/nj-terms-of-use) restrict automated collection. No sportsbook scraping is used.

The optional manual coverage test follows the [SportsGameOdds API schema](https://sportsgameodds.com/openapi.json), [limits](https://sportsgameodds.com/docs/info/rate-limiting), [pricing](https://sportsgameodds.com/pricing) and [terms](https://sportsgameodds.com/terms). The Amateur plan lists 2,500 monthly objects and ten-minute updates for testing and development. The [WebSocket service](https://sportsgameodds.com/docs/guides/realtime-streaming-api) requires AllStar or a custom plan. The manual check requires an existing free key in the repository secret SGO_API_KEY, checks the plan and remaining capacity first, then in live mode requests at most one in-progress event for one league. It prints counts only. No raw responses, account details or keys are published. A successful check alone does not verify player identity, statistical accuracy, odds freshness or public display rights. Do not activate a trial or paid plan.

The manual pregame mode of **Check secondary game coverage** reads the free event list from The Odds API and checks the earliest eligible Eastern slate against current cards. It samples up to 16 SportsGameOdds events within the remaining free allowance and reports only counts of additional games and offers. Exact team names, start times, roster checks and a 15-minute freshness limit can exclude real markets. A zero count is inconclusive. This prototype has no path to publish secondary quotes or create slip links.

### Player finder and typography
NBA Bench uses the last team listing, five recorded starters and the first matching date and team in the player's newest-first game log. This is a historical lineup. NFL Backups requires a depth rank above one without a first rank in the selected unit. Incomplete depth data alone never qualifies a player as a backup.

[Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) and [Barlow Condensed Bold](https://github.com/google/fonts/tree/main/ofl/barlowcondensed) are self-hosted under the SIL Open Font License. The accompanying notices are assets/manrope-OFL.txt and assets/barlowcondensed-OFL.txt. The route and court diagrams are original illustrations.

## Game availability
NFL regular-season game designations adapted from [nflverse injuries](https://github.com/nflverse/nflverse-data/releases/tag/injuries) under the repository's [CC BY 4.0 license](https://github.com/nflverse/nflverse-data/blob/main/LICENSE.md), matched to [nfldata schedules](https://github.com/nflverse/nfldata) and local rosters. Filtered, joined and reformatted by Prop Edge. No endorsement implied. Recheck upstream rights before commercial distribution. The displayed timestamp is the CSV release update, not an individual medical update. The importer checks the release digest and discards practice-only rows. Reports expire after 36 hours. Missing status never confirms participation.

[Official NFL](https://www.nfl.com/injuries/) and [NBA](https://www.nba.com/players/injury-report) reports, league news and Google News player searches are external links. No automatic in-game injury detection or NBA injury ingestion. News results may include unverified reports. No injury adjustments to projections or wagers.

## PropLine
See [Worker operations](worker/README.md) for the permitted use, quota, endpoint contract, filters and exclusions. The [authenticated sample](https://github.com/PropEdgeCo/Prop-Edge/actions/runs/50158451496) matched 9 NFL and 4 NBA fixtures. This is a point-in-time coverage check, not a guarantee of future offers, accuracy or sportsbook acceptance.

## Historical provenance

The [2024 NFL archive](data/nfl/history/2024.json) uses the [nflfastR player-summary release](https://github.com/nflverse/nflverse-data/releases/tag/stats_player) and [nflverse play-by-play release](https://github.com/nflverse/nflverse-data/releases/tag/pbp) under the distributor's [CC BY 4.0 declaration](https://github.com/nflverse/nflverse-data/blob/main/LICENSE.md). PropEdge derives a compact regular-season view by filtering, joining and reformatting the sources. The archive carries the exact asset URLs and SHA-256 digests. This addition omits FTN, PFR snap data, postseason data and nfldata schedule files. The declaration does not establish rights for other nflverse datasets.

NBA history continues to use the distributor's CC0 Kaggle archive. New index generations record its dataset revision, the input URLs and four content digests. The job checks the declared revision at both ends of the import and retains score reconciliation before publication. Neither this metadata nor reconciliation establishes independent box-score accuracy.
