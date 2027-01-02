# Phase 4 reliability evidence

Serve the checkout locally, then run `node scripts/benchmark-research.cjs http://127.0.0.1:8197/`. The benchmark blocks external requests and empties public line snapshots, uses the same fixed date and Josh Allen search as the v75 study, and measures from the search-result click to the visible passing-yards chart. Browser caches are fresh for each of three samples.

| Harness result | Samples | Median |
| --- | --- | --- |
| v75 iPhone WebKit, prior study | See previous phase evidence | 5.23 s |
| v79 iPhone WebKit | 6.801 s, 4.368 s, 4.757 s | 4.757 s |
| v79 desktop Chromium | 0.750 s, 0.724 s, 0.506 s | 0.724 s |

The v79 iPhone median was about 9% below the prior v75 median. The environment and checked-in historical publication had advanced since the v75 study. The wide mobile sample range is a limit of this small benchmark. There is no physical-device timing claim. The chart opens in one tap after search or within three from Matchday.

Screenshots show a controlled book fixture injected after chart timing. The history bars use committed sports records. The fixture is not evidence of a live price or native sportsbook handoff.

[v75 iPhone](v75-iphone.png) · [v79 iPhone](v79-iphone.png) · [v75 desktop](v75-desktop.png) · [v79 desktop](v79-desktop.png)

The final focused revision passed six runs across Chromium and iPhone WebKit. These cover successful delayed pricing, an exact alternate's expiry with another quote still active, historical chart loading while context is blocked, and the installed shell during a simulated origin outage.
