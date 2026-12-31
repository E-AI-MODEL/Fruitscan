# Direct instance centres and mask assignment

**Research only.** This round changes no production code or weights. It replaces the experimental centre-vote family as a *research candidate* with a learned, class-specific centre heatmap, separate box regression, pixel semantic mask and displacement to the assigned instance's centre. The original deployed detector is retained as a measured comparator, not silently replaced.

## Source qualification and splits

The [FruitSeg30 publication](https://pmc.ncbi.nlm.nih.gov/articles/PMC11381999/) describes binary masks from automated background removal with manual verification. Those masks are useful as contours but do not distinguish individual touching specimens. The pinned CC BY 4.0 [AgML dataset](https://huggingface.co/datasets/Project-AgML/fruitseg30_segmentation/tree/df9686aa504b6509ccc8365c4ffe8f4f9eb01668) was reviewed, not used as new instance supervision.

- [Open Images V5](https://storage.googleapis.com/openimages/web/download.html): two additional bounded metadata windows (300–360 and 360–420 MB), original 16 mask archive indexes, exact ZIP entry CRC/size and original photo SHA. 271 source photos reserved before inference; 205 qualified (153 eligible for fit/development, 52 fresh heldout). 60 visual exclusions and 6 retrieval failures. The new OI train partition supplies 125 fit scenes and 28 internal development scenes. Source author groups are disjoint from earlier OI plans and between fit and development/fresh; prior/cross-source exact and available dHash screening applied. The heldout source contains 59 target annotations (18 apple, 8 banana, 14 orange, 19 carrot) and 58 other labelled objects; labels do not establish exhaustive annotation of the scene.
- [COCO 2017](https://cocodataset.org/dataset/detection-2017.htm): official endpoints returned 503. A public [structured annotation mirror](https://huggingface.co/datasets/srishti-kaushik/COCO-2017/tree/3e3628d52b78d7e18860087b297efeb282b5a6a1) supplied the pinned 117,590,725-byte annotation table (exact LFS SHA-256). A separate [public image archive](https://huggingface.co/datasets/BoyangZ/coco_train_2017/tree/795a0b8edb4c30e8bb83b733012012638a5966a0) supplied only the selected ZIP64 members using exact byte ranges, ZIP CRC, original filenames and declared dimensions. This validates the selected archived bytes against the mirror, not full byte equality to an unavailable original archive. 430 official **train2017** scenes were deterministically preselected, all retrieved and 408 visually qualified (22 exclusions). Per-image original metadata licenses: 256 CC BY 2.0 and 152 CC BY-SA 2.0; annotations CC BY 4.0 ([COCO terms](https://cocodataset.org/dataset/termsofuse.htm)). The archive's generic license does not override each original image's rights. These photos are for owner-only research; no new model weights or raw photos are distributed here. Physical-object/session and photographer independence across unrelated datasets cannot be proven from COCO's metadata.
- Combined: 613 newly qualified photographs. 676 fit scenes (408 COCO train, 125 new OI train, 143 earlier train-only OI) with 2,142 target annotations: 532 apple, 371 banana, 693 orange, 546 carrot. Explicit other annotations: 1,296. 28 development scenes; 52 reserved fresh scenes; earlier 19-scene/25-target, 56-scene/99-target and 20-scene/69-target cohorts remain frozen regressions, never fit data. Source "whole/partial/unclear" is coarse visual context, not food condition; not all annotated instances are whole products, including prepared carrot/banana.

## Calculation

One 192-pixel letterboxed current frame, 48×48 grid; 205,088 parameters, random initialization, own depthwise multiscale encoder and FPN. Outputs: four class-specific centre heatmaps, shared fractional centre/box size, whole-context score, five-class semantic pixel logits and two offset-to-instance-centre components. Supervision uses original instance masks, keeps overlapping semantic labels unknown, and does not invent negative labels outside OI's explicit annotated pixels (COCO target classes use its conventional complete-annotation training context). Instance centre and whole-context labels are evaluated separately. Global RGB/geometry, field and exact projection calculations are deterministic; no external model service or generated training photos.

A predicted semantic pixel belongs to a proposed instance only if its predicted centre agrees with that instance, the class agrees, and it lies within the predicted box tolerance. A separate static adapter projects only that predicted region into the existing, byte-verified production registration modules (Anatomiespiegel-derived orientation points); no reference mask enters the fit.

Phase 1: 12 fixed epochs; development-only epoch selection (raw correctly named geometry first, then mask fit, then fewer unmatched admissions). Phase 2 was predeclared on development epoch 10, before prospective results were read: 24 more epochs from phase-1 development-selected checkpoint, additional centre classification cross-entropy, differentiable box IoU and foreground Dice; source balance 50:50, W/P/U context sampling weights 1.6/.7/1.0. Same source data and fixed test cohorts, no heldout fitting or threshold selection. Score/whole grid only on development; eligible only if conservative precision ≥80% and ≥8 admissions. No eligible grid means the fixed .35/.55 test is a **diagnostic**, not an authorized operating threshold. Eight proposals maximum; geometry proposal cutoff .10. Scores are not calibrated food or freshness measurements.

## Actual comparator

The exact deployed main revision `458bdf45cc66c6b0e2fe63c5075ea7bea2b030da` uses TFJS COCO-SSD lite_mobilenet_v2 v2.2.3. All six model artifacts matched the production lock SHA and size. The headless browser replay used the current 640-pixel full frame, conditional .68 centre crop when no supported score ≥.58, original detector score .50 and exact current first-frame .58 track admission. This is measured production *recognition* behavior, not a physical mobile camera test, temporal tracking test or final UI/texture registration. We compare prior research vote+dense and hybrid region stages on the identical fresh inputs too.

Metrics use one-to-one assignment with box IoU ≥ .5. Correct admissions are matched correct target labels; wrong admissions are matched wrong labels; unmatched admissions are unknown, not verified false positives. Conservative precision counts all admissions in the denominator. The reference-mask/centre diagnostics are separate upper-bound tests, not automatic detection. Polygon IoU at the grid measures static overlay shape only, not hidden anatomy.

## Independent fresh results

| Method | Located target boxes (59) | Correct admissions | Wrong matched names | Unmatched admissions |
|---|---:|---:|---:|---:|
| Previous dense votes | 25 | 5 | 2 | 16 |
| Previous hybrid regions | 21 | 5 | 2 | 31 |
| Direct centre (12 epochs) | 11 | 0 | 0 | 0 |
| Direct centre (continued) | 17 | 4 | 5 | 32 |
| Locked live detector | 15 | 15 | 8 | 14 |

The research geometry counts use up to eight proposals (including unadmitted proposals); the live detector count is accepted class-filtered tracks only. Compare correct/wrong/unmatched admissions directly, not the differing raw geometry scope.

![Evaluation on independent source photographs](comparison.svg)

## Regression and diagnostic scope

| Frozen cohort | Target annotations | Phase 1 located / correct / wrong / unmatched | Phase 2 located / correct / wrong / unmatched |
|---|---:|---:|---:|
| regression19 | 25 | 3 / 0 / 0 / 0 | 6 / 1 / 1 / 9 |
| regression56 | 99 | 27 / 0 / 0 / 0 | 39 / 7 / 8 / 29 |
| regression69 | 69 | 18 / 0 / 0 / 0 | 22 / 5 / 4 / 9 |

- Phase 1: development threshold score 0.35, whole 0.55; 0/0 conservatively correct admissions, eligibility **False**. ONNX model 877,008 bytes.

- Phase 2: development threshold score 0.35, whole 0.55; 1/30 conservatively correct admissions, eligibility **False**. Selected epoch 11 of the 24 continuation epochs; phase 1 selected epoch 12 of 12. ONNX model 877,008 bytes.

- Phase 1, development-only given-centre diagnostic: top identity 8/35; given-centre decoded bbox IoU ≥ .5 14/35; both 5/35; source-mask semantic top 1/35. Known centre/mask diagnostic, not detection.

- Phase 2, development-only given-centre diagnostic: top identity 12/35; given-centre decoded bbox IoU ≥ .5 16/35; both 6/35; source-mask semantic top 9/35. Known centre/mask diagnostic, not detection.

### Static registration and local browser

- Phase 1: actual predicted masks passed into unchanged current registration; 0/0 correctly admitted targets registered; 0 reached polygon-grid IoU ≥ .5; 0 wrong matched and 0 unmatched registered. Browser WASM exact-input parity: True; 3 frames, model computation range 53.4–146.2 ms, decode 2.0–6.0 ms, observed maximum tensor error 0.000168.
- Phase 2: actual predicted masks passed into unchanged current registration; 3/4 correctly admitted targets registered; 3 reached polygon-grid IoU ≥ .5; 5 wrong matched and 16 unmatched registered. Browser WASM exact-input parity: True; 3 frames, model computation range 49.6–167.6 ms, decode 1.7–5.8 ms, observed maximum tensor error 0.000456.
- Locked live detector: webgl software browser; 52 fresh images, conditional crop used 27, median inference time 1339.2 ms (range 572.9–4970.5). Different workload/timing cohort from the three WASM parity frames; no physical-phone speed claim.
- Optional fallback, separate predeclared development gate: 15 empty live development frames, eligible policy False; 24 empty live fresh frames, 0 added admissions, 0 matched correct with polygon fit. No live decisions replaced. If gate refused, no addition is a deliberately unchanged baseline, not a gain.

Six deterministic decoder/registration unit tests passed (synthetic tests only; source tests above are real photos).

## Release decision

Keep this isolated in PR 10. The full independent recognition and registration requirement is not satisfied. The direct calculation is sufficiently small to run in WASM, but neither a small model nor large training-source count proves better product recognition. The live detector yields 15 correctly named admissions, versus 0 and 4 for the two direct candidates. Do not merge as production. The given-centre diagnostic makes the bottleneck more precise: even when the centre is supplied, the continued head gets only 12/35 target classes right, and only 6/35 both named and correctly boxed. The median correct-class score at that supplied centre is .062. The registration stage cannot repair wrong instance identity: 21 of 24 valid-looking fits correspond to wrong or unmatched admissions. The current live detector is also far from full coverage (15/59 correctly named), so preserving it is a comparative choice, not a claim that the product is finished. Next: use substantially more **whole, independently separated** real camera objects rather than prioritising prepared dishes and tiny pieces (322 fit scenes whole-context, 220 prepared, 134 unclear), train and assess the identity representation separately from geometry, and retain the strongest existing detector for actual identities until an independently validated replacement beats it. Do not loosen thresholds to manufacture larger counts. Evaluate on new untouched source groups before any later release. The source and model/evaluation artifacts are retained privately with verified hashes.

## Admission assignment correction (31 December 2026)

The original report above is a frozen receipt, not a result produced by the corrected scorer. The previous all-proposal assignment could let a rejected proposal consume the sole match to a truth box. `scoring.py` now retains that raw geometry assignment and separately matches only admitted predictions, maximising one-to-one valid box matches before overlap. It does not use class to choose matches. Both training phases use the corrected scorer for future development selection. Seven deterministic tests cover the reproducing case, rejected whole-context confidence, mask attribution, wrong/unknown names, duplicates, empty sets and one-to-one assignment.

A retrospective, **box-only** replay of all 294 archived phase/scene records, using the original locked .35/.55 thresholds, reproduced the original reported admission counts before the correction. Phase 1 (147 scenes) admitted nothing. Phase 2 (147 scenes) changes two matches:

| Frozen phase-2 cohort | Correct (old → corrected) | Wrong | Unmatched |
|---|---:|---:|---:|
| Fresh, 52 scenes | 4 → 4 | 5 → 6 | 32 → 31 |
| regression19, 19 scenes | 1 → 1 | 1 → 1 | 9 → 9 |
| regression56, 56 scenes | 7 → 8 | 8 → 8 | 29 → 28 |
| regression69, 20 scenes | 5 → 5 | 4 → 4 | 9 → 9 |

No new inference or training was performed; neither thresholds nor selected checkpoints were changed. Correct match identities are unchanged in the fresh cohort; the additional correct regression56 pair needs its original truth mask before corrected mask metrics can be reported. Epoch/grid selection effects are not established by this replay. The conclusion that the direct candidate was not release-ready is unchanged. The earlier metrics, chart and receipt are preserved as measured with the old scorer. `admission-assignment-replay.json` records the aggregate and result-file hashes. Run `python -m unittest discover -s research/recognition/direct-instance -p test_scoring.py` and `python research/recognition/direct-instance/audit_admission_assignment.py <owner-evidence.zip>` with NumPy and SciPy installed. The replay reads only the two JSON result and threshold records, not photos or model weights.

## Reproduction

The public code contains the actual network, loss, decoder, registration adapter and training stages. The owner-only source/evidence packages contain the original verified source receipts and model artifacts, not published weights. For local private reproduction use Python with PyTorch CPU, NumPy, Pillow, SciPy, pycocotools, ONNX and ONNX Runtime. Set EAI_DIRECT_DATA_ROOT to the verified new source directory, EAI_DIRECT_OUTPUT_ROOT to a separate writable output directory, and EAI_PREVIOUS_PIXEL_ROOT, EAI_PREVIOUS_IDENTITY_ROOT, EAI_PREVIOUS_REGION_ROOT, EAI_PREVIOUS_COCO_ROOT to the prior verified source directories. The previous dense Python source adapter must be present in its source directory; the owner archives include it. Execute train.py then phase2.py, preserving both prior and fresh splits. At the original experiment revision, the public training scripts differed from the executed private scripts only by configurable paths. The subsequent admission-scoring correction is described above. Run node --test decoder.test.mjs register.test.mjs for the deterministic checks.
