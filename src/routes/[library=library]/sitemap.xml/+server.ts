/**
 * The sitemap of the Song Library's songs, which robots.txt names beside the pages' own
 * (src/routes/sitemap.xml): $lib/server/songSitemap.ts decides the answer; this gives it the
 * service's read, through its binding, and Cloudflare's cache. There only where the library is, and
 * answered by the Worker, since the songs change with no build.
 */
import type { RequestHandler } from './$types';
import { game } from '$game';
import { IS_BETA } from '$lib/env';
import { musicGameOf } from '$lib/music/accountView';
import { musicPublicContract, pagesReader, readPublic } from '$lib/music/publicReads';
import { keptAnswers } from '$lib/server/keptAnswers';
import { answerSongSitemap } from '$lib/server/songSitemap';
import { afterAnswer } from '$lib/server/workerEnv';
import { sitemapAnswer } from '$lib/sitemap';

export const prerender = false;

export const GET: RequestHandler = ({ url, fetch }) => {
  const appGame = musicGameOf(game.id);
  // Beta is noindex: its sitemap is empty, as its pages' own is.
  if (IS_BETA || appGame === null) return sitemapAnswer([]);
  const { songs } = pagesReader(fetch);
  return answerSongSitemap(`${url.origin}${url.pathname}`, {
    game: appGame,
    kept: keptAnswers(),
    readSongs: (after) =>
      readPublic(
        songs.sitemap({ game: appGame, ...(after !== undefined && { after }) }),
        musicPublicContract.songs.sitemap
      ),
    later: afterAnswer,
  });
};
