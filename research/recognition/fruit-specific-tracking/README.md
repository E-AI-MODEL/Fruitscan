# Fruit-specific tracking: applying the Anatomy calculations

29 December 2026 · Development branch · Source base: Fruitscan `6870ca2835dadad83252359f9c8007970743498c`

This branch integrates the useful calculations from the earlier technical audit into the actual EAI 3Dscan application. It does not modify Anatomiespiegel, broaden automatic recognition, merge to main, or deploy the website. The objective is a visible contour and reference model that follow the same observed fruit without inheriting another fruit's identity.

## What is now in the ordinary application

| Anatomiespiegel principle | EAI 3Dscan implementation |
|---|---|
| One native camera projection, shared points and displayed geometry | `coverRect`, `cameraPoint`; a native snapshot shared by the displayed frame, detector crop and contour. Repeated RAFs reuse the same native video frame. |
| Arm: local points, deformation, and velocity-aware filtering | Banana centreline and observed transverse widths; radial reference points on other fruit; `stabilizeObservedFit` stabilizes only the current interior anchors, then casts boundary rays into the actual current mask. |
| Head: anchors influence registration, but fit takes priority | The tested global two-anchor lock is not copied. The current mask is the hard constraint. Banana endpoints remain the current endpoints; radial boundary points are re-observed from the current centre. Candidate polygon support must be at least that of the raw current fit. |
| Hand: identity, ambiguity, loss and extra observations | `matchFruitDetections` uses symmetric old/new association, actual detection-time crop colour signature, geometry and bounded prior observed velocity. Near-coincident, conflicting or nearly equal associations do not keep an old ID. The detector still determines the fruit class. |
| Do not draw a previous pose after visibility loss | `checkSurfaceContinuity` rejects gross incompatible current surfaces. It blocks the outdated detector observation; a fresh detection is required to show a lost automatic contour again. Pause, source switch, and product mode clear temporal evidence. |

The default contour remains an ordinary connected current-colour mask with explicit registration gates. A new, bounded local motion recovery is used **only if the current direct colour fit fails** and a recent directly observed seed is available. Distributed, forward/backward RGB patch matching supports an affine transform from the original seed to the actual new crop; the existing fruit-specific geometry is then fitted again. Maximum seed age is 200 ms, no recursive propagation, no drawn stale seed. The ordinary build performs no learned ROI network request.

The more accurate learned binary ROI contour, its asynchronous scheduler and the same observed motion gate are integrated as a **private localhost-only opt-in**, not a hosted weight distribution. The worker verifies the exact ONNX checksum before use. If the checkpoint or runtime is unavailable or invalid, the colour method still runs. The model does not create an object identity. Its redistribution rights and separate device performance remain open.

## Why we did not copy the other models literally

The original numerical audit compared the camera transform across 300 coordinate/viewport combinations and found agreement to floating-point rounding. This is now tested in the branch. Head anchor lock reduced endpoint residual before its gate (6.36 to 0.94 crop-coordinate pixels on 18 paired eligible real ROI frames), but the full transformed fit was rejected in all 18; the ungated mean outline IoU of .882 was below the accepted .895. The hand pairing rule likewise transported wrist/palm assumptions to a crossing where those assumptions did not hold. We preserve the underlying ideas and evaluate fruit-specific alternatives with actual contours instead of copying the numerical parameters.

## Measured contour results

The measurements are paired on the **same pinned source crops**. Twenty real consecutive PEAR crop pairs come from two scenes with actual detector-positioned initial windows; these are not 20 independent specimens or a broad recognition test. The Open Images diagnostic comprises 62 annotated specimens from 29 images, two synthetic small transforms per specimen and two corresponding synthetic negatives. Those use known crops and classes; prediction and registration are separate. The 120 ms arithmetic filter interval is specified for the diagnostic, not measured source-video timing. Invalid fits contribute zero to the all-case mean; the common-fit mean is reported separately.

| Mode / paired positive cases | Direct valid → integrated valid | All-case polygon IoU | Common-fit direct → integrated | New recovered fit |
|---|---:|---:|---:|---:|
| Colour, real PEAR, n=20 | 15 → 16 | .5713 → .6151 | .7617 → .7625 (n=15) | 1, IoU .8644 |
| Learned ROI, real PEAR, n=20 | 20 → 19 | .8950 → .8954 | .9421 → .9425 (n=19) | 0 |
| Colour, synthetic transformed OI, n=124 | 61 → 61 | .3145 → .3151 | .6392 → .6406 (n=61) | 0 |
| Learned ROI, synthetic transformed OI, n=124 | 94 → 94 | .6300 → .6309 | .8311 → .8323 (n=94) | 0 |

