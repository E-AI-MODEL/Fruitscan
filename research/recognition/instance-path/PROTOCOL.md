# Protocol for the fresh holdout, fixed before any holdout inference

Written and committed before either system ran on the holdout split. Results are added
to `README.md` afterwards, whatever they are. Nothing below may be changed or retuned on
the outcome; a second attempt would need new images.

## Systems

| name | what runs |
| --- | --- |
| `live` | `detect()` of the shipped app: COCO-SSD Lite MobileNet v2, score .50 / track .58, plus its central-crop second look, plus production colour surface and registration |
| `instance` | `src/instance-recognizer.mjs` with the files in `data/instance-model-lock.json` and the constants in `src/instance-recognition.mjs` and `src/instance-surface.mjs` as committed with this file |

Both run in Chromium through `browser-benchmark.mjs` on the same decoded photos. `live` uses
the TensorFlow.js wasm backend: on 12 development photos it gave the same admissions as
the production WebGL backend (largest difference 7e-7). `instance` runs with an
unlimited crop budget, as the app does for a photo; live video spends 4 crops per frame.

## Data

Open Images `test` partition, selected by `plan_splits.py` (salted hash, CC BY 2.0 only) and
qualified by `fetch_images.py` (technical checks only). No author occurs in another split;
photos in COCO 2017 and image ids named in earlier research here are removed. The earlier
52-photo holdout is not public in this repository and is not reused, so the numbers are not
comparable one to one with the earlier 15/59.

State labels (`form_labels.json`) were made from source crops by one reviewer, with model
assistance, before inference and without showing predictions.

## Metrics

Class-blind, one-to-one, IoU >= .5, most pairs first, then largest total IoU
(`evaluate-core.mjs`). Pairing for accepted objects uses admitted objects only.

1. **Primary:** correctly located *and* named individual targets, `instance` minus `live`,
   with a 95% interval from resampling photos.
2. Raw geometry recall, accepted geometry recall, name accuracy given location.
3. Wrong admissions: on another target, on another annotated product, in a pile of another
   product, or of a class verified absent. Reported as counts and as *verified precision*.
4. *Conservative precision*: every unmatched admission counts as wrong.
5. State: whole / prepared / unknown as a full table; unknown is its own answer.
6. Overlays against published masks: number, right name and whole and IoU >= .5, mean IoU.
7. Photos where `instance` finds fewer correct targets than `live`.

Open Images often annotates a pile as one group and leaves single items out. Unmatched
admissions that are not explained by an annotation are therefore reviewed: at most 60 per
system, chosen by hash, shuffled and shown without system name; the answer is right
product / wrong / cannot tell. This review is secondary and by one reviewer.

## Decision rule

`instance` is worth a next step only if the interval of (1) is above zero **and** verified
precision is not lower than `live`. Neither outcome authorises a release: phone timing,
real video and an independent reviewer are still missing.
