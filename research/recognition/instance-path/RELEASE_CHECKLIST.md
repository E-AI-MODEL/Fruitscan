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
| 1 | **Right to redistribute the weights.** Settled for D-FINE-N: its author confirmed Apache-2.0 for the COCO-only checkpoints ([issue #357](https://github.com/Peterande/D-FINE/issues/357)). **Unresolved for AugReg ViT-Ti/16**: the code is Apache-2.0, but nothing found covers the checkpoint, its ImageNet-21k lineage or our conversion. The terms of the COCO and ImageNet-21k *photos* are a separate legal question. The fitted heads derive from Open Images (annotations CC BY 4.0, photos CC BY 2.0) and need attribution. | owner / legal, or a crop network with clear terms (then refit and a fresh test) | written permission or decision; notices added to the site |
| 2 | **Test on real phones.** Everything on motion and speed here is simulated or on a desktop processor, also the slowed one. | owner, one mid-range Android and one iPhone | `instanceStats` recorded; analysis under 1.1 s from capture in nearly all cases; no visible blinking or trailing |
| 3 | **Real video with several items** (kitchen table, bowl, hand in view). None was lawfully available here. | owner | recorded once with consent, scored with the frozen rules |
| 4 | **Threads.** The runtime uses several threads only on a cross-origin isolated page (COOP/COEP headers). Without them each analysis takes longer. | site owner | headers checked against all product routes, or single-thread speed accepted |
| 5 | **Slow devices and full tables.** Better since the worker change, not solved: seven items at 4x met the limits in 1 of 3 runs, at 6x in none. The reviewer's machine failed before and was not measured again. | reviewer: repeat on `37a8311`; then 2 | `tests/instance-follow-browser.mjs`, also with `EAI_ITEMS=7`, met on the slowest supported phone |
| 6 | **A grapefruit must not be called an orange.** Round 3: 187 definitely wrong orange names against 191 correct. The present labels cannot teach the difference. | owner: verified photos; then code | [PLAN-4.md](PLAN-4.md) carried out, with its fresh test |

## To activate, after 1 to 6

1. Host the three model files and the runtime next to the app; the paths are in `src/instance-worker.js`.
2. Widen the loopback guard on purpose, first as an opt-in beta next to the shipped recogniser.
3. Keep the shipped detector as the fallback when the models cannot be loaded.
4. Watch the share of analyses above 1.1 s and the number of names withdrawn within a second.
5. Going back is removing the flag: the shipped path is unchanged.
