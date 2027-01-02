"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Geist } from "next/font/google";

const geist = Geist({ subsets: ["latin"] });

/* ---------------------------------------------------------------
   DATA — players now come live from /api/players (Base44)
---------------------------------------------------------------- */

type ModeId = string; // "overall", a rankings mode, or a minigame id

/*
  ICONS: put one image per mode in  /public/icons/  named after the id:
    /public/icons/overall.png, vanilla.png, uhc.png, pot.png, nethpot.png,
    smp.png, sword.png, axe.png, mace.png, spear.png, ogv.png, speed.png,
    shieldlessuhc.png, cart.png, diasmp.png
  (.png, square, ~64x64 or bigger). If an image is missing, the emoji
  below is shown instead, so nothing breaks while you add them.
*/
const MODES: { id: ModeId; label: string; icon: string; color: string }[] = [
  { id: "overall", label: "Overall", icon: "🏆", color: "#f5b942" },
  { id: "vanilla", label: "Vanilla", icon: "💎", color: "#b58cff" },
  { id: "uhc", label: "UHC", icon: "❤️", color: "#ff4d5e" },
  { id: "pot", label: "Pot", icon: "🧪", color: "#ff7a90" },
  { id: "nethpot", label: "NethPot", icon: "👾", color: "#a584d6" },
  { id: "smp", label: "SMP", icon: "🟢", color: "#2fc7a8" },
  { id: "sword", label: "Sword", icon: "🗡️", color: "#5cb8ff" },
  { id: "axe", label: "Axe", icon: "🪓", color: "#4aa3ff" },
  { id: "mace", label: "Mace", icon: "🔨", color: "#9aa0b4" },
  { id: "spear", label: "Spear", icon: "🔱", color: "#b9a2f0" },
  { id: "ogv", label: "OGV", icon: "⚔️", color: "#e0b050" },
  { id: "speed", label: "Speed", icon: "⚡", color: "#5de0e6" },
  { id: "shieldlessuhc", label: "Shieldless UHC", icon: "💔", color: "#ff6b6b" },
  { id: "cart", label: "Cart", icon: "🛒", color: "#c0c8d8" },
  { id: "diasmp", label: "DiaSMP", icon: "🔷", color: "#4de3ff" },
  { id: "manhunt", label: "Manhunt", icon: "🧭", color: "#e6b450" },
];

// Main / Sub tier split for the Rankings page
const MAIN_MODES = ["uhc", "axe", "sword", "nethpot", "pot", "vanilla", "smp", "mace"];
const SUB_MODES = ["spear", "ogv", "speed", "shieldlessuhc", "cart", "diasmp", "manhunt"];
type TierFilter = "both" | "main" | "sub";
type Section = "home" | "rankings" | "minigames" | "global";
const TIER_FILTERS: [TierFilter, string][] = [
  ["both", "Both"],
  ["main", "Main Tiers"],
  ["sub", "Sub Tiers"],
];

const MODE_ICON: Record<string, { icon: string; color: string }> = Object.fromEntries(
  MODES.map((m) => [m.id, { icon: m.icon, color: m.color }])
);

// minigame (MCC Island) fallbacks. Ids come from /api/mcc in lower snake_case (e.g. "battle_box").
// Drop /public/icons/<id>.png to use a real icon instead of the emoji.
// the MCC Island modes shown as tabs, in this order (Overall comes first automatically)
const MCC_GAMES = [
  "sky_battle", "battle_box", "tgttos", "hole_in_the_wall",
  "parkour_warrior_survivor", "dodgebolt", "pillars_of_fortune",
];
// other spellings found in the data -> the ids above (keys have no underscores)
const MCC_ALIAS: Record<string, string> = {
  skybattle: "sky_battle", battlebox: "battle_box", tgttos: "tgttos",
  holeinthewall: "hole_in_the_wall", hitw: "hole_in_the_wall",
  parkourwarrior: "parkour_warrior_survivor", parkourwarriorsurvivor: "parkour_warrior_survivor",
  pws: "parkour_warrior_survivor", dodgebolt: "dodgebolt",
  pillarsoffortune: "pillars_of_fortune", pof: "pillars_of_fortune",
};
function canonGame(id: string): string {
  return MCC_ALIAS[id.replace(/_/g, "")] ?? id;
}
// true for any spelling of Manhunt ("manhunt", "man_hunt", "Man Hunt", "Man-Hunt"...)
function isManhunt(m: string): boolean {
  const k = String(m).toLowerCase().replace(/[\s_-]/g, "");
  return k.includes("manhunt") || k.includes("hunt") || k === "mh";
}
const MCC_EMOJI: Record<string, string> = {
  skybattle: "🪂", battlebox: "🟦", tgttos: "🐔", holeinthewall: "🧱",
  parkourwarriorsurvivor: "🏃", dodgebolt: "🏹", pillarsoffortune: "🏛️",
};
const MCC_LABEL: Record<string, string> = {
  skybattle: "Sky Battle", battlebox: "Battle Box", tgttos: "TGTTOS",
  holeinthewall: "Hole In The Wall", parkourwarriorsurvivor: "Parkour Warrior Survivor",
  dodgebolt: "Dodgebolt", pillarsoffortune: "Pillars of Fortune",
};
function emojiFor(id: string): string {
  return MODE_ICON[id]?.icon ?? MCC_EMOJI[id.replace(/_/g, "")] ?? "🎮";
}
function labelFor(id: string): string {
  return (
    MCC_LABEL[id.replace(/_/g, "")] ??
    id.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")
  );
}

/*
  ICON LINKS: paste an image link for any mode here.
  Any mode left out uses /icons/<id>.png, then falls back to the emoji.
*/
const ICON_URLS: Partial<Record<ModeId, string>> = {
  overall: "",
  vanilla: "https://mctiers.net/tier_icons/vanilla.svg",
  uhc: "https://mctiers.net/tier_icons/uhc.svg",
  pot: "https://mctiers.net/tier_icons/pot.svg",
  nethpot: "https://mctiers.net/tier_icons/nethop.svg",
  smp: "https://mctiers.net/tier_icons/smp.svg",
  sword: "https://mctiers.net/tier_icons/sword.svg",
  axe: "https://mctiers.net/tier_icons/axe.svg",
  mace: "https://mctiers.net/tier_icons/mace.svg",
  spear: "https://mctiers.net/tier_icons/spear.png",
  ogv: "https://subtiers.net/assets/og_vanilla-20260909.png",
  speed: "https://subtiers.net/assets/speed-116175c6.svg",
  shieldlessuhc: "https://i.postimg.cc/kMLqNT1p/c7c27ce7-d197-4ac7-9ba3-0ecbd2f563a1.png",
  cart: "https://subtiers.net/assets/minecart-20260909-v2.png",
  diasmp: "https://subtiers.net/assets/dia_smp-20260909.png",
  manhunt: "https://subtiers.net/assets/manhunt-20261119.svg",
  // MCC Island minigames
  sky_battle: "https://i.postimg.cc/YqrL8bJ5/SKB-(1).png",
  battle_box: "https://i.postimg.cc/yxLYgPRz/Battle-Box.png",
  tgttos: "https://mccistats.com/islandcdn/games/tgttos/icon.png",
  hole_in_the_wall: "https://i.postimg.cc/mDN6Sp8W/HITWW.png",
  parkour_warrior_survivor: "https://i.postimg.cc/rmxzZxry/Parkour-warrior-survivor.png",
  dodgebolt: "https://subtiers.net/assets/bow-0b52585f.svg",
  pillars_of_fortune: "https://mctiers.net/tier_icons/spear.png",
};

// Shows the link from ICON_URLS; if it fails, tries its .svg twin, then /icons/<id>.png, then the emoji
function ModeIcon({ id, size }: { id: string; size: number }) {
  const [attempt, setAttempt] = useState(0);

  // sources tried in order: your link, the .svg twin of it, /public/icons/<id>.png
  const main = ICON_URLS[id as ModeId];
  const sources = [
    main,
    main?.endsWith(".png") ? main.replace(/\.png$/, ".svg") : undefined,
    `/icons/${id}.png`,
  ].filter(Boolean) as string[];

  if (attempt >= sources.length) {
    return <span style={{ fontSize: size * 0.75, lineHeight: 1 }}>{emojiFor(id)}</span>;
  }

  const src = sources[attempt];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={src}
      src={src}
      alt={id}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      style={{
        objectFit: "contain",
        imageRendering: src.endsWith(".svg") || MCC_GAMES.includes(id) ? "auto" : "pixelated",
      }}
      onError={() => setAttempt((a) => a + 1)}
    />
  );
}

type Tier = string; // "HT1", "MT1", "LT3", ...

type TierOpts = { peak?: Tier; retired?: boolean };
type TierEntry = [ModeId, Tier, TierOpts?];

type Player = {
  name: string;
  region: string; // EU, NA, AS, SA, AU, AF, ME ...
  uuid?: string; // Minecraft UUID (optional, send it from /api/players so All-Time ranks survive name changes)
  country?: string; // ISO country code ("US", "fr", "UK"...), optional: shows the country flag in the Classic Design list and gives the player's HT1 the flag
  skin?: string; // Minecraft name used for the skin images (defaults to name)
  // [mode, tier, options?]
  //   ["vanilla", "HT4", { peak: "LT3" }]   -> shows HT4, tooltip "Peak LT3" (peak points count)
  //   ["smp", "HT1", { retired: true }]     -> dark retired style, tooltip "Retired HT1" (only LT2..HT1)
  //   ["sword", "RMT1"]                     -> same as ["sword", "MT1", { retired: true }]
  tiers: TierEntry[];
};

// how often the page asks the API for changes (was 30s, now 15s so new tiers / skins show up sooner)
const POLL_MS = 15_000;

// loads /api/players now, then again every POLL_MS, and re-renders only when the data changed
function usePlayers(url: string, enabled: boolean) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const last = useRef("");

  useEffect(() => {
    if (!enabled) return; // only poll while this list is on screen
    let stop = false;

    async function load() {
      if (document.hidden) return; // pause while the tab is in the background
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const text = await res.text();
        if (stop) return;
        if (text !== last.current) {
          const data = JSON.parse(text);
          if (!Array.isArray(data)) throw new Error("bad data");
          last.current = text;
          setPlayers((data as Player[]).map(normalizeTiers));
        }
        setStatus("ok");
      } catch {
        if (!stop) setStatus((s) => (s === "ok" ? "ok" : "error"));
      }
    }

    load();
    const id = setInterval(load, POLL_MS);
    const onVis = () => !document.hidden && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [url, enabled]);

  return { players, status };
}

/* ---------------------------------------------------------------
   HELPERS
---------------------------------------------------------------- */

const TIER_ORDER = [
  "HT1", "MT1", "LT1",
  "HT2", "MT2", "LT2",
  "HT3", "MT3", "LT3",
  "HT4", "MT4", "LT4",
  "HT5", "MT5", "LT5",
];

// points given by each tier
const POINTS: Record<string, number> = {
  LT5: 1, MT5: 1.5, HT5: 2,
  LT4: 3, MT4: 3.5, HT4: 4,
  LT3: 6, MT3: 8, HT3: 10,
  LT2: 20, MT2: 25, HT2: 30,
  LT1: 45, MT1: 52, HT1: 60,
};

// set to false if retired tiers should NOT count toward a player's points
const COUNT_RETIRED_POINTS = true;

// "Man Hunt", "man_hunt", "Shieldless UHC"... -> the matching mode id ("manhunt", "shieldlessuhc"...)
function canonMode(m: string): string {
  const k = String(m).toLowerCase().replace(/[\s_-]/g, "");
  return MODES.find((x) => x.id === k)?.id ?? m;
}

// the API sends retired tiers as "R" + tier (e.g. "RMT1") -> [mode, "MT1", { retired: true }]
function normalizeTiers(p: Player): Player {
  return {
    ...p,
    tiers: (p.tiers ?? []).map(([m0, t, o]) => {
      const m = canonMode(m0);
      const up = String(t).toUpperCase();
      if (up.startsWith("R") && TIER_ORDER.includes(up.slice(1))) {
        return [m, up.slice(1), { ...o, retired: true }] as TierEntry;
      }
      return [m, up, o] as TierEntry;
    }),
  };
}

// false: highest tier first (left). true: highest tier on the right.
// Retired tiers always come after the active ones (the right-most of a player's tiers).
const HIGHEST_TIER_ON_RIGHT = false;

// only tiers from LT2 up to HT1 can be retired (dark style)
function isRetired(tier: Tier, opts?: TierOpts): boolean {
  return !!opts?.retired && tierRank(tier) <= tierRank("LT2");
}

// points of one entry: a peak tier gives the points of the PEAK tier
function entryPoints(tier: Tier, opts?: TierOpts): number {
  if (isRetired(tier, opts) && !COUNT_RETIRED_POINTS) return 0;
  return POINTS[opts?.peak ?? tier] ?? 0;
}

// a player's points = sum of the points of all their tiers
function totalPoints(p: Player): number {
  return p.tiers.reduce((sum, [, tier, opts]) => sum + entryPoints(tier, opts), 0);
}

// "Active list": retired tiers are removed and peak tiers are ignored (only the current tier counts)
function toActive(p: Player): Player {
  return {
    ...p,
    tiers: p.tiers
      .filter(([, tier, opts]) => !isRetired(tier, opts))
      .map(([m, tier, opts]) => [m, tier, opts?.peak ? { ...opts, peak: undefined } : opts] as TierEntry),
  };
}

const REGION_COLOR: Record<string, string> = {
  NA: "#ff4d5e", EU: "#5de08a", AS: "#f5d442", SA: "#c58cff", AU: "#5cb8ff",
  AF: "#ff9f43", ME: "#ff7bd5",
};
const regionColor = (r: string) => REGION_COLOR[r] ?? "#7b8499";

const skinOf = (p: Player) => p.skin || p.name;

// the default skin shown when a player's skin fails to load
const STEVE = "MHF_Steve";

type SkinKind = "bust" | "head" | "mini";

// image url of a skin (the lists use "mini" so the same file is shared and cached)
function skinSrc(kind: SkinKind, name: string): string {
  const n = encodeURIComponent(name);
  return kind === "bust"
    ? `https://visage.surgeplay.com/bust/256/${n}`
    : kind === "mini"
    ? `https://visage.surgeplay.com/bust/128/${n}`
    : `https://mc-heads.net/avatar/${n}/72`;
}

// warms the browser cache for ONE image url (only once per url)
const preloadedSkins = new Set<string>();
function preloadUrl(u: string) {
  if (preloadedSkins.has(u)) return;
  preloadedSkins.add(u);
  const im = new Image();
  im.decoding = "async";
  im.src = u;
}

// warms the cache for the skin of one player (used when hovering a row, so the profile opens instantly)
function warmSkin(kind: SkinKind, name: string) {
  preloadUrl(skinSrc(kind, name));
}

// warms the browser cache with skins that are about to be shown (12 at a time every 40ms, so
// the whole page is ready in a moment but the visible ones are never held up). Returns a function that stops it.
function preloadSkins(names: string[], kind: SkinKind = "mini"): () => void {
  const queue = names.map((n) => skinSrc(kind, n)).filter((u) => !preloadedSkins.has(u));
  let i = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const step = () => {
    queue.slice(i, i + 12).forEach(preloadUrl);
    i += 12;
    if (i < queue.length) timer = setTimeout(step, 40);
  };
  step();
  return () => timer && clearTimeout(timer);
}

// skin image that falls back to Steve if the skin can't be loaded
function SkinImg({
  skin,
  kind,
  alt,
  className,
  size,
  eager,
}: {
  skin: string;
  kind: SkinKind;
  alt: string;
  className?: string;
  size?: number;
  eager?: boolean; // load right away (top of the page, profile) instead of when scrolled near
}) {
  // remember which skin failed, so a new skin name gets a fresh try
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const name = failedFor === skin ? STEVE : skin;
  const src = skinSrc(kind, name);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={className}
      src={src}
      alt={alt}
      width={size}
      height={size}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => {
        if (failedFor !== skin) setFailedFor(skin);
      }}
    />
  );
}

// small chevron shown on the right of each player in the kit tierlists (double = HT)
function Chevron({ double, color = "#7f8aa8" }: { double: boolean; color?: string }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={color}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {double ? (
        <>
          <path d="M6 11l6-6 6 6" />
          <path d="M6 18l6-6 6 6" />
        </>
      ) : (
        <path d="M6 16l6-6 6 6" />
      )}
    </svg>
  );
}

// small diamond-with-chevrons rank icon used next to the title on the home page
function RankGem({ color }: { color: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={color}
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2l9 10-9 10-9-10z" />
      <path d="M8.5 11l3.5-3 3.5 3" />
      <path d="M8.5 15.5l3.5-3 3.5 3" />
    </svg>
  );
}

