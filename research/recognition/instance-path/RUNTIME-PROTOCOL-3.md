# Protocol 3: less work per camera picture (runtime, speed only)

Addition to protocols 1 and 2, which stay as they are with their receipts. Written after development and committed
before the series was run. Reason: on the reviewer's machine (Chromium 158) the unchanged follow test on `a9458ab`
met the limits with one item at 1x and 4x and with seven items at 1x, and missed them with seven items at 4x (place
283 ms old, longest frame 490 ms) and 6x (shown 44% of the samples, place 932 ms, longest frame 979 ms).

## What changed

- Following compares a patch in one pass instead of three, and does not try the way back it just came from. Same
  places to the last bit.
- The overlay is drawn again for a new camera picture, a new contour, section or layout, and not in between.
- Label texts are written only when they differ. Canvases of the camera picture are opaque. Same pixels.
- Reference pictures are read before the first name instead of in the first frames after it.

Tried and dropped: placing all contours of one answer in one frame. More frames a second, but longer longest frames.

## Frozen

- The source of the commit that adds this file, against `b013946`.
- `tests/instance-follow-browser.mjs` and all its limits, byte for byte. Limits on showing: 1.1 s and 2.5 s.

## Development

Seven items at 4x with 0.7 core for the whole browser (which gives about the reviewer's outcome here) and at 6x with
all cores. Those outcomes chose the changes and prove nothing.

## Series

`measure-mobile.mjs`, first visit, builds alternating, 5 repeats, 60 runs, nothing else running:

| Page slowed | Processor | Items | Used in development |
|---|---|---|---|
| 4x | all | 7 | no |
| 6x | all | 7 | yes |
| 4x | 0.7 core | 7 | yes |
| 4x | 0.7 core | 5 | no |
| 1x 4x | all | 1 | no |

Every run is kept in `receipt-runtime-3.json`, failures included; none is repeated or left out.

1. All runs met with all cores at 1x and 4x.
2. With 0.7 core, and at 6x: median place age and median longest frame both lower than `b013946`.
3. Meeting the limits with 0.7 core is reported, not claimed.

One desktop processor, a simulated camera and a stand-in recogniser. It is not a phone and not the reviewer's machine.
