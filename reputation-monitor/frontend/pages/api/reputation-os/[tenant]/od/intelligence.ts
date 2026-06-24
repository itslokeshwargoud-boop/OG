/**
 * /api/reputation-os/[tenant]/od/intelligence
 * Full OD™ intelligence payload (metrics, attributed narratives, enforcement
 * targets, console-wide reach roll-up). Powers the OD console in a single fetch.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import type { OdIntelligence } from "@/lib/od/types";
import { getOdIntelligence } from "@/lib/od/odService";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<OdIntelligence | { error: string }>,
) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  res.setHeader("Cache-Control", "no-store, must-revalidate");
  try {
    const intel = await getOdIntelligence({
      keyword: typeof req.query.keyword === "string" ? req.query.keyword : undefined,
      startDate: typeof req.query.startDate === "string" ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === "string" ? req.query.endDate : undefined,
    });
    return res.status(200).json(intel);
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : "Unknown error" });
  }
}
