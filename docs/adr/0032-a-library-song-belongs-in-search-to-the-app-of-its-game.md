# A Library song belongs, in search, to the App of its game

Both Apps show every song of the Song Library: `/library/song/<id>/<slug>` answers on `genshin-music.specy.app` and on `sky-music.specy.app` alike, and a song's page links songs of both games. Each App named its own copy as the canonical one, so search engines saw two near-identical pages for every song and author, each claiming to be the original, and links to a song were split between them. Neither site's sitemap listed a song, or the library itself, and the library's list links only its first page: "Show more" is a button, which a crawler does not press.

We decided (the owner, 2026-12-29): **a song's page is canonical in the App of the game it was made for. The other App's copy stays, and names that page. Each App lists its own game's songs in a sitemap.**

## What was decided

- **A song's page** names, in its canonical link and in its structured data, its page on the canonical origin of its own game's App (`canonicalOriginOf`, from `game.json`). The path is the same on both.
- **`og:url` stays the App's own.** Some platforms open a shared link at it, and the person shared the song as this App shows it.
- **An author's page** stays each App's own, since each lists its own game's songs. Where the author has none of this game the page has an empty list, and is `noindex`; its links still count.
- **`/library`** stays each App's own, and its searches, filters and `?games=all` already name `/library` alone.
- **`/library/sitemap.xml`** lists the App's own game's songs, each with the day it last changed. The Worker writes it from the service's `public.songs.sitemap`, which gives only IDs, titles and dates, 5,000 at a time, and keeps it for an hour in each location. `robots.txt` names it beside `/sitemap.xml`, which now lists `/library`.
- **The songs with similar names** on a song's page are rendered on the server, so that crawlers go from one version of a song to the others.

## Considered and rejected

- **`noindex` on the other game's songs.** It keeps the copy out of search and loses what it earns: links to a noindexed page stop counting in time, and players share songs from both Apps. A canonical link gives those links to the page that is kept. The two together contradict each other.
- **A redirect to the other App.** A song of the other game is there to be played in this one, converted; a redirect would take that away.
- **Leaving both indexed.** The pages differ in the App's name alone, so a search engine would pick one of the two by itself, and not always the same one.
- **The songs in `/sitemap.xml`.** That file is written at build time, and would list the songs of the last release.
- **Reading the library's own list for the sitemap.** It gives 50 whole songs a page: a thousand songs would take twenty reads, one after the other, for three fields of each.

## Consequences

- A canonical link is a hint. A search engine that finds the two pages too different may index both, as before.
- A song made for Sky is not found as a Genshin page. Someone who searches for it with the other game's name reaches the Sky App, whose page is the same song.
- A new song is in the sitemap within about an hour. A song taken down leaves it within the same time, and its page answers 404 at once.
- Past 50,000 songs of one game the sitemap has to be split; the Worker logs an error when it is reached.
- If the Apps ever become one on a single origin, `PUBLIC_CANONICAL_ORIGIN` already makes every page name it, and the rule has nothing left to decide.
