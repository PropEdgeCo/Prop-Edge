# PropEdge engineering instructions

Read this file before every task. Then read the latest handoff in DEVELOPMENT.md, any narrower instructions, and relevant tests. Check the branch, status, recent main changes, open PRs and affected workflows. Preserve unrelated edits. Start a focused branch from current main. Never merge or deploy without explicit owner approval.

## Product and architecture

PropEdge helps people research NFL and NBA player outcomes. Preserve the GitHub Pages static app at /Prop-Edge/, relative asset paths, installability, offline navigation and existing data refreshes. The root index.html loads classic scripts in dependency order. app.js, arena.js and directory.js handle navigation, rosters, search, favorites and comparison. research.js and props.js render histories and charts. books.js and propline.js reconcile lines. desk.js, builder.js, slip-research.js, share.js and book-links.js support exact selections, saved slips and sharing. EHR research and validation live in ehr.js, line-model.js and scripts/ehr_*. See EHR_PROGRESS.md before model work. Python and Node jobs publish validated public data under data/. The separate Cloudflare Worker and its private storage are described in worker/README.md. Reuse existing code and sources.

## People and tools

One integrator owns the branch. Delegate independent implementation, UI/UX, QA, statistical checks or performance work when agents are available and delegation saves effort. Give each a distinct scope, expected evidence and file ownership. Independently inspect returned work. Use medium reasoning per project preference. Keep a concise handoff in DEVELOPMENT.md with decisions, commands, results, limitations and next work. Update EHR_PROGRESS.md for modeling milestones.

## Invariants

- Strict $0. No paid services, trials, payment details, DNS or permission changes. Use approved free infrastructure and pinned open-source tooling. Check license, redistribution, retention, commercial display and quotas before using a feed or image. Defer unsupported coverage.
- Treat the entire checked-out Pages tree as public. Keep credentials in encrypted Worker or GitHub secrets. Never expose raw restricted data, provider IDs intended to remain private, keys, private logs, tokens or sensitive test artifacts. Validate CORS, input, dates, allowlists, timeouts, shared quotas and failure paths. Deduplicate and cache only within license and freshness bounds. CI uses local data and mocks without provider calls.
- Keep exact team, player, event, market, period, format, book, line, side and price. Revalidate freshness on transfer. No substitutions, guessed links or wagers. Label delayed, stale, unavailable and injury information honestly. A browser URL does not verify native slip loading.
- EHR concerns the expected player-game stat. Keep it independent of sportsbook prices and distinguish it from historical frequency, line comparisons, implied chances and predictive probabilities. Never invent data or confidence. Use verified pregame inputs, chronological fit/calibration/validation/test splits, deterministic seeds, predeclared thresholds, baselines and prospective grading. Preserve release criteria in scripts/ehr_publish.py and EHR_V2.md. Account for pushes, voids, missing records, uncertainty, alternates and correlated legs. Withhold unsupported forecasts and percentages. Require evidence for probability and performance claims.
- Preserve black, gold and silver styling, typography, visible focus, permanent navigation, responsive charts, compact filters, back position and saved picks. Test keyboard and touch, accessible names, contrast, zoom, reduced motion, safe areas, loading and empty states against WCAG 2.2 AA. Check 320/390/430px, tablet, Android and desktop. No horizontal page scrolling or controls hidden behind navigation.

## Verification and release

Follow docs/quality/README.md. Run focused tests while editing and the full workflow before release. Never disable tests, weaken thresholds, change assertions to hide regressions or auto-accept screenshots. Review all baseline changes. Keep versioned references in index.html and sw.js aligned, bump the PWA cache and test offline updates. No secret-bearing jobs on PR code. Keep automation data-only. After approval verify actual deployed files, fresh and returning clients, both sports and relevant jobs. Roll back by reviewed revert with a fresh cache version.

## Mandatory definition of completion

Mark every item with evidence in the PR. State the reason and evidence for any genuinely inapplicable check. An unresolved requirement stays open.

- [ ] Requested behavior implemented.
- [ ] Existing features preserved.
- [ ] All relevant automated checks pass without retries.
- [ ] Mobile, tablet and desktop verified, with emulation distinguished from hardware.
- [ ] Accessibility checked with axe and manual interaction.
- [ ] Data accuracy, provenance, freshness and applicable model math verified.
- [ ] No new security issues identified after review and secret scanning.
- [ ] Screenshots, reproducible commands and check links supplied.
- [ ] Known limitations, deployment dependencies and handoff documented.
- [ ] Dedicated PR ready for owner review. Production verification follows approval.
