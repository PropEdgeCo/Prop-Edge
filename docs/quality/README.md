# PropEdge quality and release guide

[Phone preview](iphone.png) · [Desktop preview](desktop.png). These are branch previews of the local Pages app. The phone uses emulated iPhone 13 WebKit. Changing schedules and prices are excluded from the four committed Chromium component baselines under tests/quality.spec.js-snapshots.

## Reproduce

Run from the root on Ubuntu 24.04 x64 with Node 24, npm, Python 3.12, bash, git, curl and tar. The lockfile is for development only. Use an isolated clean checkout with fonts-dejavu-core installed. Linux Chromium quality journeys use tests/visual-fonts.conf to keep fallback fonts and hinting consistent. No accounts or provider keys are needed.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx playwright install --with-deps chromium webkit
npm run test:quality
python3 scripts/audit-history.py
python3 scripts/test-history-audit.py
python3 scripts/test-injuries.py
python3 scripts/test-publication.py
python3 scripts/test_touchdowns.py
python3 scripts/test_ehr_v2.py
node --test worker/service.test.mjs
node scripts/audit-projections.cjs
python3 scripts/quality-data.py
node scripts/quality-links.cjs
BASE_SHA=$(git merge-base origin/main HEAD) bash scripts/quality-secrets.sh
npm run test:performance
npm test
```

- **browser-tests** runs the existing Python and Worker suites, all Playwright projects and the new keyboard, saved profile, navigation and layout tests. axe-core checks WCAG A and AA tags through 2.2 on Home, expanded player research and Games. Follow up with physical devices, screen readers, zoom, touch and motion checks. Automation alone cannot certify compliance.
- Visual acceptance compares rendered, deterministic search-adjacent research and forecast controls at 393 and 1440 CSS pixels with a 0.2% changed-pixel budget. Inspect differences. Only after a deliberate design change, regenerate locally on Linux with `npm run test:quality -- --update-snapshots`, review old and new images side by side and rerun without the flag. CI never updates references. Only actual and difference PNGs are eligible for three-day failure retention. Never upload traces, HARs, raw provider responses or Lighthouse reports.
- **release-integrity** verifies the index and new git history with checksum-pinned Gitleaks, then checks internal navigation, exact precache paths, published link identities, static quote lifetimes, mathematical consistency of thresholds and grades, and ungraded forecasts against the browser lookup. Stage intended files before scanning locally. Never print a secret. Revoke exposed credentials at their source and contact the owner immediately. Scan detections require review.
- Reproduce a freshness census with `python3 scripts/quality-data.py --as-of 2026-12-21T15:10:30Z`. Malformed payloads fail. A legitimate off-season or expired snapshot is reported separately from live coverage. Worker tests use fixtures. No paid provider, native app or live endpoint is required. Optional `node scripts/quality-links.cjs --live-homes` makes three HEAD requests to public book homepages only. Missing destinations fail, redirects and access restrictions remain inconclusive. A reachable home or valid selection format cannot prove a current selection is accepted.
- **lighthouse** runs three mobile simulations on a loopback static server with external HTTPS blocked. Median requirements are performance ≥80, largest contentful paint ≤4000ms, total blocking time ≤600ms and cumulative layout shift ≤0.1. Check the Actions summary. This is a lab budget, separate from field performance. Run on disposable isolated infrastructure without secrets. No report upload or hosted Lighthouse account.

## Owner setup for main

As inspected, main is unprotected and GitHub Pages publishes main from the root. No settings have been changed. Do not enable an unconditional PR requirement on today's publishing credentials. forward.yml, snapshots.yml, update_nba.yml and update_nfl.yml call scripts/publish-data.sh to push generated data directly using GitHub Actions. These pushes may not trigger downstream Actions. A PR-only rule would reject them.

1. In **Settings → Rules → Rulesets**, first protect main against deletion and force pushes. Keep an owner recovery route and test in a temporary branch before activation. Record current settings and confirm repository ownership. Do not give a generic automation or administrator role unrestricted bypass.
2. Before enforcing the remaining rules, migrate all four publishers together. Prefer validated data PRs opened by a narrowly scoped GitHub App with contents and pull request write on this repo only. Require independent checks and owner review before merging. GitHub's default workflow token can suppress downstream PR checks. Verify check delivery, concurrency and acceptable update latency. If every data publication cannot wait for owner review, separate the data publication target from the protected application branch first and approve that architecture explicitly. No publisher migration or bypass is included here.
3. Once the checks have run, target main in **Settings → Rules → Rulesets → New branch ruleset**. Require PRs, up-to-date branches, resolved conversations, dismissal of stale approvals, approval of the latest push by another reviewer, and all three always-running GitHub Actions checks named above. Select GitHub Actions as the expected source. Do not require the path-filtered NFL collect job globally. Require it for changes it covers. Prevent direct pushes, force pushes, bypasses and deletion. Preview/test before enforcement.
4. For explicit owner sign-off, confirm the owner handle has write access and use a catch-all entry in .github/CODEOWNERS for that handle, then require code-owner review. A single GitHub approval from an arbitrary writer does not establish owner approval. GitHub does not allow authors to approve their own PRs. If automation opens PRs under the owner's login, arrange a separate PR author or a separate trusted reviewer plus owner-controlled merge before enabling the rule. A sole owner should keep manual review until this is possible. Do not enable auto-merge.
5. Check that a failing PR cannot merge, an unauthorized direct push is rejected and the four approved publishing paths still operate. If migration fails, restore the recorded rules and publisher configuration under owner supervision. Never use a force push.

## Rollout

After owner approval, verify Pages deployment and cache v56, compare the live shell and versioned assets with the approved SHA, reload a previous installation online and offline, and exercise both sports, research, saved picks and delayed lines. If necessary revert the release via PR and issue a new cache version. This change does not deploy the Worker.
