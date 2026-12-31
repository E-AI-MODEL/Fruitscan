# Adaptive observed contour worker integration

This branch is a production-shaped **local opt-in experiment**. The domain still runs the stable source release 458bdf45cc66c6b0e2fe63c5075ea7bea2b030da. No private model, model download, product identity change, extra camera permission or external inference is added. Do not promote this branch merely because the implementation tests pass.

## Architecture

- Existing recognition, detector box, current colour mask, registration and continuity remain the baseline. The new worker is offered only a valid **direct** current baseline; it does not recover an invalid baseline or re-label an object.
- Reuse the baseline crop and direct shape. Send a copied 160×160 RGBA crop and mask to a single lazy worker. Input arrays are transferred; the baseline bytes used for rendering and tracking are not detached. There is no queue. Round-robin cadence is at least 120 ms for at most three tracks.
- The worker runs EAI's weight-free adaptive graph cut and current pixel boundary evidence, applies the existing conservative admission calculation plus appearance gate, and returns a candidate registration only with current valid baseline agreement. No external API or trained weights.
- Exact detector identity, source generation, mode, base object and current observed video frame token are checked before admission and before display. Any frame/source/generation/identity change or live age over 120 ms restores the unchanged baseline. An expired/withheld/failed candidate cannot repeat on the same base snapshot; worker construction/timeout failure falls closed.
- The baseline remains the input to all subsequent geometry and identity calculations; the candidate affects only current display and derived visible colour when accepted. A changed frame never receives the old candidate. The original private learned-ROI experiment is mutually exclusive with this weight-free path. Local-only `?adaptive-observed=1` enables the worker; ordinary EAImodel.nl loads no worker.

![Measured contour and detector comparison](comparison.svg)

## Known-crop diagnostic: numerical comparison

The exact worker computation was evaluated on the previously used real detector crop pairs and synthetic positive and negative transforms, not trained or independently validated recognition. [Known diagnostic receipt](known-diagnostics.json) records source checksums, cases, metrics and timings.

| Case set | Baseline valid | Adaptive valid | Baseline polygon mean IoU (all) | Adaptive polygon mean IoU (all) |
|---|---:|---:|---:|---:|
| 20 real consecutive detector crops | 16 | 16 | .6151 | .6583 |
| 124 synthetic positive transforms | 61 | 61 | .3151 | .3184 |
| 124 synthetic negative transforms | 19 wrongly continued | 19 wrongly continued | 0 | 0 |

14 of 15 eligible real direct fits accepted a refined contour: 13 improved, one worsened (largest loss .0763). On synthetic positives 37 accepted; 15 improved and 22 worsened (largest loss .1271); none crossed below the .50 IoU threshold from above. No new wrong continuation in the negative set because the candidate cannot add registrations, but all 19 baseline errors persist, including 13 refinements of already wrong continuations. No claim made that the weight-free calculation solves identity. The real-crop computation median 30.56 ms and p95 57.28 ms are local Node/CPU timings for candidate calculation, not camera-to-screen latency or mobile performance. Candidate computation is not the independent trained model from the prior experiment.

## Real mixed-produce diagnostic images

