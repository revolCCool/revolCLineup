const PUBLIC_R2_BASE = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || "")
  .trim()
  .replace(/\/+$/, "");

export function getMediaUrl(
  filename: string | null | undefined
): string | undefined {
  if (!filename) return undefined;
  if (/^https?:\/\//i.test(filename)) return filename;
  if (PUBLIC_R2_BASE) {
    return `${PUBLIC_R2_BASE}/${encodeURIComponent(filename)}`;
  }
  return `/api/clips/${encodeURIComponent(filename)}`;
}
