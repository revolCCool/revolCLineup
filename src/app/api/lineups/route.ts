import { NextRequest, NextResponse } from "next/server";
import { createLineup, queryLineups } from "@/lib/db";
import {
  ALLOWED_IMAGE_EXTS,
  ALLOWED_VIDEO_EXTS,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  clipExists,
  deleteClipFile,
  saveUploadedFile,
  validateStoredKey,
} from "@/lib/storage";
import { CS2_MAPS, GRENADE_TYPES, SIDES, type SortOption } from "@/lib/constants";

export const runtime = "nodejs";

const VALID_MAPS = new Set<string>(CS2_MAPS.map((m) => m.id));
const VALID_GRENADES = new Set<string>(GRENADE_TYPES.map((g) => g.id));
const VALID_SIDES = new Set<string>(SIDES);

function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((t) => String(t).trim())
      .filter(Boolean)
      .slice(0, 12);
  }
  return String(raw || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);
}

function validateLineupFields(fields: {
  title: string;
  map: string;
  side: string;
  grenade: string;
  fromCallout: string;
  toCallout: string;
  throwType: string;
}): string | null {
  if (!fields.title || fields.title.length < 2) {
    return "Title is required.";
  }
  if (!VALID_MAPS.has(fields.map)) {
    return "Invalid CS2 map.";
  }
  if (!VALID_SIDES.has(fields.side)) {
    return "Side must be T or CT.";
  }
  if (!VALID_GRENADES.has(fields.grenade)) {
    return "Invalid grenade type.";
  }
  if (!fields.fromCallout || !fields.toCallout) {
    return "From and To callouts are required.";
  }
  if (!fields.throwType) {
    return "Throw type is required.";
  }
  return null;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sortRaw = searchParams.get("sort");
    const sort: SortOption | undefined =
      sortRaw === "newest" || sortRaw === "favorites" || sortRaw === "title"
        ? sortRaw
        : undefined;

    const data = queryLineups({
      q: searchParams.get("q") ?? undefined,
      map: searchParams.get("map") ?? undefined,
      side: searchParams.get("side") ?? undefined,
      grenade: searchParams.get("grenade") ?? undefined,
      favorites: searchParams.get("favorites") === "true",
      sort,
    });

    return NextResponse.json(data);
  } catch (err) {
    console.error("GET /api/lineups error:", err);
    return NextResponse.json(
      { error: "Failed to query lineups." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let savedClip: string | null = null;
  let savedPoster: string | null = null;
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    try {
      const body = (await request.json()) as Record<string, unknown>;

      const title = String(body.title || "").trim();
      const map = String(body.map || "").trim().toLowerCase();
      const side = String(body.side || "").trim().toUpperCase();
      const grenade = String(body.grenade || "").trim().toLowerCase();
      const fromCallout = String(body.fromCallout || "").trim();
      const toCallout = String(body.toCallout || "").trim();
      const throwType = String(body.throwType || "").trim();
      const notes = String(body.notes || "").trim();
      const setpos = String(body.setpos || "").trim();
      const verifiedPatch = String(body.verifiedPatch || "CS2 2026").trim();
      const tags = parseTags(body.tags);
      const durationSecRaw = Number.parseFloat(String(body.durationSec ?? "0"));
      const durationSec = Number.isFinite(durationSecRaw)
        ? Math.max(0, durationSecRaw)
        : 0;

      const validationError = validateLineupFields({
        title,
        map,
        side,
        grenade,
        fromCallout,
        toCallout,
        throwType,
      });
      if (validationError) {
        return NextResponse.json({ error: validationError }, { status: 400 });
      }

      const rawClip = typeof body.clipFilename === "string" ? body.clipFilename.trim() : "";
      if (!rawClip) {
        return NextResponse.json(
          { error: "A video clip filename is required." },
          { status: 400 }
        );
      }
      const clipFilename = validateStoredKey(rawClip, ALLOWED_VIDEO_EXTS);
      if (!(await clipExists(clipFilename))) {
        return NextResponse.json(
          { error: "Uploaded video clip was not found in storage." },
          { status: 400 }
        );
      }
      savedClip = clipFilename;

      let posterFilename: string | null = null;
      if (typeof body.posterFilename === "string" && body.posterFilename.trim()) {
        posterFilename = validateStoredKey(
          body.posterFilename.trim(),
          ALLOWED_IMAGE_EXTS
        );
        if (!(await clipExists(posterFilename))) {
          return NextResponse.json(
            { error: "Uploaded poster image was not found in storage." },
            { status: 400 }
          );
        }
        savedPoster = posterFilename;
      }

      const created = createLineup({
        title,
        map,
        side,
        grenade,
        fromCallout,
        toCallout,
        throwType,
        tags,
        notes,
        setpos,
        clipFilename,
        posterFilename,
        durationSec,
        verifiedPatch: verifiedPatch || "CS2 2026",
      });

      return NextResponse.json(created, { status: 201 });
    } catch (err) {
      if (savedClip) await deleteClipFile(savedClip);
      if (savedPoster) await deleteClipFile(savedPoster);
      const message =
        err instanceof Error ? err.message : "Failed to create lineup.";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  }

  try {
    const formData = await request.formData();

    const clipFile = formData.get("clip");
    if (!(clipFile instanceof File) || clipFile.size === 0) {
      return NextResponse.json(
        { error: "A video clip file (.mp4, .webm, or .mov) is required." },
        { status: 400 }
      );
    }

    const title = String(formData.get("title") || "").trim();
    const map = String(formData.get("map") || "").trim().toLowerCase();
    const side = String(formData.get("side") || "").trim().toUpperCase();
    const grenade = String(formData.get("grenade") || "").trim().toLowerCase();
    const fromCallout = String(formData.get("fromCallout") || "").trim();
    const toCallout = String(formData.get("toCallout") || "").trim();
    const throwType = String(formData.get("throwType") || "").trim();
    const notes = String(formData.get("notes") || "").trim();
    const setpos = String(formData.get("setpos") || "").trim();
    const verifiedPatch = String(formData.get("verifiedPatch") || "CS2 2026").trim();
    const tags = parseTags(String(formData.get("tags") || ""));
    const durationSecRaw = Number.parseFloat(String(formData.get("durationSec") || "0"));
    const durationSec = Number.isFinite(durationSecRaw) ? Math.max(0, durationSecRaw) : 0;

    const validationError = validateLineupFields({
      title,
      map,
      side,
      grenade,
      fromCallout,
      toCallout,
      throwType,
    });
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    savedClip = await saveUploadedFile(clipFile, ALLOWED_VIDEO_EXTS, MAX_VIDEO_BYTES);

    const posterFile = formData.get("poster");
    if (posterFile instanceof File && posterFile.size > 0) {
      savedPoster = await saveUploadedFile(
        posterFile,
        ALLOWED_IMAGE_EXTS,
        MAX_IMAGE_BYTES
      );
    }

    const created = createLineup({
      title,
      map,
      side,
      grenade,
      fromCallout,
      toCallout,
      throwType,
      tags,
      notes,
      setpos,
      clipFilename: savedClip,
      posterFilename: savedPoster,
      durationSec,
      verifiedPatch: verifiedPatch || "CS2 2026",
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    if (savedClip) await deleteClipFile(savedClip);
    if (savedPoster) await deleteClipFile(savedPoster);
    const message = err instanceof Error ? err.message : "Failed to create lineup.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