One learned real fit with zero annotated overlap was withheld by the gross-continuity gate. On the common cases the gains from stabilization alone are small, as expected from the earlier head calculation. The greater benefit from learned ROI is not attributable to stabilization, and remains local-only. There is no claim of improved recognition accuracy.

### Where visibility still fails

| Deliberately interrupted old observation | Direct colour registered → integrated | Direct learned ROI registered → integrated |
|---|---:|---:|
| Partial occlusion, n=62 | 13 → 10 | 22 → 15 |
| Replaced specimen, n=62 | 24 → 9 | 50 → 12 |
| Total, n=124 | 37 → 19 | 72 → 27 |

These are false continuations relative to the old identity, not failures to recognize an arbitrary new fruit. The new gate reduces them, and no new motion fallback is accepted on these negatives, but 19/124 and 27/124 remain. These fixed-crop fixtures do not reproduce the separate exact-detector-snapshot signature gate that the app uses. They also do not measure error in actual phone video. More real scene-level replacement/occlusion tests are still needed.

## Identity test: retain less when identity is unobservable

Fifty-five initial same-kind annotated geometry pairs from seven Open Images source images were moved through five two-observation synthetic cases, each with both detection orders. The result is 550 dependent cases, 1,100 assignment opportunities (not independent real crossings). Exact existing tracking, exact prior Anatomy hand-rule arithmetic as a fruit proxy, and the new symmetric matcher are evaluated together. No synthetic generation of image recognition.

| Case (220 opportunities each) | Existing correct / wrong / withheld | Hand proxy correct / wrong / withheld | New correct / wrong / withheld |
|---|---:|---:|---:|
| Still | 220 / 0 / 0 | 206 / 0 / 14 | 208 / 0 / 12 |
| Approach | 181 / 0 / 39 | 170 / 0 / 50 | 202 / 0 / 18 |
| Near overlap | 172 / 1 / 47 | 20 / 0 / 200 | 80 / 0 / 140 |
| Coincident | 220 / 0 / 0 | 0 / 0 / 220 | 0 / 0 / 220 |
| Crossing | 150 / 46 / 24 | 0 / 86 / 134 | 130 / 0 / 90 |

The crossing comparison is 46 wrong among 196 accepted old assignments versus 0 among 130 accepted new assignments. This is lower assignment coverage, not an equal-coverage improvement. At exact coincidence, even a mathematically distinguishable synthetic box does not establish a separable visible specimen: withhold the continuation. A new detector-supported track is an identity restart, never an old selection transferred silently. Texture and colour can help when observable, but the geometry-only diagnostic contains no actual appearance signal. Real different-fruit and same-fruit crossings, disappearances, reacquisition and continuity duration still need independent physical clips before release.

## Development evidence and reproduction

