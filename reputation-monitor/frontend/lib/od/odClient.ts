/**
 * OD client — browser-side fetchers for the OD console.
 * Calls the tenant-scoped Next.js API routes (same pattern as lib/nc/ncClient.ts).
 */

import { ANIL_TENANT_ID } from "@/lib/constants";
import type { OdIntelligence, OdNarrative } from "./types";

const BASE = `/api/reputation-os/${ANIL_TENANT_ID}/od`;

function qs(params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim()) sp.set(k, v.trim());
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (body?.error) detail = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(`OD API ${res.status}: ${detail}`);
  }
  return res.json() as Promise<T>;
}

export function fetchOdIntelligence(
  keyword?: string,
  startDate?: string,
  endDate?: string,
): Promise<OdIntelligence> {
  return getJSON<OdIntelligence>(`${BASE}/intelligence${qs({ keyword, startDate, endDate })}`);
}

export function fetchOdNarrative(
  narrativeId: string,
  keyword?: string,
  startDate?: string,
  endDate?: string,
): Promise<OdNarrative> {
  return getJSON<OdNarrative>(
    `${BASE}/narrative${qs({ id: narrativeId, keyword, startDate, endDate })}`,
  );
}
