# Per-instance recognition path

**Research only.** Opt-in on a loopback page with `?instance-recognition=1`; ordinary sessions
are unchanged and request none of these files. No weights or photos are in Git.
Protocol, fixed and pushed before holdout inference (commit `23abbf0`; later commits add results and report fields, no change to either system): [PROTOCOL.md](PROTOCOL.md).

## Round 1: the first fresh holdout

769 photos, 651 individual targets, each photo run once per system in Chromium.

| | Shipped detector | This path |
| --- | ---: | ---: |
| Targets located by any proposal | 208 (32%) | 575 (88%) |
| Targets located by an admitted object | 187 (29%) | 318 (49%) |
| **Located and correctly named** | **183 (28%)** | **317 (49%)** |
| Admitted on another target / another annotated product | 4 / 128 | 1 / 123 |
| Admitted in a pile of another product / product verified absent | 77 / 3 | 158 / 7 |
| Admitted in a pile of the same product | 409 | 2230 |
| Admitted without any explaining annotation | 36 | 308 |
| All admissions | 840 | 3144 |
| Verified precision (95% interval) | .463 (.403-.531) | .523 (.435-.624) |
| Conservative precision (95% interval) | .218 (.182-.255) | .101 (.080-.124) |

* **Primary measure:** 134 more correct targets, 95% interval 82 to 192 (photos resampled). Per
  product, shipped to this path: apple 75 to 130 of 223, banana 10 to 24 of 35, orange 86 to
  132 of 339, carrot 12 to 31 of 54.
* **The predeclared rule is met, not generously.** Verified precision is higher as a point value, but
  the intervals overlap. Improved precision is not shown; improved recall is.
* **43 photos got worse**, 84 got better. Of the 63 targets that only the shipped detector had
  right, 42 were withheld by the new product head, 9 were paired otherwise, 8 were withheld as
  group or fragment and 4 were not located.
* **Conservative precision is lower.** It counts every admission in an un-itemised pile as wrong.
  In the blinded review of unexplained admissions the named product was there / not there /
  unclear in 20 / 11 / 5 (shipped) and 34 / 13 / 13 (this path, sample of 60 from 308).
* **Half of the targets are still missed**: 128 rejected as another product, 116 not located,
  37 uncertain, 33 admitted but not as a correct pair, 20 withheld as group or fragment.

State, for correctly named targets (rows: reviewer, columns: this path; the shipped detector has no state):

| | whole | prepared | unknown |
| --- | ---: | ---: | ---: |
| whole | 134 | 3 | 41 |
| prepared | 7 | 59 | 33 |
| unknown | 6 | 3 | 31 |

Overlays against 564 published masks: right name, whole item and IoU >= .5 in 83 (shipped) and
116 (this path). Overlays on prepared items fell from 16 to 5. Mean IoU over all
overlays fell from .821 to .771: 36 of the 129 come from the new boundary recovery, on
items that got no overlay before.

Development gave the same picture (47 to 97 of 198 correct). All counts: [receipt.json](receipt.json).

## Round 2: a second fresh holdout

853 other photos, 1,120 individual targets, authors that occur nowhere else. Rules, code and model lock
were frozen in `9fef61f` ([PROTOCOL-2.md](PROTOCOL-2.md)); each system ran once and nothing was changed afterwards.
The box source is less complete than in round 1, so compare systems within this table, not with the table above.

| | Shipped | Round 1 | Round 2 | Item by item, last clip frame | Live mode, last clip frame |
| --- | ---: | ---: | ---: | ---: | ---: |
| Targets located by any proposal | 273 | 956 | 956 | 925 | 925 |
| Targets located by an admitted object | 239 | 615 | 585 | 550 | 562 |
| **Located and correctly named** | **235** | **613** | **584** | 549 | 561 |
| Wrong: on another target / another annotated product | 4 / 90 | 2 / 104 | 1 / 95 | 1 / 85 | 1 / 85 |
| Wrong: in a pile of another product / product verified absent | 14 / 1 | 122 / 12 | 94 / 6 | 100 / 7 | 94 / 5 |
| Admitted in a pile of the same product | 133 | 1129 | 1081 | 1064 | 1014 |
| Admitted without any explaining annotation | 73 | 727 | 597 | 551 | 518 |
| All admissions | 550 | 2709 | 2458 | 2357 | 2278 |
| Verified precision (95% interval) | .683 (.621-.741) | .719 (.641-.786) | .749 (.668-.822) | .740 (.651-.814) | .752 (.670-.821) |
| Conservative precision (95% interval) | .427 (.377-.481) | .226 (.196-.258) | .238 (.205-.273) | .233 (.200-.267) | .246 (.214-.281) |

| Paired comparison (photos resampled) | Correct targets, 95% interval | Verified precision, 95% interval | Photos better / worse |
| --- | ---: | ---: | ---: |
| Round 2 minus shipped | +349 (285 to 416) | +.066 (-.017 to .147) | 208 / 23 |
| Round 2 minus round 1 | -29 (-49 to -12) | +.030 (.006 to .059) | 13 / 32 |
| Live mode minus item by item | +12 (0 to 25) | +.012 (-.005 to .029) | 25 / 14 |

What the fixed rules say:

* **Round 2 replaces round 1 as the research configuration, narrowly.** The precision interval is above zero and
  95.3% of the correct targets are kept; the limit was 95%. The price is real: 29 fewer correct targets.
* **Better precision than the shipped detector is not claimed.** That interval includes zero, as in round 1.
* **Live mode equals judging every item in every frame** on these synthetic clips, with at most 4 crops per frame.

Also true: round 2 makes **more wrong admissions in absolute number** than the shipped detector (196 against 109), because it
admits more, and its **conservative precision is clearly lower**. The 597 unexplained admissions were not reviewed.
State and overlays were not scored: this split has no state labels or masks.

## Round 3: identity judged in context

