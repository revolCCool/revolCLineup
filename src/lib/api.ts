import { invoke } from "@tauri-apps/api/core";
import type { LineupListResponse, LineupQueryParams } from "./types";

export interface AppConfig {
  localClipsDir: string;
  dbPath: string;
  shortcut: string | null;
}

export interface BootstrapResponse {
  config: AppConfig;
  initialData: LineupListResponse;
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

export function setGlobalShortcut(
  shortcut: string | null
): Promise<string | null> {
  return invoke<string | null>("set_global_shortcut", { shortcut });
}

export function setShortcutPaused(paused: boolean): Promise<void> {
  return invoke<void>("set_shortcut_paused", { paused });
}
