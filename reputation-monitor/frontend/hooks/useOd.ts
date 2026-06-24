/**
 * useOd — React hook for the OD™ (Origin Detection) console.
 *
 * Mirrors useNc: React Query for caching/dedup/background refresh, scoped to the
 * shared active keyword + date window from KeywordContext, with configurable
 * live polling. Per-narrative detail is fetched lazily by id for the drawer.
 */

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { fetchOdIntelligence, fetchOdNarrative } from "@/lib/od/odClient";
import { ANIL_DISPLAY_NAME } from "@/lib/constants";
import { useKeyword } from "@/contexts/KeywordContext";
import type { OdIntelligence, OdNarrative } from "@/lib/od/types";

const STALE_TIME = 30_000;

export interface UseOdOptions {
  /** Poll interval in ms. 0/undefined disables polling. */
  pollMs?: number;
}

export function useOd(options: UseOdOptions = {}) {
  const { activeKeyword, startDate, endDate } = useKeyword();
  const keyword = activeKeyword.trim() || ANIL_DISPLAY_NAME;
  const pollMs = options.pollMs && options.pollMs > 0 ? options.pollMs : undefined;

  const intelligence: UseQueryResult<OdIntelligence> = useQuery({
    queryKey: ["od-intel", keyword, startDate, endDate],
    queryFn: () =>
      fetchOdIntelligence(keyword, startDate || undefined, endDate || undefined),
    staleTime: STALE_TIME,
    refetchInterval: pollMs,
    refetchIntervalInBackground: false,
  });

  return { intelligence, keyword, startDate, endDate };
}

/** Lazy per-narrative detail query (enabled only when a narrative is selected). */
export function useOdNarrative(narrativeId: string | null) {
  const { activeKeyword, startDate, endDate } = useKeyword();
  const keyword = activeKeyword.trim() || ANIL_DISPLAY_NAME;

  return useQuery<OdNarrative>({
    queryKey: ["od-narrative", narrativeId, keyword, startDate, endDate],
    queryFn: () =>
      fetchOdNarrative(
        narrativeId as string,
        keyword,
        startDate || undefined,
        endDate || undefined,
      ),
    enabled: !!narrativeId,
    staleTime: STALE_TIME,
  });
}
