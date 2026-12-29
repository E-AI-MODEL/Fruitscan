# PackEat source qualification and frozen transfer test

29 December 2026. **Research only. No new model was fitted, and the live 3Dscan application has not changed.**

## A source with real object contours

[PackEat](https://www.nature.com/articles/s41597-025-06298-6) documents photographs of 34 produce species and 65 varieties in retail scenes, including packed and unpacked items, multiple views and individual segmentation annotations. The public Zenodo API returned HTTP 403 in this environment. The authors' [Kaggle dataset](https://www.kaggle.com/datasets/sergeynesteruk/packed-fruits-and-vegetables-recognition-benchmark/data) was accessible through its ordinary individual-file API, version 6, with a stated CC BY 4.0 licence.

We read six bounded file-list pages (1,200 entries), the 103,412-row classification metadata and the taxonomy table. We retrieved 26 test-set JPEG/text pairs individually, not the 31 GB archive. Each polygon was validated for finite normalized coordinates and rasterized against that exact source image. All 26 pairs provided 94 usable polygon masks.

There is an important distinction between source files. **A numeric filename in the segmentation split cannot safely be joined to the same numeric filename in the classification metadata.** For example, segmentation file 7478 contains two kiwis; the classification metadata row numbered 007478 describes green peppers. The visual review of 26 pairs found 17 disagreements among 19 visually assessable species and 21 differences between classification count and segmentation-mask count. This disproves our attempted basename join; it is not evidence that the publisher's polygons themselves are erroneous. The classification and segmentation namespaces may simply be different.

We abandoned that join before model inference. Classification-derived bag status, group, variety and count were not used as truth. A single source-only review identified visually clear species, packaging and whole forms and kept uncertain classes separate. The cohort has distinct segmentation test file IDs and no within-cohort dHash distance ≤5, but physical capture groups could not be verified. The 26-image selection was made using the disproved join, so it is not a class-stratified or representative sample. These records are suitable for a limited transfer diagnosis, not release validation or classifier training.

As a second source, the [FruitDet annotation repository](https://huggingface.co/datasets/sirunchained/fruit-dataset-annotation) says 19 categories in its card, but the pinned repository API returned only 150 JPEGs in five actual class directories (apple, avocado, banana, blackberry, carrot). It provides boxes rather than masks, with source image/capture provenance still unresolved. We did not fit or evaluate it.

## Fixed model transfer: 26 photos, 94 true source masks

The existing EAI joint proposal model, previous crop identity and original ROI registration were used without retraining. The earlier v2, v3 and v4 gates were already frozen and did not change. Actual Chromium also ran the released baseline algorithm over the same source photos; all supplemental paths preserve registered primary results.

The 189 class-independent proposals localized 53 of the 94 source mask boxes at IoU ≥ .50, using one-to-one matching. Manual visual labels qualified 26 apple/banana target masks, 19 clearly whole-visible targets; no orange or carrot instances could be confidently assigned in this cohort. Therefore no four-species performance conclusion is warranted.

| Actual proposal identity | Correct matches | Named proposals | Contradictory overlaps |
|---|---:|---:|---:|
| Previous EAI crop identity | 6 | 19 | 3 |
| Earlier fitted verifier v2 | 6 | 35 | 12 |
| Expanded verifier v3 | 0 | 7 | 0 |
| Separated name/whole selector v4 | 6 | 19 | 3 |

| Registered polygon, fixed test | Correct | All registered | Contradictory overlaps |
|---|---:|---:|---:|
| Released baseline algorithm | 7 | 13 | 0 |
| Baseline + previous identity/ROI | 12 | 22 | 3 |
| Baseline + v2 | 10 | 17 | 1 |
| Baseline + old joint whole consensus | 7 | 13 | 0 |
| Baseline + v3 or v4 | 7 | 13 | 0 |

The v2 gain of three correctly matched polygons comes with an explicitly contradictory overlap; the name-only path has four times as many contradictory overlaps as its previous crop identity. This is precisely why a favourable earlier cohort was not sufficient for release. Ambiguous source annotations and unmatched predictions are reported separately in the aggregate receipt. This source test is now inspected; it cannot be reused as a blinded evaluation.

## New qualification contract

The earlier v2 validation selected a gate that accepted one correct crop and no incorrect crops; this was far too little coverage. The expanded validation included one orange identity and no carrot identity. The threshold search had no explicit minimum useful admissions or baseline guard.

The new research qualification gate requires independently verified capture groups and comparable object-level baseline and candidate outputs. It enforces minimum whole/known confusing examples per class, minimum correctly admitted groups and useful total, no loss of a previous correctly admitted object, no increased explicit wrong-name, unknown or nonwhole admissions, and no per-class loss that is hidden by a total gain. The defaults are a minimum evidence floor, not a sufficient claim of production reliability. When any condition fails it returns **no qualified policy**. No thresholds are softened to obtain a pass.

The source crosswalk guard rejects coincident filename stems. It requires exact image equivalence or an explicit source-provided, version-pinned mapping and verified capture groups; neither is available for this attempted PackEat join. Eleven regression tests cover both guards, including one admitted crop, zero admissions, group/identity conflicts, individual baseline loss, and duplications. Test inputs for these guards are synthetic checks only.

## Next step

PackEat's genuine masks are useful as geometric supervision if we can obtain the explicit segmentation class registry and capture-group crosswalk; do not assume a numeric ID corresponds to a classification filename. Obtain independent, whole, mixed-produce positives and verified confusing examples for all target classes, especially carrot and orange. Reserve multiple independent groups per class before another calibration sweep, and score a new untouched cohort. No production publication on these findings.

Exact aggregate metrics, source-class limitations and source hashes are in receipt.json. The owner-only archive contains the 26 source pairs, derived masks, frozen manual review, all model outputs, provenance receipts and full scoring logs. The acquisition/recovery scripts are a reproducible diagnostic of the failed join, not a recipe to assign species from classification metadata.
