import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {afterEach, describe, expect, it, vi} from 'vite-plus/test'
import {answerSongSitemap, SONG_SITEMAP_KEPT_SECONDS, type SitemapPage, type SongSitemapPlace} from '../src/lib/server/songSitemap'
import {SITEMAP_ADDRESSES_MAX, sitemapXml} from '../src/lib/sitemap'
import {CANONICAL_ORIGIN} from '../src/lib/seo'
import type {PublicRead} from '../src/lib/music/publicReads'
import {game as currentGame} from '$game'

// The sitemap of the Song Library's songs (src/lib/server/songSitemap.ts), /library/sitemap.xml: what
// it lists, what it reads of the service, and what it answers when the service does not.

const GAME = currentGame.id === 'sky' ? 'sky' : 'genshin'
const ADDRESS = 'https://app.example/library/sitemap.xml'
const song = (n: number, title: string) => ({id: `song${String(n).padStart(14, '0')}`, title, updatedAt: new Date('2026-12-20T23:59:00Z')})

/** A place whose service answers `pages` one after the other, and whose cache keeps in a map. */
function place(pages: readonly PublicRead<SitemapPage>[], more: Partial<SongSitemapPlace> = {}) {
    const asked: (string | undefined)[] = []
    const held = new Map<string, Response>()
    const work: Promise<unknown>[] = []
    const at: SongSitemapPlace = {
        game: GAME,
        kept: {
            match: async address => held.get(address)?.clone(),
            put: async (address, answer) => void held.set(address, answer),
        },
        async readSongs(after) {
            asked.push(after)
            return pages[asked.length - 1] ?? {kind: 'unavailable'}
        },
        later: promise => void work.push(promise),
        ...more,
    }
    return {at, asked, held, settled: () => Promise.all(work)}
}

const found = (songs: SitemapPage['songs'], next: string | null = null): PublicRead<SitemapPage> => ({kind: 'found', value: {songs, next}})

afterEach(() => { vi.restoreAllMocks() })

describe('the songs\' sitemap', () => {
    it('lists every song\'s page at its canonical address with the day it last changed, read a page of songs at a time', async () => {
        const {at, asked} = place([found([song(1, 'Moonlit Path'), song(2, '月光 & <Serenade>')], 'song00000000000002'), found([song(3, '!!!')])])
        const answer = await answerSongSitemap(ADDRESS, at)
        expect(answer.status).toBe(200)
        expect(answer.headers.get('content-type')).toBe('application/xml')
        const xml = await answer.text()
        const read = new DOMParser().parseFromString(xml, 'application/xml')
        expect(read.querySelector('parsererror')).toBeNull()
        expect([...read.querySelectorAll('loc')].map(loc => loc.textContent)).toEqual([
            `${CANONICAL_ORIGIN}/library/song/song00000000000001/moonlit-path`,
            `${CANONICAL_ORIGIN}/library/song/song00000000000002/%E6%9C%88%E5%85%89-serenade`,
            `${CANONICAL_ORIGIN}/library/song/song00000000000003`,
        ])
        expect([...read.querySelectorAll('lastmod')].map(day => day.textContent)).toEqual(['2026-12-20', '2026-12-20', '2026-12-20'])
        expect(asked).toEqual([undefined, 'song00000000000002'])
    })

    it('is kept for an hour under its address, and then reads nothing', async () => {
        const {at, asked, settled} = place([found([song(1, 'One')])])
        const first = await answerSongSitemap(ADDRESS, at)
        await settled()
        expect(first.headers.get('cache-control')).toBe(`public, max-age=${SONG_SITEMAP_KEPT_SECONDS}`)
        const again = await answerSongSitemap(ADDRESS, at)
        expect(await again.text()).toBe(await first.text())
        expect(asked).toHaveLength(1)
    })

    it('is never given in part, nor kept, when the service stops answering: 503, with when to ask again at its limit', async () => {
        const stopped = place([found([song(1, 'One')], 'song00000000000001'), {kind: 'unavailable'}])
        const answer = await answerSongSitemap(ADDRESS, stopped.at)
        expect(answer.status).toBe(503)
        expect(answer.headers.get('cache-control')).toBe('no-store')
        expect(stopped.held.size).toBe(0)
        const limited = await answerSongSitemap(ADDRESS, place([{kind: 'limited', retryAfterSeconds: 60}]).at)
        expect(limited.status).toBe(503)
        expect(limited.headers.get('retry-after')).toBe('60')
    })

    it('is answered with no cache, and when the cache fails', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        expect((await answerSongSitemap(ADDRESS, place([found([])], {kept: null}).at)).status).toBe(200)
        const broken = place([found([])], {kept: {match: async () => { throw new Error('down') }, put: async () => { throw new Error('down') }}})
        expect((await answerSongSitemap(ADDRESS, broken.at)).status).toBe(200)
        await broken.settled()
    })

    it('holds no more than a sitemap may, and says so', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        const page = found(Array.from({length: SITEMAP_ADDRESSES_MAX}, (_, n) => song(n, 'S')), 'song00000000049999')
        const {at, asked} = place([page, page])
        const xml = await (await answerSongSitemap(ADDRESS, at)).text()
        expect(xml.split('<loc>').length - 1).toBe(SITEMAP_ADDRESSES_MAX)
        expect(asked).toHaveLength(1)
        expect(error).toHaveBeenCalledOnce()
    })
})

describe('the App\'s robots.txt', () => {
    it('names both its sitemaps, on its canonical origin', () => {
        const robots = readFileSync(join(__dirname, '..', 'src', 'lib', 'games', GAME, 'static', 'robots.txt'), 'utf8')
        expect([...robots.matchAll(/^Sitemap: (.*)$/gm)].map(([, address]) => address)).toEqual([
            `${CANONICAL_ORIGIN}/sitemap.xml`,
            `${CANONICAL_ORIGIN}/library/sitemap.xml`,
        ])
    })
})

describe('a sitemap', () => {
    it('gives no day for a page that knows none, and is a sitemap with no page in it', () => {
        expect(sitemapXml([{address: 'https://app.example/a'}])).not.toContain('lastmod')
        expect(sitemapXml([])).toContain('<urlset')
    })
})
