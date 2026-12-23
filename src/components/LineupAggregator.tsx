import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Crosshair } from "lucide-react";
import { queryLineups } from "@/lib/api";
import type { Lineup, LineupListResponse } from "@/lib/types";
import { FilterBar } from "./FilterBar";
import { VirtualLineupGrid } from "./VirtualLineupGrid";
import { ClipPlayerModal } from "./ClipPlayerModal";
import { SettingsModal } from "./SettingsModal";

const PAGE_SIZE = 8;

interface LineupAggregatorProps {
  initialData: LineupListResponse;
  initialShortcut: string | null;
  initialParams: {
    q: string;
    map: string;
    side: string;
    grenade: string;
  };
}

export function LineupAggregator({
  initialData,
  initialShortcut,
  initialParams,
}: LineupAggregatorProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const firstRenderRef = useRef(true);
  const requestSeqRef = useRef(0);

  const [q, setQ] = useState(initialParams.q);
  const [map, setMap] = useState(initialParams.map);
  const [side, setSide] = useState(initialParams.side);
  const [grenade, setGrenade] = useState(initialParams.grenade);

  const [items, setItems] = useState<Lineup[]>(initialData.items);
  const [total, setTotal] = useState<number>(initialData.total);
  const [hasMore, setHasMore] = useState<boolean>(initialData.hasMore);
  const [mapCounts, setMapCounts] = useState<Record<string, number>>(
    initialData.mapCounts
  );
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [activeLineup, setActiveLineup] = useState<Lineup | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcut, setShortcut] = useState<string | null>(initialShortcut);

  const hasActiveFilters = useMemo(
    () =>
      Boolean(
        q.trim() ||
          map !== "all" ||
          side !== "all" ||
          grenade !== "all"
      ),
    [q, map, side, grenade]
  );

  const fetchLineups = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const data = await queryLineups({
        q: q.trim() || undefined,
        map,
        side,
        grenade,
        limit: PAGE_SIZE,
        offset: 0,
      });
      if (seq !== requestSeqRef.current) return;
      setItems(data.items);
      setTotal(data.total);
      setHasMore(data.hasMore);
      setMapCounts(data.mapCounts);
      window.scrollTo({ top: 0 });
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [q, map, side, grenade]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore) return;
    const seq = requestSeqRef.current;
    setLoadingMore(true);
    try {
      const data = await queryLineups({
        q: q.trim() || undefined,
        map,
        side,
        grenade,
        limit: PAGE_SIZE,
        offset: items.length,
      });
      if (seq !== requestSeqRef.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const next = data.items.filter((item) => !seen.has(item.id));
        return [...prev, ...next];
      });
      setTotal(data.total);
      setHasMore(data.hasMore);
      setMapCounts(data.mapCounts);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoadingMore(false);
      }
    }
  }, [loading, loadingMore, hasMore, q, map, side, grenade, items.length]);

  // Listen for global hotkey focus and hide events from Tauri backend
  useEffect(() => {
    let disposed = false;
    const unlisteners: (() => void)[] = [];

    listen("focus-search", () => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }).then((fn) => {
      if (disposed) fn();
      else unlisteners.push(fn);
    });

    listen("window-hidden", () => {
      setActiveLineup(null);
      setSettingsOpen(false);
    }).then((fn) => {
      if (disposed) fn();
      else unlisteners.push(fn);
    });

    return () => {
      disposed = true;
      for (const fn of unlisteners) fn();
    };
  }, []);

  // Debounce search text queries (30ms for local SQLite FTS5); fetch immediately on filter changes
  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      fetchLineups();
    }, q ? 30 : 0);
    return () => clearTimeout(timer);
  }, [fetchLineups, q]);

  // Keyboard shortcuts: / or Ctrl+K focuses search, Esc clears when focused
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeLineup || settingsOpen) return;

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
  }, [activeLineup, settingsOpen, q]);

  const handleResetFilters = () => {
    setQ("");
    setMap("all");
    setSide("all");
    setGrenade("all");
  };

  return (
    <div className="min-h-dvh">
      <FilterBar
        q={q}
        map={map}
        side={side}
        grenade={grenade}
        mapCounts={mapCounts}
        totalResults={total}
        hasActiveFilters={hasActiveFilters}
        searchInputRef={searchInputRef}
        onSearchChange={setQ}
        onMapChange={setMap}
        onSideChange={setSide}
        onGrenadeChange={setGrenade}
        onResetFilters={handleResetFilters}
        onSettingsClick={() => setSettingsOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {items.length > 0 ? (
          <VirtualLineupGrid
            items={items}
            total={total}
            hasMore={hasMore}
            loading={loading}
            loadingMore={loadingMore}
            onOpen={setActiveLineup}
            onLoadMore={loadMore}
          />
        ) : (
          <div className="mx-auto mt-12 flex max-w-md flex-col items-center rounded-3xl border border-slate-800 bg-slate-900 px-6 py-12 text-center shadow-2xl">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-500/25 bg-slate-950/90 text-brand-400">
              <Crosshair className="h-6 w-6" />
            </div>
            <h2 className="text-base font-semibold text-white">
              No lineups match your filters
            </h2>
            <p className="mt-1.5 text-xs text-slate-400">
              Try clearing a filter or searching a callout like{" "}
              <span className="font-mono text-slate-300">window</span>,{" "}
              <span className="font-mono text-slate-300">a site</span>, or{" "}
              <span className="font-mono text-slate-300">b exec</span>.
            </p>
            {hasActiveFilters && (
              <div className="mt-5">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="h-9 rounded-xl border border-slate-700/80 bg-slate-800/70 px-4 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 hover:text-white"
                >
                  Clear Filters
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      <ClipPlayerModal
        lineup={activeLineup}
        onClose={() => setActiveLineup(null)}
      />

      <SettingsModal
        open={settingsOpen}
        shortcut={shortcut}
        onClose={() => setSettingsOpen(false)}
        onShortcutChange={setShortcut}
      />
    </div>
  );
}
