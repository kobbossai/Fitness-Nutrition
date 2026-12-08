# Third-party references

This source archive does not bundle node_modules, nutrition database dumps, OCR models, proprietary hosted services, or third-party logos. Install dependencies with npm ci from the lockfile. Review the exact installed package license files on redistribution.

- @electric-sql/pglite: Apache-2.0 or PostgreSQL License. [Upstream](https://github.com/electric-sql/pglite)
- @neondatabase/serverless: MIT. [Upstream](https://github.com/neondatabase/serverless)
- @zxing/browser: MIT; browser loading of pinned JS via jsDelivr. [Upstream](https://github.com/zxing-js/browser)
- Tesseract.js: Apache-2.0; includes separately licensed runtime assets and language data provisioned by that package or external asset hosts. [Upstream](https://github.com/naptha/tesseract.js)
- Open Food Facts product data: Open Database License (ODbL), attribution and share-alike terms apply to data reuse. [API documentation](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/) and [terms](https://world.openfoodfacts.org/terms-of-use). Name is shown in the app after a match. No database copy is included.
- The optional Cloudflare worker uses a privately configured Workers AI binding; provider/model terms and pricing are separate. No model weights are distributed.
