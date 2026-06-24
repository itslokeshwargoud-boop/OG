/**
 * OD™ origin / attribution engine — orchestrator.
 *
 * Transforms the platform's unified IngestedData (the same input every other
 * Reputation-OS module consumes) into the OD intelligence payload: attributed
 * narratives, each with an origin channel + confidence, a propagation graph,
 * super amplifiers, a velocity curve, reach attribution, plus a console-wide
 * enforcement-target ranking and headline metrics.
 *
 * Pipeline per narrative:
 *   1. cluster videos by shared distinctive vocabulary (TF-IDF cosine)
 *   2. detect origin = earliest OBSERVED source, with a transparent confidence
 *      breakdown (temporal lead × semantic centrality × first-mover clarity ×
 *      evidence depth)
 *   3. build channel nodes (reach, first-touch, role) + inferred propagation
 *      edges (reach-weighted nearest earlier publisher → downstream adopter)
 *   4. flag super amplifiers (reach ≫ origin reach)
 *   5. compute velocity (new distinct channels/day) + growth rate
 *   6. attribute reach (views, engagement, estimated audience, influence score)
 *
 * Intellectual-honesty contract: nothing here is fabricated. Origin is the
 * earliest item that genuinely exists in the sample; confidence reflects real
 * signal; propagation edges are explicitly INFERRED, not asserted reposts.
 */

import type { IngestedData, TranscriptSegment } from "@/lib/dataIngestion";
import type { YouTubeVideo } from "@/lib/youtube/fetchCore";
import { normalizeText } from "@/lib/nc/preprocess";
import { scoreToxicity } from "@/lib/nc/toxicityLexicon";
import { clusterNarratives, type NarrativeDoc } from "@/lib/nc/narrativeEngine";
import type {
  ConfidenceTier,
  NarrativeType,
  OdConfidenceBreakdown,
  OdEnforcementTarget,
  OdIntelligence,
  OdMetrics,
  OdNarrative,
  OdNarrativeVideo,
  OdPropagationEdge,
  OdPropagationNode,
  OdReachAttribution,
  OdVelocityPoint,
  PropagationRole,
  RiskLevel,
} from "./types";

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

// Tuning constants (centralized so they can be tuned without touching logic).
const MIN_DF = 2; // term must appear in >= 2 docs to matter
const SIM_THRESHOLD = 0.18; // cosine threshold to join a narrative cluster
const MAX_NARRATIVES = 12;
const MIN_CHANNELS_FOR_PROPAGATION = 2; // need >=2 channels to attribute spread
const SUPER_AMPLIFIER_FACTOR = 4; // reach >= 4x origin → super amplifier
const AMPLIFIER_FACTOR = 1.25; // reach >= 1.25x origin → amplifier

const STOPWORDS = new Set([
  "the", "a", "an", "is", "are", "was", "this", "that", "and", "or", "but",
  "to", "of", "in", "on", "for", "with", "he", "she", "it", "they", "you",
  "i", "we", "me", "my", "his", "her", "so", "not", "no", "yes", "very",
  "doing", "money", "soap", "video", "channel", "youtube", "latest", "news",
]);

const TYPE_SIGNALS: Record<Exclude<NarrativeType, "other">, string[]> = {
  authenticity_attack: ["fake", "lipsync", "paid", "cheat", "duplicate"],
  overaction_criticism: ["overaction", "drama", "acting", "expression"],
  industry_politics: ["industry", "politics", "lobby", "group", "camp"],
  controversy_amplification: ["controversy", "issue", "scandal", "leaked"],
  troll_targeting: ["expose", "exposed", "troll", "target"],
  fan_war: ["fan", "war", "hero", "fans"],
  harassment: ["shameless", "beggar", "boycott", "ban"],
  flop_criticism: ["flop", "disaster", "bomb", "debacle", "washout", "dud"],
  fake_collections: ["collections", "boxoffice", "numbers", "gross"],
  boycott_call: ["boycott", "ban", "skip"],
  career_decline: ["downfall", "finished", "career", "comeback", "decline"],
  overhype: ["overhype", "overhyped", "overrated", "hype", "buzz"],
  paid_promotion: ["paid", "bought", "sponsored"],
};

