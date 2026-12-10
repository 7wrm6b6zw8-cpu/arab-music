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

## v10
- premium.css: burgundy theme, player ambience, press feedback, reduced motion.
- Pinch zoom enabled. Service worker cache: bodo-v10.

## v11
- Artist photos from Deezer (exact match), fallback to the old photo.
- "Top 10 today" renamed "New songs": it is not a popularity chart.
- Broken covers hidden.

## v12
- Settings: Taste DNA, accent color, reduce motion, backup/restore, clear history, storage.

## v13
- Larger hero and artwork, labelled navigation, wider-screen layout, player sizing.

## v14
- Filter and sort on long song lists; search suggestions from your favorites and recents.

## v15
- Wrapped: monthly and yearly listening time, top songs and artists (local only).

## v16
- First-run artist picker. Mixes no longer add random Albumaty artists as a fallback.

## v17
- Arabic interface with RTL (Settings > Language). Covers the main screens.

## v18
- Learns from skips, "Don’t suggest this song", no Albumaty front page in autoplay.

## v19
- Player tint from the cover; sharper cover on exact Deezer match.

## v20
- Albums: save, track count and length. Artists: similar artists and artist radio.

## v21
- Music Universe (Settings): your artists and similar ones.

## v22
- Skeletons, empty/error/offline states, transitions, section colors, mix card styles, artist photo sizes.

## v23
- Removed the Arabic interface. The app is English only; Arabic songs and names are unchanged.

## v24
- Keyboard access for cards, 44px targets, cover motion only while playing.
