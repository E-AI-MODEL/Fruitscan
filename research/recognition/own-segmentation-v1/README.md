# EAI own semantic contour experiment v1 (28 December 2026)

This research checkpoint implements a mobile-sized nine-product semantic model and a separate deterministic connected-region/identity adapter. It is not a production release. The prototype was trained locally and rejected at its frozen quality gate. Existing 3Dscan and Anatomy are unchanged.

## Data, training and source attribution

- [PEAR](https://huggingface.co/datasets/enci2/PEAR), dataset revision `40e34aa3bb680157a713c92da74d7f7a7b77fe55`, CC BY 4.0: 69 real full RGB images with their observed segmentation masks, 23 training specimens and 108 background tiles from outside known specimen masks. The same 69 specimen cutouts were reused for training compositions, **not additional independent photos**. Sixteen disjoint PEAR specimens are reserved for evaluation. Two of those held-out specimens were also sampled along short real image sequences (23 frames).
- [Fruits-360](https://github.com/fruits-360/fruits-360-100x100) revision `9d540929a958d919fc839cc9bbdc448d6cf34d5b`, CC BY-SA 4.0: 114 real isolated images with foreground masks derived from the controlled white background (not manual segmentation truth). Includes tomatoes, potatoes and cucumbers as negative distractors. See `dataset-sources.json` for exact photo URLs and source hashes.
- [Fruits-360 Multi](https://github.com/fruits-360/fruits-360-multi) revision `0e643ac3c54da713c2bce0307d6e725f35e821e2`, CC BY-SA 4.0: ten new market holdout images, 68 sparse visually selected points recorded before inference, and eight earlier diagnostic photos. No images from these scenes entered training; exact specimen overlap across Fruits-360 dataset families could not be determined, so neither sparse benchmark is an independent generalization certificate. No raw photos are redistributed here.
- Generic [TorchVision MobileNetV3-small](https://pytorch.org/vision/stable/models/generated/torchvision.models.mobilenet_v3_small.html) encoder, official pretrained checkpoint SHA-256 `047dcff4addef86ea5bc2eff13c9614dc11f47ab1160d0a71a25e7db994f4e1f`. The decoder, nine-class training logic, masking adapter and tracker are our own. Weights are a research artifact, not published due to upstream training-image/weight terms requiring review before distribution.

Train with 224×224 input, 6 epochs, 55 batches of 8, deterministic seed 1403, actual full-frame supervision plus synthetic arrangements of real cutouts. No holdout frames used as training or hyperparameter tuning. Training loss 1.8753→0.6853 (not validation). `ownseg.pth` local size 4,196,424 bytes, SHA-256 `3496812ba0f66a8aa4db287c796a7dc2b3a9440d35d795cb85e697fb3cddd5f9`. Python 3.12.16, torch 2.8.0+cpu, torchvision 0.23.0+cpu, Pillow, numpy, scipy; no remote inference. Scripts use `EAI_RESEARCH_ROOT` (default `./work`), `EAI_SOURCE_ROOT` (default `./sources`), `EAI_PRIOR_BENCHMARK` (default `./prior-benchmark`). Source directory must contain the receipt-matched PEAR crops/masks, Fruits360 images and PEAR test folders. Work directory contains manifests, RGB/mask frames, sequences and backbone. The source receipt contains exact identities; use checksum-verified sources, not arbitrary filenames.

## Real-image results at fixed confidence 0.60

| Test | Result |
| --- | ---: |
| New market photos | 10, 68 selected points |
| Correct accepted supported points | 4/41 |
| Wrong accepted total | 14/18 accepted |
| Out-of-scope/background false accepts | 4/27 |
| Prior eight-photo diagnostic correct accepted | 4/39 (prior compact FoodSeg candidate 2/39, not directly comparable throughput) |
| Held-out PEAR actual masks | 16 distinct specimens, mean class IoU 0.2249 |
| Pumpkin class IoU | 0.950 and 0.940 on two held-out specimens |
| Avocado class IoU | 0.830 and 0.878 on two held-out specimens |
| Warm local CPU inference | median 15.94 ms on new photos, excluding decode/resize; phone latency unmeasured |

Gate predeclared: at least 70% supported-point acceptance/recall, at most 10% wrong among accepted, at least 0.45 mean class-mask IoU. **Failed**. The model learns shape in some categories, but training on few real specimens and derived isolated-object composites did not generalize to crowded produce scenes. Never use these scores as certainty on a live product. Raw per-image results are in `evaluation.json`.

## Separate region-tracking adapter

`contour-tracker.mjs` extracts class-specific connected mask components, exposes exact current crop geometry for EAI registration, associates regions across frames only with sufficient current overlap, rejects ambiguous joins/splits and clears lost identities. A connected region is not guaranteed to be an individual fruit. Seven deterministic unit tests pass; run `node --test contour-tracker.test.mjs`.

The 23 real PEAR held-out sequence frames with oracle input masks produced correct visible mask IoU 1.0, zero wrong-class regions and two track IDs per sequence (a conservative reacquisition at frame 9 after insufficient overlap). This proves geometric preservation for these input masks, not robust model-based tracking. With actual model predictions the same sequence had 0/23 correct regions with IoU≥0.5. `sequence-report.json` keeps both results. No extrapolation/optical flow claim, no physical iPhone test.

## Decision and next step

Keep adapter independent and research-only. The main bottleneck is real diverse labeled scenes, not CPU throughput. Expand training with rights-qualified actual instance masks (e.g. Open Images, selective acquisition), evaluate on distinct image IDs and untouched real scenes, and consider adding target classes only upon measured improvements. No production classifier, UI update or merge is permitted based on these results.
