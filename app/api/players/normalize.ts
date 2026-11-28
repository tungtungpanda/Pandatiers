type Opts = { peak?: string; retired?: boolean };
export type ApiPlayer = {
  name: string;
  region: "NA" | "EU" | "AS" | "SA" | "AU";
  tiers: [string, string, Opts?][];
};

// Base44 mode key -> your page's ModeId
const MODE_MAP: Record<string, string> = {
  vanilla: "vanilla", uhc: "uhc", pot: "pot", nethop: "nethpot", smp: "smp",
  sword: "sword", axe: "axe", mace: "mace", spear: "spear", ogv: "ogv",
  speed: "speed", shieldless_uhc: "shieldlessuhc", minecart: "cart", diasmp: "diasmp",
};

const REGION_MAP: Record<string, ApiPlayer["region"]> = {
  NA: "NA", NAE: "NA", NAW: "NA", EU: "EU", AS: "AS", SA: "SA",
  OCE: "AU", AU: "AU", ME: "AS", AF: "EU",
};

const ORDER = ["HT1","LT1","HT2","MT2","LT2","HT3","MT3","LT3","HT4","MT4","LT4","HT5","MT5","LT5"];
const rank = (t: string) => { const i = ORDER.indexOf(t); return i === -1 ? 999 : i; };

// "RHT1" -> { tier: "HT1", retired: true }
function parse(raw: unknown) {
  if (typeof raw !== "string" || !raw) return null;
  const retired = raw.startsWith("R");
  const tier = retired ? raw.slice(1) : raw;
  return ORDER.includes(tier) ? { tier, retired } : null;
}

export function normalizePlayers(rows: any[], seasonId?: string): ApiPlayer[] {
  const withTiers = rows.filter(
    (r) => r?.username && r.tiers && Object.keys(r.tiers).length > 0
  );

  // default: use the season of the newest record that has tiers
  const season =
    seasonId ||
    [...withTiers].sort((a, b) => (b.created_date ?? "").localeCompare(a.created_date ?? ""))[0]
      ?.season_id;

  // one record per username (newest update wins)
  const byName = new Map<string, any>();
  for (const r of withTiers) {
    if (season && r.season_id !== season) continue;
    const key = String(r.username).toLowerCase();
    const cur = byName.get(key);
    if (!cur || (r.updated_date ?? "") > (cur.updated_date ?? "")) byName.set(key, r);
  }

  const out: ApiPlayer[] = [];
  for (const r of byName.values()) {
    const tiers = Object.entries(r.tiers).flatMap(([apiMode, raw]) => {
      const mode = MODE_MAP[apiMode];
      const p = parse(raw);
      if (!mode || !p) return [];
      const opts: Opts = {};
      if (p.retired) opts.retired = true;
      const peak = parse(r.peak_tiers?.[apiMode])?.tier;
      if (!p.retired && peak && rank(peak) < rank(p.tier)) opts.peak = peak;
      return [[mode, p.tier, opts] as [string, string, Opts]];
    });
    if (tiers.length === 0) continue;
    out.push({
      name: r.username,
      region: REGION_MAP[r.region] ?? "EU",
      tiers,
    });
  }
  return out;
}