import { useEffect, useState } from "react";
import { Crosshair, Loader2 } from "lucide-react";
import { bootstrapApp } from "@/lib/api";
import { setLocalClipsDir } from "@/lib/media";
import type { LineupListResponse } from "@/lib/types";
import { LineupAggregator } from "@/components/LineupAggregator";

export function App() {
  const [initialData, setInitialData] = useState<LineupListResponse | null>(
    null
  );
  const [initialShortcut, setInitialShortcut] = useState<string | null>("Alt+L");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const res = await bootstrapApp({ limit: 8, offset: 0 });
        setLocalClipsDir(res.config.localClipsDir);
        if (!cancelled) {
          setInitialShortcut(res.config.shortcut);
          setInitialData(res.initialData);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to initialize desktop lineup vault."
          );
        }
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-slate-900 p-6 text-center shadow-2xl">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-300">
            <Crosshair className="h-5 w-5" />
          </div>
          <h1 className="text-base font-bold text-white">
            Could not open local vault
          </h1>
          <p className="mt-1.5 text-xs text-rose-200">{error}</p>
        </div>
      </div>
    );
  }

  if (!initialData) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
        <span className="font-mono text-xs tracking-wide uppercase">
          Loading CS Lineups...
        </span>
      </div>
    );
  }

  return (
    <LineupAggregator
      initialData={initialData}
      initialShortcut={initialShortcut}
      initialParams={{
        q: "",
        map: "all",
        side: "all",
        grenade: "all",
      }}
    />
  );
}
