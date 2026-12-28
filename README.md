# EAI Fruitscan

A camera-first, layered exploration of fruit anatomy and chemistry. The first scope is apple, banana and orange. Scientific reference data are distinct from camera observations and visual condition indicators.

## Data foundation

`data/source-register.json` links sources and records whether they are acquired, reviewed, candidates or deferred. `data/acquisition.json` records raw PubChem and USDA responses with hashes and exact endpoints. `scripts/acquire.py` downloads those records; the checked-in ZIP retains every raw JSON byte, and the builder unpacks it when needed; `scripts/build_data.py` verifies hashes, atom/bond references and nutrient records, and produces `data/fruit-knowledge.json` reproducibly without network access.

Current seed: 3 fruit types, 12 molecular conformers (235 atoms, 228 bonds), 4 USDA food records with 287 nutrient values, 253 Fruits-360 metadata records. These are source records, not chemical analyses of an individual camera specimen. The banana ripe/slightly ripe and overripe records are separate USDA Foundation Foods reference samples, not a longitudinal measurement of the same fruit. Missing values remain missing. Anatomy layer names are schematic, not reconstructed CT data.

## Source credits

- PubChem (NIH): [PUG REST](https://pubchem.ncbi.nlm.nih.gov/docs/pug-rest). Computed conformers, not measured locations inside fruit.
- USDA FoodData Central: [data documentation](https://fdc.nal.usda.gov/data-documentation/), food composition reference records, and USDA Agriculture Handbook 66, [flavor compounds table](https://www.ars.usda.gov/ARSUserFiles/oc/np/commercialstorage/commercialstorage.pdf#page=148).
- Mihai Oltean, Fruits-360 dataset 2017–, [metadata](https://github.com/fruits-360/fruits-360-meta) and [multi-fruit photos](https://github.com/fruits-360/fruits-360-multi), CC BY-SA 4.0. Original metadata is preserved separately; resized test pictures retain this licence. See source manifests.
- Camera detection: TensorFlow.js COCO-SSD (Apache-2.0). Detection model confidence is not a calibrated probability of freshness.
- EAI model: coordinate registration and compact interface lessons from Anatomiespiegel; evidence-versus-hypothesis separation from NeSy/NGBSE. These are independently implemented for Fruitscan, with no modification to other products.

The initial dataset intentionally does not claim exhaustive metabolomics, exact specimen chemistry, ripeness measurements or food safety. Visual observations, source reference values and missing evidence never become the same field.

## Run the application

```sh
npm ci
npm test
npm run build
npm run dev
```

The build fetches six pinned COCO-SSD model files from Google's published model distribution, verifies SHA-256 and exact sizes, and ships them with the app. No runtime external API calls or photo uploads are needed. The browser requires HTTPS (or localhost during development) and camera permission. Use a photo if the camera is unavailable. The photo fixture is a real attributed Fruits-360 image, not a mock detection. The peel-colour strip measures the same connected surface as the displayed scan layer, and abstains when no reliable surface is available. It is a visible chromatic observation, not a calibrated classification or an edibility claim. In dense or occluded scenes not every fruit is detected; the first scope is apple, banana, orange.

`npm run test:browser` exercises the model, real photos, a simulated live camera stream, pause/resume, the layers and the molecule selection. Install Chromium with `npx playwright install --with-deps chromium` and ensure ffmpeg is available. The simulated stream does not certify performance on a physical phone.

De camera-interface gebruikt het eigen EAI-beeldmerk uit [website](https://www.eaimodel.nl/assets/eai-logo.svg), en het fixed-screen/dockpatroon en de gedeelde cameracrop van de Anatomiespiegel. Het camerabeeld wordt apart op canvas getekend om de weergave en de tracking dezelfde coördinaten te geven. Automatische herkenning laadt los van de interface; bij trage of mislukte herkenning blijft een zelf gekozen vrucht via een tik op het beeld toegankelijk.

### Live doorsnede
Bij herkenning verschijnt meteen de botanische referentiedoorsnede in het camerabeeld, binnen het verbonden zichtbare schilmasker. Appel (klokhuis en vijf zaadkamers), sinaasappel (schema van partjes en sapblaasjes) en banaan (vaatbundels en een lokale dwarsdoorsnede; een lengtebeeld alleen bij een slank, samenhangend silhouet) hebben elk een eigen laag. De vormen zijn illustratief, niet gemeten binnenin het fruit. Botanische basis: [Southern Illinois University, Fruit Anatomy](https://nickrentlab.siu.edu/PlantAnatomyWeb/LecturesDLN/Lecture24_Fruits.html), [College of Saint Benedict/Saint John's University, Fruit Lab](https://faculty.csbsju.edu/SSAUPE/biol308/Lecture/fruit_lab.htm). De gebonden molecuulmodellen komen uit de bestaande PubChem-databank; een kleine molecuulweergave en een compacte schilindicator volgen ieder gevonden object. Voor banaan toont de indicator de zichtbare kleurverdeling, geen percentage houdbaarheid; voor appel en sinaasappel is versheid niet uit schilkleur vastgesteld. Tik op het fruit voor verdere lagen, moleculen en brondata.

## Matter: layered reference models and exact product labels

The existing camera shell remains one compact rail. COCO recognition still covers apple, banana, and orange only; pear, lemon, and avocado can be chosen explicitly. Six generic food records and 17 molecular conformers are now available, with 588 USDA nutrient values. The **Stoffen** tab preserves every source value and unit per 100 g edible portion.

- Orange and avocado use real NTNU X-ray CT reference volumes. The original 267-slice DICOM series is pinned by SHA-256 in `scripts/prepare_ct.py`; two compact 72³ bounded reference crops (approximate object masks) and PNG fallbacks are versioned with source, extent, spacing, license and hashes in `data/ct-reference.json`. A local CPU reslicer rotates the actual density data and supports section depth or translucent projection. This is not a scanner measurement of the user's specimen, nor a tissue segmentation. Camera placement follows the visible mask and uses a reference pose.
- Five original CC BY 4.0 Vinish GLB files are pinned in `data/mesh-reference.json`. Apple, pear and lemon have separate cut-half nodes; orange uses CT first; banana has a whole bunch only, with the older schematic as a distinctly labelled fallback. Lazy GLTFLoader/Three renderer allows rotation; transparent pre-rendered GLB views supply mobile-safe overlays. No generated visuals or runtime language model.
- Product mode reads EAN/UPC/GTIN locally (native BarcodeDetector where available, lazy ZXing fallback otherwise); exact checksum-validated manual entry works independently. A positively read barcode freezes the camera frame before looking up the exact record. One per-request `product_type=all` lookup via Open Food Facts v3 can resolve food, beauty, pet food and other products. Only barcode, not frames, reaches the source; no persistent merged Open*Facts database. Fields available from the source include product name, ingredients, nutrition values, allergens, traces, additives, quantity, origin, labels and packaging. Named pure compounds are mapped conservatively to actual PubChem conformers; no molecule quantities inferred. Unknown records, invalid barcodes and source failure remain distinct. A recognized barcode is not proof of a reference 3D model match; no exterior model is fabricated when absent. FoodOn/NEVO/ChEBI and Google Scanned Objects are registered expansion inputs, not yet deployed lookup banks.
- Attribution: NTNU, *Dual energy CT scan of ordinary objects*, DOI 10.5281/zenodo.1253035 (CC BY 4.0; cropped/resampled), Vinish.dev (CC BY 4.0, unchanged meshes plus rendered views); Open*Facts contributors (ODbL 1.0, linked per result). Original CT ZIP remains separately available from the publisher. `tests/fixtures/PRODUCT_SOURCES.json` pins two actual returned product records used in offline tests; not a runtime cache.

### Labels and visible condition
The camera rail switches between Opbouw, Samenstelling, Moleculen and Versheid. Leader lines link typed source properties to the detected specimen or barcode; anatomical part colors refer to the displayed schematic, not a measured tissue segmentation. Quantities in source records stay reference quantities. The peel meter reports visible color, not a validated freshness probability. Unknown remains unknown.

The BananaID original dataset (Mutrofin et al., DOI 10.17632/h6n5srjjyw.1, CC BY 4.0) was acquired at an exact mirror revision and the previous peel-color method was evaluated on all 1,960 images without changing thresholds. See [the audit](data/ripeness-audit.json). This is a whole-frame baseline audit, not a detector crop benchmark or a validated model. The Fresh and Rotten Fruits dataset (Sultana et al., DOI 10.17632/bdd69gyhv8.1, CC BY 4.0) is registered for a subsequent independent visual-quality evaluation; its images were not acquired.

### Shared camera orientation
The banana longitudinal reference uses visible centre-line and lateral boundary landmarks in one crop. All tissue ribbons, names, name leaders and condition anchors follow the same frame, not separate screen-space guesses. Inspired by coverTransform, projectPoint, and the velocity-adaptive filterArmFrame in [Anatomiespiegel arm-registration.mjs](https://github.com/E-AI-MODEL/website/blob/eadf0f0a75eb10cc1f16f0d915b3c038c4600f5a/content/anatomie/labs/anatomiespiegel/arm-registration.mjs) (blob 94d994d83a6278378804c998e8e32c85e02c1562). A low-quality, compound, clipped or incoherent silhouette cannot receive registered banana interior anatomy. This is 2D reference registration, not a reconstruction of actual tissue or unseen orientation. The BananaID single-specimen photograph is the default sample; the original basket photo remains a negative registration test. Between semantic detections, bounded crops refresh the local geometry instead of holding a stale reference.

Registration regression: the real BananaID single photo must yield at least 90 camera landmarks, while the original fruit basket must not receive banana tissue labels. In a separate synthetic camera clip derived from the same real photo, the input rotates and translates; the browser checks the projected centre against the current frame pixels, orientation change, motion, and landmark count. Initial local run: 23 registered readings out of 25, all 23 centres on current coloured pixels, orientation spread 0.527 rad, position range 42 by 59 screen pixels. This confirms the tested scenario only; it is not a calibrated physical-phone latency or single-instance benchmark for bunches.
