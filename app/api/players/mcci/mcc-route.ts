/* eslint-disable @typescript-eslint/no-explicit-any */
// Put this file at:  app/api/mcc/route.ts
import { createClient } from "@base44/sdk";

const base44 = createClient({
  appId: process.env.BASE44_APP_ID!,
  headers: { Authorization: `Bearer ${process.env.BASE44_TOKEN}` },
});

// Name of the Base44 entity that holds the MCC Island (MCCI) data.
// Set BASE44_MCC_ENTITY in .env.local / Vercel if yours has another name; it is tried first,
// then the usual names below.
const ENTITY_CANDIDATES = [
  process.env.BASE44_MCC_ENTITY,
  "MCCIPlayer", "MCCIslandPlayer", "MCCI", "MCCPlayer", "MCCIsland",
  "MCCIPlayers", "MCCPlayers", "MccPlayer", "MccIPlayer", "MccIslandPlayer",
].filter((n, i, a): n is string => !!n && a.indexOf(n) === i);

const REGION_MAP: Record<string, string> = { OCE: "AU", NAE: "NA", NAW: "NA" };

// "HT3" or "RHT3" (R = retired)
const TIER_RE = /^(R?)([HML]T[1-5])$/;
const RANK = ["HT1", "LT1", "HT2", "MT2", "LT2", "HT3", "MT3", "LT3", "HT4", "MT4", "LT4", "HT5", "MT5", "LT5"];

// tier keys of the normal rankings (/api/players). If the MCC data lives in the same
// Player entity, these are skipped so only the minigame keys are kept.
const RANKING_KEYS = new Set([
  "vanilla", "uhc", "pot", "nethop", "nethpot", "smp", "sword", "axe", "mace", "spear",
  "ogv", "speed", "shieldless_uhc", "shieldlessuhc", "minecart", "cart", "diasmp", "dia_smp",
]);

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

// first try the MCCI entities (first one with rows wins), otherwise fall back to the Player entity
async function loadRows(): Promise<{
  rows: any[];
  source: string;
  tried: { name: string; result: string }[];
}> {
  const tried: { name: string; result: string }[] = [];
  let emptyMatch: string | null = null;

  for (const name of ENTITY_CANDIDATES) {
    try {
      const rows = await (base44.entities as any)[name].list();
      if (Array.isArray(rows) && rows.length > 0) {
        tried.push({ name, result: `${rows.length} rows` });
        return { rows, source: name, tried };
      }
      tried.push({ name, result: "empty" });
      emptyMatch = emptyMatch ?? name;
    } catch (e: any) {
      tried.push({ name, result: String(e?.message ?? e).slice(0, 80) });
    }
  }

  // an MCCI entity exists but has no rows yet
  if (emptyMatch) return { rows: [], source: emptyMatch, tried };

  const rows = await (base44.entities as any).Player.list();
  return { rows, source: "Player", tried };
}

// tiers of one row. Supports { tiers: { battle_box: "HT3", ... } }
// and one-row-per-game records like { username, game: "battle_box", tier: "HT3" }
function entriesOf(r: any, skipRankingKeys: boolean): Entry[] {
  const out: Entry[] = [];

  const add = (key: string, value: any, peakRaw: any) => {
    const mode = gameId(String(key));
    if (!mode || (skipRankingKeys && RANKING_KEYS.has(mode))) return;
    const m = typeof value === "string" ? TIER_RE.exec(value.trim().toUpperCase()) : null;
    if (!m) return;

    const tier = m[2];
    const opts: Opts = {};
    if (m[1]) opts.retired = true;

    const pm = typeof peakRaw === "string" ? TIER_RE.exec(peakRaw.trim().toUpperCase()) : null;
    if (pm && RANK.indexOf(pm[2]) < RANK.indexOf(tier)) opts.peak = pm[2];

    out.push([mode, tier, opts]);
  };

  for (const [key, value] of Object.entries(r.tiers ?? {})) add(key, value, r.peak_tiers?.[key]);

  // fields like mcci_tiers / mcc_tiers: { game: "HT3", ... } (peak_* objects are skipped)
  for (const [k, v] of Object.entries(r ?? {})) {
    if (/mcc/i.test(k) && !/peak/i.test(k) && v && typeof v === "object" && !Array.isArray(v)) {
      for (const [gk, gv] of Object.entries(v as any)) add(gk, gv, null);
    }
  }

  const game = r.game ?? r.minigame ?? r.gamemode ?? r.mode;
  if (game && typeof r.tier === "string") add(String(game), r.tier, r.peak_tier);

  return out;
}

export async function GET(req: Request) {
  try {
    const { rows, source, tried } = await loadRows();
    const skipRankingKeys = source === "Player";

    // debug helper: /api/mcc?debug=1 shows the shape of the data (no tokens, no player rows)
    if (new URL(req.url).searchParams.get("debug") === "1") {
      const tierKeys = new Set<string>();
      for (const r of rows) Object.keys(r?.tiers ?? {}).forEach((k) => tierKeys.add(k));
      const first = rows[0] ?? {};
      const mccFields: Record<string, any> = {};
      for (const k of Object.keys(first)) if (/mcc/i.test(k)) mccFields[k] = first[k];
      return Response.json({
        source,
        tried,
        count: rows.length,
        fields: Object.keys(first),
        tierKeys: [...tierKeys],
        sampleTiers: first.tiers ?? null,
        mccFields,
        sampleGame: first.game ?? first.minigame ?? first.gamemode ?? first.mode ?? null,
        sampleTier: first.tier ?? null,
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
