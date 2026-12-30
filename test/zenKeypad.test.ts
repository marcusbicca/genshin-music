import {flushSync, mount, unmount} from 'svelte'
import {afterEach, beforeEach, describe, expect, it} from 'vite-plus/test'

// The Zen Keyboard's keys (ZenKeypad.svelte) as the instrument changes. Its notes used to come from
// a store filled a moment after the instrument changed, so for that moment the previous instrument's
// keys were drawn with the new one's labels: going to an instrument with fewer keys, the keys past
// its end had none, and the page went down (production's first Error Reports, 2026-12-28).

import ZenKeypad from '../src/lib/components/pages/ZenKeyboard/ZenKeypad.svelte'
import {Instrument} from '../src/lib/audio/Instrument.svelte'
import {NOTE_NAME_TYPES} from '../src/lib/core/legacyConfig'
import {reactiveProps} from './signals.svelte'
import {INSTRUMENTS} from './imports'

const bySize = INSTRUMENTS.map((name) => new Instrument(name)).sort((a, b) => a.notes.length - b.notes.length)
const smallest = bySize[0]
const biggest = bySize[bySize.length - 1]

let target: HTMLDivElement
let mounted: ReturnType<typeof mount> | null = null

beforeEach(() => {
    target = document.createElement('div')
    document.body.append(target)
})

afterEach(() => {
    if (mounted !== null) unmount(mounted)
    mounted = null
    target.remove()
})

const keys = () => target.querySelector('.zen-keyboard')!.childElementCount

describe('the keys as the instrument changes', () => {
    it('has instruments of different sizes to change between', () => {
        expect(smallest.notes.length).toBeLessThan(biggest.notes.length)
    })

    it.each(NOTE_NAME_TYPES)('draws the new instrument with "%s" names, smaller and bigger', (noteNameType) => {
        const props = reactiveProps({
            instrument: biggest,
            pitch: 'C' as const,
            scale: 100,
            noteNameType,
            keySpacing: 0,
            verticalOffset: 0,
            onNoteClick: () => {},
        })
        mounted = mount(ZenKeypad, {target, props})
        flushSync()
        expect(keys()).toBe(biggest.notes.length)
        props.instrument = smallest
        flushSync()
        expect(keys()).toBe(smallest.notes.length)
        props.instrument = biggest
        flushSync()
        expect(keys()).toBe(biggest.notes.length)
    })

    it.each(NOTE_NAME_TYPES)('has no "%s" name for a key past the end', (noteNameType) => {
        expect(smallest.getNoteText(biggest.notes.length - 1, noteNameType, 'C')).toBe('')
    })
})
