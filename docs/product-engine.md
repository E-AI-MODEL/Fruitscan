# Product engine: one contract for /fruitscan and the mirror

`src/product-engine.mjs` is the only way either entrance gets names, barcodes and contours. The page keeps the camera, the
follower and the screen; the engine keeps the models, in workers of one CPU thread each.

| Question | Answered by | Shared file |
|---|---|---|
| What is it? | shipped detector; in H1 joined with a second one | `mirror-detector-worker.js`, `produce-worker.js`, `detector-pair.mjs` |
| Where is it now? | pixel follower in the page, every new picture | `item-follow.mjs` |
| Which pixels are its surface? | outline model on the current picture | `surface-worker.js`, `outline.mjs` |
| Which colours are visible? | those pixels, only when the outline is sure | `engine.js` `visibleSurface` |
| May a section be drawn on it? | a fit on that same outline | `ribbon.mjs` `fitMask` |

A name never makes a contour, a contour never makes a name. An outline that is not sure gives no colours and no overlay; a sure outline
whose shape does not fit gives colours and no overlay. A name needs the full score every time.
When an analysis misses an item, the page keeps a name only if the detector had given it twice in a row; the number stays either way.

**One way to ask.** Sharing the calculation does not by itself give the same answer. Both entrances therefore also share how an item is put to it:
`contourView` (rectangle, side, key), `contourJob` (time, the look of the item, the contour before it) and `steadyContour` (a jump gets no section). The side
is one number, `CONTOUR_SIDE`. `tests/contour-parity-browser.mjs` gives both pages the same picture and box and compares what the worker
answers before anything is drawn; measurements are in [RESULTS](../research/recognition/outline/RESULTS.md).

**Three engines.**

| Engine | Names | Contours | Files in `public/produce-model/` | Made with |
|---|---|---|---|---|
| `shipped` | shipped detector | colour rule | none | `npm run build` |
| `contour` (H0) | shipped detector, its weights and thresholds, on a processor thread | outline model | outline.onnx and three of the runtime | `npm run build:contour` |
| `combined` (H1) | shipped detector and a second one, joined | outline model | those and produce.onnx | `npm run build:combined` |

`data/produce-model-lock.json` holds size, SHA-256 and origin of each file. `scripts/product-model.mjs` decides on bytes: exactly the files of one engine, or the
build stops. A missing, changed, cut off, longer or unknown file is never a silent return to another engine, and `build:contour` and `build:combined` stop at any
engine but their own.

**Which one to release.** H1, in both entrances and on every picture: the owner's decision of 31 December 2026. In the earlier test it named more fruit in full scenes, with
144 wrong names against 140, just over the rule of that test: [RESULTS](../research/recognition/detector-pair/RESULTS.md). The view of the hand was made closer at the same time:
[RESULTS](../research/recognition/mirror-hand/RESULTS.md). Alone, the second detector loses fruit that fills the picture, so the shipped one always goes along.

**The second detector is a gain, never a condition.** While its file is still coming in, when it cannot be opened, or when its answer to a moving picture takes more than `LATE`,
the shipped detector answers alone by its own threshold. A photo waits for both.

Every build prints which engine it carries and writes it, with the hashes, to `product-engine.json`; H0 and H1 also get
`product-engine-licenses.txt` and `product-engine-attribution.csv`, the makers of the photos the outline model was trained on. A release of H0 or H1 is made with its own command, never with `build`. The folder is ignored by Git.
Both commands fill it: the models come from `models/` in this repository, the runtime from its npm package (`scripts/fetch_product_model.py`).
In the browser the files are checked against the same hashes before use. `python scripts/build_produce_model.py` makes the detector file from its
official source byte for byte; `outline.onnx` is this project's own training result.

**Rights.** Shipped detector: unchanged, as in the published scanner. Second detector (H1): D-FINE-N, checkpoint trained on COCO 2017 only, code and weights published under Apache-2.0; the checkpoints that saw
Objects365 are not used, as their own README warns against assuming commercial use. Its backbone started from the publisher's own
classification weights, about which the repository says nothing separately. Outline model: trained here from nothing on Open Images V7
masks (CC BY 4.0) and photos (CC BY 2.0). Runtime: onnxruntime-web, MIT. Apache-2.0 and MIT ask that their notices go along with the files.

**What it can name: four kinds.** Apple, banana, orange, carrot. That is the whole automatic scope, of every engine here.
Everything else in the product (pear, pumpkin, tomato, lemon and so on) is chosen by hand or read from a barcode.

What is not one of the four should get no name, but often does: a lemon, tomato, plum, pumpkin or grapefruit can be called orange or apple with
high certainty. No threshold cures that, because the scores of such mistakes are as high as those of real ones. It takes a model that was taught
those kinds, on photos with clear rights. Until then the screen should not suggest that a name is certain or that all produce is known.

**Unchanged.** Choosing by hand, barcode and product pane, CT, molecules, the live labels and the layer bar go through the same code as before.

**When a part fails.** No contour in time: names go on without colours and section, and the next question gets a new worker; after three misses in a row no more
are asked. In neither entrance does the colour rule step in for what the outline model knows. No detector: the scan reports `failed`, the anatomy goes on.
