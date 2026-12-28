# Current-frame contour wiring in the real 3Dscan app (28 December 2026)

**Research-only integration; not a public release.** Builds on the class-independent 160px ROI candidate and its independently tested visible contour improvements in `../own-segmentation-v2`. Source app base is merge `6870ca2835dadad83252359f9c8007970743498c` (`src/app.js` original blob `a80817b16869d2f233f938b7d1b50c4494b41510`). No model weights, raw source photos, or runtime binaries are committed. The ordinary app keeps its existing colour contour and detector; enabled only on loopback with `?research-contour=1`.

## Implementation

- Dedicated lazy Web Worker, verified model SHA-256 `f0ea6110052330b31e91fd07884d0ea7fdf502554a99370d1d48f0d6946d1c72`; runtime ONNX Runtime Web 1.22.0, local WASM only. One in-flight job globally, minimum 100ms between starts, no obsolete queued frames. Whole-frame camera snapshot is drawn to the feed and used to crop the ROI. Immutable ROI snapshot binds generation, product generation, mode, detector track ID/class/last-seen, intrinsic dimensions and crop box; current crop RGBA is compared exactly at acceptance and before each draw. Changed input, over-200ms in-flight live result, lost identity, pause, home or product/source switch discards the old result. A new mask cannot create an object identity. Manual picks and barcode flow remain independent.
- When the ROI is absent, invalid, stale or not registered, use the existing *current* colour reconstruction. The actual ROI contour is passed through the same geometry, registration, condition and rendering functions. No widened class list or confidence claim.
- The ordinary Vite build refuses `public/research-weights/`. `scripts/prepare_roi_research.mjs --local` assembles an explicitly separate ignored `research-local-dist/` from a normal `dist/`, verifies the model hash/runtime version, then copies the four private runtime/model files. Research artifacts never enter the ordinary distribution or GitHub.

## Actual rendered app, static photos

Four previously held-out real PEAR photos uploaded through the actual app and detector (two bananas and two apples); same verified local detector, actual DOM and overlay drawing. The PEAR masks are read only after detection, projected into the actual mobile-sized viewport. Paint-overlap IoU includes the reference display and graphics, not raw segmentation alone.

| Image | Current colour | Learned ROI |
| --- | ---: | ---: |
| Banana 4 (scene_006_0) | 0.000 | 0.818 |
| Banana 5 (scene_042_0) | 0.000 | 0.801 |
| Apple 4 (scene_020_0) | 0.815 | 0.897 |
| Apple 5 (scene_035_0) | 0.834 | 0.940 |
| **Mean** | **0.412** | **0.864** |

Valid registration: 2/4 → 4/4. Both previously unregistered bananas gained visible overlays. The default photo path made zero research-weight requests; opt-in made only local requests and no page errors. Home/new-photo switch cleared all old track IDs, then a different unrecognized pumpkin photo never inherited a mask. These are four selected correct detections; not a dataset-wide claim about recognition.

## Simulated camera motion and state invalidation

Chromium, 390×844, fake camera generated from the existing real banana fixture with a 10-second replay: first four seconds still, then rotation and translation, repeated. Baseline and research both had 52/58 registered sampled moments and 52/52 anchors on coloured image pixels in the isolated repeat. Research displayed 14 learned-mask anchor samples, all 14 on current coloured pixels; those samples fell in the **still phases** of the replay. During changing frames strict freshness falls back to the existing current colour path; continuous learned-mask motion is not yet demonstrated. Scheduler at end of sampled window: 47 starts, 27 admitted, 20 discarded, 0 errors. Independent concurrent diagnostic: 48/58 registrations, 11/11 learned anchors in current coloured region. Pause/halt, paused recapture, resume and home invalidation verified; no old track rendered after home. Measured anchor-on-colour is a proxy, not dense video ground truth.

The fail-closed checksum test intercepts the local model fetch with invalid bytes: one attempted fetch, zero learned tags, one valid colour fallback, one recorded error and no page errors. Worker failure disables further construction for the current page; unit test confirms no repeat construction.

## Regression and build boundary

36 Node unit tests passed (including 5 ROI adapter and 8 scheduler/client tests). Ordinary source production build passed, private-directory guard rejected an attempted build with a dummy `public/research-weights/`, and rebuilt ordinary `dist/` had no private research weights. Local research distribution separately assembled with exact model hash. Existing 4 default browser regression scripts passed (5 screen sizes; actual neural recognition and reference rendering; 25/25 registered moving-camera anchors on observed pixels; 21 real barcode samples, one request, lost barcode cleared). Actual test platform is cloud Chromium; WebKit/physical iPhone still unverified.

## Local experimental reproduction

1. Obtain the exact owner-private `roi.onnx` checkpoint; verify the SHA-256 above. Retain the source/weight distribution constraints recorded in the previous research report. Do not copy model into `public/`.
2. Install ONNX Runtime Web 1.22.0 in a separate local research workspace, and use its `dist/` directory. Run ordinary `npm run build`, then `EAI_ROI_MODEL=<checkpoint.onnx> EAI_ORT_DIST=<onnxruntime-web/dist> node scripts/prepare_roi_research.mjs --local`.
3. Serve `research-local-dist/` **only** on 127.0.0.1. Open `?research-contour=1`; normal URL still keeps colour method. The app itself will reject non-loopback opt-in. Test harnesses take `EAI_PEAR_ROOT` pointing at the source-hash-verified PEAR test folders (from previous receipts), `FRUITSCAN_CHROMIUM_BIN` if needed and `EAI_ROI_*_REPORT` paths; run `node tests/roi-photo-browser.mjs`, `node tests/roi-motion-browser.mjs`, `node tests/roi-failure-browser.mjs`. Reports only, no raw source image uploads.

## Next decision

Retain accurate local static/paused ROI wiring. Improve actual moving-frame throughput by a better synchronized frame cadence or a validated bounded motion-propagation method, never by blindly stretching stale masks. The 600-class Open Images detector remains a separate candidate for broader recognition. Do not ship the experimental model or live UI until rights, physical mobile latency, moving contour alignment, identity and release checks are independently established.
