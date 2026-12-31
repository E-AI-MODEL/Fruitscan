# Independent integration check (30 December 2026)

Scope: research path only. Frozen model/evaluation receipts remain as recorded. The review does not certify publication or replace the held-out results.

## Reproducible checks

- Reconstructed Claude's research head `fc66296c2a7f83d05b7bd633f45c0758d19dd973` from the exact PR #10 baseline and all 50 changed blobs; recomputed each changed Git blob hash.
- Independent local run: 141 unit tests passed, data generator completed, production build completed. The two new browser scripts on a local Chromium executable passed: delayed captures/pause/first resumed frame/photo, and actual worker code with simulated GPU/CPU. No physical camera/GPU, no real-model rerun in this review.
- A further browser control revealed that the app discarded pre-pause results but did not reset the recognition worker's internal evidence: the first new request after a pause had `reset=false`. The control failed on the exact built head.
- The correction binds the recognition epoch to both source generation and pause count, clears research tracker/visible labels on resume, rejects stale video-frame callbacks, and clears frame-wait state on source changes. The expanded browser control passed on a new build, including a previously visible label removed during a short pause and the previous inference returning afterward. It proves reset signalling and UI suppression under a stand-in worker, not accuracy on real replacement video.

## Remaining release conditions

The frozen second holdout reports 235 versus 584 correct object names, but 109 versus 196 confirmed wrong admissions and 42.7% versus 23.8% conservative precision. The repaired code is not the frozen holdout configuration. A separate fresh test is still required. Capture-age gating can suppress all overlays for analyses exceeding 1.1 seconds; current physical-phone throughput and motion are unmeasured. Research detector runs on CPU, and a synthetic GPU gate check is not hardware evidence.

No new model files are included or fetched by ordinary sessions. The recognition alternative is loopback-only. D-FINE's maintainer explicitly confirmed the COCO-only checkpoints are Apache-2.0 in [issue #357](https://github.com/Peterande/D-FINE/issues/357); this does not extend to Objects365 variants. Google's exact [AugReg Ti/16 ImageNet-21k checkpoint](https://github.com/google-research/vision_transformer#available-vit-models) is identified, but permission for redistribution of that particular converted artifact and its source lineage has not been fully established by this check.

Release decision: retain in the research line. No public activation or weight distribution until quality, latency and source rights are demonstrated.
