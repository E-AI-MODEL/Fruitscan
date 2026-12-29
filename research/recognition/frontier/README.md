# EAI 3Dscan: contour and temporal pipeline research

29 December 2026. Base: Fruitscan `7b2d03ec37ccc9d8d33f6b6ffe42f480517cb700`. This is a separate development branch, not the public release. The product keeps its existing camera projection, identity gate, current-surface registration and reference models. No third-party model is added to the browser or the site.

## What the camera actually has to solve

A bounding box identifies an approximate location. The visible contour must be measured from the current pixels. Continuous tracking must then match the same physical specimen during movement or stop when the evidence is insufficient. Finally, the model reference and labels follow the observed contour. These are separate calculations with separate metrics.

Our new `src/adaptive-contour.mjs` calculates a foreground hypothesis without model weights: local opponent-colour features, foreground/background mixtures, an edge-weighted graph cut at reduced resolution and boundary refinement against the native crop pixels. The reduced-resolution solution is a proposal, not a measured contour. The final connected component and actual contrast must qualify. It does not infer a class, a hidden structure or freshness from the mask alone.

`src/temporal-contour.mjs` stores at most two recent **direct** observations of the same detection snapshot. Each candidate motion is calculated from actual current pixels. Inconsistent memory proposals are rejected. The result is a new current-pixel cut, never the old transported mask passed directly to the renderer. The recovery path rejects mismatching keys, elapsed time, rejected identities and insufficient current agreement. The production renderer does not import either research module yet.

## External comparison

