# IZIMAT 3.0 PRO — PWA/offline deployment smoke test

Run this checklist against the deployed GitHub Pages URL after a successful Pages deployment. The expected application base is `https://<owner>.github.io/izimat/`.

## Manifest and installability
- Open `/izimat/manifest.webmanifest` directly; confirm it returns JSON (not the app HTML fallback).
- Confirm `name`, `short_name`, `start_url: ./`, `scope: ./`, `display: standalone`, and theme color.
- Open each icon URL from the manifest, including `icon-maskable-512.png`; each must return an image with the declared dimensions.
- On iOS/iPadOS, use Share → Add to Home Screen. Launch the installed icon and confirm it opens within the `/izimat/` scope.

## First visit and offline launch
- With a clean site-data profile and network enabled, open `/izimat/` and wait for the service worker to install and the offline-ready signal.
- Visit the Stereometry section once so the lazy-loaded 3D/geometry chunks are requested. The production Workbox precache should already include eligible hashed JS/CSS chunks; this visit also exercises the lazy route in the live app.
- In browser developer tools, confirm the active worker URL is `/izimat/sw.js` and that the Workbox precache contains the app shell, hashed JS/CSS chunks, manifest, icons, and local font files.
- Disable the network, reload `/izimat/`, and navigate to Calculator, Geometry, Spatial tools, and Stereometry. Confirm there are no missing-module/network errors and the 3D scene initializes.
- Restore network after the test.

## Update lifecycle
- Deploy a later build with an incremented application/cache version. On a client with the old worker active, confirm an update notice appears.
- Select Update; confirm the waiting worker activates, the page reloads onto the new build, and old precache entries are cleaned up.
- Confirm the client is not stuck indefinitely on the old cached shell. Do not clear all site data as a substitute for testing the update flow.

## Failure checks
- Confirm missing JS/CSS requests are not answered with `index.html` (HTML must not be cached as a valid script or stylesheet).
- Confirm failed/404 responses do not enter the Workbox precache.
- Test on a real iPhone/iPad as well as a desktop browser; browser storage eviction and iOS installation behavior can differ.

This is a deployment smoke checklist, not a substitute for the full verification and E2E pass reserved for prompt 12.