New photos, one run per system, everything frozen in `43eb735` ([PROTOCOL-3.md](PROTOCOL-3.md)); all counts, intervals and checksums are in
`receipt-3.json`. Nothing about recognition was changed afterwards.

`final-oi`, 1,239 photos, 1,125 whole-item targets (decides):

| | Shipped | Round 2 | **Round 3** |
| --- | ---: | ---: | ---: |
| **Located and correctly named** | 265 | 584 | **596** |
| **Definitely wrong** | 288 | 287 | **229** |
| Unknown: admitted without explaining annotation / in a pile of the same product | 88 / 175 | 602 / 1547 | 565 / 1527 |
| Recall | .236 | .519 | .530 |
| Verified precision (95% interval) | .479 (.417-.537) | .670 (.595-.744) | .722 (.639-.800) |
| Conservative precision: every unknown counts as wrong | .325 | .193 | .204 |
| Photos with at least one wrong name | 177 | 96 | 62 |
| Overlays on a wrong name, of those with a known answer | 105 of 220 | 114 of 319 | 93 of 304 |
| Sensitivity: verified precision without other piles / also without doubly named places | .608 / .690 | .825 / .881 | .850 / .927 |

| Correct / definitely wrong | Apple | Banana | Orange | Carrot |
| --- | ---: | ---: | ---: | ---: |
| Shipped | 71 / 90 | 44 / 22 | 119 / 166 | 31 / 10 |
| Round 2 | 213 / 76 | 82 / 10 | 165 / 170 | 124 / 31 |
| **Round 3** | 203 / 17 | 84 / 8 | 191 / 187 | 118 / 17 |

| Paired, 95% interval | Correct | Wrong | Verified precision |
| --- | ---: | ---: | ---: |
| Round 3 minus shipped | +258 to +408 | -138 to +26 | +.163 to +.332 |
| Round 3 minus round 2 | -16 to +40 | -122 to +2 | +.002 to +.107 |

What the fixed rules say:

* **More precise than the shipped app, with more correct items: shown** on `final-oi`.
* **Round 3 replaces round 2 as the research configuration, narrowly.** The gain comes mostly from photos without our
  products (wrong names 70 -> 17). In the photos that do contain them the interval includes zero (-.028 to +.044): **not shown** there.

What speaks against it:

* **Independence is limited.** All targets are in 788 photos by authors who also had photos in an earlier holdout. The 451 photos
  by other authors contain no target. No stratum has both.
* **`final-coco` points the other way on precision**: shipped 35 correct / 2 wrong (.946), round 3 84 / 20 (.808), interval of the
  difference -.272 to -.024. D-FINE chose its checkpoint on these photos, so this set supports nothing more than caution.
* **Oranges did not get cleaner**: 191 / 187. Grapefruits called orange rose from 42 to 66, a result of the choice below.
* **Conservative precision stays below the shipped app.** The 565 unknown admissions were not reviewed.
* Fewer wrong names than the shipped app (229 against 288) is not shown; that interval includes zero.

`round3-90`, the stricter setting fixed beforehand: 587 correct, 220 wrong, .727.

### What was wrong, and what changed

Development only: 5,477 photos, 3,543 targets, five folds by author, through the app's own decision code.

| Step | Correct | Wrong | Wrong without disputed rows |
| --- | ---: | ---: | ---: |
| Shipped app | 805 | 1036 | 490 |
| Round 2 | 1714 | 963 | 248 |
| **Round 3** | 1777 | 736 | 169 |

Wrong names at the same number of correct ones (1,714), adding one thing at a time: round 2 963; published product names as classes 854;
a small network 828; the other items in the picture 694; four of them with stronger regularisation 654. Tried and dropped: 2,353 more
photos (660), a fine-tuned crop network (773), only human-verified negatives (932), a second wider crop (better, but doubles the crop cost).

* **Neighbours.** An item is judged with the likeness-weighted mean of the other items (`fit_scene.py`, `classifyScene`).
* **Full pictures.** Nearly all wrong names come from piles and bowls. The limit is .75 up to three objects and .9 from four.
* **Grapefruit.** 758 + 503 + 113 table rows named grapefruit no longer teach "not an orange", unless people verified that the photo has no orange.

The grapefruit question of the reviewer, for orange admissions on development photos:

| Evidence | Round 2 | Round 3 |
| --- | ---: | ---: |
| Matched grapefruit; the same place is also annotated as orange | 131 (70 photos) | 173 (92) |
| Matched grapefruit; orange verified absent | 6 (4) | 11 (7) |
| Matched grapefruit; orange elsewhere in the photo / nothing known | 35 (22) / 22 (13) | 34 (22) / 43 (24) |
| Only inside a grapefruit pile or picture; orange verified absent | 33 (5) | 33 (3) |
| Only inside a grapefruit pile or picture; orange elsewhere / nothing known | 114 (15) / 23 (5) | 140 (20) / 42 (6) |
| Distinct grapefruits called orange | 194 | 261 |
| Orange recall | 447 of 1,357 | 523 of 1,357 |

So most of the headline is one fruit with two names, or no evidence about it. In 57 development crops, shuffled and shown without group or label,
47 came from these groups: 31 looked like an orange or mandarin, 3 clearly not, 13 could not be told. Of ten ordinary
matched oranges: 6, 1 and 3. The viewer was the AI assistant that wrote this code, so this is a hint and not a label.

### Between two analyses

`src/item-follow.mjs` looks every item up again in each new camera frame. Labels, lines and contour go with it; an item that no longer
looks like itself is hidden. **Simulated camera only, no phone.** `tests/instance-follow-browser.mjs`, 550 ms per analysis:

