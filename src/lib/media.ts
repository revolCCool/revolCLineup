import { convertFileSrc } from "@tauri-apps/api/core";

const DEFAULT_R2_BASE = "https://pub-d1359c366c6b454c83eadfec74d8a1d8.r2.dev";

const PUBLIC_R2_BASE = (
  import.meta.env.VITE_R2_PUBLIC_URL || DEFAULT_R2_BASE
)
  .trim()
  .replace(/\/+$/, "");

let localClipsDir = "";

export function setLocalClipsDir(dir: string): void {
  localClipsDir = dir.trim().replace(/[\\/]+$/, "");
}

export function getMediaUrl(
  filename: string | null | undefined
): string | undefined {
  if (!filename) return undefined;
  if (/^https?:\/\//i.test(filename)) return filename;
  if (filename.startsWith("local:")) {
    const key = filename.slice("local:".length);
    if (!key || !localClipsDir) return undefined;
    const sep = localClipsDir.includes("\\") ? "\\" : "/";
    return convertFileSrc(`${localClipsDir}${sep}${key}`);
  }
  const url = `${PUBLIC_R2_BASE}/${encodeURIComponent(filename)}`;
  return /\.(webp|jpe?g|png)$/i.test(filename) ? `${url}?v=3` : url;
}
