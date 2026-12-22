import { useEffect, useMemo, useRef, useState } from "react";
import type { Lineup } from "@/lib/types";
import { LineupCard } from "./LineupCard";

const GAP = 16; // matches Tailwind gap-4
const OVERSCAN_ROWS = 1;
const CARD_BODY_ESTIMATE = 124;

function getColsForWidth(width: number): number {
  if (width >= 1280) return 4;
  if (width >= 1024) return 3;
  if (width >= 640) return 2;
  return 1;
}

interface VirtualLineupGridProps {
  items: Lineup[];
  total: number;
  hasMore: boolean;
  loading: boolean;
  loadingMore: boolean;
  onOpen: (lineup: Lineup) => void;
  onLoadMore: () => void;
}

export function VirtualLineupGrid({
  items,
  total,
  hasMore,
  loading,
  loadingMore,
  onOpen,
  onLoadMore,
}: VirtualLineupGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const measuredRowRef = useRef<HTMLDivElement | null>(null);

  const [cols, setCols] = useState<number>(() =>
    typeof window !== "undefined" ? getColsForWidth(window.innerWidth) : 2
  );
  const [containerWidth, setContainerWidth] = useState<number>(760);
  const [measuredRowHeight, setMeasuredRowHeight] = useState<number>(0);
  const [scrollState, setScrollState] = useState<{
    scrollTop: number;
    viewportHeight: number;
    containerTop: number;
  }>(() => ({
    scrollTop: typeof window !== "undefined" ? window.scrollY : 0,
    viewportHeight: typeof window !== "undefined" ? window.innerHeight : 600,
    containerTop: 180,
  }));

  // Track responsive columns & container width
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateMetrics = () => {
      setCols(getColsForWidth(window.innerWidth));
      setContainerWidth(el.clientWidth || window.innerWidth);
      const rect = el.getBoundingClientRect();
      setScrollState({
        scrollTop: window.scrollY,
        viewportHeight: window.innerHeight,
        containerTop: rect.top + window.scrollY,
      });
    };

    updateMetrics();
    const ro = new ResizeObserver(updateMetrics);
    ro.observe(el);
    window.addEventListener("resize", updateMetrics, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateMetrics);
    };
  }, []);

  // Measure actual rendered row height so spacing stays pixel-exact
  useEffect(() => {
    const rowEl = measuredRowRef.current;
    if (!rowEl) return;

    const syncHeight = () => {
      const h = Math.round(rowEl.offsetHeight);
      if (h > 0) {
        setMeasuredRowHeight((prev) => (Math.abs(prev - h) > 1 ? h : prev));
      }
    };

    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(rowEl);
    return () => ro.disconnect();
  }, [cols, containerWidth, items.length]);

  // Reset measured height when column count or width changes significantly
  useEffect(() => {
    setMeasuredRowHeight(0);
  }, [cols]);

  // rAF-throttled scroll listener
  useEffect(() => {
    let rafId: number | null = null;

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const el = containerRef.current;
        const containerTop = el
          ? el.getBoundingClientRect().top + window.scrollY
          : 180;
        setScrollState({
          scrollTop: window.scrollY,
          viewportHeight: window.innerHeight,
          containerTop,
        });
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const totalRows = Math.ceil(items.length / cols);
  const estimatedCardWidth = Math.max(
    180,
    (containerWidth - GAP * (cols - 1)) / cols
  );
  const estimatedRowHeight = Math.round((estimatedCardWidth * 9) / 16) + CARD_BODY_ESTIMATE;
  const rowHeight = measuredRowHeight > 0 ? measuredRowHeight : estimatedRowHeight;
  const rowStride = rowHeight + GAP;
  const totalHeight = totalRows > 0 ? totalRows * rowStride - GAP : 0;

  const relativeScrollTop = Math.max(
    0,
    scrollState.scrollTop - scrollState.containerTop
  );
  const visibleStartRow = Math.floor(relativeScrollTop / rowStride);
  const visibleEndRow = Math.ceil(
    (relativeScrollTop + scrollState.viewportHeight) / rowStride
  );

  const startRow = Math.max(0, visibleStartRow - OVERSCAN_ROWS);
  const endRow = Math.min(totalRows - 1, visibleEndRow + OVERSCAN_ROWS);

  // Trigger infinite scroll when user reaches within 2 rows of the bottom
  useEffect(() => {
    if (!hasMore || loading || loadingMore || totalRows === 0) return;
    if (endRow >= totalRows - 2) {
      onLoadMore();
    }
  }, [hasMore, loading, loadingMore, endRow, totalRows, onLoadMore]);

  const visibleRows = useMemo(() => {
    const rows: { rowIndex: number; rowItems: Lineup[] }[] = [];
    for (let r = startRow; r <= endRow; r++) {
      const slice = items.slice(r * cols, (r + 1) * cols);
      if (slice.length > 0) {
        rows.push({ rowIndex: r, rowItems: slice });
      }
    }
    return rows;
  }, [items, cols, startRow, endRow]);

  return (
    <div
      ref={containerRef}
      className={`transition-opacity ${loading ? "opacity-70" : "opacity-100"}`}
    >
      <div
        className="relative w-full"
        style={{ height: `${totalHeight}px` }}
      >
        {visibleRows.map(({ rowIndex, rowItems }, idx) => (
          <div
            key={rowIndex}
            ref={idx === 0 ? measuredRowRef : undefined}
            className="absolute inset-x-0 top-0 grid gap-4"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              transform: `translate3d(0, ${rowIndex * rowStride}px, 0)`,
            }}
          >
            {rowItems.map((lineup, colIdx) => (
              <LineupCard
                key={lineup.id}
                lineup={lineup}
                index={rowIndex * cols + colIdx}
                onOpen={onOpen}
              />
            ))}
          </div>
        ))}
      </div>

      {hasMore && (
        <div className="mt-6 flex justify-center pb-4">
          <button
            type="button"
            disabled={loadingMore}
            onClick={onLoadMore}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 text-xs font-semibold text-slate-200 transition hover:border-brand-500/50 hover:text-white disabled:opacity-60"
          >
            {loadingMore
              ? "Loading more..."
              : `Load more (${Math.max(0, total - items.length)} remaining)`}
          </button>
        </div>
      )}
    </div>
  );
}
