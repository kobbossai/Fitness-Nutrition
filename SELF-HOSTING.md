# Run your own instance

This archive does not contain a hosted provisioning service, private accounts, OAuth client applications, managed customer upgrades, deployment identities or a project database. Keep the application isolated from other instances; do not point a fresh install at someone else's database.

## Local database and backups

The default embedded PostgreSQL engine stores data under .data/postgres in the app folder; .data/session-pepper protects existing sessions. Set HN_DATA_DIR to a separate private location before starting if preferred. Shut down the application before backing up the complete data directory. It is not encrypted by this app. Do not send this folder with a bug report or commit it. Run a single server process per data directory. For loss/damage, restore a copy into a separate private directory and confirm it first.

Credentials never go inside code. Optional provider settings live in a private .env file or the process environment. .env.example contains only placeholder settings. Changing the session secret invalidates existing sessions. The built-in local database path is the tested default. The existing Neon transport is optional and still requires a separate pre-provisioned least-privilege database/schema; do not set it using a production owner credential. This archive does not provision it for you. Hosted/serverless use of the embedded data directory is unsupported.

## Phone/network use

Claim the owner account on loopback before sharing any access. For the HTTP loopback setup use Chromium/Chrome or Edge; WebKit may reject the Secure session cookie over HTTP. Use HTTPS for Safari and phone access. The Node service always binds to 127.0.0.1. For trusted network access, use your own HTTPS reverse proxy preserving the configured Host header, set HN_PUBLIC_ORIGIN to the exact HTTPS address, and keep an access restriction on the proxy. Do not publish a private health app on the open internet without a separate security review. Lock screen/background recording is not reliable for a browser Home Screen install. Route history is local to each browser/device and isn't included in a server backup.

## Optional services and data

- Barcode lookup sends the product barcode to Open Food Facts. The server uses a distinctive User-Agent; optionally add your own public maintainer contact via HN_BARCODE_CONTACT. Product data returned by the API is attributed in the app; follow the provider's API and database terms. Manual entry works without lookup.
- Label OCR and barcode scanning use pinned browser libraries loaded from jsDelivr. OCR can download language/model assets; these are code/model requests, not an upload of the label photo. Manual entry remains available when scanner dependencies cannot be fetched. The archive does not vendor those assets.
- Optional meal-photo estimation sends the selected image to your configured provider. Set HN_MEAL_VISION_URL to the HTTPS base of an endpoint supporting POST /meal, and HN_MEAL_VISION_SECRET to its own high-entropy bearer secret. The sample worker is optional and can require a separate provider account, model availability and potentially charges. Configure it yourself, check the provider's retention and billing terms, and use test images first. The app doesn't save raw photos to the diary, but it cannot promise what a separately configured provider retains. Estimations are not medical advice.
- GPS uses the browser/device geolocation after an explicit start. The app does not send route data to the server or to a map provider. Device/browser policy may use OS location services.
- App updates are installed by replacing the reviewed application code on your own server; preserve and back up your own data directory separately. No upstream automatic update channel is configured in this distribution.
