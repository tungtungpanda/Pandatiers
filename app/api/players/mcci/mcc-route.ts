/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "@base44/sdk";

const base44 = createClient({
  appId: process.env.BASE44_APP_ID ?? "69ee6a5a980621832f591be4",
  headers: { Authorization: `Bearer ${process.env.BASE44_TOKEN}` },
});

// The MCC Island (MCCI) modes live in the same Player records as the PvP modes:
// /api/players shows only the PvP tier keys, this route shows only the other (MCCI) keys.
// If the MCCI data is ever moved to its own entity, set BASE44_MCC_ENTITY to that entity's name.
const MCC_ENTITY = process.env.BASE44_MCC_ENTITY;

const REGION_MAP: Record<string, string> = { OCE: "AU", NAE: "NA", NAW: "NA" };

// "HT3" or "RHT3" (R = retired)
const TIER_RE = /^(R?)([HML]T[1-5])$/;
const RANK = ["HT1", "LT1", "HT2", "MT2", "LT2", "HT3", "MT3", "LT3", "HT4", "MT4", "LT4", "HT5", "MT5", "LT5"];

// tier keys of the normal rankings (/api/players), never shown as minigames
const RANKING_KEYS = new Set([
  "vanilla", "uhc", "pot", "nethop", "nethpot", "smp", "sword", "axe", "mace", "spear",
  "ogv", "speed", "shieldless_uhc", "shieldlessuhc", "minecart", "cart", "diasmp", "dia_smp",
]);

// Manhunt belongs to the main rankings, so it is NEVER returned here, whatever the key looks like
const isManhuntKey = (mode: string) => mode.replace(/_/g, "").includes("manhunt") || mode === "mh";

// "Battle Box" / "battleBox" / "battle_box" -> "battle_box"
const gameId = (k: string) =>
  k
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

type Opts = { peak?: string; retired?: boolean };
type Entry = [string, string, Opts];

// the season that has the most recently created player (same rule as /api/players)
function newestSeason(rows: any[]): string | null {
  let best: any = null;
  for (const r of rows) {
    if (!r?.season_id) continue;
    if (!best || String(r.created_date) > String(best.created_date)) best = r;
  }
  return best?.season_id ?? null;
}

async function loadRows(): Promise<{ rows: any[]; source: string }> {
  if (MCC_ENTITY) {
    try {
      const rows = await (base44.entities as any)[MCC_ENTITY].list();
      if (Array.isArray(rows)) return { rows, source: MCC_ENTITY };
    } catch (e) {
      console.error(`MCC entity "${MCC_ENTITY}" not usable, using Player`, e);
    }
  }
  const rows = await (base44.entities as any).Player.list();
  return { rows, source: "Player" };
}

// MCCI tiers of one row. Reads the "mcci" field (and any other *mcc* object field) in these shapes:
//   { battle_box: "HT3", ... }
//   { tiers: { battle_box: "HT3" }, peak_tiers: { ... } }
//   { battle_box: { tier: "HT3", peak_tier: "HT1" }, ... }
// and one-row-per-game records like { username, game: "battle_box", tier: "HT3" }
function entriesOf(r: any, skipRankingKeys: boolean): Entry[] {
  const out: Entry[] = [];

  const add = (key: string, value: any, peakRaw: any) => {
    const mode = gameId(String(key));
    if (!mode || isManhuntKey(mode) || (skipRankingKeys && RANKING_KEYS.has(mode))) return;
    const m = typeof value === "string" ? TIER_RE.exec(value.trim().toUpperCase()) : null;
    if (!m) return;

    const tier = m[2];
    const opts: Opts = {};
    if (m[1]) opts.retired = true;

    const pm = typeof peakRaw === "string" ? TIER_RE.exec(peakRaw.trim().toUpperCase()) : null;
    if (pm && RANK.indexOf(pm[2]) < RANK.indexOf(tier)) opts.peak = pm[2];

    out.push([mode, tier, opts]);
  };

  const addGroup = (obj: any, peaks?: any) => {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return;
    for (const [gk, gv] of Object.entries(obj)) {
      if (typeof gv === "string") {
        add(gk, gv, peaks?.[gk]);
      } else if (gv && typeof gv === "object" && !Array.isArray(gv)) {
        const o = gv as any;
        if (typeof o.tier === "string") add(gk, o.tier, o.peak_tier ?? o.peak ?? peaks?.[gk]);
        else if (gk === "tiers") addGroup(o, (obj as any).peak_tiers);
      }
    }
  };

  // tiers that are not part of the normal rankings
  addGroup(r?.tiers, r?.peak_tiers);

  // the mcci field (or anything with mcc in its name, except peak_* helpers)
  for (const [k, v] of Object.entries(r ?? {})) {
    if (/mcc/i.test(k) && !/peak/i.test(k)) addGroup(v, r[`peak_${k}`]);
  }

  const game = r?.game ?? r?.minigame ?? r?.gamemode ?? r?.mode;
  if (game && typeof r?.tier === "string") add(String(game), r.tier, r.peak_tier);

  return out;
}

