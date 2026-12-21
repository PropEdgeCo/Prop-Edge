#!/usr/bin/env bash
# Local static app only. Never invoke lhci upload/autorun or use a service token.
set -euo pipefail
export CHROME_PATH="$(node -p 'require("playwright").chromium.executablePath()')"
python3 -m http.server 8198 --bind 127.0.0.1 >/dev/null 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
curl --retry 5 --retry-delay 1 --retry-connrefused --fail --silent http://127.0.0.1:8198/ >/dev/null
kill -0 "$server"
lhci collect --config=lighthouserc.cjs
lhci assert --config=lighthouserc.cjs
node <<'JS'
const fs = require("node:fs");
const results = fs.readdirSync(".lighthouseci").filter(f => /^lhr-.*\.json$/.test(f))
  .map(f => JSON.parse(fs.readFileSync(".lighthouseci/" + f)));
if (results.length !== 3) throw Error("Expected three Lighthouse reports");
const median = fn => results.map(fn).sort((a,b)=>a-b)[1];
const lines = [
  "### Local mobile Lighthouse medians",
  "Performance " + Math.round(median(r=>r.categories.performance.score)*100) + "/100",
  "Accessibility " + Math.round(median(r=>r.categories.accessibility.score)*100) + "/100",
  ...["largest-contentful-paint","total-blocking-time","cumulative-layout-shift"].map(k=>
    k + " " + median(r=>r.audits[k].numericValue).toFixed(3) + (k==="cumulative-layout-shift"?"":" ms"))
];
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join("  \n")+"\n");
JS
