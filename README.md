# BODO

A Spotify-style music app (PWA). Songs, albums, artists and charts come from Deezer's catalog. Audio is found on YouTube just before each song plays. Both go through one Cloudflare Worker (`worker.js`), so the site itself is only static files.

## Deploy

1. Cloudflare dashboard > your Worker > Edit code > paste all of `worker.js` > Deploy. The Worker has no other setup.
2. Upload the contents of this folder to the static host. This build is v10 (`BUILD = 10`, `?v=10`, service worker `bodo-v10`), so phones fetch the new files. Change those numbers together whenever you edit a file.

## Worker routes

| Route | What it does |
| --- | --- |
| `/dz?p=...` | Deezer metadata (search, charts, artist, albums, related artists, playlists), cached at the edge |
| `/yt/resolve?a=artist&t=title&d=seconds` | Picks the best YouTube video for a song (by length, title and "Topic" channels), cached 30 days |
| `/yt/stream?id=VIDEOID` | Streams the audio with seeking (Range) support. AAC first, because iPhone cannot play WebM |
| `/yt/search?q=` | YouTube search, used when Deezer finds little |
| `/yt/debug` | Health check: shows which Invidious servers answer and whether their audio really streams. Open it in a browser when songs do not play |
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
- YouTube audio depends on public Invidious servers. The Worker asks api.invidious.io which ones are alive and tries three at a time, skips servers that answer with an empty reply, and retries on a different server if the audio link of the first one fails. If every server is down, songs will not start: open `https://YOUR-WORKER.workers.dev/yt/debug` to see exactly what each server answers.