export async function GET(req: Request) {
  try {
    const loaded = await loadRows();
    const source = loaded.source;
    let rows = loaded.rows;

    // Player entity: same season + one row per player as /api/players, so both lists stay in sync
    if (source === "Player") {
      const seasonId = process.env.BASE44_SEASON_ID || newestSeason(rows);
      const best = new Map<string, any>();
      for (const r of rows) {
        if (!r?.username) continue;
        if ((r.season_id ?? null) !== (seasonId ?? null)) continue;
        const key = String(r.username).toLowerCase();
        const prev = best.get(key);
        if (!prev || String(r.updated_date) > String(prev.updated_date)) best.set(key, r);
      }
      rows = [...best.values()];
    }
    // the Player entity also holds the normal rankings, so skip those tier keys there
    const skipRankingKeys = source === "Player";

    // debug helper: /api/mcc?debug=1 shows the shape of the data (no tokens, one sample only)
    if (new URL(req.url).searchParams.get("debug") === "1") {
      const withMcci = rows.filter((r) => r?.mcci && typeof r.mcci === "object" && Object.keys(r.mcci).length > 0);
      const parsed = rows.filter((r) => entriesOf(r, skipRankingKeys).length > 0).length;
      const tierKeys = new Set<string>();
      for (const r of rows) Object.keys(r?.tiers ?? {}).forEach((k) => tierKeys.add(k));
      return Response.json({
        source,
        count: rows.length,
        tierKeys: [...tierKeys],
        rowsWithMcciField: withMcci.length,
        rowsWithMinigameTiers: parsed,
        sampleMcci: withMcci[0]?.mcci ?? null,
        sampleParsed: withMcci[0] ? entriesOf(withMcci[0], skipRankingKeys) : null,
      });
    }

    // oldest first, so the most recently updated row wins for each player + game
    const sorted = [...rows].sort((a, b) =>
      String(a?.updated_date ?? "").localeCompare(String(b?.updated_date ?? ""))
    );

    const byUser = new Map<
      string,
      { name: string; region: string; skin?: string; tiers: Map<string, Entry> }
    >();

    for (const r of sorted) {
      const name = r?.username ?? r?.name;
      if (!name) continue;

      const entries = entriesOf(r, skipRankingKeys);
      if (entries.length === 0) continue;

      const key = String(name).toLowerCase();
      let u = byUser.get(key);
      if (!u) {
        u = { name: String(name), region: "EU", tiers: new Map() };
        byUser.set(key, u);
      }

      const region = String(r.region ?? "").toUpperCase();
      if (region) u.region = REGION_MAP[region] ?? region;

      // use the skin name from avatar_url when there is one
      const skinMatch = /\/bust\/\d+\/([^/?]+)/.exec(String(r.avatar_url ?? ""));
      if (skinMatch) u.skin = decodeURIComponent(skinMatch[1]);

      for (const e of entries) u.tiers.set(e[0], e);
    }

    const players = [...byUser.values()].map((u) => ({
      name: u.name,
      region: u.region,
      skin: u.skin,
      tiers: [...u.tiers.values()],
    }));

    return Response.json(players, {
      headers: { "cache-control": "s-maxage=15, stale-while-revalidate=30" },
    });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "upstream" }, { status: 502 });
  }
}