/**
 * OD™ (Origin Detection Engine) — attribution-quality verification.
 *
 * Builds a synthetic multi-channel narrative with a clear earliest source and
 * asserts that OD attributes the origin, classifies amplifier roles, maps
 * propagation, computes velocity + reach, and prioritizes enforcement — all
 * from real publish timestamps + view counts (no fabricated signal).
 */
import { describe, it, expect } from "vitest";
import {
  buildOdIntelligence,
  buildNarrativeDetail,
  slug,
} from "@/lib/od/originEngine";
import type { IngestedData, TranscriptSegment } from "@/lib/dataIngestion";
import type { YouTubeVideo } from "@/lib/youtube/fetchCore";

function vid(
  id: string,
  title: string,
  ch: string,
  publishedAt: string,
  viewCount: number,
): YouTubeVideo {
  return {
    id,
    title,
    channelTitle: ch,
    publishedAt,
    thumbnailUrl: "",
    description: "",
    proofUrl: `https://youtu.be/${id}`,
    viewCount,
    likeCount: Math.round(viewCount * 0.01),
    commentCount: Math.round(viewCount * 0.002),
  };
}

function data(
  videos: YouTubeVideo[],
  transcripts?: Record<string, TranscriptSegment[]>,
): IngestedData {
  return {
    keyword: "Peddi",
    videos,
    talkItems: [],
    sentimentCounts: { positive: 0, negative: 0, neutral: 0, total: 0 },
    botCounts: { human: 0, suspicious: 0, bot: 0, total: 0 },
    channelStats: [],
    engagement: {
      totalVideos: videos.length,
      totalViews: 0,
      totalLikes: 0,
      totalComments: 0,
      avgViewsPerVideo: 0,
      engagementRate: 0,
    },
    ingestedAt: "",
    transcripts,
  };
}

/**
 * Flop narrative carried by 4 channels (origin → super amplifier → amplifier →
 * spreader), plus a separate single-channel narrative that must NOT be
 * attributed (origin detection needs ≥2 channels).
 */
function flopFixture(): IngestedData {
  return data([
    // Flop narrative — shared distinctive vocab "peddi flop disaster boxoffice".
    vid("a", "Peddi flop disaster boxoffice collections", "Origin Channel", "2026-06-01T08:00:00Z", 20_000),
    vid("b", "Peddi flop disaster boxoffice numbers exposed", "Mega Amplifier", "2026-06-02T08:00:00Z", 1_800_000),
    vid("c", "Peddi flop disaster collections fake", "Mid Channel", "2026-06-03T08:00:00Z", 50_000),
    vid("d", "Peddi flop boxoffice disaster recap", "Tail Channel", "2026-06-04T08:00:00Z", 5_000),
    // Separate single-channel narrative — distinct vocab, one channel, 2 uploads.
    vid("e", "Peddi comeback redemption arc triumph", "Solo Fan", "2026-06-01T09:00:00Z", 12_000),
    vid("f", "Peddi comeback redemption arc triumph part 2", "Solo Fan", "2026-06-02T09:00:00Z", 9_000),
  ]);
}

describe("OD — origin detection", () => {
  it("attributes the earliest observed channel as the narrative origin", () => {
    const intel = buildOdIntelligence(flopFixture());
    const flop = intel.narratives.find((n) => n.keyTerms.includes("flop"));
    expect(flop).toBeDefined();
    expect(flop!.origin.channelName).toBe("Origin Channel");
    expect(flop!.origin.videoId).toBe("a");
  });

  it("produces a confidence in [0,1] with a 4-factor breakdown", () => {
    const intel = buildOdIntelligence(flopFixture());
    const flop = intel.narratives.find((n) => n.keyTerms.includes("flop"))!;
    expect(flop.origin.confidence).toBeGreaterThanOrEqual(0);
    expect(flop.origin.confidence).toBeLessThanOrEqual(1);
    const b = flop.origin.breakdown;
    for (const k of ["temporalLead", "semanticCentrality", "firstMoverClarity", "evidenceDepth"] as const) {
      expect(b[k]).toBeGreaterThanOrEqual(0);
      expect(b[k]).toBeLessThanOrEqual(1);
    }
    expect(["low", "moderate", "high", "very_high"]).toContain(flop.origin.tier);
  });
});

