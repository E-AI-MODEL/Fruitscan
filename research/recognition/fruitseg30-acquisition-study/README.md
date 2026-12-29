# FruitSeg30 acquisition-family recognition study

Research only, not a release. The prior 10/16 recognition result is inadequate; the goal is correct per-product identification and spatial registration in normal moving, crowded phone views, not simply higher crop scores.

## New real source and conservative split

FruitSeg30 (Shamrat et al., 2024, [original dataset V3](https://data.mendeley.com/datasets/vkht8pfsp3/3), DOI 10.17632/vkht8pfsp3.3, CC BY 4.0; [paper](https://doi.org/10.1016/j.dib.2024.110821)) was obtained as the pinned 84,142,287-byte [AgML mirror](https://huggingface.co/datasets/Project-AgML/fruitseg30_segmentation/tree/df9686aa504b6509ccc8365c4ffe8f4f9eb01668). Its 1,969 rows contain binary foreground masks, not complete multiple-instance annotations. The initial geometric screen retained 1,917; 52 Guava image/mask mismatches were excluded. There were 266 within-source perceptual near-duplicate pairs (1,828 connected groups), and no exact or pHash-distance <=4 cross-source suspect against the prior 491 checked files. Perceptual distance alone is insufficient: numbered acquisition series visibly show repeated views of fruit, particularly avocado.

**Before fitting**, group all photographs of each cultivar/acquisition family together, group all named mango varieties conservatively together, unite cross-class near-duplicate groups, and inspect 292 selected image/mask overlays. Exclude three visually ambiguous/cropped examples; reject unresolved mapping of source Orange (mandarin-like appearance), Malta and White Pear to existing internal reference categories. 213 selected training rows in nine acquisition families (25 apple, 30 avocado, 34 banana, 124 non-target) and 76 validation rows in three distinct acquisition families (32 Gala, 24 pomegranate, 20 carambola) were locked by hash. These are **not** 289 physically independent specimens. There is no newly qualified source holdout for banana or avocado within this source. Negative means outside the current nine target classes, not an assertion that the object is not a fruit.

## Result

Append the 213 new actual crops to 771 earlier training-only original crops and 604 valid matched actual proposal crops. Fit own grouped logistic heads over checksum-verified singleton visual features and observed 39-component contour geometry. No diagnostic, fresh phone, PEAR holdout or new-source validation image enters fit/gate selection. Select only on grouped, matched old training proposal out-of-fold predictions. The prior actual aligned head was CLIP+MobileNet+geometry; the selected new head uses only CLIP+geometry, a 0.75 score gate and 0.05 margin. OOF actual proposal recall increases from 58.4% to 62.6% with 97.9% precision and 2/90 marked negative accepts. The fold assignment changes with the source groups, so this is not a same-fold paired improvement; only the held-out paired comparisons below support a direct difference. This is training-domain grouped performance, not live performance. New-source grouped OOF has 47 correct/89 supported and 9/124 negative accepts, indicating acquisition-domain transfer remains uncertain.

| Input and scope | Previous head | New candidate |
|---|---:|---:|
| New frozen Gala group, source-mask crop | 20/32 correct | 29/32 correct |
| New frozen Gala group, actual full-frame D-FINE-480 proposals | 20/32 correct and registered | 30/32 correct and registered |
| New pomegranate and carambola groups, actual proposals | 3/44 wrong matched | 0/44 wrong matched |
| Original 16 PEAR previously inspected photos, prior actual proposals | 10/16 correct; 8 registered | 10/16 correct; 8 registered |
| Previous phone diagnostic, 64 supported marks, full480+votes | 11 correct; 8 registered | 10 correct; 7 registered |
| Newer phone diagnostic, 125 supported marks, full480+votes | 47 correct; 37 registered | 51 correct; 39 registered |
| Open Images diagnostic, 63 supported masks, full480+votes | 30 correct; 28 registered | 32 correct; 31 registered |

Actual new-source detector positioning covered all 76 annotated objects, on 76 isolated fruit frames; 113 unique proposal crops. The 30 matched correct Gala crops have mean visible mask IoU 0.9705 against the author-provided masks, versus 0.9714 for 20 previous matches. Two additional unmatched predictions stay unknown; neither is counted as false or correct. New-source actual results are promising but three complete acquisition groups are not a population test.

The newer crowded phone diagnostic still has 2 marked non-target tomatoes admitted (previously zero), 32 unmatched accepts (previously 27), and only **1/23 banana registrations**. In the older crowd set the candidate regresses, and the original 16 PEAR remains 10/16. The strong Gala result does not solve general recognition or tracking. **Reject for publication.** No attempt to change gates after examining holdouts.

Measured component compute on the same recorded newer crowded phone proposals decreases from roughly 5.05 to 4.29 s median by omitting the MobileNet feature step, still too slow for continual identity inference. New isolated source component sum is 848→801 ms median. These are measured detector/ROI/features/registration components on cloud CPU, not end-to-end video timing or physical iPhone evidence. Retain the existing current-frame Anatomy-derived point tracking and coordinate guards; recognition is a distinct bottleneck. Six source audit tests and 22 existing motion/ROI regressions pass; 26 numerical JS head vectors agree with Python within 2e-15 without mobile features. The code only changes the research experiment.

## Additional sources screened

See `source-screen.json`. DeepFruits sample COCO JSON/CSV are whole-image combinations, not actual per-item masks. SmartHarvest and FruitDet have unresolved image provenance, repeated/augmented views or materially incomplete tree coverage. AmodalAppleSize_RGB-D is a genuine CC BY 4.0 orchard modal/amodal source with author README verified, but the annotated Fuji archive is 13.82 GB and no bounded raw subset has yet been obtained; orchard data do not establish grocery scenes. Official COCO annotation archive HEAD returned 503; per-image original rights remain necessary. None of these entered training. Noncommercial corpora not used.

The remaining limitation is genuinely varied, rights-qualified multiple-instance imagery with actual per-item boundaries plus independently grouped test views. Do not select new training runs merely by repeatedly changing thresholds against these same diagnostics. No main/website/Anatomiespiegel code, source photos, or model weights are included or published.