const TYPE_NAME: Record<NarrativeType, string> = {
  authenticity_attack: "Authenticity attack",
  overaction_criticism: "Performance criticism",
  industry_politics: "Industry politics",
  controversy_amplification: "Controversy amplification",
  troll_targeting: "Targeted trolling",
  fan_war: "Fan-war",
  harassment: "Harassment",
  flop_criticism: "Flop narrative",
  fake_collections: "Fake collections narrative",
  boycott_call: "Boycott narrative",
  career_decline: "Career decline narrative",
  overhype: "Overhype narrative",
  paid_promotion: "Paid promotion narrative",
  other: "Narrative",
};

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "unknown";
}

function isShortVideo(v: YouTubeVideo): boolean {
  return /\/shorts\//i.test(v.proofUrl) || /#shorts?\b/i.test(v.title);
}

function safeTime(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
}

// ---------------------------------------------------------------------------
// Video-level TF-IDF vector space (the propagation substrate)
// ---------------------------------------------------------------------------

interface VideoVector {
  video: YouTubeVideo;
  text: string;
  toxicity: number;
  weights: Map<string, number>;
  norm: number;
}

function videoText(v: YouTubeVideo, transcripts?: Record<string, TranscriptSegment[]>): string {
  const segs = transcripts?.[v.id] ?? [];
  const spoken = segs.map((s) => s.text).join(" ");
  return `${v.title} ${spoken} ${v.description ?? ""}`.trim();
}

function buildVideoVectors(
  videos: YouTubeVideo[],
  transcripts?: Record<string, TranscriptSegment[]>,
): VideoVector[] {
  const tokenized = videos.map((v) => {
    const text = videoText(v, transcripts);
    return {
      video: v,
      text,
      toxicity: scoreToxicity(text).score,
      terms: normalizeText(text).tokens.filter((t) => t.length > 2 && !STOPWORDS.has(t)),
    };
  });

  const df = new Map<string, number>();
  for (const { terms } of tokenized) {
    for (const t of new Set(terms)) df.set(t, (df.get(t) ?? 0) + 1);
  }

  const N = videos.length || 1;
  const vectors: VideoVector[] = [];
  for (const { video, text, toxicity, terms } of tokenized) {
    const tf = new Map<string, number>();
    for (const t of terms) {
      if ((df.get(t) ?? 0) < MIN_DF) continue;
      tf.set(t, (tf.get(t) ?? 0) + 1);
    }
    const weights = new Map<string, number>();
    let sq = 0;
    for (const [t, c] of tf) {
      const idf = Math.log(N / (df.get(t) ?? 1)) + 1;
      const w = c * idf;
      weights.set(t, w);
      sq += w * w;
    }
    vectors.push({ video, text, toxicity, weights, norm: Math.sqrt(sq) || 1 });
  }
  return vectors;
}

function cosine(a: VideoVector, b: VideoVector): number {
  const [small, large] = a.weights.size <= b.weights.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [t, w] of small.weights) {
    const ow = large.weights.get(t);
    if (ow) dot += w * ow;
  }
  return dot / (a.norm * b.norm);
}

function centroidCosine(v: VideoVector, centroid: Map<string, number>, norm: number): number {
  let dot = 0;
  for (const [t, w] of v.weights) {
    const cw = centroid.get(t);
    if (cw) dot += w * cw;
  }
  return dot / (v.norm * (norm || 1));
}

interface VideoCluster {
  members: VideoVector[];
  centroid: Map<string, number>;
  centroidNorm: number;
}

