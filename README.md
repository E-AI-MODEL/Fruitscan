# EAI 3Dscan

Explore the structure and composition of everyday products through a camera. Align a scientific reference with the visible object, switch between layers, and follow a property from its source to its molecular structure.

**[Open EAI 3Dscan](https://www.eaimodel.nl/fruitscan/)** · [Source register](data/source-register.json) · [Recognition research](research/recognition/README.md)

![Desktop development preview: EAI 3Dscan with an apple, optical section and molecular structure](docs/images/desktop-cover.png)

*Development preview, 28 December 2026. The repository retains its original name, Fruitscan.*

<!-- LIM-SIGNAL:START -->

## Changes since baseline · LIM

**3/9 comparable fields changed** · 9/9 fields comparable · 13 measured Git revisions.

**What changed?**

- **Runtime dependencies:** Added `@tensorflow/tfjs-backend-wasm` (4.22.0), `@zxing/browser` (0.1.5), `three` (0.180.0).
- **Reference scope:** Added `avocado`, `barcoded products`, `lemon`, `pear`.
- **Validation jobs:** Added `product-engine`.

![Measured changes and comparable-field counts](docs/lim-signal.svg)

### Goal alignment (pilot criteria)

**2/4 required criteria met** · 2 unknown · 0 unmet.

- **Met:** Keep the three original reference products represented.
- **Met:** Product engine validation is declared in the repository.
- **Not yet evidenced:** Concurrent anatomy and product recognition regression test passes.
- **Not yet evidenced:** Standalone recognition regression test passes.

The two live recognition criteria require actual run evidence, not manifest declarations.

[Measurement evidence](docs/lim-signal-summary.json) · [LIM 0.3.1 preview](https://github.com/E-AI-MODEL/lim/commit/f5270381852199be1d6fbca3422880d70ce35f5b)

Checked commit `f5c1b5701b01`; latest measured revision `e4dd41840d20`, baseline `5bf2027c33d1`. Historical revisions, not elapsed-time samples or scanner accuracy.

<!-- LIM-SIGNAL:END -->

## 1. What the application does

Use the rear camera, upload a photograph, or open the example. The detector proposes a name and outlines the observed surface. Visible colour and reference amounts appear immediately. Tap a fruit or its marker to open a reference in one step. Use Wijzig if the proposed species needs correction. An outline alone cannot establish identity. The built-in banana example already has a known species. Packaged products can be identified by barcode and linked to their actual product records. One compact rail brings together the source, layers, display controls and pause function. Camera and reference opacity are independently adjustable.

| Layer | Information |
| --- | --- |
| Structure | Coloured reference structures, labels, leader lines and available internal or external models. |
| Composition | Nutrients, ingredients and other properties from the selected source record, with source quantities and units. |
| Molecules | Rotatable 3D atomic structures and bonds, with names and explanatory information. |
| Colour | Visible colour distribution wherever a reliable surface is available, including red apples, citrus and vegetables. Banana peel colour is shown separately. The indicator is a visual observation, not a validated freshness or shelf-life measurement. |

The visualisation combines **observed image geometry**, **scientific reference material** and **published product facts**. Those three kinds of information remain distinct. A phone camera does not measure internal tissue, molecular composition or hidden spoilage.

<p align="center">
  <img src="docs/images/mobile-cover.png" alt="Mobile start-page development preview with fruit, vegetables and product barcode" width="270">
  <img src="docs/images/layer-rail.png" alt="Interim mobile layer rail over a registered banana reference" width="250">
  <img src="docs/images/display-rail.png" alt="Interim mobile camera and X-ray opacity controls" width="250">
</p>

*Original development illustrations shared during the project, shown here as interim examples rather than current-device certification. The Dutch interface labels are preserved.*

## Integration of the recognition research

PR #11 has been merged into PR #10. The integration retains the current COCO-SSD detector and its camera, photo and product scan ownership checks. Shared improvements include decoding barcodes in a worker (with native and local fallback), computing the visible cross-section anchor without redoing the complete distance map, and rendering reference colours with fewer allocations.

The adaptive and per-instance recognition paths remain local research options. No new weights, source photos or remote inference services are included in the public build. The new recogniser requires the separate model files, a release decision and the [remaining validation](research/recognition/instance-path/RELEASE_CHECKLIST.md); it does not replace the ordinary scanner merely because its source is integrated.

## Product engine

One engine gives names and contours to this page and to the mirror's product view: [docs/product-engine.md](docs/product-engine.md). It names the same four kinds as before: apple, banana, orange and carrot. Other produce can still be called one of those four by mistake. The candidate, H0, keeps the shipped detector and adds an outline model and tracking (`npm run build:contour`). That command brings in every file it needs. An ordinary build is the shipped scanner; a build with an incomplete or altered set stops.

## 2. Current coverage

| Object | Automatic identity path in main | Available reference |
| --- | --- | --- |
| Apple | COCO-SSD | 19 photographed cuts of one Kanzi apple; measured exterior mesh |
| Banana | COCO-SSD | Botanical cross-section and longitudinal schematic; measured exterior mesh |
| Orange | COCO-SSD | Measured CT reference volume; mesh fallback |
| Avocado | Manual selection | Measured CT reference volume and exterior mesh |
| Pear, lemon | Manual selection | Cut-half mesh references and measured exterior meshes |
| Carrot | COCO-SSD candidate class | Measured exterior mesh and composition record |
| Pumpkin, long pepper | Manual selection | Measured exterior meshes and composition records |
| Packaged goods | Locally decoded EAN/UPC/GTIN | Exact source record if available; no fabricated internal model |

The shipped detector accepts four produce classes in [identity-tracking.mjs](src/identity-tracking.mjs). Acceptance in code is not a class-level accuracy certification. The broader recognisers under research are not part of the production runtime. On a photo, selecting a name updates just that object. Tapping a live proposal pauses that view for inspection. Closing the sheet resumes a camera that was running. A deliberate pause is preserved. The separate localhost research path retains raw overlays for benchmark comparisons.

The reference bank contains **nine produce categories, 17 molecular conformers (363 atoms, 356 bonds), ten USDA food records and 912 retained nutrient values**. It also retains the original Fruits-360 metadata subset. The banana ripe/slightly ripe and overripe USDA entries are distinct reference samples, not observations of the same fruit over time.

## 3. Architecture

```mermaid
flowchart TD
    CAM["Camera / photo"] --> DET["Identity proposal"]
    CAM --> BAR["Local barcode decoder"]
    DET --> G["Visible mask and instance registration"]
    G --> TR["Current-frame landmarks and temporal tracking"]
    TR --> O["Reference overlay and anchored labels"]
    K["Pinned scientific reference bank"] --> O
    G --> V["Visible peel observations"]
    BAR --> Q["Exact GTIN lookup"]
    Q --> P["Product facts and available compound links"]
    P --> O
```

The EAI implementation connects these paths, rather than wrapping a general-purpose recognition model. Reference files are loaded locally; no runtime language model is required. Produce recognition and the reference bank operate locally once the application assets have loaded. Product mode sends the barcode, not the image, to Open Food Facts.

| Component | Source |
| --- | --- |
| Camera lifecycle, independent render and detection loops, rail and labels | [src/app.js](src/app.js), [src/overlay-labels.js](src/overlay-labels.js) |
| Identity association, shared crop, connected surface and colour measurements | [src/engine.js](src/engine.js) |
| Orientation points, temporal filtering and reference deformation | [src/registration.js](src/registration.js) |
| Botanical reference drawing and source-backed sections | [src/xray.js](src/xray.js), [src/references.js](src/references.js) |
| Barcode decoding, exact lookup and compound mapping | [src/products.js](src/products.js) |
| Reproducible reference data | [data/](data/), [scripts/build_data.py](scripts/build_data.py) |

## 4. Spatial registration and continuous tracking

### How the fruit tracker works

The same camera-to-screen projection is used for the camera image, reference section, labels and leader lines. A semantic detector establishes a candidate identity; a connected visible surface provides the geometry. The reference is fitted to that surface instead of being placed at the centre of an independently scaled bounding box.

- **Banana:** a longitudinal centreline, left and right contour landmarks and local widths form a deformable ribbon. Short, merged, clipped or incoherent silhouettes are rejected. The fit follows the current visible shape rather than applying a single global rotation.
- **Other produce:** 48 radial contour points and 48 interior ring points share a centre; a smooth inverse radial warp fits an available reference to the contour. A circular silhouette cannot determine genuine 3D rotation.
- **Products:** a decoded barcode supplies a moving identity anchor. Reading the same code updates its position without another lookup; losing the anchor removes spatial labels.
- **Temporal updates:** the local geometry refresh is scheduled at intervals of at least 120 ms for up to three recent tracks, separately from semantic detection. Overlay drawing is scheduled at intervals of at least 32 ms. These are scheduling targets, not measured frame rates. Velocity-adaptive filtering is accepted only when landmarks remain in the current surface. Stale tracks and implausible identity jumps are withheld.

<p align="center">
  <img src="docs/images/banana-motion-preview.png" alt="Interim banana overlay following the visible curved contour in a synthetic motion test" width="285">
  <img src="docs/images/apple-reference-overlay.png" alt="Interim registered cyan optical apple cross-section with leader labels" width="285">
</p>

*The banana preview is from a simulated moving camera clip derived from a BananaID photograph. The apple preview uses a photographed reference cut, with an X-ray-like colour palette. Neither is a measurement of the interior of the observed object.*

### Lessons from Anatomiespiegel

The arm registration is the original source for the velocity-adaptive frame-filtering pattern. It is not the sole reference or an established best solution for every object. The three systems solve different observation problems.

The following links pin the inspected Anatomiespiegel revision, `eadf0f0a75eb10cc1f16f0d915b3c038c4600f5a`.

| Anatomiespiegel reference | Applicable design | Role in 3Dscan |
| --- | --- | --- |
| [arm-registration.mjs](https://github.com/E-AI-MODEL/website/blob/eadf0f0a75eb10cc1f16f0d915b3c038c4600f5a/content/anatomie/labs/anatomiespiegel/arm-registration.mjs) | `coverTransform`, `projectPoint`, `filterArmFrame`: coherent coordinates and velocity-adaptive temporal filtering. | Already adapted in the fruit projection and filtering. The human joint/world-landmark solver itself is not used. |
| [head-registration.mjs](https://github.com/E-AI-MODEL/website/blob/eadf0f0a75eb10cc1f16f0d915b3c038c4600f5a/content/anatomie/labs/anatomiespiegel/head-registration.mjs) | Stable reference anchors, local deformation, residual-based face/pose association and separate inference scheduling. | A stronger design reference for precise, local reference-model alignment and evidence-aware association; not a direct fruit implementation. |
| [hand-validation.mjs](https://github.com/E-AI-MODEL/website/blob/eadf0f0a75eb10cc1f16f0d915b3c038c4600f5a/content/anatomie/labs/anatomiespiegel/hand-validation.mjs) | Geometry validation, repeated observations and one-to-one hand/wrist assignment; rejects ambiguity. | Relevant to distinguishing adjacent fruits and stable instance identities in crowded scenes. The specific hand gates have not been ported. |
| [body.mjs](https://github.com/E-AI-MODEL/website/blob/eadf0f0a75eb10cc1f16f0d915b3c038c4600f5a/content/anatomie/labs/anatomiespiegel/body.mjs) and [arm-deformation.mjs](https://github.com/E-AI-MODEL/website/blob/eadf0f0a75eb10cc1f16f0d915b3c038c4600f5a/content/anatomie/labs/anatomiespiegel/arm-deformation.mjs) | Articulated parts share anchors and use local deformation. | A useful reference for continuous grouped geometry; human skeletal constraints must not be copied to produce. |
| [mirror-view.mjs](https://github.com/E-AI-MODEL/website/blob/eadf0f0a75eb10cc1f16f0d915b3c038c4600f5a/content/anatomie/labs/anatomiespiegel/mirror-view.mjs) and [mirror-ui.mjs](https://github.com/E-AI-MODEL/website/blob/eadf0f0a75eb10cc1f16f0d915b3c038c4600f5a/content/anatomie/labs/anatomiespiegel/mirror-ui.mjs) | Cover projection, reveal controls and shared visual state. | Adapted as the camera/reference display and compact rail concept. |

**Technical direction:** retain the arm's fast adaptive filtering; combine the head's locally constrained reference alignment with the hand's identity validation as design references. The fruit-specific geometry must be learned or measured from actual produce contours. More points do not resolve a wrong object identity. These mechanisms have not been ranked by a comparative fruit benchmark.

The Anatomiespiegel remains a separate application. Changes here do not modify it.

## 5. Scientific reference data

![Measured CT source volumes for avocado and orange, shown in three reference directions](docs/images/ct-reference-views.png)

*Interim CT illustration generated from the NTNU reference volumes. These are actual reference slices, distinct from optical colour rendering and schematic botanical geometry.*

| Source | Current use | Provenance |
| --- | --- | --- |
| [PubChem](https://pubchem.ncbi.nlm.nih.gov/docs/pug-rest) (NIH) | Computed 3D conformers, atom and bond records | [Acquisition manifest](data/acquisition.json) |
| [USDA FoodData Central](https://fdc.nal.usda.gov/data-documentation/) | Food composition per 100 g edible portion, original units and missing values retained | [Knowledge bank](data/fruit-knowledge.json) |
| [USDA Agriculture Handbook 66](https://www.ars.usda.gov/ARSUserFiles/oc/np/commercialstorage/commercialstorage.pdf#page=148) | Reference compounds and storage information | [Source register](data/source-register.json) |
| [Fruits-360](https://github.com/fruits-360/fruits-360-meta) | Metadata and actual test photographs, CC BY-SA 4.0 | [Photo manifest](public/fixtures/manifest.json), [isolated fixtures](tests/fixtures/isolated-fruits/manifest.json) |
| [NTNU Dual energy CT](https://doi.org/10.5281/zenodo.1253035) | Orange and avocado 72³ bounded reference crops from a pinned 267-slice DICOM series, resliced in the browser; CC BY 4.0 | [CT manifest](data/ct-reference.json), [preparation](scripts/prepare_ct.py) |
| [Vinish](https://vinish.dev/free-3d-models/fruits) | Five original GLB files with mesh views and transparent rendered fallbacks, CC BY 4.0 | [Mesh manifest](data/mesh-reference.json) |
| [PEAR/SEED](https://huggingface.co/datasets/enci2/PEAR/tree/40e34aa3bb680157a713c92da74d7f7a7b77fe55) | Eight measured exterior meshes, CC BY 4.0; 18,000-triangle derived GLBs, embedded textures, source units in mm | [Exterior manifest](data/pear-reference.json) |
| [Schut, Trull and Couvée](https://doi.org/10.5281/zenodo.8167285) | 19 photographed Kanzi apple 84 cuts via [SegRef3D](https://github.com/SatoruMuro/SegRef3D/tree/520faee5e61e18206815443a1e28eaa9bf27b81c/lite-web/demo/apple-kanzi-84/), CC BY 4.0; not a calibrated volume | [Slice manifest](data/apple-slices.json) |
| [BananaID](https://doi.org/10.17632/h6n5srjjyw.1) | Actual single-banana fixture and labelled visual-stage audit, CC BY 4.0 | [Ripeness audit](data/ripeness-audit.json) |
| [Open Food Facts](https://world.openfoodfacts.org/) and Open*Facts contributors | On-demand exact product records (ODbL 1.0); food, beauty, pet food and other products where available | [Lookup implementation](src/products.js), [test records](tests/fixtures/PRODUCT_SOURCES.json) |

The botanical schematics draw on [Southern Illinois University, Fruit Anatomy](https://nickrentlab.siu.edu/PlantAnatomyWeb/LecturesDLN/Lecture24_Fruits.html) and [College of Saint Benedict/Saint John's University, Fruit Lab](https://faculty.csbsju.edu/SSAUPE/biol308/Lecture/fruit_lab.htm). Optical source colours are translated into a cyan display palette; the result does not represent CT density. Colour accents and labels identify reference regions, not tissue segmentation of an individual camera specimen.

Product lookup returns available ingredients, nutritional values, allergens, traces, additives, quantity, origin, labels and packaging. Named pure compounds are mapped conservatively to known conformers; no molecule quantities are inferred. Codes are checksum validated. Unavailable fields and unknown products remain unavailable; the session cache stores up to 20 identified products in memory only. FoodOn, NEVO, ChEBI, MetaboLights and Google Scanned Objects remain expansion sources, not deployed lookup banks.

## 6. Validation and research status

Keep identity recognition, spatial registration, reference availability and condition assessment separate when evaluating the scanner.

| Evidence | What it establishes |
| --- | --- |
| Existing isolated-source contour test | Five attributed fruit images each produced 144 reported landmark entries, with sampled boundary and internal points inside their measured masks. |
| Existing synthetic moving banana test | 23 of 25 readings registered; all 23 centres remained on current coloured pixels. This is a bounded motion scenario, not a physical-phone test. |
| [PEAR benchmark](data/pear-benchmark.json) | Sparse held-out specimens expose alignment and occlusion limits. A separate banana specimen registered in 3/9 views; mean painted-overlay IoU about 0.755 on those three; all three occluded views abstained. |
| [BananaID audit](data/ripeness-audit.json) | 1,960 labelled images were compared with the earlier peel-colour heuristic. The result does not support a reliable ripeness classifier. |
| [Recognition sandbox](research/recognition/README.md) | D-FINE Objects365 and own visual/geometry classifiers were compared; the broader recognition path did not meet the production gate. |

### Latest research, kept separate from main

The [FruitSeg30 acquisition-family study](https://github.com/E-AI-MODEL/Fruitscan/tree/3dbab41cf9513e32dcb209fea4df02f9f2d4ffed/research/recognition/fruitseg30-acquisition-study) evaluates a new real-image source and a revised identity classifier. It is a research-only checkpoint, not a deployed feature.

| Diagnostic | Previous | New candidate |
| --- | ---: | ---: |
| New Gala acquisition group (correct identity and registration) | 20/32 | 30/32 |
| Original 16 previously inspected PEAR images (correct identity) | 10/16 | 10/16 |
| New crowded phone-image diagnostic (correct identities) | 47/125 | 51/125 |
| New crowded phone-image diagnostic (correct registrations) | 37/125 | 39/125 |

Two marked non-target tomatoes were incorrectly admitted by the new candidate; only one of 23 supported bananas in that newer crowded diagnostic was registered. The measured median component time of about 4.29 s on cloud CPU is still unsuitable for continual recognition. These are diagnostic results, not production accuracy. The candidate is not admitted for release.

The next gate is a rights-qualified, varied multiple-instance corpus with per-item boundaries and independent scene tests, including occlusion, lookalikes and empty scenes. Measure identity, localization, registration, abstention and actual device latency independently. Preserve the observed geometry and current-frame guards while improving ID proposals.

## 7. Run locally

```sh
npm ci
npm test
npm run build
npm run dev
```

The build retrieves six pinned COCO-SSD model files from Google's published distribution and checks SHA-256 and exact sizes. TensorFlow.js COCO-SSD (Apache-2.0), ZXing (with native BarcodeDetector where available), Three.js and a canvas renderer provide the browser runtime. Camera access requires HTTPS or localhost and user permission.

The data builder is reproducible without network access: [scripts/acquire.py](scripts/acquire.py) records source responses; [data/raw-source-records.zip](data/raw-source-records.zip) retains the original JSON bytes; [scripts/build_data.py](scripts/build_data.py) checks their hashes and atom/bond and nutrient references.

### Reproduce the checks

```sh
npx playwright install --with-deps chromium
# ffmpeg is required for the simulated-camera tests.
npm run test:browser
python scripts/verify_single_fruit.py
```

The browser suite uses real attributed photographs and a simulated live camera, including the mobile rail, pause/resume, property labels, layer opacity, molecule selection and barcode tracking. The interface test checks 320×568, 390×664, 430×932, 844×390 and 1440×900. It is not a physical smartphone test.

For the additional PEAR held-out browser check, after building:

```sh
python scripts/fetch_pear_benchmark.py /tmp/pear-check --specimen banana3
PEAR_HELDOUT_DIR=/tmp/pear-check PEAR_SPECIMEN_SCENE=005 node tests/pear-heldout-browser.mjs
```

Install Pillow for the image-based Python checks. The [GitHub validation workflow](.github/workflows/validate.yml) runs the unit/data tests, production build and the browser suite.

## 8. Attribution and project boundaries

The EAI contribution is the browser interaction, source-linked reference mapping, coordinated layers, geometry and uncertainty logic, informed by Anatomiespiegel and the evidence/reference separation used in EAI NeSy/NGBSE. The scientific data and third-party libraries retain their own attribution and terms. The [illustration credits](docs/images/README.md) identify the sources and status of the original development examples above.

The longer-term goal is reliable automatic recognition, precise continuous object alignment and a richer, sourced product reference bank. Expansion or integration into Anatomiespiegel follows demonstrated performance; it is not represented as a completed feature.

## Reviewing a scan

- During a live scan, a recent detector hint and multiple separated regions of matching colour can trigger additional markers. The camera sample is at most 168 pixels on the shorter axis and 320 on the longer one. These local peaks let the user point into a tray. A bunch can have several highlights. Never use these markers to count fruit or infer ripeness. A tap opens a labelled example. A surface patch alone cannot support an anatomical overlay.
- The live marker test in `tests/aisle-browser.mjs` uses a generated camera stream with controlled detector responses. The real model runs separately in `tests/selection-browser.mjs` and `tests/browser.mjs` on repository images.

- **Scan** keeps the original image visible. The strip shows typical values for the proposed species per 100 g. Tap the values to open composition or the section icon to open the model. Tap **Wijzig** to choose among nine species. Manual fitting tries the existing box and progressively wider patches, checking the tap, the visible boundary and nearby centres. This is a guard against merging, not a general instance segmentation model.
- A part label opens that part in **Doorsnede**. Swipe horizontally on the apple reference or the registered apple to move through 19 photographed cuts. The slider remains available. Exterior-only references use **Buitenkant**. **Kleur** describes visible colour.
- In **Beeld**, switch between fitting the whole photo and filling the screen. The same transform drives the photo, hit testing, overlays and tags.
- The model downloads on a scan action. Opening the gallery alone does not fetch it. A barcode automatically triggers a code-only lookup. A new picture exits automatic product mode. Demo always restores produce scanning.
- Run `node tests/selection-browser.mjs` after building for the five individual photos and three mixed scenes. These are regressions for supported interactions, not a new benchmark for automatic classification.
