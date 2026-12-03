# BODO

A Spotify-style music app (PWA). Songs, albums, artists and charts come from Deezer's catalog. Songs play through YouTube's own player, running on the phone itself (v12). The Cloudflare Worker (`worker.js`) only finds the right video for each song, serves Deezer's catalog, and fetches audio files for downloads.

## Deploy

1. Cloudflare dashboard > your Worker > Edit code > paste all of `worker.js` > Deploy. The Worker has no other setup.
2. Upload the contents of this folder to the static host. This build is v12 (`BUILD = 12`, `?v=12`, service worker `bodo-v12`). `worker.js` did not change in v12, keep the one you have, so phones fetch the new files. Change those numbers together whenever you edit a file.

## Worker routes

| Route | What it does |
| --- | --- |
| `/dz?p=...` | Deezer metadata (search, charts, artist, albums, related artists, playlists), cached at the edge |
| `/yt/resolve?a=artist&t=title&d=seconds` | Picks the best YouTube video for a song (by length, title and "Topic" channels), cached 30 days. Searches YouTube directly, so it works even when every proxy is down |
| `/yt/stream?id=VIDEOID&a=&t=&d=&i=` | Streams the audio with seeking (Range) support, AAC first (iPhone cannot play WebM). Tries many sources in order (see below). `a`, `t`, `d`, `i` = artist, title, seconds, Deezer id: they let it switch source by itself |
| `/yt/search?q=` | YouTube search, used when Deezer finds little |
| `/yt/debug` | Health check: shows which sources (YouTube direct, Piped, Invidious, Cobalt, SoundCloud) can really stream audio right now. Open it in a browser when songs do not play. Add `?id=VIDEOID&a=ARTIST&t=TITLE&d=SECONDS` to test a specific song |
| `/file?u=` | Cover pictures only, for offline downloads |

Open `https://YOUR-WORKER.workers.dev/dz?p=chart` in a browser to check the Worker is alive. The root address `/` answers "Not found" on purpose.

## How it feels fast

- The next two songs in the queue are looked up while the current one plays.
- The Worker remembers which video matches each song, and warms the stream address in the background.
- Search asks Deezer for artists, albums and songs at the same time, and only waits for YouTube when Deezer finds fewer than 5 songs.
- Home shelves, artists and albums are cached on the phone (stale copy is shown if the connection drops).

## Language switch (Arabic / International / All)

The switch at the top of Home is remembered on the phone. It changes the charts, the moods, the Daily Mixes and the artist shelves:

| | Arabic | International | All |
| --- | --- | --- | --- |
| Charts | Trending in Egypt, Trending in the Arab world | Top USA, Top UK, Top worldwide | Egypt, Arab world, USA, worldwide |
| Genres | Classics, Egyptian Pop, Khaleeji, Levant, Mahraganat & Rap, Maghreb, Iraqi | Pop Hits, Hip-Hop, R&B, Rock, Dance & Electronic, Latin, Throwbacks | all of them |
| Moods (every language) | Romantic, Sad, Party, Chill, Workout | same, with English search words | both sets of words |

Search works for any language. Arabic spellings of artists listed in `ARTISTS` (Arab and international) in `bodoApi.js` are understood, for example "تايلور سويفت" finds Taylor Swift. Add more names there. Genre lists are in `DEFS` in the same file.

Home also has a Daily Mix (from the artists you play most, or from favorites of the chosen language on day one), trending artists, popular albums. Artist pages show popular songs, albums, singles and fans also like. Album pages show the full track list.

## Notes

- Songs you saved with the old version still play (they are found by name). Their old artist links are cleared once.
- Downloads you made before stay on the phone.
- **How playing works (v12):** the app asks the Worker only for the YouTube *video id* of the song (`/yt/resolve`, remembered 30 days on the phone) and plays it in YouTube's own IFrame player, hidden off-screen (`player.js`). YouTube blocks servers and public proxies, but not a phone, so this no longer depends on Piped, Invidious, Cobalt or SoundCloud being alive. If YouTube forbids playing a video inside other apps (common for label uploads), the app finds another copy of the song by itself and remembers it.
- **Downloaded songs** are plain audio files, played by a normal audio element: they work offline, and they keep playing with the screen locked.
- **Downloads** are the one thing that still uses the Worker's `/yt/stream` chain (YouTube's player never gives out an audio file). Each song gets 3 tries and a half-finished file is never saved. If downloads fail, open `/yt/debug`: if every source says `streams: false`, nothing can be downloaded until one comes back (playing is not affected). Adding your own `PIPED`, `INVIDIOUS` or `COBALT` instance as Worker variables makes downloads far more reliable.
- **iPhone + locked screen:** the YouTube player belongs to YouTube, and iOS may pause it when the screen locks. When you come back, BODO resumes it if the phone paused it (not if you paused it yourself). For music that must play with the screen off, download the songs.
- **Data use:** YouTube also streams a small video for each song (the hidden player is tiny, so it picks a low quality).
- **If a song says "YouTube 153":** YouTube refused the embed because the page sent no referrer. `index.html` sets the referrer policy for this, so it should not happen when the site is opened normally.
