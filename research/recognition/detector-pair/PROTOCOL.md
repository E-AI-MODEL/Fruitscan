# Two detectors, no loss: fixed before the holdout is looked at

**Why.** On an outside panel of single fruit filling the picture the new detector alone named 14 of 34 where the shipped one named 21. On new development photos here the
same: filled pictures 210 against 271 right. For small fruit near people it is the other way round (53 against 18). The panel itself was not used for any choice.

**Variants.** H0: shipped detector, with the shared outline model, contour contract and tracking. H1: both detectors on the same picture, joined by
`src/detector-pair.mjs`:
1. A shipped name from .58 stays, unless the new detector gives that name at that place less than .20.
2. A new name from .50 counts where the shipped detector has the same name at that place from .50.
3. A new name alone counts from .58 below 2% of the picture, and from .82 above it.
4. One name per place; the shipped one goes first.

**Photos.** 1,521 Open Images photos (CC BY 2.0) without people, set sha256 `ccef62f2697494d3898793e138c1b643e84aced274747eb9cf0ed0b1f2cd1027`: 841 with the four
kinds, 420 with other produce, 260 with neither. Split by photographer: 773 development, 748 holdout. No photographer of the photos on which the
first comparison was made or on which the outline model was fitted. Some were in the contour test; no detector had been run on them for this engine.
Also "filled" pictures: a cut around one or two free items (or one look-alike), so that it fills the picture. Development also had the 545 of `mirror-hand`.

**Development.** Right, whole: shipped 319, new 381, H1 355 of 800. Filled: 271, 210, 271 of 359. Near people: 18, 53, 42; held 12, 23, 20. Wrong, together: 178, 201, 174.
About 150 settings of these five numbers were compared there, so the holdout will probably be less favourable.

**Decides for H1 against H0, on the holdout, once.** All of:
- filled pictures: not more than 2% of the items fewer right, and no kind more than 3 pictures fewer with its name;
- whole pictures: more right, 95% interval over photographers above zero;
- wrong names: not more, all pictures together;
- moving clips of held fruit: not a smaller share of time with the right name than H0; first name not more than 250 ms later.
If one fails, H0 is the candidate and H1 stays an experiment. Nothing is changed after the holdout.
