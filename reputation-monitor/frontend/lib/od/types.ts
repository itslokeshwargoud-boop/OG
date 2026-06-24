/**
 * OD™ — Origin Detection Engine
 * Shared type contracts for the narrative-attribution layer and UI.
 *
 * These types are the single source of truth shared by:
 *   - the TS attribution engine (lib/od/*)
 *   - the Next.js API routes (pages/api/.../od/*)
 *   - the React hook + components (hooks/useOd.ts, components/reputation-os/od/*)
 *
 * OD answers a different question from every other module: not "what is being
 * said?" but "who started it, who amplified it, and how far did it reach?".
 *
 * IMPORTANT (legal + intellectual-honesty): true narrative origin on YouTube
 * would require the entire platform corpus, which no sample contains. OD never
 * claims to know the absolute first speaker. Every "origin" is framed as the
 * EARLIEST OBSERVED SOURCE in the analyzed sample, always paired with a
 * transparent confidence breakdown. Propagation edges are INFERRED attribution
 * (reach- and time-weighted), never asserted causal reposts. No metric here is
 * fabricated — each is computed from real publish timestamps, view counts and
 * engagement that exist in the ingested feed.
 */

import type { NarrativeType, RiskLevel } from "@/lib/nc/types";

export type { NarrativeType, RiskLevel };

/** Role a channel plays inside a single narrative's propagation graph. */
export type PropagationRole =
  | "origin" // earliest observed source of the narrative
  | "super_amplifier" // reach vastly exceeds the origin (largest impact)
  | "amplifier" // meaningful secondary reach contribution
  | "spreader"; // later adopter / long-tail participant

/** Confidence tier derived from the numeric origin confidence (0..1). */
export type ConfidenceTier = "low" | "moderate" | "high" | "very_high";

/** A single video's participation in a narrative (the propagation substrate). */
export interface OdNarrativeVideo {
  videoId: string;
  title: string;
  channelKey: string;
  channelName: string;
  publishedAt: string; // ISO
  views: number;
  likes: number;
  comments: number;
  thumbnailUrl: string;
  proofUrl: string;
  isShort: boolean;
  /** 0..1 cosine similarity of this video to the narrative centroid. */
  centrality: number;
  /** 0..1 toxicity of the video (title + transcript when present). */
  toxicity: number;
}

/** A node in the propagation graph: one channel inside one narrative. */
export interface OdPropagationNode {
  channelKey: string;
  channelName: string;
  role: PropagationRole;
  /** First time this channel published into the narrative (ISO). */
  firstTouch: string;
  /** Sum of views across this channel's videos in the narrative. */
  reach: number;
  /** Likes + comments across this channel's videos in the narrative. */
  engagement: number;
  videoCount: number;
  /** reach / origin reach. Origin == 1; >1 means it out-reached the origin. */
  amplificationFactor: number;
  /** Hours after the narrative's first observation that this channel joined. */
  hoursAfterOrigin: number;
  /** Representative proof video for this channel within the narrative. */
  proofUrl: string;
}

/**
 * A directed propagation edge (INFERRED). Connects the most plausible upstream
 * source to a downstream adopter — reach-weighted nearest earlier publisher.
 * This is an analytical attribution of spread, not a verified repost link.
 */
export interface OdPropagationEdge {
  from: string; // channelKey (upstream)
  to: string; // channelKey (downstream)
  /** 0..1 strength of the inferred link (time proximity × downstream reach). */
  weight: number;
  /** Hours between the upstream and downstream first-touch. */
  lagHours: number;
}

/** Transparent breakdown of how origin confidence was derived (all 0..1). */
export interface OdConfidenceBreakdown {
  /** Temporal lead of the origin over the next distinct channel. */
  temporalLead: number;
  /** Semantic centrality of the origin video to the narrative. */
  semanticCentrality: number;
  /** How cleanly a single channel was first (vs a same-instant tie). */
  firstMoverClarity: number;
  /** Evidence depth — more participating videos → surer attribution. */
  evidenceDepth: number;
}

