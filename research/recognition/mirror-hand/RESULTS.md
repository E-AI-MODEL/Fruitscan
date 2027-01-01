# Fruit in the hand: results

Rules in [PROTOCOL.md](PROTOCOL.md). Test photos and test clips were run once. Nothing was changed because of them.

## Single photos, test: 855 photos, 47 held items

| | right, held | right, all | wrong names |
|---|---|---|---|
| shipped, whole picture | 9 | 22 of 586 | 16 |
| shipped, three views in turn, as the mirror does | 17 | 41 | 28 |
| new, whole picture | 22 | 55 | 18 |

New against shipped, whole picture, 95% intervals over photographers: held +13 [5, 22], all +33 [17, 50], wrong +2 [-8, 12].
New against the three views: held +5 [-3, 13], all +14 [0, 29], wrong -10 [-23, 2]. **The gain on held items over the running mirror is not proven on
single photos.**

The rule set beforehand asked for no more wrong names than the shipped detector: 18 against 16 does not meet it by count. The labels are incomplete, so the names
counted as wrong were also judged by eye without showing the system: of the 18, 8 are right, 1 is unclear and 9 are wrong; of the 28 of the three
views, 3 are right, 8 unclear and 17 wrong. Someone who takes the rule to the letter should read this as not met.

**Held bananas got worse on test:** 4 of 9 against 7 of 9 for the three views. Held apples: 13 against 6. The numbers are small.

## Moving clips, first round (H0 as at ff54521)

H0 was changed after this round; the figures of the present H0 are in the second round below.

41 photos of held fruit and 48 without the four kinds, each moving like a hand for 6 seconds, through the built pages. Each engine was run once on them. "Now" is
the scanner of `main`; for the page of its own it had its detector in a worker, because the software graphics card here stops the published one for seconds.
Intervals of 95% over photographers.

| | mirror now | mirror H0 | new detector alone | own page now | own page H0 | new detector alone |
|---|---|---|---|---|---|---|
| right name, share of the time | 47% | 47% | 61% | 25% | 35% | 53% |
| colours measured, share of the time | 17% | **36%** | 46% | 8% | **25%** | 41% |
| section may be drawn | | | | 8% | 26% | 42% |
| held bananas (9), right name | .76 | .75 | **.57** | .50 | .59 | .49 |
| an item got another number | 11 | 6 | 4 | 15 | 1 | 1 |
| clips of other produce with a wrong name, of 24 | 4 | 5 | 2 | 5 | 5 | 2 |
| clips without produce with a name, of 24 | 0 | 0 | 0 | 0 | 0 | 0 |

H0 minus now, mirror: names 0 [-6, 5] points, colours **+18 [8, 29]**. Own page: names **+9 [3, 16]**, colours **+18 [10, 26]**, section **+18 [10, 26]**.

**What H0 does worse.** A wrong name also stays longer: in the 48 clips without the four kinds 2.9% to 5.7% of the time in the mirror and 2.6% to 4.2% on the page; with held
fruit on the page 1.3% to 2.8%. On the page the first name came after 1.75 s instead of 1.36 s.

**With the anatomy on: a development case, not independent evidence.** H0 as at ff54521. The real mirror page with the skeleton layer, two development photos, 24 s each, software graphics card:

| | banana: now | banana: H0 | apple: now | apple: H0 |
|---|---|---|---|---|
| pictures per second without / with the scanner | 6.6 / 6.3 | 6.6 / 7.3 | 7.3 / 8.3 | 8.1 / 8.7 |
| wait for a tap, p95, ms, without / with | 358 / 338 | 377 / 359 | 305 / 299 | 258 / 246 |
| longest block with the scanner, ms | 230 | 282 | 355 | 286 |
| first name, s | 2.5 | 3.4 | 11.2 | 15.9 |
| numbers given to the one item | 6 | 1 | 1 | 1 |

The anatomy itself sets the pace here; neither scanner slows it in a way that shows. Two photos are an indication, not a proof.

## Moving clips, second round: wrong names stayed too long

**Was it the tracker? On the page, mostly.** 22 development clips of other produce that the shipped detector mistakes for one of the four, wrong names in seconds in all, one or two runs:

| | mirror | page |
|---|---|---|
| today | 98, 104 | 44, 46 |
| H0 as at ff54521 | 118, 112 | 81, 77 |
| a name no longer kept by a lower score (.50 to .58) | 106, 106 | 75, 64 |
| a name held 1.25 s instead of 2.5 s through missed analyses | | 65, 62 |
| both | | 61, 62 |
| no lower score, and held only after two sightings in a row | | 49 |
| the same, with the detector asked less often | | 50 |

