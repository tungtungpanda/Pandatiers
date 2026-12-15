/* eslint-disable @typescript-eslint/no-explicit-any */
import { createClient } from "@base44/sdk";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// --- CONFIG: adjust to your Base44 app -------------------------------------
const ENTITY = process.env.BASE44_PLAYER_ENTITY ?? "Player";
const base44 = createClient({
  appId: "69ee6a5a980621832f591be4",
  headers: { Authorization: `Bearer ${process.env.BASE44_TOKEN}` },
});
// ----------------------------------------------------------------------------

const MODE_IDS = [
  "vanilla", "uhc", "pot", "nethpot", "smp", "sword", "axe", "mace",
  "spear", "ogv", "speed", "shieldlessuhc", "cart", "diasmp", "manhunt",
];

// extra spellings -> mode id (keys are lowercase, without spaces/_/-)
const ALIAS: Record<string, string> = {
  mh: "manhunt",
  nethop: "nethpot",
  dia: "diasmp",
  shieldless: "shieldlessuhc",
};

const squash = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

function canonMode(raw: unknown): string | null {
  const k = squash(raw);
  if (MODE_IDS.includes(k)) return k;
  return ALIAS[k] ?? null;
}

type Entry = [string, string, { peak?: string; retired?: boolean }?];

function readTiers(r: Record<string, any>): Entry[] {
  const out: Entry[] = [];
  const seen = new Set<string>();

  const push = (modeRaw: unknown, tier: unknown, extra?: { peak?: string; retired?: boolean }) => {
    const mode = canonMode(modeRaw);
    const t = String(tier ?? "").trim().toUpperCase();
    if (!mode || !t || seen.has(mode)) return;
    seen.add(mode);
    out.push(extra && (extra.peak || extra.retired) ? [mode, t, extra] : [mode, t]);
  };

  // shape A: r.tiers = [ ["manhunt","HT1"] ] or [ { kit|mode|gamemode, tier, peak?, retired? } ]
  if (Array.isArray(r.tiers)) {
    for (const e of r.tiers) {
      if (Array.isArray(e)) push(e[0], e[1], e[2]);
      else if (e && typeof e === "object") {
        push(e.kit ?? e.mode ?? e.gamemode ?? e.name, e.tier, {
          peak: e.peak ? String(e.peak).toUpperCase() : undefined,
          retired: !!e.retired,
        });
      }
    }
  }

  // shape C: r.tiers = { uhc: "HT1", manhunt: "RMT2" } with optional r.peak_tiers = { uhc: "HT1" }
  if (r.tiers && typeof r.tiers === "object" && !Array.isArray(r.tiers)) {
    for (const [k, v] of Object.entries(r.tiers)) {
      if (typeof v !== "string") continue;
      const peak = r.peak_tiers?.[k];
      push(k, v, peak ? { peak: String(peak).toUpperCase() } : undefined);
    }
  }

  // shape B: one field per kit on the record ("manhunt", "Man_Hunt", "manhunt_tier"...)
  for (const [key, value] of Object.entries(r)) {
    if (typeof value !== "string" || !value) continue;
    const k = squash(key).replace(/tier$/, "");
    if (canonMode(k)) push(k, value);
  }

  return out;
}

export async function GET(req: Request) {
  try {
    const records: any[] = await (base44.entities as any)[ENTITY].list("-created_date", 2000);

    // TEMPORARY: open /api/players?debug=1 to see how your records are stored.
    // Delete this block when we're done.
    if (new URL(req.url).searchParams.get("debug") === "1") {
      return NextResponse.json({
        count: records.length,
        keys: Object.keys(records[0] ?? {}),
        sample: records[0],
      });
    }

    const players = records
      .map((r) => ({
        name: String(r.name ?? r.username ?? r.player ?? "").trim(),
        region: String(r.region ?? "").toUpperCase(),
        skin: r.skin || undefined,
        tiers: readTiers(r),
      }))
      .filter((p) => p.name);

    return NextResponse.json(players, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("players api error:", err);
    return NextResponse.json({ error: "Failed to load players" }, { status: 500 });
  }
}