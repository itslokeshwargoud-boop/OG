# OD™ — Origin Detection Engine

OD is a YouTube **narrative-attribution** engine. Where every other Reputation-OS
module answers *"what is being said?"*, OD answers the questions that decide
where enforcement effort should go:

* **Who started it?** — the earliest observed source of a narrative.
* **Who amplified it?** — the channels that drove the largest reach.
* **How did it spread?** — the channel-to-channel propagation over time.
* **How far did it reach?** — total audience, engagement and influence.
* **Who should be targeted first?** — a prioritized enforcement shortlist.

OD replaces the retired **DDR** ("Action Intelligence") module.

> **Framing & honesty policy (enforced in the UI):** true narrative origin on
> YouTube would require the entire platform corpus, which no sample contains. OD
> never claims to know the absolute first publisher. Every origin is the
> **earliest *observed* source in the analyzed sample**, always paired with a
> transparent confidence breakdown. Propagation edges are **inferred
> attribution** (reach- and time-weighted), never asserted reposts or factual
> determinations about any channel. No metric is fabricated — each is computed
> from real publish timestamps, view counts and engagement in the ingested feed.

## Where it lives in the app

* Sidebar: **OD** (Fingerprint icon), in the slot vacated by DDR.
* Route: `/reputation-os/od` (`activeModule="od"` → "Origin Detection").
* The legacy `/reputation-os/actions` route now permanently redirects to
  `/reputation-os/od`. The underlying action-recommendation API/lib are left
  intact (still test-covered); only the user-facing module changed.
* Surfaces: 6 metric cards, a Narrative Overview (attributed narratives ranked
  by impact), a console-wide Enforcement Targets panel, a console reach
  roll-up, and a per-narrative Propagation Drawer.

## Execution path

Like every other Reputation-OS module, OD computes on demand in the
Next.js/TypeScript engine over the **same full-scale (deep) ingestion** NC uses:

```
pages/reputation-os/od.tsx
  → hooks/useOd.ts
    → lib/od/odClient.ts
      → pages/api/reputation-os/[tenant]/od/intelligence.ts
        → lib/od/odService.ts → ingestData(deep) + lib/od/originEngine.ts
```

The per-narrative drawer fetches detail lazily:

```
components/reputation-os/od/NarrativeDrawer.tsx
  → hooks/useOd.ts (useOdNarrative)
    → /api/reputation-os/[tenant]/od/narrative?id=...
      → lib/od/odService.ts (best-effort transcript enrichment) → originEngine
```

## The attribution pipeline (`lib/od/originEngine.ts`)

Per narrative:

1. **Cluster videos** by shared distinctive vocabulary (TF-IDF + cosine,
   reusing the platform's Telugu/transliteration preprocessing and toxicity
   lexicon). Transcript text is folded in when available for sharper clusters.
2. **Detect origin** = earliest first-touch channel, with a transparent 4-factor
   confidence:
   * `temporalLead` — how far ahead of the next adopter it published,
   * `semanticCentrality` — how representative its content is of the narrative,
   * `firstMoverClarity` — was a single channel clearly first (vs a tie),
   * `evidenceDepth` — more participating videos → surer attribution.
3. **Build the propagation graph** — channel nodes (reach, first-touch, role)
   plus inferred edges (each downstream channel attributes to the highest-reach
   channel that published before it; the graph is a single origin-rooted tree).
4. **Flag super amplifiers** — channels whose reach ≥ 4× the origin's.
5. **Compute velocity** — new distinct channels per day, cumulative curve,
   growth rate and peak daily recruitment.
6. **Attribute reach** — total views, engagement, channel spread, estimated
   audience, and a composite 0–100 influence score.

Console-wide, OD aggregates every channel across narratives into a prioritized
**enforcement** ranking (originators → super amplifiers → high-impact spreaders),
each row carrying a non-defamatory rationale and proof link.

A narrative needs **≥ 2 channels** to be attributable — a single-channel
narrative has no propagation to detect and is intentionally excluded.

## Files

```
lib/od/
  types.ts          # shared contracts (single source of truth)
  originEngine.ts   # clustering + origin + propagation + velocity + reach + enforcement
  odService.ts      # server: deep ingest + build (mirrors ncService)
  odClient.ts       # browser fetchers
hooks/useOd.ts      # React Query: console + lazy per-narrative detail
pages/api/reputation-os/[tenant]/od/
  intelligence.ts   # full console payload
  narrative.ts      # per-narrative detail (transcript-enriched)
pages/reputation-os/od.tsx
components/reputation-os/od/
  odFormat.ts        ConfidenceMeter.tsx   PropagationGraph.tsx
  VelocityChart.tsx  ReachAttribution.tsx  AmplifierTable.tsx
  EnforcementTargets.tsx  NarrativeCard.tsx  NarrativeDrawer.tsx
__tests__/odEngine.test.ts
```

## Tests

`__tests__/odEngine.test.ts` (11 tests, all passing) verifies origin
attribution, role classification (origin / super_amplifier / amplifier /
spreader), origin-rooted propagation, velocity, reach totals, critical-priority
enforcement of originators, the ≥2-channel gate, and slug stability. The engine
is pure and deterministic, so these run with no DB or network.

## Visualization notes

The propagation map is a deterministic, **SSR-safe SVG** (no extra dependency):
channels are laid out on a left→right time axis (origin first), sized by reach,
coloured by role, with inferred edges as curves and hover highlighting. Velocity
uses the platform's existing `recharts`.
