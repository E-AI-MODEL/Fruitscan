# Separating individual produce instances
29 December 2026. **Research only. No runtime promotion.**

The previous contour worker could only improve an already valid fit. Here we test the missing upstream step: separate multiple objects, confirm their names, and place a reference overlay on the actual visible shape. The released browser still runs the original detector and registration.

## Source and measurement

The [Open Images official test split](https://storage.googleapis.com/openimages/web/download_v7.html), including its per-instance segmentation masks, supplies 40 prospectively selected scenes with distinct author-profile IDs: 20 development and 20 held out, including four explicit non-target diagnostic scenes per split. All licensed source photos are CC BY 2.0. Four had no qualifying mask after aspect, size and box/mask consistency checks. The remaining 36 have 111 target masks (apple, banana, orange, carrot), plus 17 masks of other annotated produce. Exact prior image IDs and SHA-256 comparisons against 304 accessible prior originals found no matches; minimum dHash distance 11 to those originals and 17 within this set. This reduces known overlap; it cannot establish that the models' upstream pretraining never saw a photo.

The original annotations are not a full inventory of every object in the image. Some images depict sliced, cooked or otherwise prepared produce, not whole fruit. We deliberately did not exclude these after seeing predictions. No claim is made that this sample is representative of a fruit basket or physical-phone operation.

Both pathways run the shipping COCO model and registration algorithms on the same resized photographs in local Chromium with software graphics. Count correctly named detections and registered polygons, matched one-to-one at mask IoU ≥ .50. An unmatched output is not necessarily a wrong classification, because annotation coverage is partial. A wrong-class mask overlap (IoU ≥ .35) is a direct contradictory annotated region. Detection time here is local computation time, **not** iPhone camera-to-display latency.

![Comparison of measured instance overlay outcomes](comparison.svg)

| Held-out outcome (51 target masks, 17 images) | Correct overlays | Registered output | Wrong-class overlaps | Median measured compute |
|---|---:|---:|---:|---:|
| Released baseline | 7 | 11 | 2 | 755 ms |
| Four overlapping regions | 7 | 16 | 3 | 2,752 ms |
| Own frozen voting + ROI + identity | 10 | 17 | 4 | 922 ms |
| Same-name baseline corroboration | 8 | 12 | 2 | 922 ms |
| Observed pixel ownership | 7 | 11 | 2 | 778 ms |

The four-region path improved development results from 6 to 9 correct overlays out of 60 targets; it did not generalize to the held-out group and cost multiple additional detector calls. The frozen own voting/foreground/identity pipeline (previous exact private weights) recovered three further correct overlays on the held-out group but added two wrong-class overlaps and had a new unmatched registered output on a development negative scene. The corroboration filter was examined **after** the initial held-out results; it increased correctly matched overlays by one with no new wrong-class overlaps on that group, but the development negative output persists. It must not be represented as independent validation. The weight-free pixel-ownership calculation used only current valid neighbour masks; no usable new registration was produced. Two independently seeded graph cuts used as an initial recovery path yielded zero recovered full-frame primary fits and one tile registration in the development group; it was not promoted.

## Implementation and decision

- instance-proposals.mjs: source-coordinate tiling, artificial-crop-edge exclusion, preservation of valid primary registrations, one-instance overlap suppression and cross-class ambiguity checks. corroboratedRecovery is a retrospective dual-recognition experiment.
- observed-ownership.mjs: uses a valid neighbour's observed mask to subtract already assigned pixels, rather than a synthetic nearest-centre partition. Requires new boundary evidence and the unmodified anatomical registration gate.
- initial-recovery.mjs: two independently seeded current-pixel graph cuts, both passing the same registration calculation; no missing-identity recovery.
- benchmark.mjs, ownership-bench.mjs and recovery-bench.mjs use real static photographs and the existing pure geometry code, not mock model responses. measurement.json records source IDs, selection, annotation hashes, results, model checksums and timing. All new code remains under research; model weights and raw licensed images are not included.

None of the tested variants passes the product release gate. The target needs a stronger instance detector trained and evaluated with real, group-separated multi-object produce scenes, including explicit distinction between whole products and prepared or cut forms. More unqualified crop inference alone is not the answer. Preserve the existing live release, and do not weaken the gate or promote from this measurement.

## Reproduction

The original source images and annotations can be acquired by running the supplied acquire.py in an isolated study directory after downloading the exact official test annotation CSV and image metadata CSV (URLs in the Open Images download page). It pins source image IDs by deterministic stratification, refuses missing/inconsistent masks and records author URLs and SHA-256 values. The local browser study served the project research and src modules, QA images, TensorFlow/COCO distribution scripts and the exact existing model under a localhost-only static root. run.mjs requires Playwright, Python, the local Chromium executable and these assets. score.py computes the reported one-to-one mask outcomes. The own candidate uses the previous model bundle and prior fixed cutoffs; the owner-only measurement contains all model predictions and source files.

## Separate whole-produce photographic diagnostic

Johnatan Valencia's [Fruits (Apples, Carrots, Oranges) – YOLO Annotations](https://huggingface.co/datasets/johnatanvq/fruits-dataset/tree/7d00aa4b6417858053e53d95f5685cc414c2b9ba) contains 160 original photos and manually annotated object boxes (CC BY 4.0). We fixed a systematic 24-photo selection before running the detector, verified source and label hashes, reviewed the EXIF-oriented boxes and found 69 boxes: 22 apples, 27 carrots, 20 oranges. Many views appear to show the same specimens under different contexts; this is a single-source diagnostic, not independent samples of 69 physical products. No mask annotations exist here, so named registration is scored by its enclosing box IoU ≥ .50, not contour IoU.

| All 69 source boxes | Correct detection boxes | Correct localized registrations | Conflicting class (registered box) | Median measured compute |
|---|---:|---:|---:|---:|
| Released baseline | 39 | 24 | 0 | 447 ms |
| Four overlapping regions | 47 | 35 | 1 | 2,240 ms |
| Own frozen voting + ROI + identity | 42 | 30 | 1 | 660 ms |
| Same-name baseline corroboration | 38 | 24 | 1 | 660 ms |

The much faster own pipeline gains six correctly localized registrations but also one contradictory registered box and five other unmatched outputs. The more expensive grid gains eleven but is about five times slower. The previously frozen corroboration gate does not generalize to this source. These results reinforce the need for independently annotated real multi-object training scenes; they do not justify promotion. The source and raw result checksums are recorded in whole-produce-measurement.json.
