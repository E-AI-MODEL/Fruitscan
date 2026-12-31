# Instance geometry: new source-only training and frozen prospective evaluation

**Research only.** This round fixes the underlying observed-pixel proposal geometry, not the presentation layer or final fruit identity. It does not activate any model in production. All original source images, source identifiers, example tensors, training receipts and private weights remain in owner-restricted evidence. No weight fingerprint is published.

## New data and qualification

- Original [COCO 2017 annotations](https://cocodataset.org/dataset/termsofuse.htm) (CC BY 4.0) via the pinned [public mirror](https://huggingface.co/datasets/merve/coco/tree/9e50abcdc1361852f34841af4939cbcd2d37c92f). Exact annotation-file checksum and individual image licence metadata verified; 64 development images selected before inference, all retrieved. One near duplicate and five privacy/other source exclusions. Qualified 58 photos: 41 training and 17 development-validation. These are originally COCO validation images deliberately used as **development material only** for this study, not a COCO benchmark claim. Flickr CC BY or CC BY-SA licences are recorded with the source, nothing distributed. Same-source development-validation uses distinct photos but author/specimen independence cannot be established. COCO masks include prepared and cut objects, not solely whole produce; non-target negatives only derive from individually annotated other classes.
- Replay uses the exact 45 original Open Images **training** photos from the previous joint model, not its validation or test photos.
- New prospective source: 26 preselected official Open Images TEST images. Individual CC BY 2.0 licences, official class registry (including peach, potato, tomato, lemon), actual supplied masks, unique OI author groups and exclusion of 232 recorded previous OI author groups checked. 610 available previous image hashes compared before inference; cross-source COCO author grouping is unknown. All 26 downloaded, 20 qualified; 6 excluded by source-only review (no valid mask, people, composite or citrus ambiguity). 69 target and 19 non-target instance mask envelopes, 12 scenes with whole/tree/packed products and 8 prepared/mixed scenes. The candidate was fixed before prospective inference. No tuning on this set.

## Two different experiments

1. Expand the current center-vote proposal pool with lower-cut voting and observed semantic connected components. Learn a small class-independent proposal-ranking function on 44 matched-target and 67 explicit-other/fragment training cases; 747 unknown/ambiguous proposals excluded from fitting. The equal-budget variant retains cap 8; a distinct supplement retains original proposals, at most four additional candidates and fixed rank score >=0.70. This is **not** a class classifier.
2. Train a bounded dense residual readout on the frozen 48-channel backbone. Actual source instance masks supply pixel-level center and log-size targets. Fit residual geometry by weighted L2 ridge and a prior-logit-anchored objectness correction by regularized logistic likelihood (86 training photos, 47,702 geometry pixels, 80,899 labelled objectness pixels). No unknown pixels as negatives; ambiguous overlap ignored. Banana/carrot carry fixed 1.5x weight. Geometry-only and geometry+objectness are separate fixed paths; residuals are clipped and half-scaled, existing semantic and whole-object channels remain unchanged. The original source detector cutoff and cap 8 stay fixed. All fitted parameters are private. `fit_dense_readouts.py` exposes the fitting and bounded application calculations, without private weights or images.

## Real-image results

Each value is the number of correctly located **proposal boxes** at mask-enclosing-box IoU >=0.5. One-to-one matching, not identity accuracy or contour/polygon fidelity. Different development tables use full-resolution or 64-grid mask envelopes; compare within each row, not across rows.

| Cohort | Targets | Baseline | Equal-budget ranker | Baseline + ranker | Dense geometry | Dense geometry + objectness |
|---|---:|---:|---:|---:|---:|---:|
| New COCO development-validation | 46 | 10 | 9 | 10 | 13 | 12 |
| Frozen Kitchen regression | 68 | 44 | 34 | 44 | 44 | 42 |
| Frozen OI regression | 72 | 39 | 34 | 39 | 37 | 34 |
| Fresh OI prospective | 69 | 28 | 23 | 28 | 30 | 30 |

The new prospective source shows banana 6→7/12 and carrot 4→5/29, with apple 13/13 and orange 5/15 unchanged for either bounded dense residual. The geometry-only candidate also matches 14 rather than 11 annotated other objects; combined objectness matches 13. These are region proposals, not wrong identities, but additional downstream verification is still necessary. Unknown proposal overlaps are counted separately. In the previous Kitchen regression the geometry residual raises banana and carrot each by one but loses two apples. On the prior OI regression it loses two target box matches. The ranked proposal pool is rejected: more outputs without a generalizable gain.

The dense residual is a useful candidate but **fails release non-regression and overall recognition quality**. The first selection gate remains per-instance recognition and correct registered overlay, especially slender/clustered produce and confusable named classes. No claim is made about exact internal structure, whole-fruit fitness, or actual mobile movement.

## Execution and reproducibility

Three exact real development input tensors executed in mobile-shaped Chromium (390×844) using local WASM: max new CPU/WASM output error < 1.5e-5, semantic channels exactly unchanged; decoded box count equal and max grid-coordinate error < 2.6e-5. Candidate model compute 27.1–31.9 ms in this software environment, not physical iPhone end-to-end latency. No outside calls or page errors. Five synthetic unit controls pass (finite/bounded proposal geometry, empty tensor, cap, baseline preservation, threshold). The [aggregate receipt](receipt.json) contains the detailed metrics, source revisions, public source checksums and audit limitations, not private artifact metadata.

Next: improve object-level semantic verification independently on new train-only potato, peach, tomato and lemon masks; reserve new capture groups for final evaluation and compare actual registered overlays and moving-camera results. Do not repair by fitting or selecting from the prospective test, COCO validation or prior Kitchen/OI regressions. Production remains unchanged.
