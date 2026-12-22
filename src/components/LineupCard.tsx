import { memo, useEffect, useRef } from "react";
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

export const LineupCard = memo(function LineupCard({
  lineup,
  index,
  onOpen,
}: LineupCardProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const mapInfo = MAP_BY_ID[lineup.map];
  const utilInfo = GRENADE_BY_ID[lineup.grenade];
  const posterUrl = getMediaUrl(lineup.posterFilename);
  const shouldLazyLoad = index >= 4;

  // Release image element reference immediately when card scrolls out of the virtual window
  useEffect(() => {
    return () => {
      if (imgRef.current) {
        imgRef.current.src = "";
      }
    };
  }, []);

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-sm transition-colors duration-150 hover:border-brand-500/60 hover:bg-slate-900/95">
      {/* Thumbnail Area (Click to play — zero hover video decoding) */}
      <button
        type="button"
        onClick={() => onOpen(lineup)}
        className="relative aspect-video w-full shrink-0 overflow-hidden bg-slate-950 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        aria-label={`Play clip: ${lineup.title}`}
      >
        {posterUrl ? (
          <img
            ref={imgRef}
            src={posterUrl}
            alt=""
            width={640}
            height={360}
            decoding="async"
            loading={shouldLazyLoad ? "lazy" : "eager"}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-950 text-slate-600">
            <span
              className="mr-2 h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: mapInfo?.accent || "#22bec4" }}
            />
            <span className="font-mono text-[11px] uppercase">
              {mapInfo?.shortCode || lineup.map}
            </span>
          </div>
        )}

        {/* Top Badges */}
        <div className="pointer-events-none absolute inset-x-2 top-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${
                lineup.side === "T"
                  ? "border-amber-400/40 bg-amber-950/95 text-amber-300"
                  : "border-sky-400/40 bg-sky-950/95 text-sky-300"
              }`}
            >
              {lineup.side}
            </span>
            {utilInfo && (
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${utilInfo.borderClass} bg-slate-950/92 ${utilInfo.textClass}`}
              >
                {utilInfo.label}
              </span>
            )}
          </div>

          <span className="rounded border border-slate-700/80 bg-slate-950/92 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-200">
            {formatDuration(lineup.durationSec)}
          </span>
        </div>

        {/* Center Play Indicator */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition-opacity group-hover:opacity-100">
          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-brand-400/50 bg-slate-950/90 text-brand-400 shadow-lg">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>

        {/* Bottom Map Accent Strip */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/85 via-black/35 to-transparent px-2.5 pt-6 pb-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-100 uppercase">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: mapInfo?.accent || "#22bec4" }}
            />
            {mapInfo?.label || lineup.map}
          </span>
          <span
            title={lineup.throwType}
            className="max-w-[65%] truncate rounded-md border border-brand-500/25 bg-slate-950/92 px-1.5 py-0.5 font-mono text-[10px] text-brand-300"
          >
            {lineup.throwType}
          </span>
        </div>
      </button>

      {/* Fixed-height Card Body for exact row virtualization */}
      <div className="flex h-[120px] flex-col gap-1.5 overflow-hidden p-3">
        <button
          type="button"
          onClick={() => onOpen(lineup)}
          className="line-clamp-2 h-10 text-left text-sm font-semibold leading-snug text-white transition hover:text-brand-300 focus:outline-none focus-visible:underline"
        >
          {lineup.title}
        </button>

        <div className="flex h-4 items-center gap-1.5 text-xs text-slate-400">
          <span className="truncate font-medium text-slate-300">
            {lineup.fromCallout}
          </span>
          <ArrowRight className="h-3 w-3 shrink-0 text-brand-400" />
          <span className="truncate font-medium text-slate-200">
            {lineup.toCallout}
          </span>
        </div>

        <div className="mt-auto flex h-6 flex-wrap gap-1 overflow-hidden pt-0.5">
          {lineup.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 ring-1 ring-slate-800"
            >
              #{tag}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
});
