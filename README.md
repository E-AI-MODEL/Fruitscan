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