| Processor | Frames per second | Label visible (time) | Label from the item in the picture shown, p95 | Age of the shown place, p95 | Result |
| --- | ---: | ---: | ---: | ---: | --- |
| 1x | 60 | 100% | 1.1% | 38 ms | met |
| 4x slower | 21 | 100% | 1.1% | 150 ms | met |
| 6x slower, one core | 9 | 74-100% | 1.0% | 377-529 ms | **not met** |
| 8x slower, one core | 7 | 77-100% | 0.9% | 583-818 ms | **not met** |
| 16x slower, one core | 3 | 5% | 0.3% | 1038 ms | **not met** |
| Reviewer's machine, 1x / 4x | 16 / 6 | 100% / 66% | 0.8% / 1.0% | 316 ms / - | **not met** |

The limits are the same everywhere. An older version of this test accepted any of the last eight drawn places and so hid a real fault: the label
trailed the picture by up to 30% of the item. That is repaired. What remains is throughput: the label is on the item in the picture shown, but the
picture itself is late. At 16x the main thread is full with copying and drawing frames, following, and barcode search (one block of about 0.6 s).
The simulated camera shares that thread, which a real camera does not. What came of moving work to workers is [below](#work-outside-the-page-after-round-3).

### From three to four objects

`tests/instance-crowd-policy.test.mjs`, written after the holdout; an artificial case, not a frequency. Items that score a constant .80:

| Case | Fresh names per analysis | Held labels | On the screen |
| --- | --- | --- | --- |
| Three, a fourth object, three | 3, 0, 3 | 3 during the fourth | three labels throughout |
| Start with four | 0, 0, 3 | none | nothing until three are left |
| A fourth that stays | 3, then 0 | 3 | gone 2.5 s after their last fresh name |
| One replaced during the fourth | 3, 0, 3 | 3 | two at once; the new item after its own analysis |

It found a fault: a replacement with the same markings and another colour kept the held label. The follower now checks tint apart from
brightness. A replacement of the same colour used to inherit the old
number; since the worker change it gets its own (`replacedItems`).

### Work outside the page, after round 3

Contours and barcode search now run in workers; following stays in the page. Recognition is unchanged. The limits are those of
`a445f29`. Each cell: runs that met every limit; time the label was visible; age of the shown place, p95; longest frame.
The last three are medians of three runs. All 108 runs are in `receipt-workers.json`. **Simulated camera, no GPU, no phone.**

| Items | Processor | Page slowed | Before | Following in a worker too | **After** |
| ---: | --- | ---: | --- | --- | --- |
| 1 | 4 cores | 1x | 3 of 3; 100%; 44 ms; 51 ms | 3 of 3; 100%; 48 ms; 25 ms | 3 of 3; 100%; 32 ms; 24 ms |
| 1 | 4 cores | 4x | 3 of 3; 100%; 216 ms; 160 ms | 3 of 3; 100%; 165 ms; 89 ms | 3 of 3; 100%; 156 ms; 101 ms |
| 1 | 4 cores | 6x | 0 of 3; 96%; 272 ms; 247 ms | 2 of 3; 100%; 220 ms; 133 ms | 3 of 3; 100%; 190 ms; 138 ms |
| 1 | 1 core | 1x | 3 of 3; 100%; 54 ms; 112 ms | 3 of 3; 100%; 93 ms; 72 ms | 3 of 3; 100%; 51 ms; 77 ms |
| 1 | 1 core | 4x | 2 of 3; 100%; 243 ms; 243 ms | 2 of 3; 100%; 250 ms; 140 ms | 1 of 3; 100%; 192 ms; 131 ms |
| 1 | 1 core | 6x | 0 of 3; 100%; 397 ms; 346 ms | 0 of 3; 74%; 324 ms; 237 ms | 1 of 3; 100%; 333 ms; 204 ms |
| 7 | 4 cores | 1x | 3 of 3; 100%; 64 ms; 78 ms | 3 of 3; 100%; 48 ms; 29 ms | 3 of 3; 100%; 32 ms; 25 ms |
| 7 | 4 cores | 4x | 0 of 3; 98%; 375 ms; 444 ms | 2 of 3; 100%; 211 ms; 112 ms | 1 of 3; 98%; 283 ms; 163 ms |
| 7 | 4 cores | 6x | 0 of 3; 70%; 586 ms; 617 ms | 0 of 3; 88%; 426 ms; 184 ms | 0 of 3; 82%; 320 ms; 318 ms |
| 7 | 1 core | 1x | 3 of 3; 100%; 105 ms; 123 ms | 1 of 3; 83%; 146 ms; 112 ms | 3 of 3; 100%; 90 ms; 96 ms |
| 7 | 1 core | 4x | 0 of 3; 84%; 512 ms; 405 ms | 0 of 3; 73%; 532 ms; 315 ms | 0 of 3; 86%; 297 ms; 283 ms |
| 7 | 1 core | 6x | 0 of 3; 51%; 1021 ms; 909 ms | 0 of 3; 87%; 399 ms; 188 ms | 0 of 3; 74%; 701 ms; 557 ms |

"Page slowed" is Chromium's throttle: it slows the page and **not** the workers, which flatters them. "1 core" limits the whole
browser, workers included. A real slow phone is slow in both ways.

* **Better:** met in 21 of 36 runs against 17. One item at 6x on four cores went from 0 to 3 of 3. In all
  twelve rows the shown place is younger and the longest frame shorter than before (medians).
* **Not solved:** seven items at 4x (1 of 3), at 6x (0 of 3), and nearly everything slowed on one core. One item at 4x on one core
  was not better than before (1 of 3 against 2 of 3). The reviewer's machine was not measured again.
* **Following in a worker was measured and not kept.** The work took about 1 ms with one item, but its answer waited 31 ms (4x) to 54 ms (6x),
  median, for the busy page. With seven items on one core it failed at full speed (1 of 3), where the page does not. With seven items
  at 6x on one core it was the better one, and at 4x on four cores it met the limits once more (2 of 3), so this choice can turn on a phone. Commit `7d854b2` has that variant.
* Three runs per cell are few, and 6x varies much from run to run.

What made the difference, by profile: contours one after another in a worker instead of all at once after an analysis; no drawing outside
the visible part; one layout reading per frame; and catching up with an analysis at the known place (median 8.4 to 2.4 ms on simulated clips, same places).

`tests/instance-scenes-browser.mjs` runs the real app with these workers: crossing, 3 -> 4 -> 3, four that stay, a replacement of the same colour,
covered and back, a pause while an answer is out, and workers that are blocked, silent or broken. All ten pass at full speed.

**With the real models a crossing did not keep all numbers** (`37a8311`; now it does, see the next section). Two apples pass each other and an orange lies beside them. The apple that
goes behind came back with a new number in every run, before (4 of 4) and after (5 of 5); the one in front in 3 of 4 and 2 of 5.
The orange kept its number, and no number ever moved to another fruit. In the scene test above the recogniser is simulated and
always sees both, which is why numbers stay there.

Known faults: after one overlooked analysis at 4x on one core the number changed in 1 of 4 runs, before and after alike. A turned
fruit can get a new number, because it shows other markings.

### Own numbers and one larger job per frame

Frozen in [RUNTIME-PROTOCOL.md](RUNTIME-PROTOCOL.md) (`5674fba`), code of `654314d`, every run in `receipt-runtime.json`.
**Speed is not solved: on the reviewer's machine the same code failed the unchanged follow test in all five runs, also at full speed.**

**Identity on new cut-outs** (split `extra`, simulated, one run per rule; 60 runs with two alike items each):

| Kept its own number, of 120 | Before | Now | Wrong number, before | Now |
| --- | ---: | ---: | ---: | ---: |
| Crossing | 12 | **111** | 10 | 0 |
| Covered and back | 80 | **111** | 0 | 0 |
| Changed places under one cover | 2 | **114** | 3 | 0 |
| Replaced under a cover | | | 1 | 0 |
| Replaced behind the other one | | | 19 | **1** |

The criterion of no wrong number at all is **not met**. With the real models both apples and the orange kept their number in 6 of 6
crossings, and the replacement got its own; that was 0 of 5 for the hidden apple on `37a8311`.

**Speed here**, runs that met every limit; time shown and place age (p95) and all contours after the first answer are medians:

| Series | Items | Page slowed | `37a8311` | Now |
| --- | ---: | ---: | --- | --- |
| first visit | 1 | 1x | 5 of 5; 100%; 31 ms; 110 ms | 5 of 5; 100%; 31 ms; 84 ms |
| first visit | 1 | 4x | 5 of 5; 100%; 116 ms; 392 ms | 5 of 5; 100%; 100 ms; 299 ms |
| first visit | 1 | 6x | 5 of 5; 100%; 193 ms; 615 ms | 5 of 5; 100%; 166 ms; 483 ms |
| first visit | 7 | 1x | 5 of 5; 100%; 32 ms; 241 ms | 5 of 5; 100%; 32 ms; 291 ms |
| first visit | 7 | 4x | 5 of 5; 100%; 176 ms; 831 ms | 5 of 5; 100%; 151 ms; 1027 ms |
| first visit | 7 | 6x | 0 of 5; 97%; 307 ms; 1340 ms | 3 of 5; 100%; 234 ms; 1618 ms |
| second visit | 1 | 1x | 5 of 5; 100%; 32 ms; 108 ms | 5 of 5; 100%; 32 ms; 76 ms |
| second visit | 1 | 4x | 5 of 5; 100%; 129 ms; 330 ms | 5 of 5; 100%; 98 ms; 278 ms |
| second visit | 7 | 1x | 5 of 5; 100%; 33 ms; 243 ms | 5 of 5; 100%; 32 ms; 307 ms |
| second visit | 7 | 4x | 3 of 5; 100%; 201 ms; 881 ms | 5 of 5; 100%; 146 ms; 1080 ms |
| 1 core | 1 | 1x | 3 of 3; 100%; 48 ms; 246 ms | 3 of 3; 100%; 56 ms; 307 ms |
| 1 core | 1 | 4x | 3 of 3; 100%; 204 ms; 743 ms | 3 of 3; 100%; 192 ms; 551 ms |
| 1 core | 7 | 1x | 3 of 3; 100%; 86 ms; 754 ms | 3 of 3; 100%; 100 ms; 1130 ms |
| 1 core | 7 | 4x | 0 of 3; 88%; 323 ms; 1579 ms | 2 of 3; 100%; 254 ms; 1881 ms |
| half a core | 1 | 1x | 3 of 3; 100%; 127 ms; 949 ms | 3 of 3; 100%; 200 ms; 752 ms |
| half a core | 1 | 4x | 0 of 3; 86%; 449 ms; 2060 ms | 0 of 3; 95%; 567 ms; 2361 ms |
| half a core | 7 | 1x | 0 of 3; 88%; 262 ms; 1817 ms | 1 of 3; 100%; 268 ms; 2696 ms |
| half a core | 7 | 4x | 0 of 3; 11%; 1841 ms; 3204 ms | 0 of 3; 68%; 580 ms; not in 5 s |

* **Reviewer's machine, `654314d`:** one item at 1x shown in 77.2% of the samples, at 4x 30.0% (picture 1555 ms old); seven items at 1x 96.6%,
  4x 59.2%, 6x 42.3%. All below the limit of 98%. This machine does not show that fault, so its good rows prove little about others.
* **Worse than before:** all seven contours come later in most rows, the longest frame is often longer, and with one item on
  half a core the shown place is older. Labels come earlier in nearly every row.
* Light commands ran next to about the first 14 rows of the first series; they were kept (see `deviations`).

### One pass per camera picture

Frozen in [RUNTIME-PROTOCOL-2.md](RUNTIME-PROTOCOL-2.md), code of `df64ab5` against `7a4db55`, all 150 runs in `receipt-runtime-2.json`.
**Fast enough on this machine at 1x and 4x with all cores. Not on a third of a core or less, and not measured on the reviewer's machine.**

The reviewer's outcome can be imitated here by giving the whole browser about a quarter of a core; whether that is the cause there
is not known. Runs that met every limit; place age (p95); frames per second; median time shown (lowest run):

| Processor | Items | Page slowed | `7a4db55` | `df64ab5` |
| --- | ---: | ---: | --- | --- |
| all | 1 | 1x | 5 of 5; 32 ms; 60; 100% (100%) | 5 of 5; 33 ms; 60; 100% (100%) |
| all | 1 | 4x | 5 of 5; 129 ms; 24; 100% (100%) | 5 of 5; 103 ms; 37; 100% (100%) |
| all | 1 | 6x | 5 of 5; 214 ms; 14; 100% (100%) | 5 of 5; 180 ms; 21; 100% (100%) |
| all | 3 | 1x | 5 of 5; 32 ms; 60; 100% (100%) | 5 of 5; 33 ms; 60; 100% (100%) |
| all | 3 | 4x | 5 of 5; 115 ms; 23; 100% (100%) | 5 of 5; 111 ms; 37; 100% (100%) |
| all | 3 | 6x | 4 of 5; 204 ms; 14; 100% (100%) | 5 of 5; 176 ms; 23; 100% (100%) |
| all | 7 | 1x | 5 of 5; 32 ms; 60; 100% (100%) | 5 of 5; 34 ms; 60; 100% (100%) |
| all | 7 | 4x | 5 of 5; 197 ms; 17; 100% (100%) | 5 of 5; 148 ms; 27; 100% (100%) |
| all | 7 | 6x | 0 of 5; 278 ms; 10; 100% (100%) | 3 of 5; 229 ms; 16; 100% (100%) |
| 0.5 core | 1 | 1x | 4 of 5; 181 ms; 20; 100% (95%) | 5 of 5; 132 ms; 28; 100% (100%) |
| 0.5 core | 7 | 1x | 4 of 5; 209 ms; 18; 100% (100%) | 5 of 5; 179 ms; 23; 100% (100%) |
| 0.35 core | 1 | 1x | 0 of 5; 351 ms; 12; 100% (100%) | 0 of 5; 322 ms; 15; 100% (90%) |
| 0.35 core | 7 | 1x | 0 of 5; 410 ms; 10; 100% (75%) | 0 of 5; 318 ms; 13; 100% (94%) |
| 0.3 core | 3 | 1x | 0 of 5; 622 ms; 8; 100% (95%) | 0 of 5; 451 ms; 11; 100% (83%) |
| 0.25 core | 1 | 1x | 0 of 5; 794 ms; 7; 98% (69%) | 0 of 5; 390 ms; 12; 100% (82%) |

* **Depends on the browser.** Pictures were handled twice because the video clock runs on between two pictures. That is so in the
  Chrome 159 used here and not in the Chrome 145 of CI. There this part of the gain does not exist.
* **Worse:** the lowest time shown at 0.35 core with one item and at 0.3 core. On all cores at 1x the place is 1 to 2 ms older.
* **The machine varies between series:** half a core with seven items met the limits in 1 of 3 runs before, now 4 of 5 with nearly the same code.
* A late analysis no longer removes a name that was given in time, and does not renew it. A name never given in time is not shown;
  before, it could appear when the next analysis overlooked the item.

### Less work per picture

Frozen in [RUNTIME-PROTOCOL-3.md](RUNTIME-PROTOCOL-3.md), code of `11d7c18` against `b013946`, all 60 runs in `receipt-runtime-3.json`.
**A fresher place in five of six rows and equal in the sixth, but not enough on a weak processor, and still not enough on the reviewer's machine.**

Why: the reviewer's machine (Chromium 158) met the unchanged test on `a9458ab` with one item at 1x and 4x and with seven at 1x. With seven
at 4x the place was 283 ms old (limit 260) and the longest frame 490 ms; at 6x items were shown in 44% of the samples (63.3% of the time),
the place 932 ms old, the longest frame 979 ms.

Runs that met every limit; median place age (p95); median longest frame; frames per second:

| Processor | Items | Page slowed | `b013946` | `11d7c18` |
| --- | ---: | ---: | --- | --- |
| all | 1 | 1x | 5 of 5; 33 ms; 34 ms; 60 | 5 of 5; 33 ms; 26 ms; 60 |
| all | 1 | 4x | 5 of 5; 91 ms; 61 ms; 45 | 5 of 5; 76 ms; 53 ms; 49 |
| all | 7 | 4x | 5 of 5; 124 ms; 87 ms; 33 | 5 of 5; 110 ms; 87 ms; 36 |
| all | 7 | 6x | 5 of 5; 202 ms; 160 ms; 19 | 5 of 5; 176 ms; 114 ms; 22 |
| 0.7 core | 5 | 4x | 1 of 5; 263 ms; 180 ms; 14 | 5 of 5; 217 ms; 190 ms; 17 |
| 0.7 core | 7 | 4x | 3 of 5; 259 ms; 200 ms; 13 | 3 of 5; 215 ms; 159 ms; 16 |

* **Criterion 2 of the protocol was not met in full:** with five items on 0.7 core the longest frame became longer.
* **Reviewer's machine, `11d7c18`:** met with one item at 1x and 4x and seven at 1x. **Not met with seven at 4x** (place error .196, limit .15; place
  334 ms old, limit 260) **or 6x** (shown in 64.9% of the samples, 84.6% of the time; no p95 for the place error; place 437 ms old).
