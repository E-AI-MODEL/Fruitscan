# Plan for round 4: orange and grapefruit are two products

A plan, nothing more: no new model exists, no photo has been collected, and round 3 stays as frozen in
`43eb735`. It must become a protocol, committed with checksums, before anything runs on the new photos.

## Why

A grapefruit is not an orange. In round 3, 187 orange names were definitely wrong and 66 grapefruits were called orange.
Open Images often gives one fruit both names, so these labels can neither teach the difference nor test it.

Tried on development photos only (out of fold by author), a separate judge for just these two products, with the
detector values, crop feature and neighbours that round 3 already has:

| Among fruit the app calls orange | Told apart (AUC; .5 is guessing) |
| --- | ---: |
| annotated orange against annotated grapefruit only | .57 |
| the same, orange verified absent by people (11 fruits) | .50 |

| Say nothing when the judge doubts | Right oranges kept | Grapefruit-only errors left | Also-named-orange left |
| --- | ---: | ---: | ---: |
| never (round 3) | 523 | 88 | 173 |
| above .7 | 360 | 48 | 98 |
| above .5 | 293 | 41 | 77 |

Doubting costs nearly as many right names as wrong ones, so **it was not built in**. This needs better labels first.

## What is needed

1. **Labels people have verified.** Fruit photographed whole and bought as a known product: orange, grapefruit
   (yellow and red), mandarin, pomelo. Two people name each fruit from the photo without seeing the
   other's answer; "cannot tell" is a valid answer and stays *unknown*. An AI assistant's opinion does not count as a label.
2. **Grapefruit as its own class.** Three outcomes: orange, grapefruit, or no name. The app has no grapefruit
   page, so that outcome shows no orange anatomy.
3. **Fit and choose on development only.** The holdouts of rounds 1, 2 and 3 are used up.

## The fresh test

* New photographers *and* a new source, in no fit, development or earlier holdout; list and checksum committed first.
  Photos with targets by photographers never met before, which round 3 did not have.
* At least 300 oranges and 300 grapefruits by at least 60 photographers, plus full bowls and scenes without either.
* One run each for the shipped app, round 3 and round 4, scored by `evaluate.mjs`; counts, unknowns and photo-level intervals as before.
* Round 4 replaces round 3 only if grapefruits called orange fall with an interval that excludes zero, at least
  95% of round 3's correct oranges remain, and the other three products do not lose more than 5%.
* An interval that includes zero is reported as "not shown".