The last but one is the present H0: by the rule in the protocol the least wrong time with right names (28% against 26%) and colours (18% against 12%) at least as often as today. It gives up part of
what H0 had gained in right names on the page (33%).

**Check, once.** 21 test photos never used as a clip, and the 41 held ones for the second time; today and H0 in one round.

| | mirror today | mirror H0 | page today | page H0 |
|---|---|---|---|---|
| wrong names on the new clips, s in all | 70.9 | 81.7 | 41.3 | 46.3 |
| difference per clip, s | | **+.52 [.02, 1.14]** | | +.24 [-.07, .65] |
| wrong items / longest, s | 37 / 5.9 | 33 / 5.9 | 36 / 4.8 | 29 / 4.7 |
| held fruit: wrong names, s in all | 2.0 | 4.4 | 3.5 | 2.3 |
| held fruit: right name | 48.0% | 46.5% | 24.2% | 25.5% |
| held fruit: colours measured | 15.0% | **31.8%** | 8.6% | **16.0%** |
| held bananas (9), right name | .77 | .80 | .46 | .50 |
| held items with more than one number | 10 | 6 | 9 | 3 |
| first right name, median / p95, s | .35 / 2.9 | .58 / 3.3 | 1.5 / 5.4 | 1.8 / 5.3 |
| the same clip, first right name, median difference | | +26 ms | | +69 ms |

**The page meets the rule. The mirror does not:** its wrong names stay longer, by an interval that just leaves out zero. Nothing was changed after this. The +.52 s per clip was afterwards accepted for this version, as an
exception; the rule itself stands. In the mirror the
rest of the difference has no proven cause; that it now keeps the number of an item is the main change left in its tracker.

These clips were chosen because the detector is wrong on them, so the seconds say nothing about how often it is wrong in general.

## Both detectors on every picture, and a closer view of the hand

H1 against H0 as published on 31 December. The rule that joins the two and its numbers are as they were. New is the view of the hand: a square of twice the
hand as MediaPipe finds it, where it used to be at least 60% by 75% of the picture. Twice (against three times) was chosen on the 545 development photos.

**855 test photos, once.** Every view the entrance takes, still pictures (`hand_view.mjs`, `hand_view_score.mjs`). Intervals of 95% over photographers.

| | mirror, H0 | mirror, H1 | page, H0 | page, H1 |
|---|---|---|---|---|
| held items named right, of 41 | 17 | **27** (+10 [6, 19]) | 10 | **15** (+5 [1, 12]) |
| all items named right | 40 | **77** (+37 [26, 62]) | 26 | **52** (+26 [16, 45]) |
| photos with a wrong name | 27 | 31 (+4 [-1, 16]) | 15 | 15 (0 [-5, 8]) |

Fixed beforehand: more held items right, and not more photos with a wrong name. **The page meets that. The mirror does not:** 31 is more than 27.
The photos had been used before in this project; the numbers of the joining rule came from development photos of an earlier round.

**Moving clips, development only.** 37 held items, and 22 look-alikes that were chosen because the shipped detector is wrong on them, which favours H1.

| | H0 | H1 |
|---|---|---|
| mirror, held: right name / with a name at all | 45% / 22 | 53% / 28 |
| mirror, look-alikes: wrong names | 115 s | 74 s |
| page, held, one browser at a time: right name / with a name | 28% / 20 | 37% / 27 |
| page, look-alikes: wrong names | 46 s | 32 s |
| page, first right name, same clip, one browser | | +0.36 s |

**On a machine that is too busy the page gets worse.** With three browsers on four cores the right name was there 24% of the time with H0 and 18% with H1, and came
2.8 s later at the median. A slow phone may do the same. In the real mirror page with the anatomy on, two development photos: a banana was named as before; an apple
in the hand that H0 did not name in 40 s was there after 4 s. The page answered as quickly as before (median 0.17 s late, both).

## Limits

- Four kinds only. Lemon, tomato, plum, pumpkin and the like can be called orange or apple with a high score.
- The clips are real photos with made-up motion: no fingers that move, no motion blur of a real camera, no video.
- Nearly all photos with fruit had been used in an earlier round of this project.
- Desktop processor with a software graphics card. No phone was measured.
