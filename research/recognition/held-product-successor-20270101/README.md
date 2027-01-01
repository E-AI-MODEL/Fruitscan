# Held-product successor experiment

This work is based on the shipped Fruitscan main (300cda9), not the older PR #21 head. It preserves the information-only mirror path introduced in #22. It does not redistribute new model weights. The combined detector policy is exercised with mocked worker scheduling in unit tests; those tests do not establish effectiveness of the combined model.

The first candidate used hand-aware search and tracking and a workload budget. In the repeated nine-image developer panel, mean correct anchored label time on the five target images increased from 72.49% to 76.18%. Wrong-label images increased from two to four, mean wrong-label time rose from 18.30% to 23.40%. The first candidate is rejected, not a release. The paired trials were a replay of previously inspected real photos with synthetic camera movement and provided hand coordinates; they were not independent hardware testing, and other build/test work overlapped some trials. See `development-v1.json` for per-image outcomes and sources. No camera photographs are added here.

The successor retains the measurement budget and adds scope-aware lost-name evidence, independent image following and a guard against a crop-only contradictory name replacing a visible previously recognized item; a full-frame observation can still reassess identity. Barcode turns no longer displace full-frame discovery. The standalone shipped rescue crop forwards its observation to the immediate overview. The fresh hand-coordinate timestamp is optional at the scanner boundary; a matching website change is needed for measured velocity hints on the full host.

Release is blocked until a newly acquired independent paired panel and both user-facing entry points pass the acceptance criteria in [`docs/recognition-roadmap.md`](../../../docs/recognition-roadmap.md). Synthetic and diagnostic successes do not replace that check.

## Second candidate: 1 January 2027 — rejected

The exact draft source `be9a6fb5c47bf0b6bdb9890b773b800f5cb8ed37` and host `d7ce62bfced7bf97626556150c8f657b85bd4006` were tested against their original main revisions. See `development-v2-results.json` for source provenance, annotations, per-photo outcomes, and the hashes of the raw result traces.

| Test | Correct object time, main → draft | Wrong name time, main → draft | Outcome |
| --- | ---: | ---: | --- |
| New-source eight-photo isolated mirror replay (six positives/two negatives) | 66.27% → 42.22% | 23.12% → 23.07% | Rejected: correct time declined markedly |
| Repeated five-photo full anatomy host replay (four positives/one negative) | 23.76% → 21.08% | 15.32% → 17.68% | Rejected: correct time declined, wrong increased |

Both full host runs were severely constrained by software GL; no bananas were detected in the two banana examples by either build. The new panel excluded source-author overlap, visually inadequate ground truth, and acquisition failures before inference. No oranges were admitted. Both negative examples still yielded false apple labels for most of the replay. The observed performance is confined to this bounded simulated-camera experiment, not a population or physical phone estimate. The draft must not be published.

CI: shipped lane green; optional contour lane failed one existing 6x CPU slowdown case (run 53113024598). On unchanged main and the draft the full local late-contour suite passed 10/13; individual repeats were inconsistent. The stack shows the initial item was absent before the held contour was released. Serializing the slowed cases did not eliminate that failure. No test expectations were weakened. A system or latency issue remains to investigate separately.

Reproduction scripts in this directory consume a local licensed photo directory, manifest with the reviewed normalized boxes and the two exact builds. The source data is not redistributed. The isolated mirror replay takes `mainDist draftDist panelJson imageDir resultJson chromiumExecutable`; `host-compare.mjs` additionally accepts `mainMirrorHtml draftMirrorHtml hostAssetRoot` before the panel path and intentionally limits the developer host comparison to the five recorded case IDs. `standalone-replay.mjs` uses the shipped scanner's existing localhost-only metric boxes for the detector-backed recognition metric, which is not the same as the final contour anchor.

Standalone new-source cold-start diagnostic: detector-box correct sampled time 5.04% → 0.01%; wrong-label sampled time 3.11% → 6.17%. Both ran under extreme software-GL contention (median valid sampled time 1523 → 1493 ms of an intended 8-second run, and first hits generally near the end). These are diagnostic results, not reliable mobile performance. No release.
