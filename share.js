// Sender text is untrusted. Shared records never become actionable picks.
const researchShare = (() => {
  const byId = (id) => document.getElementById(id);
  const fields = [
    "playerId",
    "name",
    "matchup",
    "market",
    "side",
    "line",
    "format",
    "bookId",
    "book",
    "price",
  ];
  const shareBooks = new Map([["fanduel","FanDuel"],["draftkings","DraftKings"],["fanatics","Fanatics"]]);
  const hosts = new Map([
    ["fanduel", "sportsbook.fanduel.com"],
    ["draftkings", "sportsbook.draftkings.com"],
    ["fanatics", "sportsbook.fanatics.com"],
  ]);
  function unpack(rows) {
    if (!Array.isArray(rows) || !rows.length || rows.length > 16) throw Error();
    return rows.map((row) => {
      if (
        !Array.isArray(row) ||
        row.length !== fields.length ||
        !row.every((v, i) =>
          i === 5 || i === 9
            ? Number.isFinite(v)
            : typeof v === "string" && v.length <= 128 && !/[\p{C}<>]/u.test(v),
        )
      )
        throw Error();
      const p = Object.fromEntries(fields.map((k, i) => [k, row[i]]));
      if (
        !/^(NBA-\d{1,10}|NFL-\d{2}-\d{7})$/.test(p.playerId) ||
        !p.name ||
        !p.matchup ||
        !p.book ||
        !/^\w+$/.test(p.bookId) ||
        !/^\w+$/.test(p.market) ||
        !["Over", "Under"].includes(p.side) ||
        !["", "binary", "milestone"].includes(p.format) ||
        !Number.isSafeInteger(p.price) ||
        Math.abs(p.price) < 100 ||
        Math.abs(p.line) > 100000 ||
        (p.format === "binary" && p.line !== 0.5) ||
        (p.format === "milestone" &&
          !(p.line > 0 && Number.isInteger(p.line + 0.5)))
      )
        throw Error();
      return p;
    });
  }
  function url() {
    const rows = legs.map((p) => fields.map((k) => p[k] ?? ""));
    unpack(rows);
    const code = btoa(
      String.fromCharCode(...new TextEncoder().encode(JSON.stringify(rows))),
    )
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "");
    if (code.length > 7000) throw Error();
    return location.origin + location.pathname + "#research1=" + code;
  }
  const status = (text) => (byId("copyStatus").textContent = text);
  async function share(native) {
    let link;
    try {
      link = url();
    } catch {
      return status(
        "Research links require 1–16 complete sportsbook picks. Copy picks as text instead.",
      );
    }
    if (native && navigator.share) {
      try {
        await navigator.share({ title: "PropEdge research slip", url: link });
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      status("Research link copied · anyone with it can see these picks.");
    } catch {
      const input = byId("copyText");
      input.value = link;
      input.hidden = false;
      input.select();
      status("Copy the selected research link.");
    }
  }
  function dialog(label) {
    const modal = node("dialog", null, "sharedDialog"),
      header = node("div", null, "ehrHead"),
      body = node("div", null, "ehrContent");
    modal.setAttribute("aria-label", label);
    header.append(
      node("strong", label),
      action("Close", () => modal.close(), "jump"),
    );
    modal.append(header, body);
    document.body.append(modal);
    modal.onclose = () => modal.remove();
    modal.onkeydown = (e) => e.stopPropagation();
    modal.showModal();
    return { modal, body };
  }
  let activePreview;
  function preview() {
    // A hash navigation can precede the previous dialog's queued close event.
    // Retire only the research preview, leaving sportsbook review independent.
    if (activePreview) {
      if (activePreview.open) activePreview.close();
      activePreview.remove();
      activePreview = null;
    }
    if (!location.hash.startsWith("#research1=")) return;
    const { modal, body } = dialog("Shared research");
    activePreview = modal;
    modal.addEventListener("close", () => {
      if (activePreview === modal) activePreview = null;
    }, { once: true });
    let picks;
    try {
      const code = location.hash.slice(11);
      if (!/^[\w-]{1,7000}$/.test(code)) throw Error();
      picks = unpack(
        JSON.parse(
          new TextDecoder("utf-8", { fatal: true }).decode(
            Uint8Array.from(
              atob(code.replaceAll("-", "+").replaceAll("_", "/")),
              (c) => c.charCodeAt(0),
            ),
          ),
        ),
      );
    } catch {
      body.textContent = "Invalid or incomplete research link.";
      return;
    }
    body.append(
      node("p", "Sender’s picks · unverified. Your slip is unchanged."),
    );
    const list = node("div");
    list.setAttribute("aria-live", "polite");
    let timer;
    function draw() {
      clearTimeout(timer);
      list.replaceChildren();
      const quotes = liveBooks();
      let until = Infinity;
      for (const p of picks) {
        const matches = quotes.filter(
          (q) =>
            p.playerId === (q.league || "NFL") + "-" + q.player &&
            p.market === q.market &&
            p.bookId === q.bookId &&
            p.book === q.book &&
            p.side === q.side &&
            p.line === q.line &&
            p.format === (q.format || "") &&
            p.matchup === eventLabel(quoteEvent(q)) &&
            p.name === bookedLeg(q).name &&
            Date.parse(q.updatedAt) <= Date.now(),
        );
        const q =
          matches.length === 1 && !matches[0].requiresSelection
            ? matches[0]
            : null;
        if (q)
          until = Math.min(
            until,
            Date.parse(q.expiresAt),
            Date.parse(quoteEvent(q).startsAt),
          );
        const item = node("section");
        item.append(
          node("strong", p.name + " · " + pickLabel(p)),
          node("div", p.matchup + " · " + p.book),
          node("div", "Original " + priceText(p.price)),
          node(
            "div",
            q
              ? "Latest " +
                  priceText(q.price) +
                  (q.price !== p.price ? " · Price changed" : "") +
                  " · " +
                  new Date(q.updatedAt).toLocaleTimeString()
              : "Exact offer unavailable or unchecked",
            "accent",
          ),
        );
        list.append(item);
      }
      if (Number.isFinite(until))
        timer = setTimeout(draw, Math.max(1, until - Date.now() + 1));
    }
    const refresh = action(
      "Check current lines",
      async () => {
        refresh.disabled = true;
        try {
          await loadBooks();
          const paths = [];
          for (const p of picks) {
            const league = p.playerId.slice(0, 3),
              id = p.playerId.slice(4);
            if (
              propLine
                .board(league)
                .some(
                  (g) =>
                    eventLabel(g) === p.matchup &&
                    g.players.some((x) => x.player === id),
                )
            )
              paths.push(league + "/" + id);
          }
          if (paths.length) await loadBooks(true, false, paths);
        } finally {
          refresh.disabled = false;
          if (modal.open) draw();
        }
      },
      "btn secondary",
    );
    body.append(refresh, list);
    draw();
    modal.addEventListener("close", () => clearTimeout(timer));
  }
  // A saved quote can expire while the very same offer is still available.
  // Recheck the entire draft together, without touching the saved slip.
  function recheckBook() {
    const id = legs[0]?.bookId;
    return legs.every(p=>p.bookId===id) && shareBooks.get(id);
  }
  const recheckedPicks = new WeakSet();
  const usingBookReview = pick => recheckedPicks.has(pick);
  function focusBookChoice() {
    const editor = byId("legs").querySelector(".editPick[data-book-review]");
    if (editor) {
      editor.open = true;
      const target = editor.parentElement.querySelector(".acceptPrice") ||
        editor.querySelector("summary");
      target.scrollIntoView({block:"center"});
      target.focus({preventScroll:true});
    } else if (!byId("transferBook").hidden) {
      byId("transferBook").focus({preventScroll:true});
    }
  }
  function reviewCheckedPicks(before) {
    const offers = liveBooks();
    let confirmed = 0, choices = 0;
    legs = before.map(p => {
      const available = sameBookOffers(p, offers);
      const matches = available.filter(q =>
        matchesRecheckedQuote(p, q) && Date.now()-Date.parse(q.updatedAt) < 300000);
      const duplicate = before.some(other => other !== p && !pregameClosed(other) &&
        other.matchup === p.matchup && other.playerId === p.playerId && other.market === p.market);
      if (matches.length === 1 && !duplicate) {
        confirmed++;
        return {...p,...bookedLeg(matches[0]),name:p.name,mean:p.mean};
      }
      recheckedPicks.add(p);
      if (available.length) choices++;
      return p;
    });
    renderLegs();
    byId("copyStatus").textContent = confirmed + " of " + legs.length +
      " exact prices confirmed." + (choices
        ? " Choose current lines for " + choices + (choices === 1 ? " pick." : " picks.")
        : confirmed < legs.length ? " No current replacements found for the remaining picks." : "");
    focusBookChoice();
  }
  const recheck = byId("refreshFD");
  recheck.onclick = async () => {
    const book = recheckBook();
    if (!book || recheck.disabled) return;
    const before = legs.slice();
    recheck.disabled = true;
    recheck.textContent = "Checking " + book + "…";
    try {
      await loadBooks(true);
      if (legs.length !== before.length || before.some((p,i)=>legs[i] !== p)) return;
      reviewCheckedPicks(before);
    } catch {
      byId("copyStatus").textContent = "Refresh unavailable. Review your picks.";
    } finally {
      recheck.disabled = false;
      recheck.textContent = "Recheck " + (recheckBook() || book) + " picks";
    }
  };
  function exactTransferQuote(p, offers) {
    if (p.selectionKey || legStatus(p)) return;
    const matches = offers.filter(q => samePick(p, q));
    const q = matches[0];
    if (matches.length === 1 && q.source === "PropLine" &&
        !q.requiresSelection && p.matchup === eventLabel(quoteEvent(q)) &&
        Date.parse(q.updatedAt) <= Date.now())
      return q;
  }
  function requestRows(picks, allowDelayed = false) {
    if (!picks.length || picks.length > 12 || !hosts.has(picks[0].bookId))
      return;
    const rows = [], seen = new Set(), offers = liveBooks();
    for (const p of picks) {
      if (p.bookId !== picks[0].bookId) return;
      const q = exactTransferQuote(p, offers);
      if (!q?.canLink || (!allowDelayed && Date.now() - Date.parse(q.updatedAt) >= 300000))
        return;
      const key = JSON.stringify([q.league, q.player, p.matchup, q.providerStart, q.market]);
      if (seen.has(key)) return;
      seen.add(key);
      rows.push([
        q.league,
        q.player,
        p.matchup,
        q.providerStart || new Date(quoteEvent(q).startsAt).toISOString(),
        q.market,
        q.bookId,
        q.side,
        q.line,
        q.price,
        q.format || "",
        q.updatedAt,
      ]);
    }
    return rows;
  }
  function unavailableHint(picks) {
    if (!picks.length) return "Add a sportsbook pick to check link availability.";
    const id = picks[0].bookId;
    if (picks.some(p => !p.bookId)) return "Full-slip links require a current sportsbook offer for every pick.";
    if (picks.some(p => p.bookId !== id)) return "Full-slip links require every pick to use the same sportsbook.";
    if (!hosts.has(id)) return picks[0].book + " slip transfer is unsupported. Copy picks as text.";
    if (picks.length > 12) return "Sportsbook transfer supports up to 12 picks.";
    const offers = liveBooks();
    const issues = picks.flatMap((p, i) => {
      const q = exactTransferQuote(p, offers);
      const reason = legStatus(p) || (pickDestination(p)?.kind === "selection" ? "" :
        !q ? "No exact transferable offer" : !q.canLink ? "Missing sportsbook selection identifier" : "");
      return reason ? ["Pick " + (i + 1) + " · " + p.name + " — " + reason] : [];
    });
    const link = picks.length > 1 ? "full-slip link" : "link";
    return picks[0].book + " " + link + " unavailable · " +
      (issues.join(" • ") || "Check for repeated picks or conflicting selection IDs.");
  }
  async function transfer(picks, whole = false, refresh = false) {
    const { modal, body } = dialog("Sportsbook transfer");
    body.setAttribute("role", "status");
    body.textContent = "Checking exact picks…";
    const unchanged = () => whole
      ? picks.length === legs.length && picks.every((p,i) => p === legs[i])
      : picks.every(p => legs.includes(p));
    const reviewChanges = () => {
      if (!whole || !unchanged()) return false;
      modal.close();
      if (!byId("parlay").classList.contains("reviewMode")) byId("reviewPicks").click();
      reviewCheckedPicks(picks);
      return true;
    };
    // The Worker checks current identity, price and freshness before generating
    // a link. Only reload when a quote needs refresh or the user asks to retry.
    const recover = (message, retry = true) => {
      if (!modal.open) return;
      body.textContent = message;
      if (!unchanged()) return;
      const book = picks[0].book;
      const available = requestRows(picks,true);
      if (available && retry) {
        body.append(action("Recheck " + book + " lines", () => {
          if (!unchanged()) return;
          if (requestRows(picks,true)) {
            modal.close();
            transfer(picks,whole,true);
          } else {
            body.textContent = "Selections changed or unavailable. Review your slip.";
            if (whole) body.append(action("Review current lines",reviewChanges,"btn secondary"));
          }
        }, "btn secondary"));
      } else if (!available && whole) {
        body.append(action("Review current lines",reviewChanges,"btn secondary"));
      }
      if (whole) body.append(action("Copy picks as text", () => {
        modal.close();
        if (unchanged()) byId("copyPicks").click();
      }, "btn secondary"));
    };
    const checked = refresh || (!requestRows(picks) && requestRows(picks,true));
    if (checked) {
      body.textContent = "Refreshing the selected lines…";
      await loadBooks(true).catch(() => null);
      if (!modal.open) return;
    }
    const rows = requestRows(picks);
    if (!rows || !unchanged()) {
      if (unchanged() && requestRows(picks,true))
        recover("Waiting for fresh prices. Recheck after the next update.");
      else if (!(checked && reviewChanges()))
        recover("Slip or prices changed. Review each pick before trying again.");
      return;
    }
    const deadline = Math.min(...rows.map(r=>Math.min(Date.parse(r[3]),Date.parse(r[10])+300000)));
    const valid = () =>
      Date.now() < deadline &&
      unchanged() &&
      JSON.stringify(requestRows(picks)) === JSON.stringify(rows);
    try {
      if (!valid()) throw Error();
      const response = await fetch(propLineHost + "/v1/slip", {
        method: "POST",
        body: JSON.stringify(rows),
        credentials: "omit",
        redirect: "error",
        signal: AbortSignal.timeout(7500),
      });
      if (response.status === 409 || response.status === 429) {
        recover(response.status === 429
          ? "Too many requests. Try again in a minute."
          : "Couldn’t create a " + picks[0].book + " link.", !refresh);
        return;
      }
      if (!response.ok) throw Error();
      const { link } = await response.json();
      if (!modal.open) return;
      const dest = new URL(link);
      if (
        !valid() ||
        dest.origin !== "https://" + hosts.get(rows[0][5]) ||
        dest.username ||
        dest.password ||
        dest.hash ||
        (dest.pathname === "/" && !dest.search)
      )
        throw Error();
      body.textContent =
        "Provider link · app transfer unverified. Check all " +
        rows.length +
        " picks and prices at the book.";
      const a = node("a", "Open " + picks[0].book + " ↗", "btn");
      a.href = link;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      const expire = () => {
        clearTimeout(timer);
        recover("Link expired or picks changed. Review your selections.");
      };
      const timer = setTimeout(expire, Math.max(1,deadline-Date.now()));
      modal.addEventListener("close", () => clearTimeout(timer));
      a.onclick = (e) => {
        if (!valid()) {
          e.preventDefault();
          expire();
        }
      };
      body.append(a);
      const review = document.createElement("details");
      review.append(node("summary","Verify " + rows.length + (rows.length===1?" pick":" picks") + " at " + picks[0].book));
      for (const p of picks) review.append(node("p",p.name+" · "+pickLabel(p)+" · "+priceText(p.price)+" · "+p.matchup));
      body.append(review);
      const book = shareBooks.get(rows[0][5]);
      if (book) {
        const note = node("small");
        const copy = async () => {
          if (!valid()) return expire();
          try {
            await navigator.clipboard.writeText(link);
            note.textContent = book + " link copied";
          } catch {
            if (!valid()) return expire();
            const field = document.createElement("textarea");
            field.readOnly = true;
            field.value = link;
            field.setAttribute("aria-label", book + " link");
            note.replaceChildren(field);
            field.select();
          }
        };
        body.append(action("Copy " + book + " link",copy,"btn secondary"));
        if (navigator.share)
          body.append(action("Share " + book + " link",async () => {
            if (!valid()) return expire();
            try {
              await navigator.share({title:book + " slip",url:link});
            } catch (err) {
              if (err.name !== "AbortError") await copy();
            }
          },"btn secondary"));
        body.append(note);
      }
    } catch {
      recover("Transfer unavailable. Review each pick or copy your research link.");
    }
  }
  function individual(info, p) {
    if (legs.length > 1 && requestRows([p]))
      info.append(
        action(
          "Get " + p.book + " link · one pick",
          () => transfer([p]),
          "jump",
        ),
      );
  }
  function update() {
    const button = byId("transferBook");
    const ready = requestRows(legs);
    const book = shareBooks.get(legs[0]?.bookId);
    const delayed = !ready && book && requestRows(legs,true);
    button.hidden = !ready && !delayed;
    if (delayed) {
      button.textContent = "Refresh " + book + " lines · " + legs.length;
      return;
    }
    if (!button.hidden)
      button.textContent = "Get " + legs[0].book + " link · " + legs.length;
  }
  byId("transferBook").onclick = () => transfer([...legs],true);
  byId("shareResearch").onclick = () => share(true);
  byId("copyResearch").onclick = () => share(false);
  addEventListener("DOMContentLoaded", preview);
  addEventListener("hashchange", preview);
  return { individual, update, recheckBook, usingBookReview, focusBookChoice, unavailableHint };
})();