Source pins:
- Base Fruitscan: `6870ca2835dadad83252359f9c8007970743498c`.
- Anatomy source revision: `eadf0f0a75eb10cc1f16f0d915b3c038c4600f5a`. Files: `content/anatomie/labs/anatomiespiegel/{arm-registration,arm-deformation,head-registration,hand-validation}.mjs`.
- The earlier [continuous motion work](https://github.com/E-AI-MODEL/Fruitscan/tree/5d3414fc13bdf73d7b2a8b70a404085bb20dd6c2/research/recognition/continuous-motion) and its source receipts provide the motion adapter and preparation scripts.
- Exact local data/model hashes in [metrics.json](metrics.json). The Open Images source metadata retains CC BY 2.0 image claims and CC BY 4.0 annotations; individual source/weight redistribution is not approved by this branch. No source pixels, masks, model weights, or proprietary reference files are newly added here.

Numeric case receipts: [association-cases.csv](association-cases.csv), [contour-cases.csv](contour-cases.csv). The [metric verifier](verify_metrics.py) checks their hashes and recalculates the reported counts and IoUs without AI or external access.

```sh
npm test
npm run build
npm run test:browser
python research/recognition/fruit-specific-tracking/verify_metrics.py
```

For the exact full arithmetic replay, materialize the pinned owner-authorized fixture sources and checkpoint locally. Do not fetch or distribute unqualified weights or images. Use the actual standalone source files from the pinned repositories for the baseline and hand proxy.

```sh
EAI_PRIOR_ENGINE=/path/to/pinned/fruitscan/src/engine.js \
EAI_HAND_VALIDATION=/path/to/pinned/website/hand-validation.mjs \
EAI_ANNOTATION_JSON=/path/to/validated.json \
EAI_ASSOCIATION_REPORT=/tmp/association-report.json \
node research/recognition/fruit-specific-tracking/evaluate-association.mjs

EAI_PEARRGB_FIXTURE=/path/to/detected-sequence-private.json \
EAI_OI_FIXTURE=/path/to/oi-motion-private.json \
EAI_ROI_MODEL=/path/to/roi.onnx \
EAI_ORT_WASM_MODULE=/path/to/ort/dist/ort.wasm.min.mjs \
EAI_CONTOUR_REPORT=/tmp/contour-report.json \
node research/recognition/fruit-specific-tracking/evaluate-contours.mjs
```

Private local learned mode:

```sh
npm run build
EAI_ROI_MODEL=/path/to/roi.onnx EAI_ORT_DIST=/path/to/ort/dist/ \
node scripts/prepare_roi_research.mjs --local
python -m http.server 8894 --bind 127.0.0.1 --directory research-local-dist
# Open http://127.0.0.1:8894/?research-contour=1
# ?research-motion=0 disables learned motion for individual comparison.
```

The Vite build fails if private checkpoints are placed in the ordinary public directory. The private distribution remains ignored; the worker rejects non-loopback origins and the wrong model checksum. Browser replay scripts require a compatible local Chromium binary and, for the photo/failure cases, the authorized PEAR test directory; use `FRUITSCAN_CHROMIUM_BIN`, `EAI_PEAR_ROOT`, and the documented optional report paths in those scripts.

## Decision

Draft review only. Default source integrates observed coordinate tracking and conservative identity rejection. Learned contour is connected but opt-in local; no claim that its weights are distributable or available on the public product. Do not merge or publish this branch until independent clips validate continuous identity, occlusion handling, recognition breadth and physical mobile performance.

## Exact final local application verification

The final post-fix source passed 54 unit tests, the data build, the pinned ordinary model/build, and all four default browser regression scripts. It passed all four separate private learned-contour browser scripts. See [browser-validation.json](browser-validation.json) for the actual numeric receipts, the failed earlier run and local-log hashes.

| Test | Result |
|---|---|
| Default UI | Five viewport sizes, no horizontal overflow; actual recognition, model-pending fallback, CT/molecule traversal and pause/resume passed |
| Default camera replay | 23 of 25 sampled frames registered; all 23 sampled anchors on current coloured pixels |
| Barcode replay | 20 visible samples, one data request, old label cleared on loss |
| Four real selected PEAR photo uploads | Same existing detector; colour registered 2/4, local learned ROI 4/4; mean painted overlay/annotation IoU .417 → .864 (includes labels and graphics, not isolated mask IoU) |
| Learned motion fake-camera replay | 48/58 registered, all 48 on current coloured pixels; 11 direct learned samples and 6 transported samples, all 6 on current coloured pixels; isolated pause/resume/home invalidation passed |
| Black-frame occlusion replay | 0/3 sampled black-interval frames registered; 3 recovery samples; first at 8.419 s, black interval ended at 6.6 s |
| Invalid private model checksum | One failed expected request; zero learned registrations, one ordinary colour registration; no page errors |

During development, the more precise media-timeline occlusion replay exposed two incorrect direct learned ROI fits on uniform black frames (5.667 and 5.834 s). Instead of concealing the failure, the branch now requires robust actual-camera contrast before accepting a direct or transported learned mask. The first corrected replay withheld all three black samples but missed the separate motion-admission sampling assertion, and the final independently scoped occlusion replay passed both clearing and reacquisition. The dedicated motion replay also passed. All 536 previously scoped crop diagnostic cases retained the reported aggregate numbers after this additional contrast guard. A flat crop cannot be restored by model logits alone. The failed and successful observations remain part of the numeric verification record. This does not resolve every partial occlusion or same-class substitution, as the larger synthetic negative table shows; neither browser simulation establishes physical iPhone performance.
