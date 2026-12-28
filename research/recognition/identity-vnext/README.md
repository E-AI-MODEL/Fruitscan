# Product identity vNext: independent source images and actual boxes

Research only, base `5d3414fc13bdf73d7b2a8b70a404085bb20dd6c2` (continuous coordinate tracking stays untouched). The previous 10/16 result is not sufficient. This experiment separates proposal coverage, identity decision, and reference registration. No app, model weights, source photos, credentials, or main-branch changes are published.

## Source and split

- 771 labelled training crops, 208 specimen/image/type groups. Original 599 crops + 172 new masks from 46 additional Open Images images. The 3-fold group split keeps the same specimen/image/type together and contains all ten labels in each fold, including avocado, unlike the previous single grouped validation split.
- New Open Images validation subset: 47 source images, 63 supported annotated objects (apple 14, lemon 32, orange 17), 109 explicitly annotated non-target objects, separate 46 new training images. The old 16 PEAR and 62 supported Open Images oracle crops are retained as diagnostics, not the new independent test.
- New Fruits-360 multi phone photographs: 29 acquired, 23 scored after pre-inference visual annotation audit, 64 supported object points and 26 non-target points. Cluttered produce displays, phone photos, different files, manually marked visible specimen centers. Six source images excluded for ambiguous/tiny specimens or composite images, one annotation revised before scoring. A sparse point test is not a full object inventory or a measured bounding-box IoU; instances can share a scene and their physical independence is not established.
- The 70 scored fresh source images have distinct file identities. Exact and perceptual duplicate audit against 349 training-source images and ten older phone photos found no cross-split suspect at Hamming distance <=4; not proof of no related scenes.
- Fruits-360 multi pin `0e643ac3c54da713c2bce0307d6e725f35e821e2` by Mihai Oltean, [source](https://github.com/fruits-360/fruits-360-multi/tree/0e643ac3c54da713c2bce0307d6e725f35e821e2), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Open Images [official source and licensing](https://storage.googleapis.com/openimages/web/factsfigures.html), dataset annotations CC BY 4.0; source image metadata explicitly claims CC BY 2.0, individual image rights require verification before distribution. Original licensed images, masks, and heads remain owner-local; no source media are redistributed. File-level source hashes, sparse labels and source links are recorded here. The full numeric evidence and private checkpoints were read back byte-for-byte from owner storage.

## Own method

A frozen D-FINE Objects365 region proposal is independent of identity. The same binary EAI ROI produces a visible foreground, and its measured 2D extent, eccentricity, coverage, texture and color distribution are encoded as geometric/appearance features. These are statistical descriptors, not chemical measurements. The original CLIP representation is supplemented with the own contour features; a second local MobileNet feature source was also evaluated on neutralized foreground crops. Group-balanced logistic heads are fit from the source groups, never from fresh test or diagnostic labels. This affects classification, not the continuous motion or existing optical registration. Thresholds chosen only on grouped out-of-fold predictions (precision >=.92 and negative FPR <=.025, at least 40 admissions and six represented correct classes). No threshold was lowered to increase the old 16-image score.

The strongest training-selected fusion model: OOF precision .931, recall .474 among 511 supported crop examples (242 correct accepted / 260 accepted); negative FPR 4/260; 208 groups. CLIP+geometry: OOF precision .935, recall .425. Lightweight-only did not qualify (.632 precision, .084 recall). Mobile feature checkpoint is the already available local diagnostic model from the prior experiment; upstream card lists other license, no distribution or production authorization assumed. The strongest candidate is unqualified for release on both quality and model/source rights. The model-agnostic own JavaScript head numerical parity against Python is verified over 75 vectors (max probability error <2e-15), three tests pass.

The previous head is recomputed using the exact same Node ONNX runtime as new candidates. Direct comparison of cached Python CLIP embeddings found a .9838 cosine on a checked sample, so all visual features were recomputed under one runtime rather than mixing them. Old published numbers remain historical. Registration uses the existing EAI point structure and same ROI rules; exact model hashes in `source-and-run-receipt.json`.

## Actual detector results

Counts below are **class identity matched to a known annotated target**, correct identity+valid registration reported separately. Unmatched accepted boxes in sparse/nonexhaustively annotated images are unknown, not asserted as false or correct. One box cannot claim multiple target points.

| test lane | old head correct | strongest correct | old wrong matched | new wrong matched | old→new correct registrations |
|---|---:|---:|---:|---:|---:|
| old PEAR full frames (16) | 10 | 11 | 0 (+1 unmatched accepted) | 1 | 8→9 |
| new Open Images full frames (63 supported +109 negative) | 20 | 31 | 7 | 4 | 19→28 |
| new phone sparse points (64 supported +26 negative) | 11 | 13 | 1 | 3 | 7→8 |
| old market points (41 supported +27 negative) | 9 | 11 | 2 | 1 | 9→11 |

New Open Images: matched precision .741→.886; supported recall .317→.492; explicit negative admissions 5→1, 14 accepted boxes not matched to an annotation (vs 10 previously). Crop-only diagnostic on the same fresh 63 targets correct 21→32. On old 62 oracle targets 25→39 under these recomputed gates. Full classification findings depend on proposal and contour quality. Lemon's correct count improved 8→18/32; orange 3→5/17; apple 9→8/14. Rare classes lack enough fresh independent sample; four visible avocado points in one phone scene were not identified. New strongest false phone matches include orange-colored tomatoes and one pear as apple; earlier zucchini-to-avocado failure is absent at the marked diagnostic point and new zucchini points, but no guarantee for other images.

## Two additional proposal experiments

**COCO complement.** High-score COCO alone detects four correct old PEAR specimens but on fresh annotated phone points admits three incorrect, all negative. Requiring COCO confidence >=.75, valid contour registration and agreeing own head before fusion, resolving overlapping disagreements, does not increase fresh recall: strongest OI remains 31 correct, phone remains 13 and wrong matched grows 3→5. Reject this fusion rule. Do not equate the old missed apple complement with general improvement.

**Fixed overlapped tiles** on the same crowded phone scenes, not an independent second evaluation: four overlapping windows with 62% image width/height, no label-conditioned selection, discard artificial tile-edge truncation, deduplicate against full-frame proposals. 146 new unique candidates; the one-to-one class-agnostic proposal coverage rises 23/64→42/64. With the already frozen strongest head, correct 13→20/64, registered 8→14, wrong matched remains 3. Unmatched accepted boxes jump 40→81, not proof they are incorrect or correct. It costs a median 4.28 s for four tiles on the **test cloud CPU** (full-frame ~.892 s in Node WASM). This naive exhaustive approach is too slow and incomplete for continuous camera use. Separate development report, no production deployment.

## Next engineering decision

The source evidence shows two distinct bottlenecks: class confusion remains (citrus/avocado, tomato/orange, pear/apple), but on a crowded phone image most visible fruit are missed before classification. Prioritize a small produce-specific detector/instance splitter and adaptive region proposals (not whole-frame exhaustive tiling every video frame), plus new disjoint real photos/hard negatives from more varieties. Preserve automatic recognition, temporal point registration, and abstention. A class without reliable reference geometry must remain separate from its recognition result. No publication while precision, coverage, latency, license, and real-device behavior are insufficient.

## Reproduce

Scripts are research runners with documented original local directory defaults; use the existing pinned source bundles and exact model checksums in the receipt. Run acquisition only for source files you have rights to access. Use `prepare-train.py`, `prepare-full.py`, `full-proposals.mjs`, `prepare-eval.py`, `extract-features.mjs`, `eval-masks.mjs`, `train_heads.py`, `evaluate_heads.py`. The two additional experiments have separate preparation and scoring scripts. Raw crops, cached vectors, private heads and full detailed results are deliberately not committed. `identity-linear.test.mjs` tests the own numerical head logic without weights. `verify-parity.mjs` runs with the private owner checkpoint. This does not claim a browser or physical iPhone test for recognition vNext.
