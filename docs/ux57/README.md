# Game-first research · v57

| Local captures | Previous | Updated |
| --- | --- | --- |
| Pixel 5 emulation | [Home](beforephone.png) | [Home](afterphone.png) |
| Desktop Chromium | [Home](beforedesktop.png) | [Home](afterdesktop.png) |
| iPhone 13 WebKit emulation | | [Mahomes](NFLResearch.png) · [Attempts](NFLChart.png) · [Dončić](NBAResearch.png) · [Points](NBAChart.png) |

The first four upcoming games now lead directly into player props. Tap the matchup itself for game details. The existing All games link covers the whole schedule. Use All props to search, including by abbreviation or alternate lines on the profile. Double quotes match an exact stat name on profiles. The builder retains the most recent selection per market while that exact offer is available and keeps up to 12 matchup views in memory. Closing the drawer returns focus without navigating away. The existing saved-slip format is unchanged.

## Evidence and limits

All screenshots use repository data with external requests blocked. On the December 21 check, the released snapshots matched Mahomes at 30.36 pass attempts and Dončić at 36 points. Those are projections. No market in either snapshot had probabilityReleased enabled. PE EHR remains unavailable. Expired quotes are for historical research only. The audit found 0/395 NFL and 0/282 NBA static offers current at inspection. This does not measure live Worker coverage. Shuffled prices, same-line and alternate interactions use isolated browser fixtures. No native sportsbook transfer or real-device certification is implied.

### Interaction measurements

Run a static server with python3 -m http.server 8203 --bind 127.0.0.1 in each checkout separately. Run node scripts/measure-discovery.cjs from the new checkout three times per version. The probe blocks external requests and compares Home to the first selected matchup. Service workers are blocked for the comparison and tested separately by offline.spec.js.

| Median over three local runs | 25d1dbe2 | v57 |
| --- | ---: | ---: |
| Clicks, mobile and desktop | 2 | 1 |
| Home elements | 811 | 805 |
| Resource entries, mobile | 32 | 32 |
| Resource entries, desktop | 32 | 31 |
| Longest observed interaction event on phone | 32 ms | 32 ms |

The desktop baseline recorded a median maximum of 40 ms. No qualifying event was reported for the new desktop journey. The observer has a 16 ms threshold. Missing entries are not zero. Event Timing on this short scripted visit cannot establish a field INP percentile. Real-device measurements across representative sessions are still required for the 200 ms target.

### Performance

Run npm run test:performance after installation per the [release guide](../quality/README.md). For the earlier source, use the new Lighthouse config and reporting script to include accessibility with identical collection settings. Three local mobile lab runs per batch, external requests blocked. The baseline predates the last three automated score/injury updates. The first post-change pass overlapped browser tests. The final pass ran in isolation.

| Mobile medians | Before | Initial pass | Final |
| --- | ---: | ---: | ---: |
| Performance | 95 | 95 | 96 |
| Accessibility | 100 | 100 | 100 |
| Largest contentful paint | 2.341 s | 2.404 s | 2.178 s |
| Cumulative layout shift | 0.037 | 0.011 | 0.011 |
| Total blocking time | 42 ms | 47 ms | 51 ms |

Blocking time increased by 9 ms in the final local run. Scores are environment-dependent. A subsequent standalone probe reported 32 ms phone and 48 ms desktop interaction events. Automated accessibility checks cover a subset of WCAG. Verify screen readers, touch, zoom and cache upgrade on real devices before public release.

### Release checks

Use npm test with retries disabled, npm run test:performance, python3 scripts/quality-data.py and node scripts/quality-links.cjs. See the linked PR checks for the exact test count and commit. New journeys cover the homepage shortcut, per-sport market priority with reversed offers, full-catalog search, exact matching, alternate-line retention, stale counts, per-game filtering, tab scroll, drawer focus, removal and reload. Four Chromium baselines changed for the new slate header and projections shortcut. The comparison threshold is unchanged.

Owner review is required. No DNS, model, secrets, publishing or API changes. After approval check v57 asset URLs and cache migration on a returning device. Roll back by reviewed revert with a new cache version.
