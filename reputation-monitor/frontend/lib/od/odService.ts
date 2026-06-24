/**
 * OD server service — shared by all OD API routes.
 *
 * Wraps the unified data-ingestion layer + the OD origin/attribution engine so
 * every route goes through one code path. Server-only: imports the SQLite-backed
 * ingestion layer. Mirrors lib/nc/ncService.ts so OD ingests the SAME full-scale
 * (deep) collection volume as NC and is date-scoped identically.
 */

import { ingestData, type DateFilter } from "@/lib/dataIngestion";
import { ANIL_DISPLAY_NAME } from "@/lib/constants";
import { buildOdIntelligence, buildNarrativeDetail, slug } from "./originEngine";
import { fetchTranscriptsForVideos } from "@/lib/nc/transcriptIngest";
import type { OdIntelligence, OdNarrative } from "./types";

const DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

export interface OdQuery {
  keyword?: string;
  startDate?: string;
  endDate?: string;
}

function parseQuery(q: OdQuery): { keyword: string; dateFilter?: DateFilter } {
  const keyword = q.keyword && q.keyword.trim() ? q.keyword.trim() : ANIL_DISPLAY_NAME;
  const start = (q.startDate ?? "").trim();
  const end = (q.endDate ?? "").trim();
  const dateFilter =
    DATE_RX.test(start) && DATE_RX.test(end) && start <= end
      ? { startDate: start, endDate: end }
      : undefined;
  return { keyword, dateFilter };
}

/** Build the full OD intelligence payload for a keyword/date window. */
export async function getOdIntelligence(q: OdQuery): Promise<OdIntelligence> {
  const { keyword, dateFilter } = parseQuery(q);
  // deep=true → reuse Feed's full collection engine so OD attributes over the
  // FULL ingestion volume (hundreds of videos), date-scoped to the window.
  const data = await ingestData(keyword, {}, dateFilter, { deep: true });
  return buildOdIntelligence(data);
}

/**
 * Build the per-narrative detail bundle (drawer). Best-effort transcript
 * enrichment for the narrative's videos sharpens semantic centrality + origin
 * confidence; degrades gracefully to title/description when captions are absent.
 */
export async function getOdNarrativeDetail(
  narrativeId: string,
  q: OdQuery,
): Promise<OdNarrative | null> {
  const { keyword, dateFilter } = parseQuery(q);
  const data = await ingestData(keyword, {}, dateFilter, { deep: true });

  // Identify the narrative's videos first (cheap pass), then enrich just those.
  const preview = buildNarrativeDetail(data, narrativeId);
  if (preview) {
    const videoIds = preview.videos.map((v) => v.videoId);
    if (videoIds.length > 0) {
      try {
        const transcripts = await fetchTranscriptsForVideos(videoIds, {
          maxVideos: 40,
          concurrency: 4,
        });
        if (Object.keys(transcripts).length > 0) {
          data.transcripts = { ...(data.transcripts ?? {}), ...transcripts };
          // Re-run with transcripts merged for sharper attribution.
          return buildNarrativeDetail(data, narrativeId);
        }
      } catch {
        /* graceful: keep title/description-based attribution */
      }
    }
  }
  return preview;
}

export { slug };