describe("OD — amplifier roles + super amplifiers", () => {
  it("classifies origin / super_amplifier / amplifier / spreader by reach", () => {
    const intel = buildOdIntelligence(flopFixture());
    const flop = intel.narratives.find((n) => n.keyTerms.includes("flop"))!;
    const byCh = (name: string) => flop.nodes.find((x) => x.channelKey === slug(name))!;

    expect(byCh("Origin Channel").role).toBe("origin");
    expect(byCh("Mega Amplifier").role).toBe("super_amplifier"); // 1.8M / 20K = 90×
    expect(byCh("Mid Channel").role).toBe("amplifier"); // 50K / 20K = 2.5×
    expect(byCh("Tail Channel").role).toBe("spreader"); // 5K / 20K = 0.25×
  });

  it("surfaces the high-reach channel in the super-amplifier list", () => {
    const intel = buildOdIntelligence(flopFixture());
    const flop = intel.narratives.find((n) => n.keyTerms.includes("flop"))!;
    expect(flop.superAmplifiers.map((s) => s.channelKey)).toContain(slug("Mega Amplifier"));
  });
});

describe("OD — propagation graph", () => {
  it("roots the propagation tree at the origin (origin has no inbound edge)", () => {
    const intel = buildOdIntelligence(flopFixture());
    const flop = intel.narratives.find((n) => n.keyTerms.includes("flop"))!;
    const inbound = new Set(flop.edges.map((e) => e.to));
    expect(inbound.has(flop.origin.channelKey)).toBe(false);
    // every non-origin channel is reachable (has an inbound edge)
    for (const node of flop.nodes) {
      if (node.channelKey === flop.origin.channelKey) continue;
      expect(inbound.has(node.channelKey)).toBe(true);
    }
  });
});

describe("OD — velocity + reach attribution", () => {
  it("tracks new channels per day and positive growth", () => {
    const intel = buildOdIntelligence(flopFixture());
    const flop = intel.narratives.find((n) => n.keyTerms.includes("flop"))!;
    expect(flop.velocity.length).toBe(4); // 4 distinct days
    expect(flop.velocity[flop.velocity.length - 1].cumulativeChannels).toBe(4);
    expect(flop.growthRate).toBeGreaterThan(0);
    expect(flop.peakDailyChannels).toBeGreaterThanOrEqual(1);
  });

  it("attributes reach totals across the narrative", () => {
    const intel = buildOdIntelligence(flopFixture());
    const flop = intel.narratives.find((n) => n.keyTerms.includes("flop"))!;
    expect(flop.reach.totalChannels).toBe(4);
    expect(flop.reach.totalViews).toBe(20_000 + 1_800_000 + 50_000 + 5_000);
    expect(flop.reach.influenceScore).toBeGreaterThan(0);
    expect(flop.reach.influenceScore).toBeLessThanOrEqual(100);
  });
});

describe("OD — enforcement prioritization", () => {
  it("ranks the origin channel as a critical enforcement target", () => {
    const intel = buildOdIntelligence(flopFixture());
    const origin = intel.enforcementTargets.find((t) => t.channelKey === slug("Origin Channel"));
    expect(origin).toBeDefined();
    expect(origin!.priority).toBe("critical");
    expect(origin!.originatedCount).toBeGreaterThanOrEqual(1);
    // critical/high targets sort ahead of low ones
    const priorities = intel.enforcementTargets.map((t) => t.priority);
    const firstLow = priorities.indexOf("low");
    const lastCritical = priorities.lastIndexOf("critical");
    if (firstLow !== -1 && lastCritical !== -1) {
      expect(lastCritical).toBeLessThan(firstLow);
    }
  });
});

describe("OD — attribution gating", () => {
  it("does NOT attribute single-channel narratives (needs ≥2 channels)", () => {
    const intel = buildOdIntelligence(flopFixture());
    const solo = intel.narratives.find((n) => n.origin.channelKey === slug("Solo Fan"));
    expect(solo).toBeUndefined();
  });

  it("buildNarrativeDetail resolves a narrative by id", () => {
    const fixture = flopFixture();
    const intel = buildOdIntelligence(fixture);
    const id = intel.narratives[0].id;
    const detail = buildNarrativeDetail(fixture, id);
    expect(detail).not.toBeNull();
    expect(detail!.id).toBe(id);
  });
});

describe("OD — slug stability", () => {
  it("normalizes channel names to stable keys", () => {
    expect(slug("Mega Amplifier")).toBe("mega_amplifier");
    expect(slug("  Tail / Channel!! ")).toBe("tail_channel");
  });
});
