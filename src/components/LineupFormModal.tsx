"use client";

import { useEffect, useRef, useState } from "react";
import { X, Upload, Camera, Loader2 } from "lucide-react";
import type { Lineup } from "@/lib/types";
import {
  CLICK_TYPES,
  CS2_MAPS,
  GRENADE_TYPES,
  MOVE_DIRECTIONS,
  SIDES,
  formatThrowType,
  parseThrowType,
  type ClickType,
  type MoveDirection,
  type MoveStance,
} from "@/lib/constants";
import { getMediaUrl } from "@/lib/media";

interface LineupFormModalProps {
  open: boolean;
  editing: Lineup | null;
  onClose: () => void;
  onSaved: (lineup: Lineup) => void;
}

export function LineupFormModal({
  open,
  editing,
  onClose,
  onSaved,
}: LineupFormModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const [title, setTitle] = useState("");
  const [map, setMap] = useState("mirage");
  const [side, setSide] = useState("T");
  const [grenade, setGrenade] = useState("smoke");
  const [fromCallout, setFromCallout] = useState("");
  const [toCallout, setToCallout] = useState("");
  const [clickType, setClickType] = useState<ClickType>("Left-Click");
  const [moveDirs, setMoveDirs] = useState<MoveDirection[]>([]);
  const [stance, setStance] = useState<MoveStance>("none");
  const [isJumpthrow, setIsJumpthrow] = useState(false);
  const [tags, setTags] = useState("");

  const computedThrowType = formatThrowType(
    clickType,
    moveDirs,
    stance,
    isJumpthrow
  );

  const toggleMoveDir = (dir: MoveDirection) => {
    const opposite: Record<MoveDirection, MoveDirection> = {
      W: "S",
      S: "W",
      A: "D",
      D: "A",
    };
    setMoveDirs((prev) => {
      if (prev.includes(dir)) {
        const next = prev.filter((d) => d !== dir);
        if (next.length === 0) {
          setStance((s) => (s === "walk" ? "none" : s));
        }
        return next;
      }
      return [...prev.filter((d) => d !== opposite[dir]), dir];
    });
  };
  const [notes, setNotes] = useState("");
  const [setpos, setSetpos] = useState("");
  const [verifiedPatch, setVerifiedPatch] = useState("CS2 2026");

  const [clipFile, setClipFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [posterBlob, setPosterBlob] = useState<Blob | null>(null);
  const [posterPreviewUrl, setPosterPreviewUrl] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState<number>(0);

  const [submitting, setSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [posterCapturedMsg, setPosterCapturedMsg] = useState<string | null>(null);

  // Sync ARIA invalid attributes cleanly after interaction
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    const syncAria = (el: EventTarget | null) => {
      if (
        !(
          el instanceof HTMLInputElement ||
          el instanceof HTMLSelectElement ||
          el instanceof HTMLTextAreaElement
        )
      ) {
        return;
      }
      const isUserInvalid =
        el.matches?.(":user-invalid") ||
        el.classList.contains("user-invalid-fallback");
      el.setAttribute("aria-invalid", isUserInvalid ? "true" : "false");
    };

    const onBlur = (e: Event) => syncAria(e.target);
    const onInput = (e: Event) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement
      ) {
        if (target.hasAttribute("aria-invalid")) syncAria(target);
      }
    };
    const onInvalid = (e: Event) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLTextAreaElement
      ) {
        target.classList.add("user-invalid-fallback");
        target.setAttribute("aria-invalid", "true");
      }
    };

    form.addEventListener("blur", onBlur, true);
    form.addEventListener("input", onInput, true);
    form.addEventListener("invalid", onInvalid, true);
    return () => {
      form.removeEventListener("blur", onBlur, true);
      form.removeEventListener("input", onInput, true);
      form.removeEventListener("invalid", onInvalid, true);
    };
  }, [open]);

  // Open/reset modal
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setSubmitError(null);
      setPosterCapturedMsg(null);
      setClipFile(null);
      setPosterBlob(null);
      setPosterPreviewUrl((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return null;
      });

      if (editing) {
        setTitle(editing.title);
        setMap(editing.map);
        setSide(editing.side);
        setGrenade(editing.grenade);
        setFromCallout(editing.fromCallout);
        setToCallout(editing.toCallout);
        const parsedThrow = parseThrowType(editing.throwType);
        setClickType(parsedThrow.clickType);
        setMoveDirs(parsedThrow.moveDirs);
        setStance(parsedThrow.stance);
        setIsJumpthrow(parsedThrow.isJumpthrow);
        setTags(editing.tags.join(", "));
        setNotes(editing.notes);
        setSetpos(editing.setpos);
        setVerifiedPatch(editing.verifiedPatch || "CS2 2026");
        setDurationSec(editing.durationSec || 0);
        setPreviewUrl(getMediaUrl(editing.clipFilename) ?? null);
      } else {
        setTitle("");
        setMap("mirage");
        setSide("T");
        setGrenade("smoke");
        setFromCallout("");
        setToCallout("");
        setClickType("Left-Click");
        setMoveDirs([]);
        setStance("none");
        setIsJumpthrow(false);
        setTags("");
        setNotes("");
        setSetpos("");
        setVerifiedPatch("CS2 2026");
        setDurationSec(0);
        setPreviewUrl(null);
      }

      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, editing]);

  const handleClipPick = (file: File | null) => {
    setSubmitError(null);
    setPosterCapturedMsg(null);
    if (!file) return;
    setClipFile(file);
    setPreviewUrl((prev) => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const capturePosterFrame = () => {
    const v = previewVideoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight) return;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = Math.round((v.videoHeight / v.videoWidth) * 640);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            setSubmitError(
              "Could not capture poster frame from this video."
            );
            return;
          }
          setPosterBlob(blob);
          setPosterPreviewUrl((prev) => {
            if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
            return URL.createObjectURL(blob);
          });
          setPosterCapturedMsg(`Poster captured at ${v.currentTime.toFixed(1)}s`);
        },
        "image/jpeg",
        0.86
      );
    } catch {
      setSubmitError(
        "Unable to capture a poster frame due to cross-origin video restrictions. Verify your Cloudflare R2 CORS rules allow GET requests from this origin."
      );
    }
  };

  const requestPresign = async (
    file: File | Blob,
    filename: string,
    kind: "clip" | "poster"
  ): Promise<
    | { mode: "local" }
    | { mode: "r2"; key: string; uploadUrl: string; contentType: string }
  > => {
    const res = await fetch("/api/uploads/presign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename, size: file.size, kind }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to initialize upload.");
    }
    if (data.mode === "local") {
      return { mode: "local" };
    }
    return {
      mode: "r2",
      key: data.key as string,
      uploadUrl: data.uploadUrl as string,
      contentType: data.contentType as string,
    };
  };

  const uploadToR2 = async (
    file: File | Blob,
    uploadUrl: string,
    contentType: string
  ) => {
    const putRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: file,
    });
    if (!putRes.ok) {
      throw new Error(
        `Upload to Cloudflare R2 failed (HTTP ${putRes.status}). Check your R2 bucket CORS rules.`
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);

    if (!editing && !clipFile) {
      setSubmitError("Please select an MP4, WebM, or MOV lineup clip.");
      return;
    }

    setSubmitting(true);
    setUploadStatus(null);
    try {
      const url = editing ? `/api/lineups/${editing.id}` : "/api/lineups";
      const method = editing ? "PATCH" : "POST";

      const metadata = {
        title: title.trim(),
        map,
        side,
        grenade,
        fromCallout: fromCallout.trim(),
        toCallout: toCallout.trim(),
        throwType: computedThrowType,
        tags: tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 12),
        notes: notes.trim(),
        setpos: setpos.trim(),
        verifiedPatch: verifiedPatch.trim() || "CS2 2026",
        durationSec: durationSec || 0,
      };

      // Fast path: metadata-only edit
      if (!clipFile && !posterBlob && editing) {
        setUploadStatus("Saving...");
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(metadata),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to save lineup.");
        }
        onSaved(data as Lineup);
        dialogRef.current?.close();
        return;
      }

      // Check upload mode using the primary file
      const primaryFile = clipFile ?? posterBlob!;
      const primaryName = clipFile ? clipFile.name : "poster.jpg";
      const primaryKind: "clip" | "poster" = clipFile ? "clip" : "poster";

      setUploadStatus("Preparing upload...");
      const primaryPresign = await requestPresign(
        primaryFile,
        primaryName,
        primaryKind
      );

      if (primaryPresign.mode === "r2") {
        let clipKey: string | undefined;
        let posterKey: string | undefined;

        if (clipFile) {
          setUploadStatus("Uploading clip to R2...");
          await uploadToR2(
            clipFile,
            primaryPresign.uploadUrl,
            primaryPresign.contentType
          );
          clipKey = primaryPresign.key;

          if (posterBlob) {
            setUploadStatus("Uploading poster to R2...");
            const posterPresign = await requestPresign(
              posterBlob,
              "poster.jpg",
              "poster"
            );
            if (posterPresign.mode === "r2") {
              await uploadToR2(
                posterBlob,
                posterPresign.uploadUrl,
                posterPresign.contentType
              );
              posterKey = posterPresign.key;
            }
          }
        } else if (posterBlob) {
          setUploadStatus("Uploading poster to R2...");
          await uploadToR2(
            posterBlob,
            primaryPresign.uploadUrl,
            primaryPresign.contentType
          );
          posterKey = primaryPresign.key;
        }

        setUploadStatus("Saving lineup...");
        const payload: Record<string, unknown> = { ...metadata };
        if (clipKey) payload.clipFilename = clipKey;
        if (posterKey) payload.posterFilename = posterKey;

        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to save lineup.");
        }

        onSaved(data as Lineup);
        dialogRef.current?.close();
        return;
      }

      // Local disk fallback
      setUploadStatus("Uploading...");
      const fd = new FormData();
      fd.set("title", metadata.title);
      fd.set("map", metadata.map);
      fd.set("side", metadata.side);
      fd.set("grenade", metadata.grenade);
      fd.set("fromCallout", metadata.fromCallout);
      fd.set("toCallout", metadata.toCallout);
      fd.set("throwType", metadata.throwType);
      fd.set("tags", tags);
      fd.set("notes", metadata.notes);
      fd.set("setpos", metadata.setpos);
      fd.set("verifiedPatch", metadata.verifiedPatch);
      fd.set("durationSec", String(metadata.durationSec));

      if (clipFile) {
        fd.set("clip", clipFile);
      }
      if (posterBlob) {
        fd.set("poster", new File([posterBlob], "poster.jpg", { type: "image/jpeg" }));
      }

      const res = await fetch(url, { method, body: fd });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save lineup.");
      }

      onSaved(data as Lineup);
      dialogRef.current?.close();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to save lineup.");
    } finally {
      setSubmitting(false);
      setUploadStatus(null);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="form-modal-title"
      onClose={() => {
        const dialog = dialogRef.current;
        if (dialog) dialog.returnValue = "";
        onClose();
      }}
      className="w-[min(95vw,680px)] rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
        <h1 id="form-modal-title" className="text-base font-bold text-white">
          {editing ? "Edit Lineup" : "Add Lineup Clip"}
        </h1>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close form"
          className="rounded-xl border border-slate-800 bg-slate-950/70 p-1.5 text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-4 p-5">
        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            {submitError}
          </div>
        )}

        {/* Clip Upload & Preview */}
        <div className="rounded-2xl border border-dashed border-slate-700/80 bg-slate-950/70 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <label
              htmlFor="lineup-clip-input"
              className="text-xs font-semibold text-slate-200"
            >
              Video Clip (.mp4, .webm, .mov){" "}
              {!editing && <span className="text-brand-400">*</span>}
            </label>
            <label
              htmlFor="lineup-clip-input"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-brand-500/35 bg-brand-500/15 px-2.5 py-1 text-[11px] font-semibold text-brand-300 transition hover:bg-brand-500/25"
            >
              <Upload className="h-3.5 w-3.5" />
              {clipFile ? "Change File" : editing ? "Replace Clip" : "Choose File"}
            </label>
            <input
              id="lineup-clip-input"
              type="file"
              accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
              className="sr-only"
              onChange={(e) => handleClipPick(e.target.files?.[0] ?? null)}
            />
          </div>

          {previewUrl ? (
            <div className="flex flex-col gap-2">
              <video
                ref={previewVideoRef}
                src={previewUrl}
                crossOrigin={
                  !previewUrl.startsWith("blob:") ? "anonymous" : undefined
                }
                width={640}
                height={360}
                controls
                muted
                playsInline
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration;
                  if (Number.isFinite(dur) && dur > 0) {
                    setDurationSec(Math.round(dur * 10) / 10);
                  }
                }}
                className="aspect-video w-full rounded-lg bg-black object-contain"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="truncate font-mono">
                  {clipFile
                    ? `${clipFile.name} (${(clipFile.size / (1024 * 1024)).toFixed(1)} MB)`
                    : `Current: ${editing?.clipFilename}`}{" "}
                  {durationSec > 0 ? `· ${durationSec}s` : ""}
                </span>
                <button
                  type="button"
                  onClick={capturePosterFrame}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-brand-500/50"
                >
                  <Camera className="h-3.5 w-3.5 text-brand-400" />
                  Capture Frame as Poster
                </button>
              </div>
              {posterCapturedMsg && (
                <div className="flex items-center gap-2 text-[11px] text-emerald-300">
                  {posterPreviewUrl && (
                    <img
                      src={posterPreviewUrl}
                      alt="Captured poster preview"
                      className="h-8 w-14 rounded border border-emerald-500/40 object-cover"
                    />
                  )}
                  <span>{posterCapturedMsg}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-24 items-center justify-center rounded-xl border border-slate-800/80 bg-slate-900/70 text-xs text-slate-400">
              Select an MP4, WebM, or MOV clip (up to 100 MB, stored on Cloudflare R2)
            </div>
          )}
        </div>

        {/* Title */}
        <div className="cs2-field flex flex-col gap-1">
          <label htmlFor="lineup-title" className="text-xs font-medium text-slate-300">
            Title <span className="text-brand-400">*</span>
          </label>
          <input
            id="lineup-title"
            type="text"
            required
            minLength={2}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Window Smoke from T Spawn"
            className="h-9 rounded-xl border border-slate-800 bg-slate-950/70 px-3 text-sm text-slate-100 placeholder:text-slate-500 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
          <span className="error-msg">Error: Enter a lineup title (at least 2 characters).</span>
        </div>

        {/* Map / Side / Utility */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="cs2-field flex flex-col gap-1">
            <label htmlFor="lineup-map" className="text-xs font-medium text-slate-300">
              Map
            </label>
            <select
              id="lineup-map"
              value={map}
              onChange={(e) => setMap(e.target.value)}
              className="h-9 rounded-xl border border-slate-800 bg-slate-950/70 px-2 text-xs text-slate-100 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              {CS2_MAPS.map((m) => (
                <option key={m.id} value={m.id} className="bg-slate-900">
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="cs2-field flex flex-col gap-1">
            <label htmlFor="lineup-side" className="text-xs font-medium text-slate-300">
              Side
            </label>
            <select
              id="lineup-side"
              value={side}
              onChange={(e) => setSide(e.target.value)}
              className="h-9 rounded-xl border border-slate-800 bg-slate-950/70 px-2 text-xs text-slate-100 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              {SIDES.map((s) => (
                <option key={s} value={s} className="bg-slate-900">
                  {s} Side
                </option>
              ))}
            </select>
          </div>

          <div className="cs2-field flex flex-col gap-1">
            <label htmlFor="lineup-grenade" className="text-xs font-medium text-slate-300">
              Utility
            </label>
            <select
              id="lineup-grenade"
              value={grenade}
              onChange={(e) => setGrenade(e.target.value)}
              className="h-9 rounded-xl border border-slate-800 bg-slate-950/70 px-2 text-xs text-slate-100 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              {GRENADE_TYPES.map((g) => (
                <option key={g.id} value={g.id} className="bg-slate-900">
                  {g.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Throw Builder: Click Type + WASD / Stance + Jumpthrow */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">
              Throw Type
            </span>
            <span className="rounded-md border border-brand-500/25 bg-brand-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-300">
              {computedThrowType}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Click Type */}
            <div
              className="flex items-center gap-1"
              role="group"
              aria-label="Click type"
            >
              {CLICK_TYPES.map((ct) => {
                const active = clickType === ct;
                return (
                  <button
                    key={ct}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setClickType(ct)}
                    className={`inline-flex h-8 items-center justify-center rounded-lg border px-2.5 text-xs font-semibold transition ${
                      active
                        ? "border-brand-500/50 bg-brand-500/15 text-brand-300"
                        : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    }`}
                  >
                    {ct}
                  </button>
                );
              })}
            </div>

            <span className="hidden h-5 w-px bg-slate-800 sm:inline-block" aria-hidden="true" />

            {/* WASD Movement + Run (default) / Walk / Crouch */}
            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Movement and stance"
            >
              {MOVE_DIRECTIONS.map((dir) => {
                const active = moveDirs.includes(dir);
                return (
                  <button
                    key={dir}
                    type="button"
                    aria-pressed={active}
                    title={`${dir} (run by default)`}
                    onClick={() => toggleMoveDir(dir)}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border font-mono text-xs font-semibold transition ${
                      active
                        ? "border-brand-500/50 bg-brand-500/15 text-brand-300"
                        : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    }`}
                  >
                    {dir}
                  </button>
                );
              })}

              <button
                type="button"
                aria-pressed={stance === "walk"}
                disabled={moveDirs.length === 0}
                onClick={() =>
                  setStance((s) => (s === "walk" ? "none" : "walk"))
                }
                className={`inline-flex h-8 items-center justify-center rounded-lg border px-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  stance === "walk"
                    ? "border-brand-500/50 bg-brand-500/15 text-brand-300"
                    : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                Walk
              </button>

              <button
                type="button"
                aria-pressed={stance === "crouch"}
                onClick={() =>
                  setStance((s) => (s === "crouch" ? "none" : "crouch"))
                }
                className={`inline-flex h-8 items-center justify-center rounded-lg border px-2.5 text-xs font-semibold transition ${
                  stance === "crouch"
                    ? "border-brand-500/50 bg-brand-500/15 text-brand-300"
                    : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                Crouch
              </button>
            </div>

            <span className="hidden h-5 w-px bg-slate-800 sm:inline-block" aria-hidden="true" />

            {/* Jumpthrow */}
            <button
              type="button"
              aria-pressed={isJumpthrow}
              onClick={() => setIsJumpthrow((j) => !j)}
              className={`inline-flex h-8 items-center justify-center rounded-lg border px-2.5 text-xs font-semibold transition ${
                isJumpthrow
                  ? "border-brand-500/50 bg-brand-500/15 text-brand-300"
                  : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200"
              }`}
            >
              Jumpthrow
            </button>
          </div>
        </div>

        {/* From / To */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="cs2-field flex flex-col gap-1">
            <label htmlFor="lineup-from" className="text-xs font-medium text-slate-300">
              Stand Callout (From) <span className="text-brand-400">*</span>
            </label>
            <input
              id="lineup-from"
              type="text"
              required
              value={fromCallout}
              onChange={(e) => setFromCallout(e.target.value)}
              placeholder="e.g. T Spawn"
              className="h-9 rounded-xl border border-slate-800 bg-slate-950/70 px-3 text-sm text-slate-100 placeholder:text-slate-500 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            <span className="error-msg">Error: Stand callout is required.</span>
          </div>

          <div className="cs2-field flex flex-col gap-1">
            <label htmlFor="lineup-to" className="text-xs font-medium text-slate-300">
              Land Callout (To) <span className="text-brand-400">*</span>
            </label>
            <input
              id="lineup-to"
              type="text"
              required
              value={toCallout}
              onChange={(e) => setToCallout(e.target.value)}
              placeholder="e.g. Mid Window"
              className="h-9 rounded-xl border border-slate-800 bg-slate-950/70 px-3 text-sm text-slate-100 placeholder:text-slate-500 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            <span className="error-msg">Error: Landing callout is required.</span>
          </div>
        </div>

        {/* Notes */}
        <div className="cs2-field flex flex-col gap-1">
          <label htmlFor="lineup-notes" className="text-xs font-medium text-slate-300">
            Aim Cue & Notes
          </label>
          <textarea
            id="lineup-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Where to wedge in, exact crosshair reference, release timing..."
            className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>

        {/* Tags & Patch & setpos */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="cs2-field flex flex-col gap-1">
            <label htmlFor="lineup-tags" className="text-xs font-medium text-slate-300">
              Tags (comma separated)
            </label>
            <input
              id="lineup-tags"
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="execute, instant, mid-control"
              className="h-9 rounded-xl border border-slate-800 bg-slate-950/70 px-3 text-xs text-slate-100 placeholder:text-slate-500 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="cs2-field flex flex-col gap-1">
            <label htmlFor="lineup-patch" className="text-xs font-medium text-slate-300">
              Verified Patch
            </label>
            <input
              id="lineup-patch"
              type="text"
              value={verifiedPatch}
              onChange={(e) => setVerifiedPatch(e.target.value)}
              placeholder="CS2 2026"
              className="h-9 rounded-xl border border-slate-800 bg-slate-950/70 px-3 text-xs text-slate-100 placeholder:text-slate-500 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </div>

        <div className="cs2-field flex flex-col gap-1">
          <label htmlFor="lineup-setpos" className="text-xs font-medium text-slate-300">
            Practice Console Command (optional)
          </label>
          <input
            id="lineup-setpos"
            type="text"
            value={setpos}
            onChange={(e) => setSetpos(e.target.value)}
            placeholder="setpos 0 0 0; setang 0 0 0"
            className="h-9 rounded-xl border border-slate-800 bg-slate-950/70 px-3 font-mono text-xs text-slate-100 placeholder:text-slate-500 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>

        {/* Footer Buttons */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="h-9 rounded-xl border border-slate-800 bg-slate-800/70 px-4 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white shadow-lg shadow-brand-950/50 transition hover:bg-brand-500 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {submitting
              ? uploadStatus || "Saving..."
              : editing
                ? "Save Changes"
                : "Upload & Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
