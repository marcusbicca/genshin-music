/**
 * The sitemap of the Song Library's songs, at /library/sitemap.xml (ADR-0032): the page of every song
 * of the App's own game shown in the library, so that search engines find the songs the library's
 * first page does not link. The other game's songs are in the other App's, where their pages are
 * canonical. What it reads and keeps with is handed to it, so that every answer can be tried without
 * a Worker (src/routes/[library=library]/sitemap.xml/+server.ts gives it the Worker's own).
 *
 * Read from the service at most once an hour in each of Cloudflare's locations: a crawler asks for a
 * sitemap a few times a day, and a song taken down stays in it no longer than that.
 */
import { songUrl } from '$lib/music/library/structuredData';
import type { Game } from '$lib/music/contract';
import type { PublicRead } from '$lib/music/publicReads';
import { SITEMAP_ADDRESSES_MAX, sitemapAnswer, type SitemapEntry } from '$lib/sitemap';
import type { KeptAnswers } from './keptAnswers';

/** How long the sitemap is kept: an hour. */
export const SONG_SITEMAP_KEPT_SECONDS = 60 * 60;

/** A page of the service's read for a sitemap (`public.songs.sitemap`). */
export interface SitemapPage {
  readonly songs: readonly {
    readonly id: string;
    readonly title: string;
    readonly updatedAt: Date;
  }[];
  readonly next: string | null;
}

export interface SongSitemapPlace {
  readonly game: Game;
  /** Null where there is none: the development server. */
  readonly kept: KeptAnswers | null;
  /** The songs after `after`, or the first ones. */
  readSongs(after: string | undefined): Promise<PublicRead<SitemapPage>>;
  /** Work that goes on after the answer: the write to the cache. */
  later(work: Promise<unknown>): void;
}

/** No sitemap for now: a search engine keeps the one it had, and asks again. */
function unavailable(retryAfterSeconds: number | null): Response {
  return new Response('Service Unavailable', {
    status: 503,
    headers: {
      'cache-control': 'no-store',
      ...(retryAfterSeconds !== null && { 'retry-after': String(Math.ceil(retryAfterSeconds)) }),
    },
  });
}

/** The sitemap, asked at `address` (no query, so that none makes the service read it again). */
export async function answerSongSitemap(
  address: string,
  place: SongSitemapPlace
): Promise<Response> {
  let kept: Response | undefined;
  try {
    kept = await place.kept?.match(address);
  } catch (error) {
    console.warn('song sitemap: the cache was not read', error);
  }
  if (kept !== undefined) return kept;

  const entries: SitemapEntry[] = [];
  let after: string | undefined;
  do {
    const read = await place.readSongs(after);
    // Never in part: a song left out would look like one taken down.
    if (read.kind !== 'found')
      return unavailable(read.kind === 'limited' ? read.retryAfterSeconds : null);
    for (const { id, title, updatedAt } of read.value.songs)
      entries.push({
        address: songUrl({ id, title, facts: { game: place.game } }),
        changed: updatedAt.toISOString().slice(0, 10),
      });
    after = read.value.next ?? undefined;
  } while (after !== undefined && entries.length < SITEMAP_ADDRESSES_MAX);
  if (after !== undefined || entries.length > SITEMAP_ADDRESSES_MAX)
    console.error('song sitemap: more songs than one sitemap holds; it has to be split');

  const answer = sitemapAnswer(entries.slice(0, SITEMAP_ADDRESSES_MAX), {
    'cache-control': `public, max-age=${SONG_SITEMAP_KEPT_SECONDS}`,
  });
  if (place.kept !== null) {
    const copy = answer.clone();
    place.later(
      place.kept
        .put(address, copy)
        .catch((error: unknown) => console.warn('song sitemap: the cache was not written', error))
    );
  }
  return answer;
}