The pinned original [Fruits-360 multi repository](https://github.com/fruits-360/fruits-360-multi/tree/0e643ac3c54da713c2bce0307d6e725f35e821e2) provides the new source. Six original JPEG blobs were fetched, each byte size and exact Git blob SHA-1 verified, and per-image provenance recorded in [source-qualification.json](source-qualification.json). Author Mihai Oltean, Fruits-360 dataset, 2017–; CC BY-SA 4.0. No raw image posted here. Visual review before any inference:

- Two photos show the same physical blue produce crate despite different filenames: one excluded. The other scene with a cat and partially obscured suspected carrot was excluded from scoring, not treated as labelled absence.
- Four visibly different scenes and 15 selected distinct visible banana, apple, lemon and pear points were manually checked on EXIF-oriented previews. The [point annotations](annotations.json) are CC BY-SA 4.0 derived annotations, **partial**, not complete ground truth boxes/masks. Image names were not used as truth. The initial exact-blob and dHash comparison covered only four fixtures. A later source-register audit found two exact matches with the preceding phone-receipt set: apple_carrot_lemon_watermelon_1.jpg (scored) and apple_pear_zucchini_1.jpg (excluded). The four-scene counts are valid diagnostic measurements but must not be described as a fresh independent holdout. See the official Open Images test split diagnostic under instance-scan.
- Run the actual current detector and current registration in the browser on the same EXIF-oriented 768px-max resized files, with worker off/on; count a selected point inside any/correct detection box and a selected point within the actually registered overlay polygon. A point test is not a segmentation-IoU or full scene recall benchmark.

| Selected instance points (4 scenes) | Baseline | Adaptive |
|---|---:|---:|
| All selected points | 15 | 15 |
| Inside any detector box | 11 | 11 |
| Inside correctly named detector box | 9 | 9 |
| Correctly named registered overlay | 0 | 0 |
| Incorrectly named registered overlay at selected points | 0 | 0 |

There were only four detector objects across the four cluttered scenes and none had a valid baseline registration. In both paths detector boxes were obtained but the shape/identity gates withheld all overlays. The worker's eligibility gate therefore correctly starts zero times on these scenes; it cannot remedy missing initial registration. See [new photo diagnostic receipt](new-photo-diagnostic.json). This selected-point diagnostic is the reason not to infer product readiness from the much cleaner old crop pairs.

## Browser verification and release decision

Local tests: 74 pass; normal data build and Vite bundle pass. The local-only instrumentation `adaptive-metrics=1` exports derived coordinates for exact point scoring, not raw imagery. The browser test is a real photo fixture followed by a transformed simulated camera clip, not new physical-phone evidence. The test drives actual camera, recognition, pause/resume and home; no private weights are requested. [Final browser receipt](browser-diagnostic.json): 52 sampled live instants per mode. Baseline 34 registered and 34/34 anchor-colour matches, adaptive path 30 registered and 30/30 anchor-colour matches, with zero adaptive-source samples during the moving-camera interval. Of 36 worker starts by the end of that interval, 7 accepted and 29 discarded because the relevant current snapshot no longer qualified; no errors. One static photo and the paused camera did display the adaptive contour with 120 landmarks, and returning home removed all targets. A label did not change. Actual browser-run variation and software GPU make these counts diagnostic, but the live improvement is not shown and the lower sampled registration coverage cannot qualify a release.

The release gate is **not met**: the four actual crowded scenes retain zero registered overlays, the deterministic contour only improves previously eligible objects, and current-frame worker latency/paint availability on a moving camera is not yet demonstrated as consistently superior. Keep the existing live product unchanged. Stabilize initial per-instance detection/registration and conduct a new genuinely group-separated annotated multi-object camera test before activation. Do not weaken the rejection gate to make a colourful overlay appear.
 
## Reproduce

```sh
npm ci
npm test
npm run build
# Local developer reproduction on a qualified copy of the source photos:
EAI_ADAPTIVE_REPORT=/tmp/known.json node research/recognition/adaptive-worker/evaluate.mjs /path/to/authorized-real-crops.json /path/to/authorized-synthetic-pairs.json
FRUITSCAN_CHROMIUM_BIN=/path/to/chromium EAI_ADAPTIVE_BROWSER_REPORT=/tmp/browser.json node tests/adaptive-observation-browser.mjs
npx vite build --outDir dist-metrics
EAI_ADAPTIVE_NEW_SOURCE=/path/to/owner-source-fixtures EAI_ADAPTIVE_NEW_REPORT=/tmp/new-photos.json FRUITSCAN_CHROMIUM_BIN=/path/to/chromium node research/recognition/adaptive-worker/evaluate-new-photos.mjs
```

All restoration and worker decisions remain local. The owner-only source bundle is separate from the public repository. No third-party photos or private models are distributed through this PR.
