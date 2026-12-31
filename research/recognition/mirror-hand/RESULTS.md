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

## Moving clips through the real programs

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

**With the anatomy on.** The real mirror page with the skeleton layer, two development photos, 24 s each, software graphics card:

| | banana: now | banana: H0 | apple: now | apple: H0 |
|---|---|---|---|---|
| pictures per second without / with the scanner | 6.6 / 6.3 | 6.6 / 7.3 | 7.3 / 8.3 | 8.1 / 8.7 |
| wait for a tap, p95, ms, without / with | 358 / 338 | 377 / 359 | 305 / 299 | 258 / 246 |
| longest block with the scanner, ms | 230 | 282 | 355 | 286 |
| first name, s | 2.5 | 3.4 | 11.2 | 15.9 |
| numbers given to the one item | 6 | 1 | 1 | 1 |

The anatomy itself sets the pace here; neither scanner slows it in a way that shows. Two photos are an indication, not a proof.

## Limits

- Four kinds only. Lemon, tomato, plum, pumpkin and the like can be called orange or apple with a high score.
- The clips are real photos with made-up motion: no fingers that move, no motion blur of a real camera, no video.
- Nearly all photos with fruit had been used in an earlier round of this project.
- Desktop processor with a software graphics card. No phone was measured.
