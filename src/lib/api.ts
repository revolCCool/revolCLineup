import { invoke } from "@tauri-apps/api/core";
import type {
  Lineup,
  LineupListResponse,
  LineupQueryParams,
} from "./types";

export interface AppConfig {
  localClipsDir: string;
  dbPath: string;
  shortcut: string;
}

export interface BootstrapResponse {
  config: AppConfig;
  initialData: LineupListResponse;
}

export interface CreateLineupPayload {
  title: string;
  map: string;
  side: string;
  grenade: string;
  fromCallout: string;
  toCallout: string;
  throwType: string;
  tags: string[];
  notes?: string;
  setpos?: string;
  clipFilename: string;
  posterFilename?: string | null;
  durationSec?: number;
  verifiedPatch?: string;
}

export interface UpdateLineupPayload {
  title?: string;
  map?: string;
  side?: string;
  grenade?: string;
  fromCallout?: string;
  toCallout?: string;
  throwType?: string;
  tags?: string[];
  notes?: string;
  setpos?: string;
  clipFilename?: string;
  posterFilename?: string | null;
  durationSec?: number;
  verifiedPatch?: string;
}

export function getAppConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("get_app_config");
}

export function bootstrapApp(
  params: LineupQueryParams = {}
): Promise<BootstrapResponse> {
  return invoke<BootstrapResponse>("bootstrap_app", { params });
}

export function queryLineups(
  params: LineupQueryParams
): Promise<LineupListResponse> {
  return invoke<LineupListResponse>("query_lineups", { params });
}

export function createLineup(input: CreateLineupPayload): Promise<Lineup> {
  return invoke<Lineup>("create_lineup", { input });
}

export function updateLineup(
  id: number,
  patch: UpdateLineupPayload
): Promise<Lineup> {
  return invoke<Lineup>("update_lineup", { id, patch });
}

export function deleteLineup(id: number): Promise<void> {
  return invoke<void>("delete_lineup", { id });
}

export function saveLocalMedia(params: {
  filename: string;
  kind: "clip" | "poster";
  bytes: Uint8Array;
}): Promise<string> {
  return invoke<string>("save_local_media", params.bytes, {
    headers: {
      "x-filename": encodeURIComponent(params.filename),
      "x-kind": params.kind,
    },
  });
}
