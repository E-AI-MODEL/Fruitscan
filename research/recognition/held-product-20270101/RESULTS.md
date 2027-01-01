# Held-product source-shift, 1 January 2027

**Decision: the combined PR 21 candidate fails the frozen release check.** Do not replace H0 on this evidence. PR 21 and companion website PR 490 remain intact; both CI workflows were green. Browser correctness is not equivalent to recognition quality.

## Identical product-engine replay

Twenty independently acquired Wikimedia Commons photos, 40 paired real browser runs (13 held-target photos, one reaching hand, six non-target fruit photos). Source rights and exact hashes are recorded in `acquisition.json`; image bytes are not committed. All images were annotated before inference. No match among 82 accessible earlier unique source images (SHA-256 and dHash distance ≤6); this is not a complete pretraining or previous-project deduplication claim. One preselected image could not be retrieved. Two photographers contribute multiple images. These are actual photographs with synthetic motion, not recordings of physical phone use.

| Metric | H0 live e4dd4184 | PR 21 20e4cef2 |
|---|---:|---:|
| Mean correct label-time, 13 held-target photos (one-to-one boxes) | 84.54% | 85.43% |
| Target-containing photos with a correct label at least once | 13/14 | 14/14 |
| Other-produce photos with a wrong label at any time | 3/6 | 4/6 |
| Mean wrong-class label-time, six other-produce photos | 27.17% | 47.50% |
| Mean correct condition-indicator time, held targets | 56.83% | 56.08% |

The new engine found an orange in the two-fruit kitchen image where H0 found neither (42.0% of observable target-time, only one of two objects). The additional wrong mango-as-apple case appeared on the new engine for 67.1% of measured time but not H0. Both engines incorrectly called a pear an apple; wrong duration increased for quince-as-banana and passion-fruit-as-apple. A peeled banana and overlapping carrots lost correct time. Full paired observations and exact build digests are recorded in `summary.json` and `build-receipt.json`.

## Full host replay

Five fixed cases, 10 paired runs, actual live Anatomiespiegel HTML vs the CI-built website PR 490 host, both with all anatomy layers and the real MediaPipe tracker. Camera input is the same moving photo on a canvas; no provided/oracle hand boxes. Current browser uses software GL, not a physical iPhone. First attempt was a test-harness failure (missing hashed mirror modules); the fixed harness used the exact nine modules matching the candidate release manifest and reran the fixed panel.

| Metric | H0/live host | PR 21/PR 490 |
|---|---:|---:|
| Mean sampled correct label-time, four held-target photos | 32.78% | 23.56% |
| Mean product-loading time, held targets | 2,843 ms | 3,768 ms |
| Mean fraction of sampled intervals with a detected hand region | 22.34% | 17.77% |
| Non-target pear wrong-name sampled time | 94.19% | 57.63% |

Both variants miss the two-fruit kitchen photo under concurrent tracking. The new variant is materially worse on sampled held-target label time. Both stop their one simulated camera stream successfully on all five cases. No page errors in completed runs. The test samples page-time at 80 ms with per-interval caps at 500 ms; under load these are sampled time proportions, not exact uninterrupted wall-clock occupancy. Substantial scheduler gaps occurred. This is a relative stress probe, not a mobile benchmark or a population estimate.

## Next technical change

Keep the proven single-Pose WebKit repair and hand-following logic separate from a release claim. Test a resource-aware live detector policy, preserving direct baseline names, using the second model only when cadence warrants it, and admitting an uncorroborated second-only prediction only for small objects at the previously used .72 threshold. Compare the same images as **development** (not independent evidence), then freeze a new test source. No changes to the model weights or to the current live release. Standalone still-image policy remains unchanged in the experiment. No claim that camera imagery determines internal composition or food safety.

### Isolating classification errors

A separate development-only diagnostic used the two exact built workers on 44 whole/hand views (four fixed motion phases per photograph, five photographs). `raw-diagnostic.json` retains actual class scores and bounding boxes. On n06 (mango), the shipped detector produced no target detection at 0.50; the second detector alone emitted apple on eight views, including scores up to 0.896 and large-area boxes. On n01 (pear), both independently called it apple (shipped up to 0.992, second up to 0.840). On n03 (quince), shipped emitted banana >0.58, while the second emitted weaker banana or apple; on n04 (passion fruit), both emitted apple above 0.58. These observations distinguish new-only false admissions from shared classifier confusion; two agreeing detectors alone do not prove the name.

The experimental branch adds an observed-cadence budget and conservative merge for the concurrent mirror, and tests that the second model is not started on congested/known views. No change to weights, no change to default still-image/standalone logic. The eleven detector/policy tests pass. Adaptive replay results remain development evidence; do not treat them as a new independent test.

### Adaptive development replay (not independent)

Nine previously measured diagnostic cases were selected for diagnosis only. The adaptive build's mean held correct label-time over its five target photos was 83.02%, vs combined 82.55% and H0 75.95%. Wrong-name time across all nine was 27.51%, vs combined 31.67% and H0 18.11%; four photos had any wrong name on both combined and adaptive, vs three on H0. The mango false name disappeared; a brief new apple name occurred on the small banana, and shared pear/quince/passion-fruit errors remain. Hence **adaptive does not pass the baseline quality requirement**. A repeat of the five real-host stress cases is in the companion adaptive host summary. These are development results; no live update. The split between recognition and tracker motion remains intentional. The next design needs a lightweight open-set/class-contradiction check for products outside its supported four classes and explicit accounting of whether a crop actually observes a track before retaining a tentative name. Test on a new frozen source after development, not these cases.

Full-host adaptive sampled correct time on four held cases was 28.83% (combined 23.56%, H0 32.78%); loading averaged 3,089 ms (combined 3,768; H0 2,843). The new scheduling is a partial improvement over combined, not a release. The pear remains wrongly labelled in 87.62% of its sampled intervals. Keep H0 live.
