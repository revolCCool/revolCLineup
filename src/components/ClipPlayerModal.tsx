import { useEffect, useRef, useState } from "react";
import {
  X,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Repeat,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  Pencil,
  Trash2,
  Copy,
  Check,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import type { Lineup } from "@/lib/types";
import { GRENADE_BY_ID, MAP_BY_ID, PLAYBACK_SPEEDS } from "@/lib/constants";
import { getMediaUrl } from "@/lib/media";

interface ClipPlayerModalProps {
  lineup: Lineup | null;
  onClose: () => void;
  onEdit: (lineup: Lineup) => void;
  onDelete: (lineup: Lineup) => Promise<void>;
}

const ZOOM_LEVELS = [1, 2, 3] as const;

export function ClipPlayerModal({
  lineup,
  onClose,
  onEdit,
  onDelete,
}: ClipPlayerModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isLooping, setIsLooping] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [copiedSetpos, setCopiedSetpos] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Sync native <dialog> open/close state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (lineup) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setSpeed(1);
      setIsLooping(true);
      setCopiedSetpos(false);
      setConfirmDelete(false);
      setDeleting(false);
      setCurrentTime(0);
      setDuration(lineup.durationSec || 0);

      if (!dialog.open) {
        dialog.showModal();
      }

      const v = videoRef.current;
      if (v) {
        v.playbackRate = 1;
        v.currentTime = 0;
        const prefersReduced =
          typeof window !== "undefined" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!prefersReduced) {
          v.play()
            .then(() => setIsPlaying(true))
            .catch(() => setIsPlaying(false));
        } else {
          setIsPlaying(false);
        }
      }
    } else {
      const v = videoRef.current;
      if (v) {
        v.pause();
        v.removeAttribute("src");
        v.load();
      }
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [lineup]);

  // Explicitly release video decoder/buffer on unmount
  useEffect(() => {
    return () => {
      const v = videoRef.current;
      if (v) {
        v.pause();
        v.removeAttribute("src");
        v.load();
      }
    };
  }, []);

  // Apply playbackRate when speed changes
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed]);

  // Keyboard shortcuts while player is open
  useEffect(() => {
    if (!lineup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      const v = videoRef.current;
      if (!v) return;

      if (e.code === "Space") {
        e.preventDefault();
        if (v.paused) {
          v.play().catch(() => {});
        } else {
          v.pause();
        }
      } else if (e.key === ",") {
        e.preventDefault();
        v.pause();
        v.currentTime = Math.max(0, v.currentTime - 1 / 30);
      } else if (e.key === ".") {
        e.preventDefault();
        v.pause();
        v.currentTime = Math.min(v.duration || 999, v.currentTime + 1 / 30);
      } else if (e.key.toLowerCase() === "z") {
        e.preventDefault();
        setZoom((prev) => {
          const idx = ZOOM_LEVELS.indexOf(prev as (typeof ZOOM_LEVELS)[number]);
          const next = ZOOM_LEVELS[(idx + 1) % ZOOM_LEVELS.length];
          if (next === 1) setPan({ x: 0, y: 0 });
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lineup]);

  const cycleZoom = () => {
    setZoom((prev) => {
      const idx = ZOOM_LEVELS.indexOf(prev as (typeof ZOOM_LEVELS)[number]);
      const next = ZOOM_LEVELS[(idx + 1) % ZOOM_LEVELS.length];
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const stepFrame = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = Math.max(
      0,
      Math.min(v.duration || 999, v.currentTime + delta * (1 / 30))
    );
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current || zoom <= 1) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const maxOffset = (zoom - 1) * 180;
    setPan({
      x: Math.max(-maxOffset, Math.min(maxOffset, dragStartRef.current.px + dx)),
      y: Math.max(-maxOffset, Math.min(maxOffset, dragStartRef.current.py + dy)),
    });
  };

  const handleStagePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const copySetpos = async () => {
    if (!lineup?.setpos) return;
    try {
      await navigator.clipboard.writeText(lineup.setpos);
      setCopiedSetpos(true);
      setTimeout(() => setCopiedSetpos(false), 1800);
    } catch {
      // Fallback if clipboard API blocked
    }
  };

  const handleDeleteConfirm = async () => {
    if (!lineup) return;
    setDeleting(true);
    try {
      await onDelete(lineup);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const mapInfo = lineup ? MAP_BY_ID[lineup.map] : null;
  const utilInfo = lineup ? GRENADE_BY_ID[lineup.grenade] : null;
  const clipUrl = lineup ? getMediaUrl(lineup.clipFilename) : undefined;
  const posterUrl = lineup ? getMediaUrl(lineup.posterFilename) : undefined;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="player-modal-title"
      onClose={() => {
        const dialog = dialogRef.current;
        if (dialog) dialog.returnValue = "";
        const v = videoRef.current;
        if (v) {
          v.pause();
          v.removeAttribute("src");
          v.load();
        }
        onClose();
      }}
      className="w-[min(97vw,1080px)] max-h-[calc(100dvh-1rem)] overflow-y-auto md:overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
    >
      {lineup && (
        <div className="flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-3.5 py-2 lg:px-5 lg:py-3">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: mapInfo?.accent || "#22bec4" }}
              />
              <h1
                id="player-modal-title"
                className="truncate text-sm font-bold text-white lg:text-lg"
              >
                {lineup.title}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close player"
              className="shrink-0 rounded-xl border border-slate-800 bg-slate-950/70 p-1.5 text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body: Video + Details */}
          <div className="grid min-h-0 grid-cols-1 md:grid-cols-[minmax(0,1fr)_248px] lg:grid-cols-[minmax(0,1fr)_310px]">
            {/* Video Stage */}
            <div className="flex min-h-0 flex-col bg-slate-950">
              <div className="flex min-h-0 flex-1 items-center justify-center bg-black">
                <div
                  className={`relative aspect-[4/3] w-[min(100%,calc((100dvh-8.25rem)*4/3))] overflow-hidden bg-black select-none ${
                    zoom > 1
                      ? isDragging
                        ? "cursor-grabbing"
                        : "cursor-grab"
                      : "cursor-pointer"
                  }`}
                  onClick={() => {
                    if (zoom === 1) togglePlay();
                  }}
                  onPointerDown={handleStagePointerDown}
                  onPointerMove={handleStagePointerMove}
                  onPointerUp={handleStagePointerUp}
                  onPointerCancel={handleStagePointerUp}
                >
                  <video
                    ref={videoRef}
                    src={clipUrl}
                    poster={posterUrl}
                    width={1280}
                    height={960}
                    loop={isLooping}
                    muted={isMuted}
                    playsInline
                    preload="auto"
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onTimeUpdate={(e) =>
                      setCurrentTime(e.currentTarget.currentTime)
                    }
                    onLoadedMetadata={(e) =>
                      setDuration(e.currentTarget.duration || lineup.durationSec)
                    }
                    className="h-full w-full object-cover transition-transform duration-100"
                    style={{
                      transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    }}
                  />

                  {zoom > 1 && (
                    <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-brand-500/35 bg-slate-950/85 px-2 py-0.5 font-mono text-[11px] text-brand-300">
                      {zoom}x Zoom · Drag to pan
                    </div>
                  )}
                </div>
              </div>

              {/* Controls Bar */}
              <div className="flex shrink-0 flex-col gap-1.5 border-t border-slate-800 bg-slate-950/70 px-2.5 py-2 lg:gap-2 lg:px-4 lg:py-2.5">
                {/* Scrubber */}
                <div className="flex items-center gap-2 lg:gap-3">
                  <span className="w-9 font-mono text-[11px] tabular-nums text-slate-400">
                    {currentTime.toFixed(1)}s
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={duration || 1}
                    step={0.03}
                    value={Math.min(currentTime, duration || 1)}
                    onChange={(e) => {
                      const t = Number.parseFloat(e.target.value);
                      if (videoRef.current) videoRef.current.currentTime = t;
                      setCurrentTime(t);
                    }}
                    aria-label="Seek clip timeline"
                    className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-slate-800 accent-brand-500"
                  />
                  <span className="w-9 text-right font-mono text-[11px] tabular-nums text-slate-400">
                    {(duration || 0).toFixed(1)}s
                  </span>
                </div>

                {/* Action Row */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={togglePlay}
                      aria-label={isPlaying ? "Pause" : "Play"}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-200 transition hover:border-brand-500/60 hover:bg-slate-800 hover:text-white lg:h-8 lg:w-8"
                    >
                      {isPlaying ? (
                        <Pause className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                      ) : (
                        <Play className="ml-0.5 h-3.5 w-3.5 fill-current lg:h-4 lg:w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => stepFrame(-1)}
                      title="Previous frame (,)"
                      aria-label="Step back one frame"
                      className="inline-flex h-7 items-center rounded-lg border border-slate-800 bg-slate-900 px-1.5 font-mono text-[10px] text-slate-200 transition hover:border-brand-500/60 hover:bg-slate-800 hover:text-white lg:h-8 lg:px-2 lg:text-[11px]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      1f
                    </button>
                    <button
                      type="button"
                      onClick={() => stepFrame(1)}
                      title="Next frame (.)"
                      aria-label="Step forward one frame"
                      className="inline-flex h-7 items-center rounded-lg border border-slate-800 bg-slate-900 px-1.5 font-mono text-[10px] text-slate-200 transition hover:border-brand-500/60 hover:bg-slate-800 hover:text-white lg:h-8 lg:px-2 lg:text-[11px]"
                    >
                      1f
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      aria-label={isMuted ? "Unmute" : "Mute"}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-200 transition hover:border-brand-500/60 hover:bg-slate-800 hover:text-white lg:h-8 lg:w-8"
                    >
                      {isMuted ? (
                        <VolumeX className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsLooping((l) => !l)}
                      aria-pressed={isLooping}
                      aria-label="Toggle loop"
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition lg:h-8 lg:w-8 ${
                        isLooping
                          ? "border-brand-500/40 bg-brand-500/15 text-brand-300"
                          : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:bg-slate-800 hover:text-white"
                      }`}
                    >
                      <Repeat className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Speed & Crosshair Zoom */}
                  <div className="flex items-center gap-1.5">
                    <div
                      className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5"
                      role="group"
                      aria-label="Playback speed"
                    >
                      {PLAYBACK_SPEEDS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSpeed(s)}
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums transition lg:py-1 ${
                            speed === s
                              ? "bg-brand-600 text-white"
                              : "text-slate-400 hover:text-slate-100"
                          }`}
                        >
                          {s}x
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={cycleZoom}
                      title="Crosshair zoom (Z)"
                      className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 font-mono text-[11px] font-semibold transition lg:h-8 lg:px-2.5 ${
                        zoom > 1
                          ? "border-brand-500/50 bg-brand-500/15 text-brand-300"
                          : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:bg-slate-800 hover:text-white"
                      }`}
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                      {zoom}x
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Metadata Sidebar */}
            <aside className="flex min-h-0 flex-col gap-2.5 border-t border-slate-800 bg-slate-900 p-3 md:border-t-0 md:border-l lg:gap-4 lg:p-4">
              {/* Key Badges */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase lg:text-[11px] ${
                    lineup.side === "T"
                      ? "border-amber-400/40 bg-amber-500/15 text-amber-300"
                      : "border-sky-400/40 bg-sky-500/15 text-sky-300"
                  }`}
                >
                  {lineup.side} Side
                </span>
                {utilInfo && (
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-semibold lg:text-[11px] ${utilInfo.borderClass} ${utilInfo.bgClass} ${utilInfo.textClass}`}
                  >
                    {utilInfo.label}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  {lineup.verifiedPatch}
                </span>
              </div>

              {/* Route */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 lg:p-3">
                <div className="mb-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  Callout Route
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white lg:gap-2 lg:text-sm">
                  <span className="truncate">{lineup.fromCallout}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-brand-400 lg:h-4 lg:w-4" />
                  <span className="truncate">{lineup.toCallout}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-xs">
                  <span className="text-slate-400">Throw</span>
                  <span className="rounded-md border border-brand-500/25 bg-brand-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-brand-300 lg:text-[11px]">
                    {lineup.throwType}
                  </span>
                </div>
              </div>

              {/* Tags */}
              {lineup.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {lineup.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 ring-1 ring-slate-800 lg:px-2"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Console Command Copy */}
              {lineup.setpos && (
                <div>
                  <div className="mb-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    Practice Console Command
                  </div>
                  <button
                    type="button"
                    onClick={copySetpos}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-left font-mono text-[10px] text-slate-300 transition hover:border-brand-500/50 hover:text-brand-200 lg:py-2"
                  >
                    <span className="truncate">{lineup.setpos}</span>
                    {copiedSetpos ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                  </button>
                </div>
              )}

              {/* Actions */}
              <div className="mt-auto flex items-center gap-2 pt-1">
                {confirmDelete ? (
                  <>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleDeleteConfirm}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-60 lg:h-9"
                    >
                      {deleting ? "Deleting..." : "Confirm Delete"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-xl border border-slate-800 bg-slate-800/70 px-2.5 text-xs font-medium text-slate-200 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white lg:h-9"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onEdit(lineup)}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-800/70 px-3 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white lg:h-9"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex h-8 items-center justify-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 lg:h-9"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}
    </dialog>
  );
}
