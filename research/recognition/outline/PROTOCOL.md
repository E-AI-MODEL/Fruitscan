# Which pixels are the fruit: fixed before the test half is looked at

**Problem.** On a hand-made perfect mask the shipped banana fit still refuses 232 of 398 development bananas as "short or compound":
it measures length along a straight line, and an ordinary banana is bent. And the colour rule for banana takes hues 14 to 168
degrees, which includes skin and wood, so hand and fruit become one mask.

**New.** `outline.onnx`: 247,241 parameters, trained from nothing on Open Images outline masks (annotations CC BY 4.0, photos
CC BY 2.0). No other weights went in. `src/outline.mjs` accepts its answer from an average certainty of .88; `src/ribbon.mjs` follows the
bend of a banana, on such an outline only. Both choices were made on development photos.

**Photos.** Separate items with a hand-made mask, split by photographer. Training: photographers in neither half of the test and in none
of the photos of `mirror-hand`. Development: 68 bananas and 176 others of photographers held out of training. Test: `items-test.json`,
sha256 255f42faa72a3870106a2012d956915977c62960945eeb34dbe4052e67418f32.
Boxes are the published ones, moved by about 3.5% at random (seed 11), as a detector's are.

**Counted.** Overlap of the drawn outline with the hand-made mask: good from .7, grossly wrong below .5, both as a share of all items.
Reported for bananas and others, and apart for items against a hand, arm or face (few: Open Images has hardly any with a mask).

**Decides.** Good outlines of bananas on test, 95% interval over photographers, without more grossly wrong ones. Run once.
Model sha256 6f182c4a49f9b0d735aff7ee0921df4e28f4667cf5f2abe95d1d22b8558bcbc4.
