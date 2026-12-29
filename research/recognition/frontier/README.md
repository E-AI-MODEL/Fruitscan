# EAI 3Dscan: contour and temporal pipeline research

29 December 2026. Base: Fruitscan `7b2d03ec37ccc9d8d33f6b6ffe42f480517cb700`. This is a separate development branch, not the public release. The product keeps its existing camera projection, identity gate, current-surface registration and reference models. No third-party model is added to the browser or the site.

## What the camera actually has to solve

A bounding box identifies an approximate location. The visible contour must be measured from the current pixels. Continuous tracking must then match the same physical specimen during movement or stop when the evidence is insufficient. Finally, the model reference and labels follow the observed contour. These are separate calculations with separate metrics.

Our new `src/adaptive-contour.mjs` calculates a foreground hypothesis without model weights: local opponent-colour features, foreground/background mixtures, an edge-weighted graph cut at reduced resolution and boundary refinement against the native crop pixels. The reduced-resolution solution is a proposal, not a measured contour. The final connected component and actual contrast must qualify. It does not infer a class, a hidden structure or freshness from the mask alone.

`src/temporal-contour.mjs` stores at most two recent **direct** observations of the same detection snapshot. Each candidate motion is calculated from actual current pixels. Inconsistent memory proposals are rejected. The result is a new current-pixel cut, never the old transported mask passed directly to the renderer. The recovery path rejects mismatching keys, elapsed time, rejected identities and insufficient current agreement. The production renderer does not import either research module yet.

## External comparison

