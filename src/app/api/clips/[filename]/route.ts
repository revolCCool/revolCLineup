import fs from "node:fs";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import {
  createPresignedReadUrl,
  getClipMimeType,
  getClipPath,
  getR2PublicUrl,
  isR2Enabled,
  sanitizeFilename,
} from "@/lib/storage";

export const runtime = "nodejs";

function nodeStreamToWeb(nodeStream: fs.ReadStream): ReadableStream<Uint8Array> {
  return Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const safe = sanitizeFilename(filename);
  if (!safe) {
    return NextResponse.json({ error: "Invalid filename." }, { status: 400 });
  }

  if (isR2Enabled()) {
    try {
      const publicBase = getR2PublicUrl();
      if (publicBase) {
        return NextResponse.redirect(
          `${publicBase}/${encodeURIComponent(safe)}`,
          {
            status: 307,
            headers: { "Cache-Control": "public, max-age=3600" },
          }
        );
      }

      const signedUrl = await createPresignedReadUrl(safe, 3600);
      return NextResponse.redirect(signedUrl, {
        status: 307,
        headers: { "Cache-Control": "private, max-age=300" },
      });
    } catch (err) {
      console.error(`Failed to resolve R2 clip ${safe}:`, err);
      return NextResponse.json(
        { error: "Failed to load clip from Cloudflare R2." },
        { status: 500 }
      );
    }
  }

  const filePath = getClipPath(safe);
  if (!filePath) {
    return NextResponse.json({ error: "Invalid filename." }, { status: 400 });
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
  } catch {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  const totalSize = stat.size;
  const mimeType = getClipMimeType(filename);
  const rangeHeader = request.headers.get("range");

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${totalSize}` },
      });
    }

    const startStr = match[1];
    const endStr = match[2];
    let start = startStr ? Number.parseInt(startStr, 10) : 0;
    let end = endStr ? Number.parseInt(endStr, 10) : totalSize - 1;

    if (!startStr && endStr) {
      const suffixLen = Number.parseInt(endStr, 10);
      start = Math.max(0, totalSize - suffixLen);
      end = totalSize - 1;
    }

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end < start ||
      start >= totalSize
    ) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${totalSize}` },
      });
    }

    end = Math.min(end, totalSize - 1);
    const chunkSize = end - start + 1;
    const stream = fs.createReadStream(filePath, { start, end });

    return new NextResponse(nodeStreamToWeb(stream), {
      status: 206,
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(chunkSize),
        "Content-Range": `bytes ${start}-${end}/${totalSize}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  const stream = fs.createReadStream(filePath);
  return new NextResponse(nodeStreamToWeb(stream), {
    status: 200,
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(totalSize),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