* **Seven items on 0.7 core still fail 2 of 5**, both on the age of the place (260 and 273 ms); one of them showed the items 98.5% of the time.
* Following gives the same places to the last bit (8,892 compared) and the drawing the same pixels (`tests/overlay-work-browser.mjs`).

### After a pause, and a fresh number

* **Barcodes** (`4c0de4a`, `8b698cc`): an answer or a product from before a pause starts nothing after it, in both scan modes. A picture
  taken before the resume does not count either, also for recognition. `tests/barcode-pause-browser.mjs`, 26 cases.
* **A fresh decision is final** (`7a4db55`): an item that got a new number cannot fall back to the old one by place. On development images
  1 of 300 items more was renumbered and none wrongly. The identity table above was measured before this; its holdout is used
  up, so this change has no fresh proof.
* **The shipped recogniser** (`c3c141a`), `detect()` in `src/app.js`, now drops an answer from before a pause, a camera switch, a new photo or
  another product, and looks again. `tests/shipped-pause-browser.mjs`, 27 cases without the flag. Names already on the screen before a
  quick pause can stay until their own limit of 1.25 s, as before.
* **The research recogniser** follows the same rule for answers and for failures. An analysis from before a pause, another source or the
  product scan neither shows anything nor stops what came after it: if its worker failed, the next analysis gets a new one, without old
  evidence. A photo is then asked again once. A failure that does count shows the button to load again. `tests/instance-owner-browser.mjs`, 34 cases.
