import { NextRequest, NextResponse } from "next/server";
import {
  ALLOWED_IMAGE_EXTS,
  ALLOWED_VIDEO_EXTS,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  createPresignedUploadUrl,
  isR2Enabled,
  validateUploadMeta,
} from "@/lib/storage";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const kind = body.kind;
    const filename = body.filename;
    const size = body.size;

    if (kind !== "clip" && kind !== "poster") {
      return NextResponse.json(
        { error: 'Upload kind must be "clip" or "poster".' },
        { status: 400 }
      );
    }
    if (typeof filename !== "string") {
      return NextResponse.json(
        { error: "Filename is required." },
        { status: 400 }
      );
    }
    if (typeof size !== "number" || !Number.isFinite(size)) {
      return NextResponse.json(
        { error: "File size must be a valid number." },
        { status: 400 }
      );
    }

    const allowedExts =
      kind === "clip" ? ALLOWED_VIDEO_EXTS : ALLOWED_IMAGE_EXTS;
    const maxBytes = kind === "clip" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    validateUploadMeta(filename, size, allowedExts, maxBytes);

    if (!isR2Enabled()) {
      return NextResponse.json({ mode: "local" });
    }

    const result = await createPresignedUploadUrl({ filename, size, kind });
    return NextResponse.json({ mode: "r2", ...result });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to initialize upload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
