"use client";

import { useEffect, useRef, useState } from "react";
import { Play, ArrowRight } from "lucide-react";
import type { Lineup } from "@/lib/types";
import { GRENADE_BY_ID, MAP_BY_ID } from "@/lib/constants";
import { getMediaUrl } from "@/lib/media";

interface LineupCardProps {
  lineup: Lineup;
  index: number;
  onOpen: (lineup: Lineup) => void;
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
}: LineupCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isHoveringRef = useRef(false);
  const [isHovering, setIsHovering] = useState(false);
  const [hasHovered, setHasHovered] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);

  const mapInfo = MAP_BY_ID[lineup.map];
  const utilInfo = GRENADE_BY_ID[lineup.grenade];
  const clipUrl = getMediaUrl(lineup.clipFilename);
  const posterUrl = getMediaUrl(lineup.posterFilename);
  const shouldLazyLoad = index >= 4;

  const stopPreview = () => {
    isHoveringRef.current = false;
    setIsHovering(false);
    setIsVideoPlaying(false);
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = 0;
  };

  useEffect(() => {
    if (!isHovering || !hasHovered) return;
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    v.play().catch(() => {
      // Ignore autoplay rejections
    });
  }, [isHovering, hasHovered]);

  const handleMouseEnter = () => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    isHoveringRef.current = true;
    setIsHovering(true);
    setHasHovered(true);
  };

  const handleMouseLeave = () => {
    stopPreview();
  };

  const handleOpen = () => {
    stopPreview();
    onOpen(lineup);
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
        onClick={handleOpen}
        className="relative aspect-video w-full overflow-hidden bg-slate-950 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        aria-label={`Play clip: ${lineup.title}`}
      >
        {posterUrl ? (
          <>
            <img
              src={posterUrl}
              alt=""
              width={640}
              height={360}
              decoding="async"
              {...(shouldLazyLoad ? { loading: "lazy" } : {})}
              className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
            />
            {hasHovered && (
              <video
                ref={videoRef}
                src={clipUrl}
                width={640}
                height={360}
                muted
                loop
                playsInline
                preload="auto"
                onPlaying={(e) => {
                  if (isHoveringRef.current) {
                    setIsVideoPlaying(true);
                  } else {
                    e.currentTarget.pause();
                    e.currentTarget.currentTime = 0;
                    setIsVideoPlaying(false);
                  }
                }}
                onPause={() => setIsVideoPlaying(false)}
                className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition duration-200 group-hover:scale-[1.02] ${
                  isHovering && isVideoPlaying ? "opacity-100" : "opacity-0"
                }`}
              />
            )}
          </>
        ) : (
          <video
            ref={videoRef}
            src={clipUrl}
            width={640}
            height={360}
            muted
            loop
            playsInline
            preload={shouldLazyLoad ? "none" : "metadata"}
            {...(shouldLazyLoad ? ({ loading: "lazy" } as Record<string, string>) : {})}
            onPlaying={(e) => {
              if (isHoveringRef.current) {
                setIsVideoPlaying(true);
              } else {
                e.currentTarget.pause();
                e.currentTarget.currentTime = 0;
                setIsVideoPlaying(false);
              }
            }}
            onPause={() => setIsVideoPlaying(false)}
            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
          />
        )}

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
            isVideoPlaying ? "opacity-0" : "opacity-0 group-hover:opacity-100"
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
          <span
            title={lineup.throwType}
            className="max-w-[65%] truncate rounded-md border border-brand-500/25 bg-slate-950/85 px-1.5 py-0.5 font-mono text-[10px] text-brand-300"
          >
            {lineup.throwType}
          </span>
        </div>
      </button>

      {/* Card Body */}
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={handleOpen}
            className="line-clamp-2 text-left text-sm font-semibold leading-snug text-white transition hover:text-brand-300 focus:outline-none focus-visible:underline"
          >
            {lineup.title}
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
