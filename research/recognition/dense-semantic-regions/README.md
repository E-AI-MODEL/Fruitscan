# Dense semantic identity and complementary region proposals

**Research only; release rejected.** Two sequential, bounded experiments on genuinely new source photos. The live scanner, its models and its production branch are unchanged.

## Why this iteration

The previous crop experiment processed each proposal separately and often admitted a name for an unmatched region. The new calculation makes one current-frame feature map and pools semantic evidence only from pixels that belong to a geometric centre-vote family. The second experiment tries explicit complementary semantic regions for objects missed by that geometry.

## 1. Dense identity and object consensus

Official [Open Images V5](https://storage.googleapis.com/openimages/web/download.html) train masks and licensed photo metadata, archive prefixes 8–f and metadata range 180–240 MB (bounded, not randomly sampled). 114 photographs were deterministically preselected by label and source author group before inference. 73 qualified (54 fit, 19 untouched holdout); 41 were excluded by visual ambiguity, misleading class, composition or visible person. 828 available historical image hashes were consulted; author groups were unique across known source plans. Source classes are the original annotation IDs; whole/partial is a coarse source visual assessment only, not a freshness indicator.

The 54 new fit scenes were combined with 89 earlier official train-only scenes. No prior holdout or new test photo entered fitting. Frozen 48-channel own backbone plus direct per-pixel RGB, chromaticity and previous semantic scores: 64 features. 27,681 labelled sampled pixels, 524 mask-associated object examples and 111 whole/partial examples. A mask-supervised pixel head and pooled object head use group-weighted L2 multinomial logistic classifiers (C=.25); whole/partial head uses separately labelled single-object scenes. The inference uses no reference mask: mean, deviation, relative box shape, occupancy and pixel class consensus derive from the current proposal's centre-vote family. Cut .55, margin .15, whole .60, pixel agreement .55, mean class score .35; minimum six voting pixels, geometry .65, cap eight. These are scores, not calibrated probabilities.

| Independent 19-scene cohort (25 target instances, 24 annotated other objects) | Previous crop head | New dense head |
|---|---:|---:|
| Located target boxes (IoU ≥ .5) | 12 | 12 |
| Correctly named, admitted target | 3 | 2 |
| Wrong matched name | 2 | 1 |
| Admitted unmatched proposal (unknown label, not a verified false positive) | 16 | 10 |
| Earlier independent OI regression, 69 targets: correct admissions | 0 | 3 |
| Earlier independent OI regression: wrong matched names | 2 | 2 |
| Earlier independent OI regression: admitted unmatched proposals | 8 | 3 |

The separate reference-mask diagnostic classifies 17/25 target instances correctly by top label (apple 6/11, banana 2/2, orange 4/5, carrot 5/7); it uses a known source mask and does **not** establish automatic performance. The previous 18-scene holdout is a regression only: correct admissions remain 0, wrong matched names increase 0→2, unmatched admissions 16→10. The new head is not uniformly better.

Actual local browser WASM parity: 3 frozen frames, 24 original proposals; same decisions, maximum score error 9.1e-7. One model inference 25.5–77.1 ms; feature computation plus all eight proposal readouts 27.4–66.9 ms. This avoids eight separate model runs, but timings are software-browser measurements, not phone camera measurements. Existing crop-head timings were separate tests and are not directly paired speed comparisons.

## 2. Complementary semantic regions

A separate untouched cohort from metadata range 240–300 MB, 75 preselected photos, all test only. 56 qualified after source-only visual and deduplication review (1,056 available historical image hashes; 17 visual exclusions, one no valid mask, one retrieval failure). 99 target annotations: 25 apple, 19 banana, 24 orange, 31 carrot; 49 annotated non-target objects. No head refit or selection against these test results.

One frozen dense head, with semantic connected components: objectness ≥ .35, top class ≥ .40, margin ≥ .08, min 12 connected pixels, occupancy ≥ .22, excludes regions exceeding 80% of frame. Up to four complementary regions not already covered by vote geometry are ranked by semantic confidence × objectness × square root of pixel area, combined with original proposals under the same eight-box cap. Identity admission cuts unchanged. Separate disconnected regions are preserved; isolated hotspots are rejected. Components do not by themselves resolve touching items of the same kind.

| New 56-scene cohort | Existing vote + dense identity | Hybrid region + vote |
|---|---:|---:|
| Located targets (99) | 47 | 45 |
| Correctly named, admitted targets | 3 | 3 |
| Wrong matched name | 2 | 3 |
| Admitted unmatched proposal (unknown) | 22 | 39 |
| Earlier 25-target cohort: located | 12 | 12 |
| Earlier 25-target cohort: correct admissions | 2 | 2 |

Actual local browser WASM parity: three frozen inputs, identical proposal counts, decisions, support and class results; maximum box difference 1.44e-5 grid cells, maximum score error 2.22e-6. Model compute 28.8–93.1 ms, region decoding 71–173.8 ms. Ten unit tests pass across both modules.

## Decision and next step

One-pass dense inference is technically viable, and the extra labelled data are useful. The measured automatic recognition and region precision are not adequate; the hybrid actually reduces localisation and raises unmatched admissions. Do not release or wire either candidate into the live application. Reference masks, proposal boxes, and actual registered overlays are different evaluation levels. This test does not include physical camera tracking, final model alignment, or exact old production-model parity.

The next material change should train the *instance separation* representation directly (including genuinely whole, separately labelled objects, and complete scenes with touching objects and non-food confusers) rather than add more heuristics to the current weak centre-vote stage. Keep the 19- and 56-scene cohorts as fixed regression sets. Use a new independently reserved prospective cohort and preserve rejection of unmatched/ambiguous objects. The source photos, exact fitted parameters, scripts, output records and artifact hashes are retained privately; no trained weights or raw images are published here.
