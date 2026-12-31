/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "@base44/sdk";

// NOTE: no `export const dynamic / revalidate / runtime` here.
// Your next.config has `cacheComponents` on, which rejects those exports and breaks the build.

const base44 = createClient({
  appId: process.env.BASE44_APP_ID ?? "69ee6a5a980621832f591be4",
  headers: { Authorization: `Bearer ${process.env.BASE44_TOKEN}` },
});

const PLAYER_ENTITY = process.env.BASE44_PLAYER_ENTITY ?? "Player";

const REGION_MAP: Record<string, string> = { OCE: "AU", NAE: "NA", NAW: "NA" };

// "HT3" or "RHT3" (R = retired)
const TIER_RE = /^(R?)([HML]T[1-5])$/;
const RANK = ["HT1", "LT1", "HT2", "MT2", "LT2", "HT3", "MT3", "LT3", "HT4", "MT4", "LT4", "HT5", "MT5", "LT5"];

// every PvP kit (Manhunt included) -> the id the page uses. Keys are lowercase without spaces/_/-
const KIT_ID: Record<string, string> = {
  vanilla: "vanilla", uhc: "uhc", pot: "pot", nethop: "nethpot", nethpot: "nethpot",
  smp: "smp", sword: "sword", axe: "axe", mace: "mace", spear: "spear", ogv: "ogv",
  speed: "speed", shieldlessuhc: "shieldlessuhc", shieldless: "shieldlessuhc",
  minecart: "cart", cart: "cart", diasmp: "diasmp", dia: "diasmp",
  manhunt: "manhunt", mh: "manhunt",
};

const squash = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const kitId = (k: unknown) => KIT_ID[squash(k)] ?? null;

// ---- country -> ISO 2-letter code (the page turns it into the flag) ----
// Accepts a code ("US", "fr"), a flag emoji (🇺🇸) or a country name ("United States", "France").
// Add more names here if one of your players' countries is not found.
const COUNTRY_NAME: Record<string, string> = {
  unitedstates: "US", unitedstatesofamerica: "US", usa: "US", america: "US",
  unitedkingdom: "GB", uk: "GB", greatbritain: "GB", britain: "GB", england: "GB", scotland: "GB", wales: "GB", northernireland: "GB",
  canada: "CA", mexico: "MX", brazil: "BR", brasil: "BR", argentina: "AR", chile: "CL", colombia: "CO", peru: "PE",
  venezuela: "VE", uruguay: "UY", ecuador: "EC", bolivia: "BO", paraguay: "PY", costarica: "CR", panama: "PA",
  dominicanrepublic: "DO", puertorico: "PR", cuba: "CU", jamaica: "JM", guatemala: "GT",
  spain: "ES", france: "FR", germany: "DE", italy: "IT", portugal: "PT", netherlands: "NL", holland: "NL",
  belgium: "BE", switzerland: "CH", austria: "AT", sweden: "SE", norway: "NO", denmark: "DK", finland: "FI",
  iceland: "IS", poland: "PL", czechia: "CZ", czechrepublic: "CZ", slovakia: "SK", ireland: "IE",
  russia: "RU", ukraine: "UA", belarus: "BY", turkey: "TR", turkiye: "TR", greece: "GR", romania: "RO",
  hungary: "HU", bulgaria: "BG", serbia: "RS", croatia: "HR", slovenia: "SI", bosnia: "BA", lithuania: "LT",
  latvia: "LV", estonia: "EE", luxembourg: "LU", malta: "MT", cyprus: "CY",
  australia: "AU", newzealand: "NZ", japan: "JP", southkorea: "KR", korea: "KR", china: "CN", taiwan: "TW",
  hongkong: "HK", india: "IN", pakistan: "PK", bangladesh: "BD", srilanka: "LK", nepal: "NP",
  indonesia: "ID", philippines: "PH", vietnam: "VN", thailand: "TH", malaysia: "MY", singapore: "SG",
  saudiarabia: "SA", unitedarabemirates: "AE", uae: "AE", qatar: "QA", kuwait: "KW", bahrain: "BH", oman: "OM",
  israel: "IL", jordan: "JO", lebanon: "LB", iraq: "IQ", iran: "IR",
  egypt: "EG", morocco: "MA", algeria: "DZ", tunisia: "TN", libya: "LY", nigeria: "NG", ghana: "GH",
  kenya: "KE", southafrica: "ZA", ethiopia: "ET",
};

function countryCode(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  if (!s) return undefined;
  // "US" / "fr"
  if (/^[A-Za-z]{2}$/.test(s)) return s.toUpperCase();
  // flag emoji = two regional indicator symbols
  const cps = [...s].map((ch) => ch.codePointAt(0) ?? 0);
  if (cps.length >= 2 && cps[0] >= 0x1f1e6 && cps[0] <= 0x1f1ff && cps[1] >= 0x1f1e6 && cps[1] <= 0x1f1ff) {
    return String.fromCharCode(cps[0] - 0x1f1e6 + 65, cps[1] - 0x1f1e6 + 65);
  }
  // country name
  return COUNTRY_NAME[squash(s)];
}

type Opts = { peak?: string; retired?: boolean };
type Entry = [string, string, Opts];

