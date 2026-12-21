import {transfer} from "./handoff.mjs";
import { DurableObject } from "cloudflare:workers";
import { cacheRow, refresh, route, select } from "./service.mjs";

export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS cache (k TEXT PRIMARY KEY,v TEXT NOT NULL)",
    );
    // Prime a new namespace once while the cron registration propagates.
    // Persist the marker with the alarm. Restarts and public reads cannot rearm it.
    if (!this.budget() && !this.read("initialized")) {
      ctx.blockConcurrencyWhile(async () => {
        await ctx.storage.setAlarm(Date.now() + 1500);
        this.write("initialized", true);
      });
    }
  }
  async alarm() {
    if (!this.budget()) await this.tick();
  }
  read(k) {
    const row = this.sql.exec("SELECT v FROM cache WHERE k=?", k).toArray()[0];
    return row && JSON.parse(row.v);
  }
  write(k, v) {
    this.sql.exec(
      "INSERT OR REPLACE INTO cache VALUES(?,?)",
      k,
      cacheRow(v),
    );
  }
  budget() {
    return this.read("quota");
  }
  reserve(budget) {
    this.write("quota", budget);
  }
  lastRefresh(league) {
    return this.read("refresh-" + league);
  }
  record(league, at, state, details) {
    this.write("refresh-" + league, { at, state, ...details });
  }
  publish(league, at, games) {
    this.ctx.storage.transactionSync(() => {
      const old = this.read(league);
      if (old?.at >= at) return;
      // Upper bound writes per refresh. An outsize response rolls back atomically.
      if (games.length > 30) throw Error("board size");
      const index = [],
        summaries = [];
      for (const [i, game] of games.entries()) {
        const k = league + i;
        // Read the small expiry index for public boards, never every game blob.
        const { players, ...fixture } = game;
        summaries.push({
          ...fixture,
          expires: Object.fromEntries(
            Object.entries(players).map(([id, rows]) => [
              id,
              rows.reduce((t, row) => Math.max(t, row[5]), 0) + 600000,
            ]),
          ),
        });
        try { this.write(k, game); }
        catch (error) {
          if(error.message!=="row size") throw error;
          for(const rows of Object.values(players)) for(const row of rows) row.splice(8);
          this.write(k,game);
        }
        index.push(Object.keys(game.players));
      }
      for (let i = index.length; i < (old?.index.length || 0); i++)
        this.sql.exec("DELETE FROM cache WHERE k=?", league + i);
      this.write(league, { at, index, summaries });
    });
  }
  transfer(rows) { return transfer(this,rows,this.env["Propline-api"]); }
  lookup(league, id, internal=false) {
    const info = this.read(league);
    const last = this.lastRefresh(league);
    if (!info) return { ...select(null), last };
    if (!id && info.summaries)
      return { ...select({ at: info.at, games: info.summaries }, null), last };
    const games = info.index.flatMap((ids, i) =>
      !id || ids.includes(id) ? [this.read(league + i)] : [],
    );
    return { ...select({ at: info.at, games }, id, Date.now(), internal), last };
  }
  async tick() {
    await refresh(this, this.env["Propline-api"]);
  }
}
export default {
  fetch: route,
  async scheduled(controller, env) {
    await env.BOARD.get(env.BOARD.idFromName("shared-v1")).tick();
  },
};