/** A single point on a narrative's velocity (spread-rate) curve. */
export interface OdVelocityPoint {
  date: string; // YYYY-MM-DD
  /** New distinct channels that joined the narrative this day. */
  newChannels: number;
  /** Cumulative distinct channels up to and including this day. */
  cumulativeChannels: number;
  /** Views added this day. */
  viewsAdded: number;
}

/** Reach attribution roll-up for a narrative (or the whole console). */
export interface OdReachAttribution {
  totalVideos: number;
  totalChannels: number;
  totalViews: number;
  totalEngagement: number; // likes + comments
  /** Estimated unique audience reached (views; flagged as an estimate). */
  estimatedAudience: number;
  /** 0..100 composite influence score (reach × spread × velocity × amplif.). */
  influenceScore: number;
}

/** A fully attributed narrative — the core OD object. */
export interface OdNarrative {
  id: string;
  label: string;
  type: NarrativeType;
  keyTerms: string[];
  sampleTexts: string[];

  /** Origin (earliest observed source in the sample). */
  origin: {
    channelKey: string;
    channelName: string;
    videoId: string;
    videoTitle: string;
    proofUrl: string;
    publishedAt: string;
    reach: number;
    /** 0..1 attribution confidence. */
    confidence: number;
    tier: ConfidenceTier;
    breakdown: OdConfidenceBreakdown;
  };

  /** Channels in this narrative, ordered by first-touch (origin first). */
  nodes: OdPropagationNode[];
  /** Inferred propagation edges (origin-rooted tree). */
  edges: OdPropagationEdge[];

  /** Super amplifiers — channels whose reach dwarfs the origin's. */
  superAmplifiers: OdPropagationNode[];

  velocity: OdVelocityPoint[];
  /** Signed % growth in cumulative channels over the observed window. */
  growthRate: number;
  /** Peak new-channels-per-day. */
  peakDailyChannels: number;

  reach: OdReachAttribution;

  /** Videos that make up the narrative (for the detail drawer). */
  videos: OdNarrativeVideo[];

  /** Span of the narrative within the sample. */
  firstSeen: string;
  lastSeen: string;
  /** Aggregate risk derived from toxicity + reach + velocity. */
  riskLevel: RiskLevel;
}

/** A prioritized enforcement target across all narratives. */
export interface OdEnforcementTarget {
  channelKey: string;
  channelName: string;
  role: PropagationRole;
  priority: "critical" | "high" | "medium" | "low";
  /** Combined reach this channel generated across all narratives. */
  totalReach: number;
  /** Number of narratives this channel participates in. */
  narrativeCount: number;
  /** Narratives where this channel is the origin. */
  originatedCount: number;
  videoCount: number;
  /** Plain-language, non-defamatory rationale for the priority. */
  rationale: string;
  /** Representative proof video. */
  proofUrl: string;
  /** The narrative ids this channel touches (for cross-linking). */
  narrativeIds: string[];
}

/** Headline metrics for the OD console cards. */
export interface OdMetrics {
  narrativesTracked: number;
  originsIdentified: number;
  /** Mean origin confidence across attributed narratives (0..100). */
  avgOriginConfidence: number;
  superAmplifiers: number;
  totalReach: number;
  /** Peak velocity across narratives (max new channels in a single day). */
  peakVelocity: number;
  enforcementTargets: number;
}

/** Full-scale ingestion / processing metrics (mirrors NCProcessingMeta). */
export interface OdProcessingMeta {
  mode: "single_page" | "deep";
  collected: number;
  analyzed: number;
  attributed: number; // videos placed into an attributable narrative
  skipped: number;
  withTranscript: number;
  dateWindow?: { startDate: string; endDate: string } | null;
}

/** Top-level OD intelligence payload assembled by originEngine. */
export interface OdIntelligence {
  keyword: string;
  metrics: OdMetrics;
  narratives: OdNarrative[];
  enforcementTargets: OdEnforcementTarget[];
  /** Console-wide reach roll-up across every attributed narrative. */
  totalReach: OdReachAttribution;
  generatedAt: string;
  processing?: OdProcessingMeta;
}
