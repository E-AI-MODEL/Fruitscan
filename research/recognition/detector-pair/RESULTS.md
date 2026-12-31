# Two detectors, no loss: results

Rules in [PROTOCOL.md](PROTOCOL.md). The holdout was run once. Intervals of 95% over photographers.

## Holdout: 748 photos and 443 filled cuts of them

| | shipped detector (H0) | new detector alone | joined (H1) | H1 minus H0 |
|---|---|---|---|---|
| filled pictures, right of 401 | 297 | **215** | 297 | 0 [-6, 6] |
| whole pictures, right of 816 | 290 | 338 | 323 | +33 [17, 50] |
| wrong names, all pictures | 140 | **174** | 144 | +4 [-12, 20] |
| kind seen, filled: apple / banana / orange / carrot | 54 / 87 / 118 / 61 | 48 / 63 / 84 / 41 | 54 / 87 / 117 / 62 | |

**The new detector alone is rejected.** It loses 82 [57, 110] of the 297 filled items. An outside panel of single fruit had shown the same.

**H1 is not the candidate.** It loses nothing on filled pictures and gains on whole ones, but the rule fixed beforehand asked for no more wrong names, and 144 is more
than 140. The interval spans zero; the rule does not. The extra wrong names are with other produce (82 against 72 in whole pictures). H1 stays an experiment.

**H0 is the candidate:** the names of the shipped detector, by its own weights and thresholds, with the new contours and tracking.
H1 was not run on the moving clips: it had already failed. H0 was, against the scanner of today: [clips](../mirror-hand/RESULTS.md).


## Limits

- Of the 816 items in whole pictures even the better one names 323. Many are small, partly covered or cut off.
- Four kinds only. Of 199 pictures with only other produce, 56 (H0) and 57 (H1) get a wrong name; where such a thing fills the picture 33 and 28 of 77.
- Some photos were in the contour test. "Filled" pictures are cuts of photos, not pictures taken from nearby.
