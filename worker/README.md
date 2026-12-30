# PropLine operations

The GitHub Pages client stays on its original feed until `propLineHost` in `propline.js` is set to a verified HTTPS workers.dev origin. A blank value disables the additional feed. Neither provider key belongs in Pages.

## Data and terms

Reviewed on 2026-12-17 against the [official schema](https://prop-line.com/openapi.json), [docs](https://prop-line.com/docs), [pricing](https://prop-line.com/pricing) and [terms](https://prop-line.com/terms). Sections 1, 2 and 2a permit individual prices in public and paid products and private storage for research. Bulk redistribution, resale and mirroring are prohibited. Keep the normalized cache private. No dumps, downloads, public archives, general proxy or raw responses. Review terms before expanding use. No licensed Caesars, bet365 or Circa data. The allowlist excludes exchanges, DFS, sweepstakes and unknown operators. Book availability varies by jurisdiction.

The scheduled job requests numeric, milestone and binary player markets including supported periods via GET /v1/sports/{sport_key}/odds with X-API-Key, markets and max_age=600. League keys are football_nfl and basketball_nba. See catalog.mjs for every requested key and mapping. Prices are American integers. Rejects suspended, in-play, unsupported period, restricted and missing or withdrawn outcomes. Alternate thresholds use line_type. Market last_update must match last_seen_at. A unique active roster identity and Eastern fixture must agree. The browser merges on league, both teams and date with at most 15 minutes of start-time difference and uses the earlier cutoff. It preserves exact existing selection links. PropLine picks have no assumed deep links. A changed event identifier can require reselecting a leg.

The league route returns fixtures, optional spread references and listed player identifiers. A player route returns a filtered price view for a selected identifier. This is an end-user display service. CORS is not authentication. The edge limits requests by IP per location. Visitors never trigger provider requests. The singleton SQLite Durable Object reserves two requests per five-minute UTC slot before awaiting I/O, at most 576 regular calls per day of the free 1,000, plus the separately reserved recovery pool below. A 401, 403, 429, unexpected quota or 100 remaining stops polling until the next UTC day. Manual probes are separate and cost up to four calls each, with four daily dispatches allowed by the updated workflow. The Odds API quota is unchanged. A five-minute-old snapshot is delayed and expires at ten minutes or kickoff, whichever comes first. Provider outages do not renew expired quotes. Oversized or malformed responses fail closed. Per-event memory and CPU, scheduled delivery, SQLite limits and edge throttling need observation on the real account. See [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [Durable Objects Free](https://developers.cloudflare.com/durable-objects/platform/pricing/).

## Verify, deploy and roll back

1. Confirm the account has Workers Free, the existing propedge-api-sky-f722 service and encrypted Propline-api binding. Use Wrangler device login with account:read and workers_scripts:write. Keep credentials outside the repository. Confirm the workers.dev route is enabled. Inspect current code, bindings, migrations, triggers and deployment version. Record prior settings privately. Stop on an unrelated service or a conflicting route. No DNS permission is needed.
2. Run the commands below from the root with Wrangler 4.176.0. The manual Verify PropLine coverage action uses the separate GitHub secret and prints only aggregate checks. Never upload raw payloads or traces from authenticated sessions.
3. Deploy only after reconciling existing settings. Use `wrangler deploy --config worker/wrangler.jsonc`. Check /health, then /v1/NFL and /v1/NBA with the actual Pages Origin after a scheduled tick. Use only an identifier returned by the relevant index to verify one player, checking timestamps, fields and absence of credentials. Test wrong origins and unsupported requests. Inspect the next refresh and quota usage. Confirm no paid resources were enabled.
4. Set the verified public origin in propline.js, increment the client and service worker versions together, test and request review. Never merge as part of Worker rollout.
5. For rollback, disable the additional client origin and restore prior Pages assets through review. Remove only this job's cron and restore the recorded Worker version and triggers. Wrangler rollback cannot undo a Durable Object migration. If incompatible, redeploy the previous source while retaining the SQLite namespace and migration history. Preserve secrets. Verify existing odds, saved slips and scheduled jobs. Log out of Wrangler.

```sh
node --test worker/service.test.mjs
npx playwright test
wrangler deploy --config worker/wrangler.jsonc --dry-run
```

## Deployed service

The existing Worker is [propedge-api-sky-f722](https://propedge-api-sky-f722.db59th5d46.workers.dev/health). The original deployment was the Cloudflare Hello World starter without scheduled triggers. The Worker binding is named `Propline-api` and the separate GitHub Actions credential is `PROPLINE_API_KEY`. Both stay encrypted. No Cloudflare deployment token is required in GitHub. Use Wrangler device authorization with the owning Cloudflare login.

A new empty SQLite namespace arms one initialization alarm. It uses the same slot reservation as the cron and cannot run again after a reservation. The Worker reads roster and schedule files from Pages with a fallback to the same public repository on main. Redirects are rejected without forwarding credentials. The latest refresh status is returned without upstream error text. A delayed or failed refresh cannot extend the life of a price. The Worker serves only filtered player selections. Never treat a successful health response as proof of odds coverage.

The branch references the production host only on the Pages origin. Local development and CI use isolated test data. Recheck the production Pages origin after merge. A client running on another origin needs an explicit change to both origin checks.

## Proposed v48 transfer and rollback

The original board had prices without destinations. A production sample on December 20 UTC returned 48 FanDuel quotes for Patrick Mahomes and 123 for Nikola Jokić with zero linked selections. The previous Odds API FanDuel path can only use a supplied selection. Its indexed multi-pick URL remains experimental.

Rechecked the [OpenAPI contract](https://prop-line.com/openapi.json) and [terms](https://prop-line.com/terms). The scheduled odds request adds includeBookIds. The private game row retains the canonical outcome ID and drops IDs before sacrificing prices on oversized rows. Public responses expose only a capability flag. Test memory against actual NFL and NBA refreshes before relying on the increased input size.

The earlier description of visitor requests applies to browsing only. Explicit POST /v1/slip resolves 1–12 picks at one book against current private records. Only the Worker calls GET /v1/bet-links/parlay. An outcome ID can survive a line move. Every returned ID, event, market, period, name, description and point must agree in order and a second read must still match. Only provider-supplied HTTPS destinations on allowlisted FanDuel, DraftKings and Fanatics hosts can pass. Host mismatches and rejected combinations fail closed. BetMGM requires jurisdiction handling and theScore US links use Ontario pricing, so both are deferred. A successful response cannot verify the bookmaker accepted a slip. No wager is placed.

Up to 144 link calls per UTC day, one every five seconds globally, plus 576 scheduled, up to 24 size recoveries and up to 16 manual calls gives 760 of 1,000 assuming the documented quota and no other consumers. Rate limiting and reservations also cover failures. Visitors can consume the dedicated link pool. No new paid services. Link issuance stops on auth, quota or reserve problems. A research URL contains sender-provided pick labels, public roster identifiers and original prices in a visible fragment. Anyone with it can see and modify them. There is no provider payload, private ID, saved selection key, account data or actionable URL. No automatic import or transfer.

After approval deploy the Worker first, verify the scheduled refresh, per-book URL host and exact outcomes in an authorized location on real devices. Verify individual, same-game and cross-game slips separately without wagering. Check quota, CPU and row sizes. Roll back the Worker version on regression and restore the previous Pages release. Older clients ignore the capability flag and newer clients hide provider actions when absent.

Overlarge player-detail rows split at player boundaries in the existing transaction. Keep all private link references, one lookup per player and the same 30-row cap. An indivisible oversized player or excessive row count aborts publication. Existing timestamps still expire. No migration required.

## NFL and NBA refresh recovery

The [documented odds endpoint](https://prop-line.com/openapi.json) accepts a comma-separated bookmakers filter. After a full NFL or NBA processing or storage failure, or an interrupted refresh still marked checking, the next scheduled slot requests FanDuel and DraftKings for NFL, plus theScore Bet for NBA. The same market list, periods, identity checks, price age and link requirements apply. Priority mode may have fewer books, players and markets. Its validated snapshot replaces the old one atomically. The normal full-scope probe interval after a failure is 15 minutes. Never extend existing timestamps.

For a full NFL or NBA event exceeding the 16 million character safety limit, discard the entire response and reserve one priority request before retrying in the same five-minute slot. The shared UTC budget permits at most 24 such requests daily across both sports and requires more than 101 remaining credits. Requests that fail still consume the reservation. Recheck full scope after one hour for this failure only. No in-slot retry after a priority failure, malformed JSON, network error, timeout or provider quota stop. The dashboard may show fewer markets during recovery. Verify the live scheduled run after an approved Worker deployment and restore the prior Worker version if monitoring shows a regression.

Inspect last.mode, last.state, last.reason and last.probeAt on the existing league route from the Pages origin. These describe the latest attempt. Check status and at separately to verify what is actually being served. An HTTP 200 alone is insufficient. The operator check on main uses the full market list within the recovery book scope, reports aggregate acceptances by book and uses fixed rejection categories. This is not an all-book sample. An oversized event fails the diagnostic but allows the other sport to run. Quota and authorization failures still stop both. Do not print raw exceptions or payloads.

After authorized deployment, monitor the first eligible tick and the next full probe, verify a current named player and check NFL independently. A failure affecting both scopes still expires normally. No schema migration or DNS changes. To roll back, restore the previous Worker version and verify a fresh scheduled snapshot. The previous version ignores extra refresh metadata.

### Pregame matchup spread

The [documented odds markets](https://prop-line.com/docs) include `spreads`. Request it with player props on the existing schedule, including priority mode. No extra upstream calls or paid services. The league summary may contain one display-only full-game reference from FanDuel, DraftKings or theScore Bet in that order. Require a matching fixture and two opposing main lines from the same update. Only book, signed home points and observation time leave the Worker. A spread-only game has an empty player list. Omit unavailable, ambiguous, suspended, expired and started markets. Never use this for model inputs, slip transfer or sportsbook ranking.

After approval publish the Worker, check real pairs and player counts in both scheduled refreshes, then verify the v60 shell. Watch the existing event size and storage limits. No migration required. Restore the previous Worker version and revert the frontend with a new cache version if necessary.

Spread-only games use the existing league summary and no player-detail row. At most 30 fixtures with player offers can consume detail rows. The summary remains subject to the same byte limit and atomic rollback. No schema migration or new public route is needed.

### NBA player team matching

The scheduled fixture must still match the date and both competing teams. In addition to the full team name, accept a franchise code plus its exact nickname from the directory. A bare NBA code or nickname also needs a unique matching external player ID and an exact normalized roster name. Reject conflicting components and IDs. Check the aggregate teamMismatch and abbreviatedTeam counts after rollout. Never infer a team from a suffix alone.

## Link refusal diagnostics

After an approved Worker deploy, use a short authenticated Workers live tail filtered to `Sportsbook link unavailable` during a normal slip request. The console records only a fixed reason or an upstream HTTP status. Persistent observability stays disabled. The public response remains a generic 409. A tail can distinguish a local exact-selection mismatch, cooldown, quota guard, upstream refusal, response identity mismatch or a quote change during the request. Record the reason and public status only. The diagnostic performs no extra provider requests.
