import {afterEach, beforeEach, describe, expect, it, vi} from 'vite-plus/test'

// The audio-to-MIDI importer's detection ($lib/audio/noteDetection): on WebGL, and again on
// WebAssembly where WebGL fails (production's Error Reports of 2026-12-28: "Failed to compile
// fragment shader."). TensorFlow.js and the library are stand-ins; what is under test is which
// engine is asked, when, and what is kept of a detection that failed half way.

const tf = vi.hoisted(() => ({engines: [] as string[], starts: true}))

vi.mock('@tensorflow/tfjs-core', () => ({
    env: () => ({set: () => {}}),
    setBackend: async (name: string) => {
        tf.engines.push(name)
        return tf.starts
    },
}))
vi.mock('@tensorflow/tfjs-backend-wasm', () => ({
    //as strict as the real one: a map must name all three files, the unused one too
    setWasmPaths: (paths: Record<string, string>) => {
        for (const file of ['tfjs-backend-wasm', 'tfjs-backend-wasm-simd', 'tfjs-backend-wasm-threaded-simd'])
            if (!paths[`${file}.wasm`]) throw new Error(`no entries found for ${file}.wasm`)
    },
}))

type Detection = typeof import('../src/lib/audio/noteDetection')
let detectNotes: Detection['detectNotes']

/** What each run of the model does, in order: gives a window's notes, then ends or throws. */
let runs: (Error | null)[]
let ran: number
let model: Promise<unknown>

class BasicPitch {
    model = model
    async prepareData() {
        return []
    }
    async evaluateSingleFrame() {
        return []
    }
    async evaluateModel(_samples: Float32Array, onComplete: (f: number[][], o: number[][]) => void) {
        const failure = runs[ran++]
        await this.prepareData()
        onComplete([[ran]], [[ran]])
        if (failure) throw failure
    }
}
const library = {BasicPitch} as unknown as Parameters<Detection['detectNotes']>[0]
const recording = (wanted = () => true) => ({samples: new Float32Array(1), onProgress: () => {}, wanted})
const shader = () => new Error('Failed to compile fragment shader.')

beforeEach(async () => {
    tf.engines = []
    tf.starts = true
    runs = []
    ran = 0
    model = Promise.resolve({})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    //what is kept for the page's next recordings starts empty
    vi.resetModules()
    detectNotes = (await import('../src/lib/audio/noteDetection')).detectNotes
})

afterEach(() => vi.restoreAllMocks())

describe('detecting the notes of a recording', () => {
    it('stays on WebGL where it works', async () => {
        runs = [null]
        expect(await detectNotes(library, 'model', recording())).toEqual({frames: [[1]], onsets: [[1]]})
        expect(tf.engines).toEqual([])
    })

    it('starts over on WebAssembly where WebGL fails, with nothing kept of the first try', async () => {
        runs = [shader(), null]
        expect(await detectNotes(library, 'model', recording())).toEqual({frames: [[2]], onsets: [[2]]})
        //the windows are cut by the plain engine, the model run by WebAssembly
        expect(tf.engines).toEqual(['wasm', 'cpu', 'wasm'])
    })

    it('asks WebGL no second time for the next recording', async () => {
        runs = [shader(), null, null]
        await detectNotes(library, 'model', recording())
        await detectNotes(library, 'model', recording())
        expect(ran).toBe(3)
    })

    it('throws what WebAssembly throws, and starts from WebGL again when it could not start', async () => {
        runs = [shader(), null]
        tf.starts = false
        await expect(detectNotes(library, 'model', recording())).rejects.toThrow('could not start on WebAssembly')
        expect(await detectNotes(library, 'model', recording())).toEqual({frames: [[2]], onsets: [[2]]})
    })

    it('throws a model that does not arrive, without another engine', async () => {
        model = Promise.reject(new TypeError('Failed to fetch'))
        model.catch(() => {})
        await expect(detectNotes(library, 'model', recording())).rejects.toThrow('Failed to fetch')
        expect(tf.engines).toEqual([])
    })

    it('does not start over once the notes are not wanted', async () => {
        runs = [shader()]
        expect(await detectNotes(library, 'model', recording(() => false))).toBeNull()
        expect(tf.engines).toEqual([])
    })
})
