# Continuous visible coordinate tracking (research, 28 December 2026)

This is the next experiment on the existing EAI 3Dscan research branch, not a production release. The detector and identity proposal experiment has not been silently replaced.

## Connection to Anatomiespiegel

The actual website files `content/anatomie/labs/anatomiespiegel/arm-registration.mjs` (Git blob `94d994d83a6278378804c998e8e32c85e02c1562`) and `hand-validation.mjs` (blob `d435b497448b7a5ca5f53a57dbb0715e7bedb020`) were reread. Their important rules are one camera projection, observed landmarks, geometric plausibility, bounded temporal filtering, confidence/ambiguity rejection and explicit clearing when observations disappear. The prior 3Dscan registration (`src/registration.js`, blob `7250873aca3730220bf6bbf8e5aa49e27899f07b`) retains the banana centerline/transverse sections and 48 radial surface points. We do not import the pose model or assume a fruit has human joints.

The new component uses local texture points sampled **inside the learned visible mask**, forward/backward current-image patch correspondence, robust bounded affine estimation, distributed quadrant and texture support, and masked photometric consistency. It warps the *original* learned silhouette to the exact observed current crop and recomputes the original EAI registration. No recursive extrapolation of transported silhouettes. Clipping, missing support, loss of contrast, ambiguous matches and mismatched track/class/generation/box are rejected. The prior strict ROI scheduler is unchanged. Current RGB and the new surface share one camera snapshot. No class is inferred by the motion estimator.

Local opt-in is `?research-contour=1&research-motion=1` on loopback only. The standard build neither fetches nor contains model assets. The experimental model checksum is the pre-existing ROI ONNX SHA-256 `f0ea6110052330b31e91fd07884d0ea7fdf502554a99370d1d48f0d6946d1c72`. No new weights or images are committed. Cache lifetime of a transported seed is at most 200 ms; a new detector epoch or pause/resume clears its authority. A separately arriving model inference must validate its own current-pixel correspondence. The existing colour method remains fallback.

## Results

All IoUs compare raster masks **inside the fixed seed crop**; they do not prove complete coverage outside that crop. These are engineering tests, not medical or chemical measurements. The two real PEAR sequences were used during development; the actual current detector (COCO-SSD) returned the correctly labelled class on all 23 of those selected banana/apple frames, not a general recognition benchmark. Top-scoring detections meet the annotated box IoU >= .5 condition in all 20 consecutive pair seeds. No ground-truth box is used to position those detection-based crops.

| Evaluation | Accepted / cases, predicted seed | Registered | IoU accepted transported vs unchanged seed | Color fallback → combined IoU |
|---|---:|---:|---:|---:|
| Real PEAR consecutive, annotation box (development) | 7/20 | 7 | .913 vs .690 | .727 → .784 |
| Real PEAR consecutive, actual detector box | 6/20 | 6 | .903 vs .668 | .714 → .764 |
| Real PEAR fixed 3-frame detector cadence (simulated 80 ms frame spacing; no source timestamps claimed) | 3/15 | 3 | .904 vs .636 | .749 → .782 |
| Six distinct actual correct registered detector specimens, synthetic small transformations (development and occlusion stress) | 17/18 | 15 | .958 vs .825 | .437 → .891 |
| Open Images holdout, 62 masks in 29 distinct source images, 124 synthetic small transformations, **oracle crop** | 109/124 | 89 | .824 vs .715 | .577 → .747 |

The 124 Open Images tests are two deterministic transformations per annotated specimen, not 124 independent specimens or genuine video. The 124 corresponding occlusion/replacement negative cases were all rejected in predicted and oracle seed modes; six distinct PEAR stress crops produced 0/12 negative admissions after the distributed support gate was strengthened. Prior PEAR stress version admitted one dark, partially occluded avocado; that result is retained in the development history and is why spatial/texture support was required. Neither test establishes that all occlusions or substitutions can be detected. The Open Images source identifiers and masks were already admitted into this project (see `../own-segmentation-v2/openimages/`); no extra third-party access was needed. Exact 23 PEAR source hashes are in the earlier `own-segmentation-v1/sequence-manifest.json` (SHA-256 `bfca6272e625439c6e0911da49fa72cee991fc0643fc90c0feda56055d6994ca`). The full sample-specific numbers, no images or masks, are recorded in these JSON files.

Actual detector-box real consecutive motion: center displacement error **17.49 → 2.83 crop pixels** on the six accepted frames. Median matching cost was 4.50 ms and p95 7.70 ms on the cloud CPU, excluding inference and render. Open Images transform median 4.34 ms, p95 7.09 ms. The two-scene real-video coverage remains low. The fast current-frame ROI on the same real crops averages .903, indicating that re-inference at observed current frames is the principal path to stronger coverage. No live device performance is established.

## Actual browser

Local Chromium with a mobile-size viewport and a synthetic translated/rotated real banana photo as fake camera: 52/58 sampled frames have registration and all 52 centers land on current coloured pixels; **12 moving samples have the transported learned mask**, all 12 on current coloured pixels. 44 transport admissions and 2 rejections; no page errors or outside requests. Earlier strict experiment had learned masks in still phases only. This is pixel-color anchoring, not pixel-perfect anatomical mask IoU and not an independent real video or physical iPhone test. In the separate black-frame interval replay, 0/3 sampled occluded frames retained a registered overlay and 3 sampled frames were registered again; first sampled recovery 8.506 s, occlusion ended at 6.6 s. Exact latency remains a concern. Pause/resume/home invalidated prior results.

45 unit tests including forward/backward matching, occlusion, mismatch, expired caches, invalidation and no recursive transport. All four default browser regression scripts passed (five viewport sizes, 23/23 moving anchors on current coloured pixels, real barcode and data flows, lost cleared). Normal app builds with no model weights; test and local preparation commands are in the existing ROI integration README. Browser logs and current-mode samples are included; use `FRUITSCAN_CHROMIUM_BIN` with `tests/continuous-motion-browser.mjs` and `tests/continuous-occlusion-browser.mjs`.

## Reproduction

The data inputs are deliberately not distributed by this repository. Materialize the exact already-admitted PEAR sequence and Open Images source files/masks from their pinned receipts; use those paths locally. Optional detector replay requires the exact existing COCO assets, TF.js and coco-ssd scripts in `actual-detector/` and a local sequence directory; use `actual-test.mjs` there and set `EAI_CHROMIUM_BIN`. No source pixels are used by the detector from the annotations. Use `EAI_MOTION_SOURCE`, `EAI_MOTION_DIR`, `EAI_IDENTITY_DIR` to point the preparation scripts at local equivalents of their original folders. They generate private RGB/mask fixture JSON, never commit it. The evaluation runner uses `EAI_ORT_MODULE` for the pinned local ONNX Runtime Web 1.22.0 module and `EAI_ROI_MODEL` for the checksum-verified model. Supply fixture JSON and an output path to `evaluate-motion.mjs`; aggregate results with `summarize-motion.mjs`. No network is needed for these arithmetic or browser replays.

## Decision

Research-only. None of these motion numbers changes the earlier broad identity result of 10/16, or upgrades synthetic data into real recognition evidence. Coverage with rapidly moving objects remains limited, particularly between detector updates, and broader per-class recognition and physical phone tests are still required. No merge or publication.
