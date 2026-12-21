import { queryLineups } from "@/lib/db";
import type { SortOption } from "@/lib/constants";
import { LineupAggregator } from "@/components/LineupAggregator";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function getParam(
  sp: Record<string, string | string[] | undefined>,
  key: string,
  fallback: string
): string {
  const val = sp[key];
  if (typeof val === "string") return val;
  if (Array.isArray(val) && val[0]) return val[0];
  return fallback;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const sp = await searchParams;
  const q = getParam(sp, "q", "");
  const map = getParam(sp, "map", "all");
  const side = getParam(sp, "side", "all");
  const grenade = getParam(sp, "grenade", "all");
  const sortRaw = getParam(sp, "sort", "newest");
  const sort: SortOption =
    sortRaw === "title" || sortRaw === "newest" ? sortRaw : "newest";

  const initialData = queryLineups({
    q: q || undefined,
    map,
    side,
    grenade,
    sort,
  });

  return (
    <LineupAggregator
      initialData={initialData}
      initialParams={{ q, map, side, grenade, sort }}
    />
  );
}
