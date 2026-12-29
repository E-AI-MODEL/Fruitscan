# Individual identity and confuser rejection — research experiment

**Release decision: rejected.** This does not change the live scanner. The experiment keeps the earlier current-frame geometric proposal decoder fixed and adds an independently trained crop identity head. The existing joint model's semantic head is a direct experimental comparator, not the production recognizer.

## Sources and split

[Open Images V5](https://storage.googleapis.com/openimages/web/download.html): official TRAIN mask archives and the official image metadata CSV. Eight archive prefixes were inspected, in two bounded metadata windows. 84 source images were preselected before inference; 62 qualified (44 fit, 18 held out). 21 were excluded by visual review (ambiguous label, altered image or visible person) and one retrieval failed. The heldout group was fixed before training; 662 available historical image hashes were consulted, and source author groups were unique and separated from known prior Open Images groups. Subject identity across unrelated datasets cannot be established.

Exact class identifiers were checked against the official class descriptions, in particular cucumber `/m/015x4r` rather than tomato `/m/07j87`. Target classes: apple, banana, orange, carrot. Explicit confusers: peach, potato, tomato, lemon, cucumber; pear and pumpkin are other annotated crops. Unknown proposals do not constitute negative labels. The additional training data include whole produce and prepared produce. The new heldout cohort contains no qualified banana masks and only 13 target instances, so it is not a comprehensive coverage test. The 45 earlier official TRAIN-only fit scenes are replayed; no previously inspected test scenes enter fitting.

## Model and test

- Frozen 48-channel own backbone, 256×256 isolated crop; objectness-weighted global, central and peripheral feature averages with semantic/whole predictions and crop aspect ratio. No reference mask enters the crop inference.
- 89 training scenes and 332 mask-associated crop examples (reference boxes and matched proposals). Multinomial L2 logistic head, C=.25, scene-balanced weights. Separate binary whole/partial head: 73 examples from 41 visually qualified single-mask scenes.
- Identical original proposal decoder, .65 cutoff, max eight boxes. Identity threshold .55, margin .15, whole score .60 fixed before heldout inference. One-to-one box IoU >=.5 for matching. Reference-crop classification is diagnostic only; it is not automatic detection.
- The browser runs the actual feature extraction and classifiers using a local WASM model. Three prepared crop tensors match the offline decision, maximum identity score error 3.68e-7 and whole score error 1.12e-6. Crop model computation 30–114 ms; JS feature and head evaluation 35.5–52.8 ms (three cases, software browser, not physical phone). Six code-level tests pass.

| Result | Existing joint semantic head | New crop head |
|---|---:|---:|
| Heldout source reference crop top-class correct (39 masks) | 0 | 16 |
| Heldout automatically located target boxes (13 targets) | 7 | 7 |
| Heldout accepted correctly named target | 0 | 0 |
| Heldout incorrectly named matched object | 0 | 0 |
| Heldout admitted unmatched proposal (unknown) | 0 | 16 |
| Previous separate OI regression: accepted correct (69 targets) | 0 | 0 |
| Previous OI regression: wrong matched names | 0 | 2 |
| Previous OI regression: admitted unmatched proposal | 0 | 8 |

Class-specific reference-crop counts are in the receipt. Previous OI regression uses the earlier frozen test only after the fit was fixed; it is not an independent fresh sample. The comparison reveals a weak semantic comparator, not a production performance estimate. Rates are not estimates of population accuracy or of physical camera tracking.

## Implication

Useful progress is source coverage and a reproducible crop classifier with actual browser parity. This identity head is not ready for deployment. It increases unknown admitted proposals without producing correct automatic object names and introduces wrong names in regression. No exact old ROI/identity checkpoint was available for an end-to-end production comparison, and no registered model overlays have been verified. A better per-instance representation must be trained on substantially more whole-object masks with independent banana, apple and carrot test scenes, then tested on actual automatic proposals and registration, rather than only reference crops.

Raw source images, attribution records, fitted parameters and detailed audit outputs are retained outside this public research directory. No model weights are published here.
