# Protocol: identity and scheduling (runtime, not classification)

Written and committed before the holdout cut-outs were made. It is about what happens after recognition:
which number an item keeps, and how old the picture and labels are on a slow device. The classification
protocols, their holdouts and receipts (rounds 1 to 3) and the 108 rows in `receipt-workers.json` stay as
they are and are not used here to choose anything.

## Data

| Part | Source | Use |
|---|---|---|
| Development | cut-outs of split `train`, 160 fruits from 131 photos (sprites `2988bc73a883`) | everything was chosen on these and on the drawn scenes |
| Holdout | cut-outs of split `extra`, up to 160 | one run per build; never used before for following or identity |

`extra` was training data for the classifier in round 3, so this is a holdout for identity only. The splits
`test`, `holdout2`, `final-oi` and `final-coco` are not opened: `identity_sprites.py` refuses them.
Cut-outs hold pixels of photos and stay outside Git; the receipt has their checksum.

## Frozen

- `src/item-identity.mjs` `REBIND`, `src/instance-tracks.mjs` `TRACK_RULE`, `src/item-follow.mjs`, as in the
  commit that adds this file. If the holdout disappoints, it is reported; the rule is not changed on it.
- Limits of `tests/instance-follow-browser.mjs`: visible more than 98% of samples and of time, place error
  p95 below .15, label off the item p95 below .05, age of the shown place p95 below 260 ms, one number.
- Limits on showing: a name at most 2.5 s old, only while the item is measured in the newest frame.

## Identity on the holdout

    python identity_sprites.py <qualified2.json> <images> extra <private>/hold 160
    node identity-runtime.mjs <private>/hold 60 k/4 now      # k = 0..3
    node identity-runtime.mjs <private>/hold 60 k/4 before

Five scenarios of 60 runs with two items of the same kind and the same colour value. What counts:

1. An item never ends with the number of another one, and a replaced item never with the old number: 0.
2. Both items keep their number in crossing, covered and exchanged: at least 80% of items.
3. A covered item is never shown: 0 pictures.

A new number for an item that was covered is a miss, but a safe one. A wrong number is the serious fault.

## Scenes and real models

- `node repeat-scenes.mjs`: five scenes, 5 repeats, page at 1x and 4x, build `37a8311` and this one
  alternating. Criterion: all met.
- `tests/instance-recognition-browser.mjs` with the real models: 6 runs. In the crossing A, B and O each have
  exactly one number and all three are recognised at the end; the replacement has a number of its own.
- 3 -> 4 -> 3 also with 0.6, 0.45 and 0.35 processor core for the whole browser, 4 runs each.

## Speed

`measure-mobile.mjs`, build `37a8311` and this one alternating, nothing else running:

| Series | Page slowed | Processor | Items | Visits | Repeats |
|---|---|---|---|---|---|
| cold | 1x 4x 6x | all | 1, 7 | first | 5 |
| warm | 1x 4x | all | 1, 7 | second in the same browser | 5 |
| budget | 1x 4x | 1 core, 0.5 core | 1, 7 | first | 3 |

Every run is kept in `receipt-runtime.json`, failures included. Criterion for "solved": all runs met at 1x and
4x with all cores. 6x and the budgets show where it ends. A run that fails is not repeated or left out.

This is one desktop processor with a slowed page and a stand-in recogniser. It is not a phone.
