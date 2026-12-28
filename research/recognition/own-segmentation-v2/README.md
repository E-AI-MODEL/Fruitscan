# EAI own segmenter v2 and class-independent ROI contour (28 December 2026)

**Research result:** the class-independent contour stage is a substantial measurable improvement. The broad semantic detector is still not adequate. No default production code, site, or Anatomy changes. Weights remain private research artifacts until release terms are verified.

## New actual source data

[Open Images V7 download and V5 instance-mask format](https://storage.googleapis.com/openimages/web/download_v7.html), using the official V5 validation segmentation subset. We fetched 24,730 annotation rows and 16 public validation-mask ZIP shards; the source CSV hashes are recorded below. A deterministic image-ID split was fixed before training. Source metadata records are CC BY 2.0 for the selected images; the dataset annotations are CC BY 4.0; individual image metadata and author attribution are retained; upstream cautions that actual individual rights should be confirmed before commercial redistribution. No raw image or mask files are committed. The four `openimages/validated-part-*.json` files are losslessly reassembled by `reassemble.py`; the original validated JSON SHA-256 is `bda0be6ca96c2df69d2bed1480cce9b95c60dc2d1f2f6c29fb2719a44fc0ab41`.

| Data | Result |
| --- | ---: |
| Actual acquired RGB images | 162 (126 training, 36 holdout) |
| Actual acquired instance masks | 487 |
| Geometry/size/bbox quality gate retained | 155 images, 471 masks |
| Retained training / holdout | 120 / 35 distinct image IDs |
| Training masks | 386 |
| Holdout target masks (negative masks excluded from target IoU) | 62 |

No guessed per-pixel classes: uncertain, unannotated pixels in the Open Images files are ignore-index 255 during semantic training. The negative examples are explicitly annotated non-target foods. Bell pepper masks are classified as the existing broad pepper/longpepper label for research, not a confirmed cultivar. Avocado is not an exact annotated mask class in this subset, so the existing PEAR supervision remains the source for that class. Sixteen masks failed bbox/size checks; the complete exclusion log is included. Images from the holdout partition were never used in training. Exact physical specimen overlap in general public photos is not verifiable.

Official source SHA-256:
- `class-descriptions-boxable.csv` 2fa47fb1b87e71c90b9fbee2dc1184eb8c59601bb811ea4424b200653cedff8e
- `classes-segmentation.txt` a4c7ace680f843d9dc99cb5dcec1d9b0ee55405c5aedf936985c347744401917
- `validation-annotations-object-segmentation.csv` a876ff7a1a68de771e668baa9886f0ca2331992cd4af5497401be41828a5de89
- Archive and per-image provenance in `openimages/archives-receipt.json` and validated parts.

## v2 semantic experiment

Fine-tuned v1 using six epochs, 60 eight-image batches per epoch, additional direct partial-label supervision and real annotated-cutout training compositions. `ownseg-v2.pth` (4,200,459 bytes), SHA-256 `b35444545ee6275a8da2e12e41b44c04b97d98b757863bfc0395429b80d06f9b`. On 35 previously unused image IDs (62 target masks): matched regions at ≥.50 IoU improved 2→4, mean annotated recall 0.047→0.116, known-pixel wrong-accept fraction 0.649→0.342, negative-region false accept fraction worsened 0.178→0.249. Original market diagnostic 4→0/41 correct accepted, remaining incorrect. Mean PEAR class IoU 0.218. **Not admitted**. The browser ONNX export (4,091,467 bytes) was verified numerically in Chromium at 390×844, warm WASM inference plus adapter 48.5ms, no external requests; the sample returned zero accepted regions. This establishes runtime viability, not recognition.

## Independent contour stage: actual improvement

We changed the design to separate class identification from observed geometry. `train_roi.py` uses the same compact EAI encoder/decoder with a binary foreground head. It trains on *455 real masks* (69 PEAR plus 386 Open Images), including the explicitly annotated non-target foregrounds. Five epochs, 60 ten-image batches, jittered ROI only; no synthetic scene training. The private binary checkpoint SHA-256 is `b9e836898457ba30d755251f719472c8a4767ded2af9b7aeb9d415e0c02efb0f`. ONNX export SHA-256 `f0ea6110052330b31e91fd07884d0ea7fdf502554a99370d1d48f0d6946d1c72`; 4,090,923 bytes; 160×160 RGB; numerical max error 0.00000382 vs original PyTorch. The new `roi-adapter.mjs` rejects empty/full/peripheral and ambiguous masks, and retains exact current connected foreground. Five adapter unit tests pass; the separate existing region adapter also has seven passing tests.

| Real held-out masks, known correct box with 12% context | N | Existing colour-mask mean IoU | New ROI adapter mean IoU | Existing / new ≥.50 IoU |
| --- | ---: | ---: | ---: | ---: |
| PEAR (distinct specimens) | 16 | 0.586 | 0.957 | 11 / 16 |
| Open Images (distinct image IDs) | 62 | 0.481 | 0.805 | 31 / 56 |

Mean IoU measures visible mask overlap, not internal geometry. Median local CPU ROI inference ~10 ms. The result uses the same correct crop for both algorithms (160 px), so it isolates contour quality; it is not a detection test. Existing colour baseline is the current `surfaceMask` implementation. Full per-instance comparison `roi-comparison.json`.

### Real detector → ROI → existing EAI registration

A separate browser harness loads the actual local production COCO-SSD / lite_mobilenet_v2 detector with the existing full-frame and central-crop detection policy, candidate ONNX ROI, the current mask geometry and registration functions (no oracle input). The source mask is only read after the detector returns. Tested 16 real PEAR test photos in Chromium (WebGL detector, WASM contour), viewport 390×844, no page errors, no external requests. Four correct detector results (2 banana, 2 apple), no supported wrong-class results on these images; twelve other photos had no accepted target detection, so no additional recognition capability is claimed.

| Actual detector-produced frames | Current | Candidate |
| --- | ---: | ---: |
| Mean visible contour IoU, 4 detected specimens | 0.619 | 0.946 |
| Accepted EAI registration fits | 2/4 | 4/4 |

Candidate median ROI inference + postprocess in that browser ~22.65ms; detector median ~850ms in the test browser. Baseline uses its current 128px crop and species-specific padding; candidate 160px crop with a 12% pad. This is a pipeline comparison, not a pure model-size comparison. Physical iPhone camera, full UI, and uninterrupted tracking/reacquisition not validated in this harness. WebKit binary was unavailable. Existing app remains unchanged. `browser/roi-pipeline-report.json` and actual harness code are included.

## Reproduction and admission boundary

Use v1 `train.py` and `evaluate.py` on PYTHONPATH. Set EAI_RESEARCH_ROOT and EAI_SOURCE_ROOT to the checked source workspace. The acquisition scripts are run in a dedicated `openimages` working directory. Reassemble the validated manifest and acquire only the named public photos and masks with their expected hashes. Run `train_v2.py --epochs 6 --steps 60 --batch 8`, `evaluate_v2.py`, then `train_roi.py`, `evaluate_roi.py`, `compare_roi.mjs` (EAI_ENGINE_MODULE points to existing engine), and `export_roi.py`. Browser harness requires pinned `onnxruntime-web@1.22.0`, current production TFJS/COCO-SSD assets, ONNX export and local audited PEAR test photos/masks; source files are not included. No model or raw images stored in GitHub. See v1 for source receipts and parent checkpoint.

The next implementation is a *separate contour inference cadence* with current-frame binding and generation invalidation, not an asynchronous replacement of `extractSurface` on every animation frame. Keep the existing identity gate. Only draw a fit based on the most recent validated ROI; clear on identity change, lost track, invalid crop, superseded generation, or stale inference. Test real image and moving camera path. Expand detector training or benchmark a rights-cleared Open Images detector independently (eight supported source labels present; avocado needs a separate candidate). Do not merge this research into production until model distribution terms, browser memory/latency, mobile camera and id/contour tracking are independently verified.
