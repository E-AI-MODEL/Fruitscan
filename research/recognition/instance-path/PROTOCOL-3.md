# Protocol for round 3, fixed before any inference on its photos

Written and committed before any system ran on `final-oi` or `final-coco`, and before anyone looked at
those photos. The holdouts of [round 1](PROTOCOL.md) and [round 2](PROTOCOL-2.md) are used up and were not
used to fit, choose or tune anything here. This commit freezes systems, model lock, scoring and rules.
One run per system. Results are added to `README.md` afterwards, whatever they are.

## Systems

| name | what runs |
| --- | --- |
| `live` | the shipped app, as in rounds 1 and 2 (commit `7ab8dbe`) |
| `round2` | commit `7ab8dbe` with `data/instance-model-lock.json`, photo mode |
| `round3` | this commit with `data/instance-model-lock-3.json`, photo mode |
| `round3-90` | the same output, keeping only names with confidence .9 or more. Secondary: a stricter setting, not used for the rules below |

`round3` keeps the detector, the crop network and the form head of round 2. New are the identity head
(`fit_scene.py`) and its admission limit: .75 with up to three objects in view, .9 from four objects on.
Both were chosen on out-of-fold development photos (5 folds by author over `train`, `extra` and `validation`).
The limit was first .9 everywhere. The app test with real weights then missed a plain apple that was alone in
view, which led to a look at development photos by number of objects: with one to three objects a stricter
limit lost right names and hardly any wrong ones.

## Photos, and how independent they are

Qualified list sha256 `dba1c53ffc4b078bbb1f17c80b635e78b3bcf4712de64864ab5dc685b4c2bf6c`; made by `plan_round3.py`.

| stratum | photos | whole-item boxes of our four products | what is and is not new |
| --- | ---: | ---: | --- |
| `final-oi`, authors of an earlier holdout | 788 | 1,125 | New photos. Their authors are in no fit or development split, but other photos of theirs were in the round 1 or 2 holdout. Not universally novel. |
| `final-oi`, other authors | 451 | 0 | New photos, authors in no earlier split. None contains a boxed target, so this stratum measures false names only. |
| `final-coco` | 1,276 | 298 | COCO `val2017`, permissive licences only. Not in our fit, but **not independent of the detector**: D-FINE's released configuration evaluates every epoch on `val2017` and keeps the best checkpoint by that score. No author names, so no author separation can be shown. |

No stratum is both target-bearing and by authors never met before. The Open Images detector pretraining and the
ImageNet-21k set of the crop network can not be checked photo by photo. `final-coco` is therefore supporting
evidence only; `final-oi` decides.

## Scoring

**Primary, unchanged from rounds 1 and 2** (`evaluate.mjs`): one-to-one matching at IoU .5 without looking at
the name. Definitely wrong is: matched to another product, inside only another product's pile or picture, or
unmatched where people verified that the product is absent. Verified precision = correct / (correct + definitely
wrong). Unmatched admissions without such evidence stay *unknown* and are always reported beside it.

**Sensitivity, not a corrected ground truth** (`strata.mjs`): (1) without admissions that are wrong only by
another product's pile or picture region; (2) also without places that carry two different product names.

Also reported: conservative precision (correct / all admissions), recall, counts per product, photos with at
least one wrong name, overlays drawn on a wrong name, time per photo. Intervals: 1,000 resamples of photos, the
same draws for every system.

## Decision rules

On `final-oi`, all photos:

1. *More precise than the shipped app* is claimed only if the 95% interval of the verified-precision
   difference `round3` − `live` is above zero **and** `round3` has at least as many correct items.
2. `round3` replaces `round2` as the research configuration only if the interval of the verified-precision
   difference `round3` − `round2` is above zero **and** it keeps at least 95% of the correct items of `round2`.
3. An interval that includes zero is reported as "not shown", never as equal.

No outcome authorises a release. Weight rights and a test on real phones are separate conditions.
Moving-picture behaviour is measured on simulated clips only.
