# Per-object recognition and overlay admission

29 December 2026. **Research only. The live EAI 3Dscan release is unchanged.**

A correctly positioned proposal is not necessarily a correctly identified fruit. A correctly identified apple slice is not necessarily suitable for a whole-apple X-ray reference. We now calculate these decisions separately, on the actual pixels of each individual proposed crop.

## Data and method

The existing EAI centre-vote model generates current-frame proposals, without changing its weights. Each crop is processed by the previous EAI identity model and the newer joint model. A small fitted linear verifier combines independent crop logits and observed-pixel descriptors. A separate fitted head estimates whether the crop contains a single whole object suitable for the reference overlay. The original contour and registration checks remain mandatory. No valid primary registration is replaced.

- The original training source contributed 59 qualified photos (45 training, 14 validation), 411 actual proposal crops and 133 reference crops.
- A second official Open Images TRAIN selection planned 53 photographs; 52 were acquired. Fifteen were excluded because of identifiable people or altered imagery. The remaining 37 contributed 269 proposal crops and 68 reference crops (25 training and 12 validation source groups). Ambiguous source identity was not treated as exact class supervision.
- All 680 actual proposal crops received a visual review. Only clear lookalikes were labelled as additional negative/other evidence; unknown crops were not assumed to be background. Reference crops are used for identity only. We distinguish a whole, cut/prepared, compound or ambiguous proposal; this is not a ripeness or safety score.
- Development used source-group balancing. The prospective cohort was frozen before fitting and inference: 39 selected official TEST images, 35 with usable masks, one excluded for an identifiable person, 34 retained with 100 source masks. Exact prior image IDs, available author identifiers and earlier images' perceptual hashes were checked. This does not establish that pretrained upstream models never saw an image.
- The source-only mask audit marked 61 non-ambiguous target masks and 20 individual whole-visible target masks. Duplicate/conflicting citrus annotations and ambiguous other-produce masks do not count as exact identity truth. Unmatched predictions remain unknown, not proven false detections.

The first candidate (v2) was fitted using the original 59-photo group, then selected on its held-back 14 photos. The expanded v3 and v4 candidates were fitted with both qualified training sets and selected only on reserved validation groups. V4 independently selects an identity decision and a whole-object gate. Its validation gate found no acceptable additional whole overlay. All variants and their thresholds were frozen before the new TEST inference. The private parameters and exact source evidence remain in the owner's archive.

## Measured prospective result

233 actual proposals were evaluated. 30/61 non-ambiguous target objects had a class-independent box match (one-to-one, IoU ≥ .50). Raw identity results use those same candidate boxes, not the overlay polygon. Correctly named overlays are matched separately against the published source masks using actual polygon IoU ≥ .50.

| Isolated proposal method | Correct named objects | Named proposals | Contradictory class overlaps |
|---|---:|---:|---:|
| Previous EAI crop identity | 11 | 53 | 0 |
| First fitted verifier (v2) | 13 | 85 | 4 |
| Expanded verifier (v3) | 3 | 24 | 1 |
| Separated name/whole selection (v4) | 11 | 53 | 0 |

An explicit wrong-class overlap is not the same as an unmatched output. V2 increases named matches but also increases contradictions and unconfirmed outputs. More training examples alone did not improve the classification. The geometry/identity distinction remains necessary.

| Static end-to-end comparison, same 34 photographs | Correct registered polygons | All registered overlays | Correct whole-object overlays | Unconfirmed outputs |
|---|---:|---:|---:|---:|
| Released baseline algorithm | 11 | 16 | 7 | 4 |
| Baseline + previous identity/ROI registration | 15 | 33 | 10 | 13 |
| Baseline + v2 isolated verifier | 15 | 22 | 8 | 6 |
| Baseline + old joint whole consensus | 11 | 16 | 7 | 4 |
| Baseline + v3 or v4 | 11 | 16 | 7 | 4 |

There were no explicit contradictory *registered* polygon overlaps in this cohort. The first fitted verifier retains the same four additional correct polygons as the unfiltered experimental supplement while emitting eleven fewer overlays. It does not retain every whole-object success: only one additional whole-visible match versus the shipping baseline, and three additional registered matches against non-whole or uncertain-form source masks. The confirmed-match fraction and whole-object coverage remain insufficient for a production claim.

![Prospective results](comparison.svg)

Actual Chromium browser execution reproduced three frozen crop decisions for all candidates, maximum numerical difference 2.22e-16 versus Node WASM. Local browser two-model calculation took 92.5–148.8 ms per crop in these three cases; no request left the local server. The larger static baseline test ran in software-rendered Chromium and cannot predict physical iPhone frame rate. A multi-crop runtime must avoid repeated expensive inference per camera frame.

## Source mapping correction

The official [Open Images class descriptions](https://storage.googleapis.com/openimages/v5/class-descriptions-boxable.csv) identify `/m/015x4r` as **Cucumber**, not Tomato. The actual tomato identifier is `/m/07j87`. The four target identifiers (apple, banana, orange, carrot) were already correct. Earlier source receipts remain immutable; their tomato-labelled comparison group must be interpreted as cucumber. In these experiments that group was treated as other/non-target, so target training labels did not change. The corrected sensitivity score leaves the measured target matches and contradictory overlap counts unchanged.

New acquisition scripts resolve identifiers through the pinned official registry, and fail for unknown classes or a mismatched source version. No existing public weights or product runtime were changed.

## Decision

Do not release the experimental verifier. It improves some registered outputs but not enough to satisfy the quality requirement, and the isolated identity head remains too weak. The next data collection should prioritize independently annotated **whole individual specimens in mixed-product scenes**, with reliable per-instance forms, including cases with fruit cut on the same board. Avoid treating a class label on a whole scene or an unverified missing mask as the truth about a proposed object. The next candidate needs a new, unseen evaluation cohort; this one is now a retrospective diagnostic dataset.

The scripts are the numerical experiment, not a demo. See `receipt.json` for aggregate measurements and source model pins. The private evidence includes exact frozen parameters, raw qualified images and masks, crop annotations, run logs, scoring outputs and browser tensors. Reproduction requires the owner-only prior joint, identity and ROI exports and source archives, laid out as `produce-training/instance-verifier` beside the pinned `fruitscan-contour-integration` checkout. Run the acquisition, qualification, crop, fit and fixed-gate evaluation scripts in that order. Do not copy private weights into the website or repository.

## Independent source follow-up

See [PackEat source qualification and frozen transfer test](../packeat-source/README.md). The previous v2 did not clear the contradictory-overlap gate on this additional source. Future calibration must have verified source groups and minimum per-class coverage.
