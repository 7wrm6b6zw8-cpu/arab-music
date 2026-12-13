# BODO Music

A lightweight, mobile-first music discovery web app.

## What changed

- Egypt-first discovery using the Apple Music RSS chart feed.
- Arab-region discovery combines the Saudi Arabia and UAE storefront charts; the UI labels this source explicitly rather than presenting it as one official pan-Arab ranking.
- A global discovery section using the US storefront chart.
- Chart entries are metadata only. When a user taps one, BODO searches the connected playback catalogs and only plays a close title/artist match; it does not play an unrelated result.
- Personalized Daily Mix weighting now uses favorites, recent listening, play counts, and early skips stored locally on the device.
- More defensive source adapters, input validation, timeouts, empty-response handling, and explicit playback-source validation.
- Existing playlists, favorites, recent tracks, player controls, and the deployed Worker URL are retained.

## Run locally

Serve this directory over HTTP (ES modules and fetch do not work reliably from `file://`). For example:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Test

```bash
npm test
```

The test suite covers source normalization, unsupported playback sources, and chart-to-track matching. Live chart availability, browser autoplay, the deployed Cloudflare Worker, and third-party playback must still be tested in the target browser/device.

## Deployment

Upload the contents of this folder to the same static host currently serving BODO. Keep the current Cloudflare Worker deployment and its existing routes. The Worker source itself was not included as a separate uploaded file in this package, so it has not been rewritten or redeployed here.

## Data and playback notes

- Apple chart feeds are used for discovery metadata; they are not audio streams. Apple documents region-specific catalog charts and RSS resources in its developer materials.
- Audius playback is limited to tracks returned by Audius.
- Keep Albumaty playback only where you have the necessary rights and permission to use its recordings and endpoints. A URL being publicly reachable is not, by itself, proof of a license or redistribution permission.
- No API secrets or private tokens are included in this project.

## V12 · Glass edition

- Song, album and artist pictures come from iTunes (through the Worker's `/art`). The site's own picture shows first and is swapped when the iTunes one arrives. Found pictures are saved on the phone for 30 days.
- Artist pictures: iTunes has no artist photos, so the artist's best album cover is used; if iTunes has nothing, the Deezer photo is the fallback.
- Glass interface with a slow moving background that takes its colors from the cover that is playing.
- Full player: glow, ripples and a floating cover behind the artwork; the cover shrinks and the motion stops when paused.
- **Deploy the Worker too**: `worker-V12.js` replaces V11.js (iTunes artist pictures + iTunes pictures allowed in `/file`, needed for color extraction and offline cover downloads).

## V13

- New logo (header, home-screen icon, PWA icons). The "BODO" text next to the logo was removed; the logo is a bit bigger.
- Removed the "Good morning / afternoon / evening" line from the home screen.
- Artist pictures: only a real artist photo is shown. `worker-V13.js` matches the artist name strictly on Deezer (Arabic names are also matched to their Latin spelling, e.g. محمد منير = Mohamed Mounir). Sources are Deezer (artist photo) first, then iTunes (the artist's own album cover) with strict rules: the iTunes artist name must be the same name, compilations/Christmas/remix albums are skipped, and the artist with the most albums wins. When no sure match exists, the app shows a clean colored tile with the first letter.
- The site's own default / logo picture is never used as an artist photo.
- Old saved artist pictures on phones are dropped automatically (new cache key), nothing to clear by hand.
- `PHOTO_FIX` in `bodoApi.js`: add `PHOTO_FIX['اسم الفنان'] = 'https://.../photo.jpg'` to force a picture for any artist.
- **Deploy the Worker too**: `worker-V13.js` replaces `worker-V12.js`.
