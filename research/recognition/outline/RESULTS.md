# Which pixels are the fruit: results

Rules in [PROTOCOL.md](PROTOCOL.md). 1,112 test items, run once. Intervals of 95% over photographers.

| test | shipped, good outline | new, good | difference | grossly wrong | visible colours shown |
|---|---|---|---|---|---|
| banana (465) | 4% | 51% | +46.7 [40.7, 52.8] | 3% to 5%, +1.7 [-1.3, 4.7] | 10% to 67% |
| apple, orange, carrot (647) | 45% | 70% | +25.2 [19.9, 30.6] | 6% to 1% | 64% to 89% |
| against a hand, arm or face (51) | | | +31.4 [17.6, 45.2] | equal | 37% to 75% |

**In numbers, bananas with a section on test:** good 20 to 237, grossly wrong (overlap below .5) **15 to 23** of 465. So the wrong ones increased in number, while
their share among all sections drawn fell. No threshold was changed because of this; the test has been used and cannot choose one.

**The same question through both pages.** 244 development items, the same picture, box and moment, compared before anything is drawn (`tests/contour-parity-browser.mjs`):

| | sides asked | look given | surface differs | section differs | colours differ | largest anchor shift |
|---|---|---|---|---|---|---|
| each entrance its own way | 160 / 96 | 239 / 0 | 1 | 4 | 2 | .054 of the item |
| one shared way | 160 / 160 | 239 / 239 | 0 | 1 | 0 | .006 |

Side 96 against 160 on the same items: equal quality (good 140 and 142, wrong 6 and 6), about 15 against 18 ms in all.

Of the items against a body only 16 are bananas: good outlines 0% to 31%. Half of all bananas still get no good outline; those get none or no section.
Boxes are the published ones moved by 3.5%. Overlap is with hand-made masks, not with live video.
