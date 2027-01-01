# Recognition and tracking roadmap

The product is one source of product knowledge and camera geometry, delivered as two experiences: the full standalone 3Dscan and lightweight anchored product facts in Anatomiespiegel. The latter must not load a contour or molecule renderer while the body is tracked. Direct product information stays automatic. A cutaway is an explicit standalone layer, based on a reference model rather than a measured interior.

## Current baseline and next integration

- Production baseline: Fruitscan `300cda942c72b8e574013f035b1ee94d039e3883`, including PR #22's lightweight mirror. Previous PR #21 is a research input, not a release candidate to merge wholesale.
- Reuse the hand search hints and image-confirmed following from #21, keeping the detector responsible for identity. Full-frame discovery stays in the schedule; both hands receive a bounded search region. Hand motion is an optional hint, never a product observation. The website bridge must timestamp actual validated hand observations.
- Keep a primary detector ready even under contention. In an explicitly combined research build, only use the second detector when there is measured capacity; late results must not be assigned to another frame. Preserve the existing standalone image-analysis path while investigating a separately validated live worker. No new weights or rights assumptions are introduced by this change.
- Do not let a barcode turn consume a whole-frame detection slot. Distribute visible colour sampling over all tracked products. Existing photo and live-layer behavior stays in place. The standalone shipped rescue crop should also feed the quick layer immediately.

## Release acceptance: pre-register before acquiring the next independent panel

1. Compare exact built main and candidate on identical inputs, separately in standalone and in the full Anatomiespiegel (all anatomy layers active). Hold out whole source groups and underlying photos, not individual frames. Include negative/look-alike products, moving and partly occluded items, mixed baskets, lighting shifts and simple stationary cases. Preserve failures and label ambiguity.
2. Report per-object correct anchored label time, false labels (both duration and photos), first correct label latency, identity switches, visible-condition coverage, frame cadence, responsiveness, camera stop/toggle and detector worker utilization. Do not equate time samples with independent photographs or colour with food safety.
3. For each interface require a positive change in correct anchored label time without an increase in incorrect label time or error-bearing photos; no dropped existing classes, no major first-name latency deterioration, no new browser crashes. Require the information-only mirror to retain one camera owner and no reconstruction workers. Report slow and normal devices separately. Run the existing suite plus new negative controls. A smaller developer panel is diagnostic only and cannot satisfy this release test.
4. Check a physical iPhone and other supported mobile browsers when available. Record device and browser; do not describe synthetic camera replay as physical performance. Verify model provenance, exact hashes and redistribution permission independently of recognition gains.
5. Promote both host and scanner together only when those checks pass, verify the public release manifest and URLs, and keep the previous verified release available for immediate recovery.

## Follow-on

Improve individual-instance recognition before adding new classes: especially objects held in the hand, multiple small objects, and look-alike produce. After stable tracking and reporting, expand reference coverage from licensed scans and nutritional sources, and independently calibrate the visible-colour meter per species. The standalone tool retains its cutaway, information and molecular layers; the mirror remains a lightweight optional overlay. LIM's declared alignment check can reference the release and its measured benchmark artifact without treating configuration as runtime proof.
