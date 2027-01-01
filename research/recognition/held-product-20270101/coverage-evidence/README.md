# Coverage-aware name evidence (development, not a release)

This candidate continues the adaptive contender from the preceding experiment. A detection crop outside a tracked object's box must not be interpreted as a missed observation. The first timely detection still displays its name; an explicitly covered miss retains it for at most one missed turn only after two observations, and never refreshes its age. A strong incompatible class at the same place is a reason for withholding, not an identification of that other class. No persistent name is inferred from hand movement. If measured camera cadence is congested, the mirror uses the previous inexpensive visible-colour measurement instead of starting another trained contour inference. The standalone observer's naming/admission is unchanged.

## Paired development replay

Nine already inspected source photos; 18 browser runs, same image movement and hand-box oracle as the preceding report. These are development results, not independent validation or physical phone measurements.

| Metric | Adaptive | Coverage-aware candidate |
|---|---:|---:|
| Mean correct label time, 5 held-product photos | 71.8% | 73.7% |
| Mean label time with wrong name, all 9 | 25.7% | 19.1% |
| Mean wrong name time, 4 non-target photos | 54.6% | 42.9% |
| Photos with any wrong name | 4 | 3 |
| Mean condition coverage | 32.4% | 33.2% |

The pear still produces a long wrong apple label. The previous confirmed live baseline achieved 75.95% correct label time in a separate replay of these selected cases; results are not sufficient for release. No weights or shipped model were changed. See the exact repeat-level receipt and the 13 tests. A full host replay is the next required measurement; no production action.

## Further identity evidence

FruitSeg30 source [publisher DOI](https://doi.org/10.17632/vkht8pfsp3.3) and [pinned AgML mirror](https://huggingface.co/datasets/Project-AgML/fruitseg30_segmentation/tree/df9686aa504b6509ccc8365c4ffe8f4f9eb01668), CC BY 4.0, is the existing lab-photo source. Its 1,969 images have publisher masks, not independent field validation. The exact parquet SHA-256 is `90bd3326fc461e6d892a70c66e85e2dcb51be64daf1505b5cdb3c10a14b5e211`. Crop descriptor and fit scripts are a separate research experiment, not integrated in either runtime. They preserve the prior source holdout (grouped by near-image hashes), use validation for hypothetical veto selection, and report false vetoes against known labels. No raw photos or learned parameters are distributed. Source coverage lacks carrot and some important lookalike species; a lab-crop result cannot establish an in-field open-set benefit.

The fitted standalone descriptor (125 features; multinomial regularized linear model; no upstream learned weights) used 4,047 training crop variants, 248 validation crops and 320 source-held-out crops across 25 grouped labels. This grouped laboratory holdout repeats a previously used source split. Classification accuracy was 91.6% there. Hypothetical vetos of incorrect Apple/Banana/Orange proposals on these source object crops were 272/302, 275/299 and 278/306; true-label false vetos were 0/18, 0/21 and 1/14 respectively. These are not actual detector-prediction outcomes. Orange false veto fails a no-regression criterion; it must not be enabled without further work. No carrot head was fitted. Exact parameter artifact remains local and is not included in the repository or release.

**Follow-up:** [Actual camera-crop transfer and full-host stress](TRANSFER_REPORT.md) failed the release gate. The source-trained veto is not part of the product runtime.