/** Greedy single-pass clustering of videos by shared distinctive vocabulary. */
function clusterVideos(vectors: VideoVector[]): VideoCluster[] {
  const clusters: VideoCluster[] = [];
  for (const v of vectors) {
    if (v.weights.size === 0) continue;
    let bestIdx = -1;
    let bestSim = SIM_THRESHOLD;
    for (let i = 0; i < clusters.length; i++) {
      const sim = cosine(v, clusters[i].members[0]);
      if (sim > bestSim) {
        bestSim = sim;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) {
      clusters.push({ members: [v], centroid: new Map(v.weights), centroidNorm: v.norm });
    } else {
      const c = clusters[bestIdx];
      c.members.push(v);
      for (const [t, w] of v.weights) c.centroid.set(t, (c.centroid.get(t) ?? 0) + w);
      let sq = 0;
      for (const w of c.centroid.values()) sq += w * w;
      c.centroidNorm = Math.sqrt(sq) || 1;
    }
  }
  return clusters;
}

function inferType(keyTerms: string[]): NarrativeType {
  let best: NarrativeType = "other";
  let bestScore = 0;
  for (const [type, signals] of Object.entries(TYPE_SIGNALS) as [
    Exclude<NarrativeType, "other">,
    string[],
  ][]) {
    const score = keyTerms.filter((t) =>
      signals.some((s) => t.includes(s) || s.includes(t)),
    ).length;
    if (score > bestScore) {
      bestScore = score;
      best = type;
    }
  }
  return best;
}

function topTerms(centroid: Map<string, number>, n = 5): string[] {
  return [...centroid.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([t]) => t);
}

// ---------------------------------------------------------------------------
// Confidence helpers
// ---------------------------------------------------------------------------

/** Map temporal lead (hours) → 0..1. ~48h clear lead saturates to ~1. */
function temporalLeadFactor(hours: number): number {
  if (hours <= 0) return 0;
  return Math.min(1, Math.log10(hours + 1) / Math.log10(49)); // 48h → ~1
}

function tierFromConfidence(c: number): ConfidenceTier {
  if (c >= 0.8) return "very_high";
  if (c >= 0.6) return "high";
  if (c >= 0.4) return "moderate";
  return "low";
}

function riskFromSignals(toxicity: number, reach: number, growth: number): RiskLevel {
  // Composite 0..1: spoken/title toxicity + log-scaled reach + spread momentum.
  const reachF = Math.min(1, Math.log10(reach + 1) / 7);
  const growthF = Math.min(1, Math.max(0, growth) / 300);
  const score = toxicity * 0.45 + reachF * 0.35 + growthF * 0.2;
  if (score >= 0.7) return "CRITICAL";
  if (score >= 0.5) return "HIGH";
  if (score >= 0.3) return "MEDIUM";
  return "LOW";
}

// ---------------------------------------------------------------------------
// Per-narrative attribution
// ---------------------------------------------------------------------------

interface ChannelAgg {
  channelKey: string;
  channelName: string;
  videos: VideoVector[];
  firstTouch: number; // ms
  reach: number;
  engagement: number;
  proofUrl: string;
}

function aggregateChannels(members: VideoVector[]): ChannelAgg[] {
  const byChannel = new Map<string, ChannelAgg>();
  for (const m of members) {
    const key = slug(m.video.channelTitle);
    const existing = byChannel.get(key);
    const t = safeTime(m.video.publishedAt);
    if (!existing) {
      byChannel.set(key, {
        channelKey: key,
        channelName: m.video.channelTitle || "Unknown",
        videos: [m],
        firstTouch: t,
        reach: m.video.viewCount,
        engagement: m.video.likeCount + m.video.commentCount,
        proofUrl: m.video.proofUrl,
      });
    } else {
      existing.videos.push(m);
      existing.reach += m.video.viewCount;
      existing.engagement += m.video.likeCount + m.video.commentCount;
      if (t > 0 && (existing.firstTouch === 0 || t < existing.firstTouch)) {
        existing.firstTouch = t;
        existing.proofUrl = m.video.proofUrl;
      }
    }
  }
  return [...byChannel.values()].sort((a, b) => a.firstTouch - b.firstTouch);
}

/** Build the inferred propagation edges: each downstream channel attributes to
 *  the highest-reach channel that published BEFORE it (reach-weighted nearest
 *  earlier publisher). Root (origin) has no inbound edge. */
function buildEdges(channels: ChannelAgg[], originKey: string): OdPropagationEdge[] {
  const edges: OdPropagationEdge[] = [];
  const originTouch = channels.find((c) => c.channelKey === originKey)?.firstTouch ?? 0;

  for (const ch of channels) {
    if (ch.channelKey === originKey) continue;
    // Candidate upstreams: channels that started strictly earlier.
    const earlier = channels.filter(
      (c) => c.channelKey !== ch.channelKey && c.firstTouch <= ch.firstTouch,
    );
    if (earlier.length === 0) continue;
    // Pick the most plausible source: highest reach among earlier publishers,
    // tie-broken by temporal closeness (most recent before this one).
    let best = earlier[0];
    for (const cand of earlier) {
      if (
        cand.reach > best.reach ||
        (cand.reach === best.reach && cand.firstTouch > best.firstTouch)
      ) {
        best = cand;
      }
    }
    const lagHours = Math.max(0, (ch.firstTouch - best.firstTouch) / MS_PER_HOUR);
    const proximity = 1 / (1 + lagHours / 24); // closer in time → stronger
    const reachF = Math.min(1, Math.log10(ch.reach + 1) / 7);
    const weight = parseFloat((0.5 * proximity + 0.5 * reachF).toFixed(3));
    edges.push({
      from: best.channelKey,
      to: ch.channelKey,
      weight,
      lagHours: parseFloat(lagHours.toFixed(1)),
    });
  }
  // Ensure connectivity: any non-origin channel with no inbound edge attaches
  // to the origin (keeps the propagation graph a single rooted tree).
  const hasInbound = new Set(edges.map((e) => e.to));
  for (const ch of channels) {
    if (ch.channelKey === originKey || hasInbound.has(ch.channelKey)) continue;
    const lagHours = Math.max(0, (ch.firstTouch - originTouch) / MS_PER_HOUR);
    edges.push({
      from: originKey,
      to: ch.channelKey,
      weight: parseFloat((0.5 * (1 / (1 + lagHours / 24))).toFixed(3)),
      lagHours: parseFloat(lagHours.toFixed(1)),
    });
  }
  return edges;
}

function roleFor(amplificationFactor: number, isOrigin: boolean): PropagationRole {
  if (isOrigin) return "origin";
  if (amplificationFactor >= SUPER_AMPLIFIER_FACTOR) return "super_amplifier";
  if (amplificationFactor >= AMPLIFIER_FACTOR) return "amplifier";
  return "spreader";
}

function buildVelocity(channels: ChannelAgg[]): OdVelocityPoint[] {
  const byDay = new Map<string, { newChannels: number; viewsAdded: number }>();
  for (const ch of channels) {
    const day = new Date(ch.firstTouch).toISOString().slice(0, 10);
    const b = byDay.get(day) ?? { newChannels: 0, viewsAdded: 0 };
    b.newChannels += 1;
    b.viewsAdded += ch.reach;
    byDay.set(day, b);
  }
  let cumulative = 0;
  return [...byDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, b]) => {
      cumulative += b.newChannels;
      return {
        date,
        newChannels: b.newChannels,
        cumulativeChannels: cumulative,
        viewsAdded: b.viewsAdded,
      };
    });
}

