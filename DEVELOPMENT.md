# PROP EDGE development
- [x] Inspect history, nightly publication, browser suite and current profiles
- [x] Cross-check Week 14 against official gamebook
- [x] NFL multi-season records, defensive context, red zone and validation
- [x] NBA historical research and source verification
- [x] Both sports on desktop and mobile, Pages verification

## NFL milestone
12/12 Playwright project cases passed in Chromium and iPhone 13 WebKit emulation. Independently read the [official BUF–GB gamebook](https://static.clubs.nfl.com/image/upload/packers/hnib49vz2vwmbfdwir4l) and matched all 14 named test fields for Allen, Cook and Jacobs. Limited spot check. Current snapshot includes 208 regular games, 32 defenses, 272 scheduled games and 2,019 prior-season IDs. Only players in the newer index are searchable. Weekly records can omit appearances with no stats.

[nflverse-data](https://github.com/nflverse/nflverse-data) lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Derived histories, ranks and counts use stats_player, stats_team and pbp releases, joined to [nfldata](https://github.com/nflverse/nfldata) dates. Schedule and PFR-origin snap upstream rights require separate review. No blanket license assurance. No new live or odds access. Existing ESPN mode requires independent authorization.

Red zone includes recorded run/pass roles from 1–20 yards, excluding two-point tries. Suppress unmatched totals, missing distances and zero-opportunity samples. No imputation. Historical windows are recorded regular games. Prior year adds 12 core metrics. Defensive averages use gross passing and rushing totals allowed per team game, ranks tied on equal means.

Walk-forward comparison for Josh Allen passing yards through 2026 W14 used 24 predictions, MAE 57.76 yards versus 74.63 for previous value. Five-game mean 210.80. Model screening on the same sample is exploratory. No independent future holdout, injury adjustment or betting accuracy claim.

## NBA and directory milestone
- [x] NFL roster union with logged players, team filters, pagination, both schedule boards and manual line selections
- [x] NBA 2025–26 and 2026–27 regular season archive through December 14, 2026
- [x] 14 Playwright project cases passed locally, including WebKit iPhone emulation

[Historical NBA Data and Player Box Scores](https://www.kaggle.com/datasets/eoinamoore/historical-nba-data-and-player-box-scores) by Eoin A Moore lists CC0. Check metadata on each rebuild. This is the distributor's declaration. Upstream rights and timeliness cannot be guaranteed. Use Games, LeagueSchedule26_27, Players and PlayerStatistics. Season rollover requires updating NBA_YEAR and checking schedule availability. Derive PRA, PA, PR, stocks, eFG% and TS% locally. No inferred minutes. Skip zero lines with no positive minutes. Retain listings separately, including DNP players. Last listed team can differ from last game played. A team filter is not proof of current contract status.

Both team scores reconciled to player totals for 1,610 games. 35,041 player records, 677 listings and 655 players with records. [Official NBA book](https://statsdmz.nba.com/pdfs/20251021/20251021_GSWLAL_book.pdf) confirms Luka Doncic opening night line. NFL includes 3,100 roster listings, including released players, and 1,918 current-season statistical profiles. Two listings without GSIS IDs stay separate. No claims of complete active rosters or guaranteed participation.

Run python3 scripts/nba.py for NBA. For NFL run collect_nfl.py, build_nfl_profiles.py, context.py and roster.py in order from scripts/ with repository root as working directory. Only publish successful builds. See .github/workflows for schedules and browser setup.

## Historical validation, December 16 UTC
Run `node scripts/validate.js`. Each 2026–27 season target is withheld from both model screening and fitting. Score only forecasts that would pass the minimum ten earlier tests and beat the previous value in those tests. MAE is in market units. This replay uses the current archive, including later corrections and current directory membership. It cannot establish live performance or betting profitability.

| Market | Eligible predictions | L5 MAE | Previous game MAE |
| --- | ---: | ---: | ---: |
| NFL passing yards | 266 | 58.408 | 73.195 |
| NFL rushing yards | 1396 | 12.966 | 15.261 |
| NFL receiving yards | 2061 | 19.618 | 24.600 |
| NBA points | 7256 | 4.984 | 5.997 |
| NBA rebounds | 7188 | 1.991 | 2.456 |
| NBA assists | 7026 | 1.467 | 1.755 |

- [x] Both scheduled collection jobs completed in GitHub Actions on initial push
- [x] Connect 335 prior-season-only NFL profiles and suppress forecasts for prior-only records
- [ ] Verify physical iPhone performance, complete active roster coverage and upstream reuse rights
- [x] Identify free score and moneyline providers for direct in-app use. See SOURCES.md for display and redistribution limits.

## Release verification
- [x] Both sports tested in desktop Chromium and iPhone 13 WebKit emulation. 14/14 local project cases passed after profile navigation changes.
- [x] Verified live GitHub Pages player search, both sport directories, rolling errors and L20 markets at 390 CSS pixels after deployment f773859.
- [x] Recomputed 205,253 stored NFL window means across 14,405 regular records and verified NBA scoring, rebound arithmetic, order and record counts across 35,041 rows on bb170ba. Reproduce from the project root with `python3 scripts/audit_profiles.py`. This checks internal consistency. Independent box-score coverage remains limited to the official gamebooks above.
- [x] Repeated live browser checks after bb170ba and compared nine deployed files byte for byte including the HTML, research scripts, both boards, indexes, roster and NFL context. GitHub browser tests passed for 2c2eaf2.

## Follow-up release
- [x] Cross-check weekly and season ACT lists by team and GSIS ID. All 1,692 matched across 32 teams in week 15. Filter NBA to the latest team listings (399 entries in this archive, includes DNP). All historical profiles remain searchable.
- [x] Add on-demand, user-key score and US moneyline snapshots. Disable the legacy ESPN controls. See [source review](SOURCES.md).
- [x] Freeze 1,706 predictions across six markets. Daily 18:23 UTC workflow runs node scripts/forward.js. Score only the next published regular record strictly after issuance day and before the scoring day. Exclude late or same-day records. Unresolved forecasts stay pending. No inference about betting returns or availability. No forward outcomes yet.
- [x] Run Chromium and WebKit including 320px roster navigation, snapshot fixtures, historical tests and forecast deduplication.
- [ ] Verify physical iPhone speed, future outcomes, remaining rights and actual league active lists. No physical iPhone attached.

## Scheduled snapshots
- [x] Read optional repository Actions secrets in the trusted main-branch render step only. No keys in browser assets. The workflow skips missing providers, and commits only formatted cards.
- [x] Verified both repository secrets in run 49689144155. For rotation use the following instructions. In GitHub's web interface sign in as Jakep04, open Prop-Edge, then Settings → Secrets and variables → Actions → New repository secret. Add BALLDONTLIE_API_KEY and ODDS_API_KEY separately. Alternatively use gh secret set BALLDONTLIE_API_KEY --repo Jakep04/Prop-Edge and gh secret set ODDS_API_KEY --repo Jakep04/Prop-Edge from a trusted authenticated terminal, entering values only at the hidden prompts.
- [x] Verified all four cards on Pages after run 49689204188. Check the workflow under Actions → Update score and odds cards. Run workflow on main for an immediate refresh or await the four-hour schedule. Do not paste a key into a workflow input.

## Visual redesign
- [x] Sport-specific dashboards, five-game trends, team matchup cards, interactive game histories and prop bars. Navigation focuses on the two supported leagues.
- [x] Six real archive photographs matched by player ID. Credits and license links are in the page footer. Initials remain for other players. No generated player images. Archive shots can show an earlier team or a non-game setting.
- [x] Local 320, 390, 768 and 1400 CSS pixel layout checks. Playwright verifies image loading and navigation from real trend cards to NFL and NBA charts.

## Directory-wide profiles
- [x] Joined bio fields for 3,100 NFL and 677 NBA listings using nflverse roster rows and NBA person IDs. Source placeholders are omitted. Listing-only players get a bio and source note without empty stat tabs.
- [x] Expanded licensed archival photography from six to 30 featured players. Selection is editorial because the feeds have no player betting volume rankings. Other players use text profiles and initials. Historical photos may show prior uniforms.
- [x] Test all published bio records and check photo and listing-only profile navigation.

## Featured portraits
- [x] Review 30 face crops and their attribution, display years on profiles and keep unfeatured profiles photo-free.
- [x] Check the phone layout and test switching from a dated portrait to a profile without photography.
- [ ] Replace helmet views of Josh Allen and Christian McCaffrey and the 2022 Giannis Antetokounmpo portrait when clearer recent photos with verified reuse rights become available.

## Compact research and bug checks
- [x] Use one league selector. Clear the previous league’s search and keep the directory open when switching sports.
- [x] Lead with averages and hit-rate tables. Expand bios, distributions, attribution and model details on demand.
- [x] Default completed schedules to the last game. Handle missing defense and NBA inputs without treating missing values as zero. Clear old manual results on edits.
- [x] Checked all five profile tabs in both sports at 320, 390, 768 and 1400 px. No horizontal overflow observed.
- [x] Local Playwright runs passed 30 desktop and iPhone cases plus two additional missing-rebound checks. The latter block service workers to ensure the test intercepts the box score.

## My board, prop explorer and parlay builder
- [x] Star players and filtered teams, prioritize their scheduled games, and reopen recent profiles by league. Keep the two listings without source IDs distinct.
- [x] Explore regular-season L5, L10, L20 and season windows. Lines are user inputs or rounded historical averages. Pushes remain in the denominator. Incomplete samples cannot be added.
- [x] Compare opponents and NBA gaps between recorded appearances. The latter excludes gaps over 30 days and does not infer team rest, health or availability.
- [x] Persist picks and saved parlays locally. Replace same-player, same-metric picks, flag related legs and allow manual result tracking. No combined probability or automatic settlement.
- [x] Checked NFL and NBA dashboards, expanded splits, season charts and floating slips at 320, 390, 768 and 1400 px. The existing 32 desktop and iPhone test cases passed locally.
- [x] Six new Playwright cases passed locally covering favorites, persistence, result editing, line adjustments, season charts and opponent splits.

## Site navigation and roster organization
- [x] Separate the dashboard, games, players, projection lab and parlay. Keep the mobile bar accessible and place odds and validation beside their tools.
- [x] Default to team browsing and position filters. Retain team, filters and scroll position when returning from a profile.
- [x] Add date-stamped depth chart roles to the NFL import and five-player last-game starting groups to the NBA import. Preserve access to all historical listings.
- [x] Inspect both sports at 320, 390, 768, 1024 and 1440 px. Review data joins for 32 NFL teams and 30 NBA teams. The local profile audit checked 205,253 NFL summaries and 35,041 NBA rows.
- [x] Local Playwright suite passed 42 tests including both league views, filters, position sorting controls, roster return and empty state. Existing NBA and NFL index fields were compared to the previous commit and matched.

## Mobile review — Section 1

- [x] Start from main at a763d8f5, review existing profiles, grading, My Board, workflows and tests, and check for overlapping work.
- [x] Put league search, My Board and games first. Open players on Props with Game Log and More. Restore the filtered roster on Back.
- [x] Show regular-season L5/L10/L15 and Season history. Exclude missing observations. Show averages without a quote and hit counts only for a quoted threshold.
- [x] Provide two selectors for posted NFL lines, including each book’s alternate lines. No manual player-page threshold. Check changed grades, pushes, unavailable quotes and expiration with isolated browser fixtures.
- [x] Capture [phone screenshots](.github/review/props-first) with existing repository data in emulated iPhone 13 WebKit.
- [x] Section 2 pilot — check event-level access, display terms, freshness, identity matching and returned books within the free quota. Use published lines only. See the coverage limits below.
- [ ] Section 3 — verify authorized FanDuel full-slip support and physical iPhone behavior separately.

The optional NFL propEvent presentation input in props.js expects an upcoming event ID and start time plus normalized offers tied to that event and player. Each offer carries a market, book, side, threshold, price, update and expiry timestamps and an optional alternate flag. Section 2 connects this input to the rendered NFL card when fresh. No claim of continuous coverage or physical-device verification.

Local verification passed all 52 Playwright cases in 2.6 minutes on desktop Chromium and iPhone 13 WebKit emulation with retries disabled and a local server on port 8097. The 10 focused cases also passed separately. Tested widths included 320, 390 and 1280 pixels. git diff --cached --check passed.

## Section 2 · NFL Compare Lines and slip selection

- [x] Verify event access with one real upcoming game. [Read-only Actions run](https://github.com/Jakep04/Prop-Edge/actions/runs/49824644197) matched 12 books and 12 players. See SOURCES.md for scope and terms.
- [x] Place Compare lines in NFL player research. Search by player, filter the pilot matchup by team, book and market, and open its chart. Use posted main and alternate lines only.
- [x] Compare up to three quotes over one game window. Highlight changed grades and show ties for best American price only across distinct books at the exact event, player, market, side and line.
- [x] Reuse the same picker in the builder. Add, replace or remove exact picks. Preserve original prices, flag stale, changed, missing, duplicate and same-game selections, and support Copy picks.
- [ ] Verify production card publication and end-to-end mobile behavior after review. No deploy as part of this branch.
- [ ] Section 3 full-slip handoff remains blocked on authorized multi-leg support and physical iPhone acceptance in a supported location. Test multi-game and same-game separately without placing a wager. No link construction or combined odds estimation.

The initial request for six markets across two US regions cost 12 credits and left 480. The free event list supplies the balance before the odds request. Reserve 12 daily credits through UTC month end for existing moneyline refreshes. Skip insufficient or unknown quota. Scheduled main runs after merge can cache one NFL card on Thursdays and Sundays from 16 UTC, using the existing refresh cadence. A manual main dispatch can also refresh the card. Pushes never request player props. The branch-only pilot prints counts and checks a temporary card in mobile WebKit without publishing to Pages. No site user consumes provider credits.

Each quote expires 15 minutes after the market timestamp or at kickoff, whichever comes first. This is a conservative app choice. Coverage is intermittent and may be empty most of the week. No live score or continuous odds stream. The page falls back to historical data. Existing saved picks remain reviewable even when unavailable.

### Verification · 2026-12-16 UTC

- [x] 58/58 Playwright cases passed locally in 3.0 minutes on desktop Chromium and iPhone 13 WebKit emulation. Used local port 8097 with retries off. Includes 320 px search, tied prices, three thresholds, missing and expired data, quota guard, roster return, saved slips, price changes, copy fallback and NBA history. Network fixture cases disable service workers to keep the test routes isolated.
- [x] [Second read-only run](https://github.com/Jakep04/Prop-Edge/actions/runs/49826473380) rendered a fresh SF at LAC card in an ephemeral checkout. Mobile WebKit opened the passing market, selected a main line and two alternates from distinct books, verified L10 and added a matching pick with no horizontal overflow. The second run used 12 free credits, leaving 468. No additional spending.
- [ ] Review [temporary phone screenshots](https://github.com/Jakep04/Prop-Edge/actions/runs/49826473380/artifacts/17014295302) by December 19 at 15 UTC. Upload succeeded, but artifact download returned HTTP 403 from this workspace. No visual or physical-device signoff.

## Section 3 · slip review and FanDuel

- [x] Common prop shortcuts, sticky review count, editable exact offers, explicit replace action, saved slip preservation and Copy picks fallback.
- [x] Check a FanDuel-only main and alternate request with the existing Actions secret. Two credits consumed, 466 left at the time of the check. No paid services added.
- [x] Revalidate provider-supplied single-pick or event links against current event, player, market, side, line, price and expiry. Discard conflicting selection IDs. Never persist links in device storage.
- [x] Test offline multi-game URL serialization using the documented SharpSports format. scripts/parlay-link.mjs is isolated from the app. It requires a trusted, freshly mapped catalog. It rejects missing, changed, ambiguous, duplicated, mixed-book and unverified same-game inputs. No live link was created.
- [ ] Blocked — verify existing no-cost betPlace access and server-side exact mappings, including book, event, player, full-game metric, position and every available threshold. The Odds API IDs cannot be substituted. Confirm the provider supports mobile Safari and exact full-slip handling. No automated provider signup or spending.
- [ ] Blocked — on a physical iPhone in a supported location with FanDuel installed, compare every leg of a multi-game slip against the opened slip. Separately verify same-game eligibility, stale quotes, missing markets, changed prices and thresholds, and duplicate rejection. No wagers. Only expose Make Parlay after the exact end-to-end flow passes. Native FanDuel share URL issuance is unverified.

Local Chromium and iPhone 13 WebKit results with retries disabled were 62/62 in the full run, 6/6 focused slip checks including the additional ambiguous-link round trip, and 4/4 offline parlay serialization checks across the two projects. The tests use isolated fixtures and never open FanDuel.

Follow-up verification passed 16/16 targeted cases with retries off across desktop Chromium and mobile WebKit. Price-only changes and unavailable thresholds now show distinct warnings. A withdrawn line hides the individual link, preserves the original leg and never silently switches to an alternate. Withdrawal after a link has been shared can still invalidate that link at the operator.

### Section 3 · builder to chart
- [x] Open the selected book, side, price and main or alternate threshold directly from a builder row or current slip. Preserve the pick until the user explicitly replaces it. Restore the originating list and offer filters on Back.
- [x] Eight focused cases passed in Chromium and iPhone WebKit emulation, including the 320 px round trip. Added refresh restoration coverage to the subsequent 70-case run. Full checks pending at handoff. No live requests or physical device test.

## Section 3 · experimental Make Parlay

- [x] Tester reported both two-leg prototype links worked. Keep the integration experimental pending end-to-end confirmation from the builder.
- [x] Build one ordered FanDuel URL only after refreshing the published snapshot. Check every leg again on open, copy or share. Keep generated URLs out of saved slips.
- [x] Support an optional second NFL event for FanDuel main and alternate passing yards. Publication costs up to two extra free credits per eligible refresh while preserving the existing moneyline reserve. No extra schedule. The 15-minute freshness limit means long periods without eligible lines.
- [ ] From the integrated builder on a physical iPhone, start with an empty FanDuel slip. Test same-game, multi-game, larger slips, copy and share. Compare every event, player, market, side and line exactly once. Check changed and removed lines. Stop before wagering. Any partial transfer fails acceptance.
- [x] Local Chromium and iPhone 13 WebKit emulation with retries off. Existing suite passed 69/70 initially. The timed-out 1280px WebKit prop case passed alone. The new 320px handoff suite passed 4/4 in a single-worker rerun after reducing fixture downloads. Earlier concurrent runs hit two WebKit timeouts. Clipboard and share are mocked. No wager or external sportsbook request in these tests.

## Scheduled games and one-tap lines

- [x] Select an NFL or NBA matchup. Open either team for research even without prices. On a priced game, use Chart and return to the same matchup.
- [x] Tap a main or alternate line to add it. Tap again to remove or choose a replacement. Only all-FanDuel slips support the experimental link.
- [x] Read-only three-book checks used 12 free credits, plus six for the initial NBA check. No new subscription or client key.
- [x] Initial focused tests passed 14/14 on Chromium and emulated iPhone WebKit including 320px game selection, research return, alternate replacement and unquoted games.
- [ ] Continuous all-player prices remain outside the free quota. Physical iPhone verification of NBA handoff is pending.

This supersedes the previous schedule. Scores keep six daily runs. Team moneylines run at 00, 16 and 20 UTC hours to reserve quota for props. NFL runs Thursday and Sunday from 16 UTC for up to two games, with passing yards only on the second. NBA runs daily from 20 UTC for one game. Actions runs at minute 41 and can be delayed. Manual main dispatches or main pushes affecting the snapshot workflow or board script also request a refresh. Refresh on the website checks published cards only. Quotes expire 15 minutes after the market update or at game start if earlier.

## Full schedule and automatic line updates

- [x] Both sports show every listed game for the chosen Eastern date. Search both teams by last listed affiliation, open recorded stats and return to the same matchup.
- [x] Fetch matched games in start order with free-credit checks. Retry in later scheduled windows. Check the published revision every minute and on return while viewing a profile or builder.
- [x] Local Playwright reruns passed 12/12 desktop builder, slip and schedule checks plus 14/14 schedule and tap checks in Chromium and iPhone WebKit emulation. Fixed a race where prices loaded after the default schedule date.
- [ ] Confirm production publication timing and availability after merge. Physical iPhone testing remains open.

The schedule below supersedes the prior single-game NBA and two-game NFL limits. The existing workflow attempts NFL on game days at 16, 20 and 00 UTC and NBA at 20 and 00 UTC, subject to Actions timing and remaining credits. The midnight run targets the previous UTC date in Eastern time. Use the optional slate_date workflow input to target a different Eastern game date.

## FanDuel slip link repair

- [x] Preserve exact market and selection IDs for new NFL and NBA picks when main and alternate offers overlap. Require review of ambiguous older picks. Never store destination URLs.
- [x] Copy FanDuel link refreshes published offers and copies one ordered URL when every pick qualifies. Show a selectable link if the clipboard is denied. Label text-only copies separately and identify blocking picks.
- [x] Local Chromium and emulated iPhone WebKit passed 20/20 focused checks. The final 6/6 handoff rerun included clipboard denial, NFL same-game and multi-game slips and a three-leg NBA slip with overlapping offers. A local replay of the December 16 NBA snapshot produced a URL with three ID pairs.
- [ ] Verify the undocumented URL opens all intended legs in the installed FanDuel app on a physical iPhone. Check every pick before proceeding. Browser URL tests cannot establish native prefill.

## Pregame freshness

- [x] Schedule additional NFL and NBA checks every half hour from 16:11 through 03:41 UTC alongside the original runs. Skip extra score and moneyline calls. Preserve the manual date option.
- [x] Limit each extra run to one main and alternate pair per league using surplus credits. Check the actual balance and skip an extra request when published odds have over two minutes left. Rotate simultaneous starts and retain the 15-minute expiry.
- [x] Check for new publications every 20 seconds on visible player and parlay views. No sportsbook API calls from this polling loop.
- [ ] Verify actual Actions timing, provider balance and published coverage after merge.
- [x] Local schedule and prop tests passed 16/16 on Chromium and emulated iPhone WebKit. Both stored league snapshots passed the two-minute boundary check.

## Private beta readiness · December 16

- [x] Reviewed [beta plan, budget options and projection replay](BETA.md). No purchase or advertising authorization.
- [x] Recomputed archive checks and independently compared a sample of 476 statistics in 15 final box scores. See [source notes](SOURCES.md).
- [x] Added visible quote time, shortcut to priced games and scheduled public coverage sampling. Tested the live snapshot reader locally.
- [x] Added plain-language beta terms, privacy, responsible-play resources and feedback instructions. Verified support and hosting links.
- [x] Jacob reports successful FanDuel tests with friends. Automated desktop and iPhone WebKit emulation passed 26/26 targeted tests including copy, share, blocked IDs, expired quotes and help navigation.
- [ ] Collect anonymous test results, separated by sport and scenario, and review scheduled coverage over seven days.
- [ ] Check future prediction results after settlement. Review legal, licensing, hosting and platform requirements before promotion.

## Game tracking and sportsbook movement

- [x] Added continuous scheduling for NFL and NBA scores. Verified 144 unique daily scheduler slots at ten-minute spacing. GitHub scheduling and Pages propagation remain best effort. Extra slots skip odds calls.
- [x] Keep the current bookmaker feed until a replacement works. Display changes between observed main lines and identical alternate thresholds in the active page.
- [x] 24 focused Playwright checks passed on desktop Chromium and mobile WebKit, including 13 games, midnight rollover, expiry and price separation. No physical iPhone used in this run.
- [ ] Verify production score timing during actual games after merge. Check the optional free secondary source in the manual Check secondary game coverage workflow if a free key is available. Player box scores and sportsbook replacement remain unverified.

## Slate coverage handoff
- [x] Spread the regular scheduled budget across more games while preserving reserves and paired pregame retries. Four credits now attempt four separate main markets on a 13-game test slate.
- [x] Add an optional, counts-only pregame comparison for NFL and NBA. The existing site stays on The Odds API.
- [ ] After merge and only with a free SGO_API_KEY, run **Check secondary game coverage** in pregame mode for each league. Check results against source examples and confirm public display rights before considering publication. No live secondary coverage verified.
- [x] 36/36 focused Playwright cases passed with retries disabled across Chromium and iPhone 13 WebKit emulation (odds-service, slate, tracker, tap-lines, handoff). Secondary responses were fixtures. No physical device test.

## Research and slip accuracy
- [x] Check the published revision while NFL Compare Lines is open and retry failed card reads. The 20-second check only detects new Pages publications. It does not request new sportsbook prices.
- [x] Show the latest eligible game date for the chart stat. Show old and new odds for a price-only change and require explicit acceptance. Keep selection changes in Edit pick.
- [x] Run `python3 scripts/audit-history.py` before historical publication and in CI. The checked snapshot contained 14,405 NFL player games and 35,083 NBA player games. All 208 completed NFL games matched team passing and receiving aggregates, and player scoring matched both team totals for 382 completed NBA games. These are internal consistency checks, not independent source verification.
- [x] Four publication gate tests passed, including corrupted totals, duplicate dates and a missing team.
- [ ] Secondary coverage remains off. Signup required a payment card. No trial or account linking. Review live player stat rights, market coverage, costs and update delay before changing sources.

## Concurrent data publication
- [x] NFL audit passed but publication lost a race to the NBA update after PR #13. A fresh NFL run on main succeeded (50068712751).
- [x] Route historical, snapshot and forecast writes through a bounded retry with a normal push. Tested with three concurrent shallow clones in a temporary repository. Both independent commits survived and a stale write to the same file was rejected.
- [x] PR #13 local browser suite passed 111 initially, with the remaining WebKit 1280px case passing in isolation. GitHub branch browser job passed.

## Player finder and mobile design
- [x] Apply self-hosted Manrope and Barlow Condensed, original play diagrams, high-contrast native dropdowns and reduced-motion feedback.
- [x] Search by name, team, city, position and combined terms. Preserve explicit lineup filters while typing and offer a separate action for out-of-filter matches.
- [x] Use published NFL depth ranks within each unit and a full NBA starting five. NBA Bench requires the latest team listing and a recorded appearance on that date. Other listings remain available.
- [x] Share lineup filters with the matchup player list and keep all historical research accessible.

## iPhone header and Home
- [x] Respect the top safe area in edge-to-edge mode. Move favorites and recent players into the scrollable navigation menu and remove the empty Home prompt.
- [x] Add simulated 59px status-area coverage for both sports and exercise saved favorites through the drawer.
- [ ] Verify on a physical iPhone in standalone mode.

## Game availability and shared research layout
- [x] Shared injury panels on Games, Players, profiles and Parlay. Both sports have Compare Lines and position group controls.
- [x] Checked all ten SF at LAC game designations against the official Week 15 report on 2026-12-17. Three Out and seven Questionable matched. This checks one game only.
- [x] Check NFL releases on scheduled non-score-only snapshot runs. Recheck the published file during foreground use and before handoff. Preserve legs, flag Doubtful and Questionable, disable matching Out offers and handoff.
- [x] Two offline importer tests and six targeted browser cases passed in Chromium and iPhone WebKit emulation. See PR checks for the complete regression suite.
- [ ] Automatic NBA designations and in-game exits for either sport need verified redistribution rights and coverage. Verify scheduled publication after merge and test on physical iPhone.

## PropLine checkpoint · 2026-12-17
- [x] Reviewed provider docs, pricing, OpenAPI and terms. Authenticated counts-only checks used four requests. Filtered sample in Actions run 50158451496 matched 9 NFL and 4 NBA fixtures. Results vary by time.
- [x] Worker bundled locally. Four focused profile-to-slip Playwright cases passed with isolated test data in Chromium and iPhone WebKit. Keep propLineHost empty until deployment verification.
- [ ] Resume via Wrangler device login to the account that owns propedge-api. The first account had zero Workers. Inspect the existing script, encrypted binding, free plan and triggers before deploying. No DNS changes.
- [ ] Finish Worker tests, security and licensing checks, rollout and rollback documentation, deployed validation, full regression run and PR. No production deployment or merge at this checkpoint.

## PropLine verification
- [x] Eight Worker unit tests for authentication, streaming, normalization, quote age and restriction checks, quota reservation, failure isolation, CORS and rate limiting. Added these to CI.
- [x] Four focused browser cases passed on desktop Chromium and iPhone WebKit emulation. The prior checkpoint passed all 134 Playwright cases. See PR checks for current results.
- [x] Documented operation, licensing, limits and rollback in worker/README.md.
- [ ] Confirm ownership, deployment and live snapshot behavior on the actual Cloudflare Worker before enabling the Pages client. The authorized account returned zero scripts.

## Worker deployment and verification
- [x] Verified the correct Cloudflare account, starter script, existing encrypted binding and workers.dev route. Deployed to propedge-api-sky-f722 without touching DNS or setting up a paid service. See worker/README.md.
- [x] Fixed the redirect option rejected by workerd. Confirmed simulated scheduled refresh and deduplication in Miniflare and validated a deployed cron refresh on 2026-12-17 at 21:45 UTC. The filtered index contained 178 player listings across nine NFL games and 62 across five NBA games. Checked one player's offers per sport, including alternates.
- [x] Exercised the branch using the Pages origin with local branch assets and actual Worker responses. Chromium used a certificate-validating curl relay for Worker responses due to a local test-browser trust error. iPhone 13 WebKit emulation used the Worker directly. Both added and removed an exact live pregame quote from each league and fit the viewport. No sportsbook session or wager.
- [x] Eight Worker unit tests and four focused browser cases including dual-source deduplication, exact alternates and provider failure passed. See GitHub checks for the full regression suite.
- [ ] Check production Pages after approved merge and verify on a physical iPhone. Billing history was outside the scoped OAuth grant. Keep monitoring Cloudflare Free quotas.
- [x] Rechecked a live NFL profile with two name matches and an NBA profile with 15 prop categories. Confirmed records now win exact-name ties and both listings remain selectable. Combined the matchup picker across sources, wrapped stat controls and prioritized current quotes. Both profile and builder checks passed with the real Worker in WebKit emulation and Chromium.

## Post-PR 33 audit • 2026-12-18
- [x] Compare actual free market inventory with normalization and sample production UI. See [audit](POST_INTEGRATION_AUDIT.md).
- [x] Preserve scorer, milestone and period labels, add automatic research and guard operator quota.
- [ ] Resolve conflicting NFL team evidence and confirm expanded Worker resource use before release.
- [ ] Verify the v37 production cache and all live display paths after approved rollout. Verify any future sportsbook handoff on device.

## PropEdge 2.0 audit, 18 December 2026

Production index matched main at 608bd11b (SHA-256 prefix 3fba837827f3). Worker returned current snapshots with 15 NFL and 12 NBA fixtures during the check. A sampled listing per league returned 486 and 1,240 quote rows respectively. A listing is not a guarantee of market coverage. The separate PR 35 Worker rollout was not verified in this audit.

Public product references informed workflow decisions only. [PropFinder](https://propfinder.app/) connects matchup sheets to usage research. [Outlier](https://outlier.bet/) emphasizes rapid filtering. [Props.Cash](https://props.cash/) described multi-sport analytics in public metadata, with interactive details behind JavaScript. [BettingPros](https://www.bettingpros.com/) groups picks and odds by sport and offers skip navigation. The [NBA glossary](https://www.nba.com/stats/help/glossary) shows why definitions matter. Use original controls, visible samples and units. No external records, code or design assets were imported.

- [x] 1. Keep the mobile dock, compact the home card, add keyboard and cross-league directory search. Check at 320px, Pixel 5, iPhone 13 and desktop.
- [x] 2. Reuse historical plots, alternate comparison, filters and game logs. Apply venue before lookback. Missing observations never count as losses. Correct mixed-source credit.
- [x] 3. Open Games for a date-specific team sheet or expand a single matchup. NBA uses earlier scored finals from the CC0-declared archive. NFL uses the current nflverse team defense snapshot (CC BY 4.0), even on historical dates. No per-row dates for defensive stats, so no NFL backtest or date-relative defense. No new NFL schedule-derived score metrics. See SOURCES.md for unresolved upstream rights and snap restrictions.

Phase tests live in tests/platform.spec.js. Run npx playwright test platform --retries=0. Mobile projects emulate devices. No purchase, provider change or production deployment.
- [x] 4. Named device-local slips, inline review count and removal undo. Existing pick editing, stale and duplicate checks, revalidation and copy flow retained.
- [x] 5. Edge breakdown uses recorded values for the chosen split and window. Median, mean, extrema, line difference and historical hits include denominators. No model probability, confidence grade or recommendation.
- [x] 6. Install assets, drawer start-league preference, concurrent directory read coalescing and automated beta checks. v39 caches shell files only. Data, odds and secrets stay out of the install cache.
- [ ] Physical install, assistive technologies, device-specific link handoff and volunteer beta sessions per BETA.md remain outstanding. No public invitation or deployment was made.

Automated checks on local candidate in desktop Chromium at 390px using axe-core 4.10.3 WCAG A/AA tags through 2.2 found two small Games targets. Enlarged the actions and reran on Home, Players, profile, Games, Lab and Parlay with no remaining reported violations on these screens. This is a limited automated scan. Production certification requires manual checks.

## PropEdge 3.0 research candidate

- [x] Production audit at d09526fa. PR 37 was merged into the research branch after PR 36 had reached main. This candidate includes the missing PR 37 merge and uses v40.
- [x] Shared NFL/NBA workload and matchup context, remembered Simple and Advanced disclosures, contextual definitions and Games coverage. No additional provider polling jobs. Browser state is scoped to the active league. Only historical stats timestamps are reused from loaded indexes.
- [x] Twelve-market projection replay and forward tracking, with signed error, closer/tied counts and distinct player totals. Existing ledger rows are preserved. Additional cohorts start on the next scheduled run after merge.
- [x] Local checks for independent workload denominators, missing data, mode persistence, snapshot age, navigation and 320px layout. Run npx playwright test beta3 tracker propline offline --retries=0.
- [ ] Human beta and physical device checks. No opening-line archive, medical assessment, real-time guarantee, production Worker change or predictive claim.

## Pro research · v41 candidate
- [x] [Verify v40 delivery and review mobile, tablet and desktop](PRO_RESEARCH.md).
- [x] Improve chart targets, saved shortcuts, launch and window preferences.
- [x] Compare two players within a league using recorded samples and venue filters.
- [x] Review free history and injury coverage. Keep unlicensed sources out.
- [x] Separate prospective errors from pending outcomes and baseline performance.
- [x] Bound cache writes, release event buffers and parallelize NFL metadata loads.
- [x] Update the [seven-day protocol](PRIVATE_BETA.md) and document future access boundaries.
- [ ] Review CI, approve release, recheck deployed assets, measure Worker account usage and run physical-device sessions. Do not infer these from emulation.

## v42 · scheduled starts
- [x] Match all 272 NFL and 1,230 NBA regular-season board rows to nflverse gametime and Eoin Moore's LeagueSchedule gameDateTimeEst by Eastern date, away and home. The optional sixth board field is HH:mm Eastern. A null time means unassigned. Initial import has 256 NFL times, 16 unassigned Week 18 placeholders and 1,230 NBA times. Existing nightly generators refresh these without new API calls.
- [x] Show the scheduled start in ET across Home, Games, research and the parlay flow. Preserve pick identity and expiration checks. A scheduled time is not evidence of live play. Separate score/price feeds retain their own timestamps.
- [x] Verify the 320px schedule path, unknown-time behavior and Eastern midnight and daylight saving conversions. Audit reconciled 209 NFL and 398 NBA finals without changing scores.

## v43 · parlay research
- [x] [Audit both leagues, compare four methods across 12 markets and document validation limits](EHR.md).
- [x] Freeze an offline prospective batch outside Pages. Keep every EHR unpublished.
- [x] Add lazy per-leg samples and shared-game observations. Preserve exact selection identity, edit, save and stale checks.
- [x] Exercise 320px keyboard flow, WebKit and Android emulation, eight responsive axe scans and local v42 → v43 cache migration.
- [ ] Score the original private batch once the December 20–27 records arrive. Validate on licensed market thresholds before reconsidering the display gate.
- [ ] After approved rollout, check physical phones, installed updates and Worker account metrics. The PR 40 Worker revision and free-plan billing remain unconfirmed.

### v44 · Game-first prop selection

- [x] Bring the v43 slip research and offline modeling work from #42 into the main-bound branch. That PR targeted feature/game-times.
- [x] Reuse team-code badges, local roster IDs and depth roles in the picker and full roster. No licensed team logo assets were found. NFL EDGE includes defensive ends. Generic DB and DL remain broad. KR and PR require a recorded role. NBA dual positions match either filter.
- [x] Group period-aware player markets, separate individual defense, preserve alternate quotes and restore the filtered picker after profile research. Team D/ST offers are outside the player-only feed.
- [x] Count unique unexpired loaded market keys per player. Index-only names say Check lines until explicitly opened. Filtering never requests missing prices. Current props only can therefore omit players whose prices have yet to load.
- [x] Run npx playwright test tests/builder.spec.js --retries=0 with desktop Chromium, iPhone WebKit and Android Chromium emulation. Cover 320, 390, 430, 820 and 1440 CSS pixels and every normalized worker catalog key including period variants. Fixtures test selection behavior, not live availability.
- [ ] After approval and Pages publication, verify the deployed v44 cache and assets, upgrade a returning session and smoke-test a real matchup in both leagues. Physical-device and screen-reader checks remain manual.

### v45 · Sportsbook visibility

- [x] Show one-tap book choices on profiles and in the builder. Count unique current books per market, mark expired books separately and keep every additional book available through All books. Counts span thresholds, so individual lines may have fewer books.
- [x] Keep the builder's selected threshold and profile reference aligned on a book change. Switching books alone leaves the slip untouched.
- [x] Test with npx playwright test tests/builder.spec.js -g "book shortcuts" --retries=0. Six cases passed on Chromium, iPhone WebKit and Android emulation.
- [ ] Verify the v45 shell and real market picker after approval and deployment.

### v46 · Investigate missing sportsbook quotes

- [x] Compare live v45 selections with the operator-only aggregate diagnostic. On Dec 19, the Worker returned no FanDuel prices in two NFL samples where the separate provider check accepted 50 and 48. Samples were taken at different times. Both required abbreviated team matching. Confirm the actual deployed bundle before attributing this to a particular release.
- [x] Reduce repeated Worker reads while browsing. Reuse up to 20 successful responses in tab memory for at most 45 seconds and never past source or quote expiry. Refresh bypasses reuse. Show limited-feed state and a player-specific FanDuel market toggle.
- [x] Run the eight-selection NFL/NBA walkthrough. Observed 39 requests before and 10 with local assets against the live Worker. The client cannot recover upstream omissions.
- [ ] Compare the active Cloudflare version against main, verify bindings and free plan, deploy if needed and check the next scheduled samples. The GitHub Pages merge alone cannot publish the Worker.

### v47 · Expected hit rate visibility

- [x] Reproduced the aggregate experiment from 432a156c and verified the frozen file digest in EHR.md. Twelve research markets, zero models cleared for line-specific publication. The 3,283 frozen forecasts were pending on December 19.
- [x] Added a public dashboard, player and matchup shortcuts, quote-specific historical breakdowns, saved selection access and L15 and season counts. Role filters, slip changes and the sportsbook pipeline remain separate.
- [x] Checked aggregate calibration, missing values, pushes, exact alternate thresholds, keyboard and mobile dialog navigation. Automated axe scans covered the dashboard and both leagues' builder and selection views at 320, 390, 430, 820 and 1440 CSS pixels. See EHR.md for reproduction.
- [ ] Physical phone, assistive technology and post-approval production checks. Revisit publication only after prospective settlement and validation at licensed sportsbook thresholds.

### v48 sportsbook review
- [x] Reproduce missing destinations, check official transfer contract, test private ID matching and isolated research sharing.
- [ ] After approval check live Worker refresh and quota, Pages cache migration and physical sportsbook app behavior. See worker/README.md.

### NFL Touchdowns of the Day · v50

- [x] Daily NFL snapshot, ranked top 15 on Home, kickoff and report filtering, player research navigation, tests and historical comparison.
- [ ] Verify the first NFL publication and production cache migration after approval.

The existing NFL job builds the current and following Eastern dates from the same nflverse regular-season snapshot (CC BY 4.0, see SOURCES.md). No new upstream calls or browser-loaded provider credentials. A scheduled kickoff, confirmed active roster, five most recent records on the current team, recent opportunities and five prior opponent dates are required. Only known integer rushing/receiving touchdowns, carries and targets count. A two-score game is one scoring game. Red-zone coverage is reported separately. Return, defensive and passing TDs are outside this definition. A player may be ranked without an available book offer.

For each path (rush/carry or receiving/target) let V be the player's five-game opportunities per game, L the league TDs per opportunity and A the league opportunities per team-game, from recorded prior games. Smooth the player's current-team season rate to P = (TDs + 5×V×L)/(opportunities + 5×V). Smooth the opposing defense to D = (TDs allowed + 5×A×L)/(opportunities allowed + 5×A). Sum V×P×D/L across paths, skipping zero volume. Sort descending, using player ID for ties. The score orders players only. It is neither a probability nor a measure of value at a price. The displayed defense ranks use raw rate allowed, highest first, with equal rates tied.

Run `python3 scripts/touchdowns.py --audit` from the repo root on the 46d36dbc data snapshot. This regenerates the file. Validation dates Oct 20–Nov 19, 2026 selected five games of smoothing over one, three or ten by graded top-15 scoring rate. The frozen choice scored 60/191 with 34 unresolved on Nov 20–Dec 19 vs 61/186 with 39 unresolved for unadjusted team-season player scoring frequency. These are up to 15 per date, using strictly earlier game dates. No claim of superiority. The retrospective comparison lacks as-of injury and roster archives and uses corrected history. Missing games remain unresolved. Selections across dates are dependent. Active status does not guarantee participation.

The UI excludes out/doubtful designations on exact fresh injury matches, flags questionable, removes started games by scheduled ET minute and rejects snapshots 36 hours old. Time changes and late inactives depend on upstream updates. The list is fetched on expansion and rechecked every five minutes while open. Verify with `python3 scripts/test_touchdowns.py` and `npx playwright test tests/touchdowns.spec.js tests/offline.spec.js --retries=0`.

### Projected lines · v51

- [x] Show the projected stat next to an exact player selection and the gap in stat units. Keep the experimental hit probability withheld. Collapse technical metrics on the research screen.
- [x] Audit all indexed players offline with `node scripts/audit-projections.cjs`. On dfd4b175, 448 of 677 NBA players and 336 of 1,925 NFL players have one or more eligible numeric full-game stats. The audit found 8,440 NBA and 2,050 NFL eligible player/market combinations. This crosses each player with every numeric full-game catalog key, including irrelevant positions. These counts do not measure available sportsbook offers.
- [ ] After approval verify v51 on Pages and check physical devices.

The projected line uses the existing Lab five-game model. On strictly earlier regular-season observations, predict each target with its five predecessors. Require the five latest values, a current-season record and at least ten complete past tests. Publish the mean only if absolute error averaged over those tests is below repeating the previous game. This is an experimental per-player screen with overlapping samples. It is not an independent performance guarantee. No bookmaker line, injury effect or invented team weights enter the estimate. Known out designations suppress the comparison estimate. Display past results when the model lacks support. NFL combined stats require every component on the same game. Binary markets have no numeric projected line.

For variation we replay each historical signed error once around the current estimate, bounding nonnegative stats at zero. The middle 80% of replayed values describe sensitivity to past errors. Enumerating all errors avoids random sampling noise. This is not a calibrated prediction interval. The separate tests at derived thresholds in EHR.md do not validate player-level probabilities against book lines.

Historical hits grade the requested side and threshold, excluding missing results and pushes. American odds are converted to the price's break-even rate, including margin. Only one simultaneous opposite price at the same event, player, market, format, threshold and book allows proportional margin removal. The displayed rate does not reveal a book's private forecast. Alternate selections change comparisons without changing the player's independent estimate.

### Pregame projections · v52

- [x] Retire v51 five-game estimates and scheduled v1 scoring. Old scripts and data remain historical controls.
- [x] Train by market, freeze eligible forecasts, compare against the selected line and retain season and historical evidence separately.
- [x] Document [model gates, limitations and reproduction](EHR_V2.md) and maintain [progress](EHR_PROGRESS.md).
- [ ] After approval verify shell v52, scheduled tracking and Pages output. No public hit probabilities without independent validation against actual pregame sportsbook thresholds.

### v53 · Player-first EHR
See [player research verification](docs/verification/v53/README.md) and EHR_PROGRESS.md. Do not release hit probabilities on the basis of stat validation alone.

### v55 · FanDuel exact kickoff and slip review
- Reproduced a production NFL 409 when the merged event kept the primary source kickoff ending in Z and PropLine used .000Z. Forward the matched detail's own ISO timestamp. Keep the Worker’s exact fixture, price, age and identity checks.
- A 5–10 minute FanDuel comparison can now be refreshed by the user. Only send a fresh, unchanged selection. A full slip must still have the same picks in the same order on open, copy or share.
- With patched client scripts and the live Worker, WebKit received HTTP 200 with three market and three selection parameters for an NFL same-game slip and a three-game NBA slip. No wager, direct key access or provider-response archive. This confirms URL generation only. Confirm the installed app and all legs separately on an eligible device.

### v56 · Permanent quality checks
- WebKit exposed stale clickable player results during search debounce. Retire those cards and invalidate pending responses on input. Verify the filtered count before chart navigation. Three repeated WebKit journeys passed. Model math unchanged.
- Initial CI passed 277/279 browser tests. Reproduced font-dependent visual differences on both Chromium layouts. Use bundled Manrope on Explore players and deterministic Linux font settings in quality.spec.js. Reviewed refreshed baselines with the same 0.2% limit. See PR #55 for final run links.
- Base 09923af5. Read AGENTS.md first and follow [the release guide](docs/quality/README.md). One focused branch, no changes to the data publishers, Worker, prices or model releases.
- Added locked test tooling, Playwright + axe journeys, Linux visual baselines, local Lighthouse CI, redacted Gitleaks, offline link, freshness, calibration and grade checks. Browser failures retain only diagnostic PNGs. Names now match visible controls. Homepage reserves content space, prioritizes the route graphic and defers the final ordered scripts.
- Local targeted tests 10/10 across desktop, iPhone WebKit and Android. Three-run local mobile medians before/after 67→96 performance, 5050→2220ms largest paint and 0.147→0.032 layout shift. At inspection static NFL/NBA quote snapshots had expired. Live Worker freshness and native slip acceptance are separate. No extra API calls. Optional public homepage checks returned HTTP 200 on all three hosts.
- Owner handoff: review all three required checks on the PR and screenshot changes, then the staged ruleset instructions. Main currently has four automated direct data publishers. Keep enforcement pending a tested migration. No permission changes, merge or deployment. Physical device and deployed cache verification remain post-approval.

### Data publishing review path · after #55
- Merge f84d3c23 deployed by Pages run 50838053387. All six changed site files matched the live bytes. Chromium and emulated iPhone WebKit switched leagues and opened Games, Parlay and Home with service workers blocked. Local offline suite 2/2. Live registration blocked by the runner TLS certificate, so returning-device migration remains unverified.
- Shared review mode for four publishers, inactive by default. See docs/quality/README.md before any activation. No settings changed. Local publication tests passed for direct and review modes including collisions, duplicate reviews, invalid inputs and PR creation failure. actionlint 1.7.12 passed on all four. Real App authorization, PR dispatch and approval latency still need an owner-approved trial. See the PR for regression evidence.

### v57 · Game-first research
- Branch ux/game-first. [Screenshots, measurements and reproduction](docs/ux57/README.md). Shared market priority, searchable full catalog, direct game-to-props shortcut, compact research and a modal slip preview. Changed the four component snapshots after visual review. Updated index and offline cache together.
- Local focused checks passed including 12 shuffled-market, 32 desktop integration, 3 expiry and 9 navigation/filter cases. Final mobile Lighthouse medians 96 performance, 100 accessibility, 2.178 s LCP and 0.011 CLS. Three-run mobile and desktop comparison reduced the first matchup journey from two clicks to one.
- Verify the full PR checks before release. No released EHR probability markets in the inspected snapshots. No new provider calls. Real-device INP, native sportsbook opening and live cache upgrade remain unverified.
- PR #57 found a shared-link hash navigation race. Retire the previous preview synchronously before opening the next one. Six repeated share journeys passed, including changing links while the previous dialog is still open.

### v58 · Player history freshness · 2026-12-21

- Production v57 on fc3b94b2 matched 25 checked Pages files, including Maxey's 97 records. Both browser engines showed FanDuel over 25.5 at inspection, with 2/5, 5/10 and 7/15. His last five points averaged 21.8. The 76ers last played Dec 17, next scheduled Dec 21. These are historical comparisons at a point in time.
- Refresh previously read prices only. Revalidate profile history on Refresh and every 15 minutes while visible, recheck the idle home view and expire coverage metadata. Recheck the NFL context generation, retry a mismatched roster once and retain existing stats with a warning on unsuccessful profile refresh. No additional sportsbook polling. A last appearance date differs from the league cutoff, upcoming game time and quote expiry.
- Run python3 scripts/audit-history.py (15,436 NFL and 35,979 NBA records, 223 and 424 team-pair finals reconciled), python3 scripts/quality-data.py, node scripts/audit-projections.cjs and node scripts/quality-links.cjs. All passed. Static fallback prices were expired. The separate Worker supplied current catalogs at inspection. No independent real-time price guarantee.
- New npx playwright test tests/freshness.spec.js --retries=0 passed 6 cases after isolating routed fixtures from the installed service worker. The actual service worker is tested separately by offline.spec.js. Screenshots in docs/quality/stats58-*.png use local published files with external feeds blocked. See PR checks for full regression evidence.
- After approval verify v58 installation and a returning session across the next daily publication. Historical files depend on scheduled daily imports and provider corrections. Same-count NBA corrections lack a per-file generation ID. No physical device, authenticated sportsbook or upstream live box-score verification.

### v59 · Market-first matchup board · 2026-12-21

- New default journey from a matchup to one-tap priced sides. Keep the original directory under By player for individual lookup, historical thresholds and the full catalog. Shared slip, research, offer validation and exact-link checks remain authoritative. Clear, share and transfer live in slip review. Review picks and Preview remain available while building.
- Use current lines only on the new board. Rank by last listed start or confirmed NFL first depth, then recent opportunities where available. Field goal attempts are a scoring workload proxy, not minutes. NFL uses attempts, carries, targets or unit snaps. No starter guarantee. Workload ordering stops once users interact. Show PE projection separately from EHR, using existing exact threshold release checks.
- The Worker catalog is player scoped. Hydrate up to eight verified IDs per preview, with a 16 ID per rolling minute preview limit in the tab. Other players via Next players or By player. Reuse existing short-lived cache and prioritize requested identities and slips. Worker limits still apply. No new provider, secret, service, data license, payment or deployment change.
- Verified a local v59 shell in Playwright against the existing Worker with the production Pages origin. NBA 76ers at Hornets and NFL Patriots at Chiefs showed named players, FanDuel lines and one-tap adds. Screenshots in docs/board59 are time-specific. They do not establish future price availability or native app handoff.
- Reproduce with npx playwright test tests/market-board.spec.js tests/propline.spec.js --retries=0, then npm test. Includes matchup-only Worker fixtures, failure, expiry, alternates, keyboard and axe. Local 55-case cross-browser pass during development. History, projections, quality-data and quality-links scripts passed. See PR for final release checks. After approval verify v59 install, old-tab upgrade and real phone slip flow. Roll back by reviewed revert with fresh shell version.

### NBA odds refresh recovery · 2026-12-21

- Production NBA returned stale after processing failures at 23:30 and 23:35 UTC. NFL refreshed. The main-only aggregate check 50926852314 reproduced HTTP 200 followed by NBA processing failure with 416 requests remaining. It did not expose the exact cause. Historical stats were separate.
- Worker uses the next reserved slot for a narrower NBA request and probes the full catalog after 15 minutes. No extra fetches, quota changes, client changes or renewal of old data. See worker/README.md for operations and rollback.
- node --test worker/service.test.mjs passed 22 cases. node scripts/quality-links.cjs passed. PR checks cover the browser suite. No UI change. Pending owner approval, Cloudflare authorization and live verification after deployment. GitHub Pages cannot deploy this Worker.

### v60 · Pregame matchup spreads

- Home, Games, builder slate and selected game show the favorite, points and reference book or pick’em. The reference is delayed after five minutes and disappears at ten minutes or kickoff. No estimate or moneyline conversion. Home reuses the existing cached board loader when enabled.
- Worker tests passed 23/23. Desktop and iPhone WebKit passed four spread journeys using local fixtures. The screenshots in docs/spreads61 are labeled test examples. See the PR for final CI and rollout status. Confirm live coverage after approval, including NBA priority mode. No changes to player math, credential access or scheduled request counts.
- FanDuel slip recheck. Expired draft prices used to block a transfer even after the same offer returned. Recheck exact offers on demand, keep other picks intact, show scheduled cutoffs and require review for changed prices. Prioritize slip lookups and refresh the Worker snapshot before transfer. No extra provider call on recheck. 26 focused tests passed without retries, including emulated iPhone and Android. Live v59 produced three-leg provider URLs for each league. Native prefill and v60 production behavior remain unverified.

### v61 · Missing player prices

- Dec 22 14:23 UTC, Pages v60, Worker 16 NFL games / 425 listings and 4 NBA games / 43 listings. Three NBA games that evening. Reproduced a false empty state after two eight-player previews and on return to the first game. Old code charged even cached and cancelled requests. All 772 NBA and 395 NFL static comparison quotes were expired at 14:26 UTC. These short-lived snapshots cannot replace the scheduled feed.
- Count actual Worker reads before optional previews, pause at 32 in the last minute and reuse validated in-tab data for at most 45 seconds or original expiry. Keep the 40/minute edge guard, honor 429s, resume visible previews, scope requests to team/unit/position, show partial coverage, and avoid contradictory navigation. An unavailable Pages revision or unrelated league roster no longer disables the active league. No provider calls added, no extended quote lifetime.
- Local v61 against production showed 8 NBA rows per game across 3 matchups. Returning to the first took zero extra Worker requests. Local focused regression 65 passed. Five-game synthetic scenario passed in desktop Chromium, Android emulation and iPhone WebKit. See docs/reliability62 for labeled fixtures. Worker 23 passed. History audit reconciled 224 NFL and 424 NBA finals. See PR for clean CI results.
- No production changes. After approval check Pages cache v61 on fresh and returning clients. Confirm navigation, recovery and slip integrity. Revert with a new cache version on regression. The live Worker still matches the pre-spreads deployment. PR #61's separate Worker release requires explicit approval and verification. No new Cloudflare login needed at inspection.

### v62 · DraftKings link sharing

- Allow Copy and native Share on validated DraftKings links and refresh delayed quotes. Keep the original provider URL intact. No changes to worker/handoff.mjs, book-links.js, the FanDuel URL paths, quotas or provider requests.
- 14 focused handoff and offline browser tests passed with retries disabled, including two-game NFL and NBA scenarios, mixed-price safety and unchanged copy/share. Worker 23 passed. Labeled mobile fixtures in docs/handoff63. See PR for production provider and full CI results. Native app prefill unverified. After approval check the v62 shell, both books, closed markets and physical devices without wagering. Revert with a new cache version if needed.

### v63 · Research and slip reliability

- Merged v62 Pages is live. Found repeat public index downloads, redundant slip scans, alternate prices resetting on redraw, missing chart pick identity and DraftKings drafts stuck on expired prices.
- Keep four directory files in tab memory for up to 30 seconds with independent clones. Manual price and history checks bypass reuse. No odds, logs or credentials in the directory cache. Reuse eligible offers only during synchronous slip paint. Preserve inspected book and threshold where still available. Retain changed picks for review.
- Local 390px Chromium search for Josh Allen then Tyrese Maxey, returning home after each and three browsing refreshes with fixture catalogs, fell from 66 to 38 data requests. This measures requests, not latency. 30 focused browser checks and 3 additional checks passed during development. 24 Worker tests passed. See PR for final checks and labeled screenshots.
- Full NBA event-size failures can now request one smaller, guarded recovery in the same tick with a separately reserved maximum of 24/day. Worst case 760/1000 including manual and link pools. No other failure gets an extra request. See worker/README.md. Pending owner approval for Pages and separate Worker release, then verify priority coverage, CPU, quota, restored service worker and slips. Revert client with a new cache number and restore prior Worker if needed.
- Release audit fix: isolate the actual NBA converter without relying on surrounding comments. 2,353 NBA and 62 NFL projections matched at issue time. At 16:50 UTC the NFL catalog had 28 fixtures but only 16 with player prices. Store spread-only fixtures in summaries without consuming detail rows. Worker dry build succeeded and 25 Worker tests passed. Live v62 Worker with candidate client returned exact two-game links on both books for each sport. One NFL DraftKings attempt lacked eligible second-game buttons before refresh and did not submit. Native prefill not tested.

### v64 · Quote freshness and handoff recovery
- Production v63 and its separately approved Worker were verified after #64. NFL recovered from storage errors. Three scheduled cycles showed 31 NFL games with 16 priced, 8 NBA with 3 priced. All four two-game combinations returned matching links in mobile WebKit. Native prefill remains unverified.
- New branch favors current main quotes over delayed main quotes, preserves alternates, labels delays at five minutes and separates unpriced games. Recheck inside the transfer dialog requires exact original picks and a new provider response. Neither the URL nor the quote deadline is extended. No new automatic requests, backend changes or subscriptions.
- Local Playwright with retries off on handoff, market-board and offline initially passed 33/35. Explicit refresh dropped the synthetic event in the two new recovery cases. Isolated the refresh fixture and both recovery cases passed alongside both screenshot checks. See PR for complete CI. Device acceptance, budget boundaries and sample screenshots in docs/transfer65.
- Owner review before merge. Verify v64 service worker, current lines and both books on Pages after approval. Revert with a fresh cache version if needed. No Worker deployment.

### Feed recovery after v64
- Pages serves v64. At 19:42 UTC on Dec 25 the NFL Worker was stale with event-size and no fixtures. Manual run 51837820968 confirmed HTTP 200 with 505 credits remaining before the NFL parser rejected the event. NBA priority returned four spread fixtures and zero player listings. This does not establish why NBA prices were missing.
- Extend bounded recovery to NFL using FanDuel and DraftKings. Same shared request pool and byte limits. Split overlarge SQLite rows by player inside the transaction rather than referencing an undefined variable or stripping transfer IDs. Run the manual diagnostic on priority books with fixed rejection counters. No additional diagnostic requests.
- 28 Worker tests passed, syntax and mocked four-call diagnostic passed, dry run 11.48 KiB gzip. See PR for full CI. No UI changes. After owner approval deploy the Worker separately, verify both live boards, run the manual check from merged main within daily limits, investigate any remaining missing quotes and restore the prior version on regression.
- Main and initial PR checks also failed on the Dec 25 Josh Allen historical line snapshot. Six tests depended on that player having no quotes. Supply an empty source only for the initial no-lines journey and isolate it from WebKit service worker interception. All original assertions and the offline suite remain. Three axe checks found a label mismatch for historical prices. v65 separates visible tap labels in the DOM and includes them in the accessible name. Verify the new cache on approved rollout.

### NBA team verification after #66
- Pages v65 matched the merged files. The approved #66 Worker was verified byte for byte. Its first scheduled NFL refresh recovered 28 games with 14 priced. Diagnostic 51841261338 counted 26,237 accepted NFL offers. NBA had 8,983 team mismatches, zero accepted player offers and three spread fixtures. Aggregate logs cannot establish the exact spelling used by the feed.
- Recognize only explicit NBA team labels corroborated by the directory and fixture. Single-component labels require matching external ID and normalized name. Tests cover all 30 franchises including reversed and conflicting codes. 29 Worker tests passed, Wrangler dry run succeeded. No UI, extra calls, paid services or matching changes for NFL.
- After separate owner approval, deploy, compare NBA listings and recheck NFL. Use the remaining manual dispatch only within quota on merged main. Restore Worker b3c5fae2-74c5-4173-8f11-acab5e94d859 on regression.

## December 27, 2026 — game-day coverage and v66

- [x] Updated NBA records through Dec 26 and published the forecast refresh on v65. Opened all 21 matchups in the production builder. Generated one exact two-game browser link per sport per book, with one separate DraftKings conflict. No installed-app acceptance test.
- [x] Candidate rechecks dated NFL Out reports and NBA participation, renders projection details on demand, prioritizes transferable pairs within equivalent lines, labels missing links and explains withheld markets. Follow successful trusted main history updates with a forecast refresh in direct mode. No Worker or paid changes.
- [ ] Check [evidence and limitations](docs/verification/v66/README.md), review CI and obtain approval. Verify v66 upgrade, history and follow-on job after release. Monitor incomplete book coverage, transfer conflicts and timeouts. Keep native handoff separate.

## December 27, 2026 — production stability audit

| Finding | Root cause and resolution |
| --- | --- |
| DraftKings selection had a price and no transfer action | The browser's feed merge could keep a comparison-only offer ahead of an identical transferable PropLine quote. Compare exact book, player, event, market, format, side, line and price before preferring the transferable record. Keep milestone, standard and alternate variants distinct. |
| Transfer errors gave unclear guidance | The review used a FanDuel-oriented fallback and did not explain missing identifiers on single picks. Review now identifies missing IDs, changed or stale offers, unsupported books, mixed books and size limits. Duplicate transfer rows and bare sportsbook homepage responses are rejected. |
| Restored drafts could drop research picks or retain repeated markets | The saved-leg validator required prices for research rows from the historical offer action. Restore valid unpriced rows and keep the latest selection for each repeated event/player/market in the active draft. |
| Open matchup projections stayed visible after kickoff | Projection eligibility was recomputed only on interaction. Recheck open matchups when kickoff arrives and require exact team, player and fixture matches. |
| Profile focus and context were lost | Rebuilding tabs removed keyboard focus and reselecting the current league ran the full switch flow. Preserve tab focus and make an active-league click a no-op. Show retry controls for failed directory/schedule loads, suppress obsolete price requests and reuse model results when changing comparison windows. |

The Pages client passes exact public quote fields to the Worker. The Worker resolves private canonical outcome IDs and validates the provider's echoed selections. No IDs were synthesized. PropLine transfer covers DraftKings, FanDuel and Fanatics when the exact current quote carries a usable identifier. FanDuel also has an existing experimental path for validated Odds API selections. Other catalog books are comparison-only. BetMGM jurisdiction handling and theScore's regional link availability remain unsupported.

Live Worker responses included 12 priced NBA matchups and 10 priced NFL matchups out of 26 NFL catalog fixtures. Fresh NFL DraftKings standard, alternate and two-game requests returned the expected DraftKings host with the `outcomes` query. Fresh FanDuel returned the expected add-to-betslip route. Aged requests returned 409 and no link. These checks exercise public production data and link generation. Native app prefill and jurisdiction-specific acceptance require real-device checks. No wagers were placed.

Production asset and returning-client verification requires the approved Pages release. Worker updates, if applicable, are released separately under the existing rollout instructions.

Browser CI follow-up. Slip review's shared message had dropped the distinction between a single-pick link and a full-slip link. Restore the full-slip label when multiple picks are selected and retain the detailed reason for each affected pick.

## NBA comparison replay on December 28, 2026

At e5c9cea3099e4d343fa13586d5e017c748c21541 (11:34:43 UTC), offline replay rose from 0 sides to 182 across 34 player/market/game records, including six Payton Pritchard sides. Require a unique same-revision fixture, the scheduled frozen start and a consistent event ID before allowing up to 15 minutes of NBA clock drift. Stop at the earlier time. Nine tests passed with `python3 -B scripts/test_ehr_v2.py`. Draft only. No archive backfill, forecast edits or probability release.

## December 28, 2026 — focused builder and price recovery

- Keep FanDuel, DraftKings, BetMGM, Fanatics and theScore Bet in the PropLine board and upstream request. The existing narrower recovery scope, sportsbook transfer checks and request budget still apply. The separate Odds API scope remains as configured.
- Place a refresh control next to the matchup's latest quote time. Keep injury sources below the selection controls and group sharing actions in the slip. Home, Games and player stats retain their existing controls.
- A saved DraftKings or FanDuel leg can become transferable after expiry when exactly one fresh, linkable PropLine quote confirms the original fixture, market, threshold, side, variant and price. Removed and repriced legs still require review.
- Add a 10:17 UTC NBA historical refresh opportunity alongside the 15:17 UTC slot. Both jobs use the same CC0 source and reconciliation gate. This is postgame box score data. Freshness depends on source publication. PropLine still checks pregame prices on five-minute slots.
- Production at 01:01–01:05 UTC returned two legs for each book in each sport. FanDuel NBA and DraftKings NBA used Warriors–Suns and Timberwolves–Nuggets. The NFL tests paired Giants–Lions and Ravens–Bengals across dates. One NFL FanDuel attempt returned a 409 before the next check succeeded. Native app prefill is unverified. The new request scope requires an approved Worker rollout. The v68 shell and NBA schedule require merge approval. No additional spending.

## Research to parlay

- Open the selected market when researching from the builder, including its historical chart when the original quote is withdrawn. Put the current reference quote's exact add, replace or remove action beside Back to parlay. The existing quote and slip validators remain the source of truth.
- Returning restores the player by stable player and market identifiers. Keep the matchup, filters and picks. Services, freshness thresholds and sportsbook handoff protocol are unchanged. Bump the offline shell to v69.
- Coverage includes adding the exact quote from the chart, returning to the same row, reviewing the slip, alternate-line preservation and quote withdrawal during profile load. Use the browser fixture for reproducible screenshots. Physical device and production rollout follow review.

## NBA price pipeline pilot

- Use `?nbaPipeline=1` and select an NBA matchup. The existing catalog and player endpoints share the stored snapshot timestamp. Read the catalog first, reuse only player responses from that snapshot, and withhold mismatched PropLine prices while keeping saved picks and existing Odds API fallback. The pilot applies to the selected NBA matchup. Default URLs retain the existing pipeline.
- The latest-price label carries source, snapshot and receipt times. New Worker writes add the verified timestamp on successful publication. The label still works with older snapshots. Clock readings use the service and browser clocks. Timings do not grant extra price validity or alter the exact transfer contract.
- Replay one matchup in `tests/propline.spec.js`. Check research, add, mismatched generation, recovery and the exact DraftKings request through intercepted routes. No additional upstream polling, paid dependency, credentials, bulk price access or provider retention. Stats and projection jobs continue independently for this first slice.
- Verify a published v70 build and the Worker timing field after approved releases. Use the pilot on one actual matchup before expanding coverage. Disable it by removing the URL parameter.

## Sportsbook link refusal diagnostics

Live Ravens–Bengals DraftKings requests returned the same HTTP 409 for one and two selections. The two-leg request matched two fresh publicly linkable quotes. Add allowlisted reasons to the Worker live tail so a future sample can distinguish storage and snapshot checks from a provider refusal. No public response, billing or provider request changes. The 29 Worker tests pass locally. The diagnostic requires a separately approved Worker rollout.

## Data overhaul #73, historical inputs

Phases 1–2 reuse the existing NFL importer and add a separate 2024 regular-season archive. It contains 18,112 player-games for 1,996 players across 272 finals. Repeating the pinned-input replay made zero additions or corrections. Tests cover correction replacement, recorded zeros, missing values, duplicates and rejection of disappeared records. No production model or browser payload consumes the added archive by default. Use the optional NFL validation dispatch to check for later upstream corrections.

Independent spot check against the NFL's 2024 Arizona–Buffalo Week 1 gamebook matched 30 fields for Josh Allen, Kyler Murray, James Cook and Greg Dortch. This is a four-player check. The user-provided 42-player-game audit and season reconciliation are internal validation. NBA source revision 593 was imported in an isolated directory and recorded 37,246 played rows through Dec 28 with four input digests. Keep the existing NBA and odds providers. MoneyLine and DunkAPI remain outside the ingest.

## Data overhaul #73, quote identity and forward research

The [phase verification](docs/verification/data-overhaul.md) records a published-endpoint coverage sample, the limits of alternative-provider checks, exact variant preservation and the prospective projection cohort. Main, alternate and milestone prices remain distinct on the player screen. The offline forecast audit checks 1,292 NFL and 7,876 NBA graded outcomes. Existing forecasts and release gates stay in place. Pages v71 follows approval. No Worker rollout is required.

## Same-book recheck and simpler research

Recheck matches the saved player, market, sportsbook and verified fixture. It restores an exact current offer, or opens a same-book picker and keeps the original selection until the user accepts a change. Closed, ambiguous and unavailable offers remain blocked. FanDuel and DraftKings transfer validation stays in place.

The slip keeps its primary action visible and groups secondary sharing and detailed warnings. Simple player research shows the line and last five games. Advanced mode and the chart still expose longer windows. The release uses Pages assets v72 and requires no Worker deployment. See `tests/propline.spec.js` and `tests/beta3.spec.js` for the recheck and research-mode fixtures. Physical sportsbook app handoff remains unverified for this change.

## Live parlay recovery

The published v72 iPhone WebKit journey added two NBA FanDuel legs across Pelicans–Pistons and Wizards–Raptors and received a validated link response. The live desktop journey also added an NFL DraftKings pick. The v73 candidate generated two-game links for FanDuel and DraftKings against the production Worker. The candidate FanDuel journey made 18 price reads, compared with 29 on the sampled v72 journey. The observations used naturally changing quotes. Native sportsbook app prefill requires a physical device.

The game picker now uses matchup cards. The sportsbook filter stays visible and follows the user across games. An exact fresh slip goes straight to the Worker for validation. A recheck after a declined transfer opens the same-book line choices if the quote changed. If a recheck still cannot produce a link, the dialog offers Copy picks and ends the retry loop. Ravens–Bengals returned Worker link status 409 for both a one-leg and two-leg DraftKings attempt. The two-leg request matched two unique, fresh, publicly linkable quotes. The Worker response did not distinguish local rejection from upstream behavior. Nothing replaces a pick without approval. See the handoff and market board browser fixtures. Pages assets move to v73 after approval. No Worker deployment is required.

## Eastern moneyline refresh

The board script now classifies scheduled windows for both Actions and the moneyline request. Moneylines run at noon, 4 PM and 8 PM Eastern. Midnight and 6 AM Eastern keep their existing prop eligibility. Both UTC cron entries, manual and main push behavior, the 200-credit reserve and stale-card rules stay in place. A run outside an eligible window does not backfill moneylines. The schedule check runs before provider secrets are used. See the offline tracker tests for both daylight offsets and skipped windows.

## Matchday mobile experience, Phase 1

Home now opens a direct matchup view with both rosters, common markets, and a route to the existing game prop board. The matchup uses the published roster index and preserves team, query, market, scroll and focus on in-app Back. It opens history before waiting for sportsbook prices. Home and drawer navigation share scroll restoration, and the old homepage player and Scores & odds shortcuts are consolidated into the existing navigation.

Pages shell v74 follows approval. This PR has no Worker or schedule changes. Phase 2 research layout work is separate. The draft PR records offline baseline and candidate timings, phone and desktop screenshots, and fixture-based coverage.

## Player research mobile experience, Phase 2

The profile opens a chart for the selected market. Market and line changes use the same chart area, and the selected time window carries across markets. Historical L5, L10 and L15 counts use only recorded values and keep pushes in the sample. The book panel searches posted offers and alternate thresholds while retaining exact selected lines. Projection details stay separate from historical counts. The selected quote’s direct EHR action stays available outside the projection disclosure.

The v75 Pages shell follows approval. Phase 1 v74 was verified live against merge 1dfed9111. Phase 2 preserves the existing providers and slip flows. The draft PR records offline phone and desktop measurements and verification.

## Product experience overhaul, Phase 1

The live v75 shell had no app history entries. Desktop Chromium and emulated iPhone WebKit left the app on native Back after in-app navigation. Two controlled desktop regressions reproduced the failure before edits, one for Matchday → player → chart and one for tab and sport switching.

The v76 candidate adds same-document entries for tabs, sports, Matchday and player profiles. It retains roster and matchup filters, chart range and book comparison state during navigation in the same open app. Profile restoration renders against current offers and reselects exact lines when available. Saved slips and existing price validation remain independent of navigation. Browser history stores only entry numbers. A full reload starts a new session history.

Review the draft's browser evidence before any release. Injuries, research discovery, and the delayed-price and chart timing work belong in subsequent isolated phases. No provider configuration, Worker deployment or production release for this phase.

## Product experience overhaul, Phase 2

Matchday and Games fixture cards use the existing dated injury panel. The builder places it before the market list, and the profile puts it next to the player header. Exact NFL player/team/fixture designations receive compact tags. Old releases retain a source timestamp and cannot set a designation. Missing and failed feeds have explicit status, and NBA remains unverified with an official report link.

A local 390px browser with the committed Jan 2 release displayed 14 Washington–Jacksonville and 10 Kansas City–Los Angeles designations, matching all 24 committed records for that date. See [the browser screenshot](docs/verification/v77/nfl-matchday.png). The existing injury publisher and fresh exact-game filtering remain in use. No extra feed or paid access.

## Product experience overhaul, Phase 3

Matchday's compact filters combine team, verified roster position and current offers from the exact matchup and selected market. NBA also supports a recorded last-team-listing filter. All players remain browsable by default. The quote filter uses already loaded, unexpired offers. Game chart labels now show recorded workload alongside date, venue, opponent and result where the underlying game log has those fields. Existing expandable workload, side-by-side player comparison, alternate lines and projections are reused.

The public product materials for Outlier emphasize moving between trends and line comparisons. Props.Cash emphasizes filtered prop research, Linemate accessible analytics, and BettingPros combines research with an odds and bet-management workflow. PropEdge keeps its own matchup-first navigation. Logged-in competitor functionality was not inspected.

Nine focused desktop tests passed, including three taps to the chart in both leagues, primary navigation, exact quote expiry, full market search and verified NFL workload. NBA has no minutes field in the current historical feed, so charts use recorded shot attempts wherever present.

## Product experience overhaul, Phase 4

Home player rows open the chart directly, removing an intermediate directory screen and letting browser Back restore the original search. Verified game logs can render before book prices arrive. Exact selections opened from the builder still wait for verification. A refresh or expiry redraw preserves the current historical market, range, filter text, reference and comparison selections where still present, focus, caret and scroll. Expired quotes remain historical references with their prices removed from the chart. The active slip remains independent.

The exact delayed-success and alternate-expiry regression passed on desktop Chromium and iPhone WebKit. An earlier focused run also passed the installed shell outage test on both browsers after updating its expected cache revision to read the candidate service worker. No source, quota, licensing or transfer configuration changes. Physical devices and native sportsbook prefill remain unverified.

Verified player history from a recent local read can be reused for 30 seconds in a bounded cache. Explicit statistical refreshes still revalidate the source. The current-season chart can render before the archived NFL context and model evidence are ready. The UI labels loading context and withholds pending projections. The final offline three-sample medians were 4.757 s in iPhone WebKit and 0.724 s in Chromium. Six targeted cases passed on the final revision, including PWA outage and delayed or expiring quote paths. See [screenshots and benchmark](docs/verification/v79/README.md).
