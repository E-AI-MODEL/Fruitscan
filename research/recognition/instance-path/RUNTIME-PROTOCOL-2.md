# Protocol 2: one pass per camera picture (runtime, speed only)

Addition to `RUNTIME-PROTOCOL.md`, which stays as it is, like its rows in `receipt-runtime.json`. Written after
development and committed before the series below was run. Reason: an independent run of the unchanged follow
test on another machine missed the limits in 5 of 5 runs, also with one item and an unslowed page. Limiting the
whole browser to about a quarter of a core gives the same picture here, so that is now measured as well.

## What changed

- A camera picture is copied and followed once. The clock of the video runs on between two pictures, so at 60
  refreshes a second every picture of a 30-a-second camera was handled twice.
- Contours are measured again less often when frames take long; the next analysis starts earlier when answers are slow.
- The anchor of a section cut off by the screen edge is looked up in the shape that was already measured.
- An analysis that arrives too late no longer takes away a name that was given in time. It does not renew it either:
  the name stays as old as its last timely picture. A name that was never given in time is not shown.

## Frozen

- The source of the commit that adds this file, against build `7a4db55`.
- `tests/instance-follow-browser.mjs` and all its limits, byte for byte the same as at `7a4db55`
  (sha256 in the receipt). Limits on showing stay 1.1 s for admission and 2.5 s for a held name.

## Development

One and seven items, 1x with 0.25 and 0.35 core, 1x with all cores. Those outcomes chose the changes and prove nothing.

## Series

`measure-mobile.mjs`, first visit, the two builds alternating, 5 repeats, nothing else running:

| Series | Page slowed | Processor | Items | Used in development |
|---|---|---|---|---|
| full | 1x 4x 6x | all | 1, 7 | partly (1x) |
| limited | 1x | 0.5, 0.35, 0.25 core | 1 | partly |
| limited | 1x | 0.5, 0.35 core | 7 | no (0.5 core is known of older builds) |
| unseen | 1x 4x 6x | all | 3 | no |
| unseen | 1x | 0.3 core | 3 | no |

Every run is kept in `receipt-runtime-2.json`, failures included; none is repeated or left out.

1. "Fast enough on this machine": every run met at 1x and 4x with all cores.
2. "Better on a limited processor": per setting, the median age of the shown place and the median time shown are
   both not worse than `7a4db55`, and better in most settings.
3. Meeting the limits at half a core or less is not expected and not claimed.

One desktop processor, a simulated camera and a stand-in recogniser. It is not a phone.
