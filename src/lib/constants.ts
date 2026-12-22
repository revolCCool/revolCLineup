export type CS2MapId =
  | "mirage"
  | "inferno"
  | "dust2"
  | "ancient"
  | "anubis"
  | "nuke"
  | "train"
  | "vertigo"
  | "overpass"
  | "cache";

export interface CS2MapInfo {
  id: CS2MapId;
  label: string;
  shortCode: string;
  accent: string;
}

export const CS2_MAPS: CS2MapInfo[] = [
  { id: "mirage", label: "Mirage", shortCode: "MRG", accent: "#f59e0b" },
  { id: "inferno", label: "Inferno", shortCode: "INF", accent: "#fb923c" },
  { id: "dust2", label: "Dust2", shortCode: "D2", accent: "#eab308" },
  { id: "ancient", label: "Ancient", shortCode: "ANC", accent: "#34d399" },
  { id: "anubis", label: "Anubis", shortCode: "ANB", accent: "#38bdf8" },
  { id: "nuke", label: "Nuke", shortCode: "NKE", accent: "#60a5fa" },
  { id: "train", label: "Train", shortCode: "TRN", accent: "#a78bfa" },
  { id: "vertigo", label: "Vertigo", shortCode: "VRT", accent: "#f472b6" },
  { id: "overpass", label: "Overpass", shortCode: "OVP", accent: "#2dd4bf" },
  { id: "cache", label: "Cache", shortCode: "CCH", accent: "#84cc16" },
];

export const MAP_BY_ID: Record<string, CS2MapInfo> = Object.fromEntries(
  CS2_MAPS.map((m) => [m.id, m])
);

export type GrenadeTypeId = "smoke" | "flash" | "molotov" | "he";

export interface GrenadeInfo {
  id: GrenadeTypeId;
  label: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  description: string;
}

export const GRENADE_TYPES: GrenadeInfo[] = [
  {
    id: "smoke",
    label: "Smoke",
    color: "#94a3b8",
    bgClass: "bg-slate-400/15",
    textClass: "text-slate-200",
    borderClass: "border-slate-400/35",
    description: "Vision denial & site executes",
  },
  {
    id: "flash",
    label: "Flash",
    color: "#fef08a",
    bgClass: "bg-yellow-300/15",
    textClass: "text-yellow-200",
    borderClass: "border-yellow-300/35",
    description: "Pop flashes & entry blinding",
  },
  {
    id: "molotov",
    label: "Molotov",
    color: "#f97316",
    bgClass: "bg-orange-500/15",
    textClass: "text-orange-300",
    borderClass: "border-orange-500/35",
    description: "Area denial & clearing corners",
  },
  {
    id: "he",
    label: "HE",
    color: "#22c55e",
    bgClass: "bg-emerald-500/15",
    textClass: "text-emerald-300",
    borderClass: "border-emerald-500/35",
    description: "Chip damage & smoke breaks",
  },
];

export const GRENADE_BY_ID: Record<string, GrenadeInfo> = Object.fromEntries(
  GRENADE_TYPES.map((g) => [g.id, g])
);

export type SideId = "T" | "CT";
export const SIDES: SideId[] = ["T", "CT"];

export const CLICK_TYPES = [
  "Left-Click",
  "Right-Click",
  "Left+Right",
] as const;

export type ClickType = (typeof CLICK_TYPES)[number];

export const MOVE_DIRECTIONS = ["W", "A", "S", "D"] as const;
export type MoveDirection = (typeof MOVE_DIRECTIONS)[number];

export type MoveStance = "none" | "walk" | "crouch";

const CANONICAL_DIR_ORDER: MoveDirection[] = ["W", "S", "A", "D"];

export function formatThrowType(
  clickType: ClickType,
  moveDirs: MoveDirection[],
  stance: MoveStance,
  isJumpthrow: boolean
): string {
  const parts: string[] = [clickType];
  const dirStr = CANONICAL_DIR_ORDER.filter((d) => moveDirs.includes(d)).join("");

  if (dirStr) {
    if (stance === "walk") parts.push(`Walk ${dirStr}`);
    else if (stance === "crouch") parts.push(`Crouch ${dirStr}`);
    else parts.push(dirStr);
  } else if (stance === "crouch") {
    parts.push("Crouch");
  }

  if (isJumpthrow) {
    parts.push("Jumpthrow");
  }

  return parts.join(" + ");
}

export function parseThrowType(raw: string): {
  clickType: ClickType;
  moveDirs: MoveDirection[];
  stance: MoveStance;
  isJumpthrow: boolean;
} {
  let clickType: ClickType = "Left-Click";
  let moveDirs: MoveDirection[] = [];
  let stance: MoveStance = "none";
  let isJumpthrow = false;
  let sawLegacyRun = false;

  const normalized = raw.trim().replace(/left\s*\+\s*right/gi, "__LR__");
  const tokens = normalized
    .split(/[\s+]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (token === "__LR__") {
      clickType = "Left+Right";
    } else if (lower === "left-click") {
      clickType = "Left-Click";
    } else if (lower === "right-click") {
      clickType = "Right-Click";
    } else if (lower === "jumpthrow") {
      isJumpthrow = true;
    } else if (lower === "crouch") {
      stance = "crouch";
    } else if (lower === "walk") {
      stance = "walk";
    } else if (lower === "run") {
      sawLegacyRun = true;
    } else if (/^[wasd]{1,2}$/i.test(token)) {
      const chars = token.toUpperCase().split("") as MoveDirection[];
      const unique = Array.from(new Set(chars));
      const hasConflict =
        (unique.includes("W") && unique.includes("S")) ||
        (unique.includes("A") && unique.includes("D"));
      if (!hasConflict) {
        moveDirs = unique;
      }
    }
  }

  if (sawLegacyRun && moveDirs.length === 0) {
    moveDirs = ["W"];
  }
  if (stance === "walk" && moveDirs.length === 0) {
    stance = "none";
  }

  return { clickType, moveDirs, stance, isJumpthrow };
}

export const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25] as const;

export type SortOption = "newest" | "title";