* **A contour that comes late** goes to a newer analysis of the same item only if that one could have been measured itself: whole, in view,
  told from others and not too old. Otherwise it is dropped. Before, it could show the inside of an item that was no longer called whole,
  on a slow page for some 50 to 70 ms. `tests/late-contour-browser.mjs`, 13 cases.
* **What counts as a new picture** (`b013946`, `src/new-picture.mjs`): a picture whose capture time is not after the resume is refused, however
  long that takes. A clock is only disbelieved after at least 10 pictures over at least 1 s that would all be more than 5 s old; then two
  further pictures are required. Without frame callbacks the browser's count of decoded pictures decides; a frozen camera gives nothing.
  Without a count either, the clock of the video is no evidence: the camera is opened again, once per resume, and its first picture counts.
  That is also the way out for a scene that stands still. No camera or no picture within 8 s is reported, and nothing is read.

## What runs

```
frame -> detector (one 640x640 pass) -> class-blind proposals
      -> crop per proposal, with the other items as context -> product head: apple / banana / orange / carrot / other
                           -> state head:   whole / prepared / unknown
      -> admit or abstain with a reason -> one instance per physical object
      -> identity over time -> overlay for whole items only
```

| Step | Code | Behaviour |
| --- | --- | --- |
| Locate | `src/instance-recognition.mjs` | D-FINE-N, unchanged public COCO weights. Competing names at one place are merged into one proposal. |
| Decide | same, `fit_scene.py` | Product: four small networks over 5 detector scores, the detector's 128-value query, a 192-value crop feature and the same feature of the other items. State: the linear head of round 2. Lemons, tomatoes, leaves and so on are training data for `other`. Weak evidence is an explicit abstention; `unknown` state is never turned into `prepared`. |
| One object, one instance | same | A box around several found members, a fragment and a second box are withheld. |
| Repeated observations | `src/instance-recognizer.mjs` | Live video spends 4 crops per analysis: new items first, known items when due. Evidence is averaged over at most four crops of the same item. Shared camera movement is taken out before items are matched; a changed colour or an equal rival starts from zero. A photo is judged at once. |
| GPU | `src/backend-choice.mjs` | The proposal detector always runs on the CPU. The verifier uses WebGPU only when the device returns the same rows as the CPU on a probe of four different crops, and faster. Any failure means the CPU. |
| Model files | `src/model-files.mjs` | Downloaded once and kept in browser storage per checksum, after the example of EAI Studio's service worker; checked on every start. |
| Identity | `src/instance-tracks.mjs` | The production matcher, plus: hidden items are not drawn and may return within 2.5 s; a different colour distribution means a new identity; an ambiguous crossing ends both histories. |
| Between analyses | `src/item-follow.mjs` | Every item is looked up again in each camera frame, in the page itself. Not found: hidden. Something with other markings in its place: a new number. |
| Off the page's thread | `src/surface-worker.js`, `src/barcode-worker.js` | Contours and barcodes, with the same code as the page. One request out; for barcodes at most one waiting, the newest. No worker, or a silent one: the page does it. |
| Overlay | `src/instance-surface.mjs` | The production colour surface and landmark fit always win when valid. Otherwise the item, its neighbours and the background compete for pixels along the observed image gradient; without an observed boundary there is no overlay. |
| Input | `src/instance-input.mjs`, `sampling.py` | One resampler in browser and offline code, so both see the same pixels (at most 1 grey level apart). |