function influenceScore(reach: OdReachAttribution, growthRate: number, maxAmp: number): number {
  const reachF = Math.min(1, Math.log10(reach.totalViews + 1) / 8); // 100M ≈ 1
  const spreadF = Math.min(1, reach.totalChannels / 30);
  const growthF = Math.min(1, Math.max(0, growthRate) / 300);
  const ampF = Math.min(1, Math.log10(maxAmp + 1) / Math.log10(21)); // 20x ≈ 1
  const score = reachF * 0.4 + spreadF * 0.25 + growthF * 0.2 + ampF * 0.15;
  return parseFloat((score * 100).toFixed(1));
}

function buildNarrative(cluster: VideoCluster, idx: number): OdNarrative | null {
  const members = cluster.members;
  const channels = aggregateChannels(members);
  if (channels.length < MIN_CHANNELS_FOR_PROPAGATION) return null; // no spread to attribute

  const keyTerms = topTerms(cluster.centroid);
  const type = inferType(keyTerms);
  const label = keyTerms.length
    ? `${TYPE_NAME[type]}: ${keyTerms.slice(0, 3).join(" / ")}`
    : TYPE_NAME[type];

  // ----- Origin detection -----
  const origin = channels[0]; // earliest first-touch
  const originVideo = [...origin.videos].sort(
    (a, b) => safeTime(a.video.publishedAt) - safeTime(b.video.publishedAt),
  )[0];

  // Temporal lead = gap to the 2nd distinct channel.
  const leadHours = channels.length > 1
    ? Math.max(0, (channels[1].firstTouch - origin.firstTouch) / MS_PER_HOUR)
    : 24;

  // Semantic centrality of the origin video to the narrative centroid.
  const semanticCentrality = Math.min(
    1,
    Math.max(0, centroidCosine(originVideo, cluster.centroid, cluster.centroidNorm)),
  );

  // First-mover clarity: how many distinct channels share the earliest instant.
  const earliestTouch = origin.firstTouch;
  const tiedFirst = channels.filter(
    (c) => Math.abs(c.firstTouch - earliestTouch) < MS_PER_HOUR,
  ).length;
  const firstMoverClarity = 1 / tiedFirst;

  // Evidence depth: more participating videos → surer attribution (saturating).
  const evidenceDepth = Math.min(1, Math.log10(members.length + 1) / Math.log10(21)); // 20 vids ≈ 1

  const breakdown: OdConfidenceBreakdown = {
    temporalLead: parseFloat(temporalLeadFactor(leadHours).toFixed(3)),
    semanticCentrality: parseFloat(semanticCentrality.toFixed(3)),
    firstMoverClarity: parseFloat(firstMoverClarity.toFixed(3)),
    evidenceDepth: parseFloat(evidenceDepth.toFixed(3)),
  };

  const confidence = parseFloat(
    (
      breakdown.temporalLead * 0.35 +
      breakdown.semanticCentrality * 0.3 +
      breakdown.firstMoverClarity * 0.2 +
      breakdown.evidenceDepth * 0.15
    ).toFixed(3),
  );

  // ----- Propagation nodes -----
  const originReach = Math.max(1, origin.reach);
  const nodes: OdPropagationNode[] = channels.map((ch) => {
    const amplificationFactor = parseFloat((ch.reach / originReach).toFixed(2));
    const isOrigin = ch.channelKey === origin.channelKey;
    return {
      channelKey: ch.channelKey,
      channelName: ch.channelName,
      role: roleFor(amplificationFactor, isOrigin),
      firstTouch: new Date(ch.firstTouch).toISOString(),
      reach: ch.reach,
      engagement: ch.engagement,
      videoCount: ch.videos.length,
      amplificationFactor,
      hoursAfterOrigin: parseFloat(
        Math.max(0, (ch.firstTouch - origin.firstTouch) / MS_PER_HOUR).toFixed(1),
      ),
      proofUrl: ch.proofUrl,
    };
  });

  const edges = buildEdges(channels, origin.channelKey);
  const superAmplifiers = nodes
    .filter((n) => n.role === "super_amplifier")
    .sort((a, b) => b.reach - a.reach);

  // ----- Velocity -----
  const velocity = buildVelocity(channels);
  const growthRate =
    velocity.length >= 2 && velocity[0].cumulativeChannels > 0
      ? parseFloat(
          (
            ((velocity[velocity.length - 1].cumulativeChannels -
              velocity[0].cumulativeChannels) /
              velocity[0].cumulativeChannels) *
            100
          ).toFixed(1),
        )
      : 0;
  const peakDailyChannels = velocity.reduce((m, p) => Math.max(m, p.newChannels), 0);

  // ----- Reach attribution -----
  const totalViews = channels.reduce((s, c) => s + c.reach, 0);
  const totalEngagement = channels.reduce((s, c) => s + c.engagement, 0);
  const reach: OdReachAttribution = {
    totalVideos: members.length,
    totalChannels: channels.length,
    totalViews,
    totalEngagement,
    estimatedAudience: totalViews, // estimate; flagged as such in the UI
    influenceScore: 0, // set below (needs maxAmp)
  };
  const maxAmp = nodes.reduce((m, n) => Math.max(m, n.amplificationFactor), 1);
  reach.influenceScore = influenceScore(reach, growthRate, maxAmp);

  // ----- Narrative video list (for the drawer) -----
  const videos: OdNarrativeVideo[] = members
    .map((m) => ({
      videoId: m.video.id,
      title: m.video.title,
      channelKey: slug(m.video.channelTitle),
      channelName: m.video.channelTitle || "Unknown",
      publishedAt: m.video.publishedAt,
      views: m.video.viewCount,
      likes: m.video.likeCount,
      comments: m.video.commentCount,
      thumbnailUrl: m.video.thumbnailUrl,
      proofUrl: m.video.proofUrl,
      isShort: isShortVideo(m.video),
      centrality: parseFloat(
        Math.min(1, Math.max(0, centroidCosine(m, cluster.centroid, cluster.centroidNorm))).toFixed(3),
      ),
      toxicity: parseFloat(m.toxicity.toFixed(3)),
    }))
    .sort((a, b) => safeTime(a.publishedAt) - safeTime(b.publishedAt));

  const avgToxicity = members.reduce((s, m) => s + m.toxicity, 0) / members.length;
  const firstSeen = videos[0]?.publishedAt ?? new Date(origin.firstTouch).toISOString();
  const lastSeen = videos[videos.length - 1]?.publishedAt ?? firstSeen;

  return {
    id: `od_narr_${idx}`,
    label,
    type,
    keyTerms,
    sampleTexts: members.slice(0, 4).map((m) => m.text.slice(0, 220)),
    origin: {
      channelKey: origin.channelKey,
      channelName: origin.channelName,
      videoId: originVideo.video.id,
      videoTitle: originVideo.video.title,
      proofUrl: originVideo.video.proofUrl,
      publishedAt: originVideo.video.publishedAt,
      reach: origin.reach,
      confidence,
      tier: tierFromConfidence(confidence),
      breakdown,
    },
    nodes,
    edges,
    superAmplifiers,
    velocity,
    growthRate,
    peakDailyChannels,
    reach,
    videos,
    firstSeen,
    lastSeen,
    riskLevel: riskFromSignals(avgToxicity, totalViews, growthRate),
  };
}

