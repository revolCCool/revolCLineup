import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  Search,
  Plus,
  X,
  RotateCcw,
  Crosshair,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  CS2_MAPS,
  GRENADE_TYPES,
  SIDES,
  type SortOption,
} from "@/lib/constants";

interface FilterBarProps {
  q: string;
  map: string;
  side: string;
  grenade: string;
  sort: SortOption;
  mapCounts: Record<string, number>;
  totalResults: number;
  hasActiveFilters: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSearchChange: (val: string) => void;
  onMapChange: (val: string) => void;
  onSideChange: (val: string) => void;
  onGrenadeChange: (val: string) => void;
  onSortChange: (val: SortOption) => void;
  onResetFilters: () => void;
  onAddClick: () => void;
}

export function FilterBar({
  q,
  map,
  side,
  grenade,
  sort,
  mapCounts,
  totalResults,
  hasActiveFilters,
  searchInputRef,
  onSearchChange,
  onMapChange,
  onSideChange,
  onGrenadeChange,
  onSortChange,
  onResetFilters,
  onAddClick,
}: FilterBarProps) {
  const mapStripRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateMapScroll = useCallback(() => {
    const el = mapStripRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 1);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    const el = mapStripRef.current;
    if (!el) return;

    updateMapScroll();

    const onScroll = () => updateMapScroll();
    const onWheel = (e: WheelEvent) => {
      if (
        el.scrollWidth > el.clientWidth &&
        Math.abs(e.deltaY) > Math.abs(e.deltaX) &&
        e.deltaY !== 0
      ) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };

    const observer = new ResizeObserver(() => updateMapScroll());
    observer.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onWheel);
    };
  }, [updateMapScroll, mapCounts]);

  const scrollMapStrip = (dir: -1 | 1) => {
    mapStripRef.current?.scrollBy({ left: dir * 200, behavior: "smooth" });
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-900/90 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Top Row: Brand, Search, Actions */}
        <div className="flex flex-wrap items-center gap-3 py-3">
          <div className="flex items-center gap-2.5 pr-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-brand-500/25 bg-slate-950/90 text-brand-400 shadow-sm">
              <Crosshair className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-wide text-white">
                CS2 LINEUPS
              </div>
              <div className="font-mono text-[10px] tracking-widest text-brand-400 uppercase">
                Desktop Vault · Alt+L
              </div>
            </div>
          </div>

          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="search"
              value={q}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search mirage window, coffins, ct spawn..."
              aria-label="Search CS2 lineups"
              className="h-10 w-full rounded-xl border border-slate-800 bg-slate-950/70 pr-20 pl-9 text-sm text-slate-100 placeholder:text-slate-500 transition focus:bg-slate-950 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
              {q ? (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="hidden rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline-block">
                  /
                </kbd>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAddClick}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 text-xs font-semibold text-white shadow-lg shadow-brand-950/50 transition hover:bg-brand-500 active:scale-[0.99]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add Lineup</span>
            </button>
          </div>
        </div>

        {/* Map Tabs */}
        <div className="relative flex min-w-0 items-center pb-1.5">
          {canScrollLeft && (
            <div className="inset-y-0 left-0 z-10 flex items-center bg-gradient-to-r from-slate-900 via-slate-900/95 to-transparent pr-3 pb-1.5 absolute">
              <button
                type="button"
                onClick={() => scrollMapStrip(-1)}
                aria-label="Scroll maps left"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 bg-slate-950/90 text-slate-300 shadow-sm transition hover:border-brand-500/50 hover:text-white"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div
            ref={mapStripRef}
            className="map-scroller flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 pb-1.5"
          >
            <button
              type="button"
              onClick={(e) => {
                onMapChange("all");
                e.currentTarget.scrollIntoView({
                  behavior: "smooth",
                  block: "nearest",
                  inline: "nearest",
                });
              }}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                map === "all"
                  ? "bg-brand-500/15 text-brand-300 ring-1 ring-brand-500/40"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
              }`}
            >
              All Maps{" "}
              <span className="ml-1 font-mono text-[10px] tabular-nums opacity-75">
                {mapCounts.all ?? 0}
              </span>
            </button>

            {CS2_MAPS.map((m) => {
              const count = mapCounts[m.id] ?? 0;
              const active = map === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={(e) => {
                    onMapChange(m.id);
                    e.currentTarget.scrollIntoView({
                      behavior: "smooth",
                      block: "nearest",
                      inline: "nearest",
                    });
                  }}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-slate-800/90 text-white ring-1"
                      : count > 0
                        ? "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                        : "text-slate-500 hover:bg-slate-800/60 hover:text-slate-300"
                  }`}
                  style={active ? { borderColor: m.accent, boxShadow: `0 0 0 1px ${m.accent}80` } : undefined}
                >
                  <span
                    className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: m.accent, opacity: count > 0 || active ? 1 : 0.4 }}
                  />
                  {m.label}
                  <span className="ml-1.5 font-mono text-[10px] tabular-nums opacity-70">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {canScrollRight && (
            <div className="inset-y-0 right-0 z-10 flex items-center bg-gradient-to-l from-slate-900 via-slate-900/95 to-transparent pb-1.5 pl-3 absolute">
              <button
                type="button"
                onClick={() => scrollMapStrip(1)}
                aria-label="Scroll maps right"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 bg-slate-950/90 text-slate-300 shadow-sm transition hover:border-brand-500/50 hover:text-white"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Utility / Side / Sort Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 py-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Side Pills */}
            <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950/70 p-0.5">
              <button
                type="button"
                onClick={() => onSideChange("all")}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  side === "all"
                    ? "bg-slate-800 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                All Sides
              </button>
              {SIDES.map((s) => {
                const active = side === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onSideChange(active ? "all" : s)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? s === "T"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-sky-500/15 text-sky-300"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>

            {/* Grenade Pills */}
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => onGrenadeChange("all")}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  grenade === "all"
                    ? "border-brand-500/40 bg-brand-500/15 text-brand-300"
                    : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:bg-slate-800/60 hover:text-slate-200"
                }`}
              >
                All Util
              </button>
              {GRENADE_TYPES.map((g) => {
                const active = grenade === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onGrenadeChange(active ? "all" : g.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? `${g.borderClass} ${g.bgClass} ${g.textClass}`
                        : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:bg-slate-800/60 hover:text-slate-200"
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: g.color }}
                    />
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              {totalResults} {totalResults === 1 ? "clip" : "clips"}
            </span>

            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-0.5">
              <ArrowUpDown className="h-3 w-3 text-slate-400" />
              <select
                value={sort}
                onChange={(e) => onSortChange(e.target.value as SortOption)}
                aria-label="Sort lineups"
                className="bg-transparent text-[11px] font-medium text-slate-200 focus:outline-none"
              >
                <option value="newest" className="bg-slate-900">
                  Newest
                </option>
                <option value="title" className="bg-slate-900">
                  A–Z
                </option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
