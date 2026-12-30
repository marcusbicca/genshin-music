// @vitest-environment node
import {render} from 'svelte/server'
import {beforeEach, describe, expect, it, vi} from 'vite-plus/test'

// What every page tells search engines of its address (src/lib/components/shell/RootMetadata.svelte):
// its canonical address, the one a shared link opens, and whether it is left out of search.

const at = vi.hoisted(() => ({page: {url: new URL('https://app.example/'), data: {} as App.PageData}}))
vi.mock('$app/state', () => at)
vi.mock('$app/paths', () => ({resolve: (path: string) => path, asset: (file: string) => `/${file}`}))

import RootMetadata from '../src/lib/components/shell/RootMetadata.svelte'
import {CANONICAL_ORIGIN, canonicalOriginOf} from '../src/lib/seo'
import {game} from '$game'

const OTHER_ORIGIN = canonicalOriginOf(game.id === 'sky' ? 'genshin' : 'sky')

function headAt(path: string, data: App.PageData = {}) {
    at.page.url = new URL(path, 'https://app.example')
    at.page.data = data
    const {head} = render(RootMetadata)
    const one = (pattern: RegExp) => pattern.exec(head)?.[1] ?? null
    return {
        canonical: one(/<link rel="canonical" href="([^"]*)"/),
        opened: one(/<meta property="og:url" content="([^"]*)"/),
        robots: one(/<meta name="robots" content="([^"]*)"/),
    }
}

beforeEach(() => { at.page.data = {} })

describe('a page\'s head', () => {
    it('names its own address on the App\'s canonical origin, its query left out', () => {
        const own = `${CANONICAL_ORIGIN}/library`
        expect(headAt('/library?games=all')).toEqual({canonical: own, opened: own, robots: null})
    })

    it('names the other App\'s page of a song that belongs there, and still opens in this one when it is shared', () => {
        const path = '/library/song/song00000000000001/moonlit-path'
        expect(headAt(`${path}?from=share`, {inSearch: {canonicalOrigin: OTHER_ORIGIN}})).toEqual({
            canonical: `${OTHER_ORIGIN}${path}`,
            opened: `${CANONICAL_ORIGIN}${path}`,
            robots: null,
        })
    })

    it('is left out of search for a page that says so, as for the pages that are not content', () => {
        expect(headAt('/library/author/profile-ben-00000001/ben', {inSearch: {noindex: true}}).robots).toBe('noindex')
        expect(headAt('/backup').robots).toBe('noindex')
        expect(headAt('/composer').robots).toBeNull()
    })
})
