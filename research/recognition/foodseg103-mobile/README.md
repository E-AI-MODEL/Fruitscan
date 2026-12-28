# FoodSeg103 compact candidate: real-scene admission check

28 December 2026 — exploratory, rejected for production.

## Provenance and reproducibility

- Candidate: [mawiie/food-segmentation-mobilenet](https://huggingface.co/mawiie/food-segmentation-mobilenet), exact model revision `93d8c84b121ecce76ed752be538e01d72df15825`, `best_model.pth`, 17,908,102 bytes, SHA-256 `6ecc4da2210d8a2128f6a79670d40f25c8f5ffbf11b3358689669c431896600f`. The model card declares MIT, reports validation mIoU 23.33%, and specifies DeepLabV3+ MobileNetV2 with 104 output channels. No class-index map or training manifest was included in the repository. The test conditionally uses the established [FoodSeg103 dataset class IDs](https://huggingface.co/datasets/EduardoPacheco/FoodSeg103); therefore results are not a certification of checkpoint-specific mapping. Separate image/training-data rights remain to be verified before deployment. Another candidate, [mericberktas/foodseg-models](https://huggingface.co/mericberktas/foodseg-models), explicitly specifies no license for its weights; not used.
- Test photos: [Fruits-360 Multi](https://github.com/fruits-360/fruits-360-multi), authors of Fruits-360 dataset (Muresan et al.), CC BY-SA 4.0, pinned tree `0e643ac3c54da713c2bce0307d6e725f35e821e2`. Acquire the eight named images under `test-multiple_fruits/` at that exact revision. Each SHA-256 is in `benchmark-results.json`. Photos are not republished here. Distinct source provenance (market photos vs Recipe1M food photos), but exact duplicate/specimen overlap with the actual checkpoint training images could not be established; do not describe this as an independently verified holdout.
- `annotations.json` contains sparse interior points and one approximate orange polygon, selected on EXIF-oriented photos *before* inference; SHA-256 `8020046db8b1982a56155ff8e3a8028839efc31ec2a844d733fed5dba4175792`. Ambiguous objects are excluded, filename labels were not treated as ground truth. These are selected visible examples, not exhaustive counts and not dense mask annotations.
- `benchmark.py` reproduces the local CPU test with Python 3.12.16; torch 2.8.0+cpu, torchvision 0.23.0+cpu, segmentation-models-pytorch 0.5.0, four torch threads. The checkpoint was successfully loaded with `weights_only=True` and strict state-dict matching (373 entries). No remote inference and no fine-tuning. Square resize to 512×512 and ImageNet normalization; one warmup, then one inference per image. Accept a prediction only if argmax is a supported class and confidence is at least 0.60, fixed before running. A prediction outside supported classes abstains.
- `benchmark-results.json` contains all per-point results, source hashes and timing. SHA-256 `b562ab6877122cad9f9c64c7b7c90b12a056815962a76c85e171c32a890e219f` (original report). No real video was evaluated; no temporal metric measured.

## Observations

| Quantity | Result |
| --- | ---: |
| Real market photos | 8 |
| Selected supported-class points | 39 |
| Supported points correctly classified, irrespective of threshold | 8/39 |
| Correct accepted supported points at 0.60 | 2/39 |
| Total accepted / wrong accepted | 6 / 4 |
| Other-class or background points | 18 |
| Other/background points falsely accepted as a supported food | 0/18 |
| Approximate orange contour IoU at threshold | 0 (orange misidentified as lemon) |
| Median warm local CPU inference including softmax/argmax | 346.93 ms |

The class errors are informative. Two avocado points were accepted as apple; one lemon as apple; the orange as lemon. Several potatoes/cucumbers were predicted on the apple/pear scene, carrots were confused with other labels, and ripe-looking or dark bananas were mostly missed. The model was able to distinguish some tomatoes correctly, but tomato is not yet a supported reference class. Predicted class presence does not establish a correct outline or instance track. Latency here excludes image decode/resize and is not browser/phone latency.

## Decision

Reject this specific checkpoint as a replacement for the existing detector. Do not copy its weights into the app. Further testing should use verified label mappings, model and training-data terms, actual instance masks paired with class and stable IDs, and a more representative evaluation. FoodSeg103 may provide class/mask supervision, but this lightweight candidate's source-domain performance and broad class coverage alone did not translate into useful live produce recognition. Keep FoodMem-style detection and temporal mask propagation separate from the model selection, so own tracking can be improved independently. For a live release require real-video measures and multi-instance tests, not just point classification. Existing scanner, Anatomy and public website remain unchanged.
