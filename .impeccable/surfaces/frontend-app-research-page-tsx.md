---
version: 1
slug: "frontend-app-research-page-tsx"
primary_target: "frontend/app/research/page.tsx"
related_targets: ["frontend/components/research/ResearchJourney.tsx"]
---

Scope: /research — the HelixSign research journey. Visitor mode: Read (an evaluation panel must understand the arc and judge the rigour), carried with Persuade energy.

Audience and job: faculty reviewers and technical readers who need to see what was attempted, what each step measured, and what is still unsolved. Confirmed by the user: evaluation panel, full arc including setbacks.

Proof available: ml/artifacts (noise_benchmark, c1_blind_benchmark, informed_warden_v2, phase5_experiments, nmc_typicality) — every figure on the page is a measured number with its trial count and the information the decoder held.

Constraints: inherit the site's world (white ground, #171717 ink, #f97316 accent, Inter + JetBrains Mono, 1px #e5e7eb rules); hand-authored SVG charts as on /benchmark, no new dependency; the hero's second button becomes "Explore Research" pointing here.

## Direction contract

THESIS: A watermark is only as good as the worst channel it survives, so the page is one continuous survival trace rather than a results summary — it refuses the achievements-grid of phase cards, and refuses to hide the two places the mark broke.

OWN-WORLD: The site's own ledger: white ground, near-black ink, one coral accent used only where a measured value changed, 1px hairlines, JetBrains Mono on every figure and condition line, Inter for argument. A continuous vertical spine runs the page, coral where the mark survives its hardest channel and grey where it breaks. Charts are drawn SVG in the same hairline vocabulary — no library chrome, no cards inside cards.

STORY: The reader learns that substitution-robustness was never the hard part; indels were, and the fix (carriers addressed by keyed amino-acid content instead of position) is the project's first real novelty. They see an internal audit invalidate the headline, the blind re-run restore it within 3.3 points, and an optimized re-encoding attack still erase the mark. They leave able to state what is proven, under which information assumption, and what is not.

FIRST VIEWPORT: No hero slab. A single sentence naming the question at display scale, then the journey trace: one drawn line across the full column, x = the eight phases, y = payload recovery under the hardest channel tested at that point, 45% → 16.8% → 93.3%, with the two breaks marked in grey and labelled. Nodes on the line are the page's navigation. One mono condition line sits under it. The primary action is the first node, which scrolls to Phase 00.

FORM: Measurement ledger with a continuous spine and per-phase chart plates — first on the ordered list because the content is a chronology whose evidence is quantitative, and a timeline whose nodes carry their own charts is the only form that keeps claim and evidence in the same eye span. seed: none (pinned) — the request pins the form, "add the graphs and numbers to each like timeline and stuff ...kinda like journey ,highlighting novelity and numbers", and the world is not rolled because this surface inherits the committed site identity named in Constraints above; the request's "use skills for good awesome ui designs" asks for craft within that world, not a replacement for it.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
