/**
 * Shared presentation helpers for OD components (formatters + label maps).
 * Pure, dependency-free, so they can be imported by any OD view or test.
 */
import type { NarrativeType, PropagationRole } from "@/lib/od/types";

export function fmtNum(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

export function fmtDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
}

export function fmtDateTime(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

export const ROLE_LABEL: Record<PropagationRole, string> = {
  origin: "Origin",
  super_amplifier: "Super amplifier",
  amplifier: "Amplifier",
  spreader: "Spreader",
};

/** Tailwind text/bg classes per propagation role (dark theme). */
export const ROLE_CLASS: Record<PropagationRole, { text: string; bg: string; dot: string }> = {
  origin: { text: "text-rose-300", bg: "bg-rose-500/15", dot: "#f43f5e" },
  super_amplifier: { text: "text-orange-300", bg: "bg-orange-500/15", dot: "#f97316" },
  amplifier: { text: "text-amber-300", bg: "bg-amber-500/15", dot: "#f59e0b" },
  spreader: { text: "text-sky-300", bg: "bg-sky-500/15", dot: "#38bdf8" },
};

export const NARRATIVE_LABEL: Record<NarrativeType, string> = {
  controversy_amplification: "Controversy amplification",
  troll_targeting: "Targeted trolling",
  fan_war: "Fan-war",
  harassment: "Harassment",
  authenticity_attack: "Authenticity attack",
  industry_politics: "Industry politics",
  overaction_criticism: "Performance criticism",
  flop_criticism: "Flop narrative",
  fake_collections: "Fake collections",
  boycott_call: "Boycott narrative",
  career_decline: "Career decline",
  overhype: "Overhype narrative",
  paid_promotion: "Paid promotion",
  other: "Mixed narrative",
};

export const TIER_LABEL: Record<string, string> = {
  very_high: "Very high",
  high: "High",
  moderate: "Moderate",
  low: "Low",
};
