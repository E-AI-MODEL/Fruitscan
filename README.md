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