// ---------------------------------------------------------------------------
// Enforcement prioritization (console-wide)
// ---------------------------------------------------------------------------

function buildEnforcementTargets(narratives: OdNarrative[]): OdEnforcementTarget[] {
  interface Acc {
    channelKey: string;
    channelName: string;
    totalReach: number;
    videoCount: number;
    narrativeIds: Set<string>;
    originatedCount: number;
    bestRole: PropagationRole;
    proofUrl: string;
  }
  const ROLE_RANK: Record<PropagationRole, number> = {
    origin: 3,
    super_amplifier: 2,
    amplifier: 1,
    spreader: 0,
  };
  const map = new Map<string, Acc>();

  for (const n of narratives) {
    for (const node of n.nodes) {
      const acc = map.get(node.channelKey) ?? {
        channelKey: node.channelKey,
        channelName: node.channelName,
        totalReach: 0,
        videoCount: 0,
        narrativeIds: new Set<string>(),
        originatedCount: 0,
        bestRole: "spreader" as PropagationRole,
        proofUrl: node.proofUrl,
      };
      acc.totalReach += node.reach;
      acc.videoCount += node.videoCount;
      acc.narrativeIds.add(n.id);
      const effectiveRole =
        node.channelKey === n.origin.channelKey ? "origin" : node.role;
      if (node.channelKey === n.origin.channelKey) acc.originatedCount += 1;
      if (ROLE_RANK[effectiveRole] > ROLE_RANK[acc.bestRole]) {
        acc.bestRole = effectiveRole;
        acc.proofUrl = node.proofUrl;
      }
      map.set(node.channelKey, acc);
    }
  }

  const targets: OdEnforcementTarget[] = [...map.values()].map((a) => {
    const priority: OdEnforcementTarget["priority"] =
      a.originatedCount > 0 && a.bestRole === "origin" && a.totalReach > 0
        ? "critical"
        : a.bestRole === "super_amplifier"
          ? "high"
          : a.bestRole === "amplifier" || a.originatedCount > 0
            ? "medium"
            : "low";

    const rationale =
      a.originatedCount > 0
        ? `Earliest observed source for ${a.originatedCount} narrative${a.originatedCount > 1 ? "s" : ""} in the sample; attribution-priority target.`
        : a.bestRole === "super_amplifier"
          ? "Reach far exceeds the originating channel — primary amplifier driving total impact."
          : a.bestRole === "amplifier"
            ? "Meaningful secondary reach contribution across one or more narratives."
            : "Long-tail participant; low independent impact.";

    return {
      channelKey: a.channelKey,
      channelName: a.channelName,
      role: a.bestRole,
      priority,
      totalReach: a.totalReach,
      narrativeCount: a.narrativeIds.size,
      originatedCount: a.originatedCount,
      videoCount: a.videoCount,
      rationale,
      proofUrl: a.proofUrl,
      narrativeIds: [...a.narrativeIds],
    };
  });

  const PRIORITY_RANK = { critical: 3, high: 2, medium: 1, low: 0 } as const;
  return targets.sort((x, y) => {
    if (PRIORITY_RANK[y.priority] !== PRIORITY_RANK[x.priority]) {
      return PRIORITY_RANK[y.priority] - PRIORITY_RANK[x.priority];
    }
    return y.totalReach - x.totalReach;
  });
}

