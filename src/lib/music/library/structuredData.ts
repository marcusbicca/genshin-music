/**
 * What the Song Library's pages tell search engines and link previews about themselves, beside
 * PageMetadata's tags: a description cut to the length a result shows, and the schema.org payloads
 * (JSON-LD) of a song's page (MusicComposition), an author's profile (ProfilePage about a Person)
 * and the library's home (CollectionPage). Every address in them is absolute on the canonical
 * origin, as the blog's structured data has it, so that the subpath builds and the beta name the
 * same pages; a song's, and its author's beside it, on the origin of the App of the song's game,
 * as the page's canonical link has it (ADR-0032). They are written into the page by jsonLdScriptTag ($lib/seo), which escapes what
 * could close the script.
 */
import { absoluteUrl, canonicalOriginOf, withoutEmoji } from '$lib/seo';
import type { AuthorPage, LibrarySong, LibrarySongPage, PublicAuthor } from '../contract';
import { authorPageOf, LIBRARY_PATH, songPageOf } from './addresses';

/** About as long as a search result shows a description. */
export const DESCRIPTION_MAX = 160;

/**
 * A page's address, absolute on the canonical origin (or `origin`, another App's), its slug's letters
 * written as an address writes them.
 */
export function canonicalUrl(path: string, origin?: string): string {
  return absoluteUrl(encodeURI(path), origin);
}

/** A song's canonical address: its page in the App of the game it was made for, whichever App shows it. */
export function songUrl(
  song: Pick<LibrarySong, 'id' | 'title'> & { readonly facts: Pick<LibrarySong['facts'], 'game'> }
): string {
  return canonicalUrl(songPageOf(song), canonicalOriginOf(song.facts.game));
}

/**
 * `text` as a description: its lines flattened to one, the marks a description is written with
 * (headings, quotes, lists, bold, code) taken out, and cut after a whole word,
 * with an ellipsis, when it is longer than DESCRIPTION_MAX characters. '' for none.
 */
export function shortDescription(text: string | null): string {
  if (text === null) return '';
  const flat = text
    .split('\n')
    .map((line) => line.replace(/^\s*(?:#{1,6}|>+|[-*+]|\d+[.)])\s+/, ''))
    .join(' ')
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const characters = Array.from(flat);
  if (characters.length <= DESCRIPTION_MAX) return flat;
  const cut = characters.slice(0, DESCRIPTION_MAX - 1).join('');
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > DESCRIPTION_MAX / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** The name an author is shown by: their profile's, else their handle. */
function shownName(author: PublicAuthor): string {
  return author.displayName ?? `@${author.handle}`;
}

function personLd(author: PublicAuthor, origin?: string) {
  return {
    '@type': 'Person',
    name: shownName(author),
    alternateName: `@${author.handle}`,
    url: canonicalUrl(authorPageOf(author), origin),
  };
}

function day(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** schema.org MusicComposition for a song's page: the song as its author arranged it. */
export function songLd(page: LibrarySongPage, description: string, image?: string) {
  const song = page.song;
  // The author's page there lists this song; in the other App it may have none to show.
  const author = personLd(song.author, canonicalOriginOf(song.facts.game));
  return {
    '@context': 'https://schema.org',
    '@type': 'MusicComposition',
    name: withoutEmoji(song.title) || song.title,
    url: songUrl(song),
    ...(description !== '' && { description }),
    // The picture its link shows (./previewPicture.ts), as the page's own tags name it.
    ...(image !== undefined && { image: absoluteUrl(image) }),
    // The credit can name an artist or a source, without identifying a composer.
    ...(song.artist ? { creditText: song.artist, contributor: author } : { author }),
    datePublished: day(song.publishedAt),
    dateModified: day(song.updatedAt),
    ...(song.categories.length > 0 && { genre: song.categories }),
    ...(page.editedFrom !== null && { isBasedOn: editedFromLd(page.editedFrom) }),
    interactionStatistic: {
      '@type': 'InteractionCounter',
      interactionType: 'https://schema.org/DownloadAction',
      userInteractionCount: song.downloads,
    },
    ...(song.reviews.overall !== null && {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: song.reviews.overall,
        ratingCount: song.reviews.count,
        bestRating: 5,
        worstRating: 1,
      },
    }),
  };
}

function editedFromLd(song: LibrarySong) {
  return { '@type': 'MusicComposition', name: song.title, url: songUrl(song) };
}

/** schema.org ProfilePage for an author's profile, about the Person and their links' addresses. */
export function authorLd(
  author: AuthorPage['author'],
  description: string,
  sameAs: readonly string[],
  image?: string
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url: canonicalUrl(authorPageOf(author)),
    mainEntity: {
      ...personLd(author),
      ...(description !== '' && { description }),
      // The picture the profile's link shows (./previewPicture.ts), as the page's own tags name it.
      ...(image !== undefined && { image: absoluteUrl(image) }),
      ...(sameAs.length > 0 && { sameAs }),
    },
  };
}

/** schema.org CollectionPage for the library's home. */
export function libraryLd(name: string, description: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description,
    url: canonicalUrl(LIBRARY_PATH),
  };
}
