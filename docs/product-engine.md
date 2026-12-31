# Product engine: one contract for /fruitscan and the mirror

`src/product-engine.mjs` is the only way either entrance gets names, barcodes and contours. The page keeps the camera, the
follower and the screen; the engine keeps the models, in two workers of one CPU thread each.

| Question | Answered by | Shared file |
|---|---|---|
| What is it? | detector, whole picture | `produce-worker.js`, `produce-detector.mjs` |
| Where is it now? | pixel follower in the page, every new picture | `item-follow.mjs` |
| Which pixels are its surface? | outline model on the current picture | `surface-worker.js`, `outline.mjs` |
| Which colours are visible? | those pixels, only when the outline is sure | `engine.js` `visibleSurface` |
| May a section be drawn on it? | a fit on that same outline | `ribbon.mjs` `fitMask` |

A name never makes a contour, a contour never makes a name. An outline that is not sure gives no colours and no overlay; a sure outline
whose shape does not fit gives colours and no overlay. A lower score can confirm a name that is there, at that place; it cannot make one.

**Files.** `data/produce-model-lock.json` holds checksums and origin. `python scripts/build_produce_model.py` makes the detector file from
its official source byte for byte. A build uses the models when all five files are in `public/produce-model/` and is otherwise the
shipped one: same detector, same colour rule. The folder is ignored by Git.

**Rights.** Detector: D-FINE-N, checkpoint trained on COCO 2017 only, code and weights published under Apache-2.0; the checkpoints that saw
Objects365 are not used, as their own README warns against assuming commercial use. Its backbone started from the publisher's own
classification weights, about which the repository says nothing separately. Outline model: trained here from nothing on Open Images V7
masks (CC BY 4.0) and photos (CC BY 2.0). Runtime: onnxruntime-web, MIT. Apache-2.0 and MIT ask that their notices go along with the files.

**Names it knows.** Apple, banana, orange, carrot. Nothing else gets an automatic name; a lemon, pumpkin or tomato can still be called
an orange or apple with high certainty, by this detector and by the shipped one, and no threshold cures that.
