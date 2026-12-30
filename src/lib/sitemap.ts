/**
 * A sitemap as search engines read one (sitemaps.org), for the App's two: the pages' (/sitemap.xml,
 * written at build time) and the Song Library's songs' (/library/sitemap.xml, written as it is asked).
 */

/** The most addresses one sitemap may hold. */
export const SITEMAP_ADDRESSES_MAX = 50_000;

/** A page: its address, absolute, and the day it last changed, YYYY-MM-DD, where that is known. */
export interface SitemapEntry {
  readonly address: string;
  readonly changed?: string | undefined;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function urlOf({ address, changed }: SitemapEntry): string {
  return [
    '  <url>',
    `    <loc>${escapeXml(address)}</loc>`,
    ...(changed === undefined ? [] : [`    <lastmod>${changed}</lastmod>`]),
    '  </url>',
  ].join('\n');
}

export function sitemapXml(entries: readonly SitemapEntry[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(urlOf).join('\n')}
</urlset>`;
}

export function sitemapAnswer(
  entries: readonly SitemapEntry[],
  headers: Readonly<Record<string, string>> = {}
): Response {
  return new Response(sitemapXml(entries), {
    headers: { 'Content-Type': 'application/xml', ...headers },
  });
}
