"use client";

import { useRef, useState } from "react";
import { Star, Play, ArrowRight } from "lucide-react";
import type { Lineup } from "@/lib/types";
import { GRENADE_BY_ID, MAP_BY_ID } from "@/lib/constants";
import { getMediaUrl } from "@/lib/media";

interface LineupCardProps {
  lineup: Lineup;
  index: number;
  onOpen: (lineup: Lineup) => void;
  onToggleFavorite: (lineup: Lineup) => void;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function LineupCard({
  lineup,
  index,
  onOpen,
  onToggleFavorite,
}: LineupCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isHovering, setIsHovering] = useState(false);

  const mapInfo = MAP_BY_ID[lineup.map];
  const utilInfo = GRENADE_BY_ID[lineup.grenade];
  const clipUrl = getMediaUrl(lineup.clipFilename);
  const posterUrl = getMediaUrl(lineup.posterFilename);
  const shouldLazyLoad = index >= 4;

  const handleMouseEnter = () => {
    setIsHovering(true);
    const v = videoRef.current;
    if (!v) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    v.play().catch(() => {
      // Ignore autoplay rejections
    });
  };

  const handleMouseLeave = () => {
    setIsHovering(false);
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = 0;
  };

  return (
    <article
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-sm transition duration-150 hover:border-brand-500/60 hover:bg-slate-900/95"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Video Preview Area */}
      <button
        type="button"
        onClick={() => onOpen(lineup)}
        className="relative aspect-video w-full overflow-hidden bg-slate-950 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        aria-label={`Play clip: ${lineup.title}`}
      >
        <video
          ref={videoRef}
          src={clipUrl}
          poster={posterUrl}
          width={640}
          height={360}
          muted
          loop
          playsInline
          preload={shouldLazyLoad ? "none" : "metadata"}
          {...(shouldLazyLoad ? ({ loading: "lazy" } as Record<string, string>) : {})}
          className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
        />

        {/* Top Badges */}
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase backdrop-blur-sm ${
                lineup.side === "T"
                  ? "border-amber-400/40 bg-amber-950/75 text-amber-300"
                  : "border-sky-400/40 bg-sky-950/75 text-sky-300"
              }`}
            >
              {lineup.side}
            </span>
            {utilInfo && (
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm ${utilInfo.borderClass} bg-slate-950/75 ${utilInfo.textClass}`}
              >
                {utilInfo.label}
              </span>
            )}
          </div>

          <span className="rounded border border-slate-700/80 bg-slate-950/85 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-200 backdrop-blur-sm">
            {formatDuration(lineup.durationSec)}
          </span>
        </div>

        {/* Center Play Indicator */}
        <div
          className={`pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 transition-opacity ${
            isHovering ? "opacity-0" : "opacity-0 group-hover:opacity-100"
          }`}
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-brand-400/50 bg-slate-950/85 text-brand-400 shadow-lg">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>

        {/* Bottom Map Accent Strip */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/80 via-black/30 to-transparent px-2.5 pt-6 pb-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-100 uppercase">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: mapInfo?.accent || "#22bec4" }}
            />
            {mapInfo?.label || lineup.map}
          </span>
          <span className="rounded-md border border-brand-500/25 bg-slate-950/85 px-1.5 py-0.5 font-mono text-[10px] text-brand-300">
            {lineup.throwType}
          </span>
        </div>
      </button>

      {/* Card Body */}
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpen(lineup)}
            className="line-clamp-2 text-left text-sm font-semibold leading-snug text-white transition hover:text-brand-300 focus:outline-none focus-visible:underline"
          >
            {lineup.title}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(lineup);
            }}
            aria-label={
              lineup.isFavorite ? "Remove from saved lineups" : "Save lineup"
            }
            aria-pressed={lineup.isFavorite}
            className={`shrink-0 rounded-md p-1 transition ${
              lineup.isFavorite
                ? "text-amber-400 hover:bg-amber-500/10"
                : "text-slate-500 hover:bg-slate-800 hover:text-slate-200"
            }`}
          >
            <Star
              className={`h-4 w-4 ${lineup.isFavorite ? "fill-amber-400" : ""}`}
            />
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <span className="truncate font-medium text-slate-300">
            {lineup.fromCallout}
          </span>
          <ArrowRight className="h-3 w-3 shrink-0 text-brand-400" />
          <span className="truncate font-medium text-slate-200">
            {lineup.toCallout}
          </span>
        </div>

        {lineup.tags.length > 0 && (
          <div className="mt-auto flex flex-wrap gap-1 pt-1">
            {lineup.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 ring-1 ring-slate-800"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
