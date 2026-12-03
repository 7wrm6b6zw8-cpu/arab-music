# BODO

A Spotify-style music app (PWA). Songs, albums, artists and charts come from Deezer's catalog. Audio is found just before each song plays: YouTube first, and other sources automatically when YouTube is blocked. Both go through one Cloudflare Worker (`worker.js`), so the site itself is only static files.

## Deploy

1. Cloudflare dashboard > your Worker > Edit code > paste all of `worker.js` > Deploy. The Worker has no other setup.
2. Upload the contents of this folder to the static host. This build is v11 (`BUILD = 11`, `?v=11`, service worker `bodo-v11`), so phones fetch the new files. Change those numbers together whenever you edit a file.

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
- **Why songs stopped playing in v10:** the public Invidious servers that v10 depended on were shut down or blocked by YouTube (almost none are left). v11 no longer depends on any single server.
- **Where audio comes from (in this order):** (1) the source that worked last time for that song; (2) YouTube, asked in parallel: directly, through Piped and through Invidious (the lists of working servers are fetched live and cached for 15 minutes); (3) Cobalt; (4) SoundCloud, a full-length copy matched by title, artist and length (strict, so you do not get a remix); (5) the 30-second Deezer preview, so a song never just fails. If a source ignores seeking, the Worker keeps the song in memory and answers the seek itself.
- **Your own server (optional, most reliable):** in the Worker's Settings > Variables you can add `PIPED`, `INVIDIOUS` or `COBALT` with the address of an instance you trust (several allowed, separated by commas). They are tried first.
- **When songs do not play:** open `https://YOUR-WORKER.workers.dev/yt/debug`. It lists every source with `streams: true/false` and the reason. If everything says false, YouTube is blocking the Worker's network right now; the app then falls back to SoundCloud and 30-second previews until a source comes back.
