# Release checklist

What has to be true before `?instance-recognition=1` can become the live recogniser on eaimodel.nl.
Results: [README.md](README.md), round 3. Nothing here activates anything.

## Ready in code

- [x] Off by default. Ordinary sessions request no research file (`tests/instance-recognition-browser.mjs`).
- [x] Product, barcode, photo, manual choice, pause and inspector routes keep working (`npm run test:browser`).
- [x] Labels, lines and contour move with every camera frame; no result older than 1.1 s is admitted.
- [x] An item that is covered or replaced loses its label without waiting for the next analysis.
- [x] Memory of the follower is bounded, also when an analysis hangs (`tests/instance-follow.test.mjs`).
- [x] CPU/WASM path complete. A GPU is optional, for the crop network only, after an equality check.
- [x] Model files are checked against `data/instance-model-lock-3.json` at every start.

## Blocks activation

| # | What | Who | Done when |
| --- | --- | --- | --- |
| 1 | **Right to redistribute the weights.** D-FINE-N (COCO): repository under Apache-2.0. AugReg ViT-Ti/16 (ImageNet-21k): its repository is under Apache-2.0 and lists the files, but no statement on the files themselves was found. The terms of the COCO and ImageNet-21k *photos* are a separate legal question this work does not answer. The fitted heads derive from Open Images (annotations CC BY 4.0, photos CC BY 2.0) and need attribution. | owner / legal | written decision; notices added to the site |
| 2 | **Test on real phones.** Everything on motion and speed here is simulated or on a desktop processor, also the slowed one. | owner, one mid-range Android and one iPhone | `instanceStats` recorded; analysis under 1.1 s from capture in nearly all cases; no visible blinking or trailing |
| 3 | **Real video with several items** (kitchen table, bowl, hand in view). None was lawfully available here. | owner | recorded once with consent, scored with the frozen rules |
| 4 | **Threads.** The runtime uses several threads only on a cross-origin isolated page (COOP/COEP headers). Without them each analysis takes longer. | site owner | headers checked against all product routes, or single-thread speed accepted |

| 5 | **Slow devices.** The label test is not met from about 6 times slower than this processor, nor on the reviewer's machine: the picture shown is too old. | code: following and barcode search to a worker; then 2 | `tests/instance-follow-browser.mjs` met on the slowest supported phone |
| 6 | **Oranges against grapefruits.** 187 definitely wrong orange names against 191 correct in round 3, partly from doubly named fruit. | owner: is "orange" for a grapefruit acceptable? | decision, or a verified set of both |

## To activate, after 1 to 6

1. Host the three model files and the runtime next to the app; the paths are in `src/instance-worker.js`.
2. Widen the loopback guard on purpose, first as an opt-in beta next to the shipped recogniser.
3. Keep the shipped detector as the fallback when the models cannot be loaded.
4. Watch the share of analyses above 1.1 s and the number of names withdrawn within a second.
5. Going back is removing the flag: the shipped path is unchanged.
