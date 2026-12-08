# Health & Nutrition

A locally hosted web app for food and water logging, daily nutrition targets, progress measurements, gym workouts, and foreground GPS walks or runs. This is the standalone edition. It does not connect to private accounts, hosted deployments, or the KobBoss Bridge.

## Get started

1. Install Node.js 22 or newer.
2. Run `npm ci --ignore-scripts`, then `npm start`.
3. Open http://127.0.0.1:8787 on the same device in Chrome or Edge and set up the local owner account. The account name is `owner`. Choose your own password (at least 12 characters).
4. To run the automated tests with synthetic records, use `npm test`.

By default the app listens only on the local computer and stores records and its session secret under `.data/`. Never commit that folder, credentials, health records, or route screenshots. Claim the owner account on loopback before considering any LAN access. Safari and phone Home Screen installs use HTTPS; see [self-hosting and privacy](SELF-HOSTING.md). This source has not been audited for public multi-user hosting. GPS requires an explicit start and an open browser view; gym and GPS history stay in that browser. Barcode lookups and optional meal estimation may use the services you choose. No AI provider or cloud subscription is required for manual logging.

## Contribute

Suggestions and bug reports are welcome. Start with a GitHub issue for a larger change, or open a pull request for a small, focused fix. Include reproduction steps and synthetic data only. See [contributing](CONTRIBUTING.md).

## Licence

First-party source is [MIT licensed](LICENSE). Third-party code and services retain their own terms; see [third-party notices](THIRD-PARTY-NOTICES.md).
