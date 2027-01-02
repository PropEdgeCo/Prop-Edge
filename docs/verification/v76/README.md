# Phase 1 navigation verification

The deployed baseline was Pages v75. Production was tested with a fresh browser context. The candidate was served locally with external requests blocked. Both ran on emulated hardware.

| iPhone WebKit journey | Live v75 | Local v76 |
| --- | --- | --- |
| Players, Games, Lab, Parlay, Home | 5 passed | 5 passed |
| Open and dismiss drawer, switch to NBA | 2 passed | 2 passed |
| Native Back and Forward around the sport change | 2 failed | 2 passed |
| Navigation to a visible Matchday card | 11.80 s | 1.25 s |

The Matchday load times are individual environment measurements. The live run used Pages and its public feeds. The candidate used a local server and blocked external traffic, so the times do not establish a speedup. Screenshots show the two Matchday sessions.

[Live iPhone](iphone-live-v75.png) · [Local iPhone](iphone-local-v76.png)

Two controlled desktop regressions failed before the fix. The candidate passed both, along with the NFL and NBA matchup-to-chart journeys, scrolled Home return, and filtered roster return on desktop. Android passed the existing two matchup journeys and the scrolled Home return. A concurrent local iPhone suite timed out before input dispatch in six tests. The later isolated iPhone journey above completed. GitHub Actions runs the full no-retry suite separately.

The first CI run measured layout shift of 0.1067 against a limit of 0.1. The candidate now sizes the loading area closer to its populated schedule and trend rows. The threshold remains 0.1. Refer to the final commit's CI for the release result.

The catalog, data sources, provider quota and sportsbook handoff logic are unchanged. Physical iPhone behavior and native sportsbook slip prefill were outside the test environment.
