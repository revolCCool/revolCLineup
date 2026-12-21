import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const DATA_DIR = path.join(process.cwd(), "data");
export const CLIPS_DIR = path.join(DATA_DIR, "clips");

export const ALLOWED_VIDEO_EXTS = [".mp4", ".webm", ".mov"];
export const ALLOWED_IMAGE_EXTS = [".jpg", ".jpeg", ".png", ".webp"];
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;
const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

const REQUIRED_R2_ENV_VARS = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
] as const;

type CachedR2Client = {
  cacheKey: string;
  client: S3Client;
  bucket: string;
};

const globalForR2 = globalThis as unknown as {
  __cs2LineupsR2?: CachedR2Client;
};

export function getStorageDriver(): "r2" | "local" {
  const mode = (process.env.STORAGE_DRIVER || "auto").trim().toLowerCase();
  if (mode === "local") return "local";

  const missing = REQUIRED_R2_ENV_VARS.filter(
    (name) => !(process.env[name] || "").trim()
  );

  if (mode === "r2") {
    if (missing.length > 0) {
      throw new Error(
        `STORAGE_DRIVER=r2 requires environment variables: ${missing.join(", ")}`
      );
    }
    return "r2";
  }

  return missing.length === 0 ? "r2" : "local";
}

export function isR2Enabled(): boolean {
  return getStorageDriver() === "r2";
}

export function getR2PublicUrl(): string | null {
  const raw = (
    process.env.R2_PUBLIC_URL ||
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  return raw || null;
}

export function getR2Client(): { client: S3Client; bucket: string } {
  const accountId = (process.env.R2_ACCOUNT_ID || "").trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucket = (process.env.R2_BUCKET_NAME || "").trim();

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error(
      `Cloudflare R2 is not fully configured. Set: ${REQUIRED_R2_ENV_VARS.join(", ")}`
    );
  }

  const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
  const cacheKey = `${endpoint}|${accessKeyId}|${bucket}`;

  if (
    !globalForR2.__cs2LineupsR2 ||
    globalForR2.__cs2LineupsR2.cacheKey !== cacheKey
  ) {
    const client = new S3Client({
      region: "auto",
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
    globalForR2.__cs2LineupsR2 = { cacheKey, client, bucket };
  }

  return {
    client: globalForR2.__cs2LineupsR2.client,
    bucket: globalForR2.__cs2LineupsR2.bucket,
  };
}

export function ensureStorageDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(CLIPS_DIR, { recursive: true });
}

export function sanitizeFilename(name: string): string | null {
  if (!name || typeof name !== "string") return null;
  const base = path.basename(name);
  if (base !== name) return null;
  if (!SAFE_FILENAME_RE.test(base)) return null;
  if (base.includes("..")) return null;
  return base;
}

export function getClipPath(filename: string): string | null {
  const safe = sanitizeFilename(filename);
  if (!safe) return null;
  const resolved = path.resolve(CLIPS_DIR, safe);
  if (!resolved.startsWith(path.resolve(CLIPS_DIR) + path.sep)) {
    return null;
  }
  return resolved;
}

export function validateUploadMeta(
  filename: string,
  size: number,
  allowedExts: string[],
  maxBytes: number
): { ext: string; key: string; contentType: string } {
  if (!Number.isFinite(size) || size <= 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`File exceeds maximum allowed size of ${mb} MB.`);
  }

  const rawExt = path.extname(filename || "").toLowerCase();
  if (rawExt && !allowedExts.includes(rawExt)) {
    throw new Error(
      `Unsupported file type "${rawExt}". Allowed: ${allowedExts.join(", ")}`
    );
  }

  const ext = allowedExts.includes(rawExt) ? rawExt : allowedExts[0];
  if (!allowedExts.includes(ext)) {
    throw new Error(`Unsupported file type. Allowed: ${allowedExts.join(", ")}`);
  }

  const key = `${crypto.randomUUID()}${ext}`;
  const contentType = getClipMimeType(key);
  return { ext, key, contentType };
}

export function validateStoredKey(key: string, allowedExts: string[]): string {
  const safe = sanitizeFilename(key);
  if (!safe) {
    throw new Error("Invalid media filename.");
  }
  const ext = path.extname(safe).toLowerCase();
  if (!allowedExts.includes(ext)) {
    throw new Error(
      `Unsupported file type "${ext}". Allowed: ${allowedExts.join(", ")}`
    );
  }
  return safe;
}

export async function createPresignedUploadUrl(params: {
  filename: string;
  size: number;
  kind: "clip" | "poster";
}): Promise<{ key: string; uploadUrl: string; contentType: string }> {
  const allowedExts =
    params.kind === "clip" ? ALLOWED_VIDEO_EXTS : ALLOWED_IMAGE_EXTS;
  const maxBytes = params.kind === "clip" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  const { key, contentType } = validateUploadMeta(
    params.filename,
    params.size,
    allowedExts,
    maxBytes
  );

  const { client, bucket } = getR2Client();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
    CacheControl: IMMUTABLE_CACHE_CONTROL,
  });
  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 900 });

  return { key, uploadUrl, contentType };
}

export async function createPresignedReadUrl(
  filename: string,
  expiresInSeconds = 3600
): Promise<string> {
  const safe = sanitizeFilename(filename);
  if (!safe) {
    throw new Error("Invalid media filename.");
  }
  const { client, bucket } = getR2Client();
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: safe,
  });
  return getSignedUrl(client, command, { expiresIn: expiresInSeconds });
}

export async function clipExists(filename: string): Promise<boolean> {
  const safe = sanitizeFilename(filename);
  if (!safe) return false;

  if (isR2Enabled()) {
    const { client, bucket } = getR2Client();
    try {
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: safe }));
      return true;
    } catch (err) {
      const e = err as {
        name?: string;
        $metadata?: { httpStatusCode?: number };
      };
      if (
        e?.$metadata?.httpStatusCode === 404 ||
        e?.name === "NotFound" ||
        e?.name === "NoSuchKey"
      ) {
        return false;
      }
      throw err;
    }
  }

  const filePath = getClipPath(safe);
  if (!filePath) return false;
  return fs.existsSync(filePath);
}

export async function saveUploadedFile(
  file: File,
  allowedExts: string[],
  maxBytes: number
): Promise<string> {
  const { key, contentType } = validateUploadMeta(
    file.name || "",
    file.size,
    allowedExts,
    maxBytes
  );
  const buffer = Buffer.from(await file.arrayBuffer());

  if (isR2Enabled()) {
    const { client, bucket } = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: IMMUTABLE_CACHE_CONTROL,
      })
    );
    return key;
  }

  ensureStorageDirs();
  const targetPath = path.join(CLIPS_DIR, key);
  fs.writeFileSync(targetPath, buffer);
  return key;
}

export async function deleteClipFile(filename: string | null): Promise<void> {
  if (!filename) return;
  const safe = sanitizeFilename(filename);
  if (!safe) return;

  if (isR2Enabled()) {
    try {
      const { client, bucket } = getR2Client();
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: safe }));
    } catch (err) {
      console.error(`Failed to delete R2 object ${safe}:`, err);
    }
    return;
  }

  const filePath = getClipPath(safe);
  if (!filePath) return;
  try {
    fs.unlinkSync(filePath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") {
      console.error(`Failed to delete file ${safe}:`, err);
    }
  }
}

export function getClipMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case ".mp4":
      return "video/mp4";
    case ".webm":
      return "video/webm";
    case ".mov":
      return "video/quicktime";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    default:
      return "application/octet-stream";
  }
}