[Efficient Track Anything](https://github.com/yformer/EfficientTAM/tree/abcd061ebd3cc6e7527d152d75b890126aaa53f6) combines current-image detail with efficient temporal memory. The authors license code and checkpoints under Apache 2.0. We tested the official tiny 512×512 checkpoint ([pinned model](https://huggingface.co/yunyangx/efficient-track-anything/blob/9bdd8ab585b19ef95f9c9ed847ac9478301890b4/efficienttam_ti_512x512.pt), SHA256 `7d4d652a465f0081391050932f45d8a66768ccc99c8ea393ce8a5927e83f3b9b`) as a **local offline comparator**, not a dependency. The source paper is [Efficient Track Anything, arXiv:2411.18933](https://arxiv.org/abs/2411.18933). For every tested pair we used the same detector-derived crop and actual detector box at the first frame; no ground-truth mask, correction clicks or future-frame initialization. The output was compared with the independently supplied mask. The source image data stay local. The graph-cut approach also draws on the classic [GrabCut interactive segmentation work](https://www.microsoft.com/en-us/research/publication/grabcut-interactive-foreground-extraction-using-iterated-graph-cuts/), but the implementation and seed/identity rules here are EAI code.

![Measured raw-mask overlaps](contour-comparison.svg)

### Raw mask, same 20 real consecutive detector crops

| Method | Mean IoU | IoU ≥ .50 |
|---|---:|---:|
| Live colour | .714 | 19/20 |
| EAI adaptive current cut | .785 | 19/20 |
| Previous private learned ROI | .903 | 19/20 |
| EfficientTAM tiny 512, offline box-prompt propagation | .929 | 19/20 |

The external comparator ran on CPU with four threads and a 356.9 ms median two-frame propagation call, not mobile Safari and not an end-to-end video FPS measurement. Current cutting ran on a much smaller crop without learned weights. Raw mask IoU and the final geometric overlay are different measures. The comparator is appreciably stronger in this small test; we do not claim state-of-the-art performance.

### Earlier crop diagnostics, not a new independent field test

| Dataset | Cases | Live colour mean IoU | EAI adaptive cut | Private learned ROI |
|---|---:|---:|---:|---:|
| PEAR | 16 | .586 | .836 | .957 |
| Open Images | 62 | .481 | .651 | .802 |

The development PEAR subset (69 earlier source images) improved from .725 to .852. The adaptive cut obtained 16/16 and 45/62 matches at IoU ≥ .50 in the regression sets, versus 11/16 and 31/62. A candidate mask is not necessarily a correct contour: it can attach to background. The graph cut takes approximately 26–27 ms median on this CPU for the old crop sets; the observed p95 is higher (especially cold calls). That is not a suitable unconditional per-frame operation for every fruit on a mobile device. Move any next deployment experiment to a worker under bounded cadence, reusing the existing snapshot-generation gate. Do not trade safety or responsiveness for prettier masks.

### Registration and loss of identity, separate from raw masks

With the same 20 real consecutive detector crops, direct current cuts and the existing geometric fitter increased valid registrations 16/20 to 17/20 and all-case polygon IoU .615 to .705. In 124 synthetic positive transformations of previous real annotated crops the recovery-only condition (current cut plus independently supported transported hypothesis) increased valid fits 61 to 73, all-case polygon IoU .315 to .384. It did **not** add any accepted negative continuations, but it did not remove the 19 baseline errors in the 124 synthetic negative cases. The negative set is not a physical crossing test.

For seven real cropped triplets, one-seed and two-seed current-cut recovery both accepted only two; the second seed adds no demonstrated coverage on this sample. Its accepted masks improved .848 to .864 versus pure transport. Both single-seed transport and current-cut recovery withheld all 124 synthetic negative transforms in the separate motion-only experiment. That is not evidence that the full detection/identity pipeline rejects them all. Keep the two-seed implementation experimental, because the coverage problem remains unresolved.

## New rights-qualified source and model experiment

The primary [FruitSeg30 publication (V3, DOI 10.17632/vkht8pfsp3.3)](https://data.mendeley.com/datasets/vkht8pfsp3/3) states that its authors collected the images and published under CC BY 4.0. The official linked distribution was recovered as [Project-AgML snapshot](https://huggingface.co/datasets/Project-AgML/fruitseg30_segmentation/tree/df9686aa504b6509ccc8365c4ffe8f4f9eb01668), parquet SHA256 `90bd3326fc461e6d892a70c66e85e2dcb51be64daf1505b5cdb3c10a14b5e211`. All 1,969 source rows were inspected. 1,917 passed the dimension and mask QC; 52 did not satisfy the paired dimensions. Image perceptual-hash groups were kept together for deterministic training/holdout separation (1,514 groups, 1,597 training images, 320 withheld source masks). The reported labels are source segmentation masks obtained using background removal; we do not treat these as independently human-verified ground truth. PEAR contributes 69 previously acquired, source-hash-verified training images from separate physical instances. 141 real background crops were included. This avoids imported ImageNet weights and does not add Open Images training data to the new model.

`prepare-licensed-crops.py` builds the manifest and bounded disk-backed crops. `train-frontier.py` implements an own randomly initialized compact model with an edge-supervised contour head and crop-class head; no pretrained weights. The model contract is locked before evaluation, with 215,833 parameters and 30 crop labels (including background). Training is underway separately. The held-out crop classification head does not establish full-image detection, and not every FruitSeg30 crop label can be blindly mapped to the product knowledge catalog.

## Reproduction and release gate

All report values and per-case numeric results are recorded in [metrics.json](metrics.json) and corresponding CSV files. The raw images, masks, and model weights are excluded from this repository. Materialize only locally held and qualified fixtures; input hashes are retained. Run:

```sh
node --test tests/temporal-contour.test.mjs
node research/recognition/frontier/evaluate-contour.mjs /path/to/authorized-crops.json /tmp/contours.json
node research/recognition/frontier/evaluate-pipeline.mjs /path/to/actual-crop-pairs.json /path/to/transform-pairs.json
node research/recognition/frontier/evaluate-memory.mjs /path/to/actual-triplets.json /path/to/transform-pairs.json
python research/recognition/frontier/evaluate-efficienttam.py --repo /path/to/pinned/EfficientTAM --checkpoint /path/to/checkpoint.pt --fixture /path/to/actual-crop-pairs.json --detector-receipts /path/to/detector-results.json --output /tmp/efficienttam.json
node research/recognition/frontier/evaluate-raw-comparison.mjs /path/to/actual-crop-pairs.json /tmp/efficienttam.json /path/to/private-reference-results.json /tmp/raw-comparison.json
python research/recognition/frontier/prepare-licensed-crops.py --parquet /path/to/fruitseg30.parquet --pear-root /path/to/verified-pear-training --out /tmp/qualified-crops
python research/recognition/frontier/train-frontier.py --data /tmp/qualified-crops --out /tmp/own-frontier-model --epochs 16 --steps 100
```

A stronger release needs at least the previous private ROI quality on the same 78-mask regression diagnostic, the external target on the paired real-frame raw-mask comparison, no higher wrong-continuation rate at comparable coverage, and an independent physical rapid-motion, multi-fruit crossing, removal/replacement and no-object test. Measure recognition, wrong-visible-overlay time and reacquisition separately, plus end-to-end p50/p95 camera-to-paint latency on actual devices. Current comparisons are development evidence only. Do not publish a weaker model or claim a frontier result from these small datasets. Preserve the current live build while the tests continue.

## Phase 1 trained result, completed 29 December 2026

The randomly initialized 215,833-parameter model completed all 16 fixed epochs. Selection was based only on the disjoint FruitSeg30 source-mask group holdout. The selected epoch gave .9665 mean overlap on 320 source pseudo-masks (320/320 at ≥ .50). Crop classification accuracy was 56.9%; that is not sufficient for changing the automatic recognizer. The new checkpoint is retained locally, with no imported model weights and no published model weights.

![Own model and conservative fusion comparison](trained-phase1-comparison.svg)

| Earlier diagnostic | Prior private ROI | New own model |
|---|---:|---:|
| PEAR 16 annotated crops, raw IoU | .957 | .948 |
| Open Images 62 annotated crops, raw IoU | .802 | .665 |
| PEAR 20 actual consecutive detector crops, raw IoU | .903 | .914 |

New model only, same fixed-pair geometry and continuity checks: 19/20 valid real registrations (.893 all-case polygon IoU) against 16/20 (.615) for the live colour path. These real pairs are from two scenes. On the synthetic 124 positive transformations, new mask alone produced 85 valid registrations; 35/124 negative transformations wrongly received a continuation, versus 19/124 live. **A more accurate contour alone is not a safer tracker.**

The own `src/frontier-fusion.mjs` therefore admits a candidate only when it agrees with the existing current observed contour and local boundary evidence, or when an invalid current fit is recovered with independent distributed motion and agreement with the newly measured candidate. Its output remains the new current-frame mask, not a transported old surface. Prior identity loss remains terminal. Fusion reached 81/124 positive registrations and 19/124 negative accepted continuations, retaining prior negative count, and improved all-case polygon IoU .315 → .447. On the 20 real pairs fusion retained 16 valid fits and improved all-case polygon IoU .615 → .722. Both measures are development regressions with known classes/crops, not proof of actual same-fruit tracking at crossings.

The broad-photo difference remains unresolved; the trained candidate and fusion are **not production-enabled**. Batch CPU time is not a browser latency claim. Detailed fixed results and numeric cases are in [trained-phase1-results.json](trained-phase1-results.json). Four additional fusion tests extend the local suite to 64 passing tests. The next controlled experiment composes only rights-qualified source images into labelled clutter scenes to improve the domain gap. Synthetic training and held-out synthetic evaluation remain explicitly separate from the real crop regression.

## Phase 2: clutter training and independent classical tracking comparator

Completed ten epochs from the phase 1 checkpoint with no third-party weights. Synthetic compositing improves training diversity but does not constitute a real camera benchmark. The held-out 160 synthetic composites rose from .721 to .919 mean IoU; the held-out 320 source pseudo-masks decreased slightly from .966 to .958. The phase 2 crop-class head scores 62.8% on its source holdout; it remains unsuitable as a detector.

| Fixed diagnostic | Phase 1 | Phase 2 |
|---|---:|---:|
| Real PEAR source crops (16), raw IoU | .948 | .950 |
| Real Open Images crops (62), raw IoU | .665 | .685 |
| Real detector-seeded consecutive frames (20), raw IoU | .914 | .903 |
| Actual frame pairs, fused polygon IoU | .722 | .703 |
| Synthetic positive registrations (124), fused | 81 | 89 |
| Synthetic negative erroneous continuations (124), fused | 19 | 19 |

The phase 2 training objective helps clutter robustness but does not dominate phase 1 or the existing strongest reference. Phase 2 must **not replace phase 1**. The private strongest broad-photo ROI comparator remains .802 and the external actual-pair reference remains .929. The full-pipeline negative count is still too high, despite no increase from baseline.

We also ran the official OpenCV pyramidal Lucas–Kanade implementation as a local comparator, with our own forward/backward, robust geometry, distributed-support and appearance checks. Using the predicted phase 1 seed mask, 109/124 synthetic positives passed and no synthetic negative passed. On the 20 real pairs only four passed (mean raw transported-mask IoU .901 for those four, .180 across all twenty). Median desktop CPU time was 3.03 ms on real pairs, not end-to-end browser latency. Do not infer motion-tracking quality from synthetic acceptance. Neither OpenCV nor its code is added to the shipped app.

![Second-stage benchmark comparison](additional-round-comparison.svg)

[Detailed results and numeric receipts](additional-round-results.json).

### Technique transfer ledger

| Source / evidence | What to take into our implementation | Decision |
|---|---|---|
| Anatomiespiegel arm, head, hand | Coordinate transforms, adaptive smoothing, local registration, identity separation | Adopt the independently verified camera projection and fruit-specific contour geometry; do not copy hand pairing wholesale. |
| PEAR/SEED, FruitSeg30 | Real shape/mask/pose references and group-separated source images | Adopt as research data; keep pseudo-masks and real labels distinct. |
| [FoodMem](https://github.com/GCVCG/FoodMem) / XMem2 | Separate detection/segmentation from short-term memory; reobserve current pixels | Adopt bounded current-frame memory concept, not its heavy stack. Seven triplets did not establish benefit from two-seed memory. |
| [EfficientTAM](https://github.com/yunyangx/EfficientTAM) | External same-frame mask propagation benchmark, current image evidence | Actually executed separately; .929 raw IoU on 20 pairs. No shipped weights. |
| [OpenCV optical flow](https://docs.opencv.org/4.x/d4/dee/tutorial_optical_flow.html) | Multiscale tracking, forward/backward consistency, periodic feature refresh | Actual comparator implemented and measured; real coverage inadequate, not a deployment choice. |
| [TAPIR/TAPNext](https://github.com/google-deepmind/tapnet), [CoTracker](https://github.com/facebookresearch/co-tracker) | Distributed point tracking, explicit visibility, long-term re-detection | Studied architecture, not run; next comparative work needs independent visibility/trajectory annotations. Avoid assuming similar scene-level mask stability implies point accuracy. |
| NutritionVerse-Synth, MFP3D, VolETA, VolETA++, MetaFood3D | Clutter, shape and volume references | Useful for separate training/reference modelling; not direct evidence of fast live contour tracking. |
| Food_MODEL, Nutrilio, FoodOn, FoodData Central, Nutrition5k | Product-to-component relations and nutrition source matching | Separate the semantic data graph from camera tracking. Do not use a nutrition predictor as evidence of geometric alignment. |

The next evidence gap is real multi-object scenes with identity, disappearance/reappearance, and point tracks, including produce outside the original detector classes. A fresh fixed-box eight-object PEAR comparison isolates registration only; it is not an end-to-end detector benchmark. Training weights stay local. Current live application unchanged.

### New camera views: contour quality versus re-localization

Acquired 16 new source images and 16 corresponding masks, two indexed views (17 and 18) for eight held-out fruit/vegetable instances: apple, banana, avocado, lemon, pear, pumpkin, carrot and long pepper. These objects were excluded from own model training, but earlier diagnostics included other views of them. The 16 new single-frame crops were centered on the annotated box to isolate segmentation: live colour path .614 mean IoU (11/16 ≥ .5), phase 1 **.969 (16/16)**, phase 2 .954 (16/16). This reinforces choosing phase 1 for the higher-quality contour reference, not yet as an automatic detector.

The fixed first-view box failed under the abrupt changes between indexed views: only 0–30.1% of the current true object lay inside the old crop for all eight pairs. All geometry variants rejected all eight; classical flow also rejected all eight. Indexed source views are not necessarily consecutive time-sampled phone frames. Low fixed-crop mask overlap is not evidence that the contour network performs poorly when correctly localized; it is a separate re-localization problem. The system needs a current-frame detection and identity association before admitting a new reference. Never continue a stale 3D overlay just because a previous candidate was plausible.

The original mobile-shaped headless browser detector was then run on all sixteen **full**, uncropped RGB images without passing expected masks to it. Post-hoc scoring requires both correct top label and box IoU ≥ .5. Five of sixteen passed, five of the six images in supported categories (apple, banana, carrot); two incorrect labels and nine no-prediction outcomes. This shows directly why excellent oracle-centered contours do not yet justify automatic recognition or a mobile frontier claim. The actual detector test uses the same pinned local model and current threshold settings; browser software rendering is not a physical phone.

To repeat the fresh source test, run `prepare-fresh-camera-pairs.py` with the pinned PEAR frame index and local destination; then rerun the `predict-trained-masks.py`/`evaluate-fresh-pairs.mjs` and geometry pair evaluators on each fixture. For full-frame detection, copy `fresh-detector-browser.mjs` as `actual.mjs` into a local test fixture directory, with existing pinned local TF.js/COCO model, HTML module entry, sixteen declared `cases.json` images and no network calls. `node run-fresh-detector-browser.mjs /path/to/fixture` collects detections. `evaluate-fresh-detection.py` then joins exclusively for scoring with original source-mask receipts. Do not distribute raw data as part of this PR.

### Own full-frame region proposals (no new pretrained weights)

Implemented and ran a multiscale localization prototype that uses phase 1 foreground masks as region proposals and scores recentered candidates using the two own class heads. Input is the full RGB image only; no annotation box enters inference. The same sixteen fresh PEAR views are now a reused diagnostic, not an independent holdout for this development iteration.

| Method | Top candidate located | Any candidate located | Top candidate named & located | Median CPU time (own modes only) |
|---|---:|---:|---:|---:|
| Existing COCO detector | 7/16 | 7/16 | 5/16 | not comparable |
| Own 107-window proposal search | 10/16 | 14/16 | 5/16 | 545 ms |
| Own 19-window coarse search | 12/16 | 12/16 | 6/16 | 126 ms |

Location means box IoU ≥ .5 regardless of label. Candidate recall does not account for false-positive background regions. The current model needs a separate accurate classifier and calibrated abstention; in particular a background prediction must never become a visible product label. The coarse search is a promising sparse detection clock, with the existing per-frame coordinate and contour registration running independently between detections. No mobile latency or improved end-to-end tracking is claimed. [Numeric receipts and reproduction parameters](region-proposal-results.json) retain the two variants. No model was shipped.

### Independent foreground-only identity head

Trained a new 152,550-parameter classifier, keeping the contour weights unchanged. Class-balanced source sampling, shape-preserving foreground crops, no external pretrained weight. Selected epoch seven of ten on the same 320 disjoint source pseudo-mask crops achieved **88.75%** classification (vs 56.9% and 62.8% with the joint phase 1 and phase 2 heads). But source-holdout classification does not establish real-camera generalization. Using only phase 1 predicted masks at inference, the new head labelled 14/20 actual consecutive detector crops correctly vs 10/20 for both prior heads; fresh oracle-centered crops fell to 6/16 vs 8/16 phase 1, and Open Images fell to 5/62 vs 7/62 and 11/62. In coarse whole-frame proposal integration it labelled and localized 5/16 correctly vs 6/16 with the original two-head combination; location recall remained 12/16 candidates. [Complete training and measured numeric receipts](foreground-identity-results.json). Reject this model as a replacement. Further classified real-world scene diversity, rather than solely more synthetic augmentations, is required. No training on the diagnostic sets and no production change.