const REGION_NAME: Record<string, string> = {
  NA: "North America", EU: "Europe", AS: "Asia", SA: "South America", AU: "Australia",
  AF: "Africa", ME: "Middle East",
};


function tierRank(t?: Tier): number {
  if (!t) return 999;
  const i = TIER_ORDER.indexOf(t);
  return i === -1 ? 998 : i;
}

function tierColor(t: Tier): string {
  switch (t) {
    case "HT1":
    case "MT1":
    case "LT1":
      return "#f5b942";
    case "HT2":
    case "MT2":
    case "LT2":
      return "#b9c0d3";
    case "HT3":
    case "MT3":
    case "LT3":
      return "#e08a3c";
    case "HT4":
    case "MT4":
    case "LT4":
      return "#8a78a8";
    default:
      return "#7b8499";
  }
}

// pill text color per tier (HT brighter than LT), tiers 3+ use the tier color
const TIER_TEXT: Record<string, string> = {
  HT1: "#f2c14e", MT1: "#e9bb50", LT1: "#e0b552",
  HT2: "#e6ebf7", MT2: "#c9d0e2", LT2: "#a2abbe",
  HT5: "#8f82a8", MT5: "#7a6f91", LT5: "#655b79",
};
// solid pill fill for tier 5 (HT5 / MT5 = the middle / LT5)
const TIER_BG: Record<string, string> = {
  HT5: "#2b2c3d", MT5: "#292b3c", LT5: "#262a3a",
};
// how strong the pill fill is (hex alpha), HT stronger than LT
const FILL_ALPHA: Record<string, string> = {
  HT1: "73", MT1: "66", LT1: "59",
  HT2: "80", MT2: "6a", LT2: "59",
};

function slotColors(tier: Tier, retired: boolean) {
  const base = tierColor(tier);
  const text = TIER_TEXT[tier] ?? base;
  if (retired) return { ring: "#1a2238", bg: "#1a2132", text }; // dark retired look
  const n = parseInt(tier.slice(2), 10);
  const ringAlpha = n === 3 ? "99" : tier.startsWith("LT") ? "55" : "66";
  return {
    ring: `${base}${ringAlpha}`,
    bg: TIER_BG[tier] ?? `${base}${FILL_ALPHA[tier] ?? "55"}`,
    text,
  };
}

// text thickness of the tier pills (same for every tier)
function tierWeight(tier: Tier): number {
  void tier;
  return 700;
}

/* ---- Classic Design tier look (round icon with a ring, wide pill under it) ---- */
const CL_RING = "#1d2434"; // dark ring (tiers 1, 2, 4, 5)
const CL_PILL = "#1d2332"; // dark pill (tiers 1 and 2: only the text is colored)
const CL_TIER3: Record<string, { ring: string; bg: string; text: string }> = {
  HT3: { ring: "#6b4a35", bg: "#6d4a33", text: "#ff9f5a" },
  MT3: { ring: "#5e3d28", bg: "#62412a", text: "#de8d4c" },
  LT3: { ring: "#563520", bg: "#5a3920", text: "#c67c43" },
};
// active tier 1 (gold) and tier 2 (silver): full color ring + pill + bright text (retired ones stay dark)
const CL_TIER12: Record<string, { ring: string; bg: string; text: string }> = {
  HT1: { ring: "#6f5c2b", bg: "#77642c", text: "#f4c93a" },
  MT1: { ring: "#655528", bg: "#6b5b2a", text: "#e6bd43" }, // halfway between HT1 and LT1
  LT1: { ring: "#5b4e25", bg: "#5f5128", text: "#d8b04c" },
  HT2: { ring: "#606b7e", bg: "#636d82", text: "#c4cde4" },
  MT2: { ring: "#565e6e", bg: "#586070", text: "#b1b9cc" }, // halfway between HT2 and LT2
  LT2: { ring: "#4c515e", bg: "#4d525f", text: "#9ea4b4" },
};
function classicColors(tier: Tier, retired: boolean) {
  if (retired) return slotColors(tier, true);
  const n = parseInt(tier.slice(2), 10);
  const text = TIER_TEXT[tier] ?? tierColor(tier);
  if (n === 1 || n === 2) return CL_TIER12[tier] ?? { ring: CL_RING, bg: CL_PILL, text };
  if (n === 3) return CL_TIER3[tier] ?? slotColors(tier, false);
  if (n === 4) return { ring: CL_RING, bg: "#2c2b43", text: "#6f6196" };
  if (n === 5) return { ring: CL_RING, bg: TIER_BG[tier] ?? "#2b2c3d", text };
  return { ring: CL_RING, bg: CL_PILL, text };
}

/* ---- Country flag (Classic Design) ---- */
// The API can send an ISO country code in player.country ("US", "fr", "UK"...).
// In the Classic Design list that flag is shown as a small flag image next to the player,
// and that player's HT1 uses the flag too: an active HT1 has the ring + pill painted with the flag,
// a retired HT1 has its text painted with the flag. Returns undefined when there is no valid code.
// "US", "fr", "UK"... -> "us", "fr", "gb" (or "" when it is not a valid 2-letter code)
function countryCode(country?: string): string {
  let c = (country ?? "").trim().toLowerCase();
  if (c === "uk") c = "gb";
  return /^[a-z]{2}$/.test(c) ? c : "";
}
// set to true to give a player's HT1 the country flag look (Classic Design).
// false = normal gold HT1 / dark retired RHT1 with gold text (the flag in the REPRESENTANT column stays)
const FLAG_HT1 = false;

