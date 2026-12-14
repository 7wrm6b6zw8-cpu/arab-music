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

## V18

- A song with no cover now shows its artist's photo (list rows, mini player, full player, lock screen and downloads). The real song cover still replaces it as soon as one is found. A letter tile only appears when there is no song cover and no artist photo.
- No Worker change: the Worker stays `worker-V17.js`.

## V17

- Songs are now found through the artist's own Deezer catalog (his top 100 songs / albums), so an Arabic title is matched with its Latin spelling on Deezer (ليه = Leh) even when Deezer's text search finds nothing in Arabic. Same for albums.
- Same-name artists (several "Nasser") are told apart by the song being looked up.
- Check page: open `https://<your-worker>/check` and type an artist and a few of his songs. It shows the picture found and exactly why (which Deezer artists/songs it saw, what matched). `/art?...&debug=1` gives the same as JSON.
- The app tells you (once a day) when the Worker on Cloudflare is older than the app needs.
- Deezer answers are saved at the Worker for 6 hours (fewer calls, faster, no "too many requests").
- The Worker file is `worker-V17.js`.

## V16

- HD everywhere: the Worker always sends the biggest picture (Deezer 1000x1000, iTunes 1000x1000). The app shows 250px in lists and artist circles, 500px on album cards, and the full 1000px on artist/album headers, the full player, the lock screen and downloads. Songs of international artists (from the Worker's /dz) also get the 1000px cover now.
- The Worker file is `worker-V16.js`.

## V15

- Song titles written in Arabic are also matched with their Latin spelling on Deezer (ليه = Leh), always together with the artist name.
- iTunes (Egypt store, HD 1000px) is back **only as a second chance for song and album covers**, and only when the song AND the artist both match. It is never used for artist photos (iTunes has none).
- If an artist's name finds nobody sure, his songs find him: the Worker looks for the same song titles by an artist with a matching name.
- The Worker file is `worker-V15.js`.

## V14

- **One picture source: Deezer**, for artists, songs and albums (the Worker asks nothing else). Pictures are HD: 250px in lists, 500px in headers, 1000px in the player, lock screen and downloads.
- The site's own pictures and iTunes are not used anymore, so a picture can no longer be somebody else's. A song never gets its artist's picture. If Deezer has no sure match, the app shows a clean colored tile with the first letter.
- Artists with the same name (several "Nasser"): the artist page sends a few of their songs and the Worker keeps the artist who really has them. Without a sure answer there is no picture, never a guess.
- Arabic names are matched with their Latin spelling (ليجي سي = Lege-Cy, محمد منير = Mohamed Mounir).
- If Deezer is busy or slow, the answer is "try again later" and the app does not save it as "no picture".
- Fixed: the full player could be dragged sideways leaving an empty strip on the right (the animated rings went outside the screen).
- Fixed: thin dark line on top of the big cover.
- Faster: fewer live blur effects, the background lights no longer animate all the time, animations stop while the player is closed, long lists draw only what is visible, Worker calls have a timeout and need one request instead of several.
- Old saved pictures on phones are dropped automatically (new cache key).
- `PHOTO_FIX` in `bodoApi.js` still forces a picture for any artist: `PHOTO_FIX['اسم الفنان'] = 'https://.../photo.jpg'`.
- **Deploy the Worker too**: `worker-V17.js` replaces the Worker code on Cloudflare.
