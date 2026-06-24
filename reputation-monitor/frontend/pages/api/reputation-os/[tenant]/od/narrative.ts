/**
 * /api/reputation-os/[tenant]/od/narrative?id=...
 * Per-narrative detail bundle for the OD console drawer: origin + confidence
 * breakdown, full propagation graph, velocity, reach attribution, and the
 * underlying video list. Best-effort transcript enrichment is applied to the
 * narrative's videos for sharper attribution.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import type { OdNarrative } from "@/lib/od/types";
import { getOdNarrativeDetail } from "@/lib/od/odService";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<OdNarrative | { error: string }>,
) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  res.setHeader("Cache-Control", "no-store, must-revalidate");

  const id = typeof req.query.id === "string" ? req.query.id : "";
  if (!id) return res.status(400).json({ error: "Missing narrative id" });

  try {
    const detail = await getOdNarrativeDetail(id, {
      keyword: typeof req.query.keyword === "string" ? req.query.keyword : undefined,
      startDate: typeof req.query.startDate === "string" ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === "string" ? req.query.endDate : undefined,
    });
    if (!detail) return res.status(404).json({ error: "Narrative not found" });
    return res.status(200).json(detail);
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : "Unknown error" });
  }
}
