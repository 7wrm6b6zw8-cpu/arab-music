# BODO

A music player for the web (works as an app on your phone). Plain JavaScript, no build step. Host the folder on GitHub Pages.

## Files
- `index.html`, `app.js`, `styles.css` – the app and its look
- `bodoApi.js` – talks to the music site through the Worker (search, artists, albums, mixes)
- `offline.js` – downloads and plays without internet
- `sound.js` – equalizer, speed, crossfade, visualizer
- `lyrics.js` – timed lyrics · `art.js` – sharper covers and the glow colours · `library.js` – smart playlists, backup, search in your library
- `sw.js` – lets the app open instantly and without internet
- `worker.js` is NOT in this folder: paste it into your Cloudflare Worker (it serves the pages, songs, lyrics and covers)

## Updating
1. Upload the files. 2. Paste the new `worker.js` in Cloudflare. 3. Open the app twice (the first time it only downloads the update).
When you change a file, raise its `?v=` number in `index.html` / `app.js` and the version in `sw.js`.

## Sound
Songs play directly from the music site. Turning on the equalizer, crossfade or visualizer makes songs come through the Worker instead, which starts a little slower. Speed works either way.
