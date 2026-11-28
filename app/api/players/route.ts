/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "@base44/sdk";

const base44 = createClient({
  appId: process.env.BASE44_APP_ID!,
  headers: { Authorization: `Bearer ${process.env.BASE44_TOKEN}` },
});

// Base44 mode keys -> the mode ids used by the page
const MODE_MAP: Record<string, string> = {
  vanilla: "vanilla",
  uhc: "uhc",
  pot: "pot",
  nethop: "nethpot",
  nethpot: "nethpot",
  smp: "smp",
  sword: "sword",
  axe: "axe",
  mace: "mace",
  spear: "spear",
  ogv: "ogv",
  speed: "speed",
  shieldless_uhc: "shieldlessuhc",
  shieldlessuhc: "shieldlessuhc",
  minecart: "cart",
  cart: "cart",
  diasmp: "diasmp",
};

const REGION_MAP: Record<string, string> = { OCE: "AU", NAE: "NA", NAW: "NA" };

// "HT3" or "RHT3" (R = retired)
const TIER_RE = /^(R?)([HML]T[1-5])$/;
const RANK = ["HT1", "LT1", "HT2", "MT2", "LT2", "HT3", "MT3", "LT3", "HT4", "MT4", "LT4", "HT5", "MT5", "LT5"];

// the season that has the most recently created player (override with BASE44_SEASON_ID in .env.local)
function newestSeason(rows: any[]): string | null {
  let best: any = null;
  for (const r of rows) {
    if (!r?.season_id) continue;
    if (!best || String(r.created_date) > String(best.created_date)) best = r;
  }
  return best?.season_id ?? null;
}

function toPlayer(r: any) {
  const tiers: [string, string, { peak?: string; retired?: boolean }][] = [];

  for (const [key, value] of Object.entries(r.tiers ?? {})) {
    const mode = MODE_MAP[key];
    const m = typeof value === "string" ? TIER_RE.exec(value.trim().toUpperCase()) : null;
    if (!mode || !m) continue;

    const tier = m[2];
    const opts: { peak?: string; retired?: boolean } = {};
    if (m[1]) opts.retired = true;

    const peakRaw = r.peak_tiers?.[key];
    const pm = typeof peakRaw === "string" ? TIER_RE.exec(peakRaw.trim().toUpperCase()) : null;
    if (pm && RANK.indexOf(pm[2]) < RANK.indexOf(tier)) opts.peak = pm[2];

    tiers.push([mode, tier, opts]);
  }

  // use the skin name from avatar_url when there is one (it can differ from the username)
  const skinMatch = /\/bust\/\d+\/([^/?]+)/.exec(String(r.avatar_url ?? ""));
  const skin = skinMatch ? decodeURIComponent(skinMatch[1]) : undefined;

  const region = String(r.region ?? "").toUpperCase();

  return {
    name: String(r.username),
    region: REGION_MAP[region] ?? (region || "EU"),
    skin,
    tiers,
  };
}

export async function GET() {
  try {
    const rows: any[] = await base44.entities.Player.list();
    const seasonId = process.env.BASE44_SEASON_ID || newestSeason(rows);

    // one entry per username, keeping the most recently updated one
    const best = new Map<string, any>();
    for (const r of rows) {
      if (!r?.username) continue;
      if ((r.season_id ?? null) !== (seasonId ?? null)) continue;
      const key = String(r.username).toLowerCase();
      const prev = best.get(key);
      if (!prev || String(r.updated_date) > String(prev.updated_date)) best.set(key, r);
    }

    const players = [...best.values()].map(toPlayer).filter((p) => p.tiers.length > 0);

    return Response.json(players, {
      headers: { "cache-control": "s-maxage=15, stale-while-revalidate=30" },
    });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "upstream" }, { status: 502 });
  }
}
