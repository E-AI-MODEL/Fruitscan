# Joint instance voting and semantic evidence

29 December 2026. **Measured research candidate, not a production release.** This round targets an actual upstream problem: locating individual visible objects, then qualifying their identity and whether an intact reference is applicable.

## Actual data acquisition and model

We acquired a bounded selection from the official [Open Images TRAIN segmentation data](https://storage.googleapis.com/openimages/web/download_v7.html). Rather than downloading full multi-gigabyte source archives, the acquisition reads four ZIP central directories and a fixed 60 MB image-metadata range. A deterministic, source-attributed, unique-author selection yielded 71 planned photos, 68 acquired photos/165 actual masks after excluding three prospective-author collisions. Each exact compressed ZIP member was individually read using byte ranges, checked against its central-directory CRC and decompressed length; image and mask SHA-256 values, source licences, URLs and computed mask boxes are recorded. We excluded nine photos before inference because of incidental identifiable persons or altered/illustrated imagery. The other 59 qualified source images were separated into 45 new training and 14 new validation photographs by author and class/form grouping (101 and 32 annotated masks respectively). We preserved 120 replay photos from the previous training-only receipt. Unannotated pixels do not become training negatives. The visual review distinguished clear whole produce, prepared/peeled produce, and ambiguous context; it is a photo-level annotation and not a calibrated ripeness measure.

The warm-started EAI model continues the original 64×64 centre-offset/size computations and adds ten semantic pixel logits and a two-logit whole/prepared context head. Four local CPU epochs, with previous centre-vote weights retained as initialization, use observed masks only. Overlapping contradictory masks are ignored. The whole/prepared head is supervised only where the visual source-level context was clear. It is an experiment, not a food safety or physical internal measurement. The candidate is a 3,555,976-byte private ONNX export; the actual weights remain in the owner's evidence archive.

Validation on new training-source held-back authors: the original frozen proposal model found 15 of 32 mask-derived object boxes, the selected joint model found 20. However, additional unmatched proposals increased from 55 to 85. The selected fourth epoch is recorded in receipt.json, together with all epoch results. This is a geometry result, not a standalone classifier accuracy result.

## Prospective assessment

A new official TEST cohort was frozen before fitting and inference, with visual context strata fixed before predictions. Of 32 selected photos, 30 had usable official masks; four were excluded from the separate-source result before inspecting candidate predictions because a prior source author or near-duplicate dHash was found. The remaining 26 photographs have 49 target masks (apple, banana, carrot and orange). Training and earlier tested photo receipts were compared for exact matches, author overlap and perceptual proximity; this cannot establish that upstream pretrained networks never saw a photo. Other annotated produce masks remain separate, not definite negatives for the entire product catalogue.

Class-independent proposals are matched one-to-one against the bounding boxes derived from official masks (IoU ≥ .50). Correctly named registered overlays are separately matched one-to-one using their actual emitted polygon against those masks (IoU ≥ .50). No inference of registration losses is made by subtracting independently matched aggregate counts. Unmatched predictions are not automatically false labels because images may contain unannotated objects. Wrong-class overlaps (IoU ≥ .35) are contradictory annotated regions.

| Independent 26-image cohort | Original EAI vote | New joint model |
|---|---:|---:|
| Class-agnostic boxes correctly localized (49 targets) | 22 | 27 |
| Total proposals | 185 | 184 |
| Unmatched proposals overlapping a different annotated produce type | 15 | 11 |
| Median proposal calculation, local ONNX WASM | 30.9 ms | 35.4 ms |

The new semantic branch named only 11 of its 27 matched boxes correctly before identity admission. On the clearly whole-visible group, both models located 5 of 17 target boxes; the extra localization was in other contexts. Thus the overall five-box increase is not evidence that the fruits-in-a-basket case has been solved.

| End-to-end static-image candidate (49 targets) | Correct registered polygons | All registered outputs | Wrong-class overlaps | Median compute |
|---|---:|---:|---:|---:|
| Released baseline | 8 | 11 | 3 | 587 ms |
| Baseline + previous vote/ROI/identity | 11 | 18 | 6 | 873 ms |
| Baseline + new vote/ROI/identity | 13 | 24 | 4 | 949 ms |
| New semantic consensus | 8 | 11 | 3 | 949 ms |
| New semantic + whole context consensus | 8 | 11 | 3 | 949 ms |

Both supplemental paths preserve valid primary registrations. The new proposal network improves correct registration relative to its predecessor and reduces contradictory registered overlaps compared with that predecessor, but remains worse than the shipping baseline on contradictory overlaps. The semantic and whole-context filters eliminate the extra output entirely at the fixed tested thresholds. Therefore none qualifies for release. Local timing combines browser COCO detector and separately executed one-frame ONNX computations; it is not measured end-to-end live mobile camera latency.

![Held-out geometry and registration results](comparison.svg)

Actual Chromium browser parity was measured on three exact source frame tensors (whole, prepared, other). All three produced identical decoded proposals versus local Node WASM, maximum tensor difference 0, with local browser model inference 20.5–32.2 ms. No network request left the local test server. This verifies genuine model execution in a mobile-shaped browser viewport, not a live physical iPhone test, and not an independent model accuracy claim.

## Decision and next work

Retain the verified current EAImodel.nl release. The evidence supports rebuilding the crop-level identity layer on independently annotated real actual proposal crops, including confusing whole versus prepared or other product cases. The new geometry network must be evaluated using a fresh independent cohort after further tuning. Do not promote the joint candidate, disclose private model weights, weaken alignment admission, or simply repeat wide tile searches. Source acquisition scripts, training code, decoder and unit tests are included, with numerical source and model pins in receipt.json. The owner-only evidence contains retained source files, exact private weights, full model outputs and evaluation scripts.

## Follow-up: isolated object verification

See [the per-object comparison](../instance-verifier/README.md). The official class registry also corrects the earlier local mapping /m/015x4r: cucumber, not tomato. The target identifiers and original historical measurements are unchanged. The earlier cohort remains available as recorded at this commit; future acquisition uses the verified registry.