[Efficient Track Anything](https://github.com/yformer/EfficientTAM/tree/abcd061ebd3cc6e7527d152d75b890126aaa53f6) combines current-image detail with efficient temporal memory. The authors license code and checkpoints under Apache 2.0. We tested the official tiny 512×512 checkpoint ([pinned model](https://huggingface.co/yunyangx/efficient-track-anything/blob/9bdd8ab585b19ef95f9c9ed847ac9478301890b4/efficienttam_ti_512x512.pt), SHA256 `7d4d652a465f0081391050932f45d8a66768ccc99c8ea393ce8a5927e83f3b9b`) as a **local offline comparator**, not a dependency. The source paper is [Efficient Track Anything, arXiv:2411.18933](https://arxiv.org/abs/2411.18933). For every tested pair we used the same detector-derived crop and actual detector box at the first frame; no ground-truth mask, correction clicks or future-frame initialization. The output was compared with the independently supplied mask. The source image data stay local. The graph-cut approach also draws on the classic [GrabCut interactive segmentation work](https://www.microsoft.com/en-us/research/publication/grabcut-interactive-foreground-extraction-using-iterated-graph-cuts/), but the implementation and seed/identity rules here are EAI code.

![Measured raw-mask overlaps](contour-comparison.svg)

### Raw mask, same 20 real consecutive detector crops

| Method | Mean IoU | IoU ≥ .50 |
|---|---:|---:|
| Live colour | .714 | 19/20 |
| EAI adaptive current cut | .785 | 19/20 |
| Previous private learned ROI | .903 | 19/20 |
| EfficientTAM tiny 512, offline box-prompt propagation | .929 | 19/20 |

The external comparator ran on CPU with four threads and a 356.9 ms median two-frame propagation call, not mobile Safari and not an end-to-end video FPS measurement. Current cutting ran on a much smaller crop without learned weights. Raw mask IoU and the final geometric overlay are different measures. The comparator is appreciably stronger in this small test; we do not claim state-of-the-art performance.

### Earlier crop diagnostics, not a new independent field test

| Dataset | Cases | Live colour mean IoU | EAI adaptive cut | Private learned ROI |
|---|---:|---:|---:|---:|
| PEAR | 16 | .586 | .836 | .957 |
| Open Images | 62 | .481 | .651 | .802 |

The development PEAR subset (69 earlier source images) improved from .725 to .852. The adaptive cut obtained 16/16 and 45/62 matches at IoU ≥ .50 in the regression sets, versus 11/16 and 31/62. A candidate mask is not necessarily a correct contour: it can attach to background. The graph cut takes approximately 26–27 ms median on this CPU for the old crop sets; the observed p95 is higher (especially cold calls). That is not a suitable unconditional per-frame operation for every fruit on a mobile device. Move any next deployment experiment to a worker under bounded cadence, reusing the existing snapshot-generation gate. Do not trade safety or responsiveness for prettier masks.

### Registration and loss of identity, separate from raw masks

With the same 20 real consecutive detector crops, direct current cuts and the existing geometric fitter increased valid registrations 16/20 to 17/20 and all-case polygon IoU .615 to .705. In 124 synthetic positive transformations of previous real annotated crops the recovery-only condition (current cut plus independently supported transported hypothesis) increased valid fits 61 to 73, all-case polygon IoU .315 to .384. It did **not** add any accepted negative continuations, but it did not remove the 19 baseline errors in the 124 synthetic negative cases. The negative set is not a physical crossing test.

For seven real cropped triplets, one-seed and two-seed current-cut recovery both accepted only two; the second seed adds no demonstrated coverage on this sample. Its accepted masks improved .848 to .864 versus pure transport. Both single-seed transport and current-cut recovery withheld all 124 synthetic negative transforms in the separate motion-only experiment. That is not evidence that the full detection/identity pipeline rejects them all. Keep the two-seed implementation experimental, because the coverage problem remains unresolved.

## New rights-qualified source and model experiment

The primary [FruitSeg30 publication (V3, DOI 10.17632/vkht8pfsp3.3)](https://data.mendeley.com/datasets/vkht8pfsp3/3) states that its authors collected the images and published under CC BY 4.0. The official linked distribution was recovered as [Project-AgML snapshot](https://huggingface.co/datasets/Project-AgML/fruitseg30_segmentation/tree/df9686aa504b6509ccc8365c4ffe8f4f9eb01668), parquet SHA256 `90bd3326fc461e6d892a70c66e85e2dcb51be64daf1505b5cdb3c10a14b5e211`. All 1,969 source rows were inspected. 1,917 passed the dimension and mask QC; 52 did not satisfy the paired dimensions. Image perceptual-hash groups were kept together for deterministic training/holdout separation (1,514 groups, 1,597 training images, 320 withheld source masks). The reported labels are source segmentation masks obtained using background removal; we do not treat these as independently human-verified ground truth. PEAR contributes 69 previously acquired, source-hash-verified training images from separate physical instances. 141 real background crops were included. This avoids imported ImageNet weights and does not add Open Images training data to the new model.

`prepare-licensed-crops.py` builds the manifest and bounded disk-backed crops. `train-frontier.py` implements an own randomly initialized compact model with an edge-supervised contour head and crop-class head; no pretrained weights. The model contract is locked before evaluation, with 215,833 parameters and 30 crop labels (including background). Training is underway separately. The held-out crop classification head does not establish full-image detection, and not every FruitSeg30 crop label can be blindly mapped to the product knowledge catalog.

## Reproduction and release gate

All report values and per-case numeric results are recorded in [metrics.json](metrics.json) and corresponding CSV files. The raw images, masks, and model weights are excluded from this repository. Materialize only locally held and qualified fixtures; input hashes are retained. Run:

```sh
node --test tests/temporal-contour.test.mjs
node research/recognition/frontier/evaluate-contour.mjs /path/to/authorized-crops.json /tmp/contours.json
node research/recognition/frontier/evaluate-pipeline.mjs /path/to/actual-crop-pairs.json /path/to/transform-pairs.json
node research/recognition/frontier/evaluate-memory.mjs /path/to/actual-triplets.json /path/to/transform-pairs.json
python research/recognition/frontier/evaluate-efficienttam.py --repo /path/to/pinned/EfficientTAM --checkpoint /path/to/checkpoint.pt --fixture /path/to/actual-crop-pairs.json --detector-receipts /path/to/detector-results.json --output /tmp/efficienttam.json
node research/recognition/frontier/evaluate-raw-comparison.mjs /path/to/actual-crop-pairs.json /tmp/efficienttam.json /path/to/private-reference-results.json /tmp/raw-comparison.json
python research/recognition/frontier/prepare-licensed-crops.py --parquet /path/to/fruitseg30.parquet --pear-root /path/to/verified-pear-training --out /tmp/qualified-crops
python research/recognition/frontier/train-frontier.py --data /tmp/qualified-crops --out /tmp/own-frontier-model --epochs 16 --steps 100
```

A stronger release needs at least the previous private ROI quality on the same 78-mask regression diagnostic, the external target on the paired real-frame raw-mask comparison, no higher wrong-continuation rate at comparable coverage, and an independent physical rapid-motion, multi-fruit crossing, removal/replacement and no-object test. Measure recognition, wrong-visible-overlay time and reacquisition separately, plus end-to-end p50/p95 camera-to-paint latency on actual devices. Current comparisons are development evidence only. Do not publish a weaker model or claim a frontier result from these small datasets. Preserve the current live build while the tests continue.
