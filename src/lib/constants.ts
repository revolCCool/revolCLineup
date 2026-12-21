export type CS2MapId =
  | "mirage"
  | "inferno"
  | "dust2"
  | "ancient"
  | "anubis"
  | "nuke"
  | "train"
  | "vertigo"
  | "overpass";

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

export const THROW_TYPES = [
  "Left-Click",
  "Right-Click",
  "Left+Right",
  "Jumpthrow",
  "W+Jumpthrow",
  "Run+Jumpthrow",
  "Crouch+Jumpthrow",
] as const;

export type ThrowType = (typeof THROW_TYPES)[number];

export const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25] as const;

export type SortOption = "newest" | "favorites" | "title";
