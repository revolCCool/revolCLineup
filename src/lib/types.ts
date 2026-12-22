import type { CS2MapId, GrenadeTypeId, SideId, SortOption } from "./constants";

export interface Lineup {
  id: number;
  title: string;
  map: CS2MapId;
  side: SideId;
  grenade: GrenadeTypeId;
  fromCallout: string;
  toCallout: string;
  throwType: string;
  tags: string[];
  notes: string;
  setpos: string;
  clipFilename: string;
  posterFilename: string | null;
  durationSec: number;
  verifiedPatch: string;
  createdAt: string;
  updatedAt: string;
}

export interface LineupQueryParams {
  q?: string;
  map?: string;
  side?: string;
  grenade?: string;
  sort?: SortOption;
  limit?: number;
  offset?: number;
}

export interface LineupListResponse {
  items: Lineup[];
  total: number;
  hasMore: boolean;
  mapCounts: Record<string, number>;
}
