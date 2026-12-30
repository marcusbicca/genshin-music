/**
 * The songs a Published Song's page leads to, in one read (the service's `public.songs.related`):
 * "Songs with similar names", the other versions of the song by their titles, and "More by", its
 * author's others. The service gives a song in one of the two lists at most, and in neither what the
 * page lists already. The server reads them with the song as it renders the page (./serverPages.ts),
 * so that search engines follow their links, and the browser, taking the page over, has them in the
 * page; a song's page opened inside the App afterwards reads them itself (SongPage). Both ask with the
 * same input, so that the browser's first load is answered with what the server read.
 */
import type { LibrarySong, RelatedSongs } from '../contract';

/** The read of the songs related to `song`: with its title and its author, which the page has. */
export function relatedInput(song: Pick<LibrarySong, 'id' | 'title' | 'author'>) {
  return { id: song.id, title: song.title, author: song.author.id };
}

/** The songs related to the song `song`, as last read. */
export interface RelatedRead extends RelatedSongs {
  readonly song: string;
}
