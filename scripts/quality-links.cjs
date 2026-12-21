// Offline integrity checks for GitHub Pages, its PWA shell and published links.
// No sportsbook requests. A valid destination does not imply a live selection.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const destination = require("../book-links.js");
const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const base = new URL("https://propedgeco.github.io/Prop-Edge/");
const html = read("index.html");
const tags = (text) => [...text.matchAll(/<[a-z][^>]*>/gi)].map((m) => m[0]);
function attr(tag, key) {
  const match = tag.match(
    new RegExp("\\s" + key + "\\s*=\\s*([\x22\x27])(.*?)\\1", "is"),
  );
  return match?.[2]
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");
}
const elements = tags(html);
const ids = new Set(elements.map((tag) => attr(tag, "id")).filter(Boolean));
const pages = new Set(
  elements
    .filter((tag) => attr(tag, "class")?.split(/\s+/).includes("content"))
    .map((tag) => attr(tag, "id")),
);
const assets = new Set(),
  routes = new Set();

function local(ref) {
  const url = new URL(ref, base);
  assert(
    ref && url.origin === base.origin && url.pathname.startsWith(base.pathname),
    "Invalid Pages path",
  );
  const file =
    decodeURIComponent(url.pathname.slice(base.pathname.length)) ||
    "index.html";
  const absolute = path.resolve(root, file);
  assert(
    absolute.startsWith(root + path.sep) &&
      fs.existsSync(absolute) &&
      fs.statSync(absolute).isFile() &&
      fs.statSync(absolute).size,
    "Missing Pages asset: " + file,
  );
  if (file === "index.html" && url.hash)
    assert(
      ids.has(decodeURIComponent(url.hash.slice(1))),
      "Missing in-page anchor",
    );
  assets.add(file);
  return url.href;
}
function route(id) {
  assert(id && pages.has(id), "Navigation target missing: " + id);
  routes.add(id);
}
const allowed = new Set([
  "sportsbook.draftkings.com",
  "sportsbook.fanduel.com",
  "sportsbook.thescore.bet",
]);
function sportsbook(ref) {
  const url = new URL(ref);
  assert(
    allowed.has(url.host) && ref === "https://" + url.host + "/",
    "Unexpected sportsbook home",
  );
  return url.host;
}
const cached = read("sw.js").match(/\.addAll\(\s*\[([\s\S]*?)\]/)?.[1];
assert(cached, "PWA precache list missing");
const shell = new Set(
  [...cached.matchAll(/["']([^"']+)["']/g)].map((m) => local(m[1])),
);
const scripts = [html],
  books = new Set();
for (const tag of elements) {
  const ref = attr(tag, "href") ?? attr(tag, "src");
  if (attr(tag, "class")?.split(/\s+/).includes("book")) {
    books.add(sportsbook(ref));
  } else if (ref !== undefined && !/^https:\/\//i.test(ref)) {
    const href = local(ref);
    if (/\.(js|css)(\?|$)/.test(ref)) {
      assert(
        shell.has(href),
        "Script or stylesheet missing from the exact shell version: " +
          ref.split("?")[0],
      );
      if (/\.js(\?|$)/.test(ref)) scripts.push(read(ref.split("?")[0]));
    }
  }
  for (const key of ["data-page", "data-tab"]) {
    const id = attr(tag, key);
    if (id !== undefined) route(id);
  }
}
assert.deepEqual(books, allowed);
for (const src of scripts)
  for (const [, id] of src.matchAll(
    /\b(?:navigate|switchTab)\(\s*["']([^"']+)["']\s*\)/g,
  ))
    route(id);
for (const id of ["home", "research", "games", "projections", "parlay"])
  assert(routes.has(id), "Missing route " + id);
for (const [, ref] of read("arena.css").matchAll(
  /url\(\s*["']?([^"')]+)["']?\s*\)/gi,
))
  if (!ref.startsWith("data:")) local(ref);
const manifest = JSON.parse(read("manifest.webmanifest"));
local(manifest.start_url);
for (const icon of manifest.icons) local(icon.src);

function checkOffer(book, links) {
  // Check selection and event independently so fallback cannot mask a broken leg.
  assert(links.selection || links.game, "Missing destination");
  if (links.selection)
    assert(
      destination(book, { ...links, game: null })?.kind === "selection",
      "Invalid selection link",
    );
  if (links.game)
    assert(
      destination(book, { ...links, selection: null })?.kind === "event",
      "Invalid event link",
    );
}
for (const league of ["nfl", "nba"]) {
  const source = read("data/" + league + "-lines.html");
  let checked = 0;
  for (const tag of tags(source)) {
    const encoded = attr(tag, "data-links");
    if (encoded === undefined) continue;
    let links;
    try {
      links = JSON.parse(encoded);
    } catch {
      throw Error("Malformed sportsbook link metadata");
    }
    checkOffer(attr(tag, "data-provider"), links);
    checked++;
  }
  assert.equal(checked, (source.match(/\sdata-links\s*=/gi) || []).length);
  console.log(
    league.toUpperCase(),
    checked,
    "linked offers",
    checked ? "checked" : "(no linked snapshot available)",
  );
}

// Isolated negative controls. No fixture reaches the published directory.
assert.throws(() => local("#missing-quality-control-anchor"), /anchor/);
assert.throws(
  () => local("assets/missing-quality-control.js"),
  /Missing Pages asset/,
);
assert.throws(() => route("missing-quality-control"), /Navigation target/);
assert.throws(
  () => sportsbook("https://sportsbook.fanduel.com.example.invalid/"),
  /Unexpected/,
);
const sample = {
  selection:
    "https://sportsbook.fanduel.com/addToBetslip?marketId=42.1&selectionId=2",
  selectionId: "2",
  marketId: "42.1",
};
checkOffer("fanduel", sample);
assert.throws(
  () => checkOffer("fanduel", { ...sample, selectionId: "3" }),
  /Invalid selection/,
);
assert.throws(
  () =>
    checkOffer("fanduel", {
      ...sample,
      selection: sample.selection + "&selectionId=2",
    }),
  /Invalid selection/,
);
console.log(
  assets.size,
  "local files,",
  routes.size,
  "navigation targets,",
  books.size,
  "sportsbook homes checked offline",
);

// Explicit operator check only. No API keys, redirects, bet slips or tracking URLs.
if (process.argv.includes("--live-homes")) {
  (async () => {
    for (const host of books) {
      try {
        const response = await fetch("https://" + host + "/", {
          method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(8000),
        });
        const status = response.status;
        if ([404, 410].includes(status)) {
          console.error(host, status, "missing");
          process.exitCode = 1;
        } else {
          console.log(host, status, response.ok ? "reachable" : "inconclusive");
        }
      } catch {
        console.warn(host, "inconclusive (network or access restriction)");
      }
    }
  })();
}
