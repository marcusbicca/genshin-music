/**
 * Cloudflare's cache of the Worker's own answers, by address: apart in each location, and gone when
 * the answer's `cache-control` says so. For what is worth keeping between requests: the pictures of
 * link previews (./previewAnswer.ts) and the songs' sitemap (./songSitemap.ts).
 */
export interface KeptAnswers {
  match(address: string): Promise<Response | undefined>;
  put(address: string, answer: Response): Promise<void>;
}

/** The cache, where the Worker has one: not on the development server, and without effect at a workers.dev address. */
export function keptAnswers(): KeptAnswers | null {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  if (cache === undefined) return null;
  return {
    match: (address) => cache.match(new Request(address)),
    put: (address, answer) => cache.put(new Request(address), answer),
  };
}