// the season that has the most recently created player (same rule as /api/mcc)
function newestSeason(rows: any[]): string | null {
  let best: any = null;
  for (const r of rows) {
    if (!r?.season_id) continue;
    if (!best || String(r.created_date) > String(best.created_date)) best = r;
  }
  return best?.season_id ?? null;
}

// PvP tiers of one row. Reads these shapes, from "tiers" or from any other object field:
//   { uhc: "HT3", manhunt: "RMT2" }
//   { tiers: { uhc: "HT3" }, peak_tiers: { uhc: "HT1" } }
//   { manhunt: { tier: "HT3", peak_tier: "HT1" } }
//   [ ["manhunt", "HT3"] ] or [ { kit, tier, peak, retired } ]
// and one-row-per-kit records like { username, game: "manhunt", tier: "HT3" }
function entriesOf(r: any): Entry[] {
  const found = new Map<string, Entry>();

  const add = (key: unknown, value: any, peakRaw: any) => {
    const mode = kitId(key);
    if (!mode || found.has(mode)) return;
    const m = typeof value === "string" ? TIER_RE.exec(value.trim().toUpperCase()) : null;
    if (!m) return;

    const tier = m[2];
    const opts: Opts = {};
    if (m[1]) opts.retired = true;

    const pm = typeof peakRaw === "string" ? TIER_RE.exec(peakRaw.trim().toUpperCase()) : null;
    if (pm && RANK.indexOf(pm[2]) < RANK.indexOf(tier)) opts.peak = pm[2];

    found.set(mode, [mode, tier, opts]);
  };

  const addGroup = (obj: any, peaks?: any) => {
    if (!obj || typeof obj !== "object") return;

    if (Array.isArray(obj)) {
      for (const e of obj) {
        if (Array.isArray(e)) add(e[0], e[1], e[2]?.peak);
        else if (e && typeof e === "object" && typeof e.tier === "string") {
          const t = String(e.tier).toUpperCase();
          add(e.kit ?? e.mode ?? e.gamemode ?? e.name, e.retired && !t.startsWith("R") ? `R${t}` : t, e.peak ?? e.peak_tier);
        }
      }
      return;
    }

    for (const [gk, gv] of Object.entries(obj)) {
      if (typeof gv === "string") {
        add(gk, gv, peaks?.[gk]);
      } else if (gv && typeof gv === "object" && !Array.isArray(gv)) {
        const o = gv as any;
        if (typeof o.tier === "string") add(gk, o.tier, o.peak_tier ?? o.peak ?? peaks?.[gk]);
      }
    }
  };

  // "tiers" first, then every other object field (so Manhunt is found wherever it is stored)
  for (const [k, v] of Object.entries(r ?? {})) {
    if (!v || typeof v !== "object" || /peak/i.test(k)) continue;
    addGroup(v, r[`peak_${k}`]);
  }

  const game = r?.game ?? r?.minigame ?? r?.gamemode ?? r?.mode;
  if (game && typeof r?.tier === "string") add(game, r.tier, r.peak_tier);

  return [...found.values()];
}

export async function GET(req: Request) {
  try {
    const all: any[] = await (base44.entities as any)[PLAYER_ENTITY].list("-created_date", 2000);

    // same season + one row per player as /api/mcc, so both lists stay in sync
    const seasonId = process.env.BASE44_SEASON_ID || newestSeason(all);
    const best = new Map<string, any>();
    for (const r of all) {
      const name = r?.username ?? r?.name;
      if (!name) continue;
      if ((r.season_id ?? null) !== (seasonId ?? null)) continue;
      const key = String(name).toLowerCase();
      const prev = best.get(key);
      if (!prev || String(r.updated_date) > String(prev.updated_date)) best.set(key, r);
    }
    const rows = [...best.values()];

    // TEMPORARY: /api/players?debug=1 shows how the records are stored. Delete when done.
    if (new URL(req.url).searchParams.get("debug") === "1") {
      const withManhunt = rows.filter((r) => entriesOf(r).some((e) => e[0] === "manhunt"));
      return Response.json({
        seasonId,
        count: rows.length,
        rowsWithManhunt: withManhunt.length,
        keys: Object.keys(rows[0] ?? {}),
        sampleManhuntRecord: withManhunt[0] ?? null,
        sampleRecord: rows[0] ?? null,
      });
    }

    const players = rows.map((r) => {
      const region = String(r.region ?? "").toUpperCase();
      const skinMatch = /\/bust\/\d+\/([^/?]+)/.exec(String(r.avatar_url ?? ""));
      return {
        name: String(r.username ?? r.name),
        region: REGION_MAP[region] ?? (region || "EU"),
        // ISO country code for the flag (reads the first of these fields that has a value)
        country: countryCode(r.country ?? r.country_code ?? r.countryCode ?? r.nationality ?? r.flag),
        skin: skinMatch ? decodeURIComponent(skinMatch[1]) : r.skin || undefined,
        tiers: entriesOf(r),
      };
    });

    return Response.json(players, {
      headers: { "cache-control": "s-maxage=15, stale-while-revalidate=30" },
    });
  } catch (e) {
    console.error("players api error:", e);
    return Response.json({ error: "upstream" }, { status: 502 });
  }
}
