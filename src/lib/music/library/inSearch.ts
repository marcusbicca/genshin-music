/**
 * What the Song Library's pages tell search engines where the two games' Apps serve the same page
 * (ADR-0032). Every Published Song and every author has a page in both Apps, at the same path, and
 * each App used to name its own copy as the canonical one, so the two competed. Now:
 *
 * - a song's page is canonical in the App of the game it was made for. The other App's copy stays, for
 *   the people who open the song there, and names that page, so links to either count for one. It is
 *   never noindex: that would drop the links, and says the opposite of the canonical link beside it.
 * - an author's page is each App's own, as it lists that game's songs. Where the author has none of
 *   this game its list is empty, and it is left out of search.
 *
 * The routes' loads give this with the page (App.PageData, `inSearch`), and RootMetadata writes it.
 */
import { canonicalOriginOf } from '$lib/seo';
import type { AuthorPage, LibrarySong } from '../contract';

export interface PageInSearch {
  /** The origin of the App whose copy of the page search engines should know; this App's when left out. */
  readonly canonicalOrigin?: string;
  /** Kept out of search results; its links still count. */
  readonly noindex?: true;
}

/** A Published Song's page: known by its page in the App of its own game. */
export function songInSearch(song: Pick<LibrarySong, 'facts'>): PageInSearch {
  return { canonicalOrigin: canonicalOriginOf(song.facts.game) };
}

/**
 * An author's page, `author` as read for this App's game with no filter (authorQueryOf with
 * EMPTY_VIEW), so that `songs` counts the author's songs of this game.
 */
export function authorInSearch(author: Pick<AuthorPage['author'], 'songs'>): PageInSearch {
  return author.songs === 0 ? { noindex: true } : {};
}
