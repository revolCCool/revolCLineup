import { NextRequest, NextResponse } from "next/server";
import { deleteLineup, getLineupById, updateLineup } from "@/lib/db";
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
import { CS2_MAPS, GRENADE_TYPES, SIDES } from "@/lib/constants";

export const runtime = "nodejs";

const VALID_MAPS = new Set<string>(CS2_MAPS.map((m) => m.id));
const VALID_GRENADES = new Set<string>(GRENADE_TYPES.map((g) => g.id));
const VALID_SIDES = new Set<string>(SIDES);

function parseId(raw: string): number | null {
  const n = Number.parseInt(raw, 10);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

function parseTags(raw: string): string[] {
  return raw
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "Invalid lineup id." }, { status: 400 });
  }
  const lineup = getLineupById(id);
  if (!lineup) {
    return NextResponse.json({ error: "Lineup not found." }, { status: 404 });
  }
  return NextResponse.json(lineup);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "Invalid lineup id." }, { status: 400 });
  }

  const existing = getLineupById(id);
  if (!existing) {
    return NextResponse.json({ error: "Lineup not found." }, { status: 404 });
  }

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    let newClip: string | null = null;
    let newPoster: string | null = null;

    try {
      const formData = await request.formData();
      const patch: Parameters<typeof updateLineup>[1] = {};

      if (formData.has("title")) patch.title = String(formData.get("title") || "");
      if (formData.has("map")) {
        const map = String(formData.get("map") || "").toLowerCase();
        if (!VALID_MAPS.has(map)) {
          return NextResponse.json({ error: "Invalid CS2 map." }, { status: 400 });
        }
        patch.map = map;
      }
      if (formData.has("side")) {
        const side = String(formData.get("side") || "").toUpperCase();
        if (!VALID_SIDES.has(side)) {
          return NextResponse.json({ error: "Side must be T or CT." }, { status: 400 });
        }
        patch.side = side;
      }
      if (formData.has("grenade")) {
        const grenade = String(formData.get("grenade") || "").toLowerCase();
        if (!VALID_GRENADES.has(grenade)) {
          return NextResponse.json({ error: "Invalid grenade type." }, { status: 400 });
        }
        patch.grenade = grenade;
      }
      if (formData.has("fromCallout"))
        patch.fromCallout = String(formData.get("fromCallout") || "");
      if (formData.has("toCallout"))
        patch.toCallout = String(formData.get("toCallout") || "");
      if (formData.has("throwType"))
        patch.throwType = String(formData.get("throwType") || "");
      if (formData.has("tags")) patch.tags = parseTags(String(formData.get("tags") || ""));
      if (formData.has("notes")) patch.notes = String(formData.get("notes") || "");
      if (formData.has("setpos")) patch.setpos = String(formData.get("setpos") || "");
      if (formData.has("verifiedPatch"))
        patch.verifiedPatch = String(formData.get("verifiedPatch") || "");
      if (formData.has("durationSec")) {
        const d = Number.parseFloat(String(formData.get("durationSec") || "0"));
        if (Number.isFinite(d)) patch.durationSec = Math.max(0, d);
      }

      const clipFile = formData.get("clip");
      if (clipFile instanceof File && clipFile.size > 0) {
        newClip = await saveUploadedFile(clipFile, ALLOWED_VIDEO_EXTS, MAX_VIDEO_BYTES);
        patch.clipFilename = newClip;
      }

      const posterFile = formData.get("poster");
      if (posterFile instanceof File && posterFile.size > 0) {
        newPoster = await saveUploadedFile(
          posterFile,
          ALLOWED_IMAGE_EXTS,
          MAX_IMAGE_BYTES
        );
        patch.posterFilename = newPoster;
      }

      const updated = updateLineup(id, patch);

      if (newClip && existing.clipFilename && existing.clipFilename !== newClip) {
        await deleteClipFile(existing.clipFilename);
      }
      if (newPoster && existing.posterFilename && existing.posterFilename !== newPoster) {
        await deleteClipFile(existing.posterFilename);
      }

      return NextResponse.json(updated);
    } catch (err) {
      if (newClip) await deleteClipFile(newClip);
      if (newPoster) await deleteClipFile(newPoster);
      const message = err instanceof Error ? err.message : "Failed to update lineup.";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  }

  let newClip: string | null = null;
  let newPoster: string | null = null;
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const patch: Parameters<typeof updateLineup>[1] = {};

    if (typeof body.isFavorite === "boolean") patch.isFavorite = body.isFavorite;
    if (typeof body.title === "string") patch.title = body.title;
    if (typeof body.map === "string" && VALID_MAPS.has(body.map.toLowerCase())) {
      patch.map = body.map.toLowerCase();
    }
    if (typeof body.side === "string" && VALID_SIDES.has(body.side.toUpperCase())) {
      patch.side = body.side.toUpperCase();
    }
    if (
      typeof body.grenade === "string" &&
      VALID_GRENADES.has(body.grenade.toLowerCase())
    ) {
      patch.grenade = body.grenade.toLowerCase();
    }
    if (typeof body.fromCallout === "string") patch.fromCallout = body.fromCallout;
    if (typeof body.toCallout === "string") patch.toCallout = body.toCallout;
    if (typeof body.throwType === "string") patch.throwType = body.throwType;
    if (Array.isArray(body.tags)) {
      patch.tags = body.tags.map((t) => String(t).trim()).filter(Boolean);
    }
    if (typeof body.notes === "string") patch.notes = body.notes;
    if (typeof body.setpos === "string") patch.setpos = body.setpos;
    if (typeof body.verifiedPatch === "string") patch.verifiedPatch = body.verifiedPatch;
    if (typeof body.durationSec === "number" && Number.isFinite(body.durationSec)) {
      patch.durationSec = Math.max(0, body.durationSec);
    }

    if (typeof body.clipFilename === "string" && body.clipFilename.trim()) {
      const validated = validateStoredKey(
        body.clipFilename.trim(),
        ALLOWED_VIDEO_EXTS
      );
      if (validated !== existing.clipFilename) {
        if (!(await clipExists(validated))) {
          return NextResponse.json(
            { error: "Uploaded video clip was not found in storage." },
            { status: 400 }
          );
        }
        newClip = validated;
        patch.clipFilename = validated;
      }
    }

    if (body.posterFilename === null) {
      patch.posterFilename = null;
    } else if (typeof body.posterFilename === "string" && body.posterFilename.trim()) {
      const validated = validateStoredKey(
        body.posterFilename.trim(),
        ALLOWED_IMAGE_EXTS
      );
      if (validated !== existing.posterFilename) {
        if (!(await clipExists(validated))) {
          return NextResponse.json(
            { error: "Uploaded poster image was not found in storage." },
            { status: 400 }
          );
        }
        newPoster = validated;
        patch.posterFilename = validated;
      }
    }

    const updated = updateLineup(id, patch);

    if (newClip && existing.clipFilename && existing.clipFilename !== newClip) {
      await deleteClipFile(existing.clipFilename);
    }
    if (newPoster && existing.posterFilename && existing.posterFilename !== newPoster) {
      await deleteClipFile(existing.posterFilename);
    }

    return NextResponse.json(updated);
  } catch (err) {
    if (newClip) await deleteClipFile(newClip);
    if (newPoster) await deleteClipFile(newPoster);
    const message = err instanceof Error ? err.message : "Invalid JSON payload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) {
    return NextResponse.json({ error: "Invalid lineup id." }, { status: 400 });
  }

  const deleted = deleteLineup(id);
  if (!deleted) {
    return NextResponse.json({ error: "Lineup not found." }, { status: 404 });
  }

  await deleteClipFile(deleted.clipFilename);
  await deleteClipFile(deleted.posterFilename);

  return NextResponse.json({ ok: true, id: deleted.id });
}
