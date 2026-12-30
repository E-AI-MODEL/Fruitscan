# Protocol for the second fresh holdout, fixed before any inference on it

Written and committed before any system ran on `holdout2`. The first holdout
([PROTOCOL.md](PROTOCOL.md)) is used up: nothing here was fitted, chosen or tuned on it.
The model lock may still change once, when the heads are rebuilt with the final detector graph; the
run starts only from a later commit that says it freezes both. Below, "this commit" is that one.
Results are added to `README.md` afterwards, whatever they are.

## What changed since round 1

| change | chosen on |
| --- | --- |
| Product head fitted on 17,359 proposals (was 7,444); same features, same regularisation, same gates | development split |
| Repeated observations on live video: a name is shown after two crops, evidence is averaged over at most four | design (after the hand filter of Anatomiespiegel); not tuned |
| GPU used when the device proves equal output and lower time; pause between analyses follows measured load | not part of this accuracy test, which runs on the CPU |

Tried on development and dropped: fine-tuning the crop network (twice; one epoch each, both
worse than the frozen network), a 512 and a 416 pixel detector, a lower detector gate.

## Systems

| name | what runs |
| --- | --- |
| `live` | the shipped app, exactly as in round 1 |
| `round1` | commit `790d326` with the files locked there |
| `round2` | this commit with the files in `data/instance-model-lock.json`, photo mode |
| `clip` | `round2` in live mode on a 6-frame clip made from each photo (shift, zoom, exposure and blur, 500 ms apart, 4 crops per frame); its last frame is scored |
| `single` | the last frame of the same clip judged on its own, without a crop limit |

The clips are synthetic. They test the evidence rule, not real video.

## Data

`plan_round2.py`, split `holdout2`: Open Images `train` photos (CC BY 2.0) by authors who occur in no
other split of either round. Plan sha256 `e0c53e03c7126f2931bb1c6c0ba93279e43621dd5b44c5a3af19f85738097628`,
qualified list sha256 `573e6cb8a1b2ffdc298a95df7020fbd379bca70943f904b19cbabcd22a4da6d1`, 853 usable photos.
`train` boxes are less complete than `test` boxes, so numbers are not comparable one to one
with round 1; that is why `live` and `round1` run again on the same photos.
State labels and masks are not available for this split, so state and overlays are not scored.

## Metrics and decision rule

Matching, counts and intervals as in round 1 (`evaluate.mjs`, photos resampled, pairs of systems
on the same draws). No predictions are reviewed by hand in this round.

1. `round2` minus `live`: correct targets, and verified precision.
2. `round2` minus `round1`: the same two.
3. `clip` minus `single`: the same two. Secondary.

* `round2` replaces `round1` as the research configuration only if the 95% interval of the verified
  precision difference in (2) is above zero **and** it keeps at least 95% of the correct targets of `round1`.
* Better precision than the shipped detector is claimed only if the interval in (1) is above zero.
* The repeated-observation rule is called an accuracy gain only if (3) shows one without
  losing more than 5% of the correct targets. Otherwise it is reported as a stability rule with its cost.

Neither outcome authorises a release.
