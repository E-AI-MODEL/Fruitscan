# Hand motion and bounded detector integration

This patch extends PR 21 without changing the weights or recognition score thresholds. The current published H0 engine remains the rollback point.

- A fresh, uniquely associated hand position is now a search hint for the **already recognised** fruit, not a way to name or draw a fruit. The item still needs matching current pixels. If a rapid move lies outside the ordinary search range, the fit must be close to the hint and show distinctive matching markings. Two indistinguishable patches, a blank image or a replacement with a different look are not evidence of continuing identity.
- Both detectors may run on the same captured image. A slow second inference no longer holds the first result for the full old timeout; its late result is never fused with another image. On a still photo, wait for both. When a full-frame search consumes the recovery-crop budget, use a fresh frame for that recovery rather than repeating an expired image.
- Two visible hands get a turn before the next whole-frame search while no product is recognised. A previously confirmed item can still have its own crop.
- A failed contour from an older observation does not invalidate a newly recognised item.

## Evidence and limits

The original PR's GitHub combined browser job timed out waiting for banana registration. Two local repetitions on the unmodified PR head succeeded, so the exact CI failure was not reproduced locally. After the changes the same registration test passed with 20/20 recorded anchors on coloured pixels (the browser test's motion/orientation thresholds were unchanged).

A deterministic 75-case synthetic motion probe (five time gaps, five horizontal displacements and three vertical displacements) recovered a distinctive item in 47 cases without a hand hint and 75 with the hint. The unit tests separately check a fast move, different-colour replacement, blank image, ambiguous twins, stale hands and two-hand ordering. This tests motion, not fruit-recognition accuracy.

Three previously used public Open Images photos (banana, apple, orange) were replayed with simulated camera motion and annotated hand boxes, once each at normal browser scheduling and at 4x CDP renderer throttling. Initial hand-hint and bounded-join candidate versus original PR 21:

| Renderer throttling | Right label time, original | Right label time, initial candidate | Mean first right label |
|---|---:|---:|---:|
| 1x | 86.0% | 86.1% | 1115 → 1111 ms |
| 4x | 90.1% | 90.7% | 793 → 743 ms |

All six paired runs had one correct track number per item and no wrong-class interval. Orange was slightly worse. This small, non-independent comparison does not establish a general performance gain or a phone result. See the exact receipts in `hand-hint-initial-measurement.json`; this measurement predates the deferred-middle and second-hand crop additions. The [fixture metadata](hand-hint-fixtures.json) gives source, CC BY 2.0 attribution and annotations. Obtain the photos from `https://open-images-dataset.s3.amazonaws.com/{part}/{id}.jpg` and retain them locally. To repeat, build the original and candidate with `npm run build:combined`, then run `node research/recognition/mirror-hand/hand-hint-regression.mjs /path/old/dist /path/new/dist /path/images /path/results.json [chromium]`.

No final release decision should use this limited development comparison as a new independent holdout. The original 855-photo benchmark still showed four more wrong-name mirror photos, and a real mobile camera remains untested. Wait for the complete CI including the companion website branch before replacing H0.