// ---------------------------------------------------------------------------
// Metrics + console roll-up
// ---------------------------------------------------------------------------

function computeMetrics(
  narratives: OdNarrative[],
  targets: OdEnforcementTarget[],
): OdMetrics {
  const originsIdentified = narratives.length;
  const avgOriginConfidence =
    narratives.length > 0
      ? (narratives.reduce((s, n) => s + n.origin.confidence, 0) / narratives.length) * 100
      : 0;
  const superAmplifiers = new Set<string>();
  for (const n of narratives) for (const s of n.superAmplifiers) superAmplifiers.add(s.channelKey);
  const totalReach = narratives.reduce((s, n) => s + n.reach.totalViews, 0);
  const peakVelocity = narratives.reduce((m, n) => Math.max(m, n.peakDailyChannels), 0);

  return {
    narrativesTracked: narratives.length,
    originsIdentified,
    avgOriginConfidence: parseFloat(avgOriginConfidence.toFixed(1)),
    superAmplifiers: superAmplifiers.size,
    totalReach,
    peakVelocity,
    enforcementTargets: targets.filter((t) => t.priority === "critical" || t.priority === "high").length,
  };
}

function rollUpReach(narratives: OdNarrative[]): OdReachAttribution {
  const channels = new Set<string>();
  let totalVideos = 0;
  let totalViews = 0;
  let totalEngagement = 0;
  let maxAmp = 1;
  for (const n of narratives) {
    totalVideos += n.reach.totalVideos;
    totalViews += n.reach.totalViews;
    totalEngagement += n.reach.totalEngagement;
    for (const node of n.nodes) {
      channels.add(node.channelKey);
      maxAmp = Math.max(maxAmp, node.amplificationFactor);
    }
  }
  const avgGrowth =
    narratives.length > 0
      ? narratives.reduce((s, n) => s + n.growthRate, 0) / narratives.length
      : 0;
  const base: OdReachAttribution = {
    totalVideos,
    totalChannels: channels.size,
    totalViews,
    totalEngagement,
    estimatedAudience: totalViews,
    influenceScore: 0,
  };
  base.influenceScore = influenceScore(base, avgGrowth, maxAmp);
  return base;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function buildOdIntelligence(data: IngestedData): OdIntelligence {
  const vectors = buildVideoVectors(data.videos, data.transcripts);
  const clusters = clusterVideos(vectors)
    .filter((c) => c.members.length >= 1)
    .sort((a, b) => b.members.length - a.members.length);

  const narratives: OdNarrative[] = [];
  let i = 0;
  for (const c of clusters) {
    if (narratives.length >= MAX_NARRATIVES) break;
    const n = buildNarrative(c, i++);
    if (n) narratives.push(n);
  }
  // Rank narratives by total reach (impact-first ordering).
  narratives.sort((a, b) => b.reach.totalViews - a.reach.totalViews);

  const enforcementTargets = buildEnforcementTargets(narratives);
  const metrics = computeMetrics(narratives, enforcementTargets);
  const totalReach = rollUpReach(narratives);

  const attributedVideoIds = new Set<string>();
  for (const n of narratives) for (const v of n.videos) attributedVideoIds.add(v.videoId);
  const withTranscript = data.transcripts
    ? data.videos.filter((v) => (data.transcripts![v.id]?.length ?? 0) > 0).length
    : 0;
  const im = data.ingestionMeta;

  return {
    keyword: data.keyword,
    metrics,
    narratives,
    enforcementTargets,
    totalReach,
    generatedAt: new Date().toISOString(),
    processing: {
      mode: im?.mode ?? "single_page",
      collected: im?.collected ?? data.videos.length,
      analyzed: data.videos.length,
      attributed: attributedVideoIds.size,
      skipped: im?.skippedOutOfWindow ?? 0,
      withTranscript,
      dateWindow: im?.dateWindow ?? null,
    },
  };
}

/** Detail payload for a single narrative (drawer). Re-runs attribution and
 *  returns the matching narrative, or null if it no longer resolves. */
export function buildNarrativeDetail(
  data: IngestedData,
  narrativeId: string,
): OdNarrative | null {
  const intel = buildOdIntelligence(data);
  return intel.narratives.find((n) => n.id === narrativeId) ?? null;
}

/** Re-export the narrative clusterer dependency to keep a single import site
 *  for downstream callers/tests that want the NC-style cluster output too. */
export { clusterNarratives };
export type { NarrativeDoc };
