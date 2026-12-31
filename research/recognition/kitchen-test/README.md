# External kitchen-scene test: identity and registration

**Status: research only; no release, training or threshold tuning.** This round tests the previously frozen per-object proposals and verifier variants on a new, source-labelled kitchen capture group. It is not a new trained model or a physical-phone test.

## Source qualification

[Kitchen Fruit & Vegetable Detection](https://huggingface.co/datasets/omorros/kitchen-fruit-vegetable-detection), author `omorros`, pinned revision [`cadb8d3`](https://huggingface.co/datasets/omorros/kitchen-fruit-vegetable-detection/tree/cadb8d3cfa5d5ee46875ba9084f3eb55cee740b2), CC BY 4.0. The author describes 120 real photographs, 585 hand-labelled bounding boxes, 14 produce categories, one photographer, home, phone and day. Full annotation metadata, COCO image/category IDs and bounding boxes were checked against one another. A deterministic source-only selection was frozen before inference (15 location/difficulty cells plus 12 class/angle examples; preferential confusable scenes). 27/27 images downloaded, qualified against 257 earlier image hashes and inspected visually; none excluded. 163 source boxes include 68 target instances (19 apples, 11 bananas, 24 oranges, 14 carrots), and 95 non-target instances. The entire cohort is **one** external capture group: specimen-level independence is not established, and the same pieces may recur. Never train or tune on these images. Bananas and grapes may be annotated as bunches. Rectangles cannot support pixel-mask or internal-layer alignment claims. PackEat crosswalk remains unresolved; its official class labels are not silently joined by filename.

## Results

Geometry evaluated by one-to-one assignment at box IoU >= 0.50; wrong-class overlap >= 0.35 counted separately. Unknowns are not collapsed into negatives. The unchanged joint detector generated 209 proposals, matched 100/163 source boxes overall and localized 44/68 target boxes: apple 15/19, banana 3/11, orange 24/24, carrot 2/14. Registration is evaluated using *bounding boxes of actual registered ROI outputs*, not polygon fidelity. The unchanged browser baseline was run in Chromium at 390×844, all 27 images, zero page errors and zero external requests; the fixed verifier inference used WASM. The existing baseline's registered instances are preserved when supplementing them.

| Frozen path | Correct target boxes /68 | Wrong class overlaps | Other unmatched outputs | Apple | Banana | Orange | Carrot |
|---|---:|---:|---:|---:|---:|---:|---:|
| Browser baseline | 29 | 3 | 0 | 5 | 4 | 18 | 2 |
| + direct prior supplement | 36 | 6 | 3 | 11 | 4 | 18 | 3 |
| + old consensus | 29 | 3 | 0 | 5 | 4 | 18 | 2 |
| + verifier v2 | 41 | 9 | 0 | 14 | 4 | 21 | 2 |
| + verifier v3 | 29 | 3 | 0 | 5 | 4 | 18 | 2 |
| + verifier v4 | 29 | 3 | 0 | 5 | 4 | 18 | 2 |

V2 increases correct registrations by twelve but also increases wrong registrations by six. Four peach instances become apples, two potatoes become apples; none of the new paths addresses carrot/banana localization reliably. The baseline also makes errors (tomato/apple, lemon/orange, peach/apple). The more restrictive policies add no registered instances. None of these variants merits promotion on this cohort, and a single source group cannot satisfy the independent-group gate. The median baseline run was 699 ms in the software-rendered browser, not a physical phone latency claim. No source-image or private model weight is committed. See [receipt.json](receipt.json) for all aggregate metrics, public-source checksums and the acquisition/qualification/scoring scripts. Exact model and policy fingerprints and private execution harness are retained only in owner-restricted evidence. The original source is separately available under its stated licence; private evidence is retained in owner-controlled storage.

Next research target: improve independent instance proposal geometry on **training-only** source masks (especially slender carrots and bananas) and distinguish peach, potato, tomato and lemon confusables with separately qualified capture groups. Keep every test cohort frozen; do not select a threshold or fit a model from these test results. A real mobile motion and mask benchmark remains necessary.