function flagUrl(country?: string, w = 320): string | undefined {
  const c = countryCode(country);
  return c ? `https://flagcdn.com/w${w}/${c}.png` : undefined;
}
// "fr" -> "France" (falls back to the code)
function countryName(code: string): string {
  try {
    const dn = new (Intl as any).DisplayNames(["en"], { type: "region" });
    return (dn.of(code.toUpperCase()) as string) || code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

/* ---- SubTiers look (Rankings > Sub Tiers) ---- */
const SUB_TIER_COLS = 4; // tier capsules per line: 7 sub modes = 4 + 3
const SUB_RANK_COLOR = ["#f6b12d", "#b9b9b9", "#e08a50"]; // #1 gold, #2 silver, #3 bronze
// pill fill + text per tier; a retired tier is shown as "R" + tier in the fill color, no fill
const SUB_PILL: Record<string, { bg: string; text: string }> = {
  HT1: { bg: "#fbd13d", text: "#000000" }, MT1: { bg: "#e9c441", text: "#000000" }, LT1: { bg: "#d4b44a", text: "#000000" },
  HT2: { bg: "#b4bac8", text: "#000000" }, MT2: { bg: "#a1a7b6", text: "#000000" }, LT2: { bg: "#8d92a0", text: "#000000" },
  HT3: { bg: "#d9772a", text: "#000000" }, MT3: { bg: "#c9702b", text: "#000000" }, LT3: { bg: "#b9692c", text: "#000000" },
  HT4: { bg: "#3563e0", text: "#000000" }, MT4: { bg: "#4a86ee", text: "#000000" }, LT4: { bg: "#75a6ee", text: "#000000" },
  HT5: { bg: "#3563e0", text: "#000000" }, MT5: { bg: "#4a86ee", text: "#000000" }, LT5: { bg: "#75a6ee", text: "#000000" }, // same colors as tier 4
};
// kit tierlist (Main / Sub Tiers > a kit tab): row color per tier + title color per column
const KIT_ROW: Record<string, string> = {
  // HT = lighter, MT = middle, LT = darker, so the three are easy to tell apart
  HT1: "#ffd24a", MT1: "#e8bf49", LT1: "#d0a83f",
  HT2: "#b2bedc", MT2: "#9aa2b8", LT2: "#848999",
  HT3: "#eb9a5e", MT3: "#dd8a4a", LT3: "#c47638",
  HT4: "#5185f5", MT4: "#3a69e0", LT4: "#3059c8",
  HT5: "#5185f5", MT5: "#3a69e0", LT5: "#3059c8", // same colors as tier 4
};
const KIT_HEAD = ["#f5a742", "#b5b5b5", "#d98a4a", "#7d7d7d", "#6b6b6b"];
// "Combat Master" -> "SubTiers Master" (titles are now 2 letters, so this changes nothing, kept for safety)
const subTitle = (name: string) => name.replace(/^Combat /, "SubTiers ");

/* ---- Special HT1 look: demisexual flag pattern ---- */
// this player's HT1 in these modes uses the flag pattern instead of the yellow
// (active HT1 = flag background, retired HT1 = flag colors on the "RHT1" text)
const DEMI_PLAYER = "pandaxlive";
const DEMI_MODES = ["uhc", "manhunt"];
const DEMI_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 322 193' preserveAspectRatio='none'>" +
  "<rect width='322' height='193' fill='#ffffff'/>" +
  "<rect y='77' width='322' height='39' fill='#6e006e'/>" +
  "<rect y='116' width='322' height='77' fill='#d3d3d3'/>" +
  "<polygon points='0,0 122,96.5 0,193' fill='#000000'/>" +
  "</svg>";
const DEMI_OUTLINE = "#f5b942"; // gold outline around the text
const DEMI_FLAG = `url("data:image/svg+xml,${encodeURIComponent(DEMI_SVG)}")`;
function isDemiHT1(owner: string | undefined, mode: string, tier: Tier, retired: boolean): boolean {
  return (
    !retired &&
    tier === "HT1" &&
    DEMI_MODES.includes(mode) &&
    !!owner &&
    owner.toLowerCase() === DEMI_PLAYER
  );
}
// the RETIRED HT1 of that player in those modes: the "RHT1" text itself is painted with the flag
function isDemiRHT1(owner: string | undefined, mode: string, tier: Tier, retired: boolean): boolean {
  return (
    retired &&
    tier === "HT1" &&
    DEMI_MODES.includes(mode) &&
    !!owner &&
    owner.toLowerCase() === DEMI_PLAYER
  );
}
// flag background + a gold outline on the text so it stays readable over the black triangle
const DEMI_STYLE = {
  backgroundImage: DEMI_FLAG,
  backgroundSize: "100% 100%",
  backgroundRepeat: "no-repeat",
  color: "#000000",
  WebkitTextStroke: `5px ${DEMI_OUTLINE}`,
  paintOrder: "stroke fill",
} as const;
// retired version: no pill fill, the flag is clipped to the letters, no outline
const DEMI_TEXT_STYLE = {
  backgroundImage: DEMI_FLAG,
  backgroundSize: "100% 100%",
  backgroundRepeat: "no-repeat",
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  WebkitTextFillColor: "transparent",
  color: "transparent",
} as const;

/* ---- Special tier colors (no text outline) ---- */
// active tier = this color as the background, retired tier ("R" + tier) = this color as the text color
const SPECIAL_TIERS: { player: string; mode: string; tier: Tier; color: string }[] = [
  { player: "mr_flapahh00", mode: "diasmp", tier: "MT2", color: "#0096C7" },
  { player: "snuuuy", mode: "pot", tier: "LT2", color: "#9D00FF" },
];
// the special color for this player's tier in this mode, or undefined if none applies
function specialColor(owner: string | undefined, mode: string, tier: Tier): string | undefined {
  if (!owner) return undefined;
  const o = owner.toLowerCase();
  return SPECIAL_TIERS.find((s) => s.player === o && s.mode === mode && s.tier === tier)?.color;
}

/* ---- All-Time Tiers ---- */
// When the "All-Time Tiers" button is on, these players' tiers in these modes show their
// all-time rank (#1, #2, #3) instead of the tier text.
// Players are matched by UUID (so a name change doesn't break it); if a UUID is empty or the
// API doesn't send one for that player, the name is used instead.
// Fill each uuid with the player's Minecraft UUID (with or without dashes).
const ALL_TIME: { name: string; uuid: string; ranks: Record<ModeId, number> }[] = [
  { name: "DJBruhdy", uuid: "", ranks: { axe: 1 } },
  { name: "PandaxLIVE", uuid: "", ranks: { manhunt: 1, uhc: 1, shieldlessuhc: 1, axe: 2, smp: 2, diasmp: 3 } },
  { name: "FlushT1ves", uuid: "", ranks: { diasmp: 1, cart: 1, uhc: 2, spear: 1, sword: 20 } },
  { name: "FestiveCeecee", uuid: "", ranks: { diasmp: 2, smp: 1, sword: 5 } },
  { name: "MewDewYT", uuid: "", ranks: { sword: 2, pot: 1, speed: 1 } },
  { name: "Myromyy", uuid: "", ranks: { sword: 3, pot: 2, speed: 2 } },
  { name: "KATIE_MAY", uuid: "", ranks: { nethpot: 1 } },
  { name: "firewcrk", uuid: "", ranks: { mace: 1, nethpot: 2 } },
  { name: "mommyblabar", uuid: "", ranks: { sword: 4 } },
  { name: "GamerBlake5", uuid: "", ranks: { cart: 2 } },
  { name: "Cobix_", uuid: "", ranks: { ogv: 1, sword: 7 } },
  { name: "Andorinn", uuid: "", ranks: { axe: 3 } },
  { name: "FazMC", uuid: "", ranks: { uhc: 3 } },
  { name: "DavidSierra117", uuid: "", ranks: { uhc: 4, axe: 4 } },
  { name: "Lananastor", uuid: "", ranks: { mace: 2 } },
  { name: "oReplify", uuid: "", ranks: { mace: 3 } },
  { name: "N1ght_veil", uuid: "", ranks: { mace: 4 } },
  { name: "sivonXI", uuid: "", ranks: { mace: 5 } },
  { name: "ColourfulNebula", uuid: "", ranks: { shieldlessuhc: 10 } },
  { name: "DARKNIGHT7722", uuid: "", ranks: { shieldlessuhc: 11 } },
  { name: "_geo___19", uuid: "", ranks: { spear: 2 } },
  { name: "TheyBeHating", uuid: "", ranks: { sword: 1 } },
  { name: "THEGOATEDWAFFEL", uuid: "", ranks: { sword: 6 } },
  { name: "SwiftedMC_", uuid: "", ranks: { sword: 21 } },
  { name: "ItzReverse", uuid: "", ranks: { sword: 22 } },
];
const normUuid = (u?: string) => (u ?? "").replace(/-/g, "").toLowerCase();
// the all-time rank of this player in this mode, or undefined
function allTimeRank(name: string | undefined, uuid: string | undefined, mode: string): number | undefined {
  const id = normUuid(uuid);
  const entry = ALL_TIME.find((e) =>
    e.uuid && id ? normUuid(e.uuid) === id : !!name && e.name.toLowerCase() === name.toLowerCase()
  );
  return entry?.ranks[mode];
}

/* ---- Special HT1 look: bisexual flag ---- */
// FestiveCeecee's HT1 in DiaSMP and SMP: active HT1 = flag background, retired HT1 = flag colors on the "RHT1" text (no outline)
const BI_PLAYER = "festiveceecee";
const BI_MODES = ["diasmp", "smp"];
const BI_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 322 193' preserveAspectRatio='none'>" +
  "<rect width='322' height='193' fill='#0038a8'/>" +
  "<rect width='322' height='77' fill='#d60270'/>" +
  "<rect y='77' width='322' height='39' fill='#9b4f96'/>" +
  "</svg>";
const BI_FLAG = `url("data:image/svg+xml,${encodeURIComponent(BI_SVG)}")`;
const isBiOwner = (owner: string | undefined, mode: string) =>
  !!owner && owner.toLowerCase() === BI_PLAYER && BI_MODES.includes(mode);
function isBiHT1(owner: string | undefined, mode: string, tier: Tier, retired: boolean): boolean {
  return !retired && tier === "HT1" && isBiOwner(owner, mode);
}
function isBiRHT1(owner: string | undefined, mode: string, tier: Tier, retired: boolean): boolean {
  return retired && tier === "HT1" && isBiOwner(owner, mode);
}
const BI_STYLE = {
  backgroundImage: BI_FLAG,
  backgroundSize: "100% 100%",
  backgroundRepeat: "no-repeat",
  color: "#ffffff",
  textShadow: "0 1px 3px rgba(0,0,0,.45)",
} as const;
const BI_TEXT_STYLE = {
  backgroundImage: BI_FLAG,
  backgroundSize: "100% 100%",
  backgroundRepeat: "no-repeat",
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  WebkitTextFillColor: "transparent",
  color: "transparent",
} as const;

// how many players are shown per page in the overall list
const PAGE_SIZE = 100;

// page numbers to show, with "…" for gaps (e.g. 1 … 4 5 6 … 12)
function pageList(current: number, total: number): (number | "…")[] {
  const set = new Set<number>([1, total, current - 1, current, current + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
}

// player titles by total points: 350+ GM, 150+ IM, 100+ SM, 75+ LM, 50+ FM, 20+ CM, 1+ Rookie, 0 Unranked
function title(points: number): { name: string; color: string } {
  if (points >= 350) return { name: "GM", color: "#ff4d5e" };
  if (points >= 150) return { name: "IM", color: "#ff8a3c" };
  if (points >= 100) return { name: "SM", color: "#f5b942" };
  if (points >= 75) return { name: "LM", color: "#ff5c8a" };
  if (points >= 50) return { name: "FM", color: "#a78bfa" };
  if (points >= 20) return { name: "CM", color: "#5cb8ff" };
  if (points >= 1) return { name: "Rookie", color: "#7b8499" };
  return { name: "Unranked", color: "#55607d" };
}

const BANNERS = [
  { bg: "linear-gradient(135deg,#f6b92b 0%,#f6b92b 55%,#e0a41c 55%)", text: "#fff" },
  { bg: "linear-gradient(135deg,#7d93a0 0%,#7d93a0 55%,#6b808c 55%)", text: "#fff" },
  { bg: "linear-gradient(135deg,#c9772b 0%,#c9772b 55%,#b2661f 55%)", text: "#fff" },
];

// Classic Design banners (mctiers.net look): base color, a lighter diagonal shine and a darker slanted end
const CL_BANNERS = [
  { bg: "linear-gradient(120deg,#f0b93c 0%,#f0b93c 34%,#f6cf70 34%,#f6cf70 50%,#f0b93c 50%,#f0b93c 80%,#e3a62b 80%,#e3a62b 100%)", text: "#fff" },
  { bg: "linear-gradient(120deg,#94a7ae 0%,#94a7ae 34%,#b6c5ca 34%,#b6c5ca 50%,#94a7ae 50%,#94a7ae 80%,#7d9099 80%,#7d9099 100%)", text: "#fff" },
  { bg: "linear-gradient(120deg,#c9772b 0%,#c9772b 34%,#dc9350 34%,#dc9350 50%,#c9772b 50%,#c9772b 80%,#b4651f 80%,#b4651f 100%)", text: "#fff" },
];

/* ---- Global tab helpers ---- */
const LADDER = [...TIER_ORDER].reverse(); // LT5 -> HT1 (lowest to highest points)

// total points / divisor gives the average that is turned into a tier
const PVP_DIVISOR = 15; // PVP incl. Manhunt (15 modes). Set back to 14 to keep the old average.
const MCC_DIVISOR = 7; // minigames

type AvgTier = { tier: Tier | null; next: Tier | null; pct: number };

// average points -> tier reached + % of the way to the next tier
function avgToTier(avg: number): AvgTier {
  let idx = -1;
  LADDER.forEach((t, i) => {
    if (avg >= POINTS[t]) idx = i;
  });
  if (idx === -1) {
    return {
      tier: null,
      next: LADDER[0],
      pct: Math.min(99, Math.floor((avg / POINTS[LADDER[0]]) * 100)),
    };
  }
  if (idx === LADDER.length - 1) return { tier: LADDER[idx], next: null, pct: 100 };
  const lo = POINTS[LADDER[idx]];
  const hi = POINTS[LADDER[idx + 1]];
  return {
    tier: LADDER[idx],
    next: LADDER[idx + 1],
    pct: Math.floor(((avg - lo) / (hi - lo)) * 100),
  };
}

// points of the tier an average lands on (0 if below LT5)
function tierPoints(avg: number): number {
  const { tier } = avgToTier(avg);
  return tier ? POINTS[tier] : 0;
}

type GlobalRow = {
  name: string;
  region: string;
  skin: string;
  pvpAvg: number;
  mccAvg: number;
  pvpPoints: number; // points of the PVP tier
  mccPoints: number; // points of the minigames tier
  globalPoints: number; // pvpPoints + mccPoints
};

function AvgCell({ avg }: { avg: number }) {
  const { tier, next, pct } = avgToTier(avg);
  const c = tier ? slotColors(tier, false) : null;
  return (
    <div className="gcell">
      <span
        className="tier-pill"
        style={c ? { color: c.text, background: c.bg, fontWeight: tier ? tierWeight(tier) : undefined } : { color: "#55607d" }}
      >
        {tier ?? "–"}
      </span>
      <div className="gbar">
        <div
          className="gfill"
          style={{ width: `${pct}%`, background: tier ? tierColor(tier) : "#55607d" }}
        />
      </div>
      <span className="gnext">{next ? `${pct}% → ${next}` : "MAX"}</span>
      <span className="gavg">
        {avg.toFixed(1)} avg · {tier ? POINTS[tier] : 0} pts
      </span>
    </div>
  );
}

/* ---------------------------------------------------------------
   PAGE
---------------------------------------------------------------- */

// normal ranking with ties: players with the same points share the same (best) position,
// and the next position is skipped (1, 2, 2, 4, ...)
// (to share the AVERAGE of the tied positions instead, e.g. 19.5, use: (i + 1 + (j + 1)) / 2)
function averageRanks<T>(list: T[], nameOf: (x: T) => string, same: (a: T, b: T) => boolean): Map<string, number> {
  const map = new Map<string, number>();
  let i = 0;
  while (i < list.length) {
    let j = i;
    while (j + 1 < list.length && same(list[j], list[j + 1])) j++;
    const avg = i + 1;
    for (let k = i; k <= j; k++) map.set(nameOf(list[k]), avg);
    i = j + 1;
  }
  return map;
}

export default function Page() {
  const [section, setSection] = useState<Section>("home");
  const [menuOpen, setMenuOpen] = useState(false); // Rankings / Minigames dropdown in the navbar

  const rank = usePlayers("/api/players", true);
  // always loaded, because Manhunt entries coming from /api/mcc are merged into the PVP rankings
  const mcc = usePlayers("/api/mcc", true);
  const [activeOnly, setActiveOnly] = useState(false); // "Active list" button: no retired tiers, no peak tiers
  const activeOn = activeOnly && section !== "home"; // the home page always shows the normal data

  // raw MCC data with ids normalised (any Manhunt spelling becomes "manhunt")
  const mccAll = useMemo(() => {
    const all = mcc.players.map((p) => ({
      ...p,
      tiers: p.tiers.map(([m, t, o]) => [isManhunt(m) ? "manhunt" : canonGame(m), t, o] as TierEntry),
    }));
    return activeOn ? all.map(toActive) : all;
  }, [mcc.players, activeOn]);

  // minigames = everything EXCEPT Manhunt
  const mccPlayers = useMemo(
    () =>
      mccAll
        .map((p) => ({ ...p, tiers: p.tiers.filter(([m]) => !isManhunt(m)) }))
        .filter((p) => p.tiers.length > 0),
    [mccAll]
  );

  // PVP = the /api/players list + any Manhunt tier that comes from /api/mcc
  const pvpPlayers = useMemo(() => {
    const map = new Map<string, Player>();
    (activeOn ? rank.players.map(toActive) : rank.players).forEach((p) => map.set(p.name.toLowerCase(), p));
    mccAll.forEach((p) => {
      const mh = p.tiers.filter(([m]) => isManhunt(m));
      if (mh.length === 0) return;
      const k = p.name.toLowerCase();
      const existing = map.get(k);
      if (!existing) {
        map.set(k, { ...p, tiers: mh });
      } else if (!existing.tiers.some(([m]) => isManhunt(m))) {
        map.set(k, { ...existing, tiers: [...existing.tiers, ...mh] });
      }
    });
    const all = [...map.values()];
    return activeOn ? all.filter((p) => p.tiers.length > 0) : all; // players with only retired tiers disappear
  }, [rank.players, mccAll, activeOn]);

  const [classic, setClassic] = useState(false); // "Classic Design" button: Rankings use the original rows (rank banner, round tier icons + pills) instead of the SubTiers look
  const [country, setCountry] = useState("all"); // Classic Design country filter: "all" or a lowercase country code ("fr", "us"...)
  const [countryOpen, setCountryOpen] = useState(false); // country dropdown open?
  const [tierFilter, setTierFilter] = useState<TierFilter>("both");
  const tf: TierFilter = section === "rankings" ? tierFilter : "both"; // the split only applies to Rankings
  const classicLook = section === "rankings" && classic; // Classic Design on the Rankings page
  const isSub = section === "rankings" && !classic; // the SubTiers look is used for all of Rankings (Both, Main Tiers, Sub Tiers) unless Classic Design is on
  const tierTitle = (name: string) => (tierFilter === "sub" ? subTitle(name) : name); // "Combat X" stays on Main Tiers
  const tierCols = tierFilter === "main" ? 4 : tierFilter === "both" ? 8 : SUB_TIER_COLS; // capsules per line: 15 kits = 8 + 7, 8 main kits = 4x2, 7 sub kits = 4 + 3
  // countries found in the data (with how many players each), for the Classic Design country filter
  const countryOptions = useMemo(() => {
    const m = new Map<string, number>();
    pvpPlayers.forEach((p) => {
      const c = countryCode(p.country);
      if (c) m.set(c, (m.get(c) ?? 0) + 1);
    });
    return [...m.entries()]
      .map(([code, count]) => ({ code, count, name: countryName(code) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [pvpPlayers]);
  const rankFiltered = useMemo(() => {
    let base = pvpPlayers;
    if (tf !== "both") {
      const allowed = tf === "main" ? MAIN_MODES : SUB_MODES;
      base = pvpPlayers.map((p) => ({
        ...p,
        tiers: p.tiers.filter(([m]) => allowed.includes(m)),
      }));
    }
    // Classic Design + a chosen country: only that country's players (so the # shown is their rank inside the country)
    if (classicLook && country !== "all") base = base.filter((p) => countryCode(p.country) === country);
    return base;
  }, [pvpPlayers, tf, classicLook, country]);
  const players = section === "minigames" ? mccPlayers : rankFiltered;
  const status =
    section === "minigames"
      ? mcc.status
      : section === "global"
      ? rank.status === "error" && mcc.status === "error"
        ? "error"
        : rank.status === "loading" || mcc.status === "loading"
        ? "loading"
        : "ok"
      : rank.status;

  // minigame tabs: the MCC Island modes, plus any other game found in the data
  const mccModes = useMemo(() => {
    const extra = new Set<string>();
    mccPlayers.forEach((p) =>
      p.tiers.forEach(([m]) => {
        if (!MCC_GAMES.includes(m) && !isManhunt(m)) extra.add(m);
      })
    );
    const ids = [...MCC_GAMES, ...[...extra].sort()];
    return [
      { id: "overall", label: "Overall", icon: "🏆", color: "#f5b942" },
      ...ids.map((id) => ({ id, label: labelFor(id), icon: emojiFor(id), color: "#aab3cc" })),
    ];
  }, [mccPlayers]);
  const modes =
    section === "minigames"
      ? mccModes
      : tf === "both"
      ? MODES
      : MODES.filter(
          (m) => m.id === "overall" || (tf === "main" ? MAIN_MODES : SUB_MODES).includes(m.id)
        );

  // Global list: merge PVP + minigames by player name.
  // PVP: total points / 15 -> tier. Minigames: total points / 7 -> tier. Global points = PVP tier points + minigames tier points.
  const globalRows = useMemo(() => {
    const map = new Map<string, GlobalRow>();
    const get = (p: Player) => {
      const k = p.name.toLowerCase();
      let r = map.get(k);
      if (!r) {
        r = {
          name: p.name, region: p.region, skin: skinOf(p),
          pvpAvg: 0, mccAvg: 0, pvpPoints: 0, mccPoints: 0, globalPoints: 0,
        };
        map.set(k, r);
      }
      return r;
    };
    pvpPlayers.forEach((p) => {
      get(p).pvpAvg = totalPoints(p) / PVP_DIVISOR;
    });
    mccPlayers.forEach((p) => {
      get(p).mccAvg = totalPoints(p) / MCC_DIVISOR;
    });
    const list = [...map.values()];
    list.forEach((r) => {
      r.pvpPoints = tierPoints(r.pvpAvg);
      r.mccPoints = tierPoints(r.mccAvg);
      r.globalPoints = r.pvpPoints + r.mccPoints; // points come from the tiers
    });
    return list.sort(
      (a, b) =>
        b.globalPoints - a.globalPoints ||
        b.pvpAvg + b.mccAvg - (a.pvpAvg + a.mccAvg) ||
        a.name.localeCompare(b.name)
    );
  }, [pvpPlayers, mccPlayers]);

  const globalRank = useMemo(
    () =>
      averageRanks(
        globalRows,
        (r) => r.name,
        (a, b) => a.globalPoints === b.globalPoints && a.pvpAvg + a.mccAvg === b.pvpAvg + b.mccAvg
      ),
    [globalRows]
  );

  const [mode, setMode] = useState<ModeId>("overall");
  const [query, setQuery] = useState("");
  const [searchMsg, setSearchMsg] = useState(""); // shown under the search bar when Enter finds nobody
  const [page, setPage] = useState(1); // overall list page
  const [copied, setCopied] = useState(false); // "copied" feedback on the home page server IP
  async function copyIp() {
    try {
      await navigator.clipboard.writeText("mcpvp.club");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard not available */
    }
  }
  const [linkCopied, setLinkCopied] = useState(false); // "copied" feedback on the SubTiers profile link button
  async function copyLink(name: string) {
    try {
      const url = `${window.location.origin}${window.location.pathname}#player=${encodeURIComponent(name)}&filter=${tierFilter}`;
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1500);
    } catch {
      /* clipboard not available */
    }
  }
  const [showRetired, setShowRetired] = useState(false); // kit tierlists: show retired players?
  const [allTime, setAllTime] = useState(false); // "All-Time Tiers" button: some tiers show their all-time rank (#1, #2, #3)
  const [tip, setTip] = useState<{ x: number; y: number; title: string; points: number; sub?: string; style?: "sub" } | null>(null);

  function showTip(e: MouseEvent<HTMLDivElement>, tier: Tier, opts?: TierOpts) {
    const r = e.currentTarget.getBoundingClientRect();
    if (isSub) {
      // SubTiers tooltip: "Peak Tier: LT2" / "20 Points"
      const pts = entryPoints(tier, opts);
      const peakShown = isRetired(tier, opts) || !!opts?.peak;
      setTip({
        x: r.left + r.width / 2,
        y: r.top,
        title: peakShown ? `Peak Tier: ${opts?.peak ?? tier}` : `Tier: ${tier}`,
        points: pts,
        sub: `${pts} Points`,
        style: "sub",
      });
      return;
    }
    const tipTitle = isRetired(tier, opts)
      ? `Retired ${tier}`
      : opts?.peak
      ? `Peak ${opts.peak}`
      : tier;
    setTip({
      x: r.left + r.width / 2,
      y: r.top,
      title: tipTitle,
      points: entryPoints(tier, opts),
    });
  }

  // tooltip for the position badge in the profile
  function showRankTip(e: MouseEvent<HTMLDivElement>, tipTitle: string, sub: string) {
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ x: r.left + r.width / 2, y: r.top, title: tipTitle, points: 0, sub });
  }

  // pressing Enter in the search bar opens the matching player's profile
  function submitSearch() {
    const q = query.trim().toLowerCase();
    if (!q) return;
    const match =
      players.find((p) => p.name.toLowerCase() === q) ??
      players.find((p) => p.name.toLowerCase().startsWith(q)) ??
      players.find((p) => p.name.toLowerCase().includes(q));
    if (match) {
      setSelectedName(match.name);
      setSearchMsg("");
    } else if (/^[A-Za-z0-9_]{1,16}$/.test(query.trim())) {
      // not in the list: open their profile as an unranked player (no tiers)
      const name = query.trim();
      setGuest({ name, region: "", tiers: [] });
      setSelectedName(name);
      setSearchMsg("");
    } else {
      setSearchMsg("Player not found");
    }
  }

  function switchSection(next: Section) {
    setSection(next);
    setMode("overall");
    setPage(1);
    setSelectedName(null);
    setQuery("");
    setSearchMsg("");
    setMenuOpen(false);
  }

  function goPage(n: number) {
    setPage(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // the open profile is stored by name so it updates live when the data changes
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [guest, setGuest] = useState<Player | null>(null); // searched player that has no tiers
  const selected = selectedName
    ? players.find((p) => p.name === selectedName) ??
      (guest && guest.name === selectedName ? guest : null)
    : null;

  // close the Rankings dropdown when clicking anywhere else
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: Event) => {
      if (!(e.target as HTMLElement).closest(".menu")) setMenuOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menuOpen]);

  // close the country dropdown when clicking anywhere else
  useEffect(() => {
    if (!countryOpen) return;
    const close = (e: Event) => {
      if (!(e.target as HTMLElement).closest(".cfilter")) setCountryOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [countryOpen]);

  // close the profile with the Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelectedName(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // a shared link (#player=Name) opens that player's SubTiers profile
  useEffect(() => {
    const m = window.location.hash.match(/^#player=([^&]+)(?:&filter=(main|sub|both))?/);
    if (!m) return;
    setSection("rankings");
    setTierFilter(m[2] === "main" || m[2] === "both" ? (m[2] as TierFilter) : "sub");
    setSelectedName(decodeURIComponent(m[1]));
  }, []);

  // overall position of every player (by points)
  const ranking = useMemo(
    () =>
      [...players].sort(
        (a, b) => totalPoints(b) - totalPoints(a) || a.name.localeCompare(b.name)
      ),
    [players]
  );

  // open the connection to the skin servers as early as possible
  useEffect(() => {
    ["https://visage.surgeplay.com", "https://mc-heads.net", "https://flagcdn.com"].forEach((href) => {
      if (document.querySelector(`link[rel="preconnect"][href="${href}"]`)) return;
      const l = document.createElement("link");
      l.rel = "preconnect";
      l.href = href;
      document.head.appendChild(l);
    });
  }, []);

  // players with the same points share the same rank (1, 2, 2, 4, ...)
  const rankOf = useMemo(
    () =>
      averageRanks(
        ranking,
        (p) => p.name,
        (a, b) => totalPoints(a) === totalPoints(b)
      ),
    [ranking]
  );

  // order of the tier icons on a player's row: active, retired, empty slots
  function buildSlots(p: Player): TierEntry[] {
    const dir = HIGHEST_TIER_ON_RIGHT ? -1 : 1;
    const byTier = (a: TierEntry, b: TierEntry) => dir * (tierRank(a[1]) - tierRank(b[1]));
    // All-Time Tiers on (SubTiers look): tiers that have an all-time rank go first in their own part
    // (#1, then #2, #3...). A ranked tier that is retired stays in the retired part.
    const atRankOf = (e: TierEntry) => (allTime && isSub ? allTimeRank(p.name, p.uuid, e[0]) : undefined);
    const isRet = (e: TierEntry) => isRetired(e[1], e[2]);
    const byRank = (list: TierEntry[]) =>
      list.filter((e) => atRankOf(e)).sort((a, b) => atRankOf(a)! - atRankOf(b)! || byTier(a, b));
    const rankedActive = byRank(p.tiers.filter((e) => !isRet(e)));
    const rankedRetired = byRank(p.tiers.filter(isRet));
    const unrankedTiers = p.tiers.filter((e) => !atRankOf(e));
    const active = unrankedTiers.filter((e) => !isRet(e)).sort(byTier);
    const retiredList = unrankedTiers.filter(isRet).sort(byTier);
    const empties: TierEntry[] = Array.from(
      { length: Math.max(0, modes.length - 1 - p.tiers.length) }, // one slot per mode
      () => ["overall", ""] as TierEntry
    );
    return HIGHEST_TIER_ON_RIGHT
      ? [...empties, ...active, ...[...rankedActive].reverse(), ...retiredList, ...[...rankedRetired].reverse()]
      : [...rankedActive, ...active, ...rankedRetired, ...retiredList, ...empties];
  }

  function renderTierSlot([m, tier, opts]: TierEntry, idx: number, country?: string) {
    if (!tier) {
      return (
        <div className="tier" key={idx}>
          <div className="tier-icon empty" />
          <span className="tier-pill dash">–</span>
        </div>
      );
    }
    const retired = isRetired(tier, opts);
    const c = classicLook ? classicColors(tier, retired) : slotColors(tier, retired);
    // Classic Design + HT1 + the player has a country -> flag look (only when FLAG_HT1 is true)
    const flag = FLAG_HT1 && classicLook && tier === "HT1" ? flagUrl(country) : undefined;
    const flagText = flag
      ? ({
          backgroundImage: `url("${flag}")`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          WebkitTextFillColor: "transparent",
          color: "transparent",
          filter: "drop-shadow(0 0 1px rgba(0,0,0,.7))",
        } as CSSProperties)
      : undefined;
    return (
      <div
        className="tier"
        key={idx}
        onMouseEnter={(e) => showTip(e, tier, opts)}
        onMouseLeave={() => setTip(null)}
      >
        <div
          className={`tier-icon ${retired ? "retired" : ""}`}
          style={
            retired
              ? undefined
              : flag
              ? {
                  borderColor: "transparent",
                  background: `linear-gradient(#0a0e1a, #0a0e1a) padding-box, url("${flag}") center / cover border-box`,
                }
              : { borderColor: c.ring }
          }
        >
          <ModeIcon id={m} size={28} />
        </div>
        <span
          className={`tier-pill ${retired ? "retired" : ""} ${retired && tier === "HT1" ? "ret-ht1" : ""}`}
          style={
            retired
              ? { color: c.text, fontWeight: tierWeight(tier) }
              : flag
              ? {
                  color: "#fff",
                  background: `url("${flag}") center / cover no-repeat`,
                  textShadow: "0 1px 3px rgba(0,0,0,.75), 0 0 2px rgba(0,0,0,.75)",
                  fontWeight: tierWeight(tier),
                }
              : { color: c.text, background: c.bg, fontWeight: tierWeight(tier) }
          }
        >
          {flagText && retired ? <span style={flagText}>{tier}</span> : tier}
        </span>
      </div>
    );
  }

  // small tier icon + pill used on the home page top players
  function renderMiniSlot([m, tier, opts]: TierEntry, idx: number) {
    const retired = isRetired(tier, opts);
    const c = slotColors(tier, retired);
    return (
      <div
        className="mini"
        key={idx}
        onMouseEnter={(e) => showTip(e, tier, opts)}
        onMouseLeave={() => setTip(null)}
      >
        <div
          className={`mini-icon ${retired ? "retired" : ""}`}
          style={retired ? undefined : { borderColor: c.ring }}
        >
          <ModeIcon id={m} size={18} />
        </div>
        <span
          className="mini-pill"
          style={retired ? { color: c.text } : { color: c.text, background: c.bg }}
        >
          {tier}
        </span>
      </div>
    );
  }

  // SubTiers capsule: icon circle + colored tier pill (retired = "R" + tier, no fill)
  function renderSubSlot([m, tier, opts]: TierEntry, idx: number, owner?: string, uuid?: string) {
    if (!tier) {
      return (
        <div className="stier empty" key={idx}>
          <span className="stier-icon" />
          <span className="stier-pill">–</span>
        </div>
      );
    }
    const retired = isRetired(tier, opts);
    const c = SUB_PILL[tier] ?? { bg: "#3a3a46", text: "#c9c9d6" };
    const demi = isDemiHT1(owner, m, tier, retired);
    const demiR = isDemiRHT1(owner, m, tier, retired);
    const bi = isBiHT1(owner, m, tier, retired);
    const biR = isBiRHT1(owner, m, tier, retired);
    const special = specialColor(owner, m, tier);
    const atRank = allTime ? allTimeRank(owner, uuid, m) : undefined;
    return (
      <div
        className="stier"
        key={idx}
        onMouseEnter={(e) => showTip(e, tier, opts)}
        onMouseLeave={() => setTip(null)}
      >
        <span className="stier-icon">
          <ModeIcon id={m} size={44} />
        </span>
        <span
          className="stier-pill"
          style={
            retired
              ? demiR
                ? DEMI_TEXT_STYLE
                : biR
                ? BI_TEXT_STYLE
                : special
                ? { color: special }
                : { color: c.bg }
              : demi
              ? DEMI_STYLE
              : bi
              ? BI_STYLE
              : special
              ? { background: special, color: c.text }
              : { background: c.bg, color: c.text }
          }
        >
          {atRank ? `#${atRank}` : retired ? `R${tier}` : tier}
        </span>
      </div>
    );
  }

  // kit tierlist view: one column per tier number (1..5)
  const columns = useMemo(
    () =>
      [1, 2, 3, 4, 5].map((n) => {
        const items = players
          .flatMap((p) => {
            const e = p.tiers.find(([m]) => m === mode);
            if (!e) return [];
            const [, tier, opts] = e;
            if (parseInt(tier.slice(2), 10) !== n) return [];
            const retired = isRetired(tier, opts);
            if (retired && !showRetired) return []; // hide retired unless the toggle is on
            return [{ p, tier, retired }];
          })
          .sort((a, b) => {
            // All-Time Tiers on: inside the same tier, #1 comes before #2, #3, #4..., then everyone else
            const ra = allTime ? allTimeRank(a.p.name, a.p.uuid, mode) ?? 999 : 999;
            const rb = allTime ? allTimeRank(b.p.name, b.p.uuid, mode) ?? 999 : 999;
            return tierRank(a.tier) - tierRank(b.tier) || ra - rb || totalPoints(b.p) - totalPoints(a.p);
          });
        return { n, items };
      }),
    [mode, players, showRetired, allTime]
  );

  const rows = useMemo(() => {
    let list = [...players];

    if (mode === "overall") {
      list = [...list].sort(
        (a, b) => totalPoints(b) - totalPoints(a) || a.name.localeCompare(b.name)
      );
    } else {
      list = list
        .filter((p) => p.tiers.some(([m]) => m === mode))
        .sort((a, b) => {
          const ta = a.tiers.find(([m]) => m === mode)?.[1];
          const tb = b.tiers.find(([m]) => m === mode)?.[1];
          return tierRank(ta) - tierRank(tb) || totalPoints(b) - totalPoints(a);
        });
    }
    return list;
  }, [mode, players]);

  // overall list is split into pages of PAGE_SIZE players
  const listLen = section === "global" ? globalRows.length : rows.length;
  const totalPages = Math.max(1, Math.ceil(listLen / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows =
    mode === "overall" ? rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE) : rows;
  const globalPageRows = globalRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // load the skins in the background BEFORE they are needed:
  // - overall list: the current page first, then the next page
  // - a kit tab: every player (small + head images) so the columns fill in instantly
  useEffect(() => {
    const stops: (() => void)[] = [];
    if (mode === "overall") {
      const start = (safePage - 1) * PAGE_SIZE;
      const names =
        section === "global"
          ? globalRows.slice(start, start + PAGE_SIZE * 2).map((g) => g.skin)
          : ranking.slice(start, start + PAGE_SIZE * 2).map(skinOf);
      stops.push(preloadSkins(names, "mini"));
    } else {
      const names = ranking.slice(0, 400).map(skinOf);
      stops.push(preloadSkins(names, "head"));
      stops.push(preloadSkins(names, "mini"));
    }
    return () => stops.forEach((s) => s());
  }, [ranking, globalRows, section, safePage, mode]);

  const emptyText =
    status === "loading"
      ? "Loading players..."
      : status === "error" && players.length === 0
      ? "Couldn't load players. Check the API and try again."
      : "No players found.";

  return (
    <main className={`page ${geist.className} ${classicLook ? "clk" : ""}`}>
      <style>{css}</style>

      {/* ---------- NAVBAR ---------- */}
      <header className="nav">
        <div className="logo" onClick={() => switchSection("home")} style={{ cursor: "pointer" }}>
          PANDATIERS
        </div>

        <nav className="links">
          <a className={section === "home" ? "active" : ""} onClick={() => switchSection("home")}>
            ⌂ Home
          </a>
          <div className="menu">
            <a className="menu-btn" onClick={() => setMenuOpen((v) => !v)}>
              🏆 Rankings ⌄
            </a>
            {menuOpen && (
              <div className="menu-pop">
                <button
                  className={`menu-item ${section === "global" ? "active" : ""}`}
                  onClick={() => switchSection("global")}
                >
                  🌍 Global
                </button>
                <button
                  className={`menu-item ${section === "rankings" ? "active" : ""}`}
                  onClick={() => switchSection("rankings")}
                >
                  🏆 Rankings
                </button>
                <button
                  className={`menu-item ${section === "minigames" ? "active" : ""}`}
                  onClick={() => switchSection("minigames")}
                >
                  🎮 Minigames
                </button>
              </div>
            )}
          </div>
          <a>🎮 Discords ⌄</a>
          <a>📄 API Docs</a>
        </nav>

        <label className="search">
          <span>🔍</span>
          <input
            placeholder="Search player..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchMsg("");
            }}
            onKeyDown={(e) => e.key === "Enter" && submitSearch()}
          />
          <kbd>/</kbd>
          {searchMsg && <span className="search-msg">{searchMsg}</span>}
        </label>
      </header>

      {/* ---------- HOME ---------- */}
      {section === "home" && (
        <>
          <section className="hero">
            <div className="hero-left">
              <div className="hero-logo">PANDATIERS</div>
              <h1>The Minecraft PvP Tier List</h1>
              <p>
                PandaTiers is a Minecraft PvP tier list. Players are tested in {MODES.length - 1}{" "}
                gamemodes, placed in tiers from Tier 1 to Tier 5, and ranked on one overall
                leaderboard.
              </p>
              <div className="hero-btns">
                <button className="btn-primary" onClick={() => switchSection("rankings")}>
                  View rankings →
                </button>
                <button className="btn-secondary">Get tier tested</button>
              </div>
            </div>

            <div className="hero-right">
              <div className="hr-head">
                <span>🏆 TOP PLAYERS</span>
                <a onClick={() => switchSection("rankings")}>Full leaderboard →</a>
              </div>
              {ranking.slice(0, 3).map((p, i) => {
                const pts = totalPoints(p);
                const t = title(pts);
                const banner = BANNERS[i] ?? BANNERS[2];
                const tiers = buildSlots(p).filter((e) => e[1]);
                return (
                  <article
                    className="hp"
                    key={p.name}
                    onClick={() => setSelectedName(p.name)}
                    onMouseEnter={() => warmSkin("bust", skinOf(p))}
                  >
                    <div className="hp-top">
                      <div className="hp-banner" style={{ background: banner.bg }}>
                        <span className="hp-num">{rankOf.get(p.name) ?? i + 1}</span>
                        <SkinImg className="hp-skin" skin={skinOf(p)} kind="mini" alt={p.name} eager />
                      </div>
                      <div className="hp-who">
                        <h3>{p.name}</h3>
                        <p>
                          <RankGem color={t.color} />
                          <span className="hp-title">{t.name}</span>{" "}
                          <span className="pts">({pts} points)</span>
                        </p>
                      </div>
                      <span className={`region hp-region ${p.region}`}>{p.region}</span>
                    </div>
                    <div className="hp-tiers">{tiers.map(renderMiniSlot)}</div>
                  </article>
                );
              })}
              {ranking.length === 0 && <p className="none">{emptyText}</p>}
            </div>

            <div className="hero-foot">
              <div className="server-logo">PVP<br />CLUB</div>
              <div>
                <div className="server-label">SERVER IP</div>
                <button className="server-ip ip-btn" onClick={copyIp}>
                  mcpvp.club <span>{copied ? "✓" : "⧉"}</span>
                </button>
              </div>
              <div className="foot-stat">
                <b><span className="dot" />Ranked</b>
                <span>{ranking.length} players</span>
              </div>
              <div className="foot-stat">
                <b>Gamemodes</b>
                <span>{MODES.length - 1} main · {MCC_GAMES.length} minigames</span>
              </div>
              <a className="foot-link" onClick={() => switchSection("minigames")}>Minigames →</a>
            </div>
          </section>

          <h2 className="gm-title">Gamemodes</h2>
          <div className="gm-grid">
            {MODES.filter((m) => m.id !== "overall").map((m) => (
              <button
                key={m.id}
                className="gm-card"
                onClick={() => {
                  switchSection("rankings");
                  setMode(m.id);
                }}
              >
                <span className="gm-icon">
                  <ModeIcon id={m.id} size={44} />
                </span>
                <span className="gm-name">{m.label}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {section !== "home" && (
      <div className="toolbar">
        {section === "rankings" && (
          <div className="seg" role="group" aria-label="Tier type">
            {TIER_FILTERS.map(([id, label]) => (
              <button
                key={id}
                className={`seg-btn ${tierFilter === id ? "active" : ""}`}
                aria-pressed={tierFilter === id}
                onClick={() => {
                  setTierFilter(id);
                  setPage(1);
                  const allowed = id === "main" ? MAIN_MODES : id === "sub" ? SUB_MODES : null;
                  if (mode !== "overall" && allowed && !allowed.includes(mode)) setMode("overall");
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <button
          className={`retired-btn active-btn ${activeOnly ? "on" : ""}`}
          onClick={() => {
            setActiveOnly((v) => !v);
            setPage(1);
          }}
          aria-pressed={activeOnly}
        >
          <span className="retired-dot" /> Active list
        </button>
        {section === "rankings" && (
          <button
            className={`retired-btn classic-btn ${classic ? "on" : ""}`}
            onClick={() => setClassic((v) => !v)}
            aria-pressed={classic}
          >
            <span className="retired-dot" /> Classic Design
          </button>
        )}
        {section === "rankings" && classic && (
          <div className="cfilter">
            <button
              className={`retired-btn country-btn ${country !== "all" ? "on" : ""}`}
              onClick={() => setCountryOpen((v) => !v)}
              aria-haspopup="listbox"
              aria-expanded={countryOpen}
            >
              {country !== "all" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="cf-flag" src={flagUrl(country, 40)} alt="" />
              ) : (
                <span className="retired-dot" />
              )}
              {country === "all"
                ? "All countries"
                : countryOptions.find((o) => o.code === country)?.name ?? country.toUpperCase()}{" "}
              ⌄
            </button>
            {countryOpen && (
              <div className="cf-pop" role="listbox">
                <button
                  className={`cf-item ${country === "all" ? "active" : ""}`}
                  onClick={() => {
                    setCountry("all");
                    setCountryOpen(false);
                    setPage(1);
                    setSelectedName(null);
                  }}
                >
                  <span className="cf-name">All countries</span>
                </button>
                {countryOptions.map((o) => (
                  <button
                    key={o.code}
                    className={`cf-item ${country === o.code ? "active" : ""}`}
                    onClick={() => {
                      setCountry(o.code);
                      setCountryOpen(false);
                      setPage(1);
                      setSelectedName(null);
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="cf-flag" src={flagUrl(o.code, 40)} alt="" loading="lazy" />
                    <span className="cf-name">{o.name}</span>
                    <span className="cf-count">{o.count}</span>
                  </button>
                ))}
                {countryOptions.length === 0 && <p className="cf-empty">No country data yet</p>}
              </div>
            )}
          </div>
        )}
        {section === "rankings" && !classic && (
          <button
            className={`retired-btn alltime-btn ${allTime ? "on" : ""}`}
            onClick={() => setAllTime((v) => !v)}
            aria-pressed={allTime}
          >
            <span className="retired-dot" /> All-Time Tiers
          </button>
        )}
        {mode !== "overall" && !activeOnly && (
          <button
            className={`retired-btn ${showRetired ? "on" : ""}`}
            onClick={() => setShowRetired((v) => !v)}
            aria-pressed={showRetired}
          >
            <span className="retired-dot" /> Show retired
          </button>
        )}
        <button className="info-btn">ⓘ Information</button>
        <div className="server">
          <div className="server-logo">PVP<br />CLUB</div>
          <div>
            <div className="server-label">SERVER IP</div>
            <div className="server-ip">mcpvp.club ⧉</div>
          </div>
          <div className="discord">💬</div>
        </div>
      </div>
      )}

      {/* ---------- TABS ---------- */}
      {section !== "global" && section !== "home" && (
        <div className="tabs" key={section}>
          {modes.map((m) => (
            <button
              key={m.id}
              className={`tab ${mode === m.id ? "active" : ""}`}
              onClick={() => {
                setMode(m.id);
                setPage(1);
              }}
            >
              <span className="tab-icon">
                <ModeIcon id={m.id} size={30} />
              </span>
              <span>{m.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* ---------- PANEL ---------- */}
      {section !== "home" && (
      <section className={`panel ${section === "global" ? "round" : ""} ${isSub ? "subpanel" : ""}`}>
        {classicLook && (
          <div className="cl-top">
            <button className="info-btn">ⓘ Information</button>
            <div className="server">
              <div className="server-logo">PVP<br />CLUB</div>
              <div>
                <div className="server-label">SERVER IP</div>
                <div className="server-ip">mcpvp.club ⧉</div>
              </div>
              <div className="discord">💬</div>
            </div>
          </div>
        )}

        {section === "global" ? (
        <div className="scroll" key={`global-${safePage}`}>
          <div className="head ghead">
            <span className="c-rank">#</span>
            <span className="c-player">PLAYER</span>
            <span className="c-region">REGION</span>
            <span className="c-tiers">PVP</span>
            <span className="c-tiers">MINIGAMES</span>
          </div>
          <div className="list">
            {globalPageRows.map((g, i) => {
              const pos = globalRank.get(g.name) ?? 0;
              const banner = BANNERS[Math.floor(pos) - 1] ?? { bg: "#1a2236", text: "#fff" };
              const t = title(g.globalPoints);
              return (
                <article
                  className="row grow"
                  key={g.name}
                  onClick={() => setSelectedName(g.name)}
                  onMouseEnter={() => warmSkin("bust", g.skin)}
                >
                  <div className="rank" style={{ background: banner.bg }}>
                    <span className={`rank-num ${!Number.isInteger(pos) ? "long" : ""}`}>{pos}</span>
                    <SkinImg className="rank-skin" skin={g.skin} kind="mini" alt={g.name} eager={i < 20} />
                  </div>
                  <div className="who">
                    <h3>{g.name}</h3>
                    <p>
                      <span className="gem" style={{ color: t.color }}>◆</span>
                      <span className="rank-title">{t.name}</span>{" "}
                      <span className="pts">({g.globalPoints} points)</span>
                    </p>
                  </div>
                  <div className="region-cell">
                    <span className={`region ${g.region}`}>{g.region}</span>
                  </div>
                  <AvgCell avg={g.pvpAvg} />
                  <AvgCell avg={g.mccAvg} />
                </article>
              );
            })}
            {globalRows.length === 0 && <p className="none">{emptyText}</p>}
          </div>
        </div>
        ) : isSub && mode === "overall" ? (
        <div className="subwrap" key={`sub-${safePage}`}>
          <div className={`slist ${tierFilter === "both" ? "both" : ""}`} style={{ minWidth: tierFilter === "both" ? 1600 : 1560 }}>
            {pageRows.map((p, i) => {
              const rk = rankOf.get(p.name) ?? 0;
              const unranked = p.tiers.length === 0;
              const top = !unranked && rk >= 1 && Math.floor(rk) <= 3;
              const col = top ? SUB_RANK_COLOR[Math.floor(rk) - 1] : undefined;
              const pts = totalPoints(p);
              return (
                <article
                  className={`srow ${top ? "top" : ""}`}
                  key={p.name}
                  onClick={() => setSelectedName(p.name)}
                  onMouseEnter={() => warmSkin("bust", skinOf(p))}
                >
                  <div className="srank" style={col ? { background: col } : undefined}>
                    <span className={`srank-num ${!unranked && !Number.isInteger(rk) ? "long" : ""}`} style={{ fontFamily: geist.style.fontFamily, fontStyle: "italic", fontWeight: 800 }}>{unranked ? "–" : rk}</span>
                    <SkinImg className="srank-skin" skin={skinOf(p)} kind="mini" alt={p.name} eager={i < 20} />
                  </div>
                  <div className="swho">
                    <h3 style={col ? { color: col } : undefined} title={p.name}>{p.name}</h3>
                    <p>{unranked ? "Unranked" : tierTitle(title(pts).name)}</p>
                  </div>
                  <div className="sbox" style={{ color: regionColor(p.region) }}>{p.region}</div>
                  <div className="sbox spts">{pts}</div>
                  <div className="stiers" style={tierFilter === "both" ? undefined : { gridTemplateColumns: `repeat(${tierCols}, 176px)` }}>
                    {buildSlots(p).map((e, i) => renderSubSlot(e, i, p.name, p.uuid))}
                  </div>
                </article>
              );
            })}
            {rows.length === 0 && <p className="none">{emptyText}</p>}
          </div>
        </div>
        ) : isSub ? (
        <div className="kscroll" key={`kit-${section}-${tierFilter}-${mode}-${showRetired}`}>
          <div className="kwrap">
            <div className="khead">
              {columns.map((col) => (
                <div className="kh" key={col.n} style={{ color: KIT_HEAD[col.n - 1] }}>
                  <span>TIER {col.n}</span>
                  {col.n <= 3 && (
                    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                      <path d="M4 22h16" />
                      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                    </svg>
                  )}
                </div>
              ))}
            </div>
            <div className="kcols">
              {columns.map((col) => (
                <div className="kcol" key={col.n}>
                  {col.items.map(({ p, tier, retired }) => (
                    <div
                      className={`krow ${retired ? "ret" : ""}`}
                      key={p.name}
                      style={
                        retired
                          ? undefined
                          : isDemiHT1(p.name, mode, tier, retired)
                          ? { backgroundImage: DEMI_FLAG, backgroundSize: "100% 100%", backgroundRepeat: "no-repeat" }
                          : isBiHT1(p.name, mode, tier, retired)
                          ? { backgroundImage: BI_FLAG, backgroundSize: "100% 100%", backgroundRepeat: "no-repeat" }
                          : specialColor(p.name, mode, tier)
                          ? { background: specialColor(p.name, mode, tier) }
                          : { background: KIT_ROW[tier] ?? "#3a69e0" }
                      }
                      onClick={() => setSelectedName(p.name)}
                      onMouseEnter={() => warmSkin("bust", skinOf(p))}
                    >
                      <span className="kstripe" style={{ background: regionColor(p.region) }} />
                      <span className="kface">
                        <SkinImg className="kface-img" skin={skinOf(p)} kind="head" alt="" />
                      </span>
                      <span
                        className="kname"
                        title={p.name}
                        style={
                          isDemiHT1(p.name, mode, tier, retired)
                            ? { WebkitTextStroke: `5px ${DEMI_OUTLINE}`, paintOrder: "stroke fill" }
                            : isDemiRHT1(p.name, mode, tier, retired)
                            ? DEMI_TEXT_STYLE
                            : isBiHT1(p.name, mode, tier, retired)
                            ? { color: "#ffffff", textShadow: "0 1px 3px rgba(0,0,0,.45)" }
                            : isBiRHT1(p.name, mode, tier, retired)
                            ? BI_TEXT_STYLE
                            : retired && specialColor(p.name, mode, tier)
                            ? { color: specialColor(p.name, mode, tier) }
                            : undefined
                        }
                      >
                        {p.name}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        ) : mode === "overall" ? (
        <div
          className={`scroll ${section === "rankings" ? "cl" : ""}`}
          style={section === "rankings" ? ({ "--tcols": modes.length - 1 } as CSSProperties) : undefined}
          key={`overall-${section}-${tierFilter}-${safePage}`}
        >
        <div className="head">
          <span className="c-rank">#</span>
          <span className="c-player">PLAYER</span>
          {section === "rankings" && <span className="c-rep">REPRESENTANT</span>}
          <span className="c-region">REGION</span>
          <span className="c-tiers">TIERS</span>
        </div>

        <div className="list">
          {pageRows.map((p, i) => {
            const rank = rankOf.get(p.name) ?? 0;
            const unranked = p.tiers.length === 0;
            const darkBanner = {
              bg: section === "rankings" ? "linear-gradient(110deg,#141b2c 0%,#141b2c 46%,#1b2338 46%)" : "#1a2236",
              text: "#fff",
            };
            const banner = unranked ? darkBanner : (section === "rankings" ? CL_BANNERS : BANNERS)[Math.floor(rank) - 1] ?? darkBanner;
            const t = unranked ? { name: "Unranked", color: "#55607d" } : title(totalPoints(p));
            const slots = buildSlots(p);
            const countryFlag = flagUrl(p.country); // small flag image shown on the right of the player area

            return (
              <article
                className="row"
                key={p.name}
                onClick={() => setSelectedName(p.name)}
                onMouseEnter={() => warmSkin("bust", skinOf(p))}
              >
                <div className="rank" style={{ background: banner.bg }}>
                  <span className={`rank-num ${!unranked && !Number.isInteger(rank) ? "long" : ""}`}>{unranked ? "–" : `${rank}.`}</span>
                  <SkinImg
                    className="rank-skin"
                    skin={skinOf(p)}
                    kind="mini"
                    alt={p.name}
                    eager={i < 20}
                  />
                </div>

                <div className="who">
                  <h3>{p.name}</h3>
                  <p>
                    {section === "rankings" ? (
                      <RankGem color={t.color} />
                    ) : (
                      <span className="gem" style={{ color: t.color }}>◆</span>
                    )}
                    <span className="rank-title">{t.name}</span>{" "}
                    <span className="pts">({totalPoints(p)} points)</span>
                  </p>
                </div>

                {section === "rankings" && (
                  <div className="rep-cell">
                    {countryFlag && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        className="rep-flag"
                        src={countryFlag}
                        alt={(p.country ?? "").toUpperCase()}
                        title={(p.country ?? "").toUpperCase()}
                        loading="lazy"
                        decoding="async"
                      />
                    )}
                  </div>
                )}

                <div className="region-cell">
                  <span className={`region ${p.region}`}>{p.region}</span>
                </div>

                <div
                  className="tiers"
                  style={section === "rankings" ? ({ "--tcols": modes.length - 1, "--tcols-narrow": modes.length - 1 } as CSSProperties) : undefined}
                >
                  {slots.map((e, i) => renderTierSlot(e, i, p.country))}
                </div>
              </article>
            );
          })}

          {rows.length === 0 && <p className="none">{emptyText}</p>}
        </div>
        </div>
        ) : (
          <div className="columns" key={`cols-${section}-${mode}-${showRetired}`}>
            {columns.map((col) => (
              <div className="col" key={col.n}>
                <div className={`col-head t${col.n}`}>
                  {col.n <= 3 && <span className="trophy">🏆</span>}
                  <span>Tier {col.n}</span>
                </div>
                {col.items.map(({ p, tier, retired }) => (
                  <div
                    className={`prow ${tier.startsWith("HT") ? "ht" : tier.startsWith("MT") ? "mt" : "lt"} ${retired ? "ret" : ""}`}
                    key={p.name}
                    onClick={() => setSelectedName(p.name)}
                    onMouseEnter={() => warmSkin("bust", skinOf(p))}
                    style={{ borderLeftColor: regionColor(p.region) }}
                  >
                    <span
                      className="pregion"
                      style={{ color: regionColor(p.region), background: `${regionColor(p.region)}26` }}
                    >
                      {p.region}
                    </span>
                    <SkinImg
                      className="phead"
                      skin={skinOf(p)}
                      kind="mini"
                      alt=""
                    />
                    <span className="pname">{p.name}</span>
                    <Chevron
                      double={tier.startsWith("HT")}
                      color={retired ? "#a78bfa" : tier.startsWith("HT") ? "#6f84b5" : tier.startsWith("MT") ? "#4a5a85" : "#2c3a5e"}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {section !== "home" && mode === "overall" && (
        <nav className="pager" aria-label="Pages">
          <button className="pg" disabled={safePage === 1} onClick={() => goPage(safePage - 1)}>
            ‹
          </button>
          {pageList(safePage, totalPages).map((n, i) =>
            n === "…" ? (
              <span className="pg-dots" key={`d${i}`}>…</span>
            ) : (
              <button
                key={n}
                className={`pg ${n === safePage ? "active" : ""}`}
                onClick={() => goPage(n)}
              >
                {n}
              </button>
            )
          )}
          <button className="pg" disabled={safePage === totalPages} onClick={() => goPage(safePage + 1)}>
            ›
          </button>
        </nav>
      )}

      {selected && (() => {
        const pts = totalPoints(selected);
        const unranked = selected.tiers.length === 0;
        const ttl = unranked ? { name: "Unranked", color: "#55607d" } : title(pts);
        const pos = rankOf.get(selected.name) ?? 0;
        if (isSub) {
          return (
            <div className="overlay" onClick={() => setSelectedName(null)}>
              <div className={"smodal wide"} onClick={(e) => e.stopPropagation()}>
                <div className="smodal-top">
                  <div className="smodal-avatar">
                    <SkinImg skin={skinOf(selected)} kind="bust" alt={selected.name} eager />
                  </div>
                  <div className="smodal-btns">
                    <button className="smodal-btn" onClick={() => copyLink(selected.name)} aria-label="Copy link">
                      {linkCopied ? (
                        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                      ) : (
                        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
                      )}
                    </button>
                    <button className="smodal-btn" onClick={() => setSelectedName(null)} aria-label="Close">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
                    </button>
                  </div>
                </div>

                <div className="smodal-card">
                  <h2>{selected.name}</h2>
                  <div className="smodal-line" />
                  <p className="smodal-title">{unranked ? "Unranked" : tierTitle(ttl.name)}</p>
                  <p className="smodal-rank">
                    <span>{unranked ? "Unranked" : `#${pos} Overall`}</span> <em>({pts} Points)</em>
                  </p>
                  <p className="smodal-region">
                    Region: {REGION_NAME[selected.region] ?? (selected.region || "Unknown")}
                  </p>
                  <div className="smodal-tiers">{buildSlots(selected).map((e, i) => renderSubSlot(e, i, selected.name, selected.uuid))}</div>
                  <p className="smodal-hint">Tap or hover to see peak tiers</p>
                </div>
              </div>
            </div>
          );
        }
        return (
          <div className="overlay" onClick={() => setSelectedName(null)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <button className="close" onClick={() => setSelectedName(null)} aria-label="Close">✕</button>

              <div className="avatar">
                <SkinImg skin={skinOf(selected)} kind="bust" alt={selected.name} eager />
              </div>
              <h2>{selected.name}</h2>

              <div className="title-pill" style={{ color: ttl.color, background: `${ttl.color}2e` }}>
                <span>◆</span> {ttl.name}
              </div>
              <div className="region-name">{REGION_NAME[selected.region] ?? (selected.region || "Unknown region")}</div>

              <a
                className="namemc"
                href={`https://namemc.com/profile/${encodeURIComponent(skinOf(selected))}`}
                target="_blank"
                rel="noreferrer"
              >
                <span className="namemc-logo">n</span> NameMC ↗
              </a>

              <div className="m-label">POSITION</div>
              <div className="pos-box">
                <div
                  className={`pos-rank ${!unranked && !Number.isInteger(pos) ? "long" : ""}`}
                  onMouseEnter={(e) =>
                    showRankTip(
                      e,
                      unranked ? "Unranked" : `#${pos}`,
                      unranked ? "No tiers yet" : "Overall placement"
                    )
                  }
                  onMouseLeave={() => setTip(null)}
                >
                  {unranked ? "–" : pos}
                </div>
                <div className="pos-text">
                  <span>🏆</span> <b>OVERALL</b> <em>({pts} points)</em>
                </div>
              </div>

              <div className="m-label">TIERS</div>
              <div className="tiers-box">
                <div className="tiers">{buildSlots(selected).map((e, i) => renderTierSlot(e, i, selected.country))}</div>
              </div>
            </div>
          </div>
        );
      })()}

      {tip && (
        <div className={`tip ${tip.style === "sub" ? "subtip" : ""}`} style={{ left: tip.x, top: tip.y }}>
          <strong>{tip.title}</strong>
          <span>{tip.sub ?? `${tip.points} points`}</span>
        </div>
      )}
    </main>
  );
}

/* ---------------------------------------------------------------
   STYLES
---------------------------------------------------------------- */

const css = `
  @import url("https://fonts.googleapis.com/css2?family=Silkscreen:wght@700&display=swap");

  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #0b0f1a; }
  .page { -webkit-font-smoothing: antialiased; }
  .page button, .page input { font-family: inherit; }

  .page {
    min-height: 100vh;
    background: #0b0f1a;
    color: #e8ecf5;
    padding: 28px 20px 60px;
    max-width: 1700px;
    margin: 0 auto;
  }

  /* navbar */
  .nav {
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding: 14px 22px;
    background: #0e1322;
    border: 1px solid #1a2136;
    border-radius: 18px;
    margin-bottom: 28px;
  }
  .logo {
    font-family: "Silkscreen", "Arial Black", sans-serif;
    font-size: 34px; font-weight: 700; letter-spacing: 1px; line-height: 1;
    background: linear-gradient(90deg, #6ea43a 0%, #c9a227 35%, #f5c242 60%, #e8851f 100%);
    -webkit-background-clip: text; background-clip: text;
    -webkit-text-fill-color: transparent;
    filter: drop-shadow(2px 2px 0 #3a2208);
  }
  .logo span { -webkit-text-fill-color: transparent; }
  .links { display: flex; gap: 28px; font-size: 17px; font-weight: 500; }
  .links a { cursor: pointer; color: #e8ecf5; }
  .links a:hover { color: #fff; }
  .links a.active { color: #fff; font-weight: 700; }
  .menu { position: relative; }
  .menu-btn { user-select: none; }
  .menu-pop {
    position: absolute; top: calc(100% + 14px); left: 50%; transform: translateX(-50%);
    min-width: 200px; z-index: 250; display: flex; flex-direction: column; gap: 4px;
    background: #0e1322; border: 1px solid #1a2136; border-radius: 14px; padding: 8px;
    box-shadow: 0 10px 30px rgba(0,0,0,.5);
  }
  .menu-item {
    background: none; border: none; color: #c3cbe0; text-align: left;
    padding: 12px 14px; border-radius: 10px; font-size: 17px; font-weight: 600; cursor: pointer;
  }
  .menu-item:hover { background: #161d33; color: #fff; }
  .menu-item.active { background: #1d2740; color: #fff; }
  .search {
    position: relative; display: flex; align-items: center; gap: 10px;
    background: #141a2c; border-radius: 999px; padding: 10px 14px; min-width: 260px;
    color: #7b8499;
  }
  .search-msg {
    position: absolute; left: 16px; top: calc(100% + 8px);
    font-size: 14px; font-weight: 600; color: #ff4d5e; white-space: nowrap;
  }
  .search input {
    flex: 1; background: none; border: none; outline: none; color: #e8ecf5; font-size: 15px;
  }
  .search kbd {
    background: #1d2540; border-radius: 6px; padding: 2px 8px; font-size: 13px; color: #8d97b3;
  }

  /* tabs */
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; overflow: visible; padding-bottom: 0; }
  .tab {
    flex: 1 1 auto; min-width: 0; padding: 14px 10px 10px; white-space: nowrap;
    display: flex; flex-direction: column; align-items: center; gap: 4px;
    background: #0e1322; color: #55607d;
    border: 1px solid #151c30; border-bottom: 2px solid transparent;
    border-radius: 16px 16px 0 0;
    font-size: 16px; font-weight: 700; cursor: pointer;
  }
  .tab-icon { height: 34px; display: grid; place-items: center; opacity: .6; }
  .tab:hover { color: #9aa6c4; }
  .tab.active { color: #fff; border-bottom-color: #fff; background: #10172a; }
  .tab:hover .tab-icon { opacity: .85; }
  .tab.active .tab-icon { opacity: 1; }

  /* panel */
  .panel {
    background: #0d1220;
    border: 1px solid #151c30;
    border-radius: 0 18px 18px 18px;
    padding: 24px 26px 30px;
  }
  .panel.round { border-radius: 18px; }
  .toolbar { display: flex; justify-content: flex-end; align-items: center; gap: 22px; margin-bottom: 16px; }
  .info-btn {
    background: #161d33; color: #e8ecf5; border: none; border-radius: 10px;
    padding: 12px 18px; font-size: 16px; font-weight: 600; cursor: pointer;
  }
  .seg { display: inline-flex; gap: 4px; padding: 4px; background: #161d33; border-radius: 12px; }
  .seg-btn {
    background: none; border: none; color: #8d97b3; padding: 9px 16px; border-radius: 9px;
    font-size: 16px; font-weight: 600; cursor: pointer;
  }
  .seg-btn:hover { color: #fff; }
  .seg-btn.active { background: #26324d; color: #fff; }
  .retired-btn {
    display: inline-flex; align-items: center; gap: 10px;
    background: #161d33; color: #aab3cc; border: 1px solid transparent; border-radius: 10px;
    padding: 12px 18px; font-size: 16px; font-weight: 600; cursor: pointer;
  }
  .retired-btn:hover { background: #1d2740; color: #fff; }
  .retired-btn.on { background: #2a1f4a; color: #c4b0f5; border-color: #a78bfa; }
  .retired-dot {
    width: 12px; height: 12px; border-radius: 50%;
    border: 2px solid #55607d; background: transparent;
  }
  .retired-btn.on .retired-dot { background: #a78bfa; border-color: #a78bfa; }
  .retired-btn.active-btn.on { background: #14301f; color: #7ff0a8; border-color: #3ccf7a; }
  .retired-btn.active-btn.on .retired-dot { background: #3ccf7a; border-color: #3ccf7a; }
  .retired-btn.classic-btn.on { background: #14233f; color: #8fb8ff; border-color: #4a86ee; }
  .retired-btn.classic-btn.on .retired-dot { background: #4a86ee; border-color: #4a86ee; }
  .retired-btn.alltime-btn.on { background: #3a2b0c; color: #f5c25a; border-color: #f5b942; }
  .retired-btn.alltime-btn.on .retired-dot { background: #f5b942; border-color: #f5b942; }
  .server { display: flex; align-items: center; gap: 10px; }
  .server-logo {
    font-weight: 900; font-size: 13px; line-height: 1; text-align: center;
    color: #ff4d5e; -webkit-text-stroke: 1px #fff; font-style: italic;
  }
  .server-label { font-size: 12px; font-weight: 700; color: #aab3cc; }
  .server-ip {
    background: #161d33; border-radius: 8px; padding: 4px 10px; font-size: 14px; font-weight: 600;
  }
  .discord {
    background: #5865f2; border-radius: 8px; width: 34px; height: 34px;
    display: grid; place-items: center;
  }

  /* header row + rows share the same grid */
  .head, .row {
    display: grid;
    grid-template-columns: 230px minmax(200px, 1fr) 90px 780px;
    min-width: 1360px;
    align-items: center;
  }
  .head {
    padding: 0 18px; font-size: 18px; font-weight: 700; color: #2a3350; margin-bottom: 8px;
  }
  .head .c-rank { padding-left: 4px; }
  .head .c-region { text-align: center; }
  .head .c-tiers { text-align: center; }

  .list { display: flex; flex-direction: column; gap: 14px; }
  .scroll { overflow-x: auto; padding-bottom: 6px; }

  .row {
    background: #0f1526;
    border: 1px solid #161d33;
    border-radius: 16px;
    padding: 14px 18px;
  }

  /* rank banner */
  .rank {
    position: relative; height: 84px; width: 240px;
    clip-path: polygon(0 0, 100% 0, 88% 100%, 0 100%);
    border-radius: 4px 0 0 4px;
    margin: -14px 0 -14px -18px;
    background: #1a2236;
    overflow: hidden;
    height: 112px;
  }
  .rank-num {
    position: absolute; left: 16px; top: 50%; transform: translateY(-50%);
    font-size: 44px; font-weight: 800; font-style: italic; color: #fff;
    filter: drop-shadow(0 3px 3px rgba(0,0,0,.5));
  }
  .rank-skin {
    position: absolute; right: 46px; top: 6px; height: 122px; width: auto;
  }
  .rank-num.long { font-size: 34px; }

  /* player */
  .who { padding-left: 12px; }
  .who h3 { font-size: 32px; font-weight: 600; letter-spacing: -.2px; line-height: 1.1; cursor: pointer; width: fit-content; }
  .who h3:hover { text-decoration: underline; text-underline-offset: 5px; text-decoration-thickness: 2px; }
  .who p { margin-top: 6px; font-size: 19px; font-weight: 500; color: #c3cbe0; display: flex; align-items: center; gap: 6px; }
  .gem { font-size: 20px; }
  .pts { color: #5f6a88; }

  /* region */
  .region-cell { display: flex; justify-content: center; }
  .region {
    display: inline-grid; place-items: center; width: 62px; height: 48px;
    border-radius: 10px; font-size: 24px; font-weight: 800;
    background: #1c2234; color: #8d97b3;
  }
  .region.NA { background: #3a1822; color: #ff4d5e; }
  .region.EU { background: #123022; color: #5de08a; }
  .region.AS { background: #2e2a12; color: #f5d442; }
  .region.SA { background: #2c1a36; color: #c58cff; }
  .region.AU { background: #12283a; color: #5cb8ff; }
  .region.AF { background: #33210f; color: #ff9f43; }
  .region.ME { background: #331a2c; color: #ff7bd5; }

  /* tiers */
  .tiers { display: flex; flex-wrap: nowrap; justify-content: center; gap: 8px; }
  .tier { display: flex; flex-direction: column; align-items: center; gap: 5px; width: 50px; flex: 0 0 50px; }
  .tier-icon {
    width: 44px; height: 44px; border-radius: 50%;
    display: grid; place-items: center; font-size: 22px;
    background: #0a0e1a; border: 2px solid transparent;
  }
  .tier-icon.retired { background: #090d19; border-color: #1a2238; }
  .tier-pill.retired { background: #1a2132; }
  .tier-icon.empty { background: transparent; border: 2px dashed #1b2338; }
  .tier-pill {
    min-width: 46px; text-align: center; border-radius: 999px;
    padding: 2px 8px; font-size: 16px; font-weight: 800;
    background: rgba(255,255,255,.06);
  }
  .tier-pill.dash { background: rgba(255,255,255,.05); color: #55607d; }

  .tip {
    position: fixed; z-index: 300; pointer-events: none;
    transform: translate(-50%, calc(-100% - 12px));
    background: #0a0e1a; border: 1px solid #1c2440; border-radius: 16px;
    padding: 14px 26px; text-align: center; white-space: nowrap;
    box-shadow: 0 10px 30px rgba(0,0,0,.5);
    display: flex; flex-direction: column; gap: 4px;
  }
  .tip strong { font-size: 26px; font-weight: 700; color: #fff; }
  .tip span { font-size: 18px; color: #8d97b3; }
  .tip::after {
    content: ""; position: absolute; left: 50%; bottom: -7px; width: 12px; height: 12px;
    background: #0a0e1a; border-right: 1px solid #1c2440; border-bottom: 1px solid #1c2440;
    transform: translateX(-50%) rotate(45deg);
  }

  /* kit tierlist columns */
  .columns { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; align-items: start; min-height: 400px; }
  .col { display: flex; flex-direction: column; container-type: inline-size; }
  .col-head {
    display: flex; align-items: center; justify-content: center; gap: 3.6cqw;
    height: 22.2cqw; border-radius: 6cqw 6cqw 0 0; margin-bottom: 1cqw;
    font-size: 8.9cqw; font-weight: 700;
  }
  .col-head .trophy { font-size: 10cqw; }
  .prow + .prow { margin-top: 0.7cqw; }
  .col-head.t1 { background: #4a3813; color: #f5b942; }
  .col-head.t2 { background: #2b313e; color: #aeb6c8; }
  .col-head.t2 .trophy { filter: grayscale(1) brightness(1.25); }
  .col-head.t3 { background: #3a2314; color: #e08a3c; }
  .col-head.t3 .trophy { filter: hue-rotate(-12deg) saturate(.85) brightness(.9); }
  .col-head.t4, .col-head.t5 { background: #0f1526; color: #aeb6c8; }

  .prow {
    position: relative; display: flex; align-items: center; gap: 3.4cqw;
    height: max(36px, 14.4cqw); padding: 0 3.4cqw 0 3.6cqw;
    background: #131b2c; border-left: 4px solid transparent;
    font-size: max(13px, 6.3cqw); font-weight: 500; color: #e8ecf5;
  }
  .prow svg { width: max(16px, 5.7cqw); height: max(16px, 5.7cqw); flex: 0 0 auto; }
  .prow.ht { background: #27314a; }
  .prow.mt { background: #1d2740; }
  .prow.lt { background: #131b2c; }
  .prow:hover, .prow.ht:hover, .prow.mt:hover, .prow.lt:hover { background: #33405f; }
  .prow.ret { background: #231a3d; color: #c4b0f5; }
  .prow.ret:hover { background: #2f2352; }
  .prow.ret .phead { opacity: .85; }
  .phead {
    width: max(28px, 11.3cqw); height: max(28px, 11.3cqw); border-radius: 50%; flex: 0 0 auto;
    object-fit: cover; object-position: center top; background: rgba(255,255,255,.07);
  }
  .pname { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pregion {
    display: grid; opacity: 0; transition: opacity .18s ease; position: absolute; left: -4px; top: 0; bottom: 0; width: 9.6cqw;
    place-items: center; font-size: max(11px, 3.8cqw); font-weight: 800;
  }
  .prow:hover .pregion { opacity: 1; }
  .prow:hover .phead { margin-left: 8.4cqw; }

  .row, .prow { cursor: pointer; }

  /* player profile popup */
  .overlay {
    position: fixed; inset: 0; z-index: 200; background: rgba(3,6,14,.7);
    display: grid; place-items: center; padding: 16px; overflow-y: auto;
  }
  .modal {
    position: relative; width: min(600px, 100%); max-height: 94vh; overflow-y: auto;
    background: #0f1523; border: 1px solid #1a2238; border-radius: 22px;
    padding: 34px 24px 26px; text-align: center;
  }
  .close {
    position: absolute; top: 18px; right: 18px; width: 40px; height: 40px; border-radius: 50%;
    background: #1b2438; color: #aab3cc; border: none; font-size: 18px; cursor: pointer;
  }
  .close:hover { background: #26324d; color: #fff; }
  .avatar {
    width: 150px; height: 150px; border-radius: 50%; margin: 0 auto 14px;
    background: #1b2740; border: 2px solid #26324d; overflow: hidden;
  }
  .avatar img { width: 100%; height: 100%; object-fit: cover; object-position: center top; }
  .modal h2 { font-size: 36px; font-weight: 700; color: #c5d3ee; margin-bottom: 14px; }
  .title-pill {
    display: inline-flex; align-items: center; gap: 8px; padding: 9px 20px;
    border-radius: 999px; font-size: 20px; font-weight: 600;
  }
  .region-name { margin: 18px 0 14px; font-size: 22px; font-weight: 700; color: #55607d; }
  .namemc {
    display: inline-flex; align-items: center; gap: 10px; background: #161d33; color: #aab3cc;
    border-radius: 12px; padding: 8px 16px; font-size: 16px; text-decoration: none; margin-bottom: 26px;
  }
  .namemc:hover { background: #1d2740; color: #fff; }
  .namemc-logo {
    display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 7px;
    background: #000; color: #fff; font-weight: 900; font-size: 20px;
  }
  .m-label { text-align: left; font-size: 24px; font-weight: 500; color: #8d97b3; margin: 4px 0 10px; }
  .pos-box {
    display: flex; align-items: center; height: 70px; overflow: hidden;
    background: #131b2e; border: 2px solid #1f2842; border-radius: 14px; margin-bottom: 26px;
  }
  .pos-rank {
    width: 120px; height: 100%; display: grid; place-items: center; flex: 0 0 auto;
    background: #1a2438; clip-path: polygon(0 0, 100% 0, 82% 100%, 0 100%);
    font-size: 40px; font-weight: 800; font-style: italic; color: #fff;
    padding-right: 14px; cursor: help; transition: background-color .2s ease;
  }
  .pos-rank:hover { background: #26324d; }
  .pos-rank.long { font-size: 32px; }
  .pos-text { flex: 1; text-align: left; padding-left: 10px; font-size: 26px; display: flex; align-items: center; gap: 10px; }
  .pos-text b { font-weight: 800; letter-spacing: .3px; }
  .pos-text em { font-style: normal; color: #7f8aa8; font-size: 22px; }
  .tiers-box {
    background: #131b2e; border: 2px solid #1f2842; border-radius: 14px;
    padding: 14px 10px; text-align: left;
  }
  .tiers-box { overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; scrollbar-color: #2a3556 transparent; }
  .tiers-box .tiers { flex-wrap: nowrap; justify-content: center; gap: 8px; width: max-content; min-width: 100%; padding-bottom: 6px; }
  .tiers-box::-webkit-scrollbar { height: 8px; }
  .tiers-box::-webkit-scrollbar-track { background: transparent; margin: 0 10px; }
  .tiers-box::-webkit-scrollbar-thumb { background: #26324d; border-radius: 999px; }
  .tiers-box::-webkit-scrollbar-thumb:hover { background: #3a4a75; }

  /* page buttons under the overall list */
  .pager { display: flex; justify-content: center; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 26px; }
  .pg {
    min-width: 44px; height: 44px; padding: 0 14px; border-radius: 10px;
    background: #0f1526; border: 1px solid #1a2238; color: #aab3cc;
    font-size: 17px; font-weight: 700; cursor: pointer;
  }
  .pg:hover:not(:disabled) { background: #1b2438; color: #fff; }
  .pg.active { background: #1d2740; border-color: #3a4a75; color: #fff; }
  .pg:disabled { opacity: .35; cursor: default; }
  .pg-dots { color: #55607d; padding: 0 4px; font-size: 18px; }

  .none { text-align: center; color: #55607d; padding: 40px 0; font-size: 18px; }

  /* global tab */
  .ghead, .grow { grid-template-columns: 230px minmax(180px, 1fr) 90px repeat(2, 260px); min-width: 1100px; }
  .gcell { display: flex; flex-direction: column; align-items: center; gap: 6px; }
  .gbar { width: 140px; height: 8px; border-radius: 999px; background: #1a2238; overflow: hidden; }
  .gfill { height: 100%; border-radius: 999px; }
  .gnext { font-size: 14px; font-weight: 600; color: #7f8aa8; }
  .gavg { font-size: 13px; color: #55607d; }

  /* home page */
  .hero {
    display: grid; grid-template-columns: 1fr 1fr;
    background: linear-gradient(135deg, #171d2c 0%, #0e1322 60%);
    border: 1px solid #1a2136; border-radius: 22px; overflow: hidden; margin-bottom: 44px;
  }
  .hero-left { padding: 56px 44px 48px; border-right: 1px solid #1a2136; }
  .hero-logo {
    font-family: "Silkscreen", "Arial Black", sans-serif; font-size: 64px; font-weight: 700;
    letter-spacing: 2px; line-height: 1; margin-bottom: 34px;
    background: linear-gradient(90deg, #6ea43a 0%, #c9a227 35%, #f5c242 60%, #e8851f 100%);
    -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
    filter: drop-shadow(3px 3px 0 #3a2208);
  }
  .hero-left h1 { font-size: 36px; font-weight: 700; letter-spacing: -.8px; margin-bottom: 16px; }
  .hero-left p { font-size: 18px; line-height: 1.65; color: #8d97b3; max-width: 560px; margin-bottom: 30px; }
  .hero-btns { display: flex; gap: 12px; flex-wrap: wrap; }
  .btn-primary, .btn-secondary {
    border: none; border-radius: 10px; padding: 15px 20px; font-size: 16px; font-weight: 600; cursor: pointer;
  }
  .btn-primary { background: #eef1f8; color: #0b0f1a; }
  .btn-primary:hover { background: #fff; }
  .btn-secondary { background: #161d33; color: #e8ecf5; }
  .btn-secondary:hover { background: #1d2740; }

  .hero-right {
    padding: 34px 40px 30px; display: flex; flex-direction: column; gap: 14px;
    background: linear-gradient(160deg, transparent 55%, rgba(40,70,140,.18) 100%);
  }
  .hr-head { display: flex; justify-content: space-between; align-items: center; font-size: 15px; font-weight: 700; color: #aab3cc; margin-bottom: 2px; }
  .hr-head a { color: #8d97b3; font-weight: 600; cursor: pointer; }
  .hr-head a:hover { color: #fff; }
  .hp {
    background: rgba(255,255,255,.025); border: 1px solid #1a2236; border-radius: 14px; overflow: hidden;
    padding-bottom: 12px; cursor: pointer;
  }
  .hp:hover { border-color: #26324d; }
  .hp-top { display: flex; align-items: center; gap: 14px; padding-right: 18px; }
  .hp-banner {
    position: relative; flex: 0 0 auto; width: 170px; height: 70px; overflow: hidden;
    clip-path: polygon(0 0, 100% 0, 90% 100%, 0 100%);
  }
  .hp-num {
    position: absolute; left: 12px; top: 50%; transform: translateY(-50%);
    font-size: 34px; font-weight: 800; font-style: italic; color: #fff;
    filter: drop-shadow(0 2px 2px rgba(0,0,0,.5));
  }
  .hp-skin { position: absolute; right: 22px; top: 2px; height: 78px; width: auto; }
  .hp-who { flex: 1; min-width: 0; }
  .hp-who h3 { font-size: 26px; font-weight: 600; line-height: 1.1; }
  .hp-who p { margin-top: 4px; font-size: 16px; color: #c3cbe0; display: flex; align-items: center; gap: 6px; }
  .hp-title { font-weight: 500; }
  .hp-region { width: 46px; height: 38px; font-size: 18px; border-radius: 9px; }
  .hp-tiers { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 18px 0 18px; }
  .mini { display: flex; flex-direction: column; align-items: center; gap: 3px; width: 40px; }
  .mini-icon {
    width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center;
    background: #0a0e1a; border: 2px solid transparent;
  }
  .mini-icon.retired { background: #090d19; border-color: #1a2238; }
  .mini-pill {
    min-width: 36px; text-align: center; border-radius: 999px; padding: 1px 6px;
    font-size: 12px; font-weight: 700; background: rgba(255,255,255,.06);
  }
  .hero-foot {
    grid-column: 1 / -1; display: flex; align-items: center; gap: 16px;
    padding: 18px 30px; border-top: 1px solid #1a2136; background: rgba(10,14,26,.5);
  }
  .hero-foot .server-ip {
    display: inline-flex; align-items: center; gap: 14px; margin-top: 2px;
    padding: 10px 16px; border-radius: 10px; font-size: 20px; font-weight: 700;
  }
  .hero-foot .server-ip span { font-size: 16px; color: #8d97b3; }
  .foot-stat { display: flex; flex-direction: column; gap: 2px; margin-left: 22px; font-size: 14px; color: #8d97b3; }
  .foot-stat b { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 700; color: #e8ecf5; }
  .foot-stat .dot { width: 9px; height: 9px; border-radius: 50%; background: #22c55e; }
  .foot-link { margin-left: auto; font-size: 15px; font-weight: 600; color: #8d97b3; cursor: pointer; }
  .foot-link:hover { color: #fff; }
  .ip-btn { border: none; color: #e8ecf5; cursor: pointer; font-family: inherit; }
  .ip-btn:hover { background: #1d2740; }

  .gm-title { font-size: 30px; font-weight: 700; margin-bottom: 18px; }
  .gm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px; }
  .gm-card {
    display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 22px 12px;
    background: #0f1526; border: 1px solid #161d33; border-radius: 16px; color: #e8ecf5;
    font-size: 18px; font-weight: 700; cursor: pointer;
  }
  .gm-card:hover { background: #151d34; border-color: #26324d; }
  .gm-icon { height: 48px; display: grid; place-items: center; }

  /* SubTiers list (Rankings > Sub Tiers) */
  .panel.subpanel { background: #1f1f1f; border-color: #2a2a2a; padding: 0; overflow: hidden; }
  .subwrap {
    overflow-x: auto;
    font-family: "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif;
  }
  .slist { display: flex; flex-direction: column; min-width: 1400px; }
  .srow {
    display: grid; grid-template-columns: 260px minmax(300px, 1fr) 100px 110px auto;
    align-items: center; gap: 14px; min-height: 172px; padding-right: 16px;
    background: #272727; border-top: 1px solid #1b1b1b; cursor: pointer;
    animation: fadeUp .35s ease backwards;
  }
  .srow:first-child { border-top: none; }
  .srow:hover { background: #2d2d2d; }
  .srank { position: relative; align-self: stretch; background: #3b3b3b; overflow: hidden; }
  .srank-num {
    position: absolute; left: 14px; top: 50%; transform: translateY(-50%);
    font-size: 64px; font-weight: 700; line-height: 1; color: #fff;
  }
  .srank-skin { position: absolute; right: 6px; bottom: 0; height: 122px; width: auto; }
  .srank-num.long { font-size: 46px; }
  .swho { min-width: 0; padding-left: 8px; }
  .swho h3 {
    font-size: 42px; font-weight: 700; line-height: 1.1; letter-spacing: -.5px; color: #555;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .swho p { margin-top: 6px; font-size: 22px; font-weight: 500; color: #5a5a5a; }
  .srow.top .swho p { color: #fff; }
  .sbox {
    display: grid; place-items: center; height: 90px; border-radius: 12px;
    background: #323232; font-size: 36px; font-weight: 700; letter-spacing: -.5px;
  }
  .sbox.spts { color: #fff; }
  .stiers { display: grid; gap: 12px 8px; justify-content: center; }
  .stier {
    display: flex; align-items: center; width: 176px; height: 72px; padding: 0;
    background: #2f2f2f; border-radius: 999px; overflow: hidden;
  }
  .stier-icon {
    width: 66px; height: 72px; flex: 0 0 auto; display: grid; place-items: center;
  }
  .stier-pill {
    position: relative; z-index: 1; flex: 1; height: 100%; display: grid; place-items: center;
    border-radius: 0 999px 999px 0;
    font-family: "Arial Paneuropean", Arial, "Helvetica Neue", Helvetica, sans-serif;
    font-size: 38px; font-weight: 700; letter-spacing: 0; color: #6b6b6b;
  }
  .stier.empty { opacity: .45; }

  /* Rankings > Both: all capsules fit without a scroll bar */
  .slist.both .srow {
    grid-template-columns: 210px minmax(140px, 0.5fr) 80px 90px minmax(0, 1.9fr);
    gap: 14px; min-height: 140px;
  }
  .slist.both .stiers { grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 10px 8px; }
  .slist.both .stier { width: 100%; height: 56px; }
  .slist.both .stier-icon { width: 44px; height: 56px; }
  .slist.both .stier-icon img { width: 32px; height: 32px; }
  .slist.both .stier-pill { font-size: 20px; }
  .slist.both .srank-num { font-size: 52px; left: 12px; }
  .slist.both .srank-skin { height: 100px; right: 4px; }
  .slist.both .srank-num.long { font-size: 38px; }
  .slist.both .swho h3 { font-size: 34px; }
  .slist.both .swho p { font-size: 18px; }
  .slist.both .sbox { height: 72px; font-size: 28px; }

  /* kit tierlist (Main / Sub Tiers > a kit tab) */
  .kscroll { overflow-x: auto; }
  .kwrap {
    min-width: 1100px;
    font-family: "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif;
  }
  .khead {
    display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px;
    height: 88px; align-items: center; background: #2d2d2d;
  }
  .kh {
    display: flex; align-items: center; justify-content: center; gap: 10px;
    font-size: 38px; font-weight: 800; letter-spacing: 1px; line-height: 1;
  }
  .kcols {
    display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px;
    background: #363636; min-height: 560px; margin-top: 14px;
  }
  .kcol { background: #262626; min-width: 0; }
  .krow {
    display: flex; align-items: center; gap: 10px; height: 49px; padding-right: 12px;
    color: #111; cursor: pointer; border-bottom: 1px solid rgba(0,0,0,.3);
    animation: fadeIn .3s ease backwards; transition: filter .15s ease;
  }
  .krow:hover { filter: brightness(1.08); }
  .krow.ret { background: #3b3156; color: #e1d6ff; }
  .kstripe { align-self: stretch; width: 12px; flex: 0 0 auto; }
  .kface {
    width: 38px; height: 38px; border-radius: 6px; overflow: hidden; flex: 0 0 auto;
    background: rgba(0,0,0,.25); display: grid; place-items: center;
  }
  .kface-img { width: 30px; height: 30px; display: block; image-rendering: pixelated; }
  .kname {
    min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    font-size: 32px; font-weight: 400; line-height: 1;
  }

  /* SubTiers tooltip (peak tier) */
  .tip.subtip {
    background: #8b8b8b; border: none; border-radius: 12px; padding: 10px 22px; gap: 2px;
    font-family: "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif;
  }
  .tip.subtip strong, .tip.subtip span { font-size: 20px; font-weight: 700; color: #fff; }
  .tip.subtip::after { background: #8b8b8b; border: none; }

  /* SubTiers player profile */
  .smodal {
    position: relative; width: min(700px, 100%); max-height: 96vh; overflow-y: auto; text-align: left;
    background: #2e2e2e; border-radius: 30px; padding-bottom: 30px;
    font-family: "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif;
    animation: modalIn .28s cubic-bezier(.2,.8,.2,1);
  }
  .smodal-top { position: relative; height: 130px; background: #575757; border-radius: 30px 30px 0 0; }
  .smodal-avatar {
    position: absolute; left: 24px; top: 24px; width: 190px; height: 190px; border-radius: 50%;
    background: #2c2c2c; overflow: hidden; z-index: 1;
  }
  .smodal-avatar img { width: 100%; height: 100%; object-fit: cover; object-position: center top; }
  .smodal-btns { position: absolute; right: 22px; top: 22px; display: flex; gap: 10px; z-index: 2; }
  .smodal-btn {
    width: 52px; height: 52px; border-radius: 50%; border: none; display: grid; place-items: center;
    background: #6e6e6e; color: #d6d6d6; cursor: pointer; transition: background-color .2s ease, color .2s ease;
  }
  .smodal-btn:hover { background: #808080; color: #fff; }
  .smodal-card { margin: 135px 34px 0; padding: 24px 24px 20px; background: #262626; border-radius: 24px; }
  .smodal-card h2 { font-size: 32px; font-weight: 700; color: #fff; line-height: 1.1; }
  .smodal-line { height: 2px; background: #3d3d3d; margin: 14px 0 22px; }
  .smodal-title { font-size: 28px; color: #fff; margin-bottom: 18px; }
  .smodal-rank { font-size: 28px; color: #f0a53a; margin-bottom: 6px; }
  .smodal-rank em { font-style: normal; color: #bdbdbd; }
  .smodal-region { font-size: 26px; color: #6f6f6f; margin-bottom: 14px; }
  .smodal-tiers { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .smodal-tiers .stier { width: 100%; }
  .smodal.wide { width: min(760px, 100%); }
  .smodal-hint { margin-top: 16px; text-align: center; font-style: italic; font-size: 24px; color: #6b6b6b; }
  @media (max-width: 640px) {
    .smodal-card { margin: 135px 14px 0; padding: 18px 14px; }
    .smodal-tiers { grid-template-columns: repeat(2, 1fr) !important; }
  }

  /* ---------- animations & transitions ---------- */
  html { scroll-behavior: smooth; }
  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
  @keyframes fadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
  @keyframes popIn {
    from { opacity: 0; transform: translate(-50%, -6px) scale(.98); }
    to { opacity: 1; transform: translate(-50%, 0) scale(1); }
  }
  @keyframes modalIn {
    from { opacity: 0; transform: translateY(14px) scale(.97); }
    to { opacity: 1; transform: none; }
  }
  @keyframes barIn { from { transform: scaleX(0); } to { transform: scaleX(1); } }

  /* smooth hover / press feedback everywhere */
  .links a, .menu-item, .tab, .tab-icon, .seg-btn, .info-btn, .retired-btn, .retired-dot, .pg,
  .close, .namemc, .btn-primary, .btn-secondary, .ip-btn, .search, .foot-link, .hr-head a,
  .row, .prow, .hp, .gm-card, .tier-icon, .mini-icon {
    transition: background-color .2s ease, color .2s ease, border-color .2s ease,
      box-shadow .2s ease, transform .2s ease, opacity .2s ease;
  }
  .phead { transition: margin-left .18s ease; }
  .row:hover { background: #121a30; border-color: #1f2a45; }
  .page:not(.clk) .tier:hover .tier-icon { transform: scale(1.1); }
  .btn-primary:hover, .btn-secondary:hover { transform: translateY(-1px); }
  .btn-primary:active, .btn-secondary:active, .pg:active:not(:disabled), .seg-btn:active { transform: scale(.97); }
  .search:focus-within { background: #1a2238; box-shadow: 0 0 0 1px #2a3556; }
  .hp:hover { transform: translateY(-2px); }
  .gm-card:hover { transform: translateY(-3px); }

  /* page / list entrances (backwards fill so hover transforms still work afterwards) */
  .tabs { animation: fadeIn .3s ease; }
  .list .row { animation: fadeUp .35s ease backwards; }
  .list .row:nth-child(2) { animation-delay: 35ms; }
  .list .row:nth-child(3) { animation-delay: 70ms; }
  .list .row:nth-child(4) { animation-delay: 105ms; }
  .list .row:nth-child(5) { animation-delay: 140ms; }
  .list .row:nth-child(6) { animation-delay: 175ms; }
  .list .row:nth-child(7) { animation-delay: 210ms; }
  .list .row:nth-child(8) { animation-delay: 245ms; }
  .list .row:nth-child(9) { animation-delay: 280ms; }
  .list .row:nth-child(10) { animation-delay: 315ms; }
  .list .row:nth-child(11) { animation-delay: 350ms; }
  .list .row:nth-child(12) { animation-delay: 385ms; }
  .col-head { animation: fadeUp .35s ease backwards; }
  .col .prow { animation: fadeIn .3s ease backwards; }
  .col .prow:nth-child(2) { animation-delay: 30ms; }
  .col .prow:nth-child(3) { animation-delay: 60ms; }
  .col .prow:nth-child(4) { animation-delay: 90ms; }
  .col .prow:nth-child(5) { animation-delay: 120ms; }
  .col .prow:nth-child(6) { animation-delay: 150ms; }
  .col .prow:nth-child(7) { animation-delay: 180ms; }
  .col .prow:nth-child(8) { animation-delay: 210ms; }
  .col .prow:nth-child(9) { animation-delay: 240ms; }
  .col .prow:nth-child(10) { animation-delay: 270ms; }
  .col .prow:nth-child(11) { animation-delay: 300ms; }
  .col .prow:nth-child(12) { animation-delay: 330ms; }
  .col .prow:nth-child(13) { animation-delay: 360ms; }
  .gfill { transform-origin: left; animation: barIn .7s cubic-bezier(.2,.8,.2,1) backwards; transition: width .5s ease; }

  /* home page entrances */
  .hero { animation: fadeUp .5s ease backwards; }
  .hero-left > * { animation: fadeUp .5s ease backwards; }
  .hero-left > *:nth-child(2) { animation-delay: .06s; }
  .hero-left > *:nth-child(3) { animation-delay: .12s; }
  .hero-left > *:nth-child(4) { animation-delay: .18s; }
  .hero-right > * { animation: fadeUp .5s ease backwards; }
  .hero-right > *:nth-child(1) { animation-delay: .1s; }
  .hero-right > *:nth-child(2) { animation-delay: .18s; }
  .hero-right > *:nth-child(3) { animation-delay: .26s; }
  .hero-right > *:nth-child(4) { animation-delay: .34s; }
  .hero-foot { animation: fadeIn .6s .3s ease backwards; }
  .gm-title { animation: fadeUp .5s .2s ease backwards; }
  .gm-card { animation: fadeUp .4s ease backwards; }
  .gm-card:nth-child(1) { animation-delay: 250ms; }
  .gm-card:nth-child(2) { animation-delay: 280ms; }
  .gm-card:nth-child(3) { animation-delay: 310ms; }
  .gm-card:nth-child(4) { animation-delay: 340ms; }
  .gm-card:nth-child(5) { animation-delay: 370ms; }
  .gm-card:nth-child(6) { animation-delay: 400ms; }
  .gm-card:nth-child(7) { animation-delay: 430ms; }
  .gm-card:nth-child(8) { animation-delay: 460ms; }
  .gm-card:nth-child(9) { animation-delay: 490ms; }
  .gm-card:nth-child(10) { animation-delay: 520ms; }
  .gm-card:nth-child(11) { animation-delay: 550ms; }
  .gm-card:nth-child(12) { animation-delay: 580ms; }
  .gm-card:nth-child(13) { animation-delay: 610ms; }
  .gm-card:nth-child(14) { animation-delay: 640ms; }
  .gm-card:nth-child(15) { animation-delay: 670ms; }
  .gm-card:nth-child(16) { animation-delay: 700ms; }
  .gm-card:nth-child(17) { animation-delay: 730ms; }
  .gm-card:nth-child(18) { animation-delay: 760ms; }
  .gm-card:nth-child(19) { animation-delay: 790ms; }
  .gm-card:nth-child(20) { animation-delay: 820ms; }
  .gm-card:nth-child(21) { animation-delay: 850ms; }

  /* popups */
  .menu-pop { animation: popIn .16s ease-out; transform-origin: top center; }
  .overlay { animation: fadeIn .2s ease; }
  .modal { animation: modalIn .28s cubic-bezier(.2,.8,.2,1); }
  .tip { animation: fadeIn .12s ease; }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
  }

  /* Rankings > Classic Design: the original rows, sized from a 1911px-wide reference (banner 320, name 46, title 30,
     region box 80, tier icon 64 with 84px between tiers); everything scales down with the window */
  @media (min-width: 1101px) {
    .cl {
      overflow-x: visible;
      --cl-rank: clamp(200px, 16.7vw, 320px);
      --cl-name-fs: clamp(24px, 2.4vw, 46px);
      --cl-title-fs: clamp(15px, 1.57vw, 30px);
    }
    .cl .head, .cl .row {
      grid-template-columns: var(--cl-rank) calc(var(--cl-title-fs) * 19.5) clamp(100px, 7.5vw, 143px) clamp(100px, 7.5vw, 143px) minmax(0, 1fr);
      min-width: 0;
    }
    .cl .head { padding: 0; }
    .cl .head .c-rank { padding-left: 24px; }
    .cl .list { gap: 18px; }
    .cl .row { padding: 0; min-height: calc(var(--cl-rank) * .495); border-radius: 18px; overflow: hidden; }
    .cl .rank {
      width: var(--cl-rank); height: calc(var(--cl-rank) * .35); margin: calc(var(--cl-rank) * .027) 0 0;
      align-self: center; border-radius: 0; clip-path: polygon(0 0, 100% 0, 84% 100%, 0 100%);
    }
    .cl .rank-num {
      left: calc(var(--cl-rank) * .08); font-size: calc(var(--cl-rank) * .233);
      font-weight: 900; letter-spacing: -.01em;
      filter: drop-shadow(calc(var(--cl-rank) * .009) calc(var(--cl-rank) * .011) calc(var(--cl-rank) * .006) rgba(0,0,0,.6));
    }
    .cl .rank-num.long { font-size: calc(var(--cl-rank) * .17); }
    .cl .rank-skin { right: 12.5%; top: 0; height: calc(var(--cl-rank) * .35); }
    .cl .who { padding-left: 14px; min-width: 0; }
    .cl .who h3 {
      font-size: var(--cl-name-fs); font-weight: 700; max-width: 100%;
      overflow: visible; white-space: nowrap;
    }
    .cl .who p { display: block; font-size: var(--cl-title-fs); font-weight: 400; line-height: 1.25; margin-top: 6px; }
    .cl .who p svg { display: inline-block; vertical-align: middle; width: 1.27em; height: 1.27em; margin-right: 8px; }
    .cl .who p .pts { display: inline-block; white-space: nowrap; }
    .cl .region-cell {
      align-self: stretch; align-items: center; background: #0c111f;
      border-left: 1px solid #161d33; border-right: 1px solid #161d33;
    }
    .cl .region {
      width: clamp(56px, 4.2vw, 80px); height: clamp(56px, 4.2vw, 80px);
      font-size: clamp(28px, 2.1vw, 40px); border-radius: 14px;
    }
    /* all tiers of a player in ONE line (a single row of columns, as many as there are modes);
       the gap between two tiers is 0.31x the icon size, like the reference screenshot */
    .cl .tiers {
      display: grid; grid-template-columns: repeat(var(--tcols-narrow, 8), minmax(0, 84px));
      grid-auto-flow: column;
      gap: 0; justify-content: center; justify-items: center; align-items: center; padding: 14px 8px;
    }
    .cl .tier { width: 100%; flex: none; }
  }
  /* Classic Design: page layout like mctiers.net (big navbar, fixed-size tabs, Information + server IP inside the panel) */
  .clk .nav { padding: 18px 28px; }
  .clk .links { font-size: 20px; gap: 34px; }
  .clk .toolbar .info-btn, .clk .toolbar .server { display: none; }
  .clk .tabs { gap: 6px; }
  .clk .tab {
    flex: 0 0 auto; min-width: 128px; padding: 14px 20px 10px; gap: 6px;
    border-radius: 18px 18px 0 0; font-size: 18px;
  }
  .clk .tab-icon { height: 38px; }
  .cl-top { display: flex; justify-content: flex-end; align-items: center; gap: 22px; margin-bottom: 18px; }
  .cl-top .info-btn { padding: 12px 20px; }
  /* Classic tier look, measured from the reference screenshot (D = icon diameter):
     ring .0625D, pill 1.125D wide x .65D tall, pill corner .28D, text .45D / weight 700, 1.31D between two tiers.
     All sizes follow the slot width, so everything scales together. */
  .clk .tier { container-type: inline-size; gap: 0; }
  /* Classic Design: the page stretches across the whole window (width 100% also stops it from shrinking to its content inside a flex body) */
  .page.clk { width: 100%; max-width: 1900px; align-self: center; margin: 0 auto; padding-left: 24px; padding-right: 24px; }
  .clk .tiers-box .tier { width: 58px; flex: 0 0 58px; }
  .clk .tiers-box .tiers { gap: 0; }
  .clk .tier-icon {
    width: 76.2cqw; height: 76.2cqw;
    border-width: max(2px, 4.76cqw); /* .0625 x the circle diameter (76.2cqw) */
  }
  .clk .tier-icon img { width: 72%; height: 72%; }
  .clk .tier-pill {
    /* shape measured from the reference (D = icon diameter = 76.2cqw): pill 1.125D wide x .65D tall,
       fully round ends (half-circle on each side), it touches the bottom of the ring */
    width: 85.7cqw; min-width: 0; height: 49.5cqw;
    margin-top: -1cqw; padding: 0;
    display: grid; place-items: center;
    border-radius: 999px; /* fully round ends */
    font-size: 34.3cqw; line-height: 1; font-weight: 700 !important;
  }
  .clk .tier-pill.ret-ht1 { font-weight: 900 !important; } /* retired HT1: thicker text */

  /* Classic Design: "REPRESENTANT" column = the player's country flag in a dark box, same style and size as the REGION box.
     It is only drawn when the API sends player.country (otherwise the dark box stays empty). */
  .head .c-rep { text-align: center; font-size: .8em; white-space: nowrap; letter-spacing: 0; }
  .rep-cell { display: flex; justify-content: center; align-items: center; }
  .rep-flag {
    width: clamp(56px, 4.2vw, 80px); height: auto; aspect-ratio: 3 / 2; object-fit: cover;
    border-radius: 5px; background: #1b2438;
    box-shadow: 0 0 0 1px rgba(255,255,255,.14), 0 3px 8px rgba(0,0,0,.4);
  }
  @media (min-width: 1101px) {
    .cl .rep-cell { align-self: stretch; background: #0c111f; border-left: 1px solid #161d33; }
    .clk .cl .rep-flag { width: calc(var(--u) * 3.15); border-radius: calc(var(--u) * .3); } /* as wide as the region box (60px) */
  }

  /* responsive */
  @media (max-width: 1100px) {
    .hero { grid-template-columns: 1fr; }
    .hero-left { border-right: none; border-bottom: 1px solid #1a2136; padding: 36px 24px; }
    .hero-right { padding: 24px 18px; }
    .hero-logo { font-size: 44px; }
    .head { display: none; }
    .row { grid-template-columns: 1fr; gap: 14px; min-width: 0; }
    .rank { width: 100%; clip-path: none; margin: -14px -18px 0; width: calc(100% + 36px); height: 72px; min-height: 72px; }
    .rank-skin { right: 20px; height: 100px; }
    .who { padding-left: 0; }
    .region-cell { justify-content: flex-start; }
    .tiers { flex-wrap: wrap; justify-content: flex-start; }
    .tier { flex: 0 0 50px; }
    .nav { flex-wrap: wrap; }
    .links > a { display: none; } /* keep only the Rankings dropdown on small screens */
  }

  /* Classic Design: country filter dropdown (in the toolbar) */
  .cfilter { position: relative; }
  .retired-btn.country-btn.on { background: #14233f; color: #8fb8ff; border-color: #4a86ee; }
  .cf-flag {
    width: 24px; height: 16px; object-fit: cover; border-radius: 3px; flex: 0 0 auto;
    box-shadow: 0 0 0 1px rgba(255,255,255,.14);
  }
  .cf-pop {
    position: absolute; top: calc(100% + 8px); right: 0; min-width: 270px; max-height: 380px; overflow-y: auto;
    z-index: 260; display: flex; flex-direction: column; gap: 2px; padding: 8px;
    background: #0e1322; border: 1px solid #1a2136; border-radius: 14px;
    box-shadow: 0 10px 30px rgba(0,0,0,.5);
    scrollbar-width: thin; scrollbar-color: #2a3556 transparent;
  }
  .cf-item {
    display: flex; align-items: center; gap: 10px; background: none; border: none; color: #c3cbe0;
    text-align: left; padding: 10px 12px; border-radius: 10px; font-size: 16px; font-weight: 600; cursor: pointer;
  }
  .cf-item:hover { background: #161d33; color: #fff; }
  .cf-item.active { background: #1d2740; color: #fff; }
  .cf-name { flex: 1; }
  .cf-count { color: #55607d; font-size: 14px; font-weight: 700; }
  .cf-empty { padding: 10px 12px; color: #55607d; font-size: 14px; }

  /* Classic Design: mctiers-sized tiers, all on one row */
  @media (min-width: 1101px) {
    /* every size below is a multiple of --u (1% of the window width, capped at 19.05px = a 1905px window),
       measured from the reference screenshot, so the whole row scales together */
    .clk .cl {
      --u: min(1vw, 19.05px);
      --cl-rank: calc(var(--u) * 12.65);      /* banner width 241px */
      --cl-name-fs: calc(var(--u) * 1.9);     /* player name 36px */
      --cl-title-fs: calc(var(--u) * 1.15);   /* title line 22px */
    }
    .clk .cl .head, .clk .cl .row {
      grid-template-columns:
        var(--cl-rank)
        minmax(0, 1fr)
        calc(var(--u) * 5.7)                                          /* representant (flag) cell 108px */
        calc(var(--u) * 5.7)                                          /* region cell 108px */
        calc(var(--u) * 3.3 * var(--tcols, 15) + var(--u) * 1.4);     /* 63px per tier slot + padding */
    }
    .clk .cl .region {
      width: calc(var(--u) * 3.15); height: calc(var(--u) * 3.15);    /* 60px */
      font-size: calc(var(--u) * 1.6); border-radius: calc(var(--u) * .7);
    }
    .clk .cl .tiers {
      grid-template-columns: repeat(var(--tcols-narrow, 8), minmax(0, calc(var(--u) * 3.3)));
      padding: calc(var(--u) * .7);
    }
    .clk .cl .tier { max-width: calc(var(--u) * 3.3); }
  }
`;
