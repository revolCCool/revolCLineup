import fs from "node:fs";
import path from "node:path";
import {
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const ROOT = process.cwd();
const CLIPS_DIR = path.join(ROOT, "data", "clips");
const ALLOWED_EXTS = new Set([
  ".mp4",
  ".webm",
  ".mov",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
]);

const FORCE = process.argv.includes("--force");
const CONFIGURE_CORS = process.argv.includes("--cors");

function loadEnvFiles() {
  for (const name of [".env.local", ".env"]) {
    const filePath = path.join(ROOT, name);
    if (!fs.existsSync(filePath)) continue;
    try {
      process.loadEnvFile(filePath);
    } catch (err) {
      console.warn(`Warning: failed to load ${name}:`, err.message);
    }
  }
}

function getMimeType(filename) {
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

function createClient() {
  const required = [
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_BUCKET_NAME",
  ];
  const missing = required.filter((k) => !(process.env[k] || "").trim());
  if (missing.length > 0) {
    console.error(
      `Missing Cloudflare R2 environment variables: ${missing.join(", ")}\n` +
        `Copy .env.example to .env.local and fill in your R2 credentials.`
    );
    process.exit(1);
  }

  const accountId = process.env.R2_ACCOUNT_ID.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY.trim();
  const bucket = process.env.R2_BUCKET_NAME.trim();

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  return { client, bucket };
}

async function applyCors(client, bucket) {
  const rawOrigins = (process.env.R2_CORS_ORIGINS || "http://localhost:3000").trim();
  const allowedOrigins = rawOrigins
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  if (allowedOrigins.length === 0) {
    console.error("R2_CORS_ORIGINS must contain at least one origin.");
    process.exit(1);
  }

  await client.send(
    new PutBucketCorsCommand({
      Bucket: bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: allowedOrigins,
            AllowedMethods: ["GET", "HEAD", "PUT"],
            AllowedHeaders: ["*"],
            ExposeHeaders: ["ETag", "Content-Length", "Content-Range"],
            MaxAgeSeconds: 3600,
          },
        ],
      },
    })
  );

  console.log(
    `Applied CORS rules to R2 bucket "${bucket}" for origins: ${allowedOrigins.join(", ")}`
  );
}

async function syncClips(client, bucket) {
  if (!fs.existsSync(CLIPS_DIR)) {
    console.log(`No local clips directory found at ${CLIPS_DIR}. Nothing to sync.`);
    return;
  }

  const entries = fs
    .readdirSync(CLIPS_DIR, { withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => d.name)
    .filter((name) => ALLOWED_EXTS.has(path.extname(name).toLowerCase()))
    .sort();

  if (entries.length === 0) {
    console.log(`No media files found in ${CLIPS_DIR}.`);
    return;
  }

  let uploaded = 0;
  let skipped = 0;
  let totalBytes = 0;

  for (const filename of entries) {
    const filePath = path.join(CLIPS_DIR, filename);
    const stat = fs.statSync(filePath);

    if (!FORCE) {
      try {
        await client.send(
          new HeadObjectCommand({ Bucket: bucket, Key: filename })
        );
        skipped++;
        continue;
      } catch (err) {
        const status = err?.$metadata?.httpStatusCode;
        const name = err?.name;
        if (status !== 404 && name !== "NotFound" && name !== "NoSuchKey") {
          throw err;
        }
      }
    }

    const body = fs.readFileSync(filePath);
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: filename,
        Body: body,
        ContentType: getMimeType(filename),
        CacheControl: "public, max-age=31536000, immutable",
      })
    );
    uploaded++;
    totalBytes += stat.size;
    console.log(`Uploaded ${filename} (${(stat.size / 1024).toFixed(1)} KB)`);
  }

  const mb = (totalBytes / (1024 * 1024)).toFixed(2);
  console.log(
    `R2 sync complete for "${bucket}": ${uploaded} uploaded (${mb} MB), ${skipped} skipped.`
  );
}

async function main() {
  loadEnvFiles();
  const { client, bucket } = createClient();

  if (CONFIGURE_CORS) {
    await applyCors(client, bucket);
  } else {
    await syncClips(client, bucket);
  }
}

main().catch((err) => {
  console.error("R2 script failed:", err);
  process.exit(1);
});
