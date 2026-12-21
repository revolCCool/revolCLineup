"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Plus } from "lucide-react";
import type { Lineup, LineupListResponse } from "@/lib/types";
import type { SortOption } from "@/lib/constants";
import { FilterBar } from "./FilterBar";
import { LineupCard } from "./LineupCard";
import { ClipPlayerModal } from "./ClipPlayerModal";
import { LineupFormModal } from "./LineupFormModal";

interface LineupAggregatorProps {
  initialData: LineupListResponse;
  initialParams: {
    q: string;
    map: string;
    side: string;
    grenade: string;
    favorites: boolean;
    sort: SortOption;
  };
}

export function LineupAggregator({
  initialData,
  initialParams,
}: LineupAggregatorProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const firstRenderRef = useRef(true);

  const [q, setQ] = useState(initialParams.q);
  const [map, setMap] = useState(initialParams.map);
  const [side, setSide] = useState(initialParams.side);
  const [grenade, setGrenade] = useState(initialParams.grenade);
  const [favoritesOnly, setFavoritesOnly] = useState(initialParams.favorites);
  const [sort, setSort] = useState<SortOption>(initialParams.sort);

  const [items, setItems] = useState<Lineup[]>(initialData.items);
  const [total, setTotal] = useState<number>(initialData.total);
  const [mapCounts, setMapCounts] = useState<Record<string, number>>(
    initialData.mapCounts
  );
  const [loading, setLoading] = useState(false);

  const [activeLineup, setActiveLineup] = useState<Lineup | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingLineup, setEditingLineup] = useState<Lineup | null>(null);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(
        q.trim() ||
          map !== "all" ||
          side !== "all" ||
          grenade !== "all" ||
          favoritesOnly
      ),
    [q, map, side, grenade, favoritesOnly]
  );

  const fetchLineups = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (map !== "all") params.set("map", map);
    if (side !== "all") params.set("side", side);
    if (grenade !== "all") params.set("grenade", grenade);
    if (favoritesOnly) params.set("favorites", "true");
    if (sort !== "favorites") params.set("sort", sort);

    const qs = params.toString();
    const nextUrl = qs ? `/?${qs}` : "/";
    window.history.replaceState(null, "", nextUrl);

    setLoading(true);
    try {
      const res = await fetch(`/api/lineups${qs ? `?${qs}` : ""}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as LineupListResponse;
      setItems(data.items);
      setTotal(data.total);
      setMapCounts(data.mapCounts);
    } finally {
      setLoading(false);
    }
  }, [q, map, side, grenade, favoritesOnly, sort]);

  // Debounce search text queries; fetch immediately on filter changes
  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      fetchLineups();
    }, q ? 120 : 0);
    return () => clearTimeout(timer);
  }, [fetchLineups, q]);

  // Keyboard shortcuts: / or Ctrl+K focuses search, Esc clears when focused
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeLineup || formOpen) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === "/" && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === "Escape" && target === searchInputRef.current && q) {
        setQ("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeLineup, formOpen, q]);

  const handleToggleFavorite = async (lineup: Lineup) => {
    const nextFav = !lineup.isFavorite;
    setItems((prev) =>
      prev.map((item) =>
        item.id === lineup.id ? { ...item, isFavorite: nextFav } : item
      )
    );
    setActiveLineup((prev) =>
      prev && prev.id === lineup.id ? { ...prev, isFavorite: nextFav } : prev
    );

    const res = await fetch(`/api/lineups/${lineup.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavorite: nextFav }),
    });

    if (!res.ok) {
      // Revert on failure
      fetchLineups();
      return;
    }

    if (favoritesOnly && !nextFav) {
      fetchLineups();
    }
  };

  const handleDelete = async (lineup: Lineup) => {
    const res = await fetch(`/api/lineups/${lineup.id}`, { method: "DELETE" });
    if (res.ok) {
      setActiveLineup(null);
      await fetchLineups();
    }
  };

  const handleResetFilters = () => {
    setQ("");
    setMap("all");
    setSide("all");
    setGrenade("all");
    setFavoritesOnly(false);
    setSort("favorites");
  };

  return (
    <div className="min-h-dvh">
      <FilterBar
        q={q}
        map={map}
        side={side}
        grenade={grenade}
        favoritesOnly={favoritesOnly}
        sort={sort}
        mapCounts={mapCounts}
        totalResults={total}
        hasActiveFilters={hasActiveFilters}
        searchInputRef={searchInputRef}
        onSearchChange={setQ}
        onMapChange={setMap}
        onSideChange={setSide}
        onGrenadeChange={setGrenade}
        onFavoritesToggle={() => setFavoritesOnly((v) => !v)}
        onSortChange={setSort}
        onResetFilters={handleResetFilters}
        onAddClick={() => {
          setEditingLineup(null);
          setFormOpen(true);
        }}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {items.length > 0 ? (
          <div
            className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 transition-opacity ${
              loading ? "opacity-70" : "opacity-100"
            }`}
          >
            {items.map((lineup, idx) => (
              <LineupCard
                key={lineup.id}
                lineup={lineup}
                index={idx}
                onOpen={setActiveLineup}
                onToggleFavorite={handleToggleFavorite}
              />
            ))}
          </div>
        ) : (
          <div className="mx-auto mt-12 flex max-w-md flex-col items-center rounded-3xl border border-slate-800 bg-slate-900 px-6 py-12 text-center shadow-2xl">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-500/25 bg-slate-950/90 text-brand-400">
              <Crosshair className="h-6 w-6" />
            </div>
            <h2 className="text-base font-semibold text-white">
              No lineups match your filters
            </h2>
            <p className="mt-1.5 text-xs text-slate-400">
              Try clearing a filter, searching a callout name like{" "}
              <span className="font-mono text-slate-300">window</span> or{" "}
              <span className="font-mono text-slate-300">coffins</span>, or
              upload a new MP4 clip.
            </p>
            <div className="mt-5 flex items-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="h-9 rounded-xl border border-slate-700/80 bg-slate-800/70 px-4 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 hover:text-white"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingLineup(null);
                  setFormOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-xs font-semibold text-white shadow-lg shadow-brand-950/50 transition hover:bg-brand-500"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                Add Lineup
              </button>
            </div>
          </div>
        )}
      </main>

      <ClipPlayerModal
        lineup={activeLineup}
        onClose={() => setActiveLineup(null)}
        onToggleFavorite={handleToggleFavorite}
        onEdit={(lineup) => {
          setActiveLineup(null);
          setEditingLineup(lineup);
          setFormOpen(true);
        }}
        onDelete={handleDelete}
      />

      <LineupFormModal
        open={formOpen}
        editing={editingLineup}
        onClose={() => {
          setFormOpen(false);
          setEditingLineup(null);
        }}
        onSaved={(saved) => {
          setFormOpen(false);
          setEditingLineup(null);
          setActiveLineup(saved);
          fetchLineups();
        }}
      />
    </div>
  );
}
