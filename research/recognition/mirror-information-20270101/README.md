# Lightweight product information in the Anatomy Mirror — development

The existing live host already uses the product dot, connecting line, name, three properties and observed-colour bar. It never needs a section drawing in that mode. Based on exact release e4dd4184, PR 22 removes the trained contour-worker requests from the mirror only. The standalone 3Dscan preserves its complete contour, interior, molecules and renderer. The released naming model, product data, image-coordinate bridge, and camera clone lifecycle are unchanged.

The first candidate uses the existing 64-pixel surface measurement in the mirror. Exact local build comparison: 78/81 released files unchanged, two chunk names and HTML changed; executable standalone index body equal after substituting the mirror-only import name (the shared export table is smaller). The full standalone browser workflow is still mandatory.

## V1 measurements

Five repeated photos, ten browser runs with the **same live host** (actual MediaPipe, software rendering, simulated camera). Mean correct sampled label time on four held-target photos 18.8% → 24.3%; mean start 5,038 → 3,616 ms; surface-worker seen in three baseline sessions and zero candidate sessions. All ten stop the borrowed camera correctly. Colour-bar time 4.6% → 0% and false pear-as-apple label time 72.5% → 90.5%; no new wrong-case photo. These heavily loaded software-rendered host tests do not represent physical phone speed and the candidate does not pass all quality gates.

Nine repeated development photos in the iframe with identical hand-box input: correct label time 76.6% → 75.6%, colour coverage 35.2% → 32.8%, all wrong-name time 21.1% → 16.2%, wrong-case photos 4 → 2. A real banana fixture gives an observed four-part colour meter with no contour worker (separate real browser test). No new learned weights used.

## Narrowed visible-colour measurement (V2)

A full shape fit is necessary to draw a whole section. For a compact data marker, it can be unnecessarily strict. An exploratory direct-mask calculation was evaluated on 43 actual eligible existing-worker proposals from the previous 20-photo diagnostic panel (repeated transforms, not independent samples). Of 31 correct proposals it increased observed-colour outputs from 15 to 24, but also enabled two wrong passionfruit proposals misnamed apple and two unmatched banana crops where the selected pixels included hand/peel mixtures. That broad relaxation is rejected.

A narrower, retrospective development rule admits the measured interior anchor and colour bar without complete cutaway geometry only for a strongly red/green central apple patch; it preserves the prior validated compact calculation for all other cases, including all bananas. The red+green condition threshold .75 was inspected on this existing development panel, not preregistered. The narrowed version gives 20/31 correct proposals a measured colour bar (15 baseline), with no additional bar among 10 incorrect-label or 2 unmatched proposals. Four wrong-label bars remain, unchanged. These are colour availability results, not verified per-pixel ground truth or fruit freshness. New host and motion comparisons are required before release.

The old trained-engine CI browser check expected the mirror to lose colours when the contour worker failed. We replace this obsolete premise with an explicit positive demonstration: block contour-worker loading, assert it is never started by the mirror, and verify a valid observed banana colour bar remains. The standalone failure test is left intact. No broad test or release gate is disabled.

**Completed second-stage evidence:** [V2 paired full-host and full 20-photo replay, separate crop panel, local rendering-contract tests](results-v2/README.md).