### What Anatomiespiegel contributed

Read at `a89e7d5` of [E-AI-MODEL/website](https://github.com/E-AI-MODEL/website/tree/a89e7d521c2939df43678ffed02b1c2f3ea0ca71/content/anatomie/labs/anatomiespiegel); nothing was changed there. Design ideas, written anew for loose items:

| There | Here |
| --- | --- |
| `hand-validation.mjs`: a detection is a proposal; count sightings, not a frame rate | evidence is combined over sightings, at any analysis speed. Its waiting rule (show only after repeated sightings) was tried and dropped, see below |
| same file: an ambiguous pairing is withheld | evidence is not handed over when two items compete for one place |
| `head-registration.mjs`, `headPoseDue`: the second model runs when due | known items are re-examined every 900 ms, so crops go to new items |
| `index.template.html`: GPU first, one retry without it; the pause follows measured load | GPU with an added equality check; shorter pause when an analysis is fast |

On clips made from the 63 development photos with individual targets (6 frames, 4 crops per frame; last frame scored, 198 targets):

| Rule | correct | verified precision |
| --- | ---: | ---: |
| last frame alone, no crop limit | 92 | .829 |
| two sightings before a name, matching by place only | 53 | .803 |
| two sightings, camera movement taken out | 69 | .812 |
| **name at first sight, evidence averaged, camera movement taken out** | **95** | .826 |

Not used: joint and skull geometry, eye anchors and the hand/wrist distances. They describe fixed anatomy.

Reused without a copy: `matchFruitDetections`, `surfaceMask`, `selectRoiSurface`, `boundaryEvidence`,
`maskGeometry`, `registerBanana`, `registerSurface`. Not reused: hand and head models; their
fixed anatomy (one hand, known joints) has no counterpart in a loose set of fruit.

## Why this candidate

Two separate failures had to be addressed: objects not located, and located objects not named.
Development photos (337 scenes, 198 individual targets):

| Locator | Targets located by any proposal | Cost (2 threads) |
| --- | ---: | ---: |
| Shipped COCO-SSD Lite | 56 | - |
| YOLOX-Tiny (Apache-2.0) | 135 | - |
| **D-FINE-N (Apache-2.0)** | **180** | about 41 ms |
| D-FINE-S | 179 | about 200 ms |
| D-FINE-N plus four tiles | 179 | five passes |

The earlier round here rejected D-FINE-S (Objects365) because it *named* items confidently wrong.
That is why the detector only proposes places here, and a separately fitted head decides.
Not measured: RF-DETR and EfficientDet. Not used: AGPL detectors (Ultralytics YOLO), SAM-type
models (too large, and they do not name or reject), and generative models.

Naming, author-grouped cross-validation on the fit split, share of targets kept at a given precision:

| Evidence | at 95% | at 90% | at 80% |
| --- | ---: | ---: | ---: |
| Detector scores | .32 | .41 | .61 |
| + detector query | .38 | .48 | .68 |
| Crop feature (ViT-Ti/16, ImageNet-21k) | .50 | .68 | .85 |
| **All** | **.58** | **.74** | **.905** |

Pooled detector features (about .50 at 90%) and an int8 crop model (105 instead of 115 correct on
development) were tried and dropped.

## Data and sources

| Source | Use | Terms |
| --- | --- | --- |
| [Open Images](https://storage.googleapis.com/openimages/web/index.html) train / validation / test | fit / development / holdout; boxes, group flags, human-verified absence, masks | annotations CC BY 4.0; only photos listed as CC BY 2.0 |
| [D-FINE](https://github.com/Peterande/D-FINE) `dfine_n_coco` | detector, unchanged | code Apache-2.0; **weights Apache-2.0, confirmed by the author** for the COCO-only checkpoints in [issue #357](https://github.com/Peterande/D-FINE/issues/357). Not for the Objects365 variants, which are not used. |
| [AugReg ViT](https://github.com/google-research/vision_transformer) Ti/16 | crop feature, converted to ONNX | code Apache-2.0; weights declared Apache-2.0 by a distributor (below); **right to redistribute: not established** |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.22.0 | browser runtime | MIT |

A licence on code is not by itself permission to pass on weights. For the detector that permission was
given in writing. For AugReg it is unresolved: the repository is Apache-2.0 and lists the checkpoint, but no statement
by its authors covers the file itself, its ImageNet-21k lineage or our conversion of it. The distributor timm does declare Apache-2.0
for it. Our checkpoint, written in timm's format, has exactly the checksum of timm's public file (`check_distributor.py`), and on 3,447
development crops our ONNX file and that model give the same names and states, also the 22 names within .001 of the limit
(`receipt-provenance.json`). So it is the same network. But in timm's code the licence is a default for a whole family of models, and timm's
README calls the consequences of ImageNet's non-commercial terms unclear. That is a declaration, not a clearance. The field `license` in the model locks names the
licence of the *repository*; the locks are frozen and were not reworded. Until this is settled the weights stay private.
COCO and ImageNet-21k photos have their own terms; whether that matters for a product is a legal question this work does not answer.

Fit: 7,444 proposals from 1,742 photos, 771 with a state label. No author occurs in two splits, and
COCO 2017 photos and ids from earlier research here are removed (`plan_splits.py`).
Round 2 adds 9,915 proposals from new photos (`plan_round2.py`), without state labels: 17,359 proposals from 4,102 photos.
Round 3 uses 19,627 of the labelled proposals, from 3,134 photos (`fit_scene.py`), and the state head of round 2.
`form_labels.json` holds image ids and labels only.

## Checks

```bash
npm test
```

```bash
npm run build
```

```bash
EAI_INSTANCE_WEIGHTS=<weights> EAI_ORT_DIST=<onnxruntime-web 1.22.0>/dist node scripts/prepare_instance_research.mjs --local
```

```bash
EAI_CHROMIUM=<chromium> node tests/instance-recognition-browser.mjs
```

| Requested check | Where |
| --- | --- |
| A rejected overlapping proposal cannot take an accepted match; a wrong class cannot change pairs; assignment equals exhaustive search | `tests/instance-evaluation.test.mjs` |
| `unknown` is not `prepared`; abstention reasons; stale or foreign evidence is not reused | `tests/instance-recognition.test.mjs` |
| Crossing, merged frame, replacement, occlusion, ambiguity, slow analyses | `tests/instance-tracking.test.mjs` |
| Production fit always kept; touching items; no boundary, no overlay | `tests/instance-surface.test.mjs` |
| Shipped page with real models and known item positions: crossing, occlusion, replacement; ordinary session requests nothing; missing models are reported | `tests/instance-recognition-browser.mjs` |
| Browser input equals offline input | `check_sampling.mjs <photo> [python]` |

`npm test` picks up the first four; the browser test needs the weights and is not in CI.

### Repairs after the independent audit

Made after both holdouts, in the research path only. **The holdout results above belong to `9fef61f`, not to this
code**; `receipt.json`, the protocols and the model lock are unchanged and no holdout was run or read for this.

| Finding | Repair | Evidence |
| --- | --- | --- |
| A late analysis made its old frame current | `seen` is the capture time. A result is shown only within the existing 1.1 s of its capture, and a frame older than one already judged is ignored. No limit was stretched | `tests/instance-followups.test.mjs`; built app: a result of 1.5 s old is not shown |
| The same over a pause and resume | A result from before a pause is dropped, however short the pause. The next analysis waits for a newly presented video frame: for up to about 30 ms after `play()` the element still holds the old picture while its clock already runs | `tests/instance-followups-browser.mjs`: pauses of 3 s and 0.12 s, six immediate resumes |
| A fifth item never got a crop beyond 2.5 s between analyses | The turn of each item is kept apart from its evidence and only orders the work. Expired names stay expired: at 4 s intervals five items show four names each time, in turn | 5 items at 2.6 and 4 s, 9 items at 4 and 60 s: everyone within one full round |
| The GPU check sorted each tensor by itself, so boxes could belong to other scores | One row order must explain boxes, scores and embeddings together, with equal shapes, finite numbers and the same side of the app's thresholds | `tests/instance-parity.test.mjs`; the old check accepted swapped boxes |

**The detector is off the GPU in this path**, also with `?backend=webgpu`. With the real models and a *software* adapter
the joint check passed on three development photos and refused one wrong box, but no real GPU was available, so agreement
on a device is not shown. `tests/instance-worker-browser.mjs` runs the real worker source with a stand-in runtime and
a simulated GPU: the detector is never opened there, and four kinds of verifier failure end on a working CPU path.

On 1,098 recorded development analyses, 500 ms apart, the recogniser gives exactly the output of `9fef61f`; only slower
cadences differ. Accuracy at those slower cadences was not measured.

What this does not solve:

* A name now disappears about 1.1 s after its *capture*. By arithmetic, names blink when one analysis takes more than
  about 0.55 s, and a device that needs more than 1.1 s shows no names in live view. Photos are not affected.
* When items cannot be matched between analyses, the turn goes round by score. If only some can be matched, a
  complete round is not guaranteed.
* The ordinary detector in `detect()` also stamps results with their completion time. It was left as it is: this
  follow-up is research-only.

**Reading the intervals.** An interval that includes zero shows no difference; it does not show equality or
non-inferiority. The round 2 line "Live mode equals judging every item in every frame" only reports that the
preregistered rule was met on synthetic clips. That rule counted an interval including zero as enough for precision,
which was too weak for the word "equals"; read it as "no difference shown". Likewise, precision against the shipped detector is undecided, not
equal.

## Reproduce

Python 3 with torch, timm, onnx, onnxruntime, numpy, pillow and scipy; `R` is this directory.
The Open Images CSV and mask files come from the official download page.

```bash
python3 $R/plan_splits.py oi coco_flickr_ids.json research/recognition plan.json && python3 $R/fetch_images.py plan.json images qualified.json && python3 $R/apply_form_labels.py qualified.json
```

```bash
python3 $R/build_models.py <D-FINE checkout> dfine_n_coco.pth <Ti_16 checkpoint>.npz weights <any photo>
```

```bash
python3 $R/extract_features.py detect weights qualified.json images train raw && node $R/build_table.mjs qualified.json raw train oi/train-imagelabels.csv tab && python3 $R/extract_features.py crops weights tab.json images train crop && python3 $R/fit_heads.py weights/heads-round1.json tab.json tab.f32 crop qualified.json
```

The same four steps for the `extra` split of round 2 (prefix `x`), then both together:

```bash
python3 $R/plan_round2.py oi coco_flickr_ids.json research/recognition plan.json plan2.json && python3 $R/fetch_images.py plan2.json images qualified2.json
```

```bash
python3 $R/extract_features.py detect weights qualified2.json images extra rawx && node $R/build_table.mjs qualified2.json rawx extra oi/train-imagelabels.csv tabx && python3 $R/extract_features.py crops weights tabx.json images extra cropx && python3 $R/fit_heads.py weights/heads.json tab.json tab.f32 crop qualified.json tabx.json tabx.f32 cropx qualified2.json
```

GPU and CPU output side by side:

```bash
EAI_CHROMIUM=<chromium> node $R/check-gpu.mjs weights <onnxruntime-web 1.22.0>/dist <photo>
```

```bash
EAI_TFJS_WASM=<tfjs-backend-wasm 4.22.0> node $R/browser-benchmark.mjs live qualified.json images test live.json
```

```bash
EAI_INSTANCE_WEIGHTS=weights node $R/browser-benchmark.mjs instance qualified.json images test instance.json
```

```bash
node $R/evaluate.mjs qualified.json test oi/test-imagelabels.csv report.json live=live.json instance=instance.json
```

```bash
python3 $R/score_overlays.py qualified.json masks.json masks test instance.json
```

`prepare_masks.py` builds `masks.json`, `calibrate_identity.py` repeats the colour rule and
`review_unmatched.py` the blinded review.

## Limits

* **Speed is the main obstacle.** On this container's CPU, one thread, one page at a time: about 350 ms
  for the detector pass plus 95 ms per crop, so about 0.7 s per live analysis; the shipped
  detector took 181 ms per photo (median). A page without cross-origin isolation, such as
  GitHub Pages, gets one thread. No physical phone was measured.
* **Download:** 38 MB of models plus 11 MB runtime.
* **Identity is not proven on real video.** Unit tests use synthetic positions; the browser test moves
  cut-outs of real photos. The colour rule keeps 97% of same items and rejects 74% of different
  items of the same product in simulated motion of 160 fit photos. So a look-alike put at the same place
  can inherit an identity about one time in four, and crossings often end identities.
* The browser test found that failure: the first version compared crop features and let a replaced
  apple keep its identity. The colour rule was calibrated on the fit split only, before the holdout.
* In that test an orange cut from a crate photo was rejected as another product; the test uses another orange photo.
* State labels and the blinded review were made by the AI assistant that also wrote this code (blind
  to predictions and to system name respectively). No person has checked them yet. Open Images labels
  contain errors, such as lemons marked as oranges.
* **No real GPU was measured**, neither for equal output nor for speed. The detector is therefore kept off the GPU.
  Where a GPU is used the runtime download is about 22 MB instead of 11 MB.
* Only four products. The earlier 52-photo holdout is private and was not rerun.
* After a model or worker failure recognition stays off until the retry button is used.

This supports further testing (phone timing, real video, an independent reviewer). It does not support a release.
