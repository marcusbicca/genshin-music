/**
 * THE NOTES OF A RECORDING, for the audio-to-MIDI importer: runs @spotify/basic-pitch's model over
 * the samples, on the graphics card (TensorFlow.js's WebGL engine, its own first choice) and, where
 * that fails, again on WebAssembly.
 *
 * WebGL fails on some phones and drivers: the first shader does not compile or link, and nothing of
 * the recording can be read. WebAssembly gives the same notes with no graphics card, at about 0.4 s
 * for each second of sound on a desktop. TensorFlow.js's third engine, plain JavaScript, takes seven
 * times as long, which a phone would never finish; so it is no fallback here.
 *
 * What WebAssembly needs (the engine's code and a .wasm of about 400 kB) is fetched only once WebGL
 * has failed.
 */
import baseUrl from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url';
import simdUrl from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url';

type Library = Pick<typeof import('@spotify/basic-pitch'), 'BasicPitch'>;
type BasicPitch = InstanceType<Library['BasicPitch']>;

/** What the model hears, by time then by pitch: how sure it is that a note sounds, and that one starts. */
export interface Detected {
  readonly frames: number[][];
  readonly onsets: number[][];
}

interface Recording {
  /** One channel, at 22050 Hz. */
  readonly samples: Float32Array;
  readonly onProgress: (fraction: number) => void;
  /** Whether the notes are still wanted: asked before a failed detection starts over. */
  readonly wanted: () => boolean;
}

/** The library's class on WebAssembly, once WebGL has failed: kept for the page's next recordings. */
let onWebAssembly: Promise<Library['BasicPitch']> | null = null;

/** The notes of the recording, or null when they stopped being wanted. */
export async function detectNotes(
  library: Library,
  model: string,
  recording: Recording
): Promise<Detected | null> {
  if (onWebAssembly === null) {
    // Outside the try: a model that does not arrive is no failure of the engine's.
    const pitch = await open(library.BasicPitch, model);
    try {
      return await listen(pitch, recording);
    } catch (error) {
      if (!recording.wanted()) return null;
      console.warn('The notes could not be detected on WebGL: trying WebAssembly', error);
    }
  }
  onWebAssembly ??= loadOnWebAssembly(library).catch((error: unknown) => {
    // Not fetched, or not run: the next recording starts from WebGL again.
    onWebAssembly = null;
    throw error;
  });
  const OnWebAssembly = await onWebAssembly;
  if (!recording.wanted()) return null;
  return listen(await open(OnWebAssembly, model), recording);
}

async function open(Pitch: Library['BasicPitch'], model: string): Promise<BasicPitch> {
  const pitch = new Pitch(model);
  await pitch.model;
  return pitch;
}

async function listen(pitch: BasicPitch, { samples, onProgress }: Recording): Promise<Detected> {
  const frames: number[][] = [];
  const onsets: number[][] = [];
  await pitch.evaluateModel(
    samples,
    (f, o) => {
      frames.push(...f);
      onsets.push(...o);
    },
    onProgress
  );
  return { frames, onsets };
}

async function loadOnWebAssembly({ BasicPitch }: Library): Promise<Library['BasicPitch']> {
  // The same copy of TensorFlow.js as the library's own, which registered its engines there.
  const [{ env, setBackend }, { setWasmPaths }] = await Promise.all([
    import('@tensorflow/tfjs-core'),
    import('@tensorflow/tfjs-backend-wasm'),
  ]);
  // The third file, for several threads, needs a page isolated from other origins, which none is:
  // it is never fetched, but the engine starts only with a path for each of the three.
  env().set('WASM_HAS_MULTITHREAD_SUPPORT', false);
  setWasmPaths({
    'tfjs-backend-wasm.wasm': baseUrl,
    'tfjs-backend-wasm-simd.wasm': simdUrl,
    'tfjs-backend-wasm-threaded-simd.wasm': simdUrl,
  });
  if (!(await setBackend('wasm'))) throw new Error('TensorFlow.js could not start on WebAssembly');

  return class extends BasicPitch {
    /** Cut in windows by the plain engine, as WebAssembly's lacks a step of it; it only copies. */
    override async prepareData(samples: Float32Array) {
      await setBackend('cpu');
      try {
        return await super.prepareData(samples);
      } finally {
        await setBackend('wasm');
      }
    }

    /** Each window holds the page while it runs: the progress is let on screen between two. */
    override async evaluateSingleFrame(
      ...window: Parameters<BasicPitch['evaluateSingleFrame']>
    ): ReturnType<BasicPitch['evaluateSingleFrame']> {
      await new Promise((resolve) => setTimeout(resolve, 0));
      return super.evaluateSingleFrame(...window);
    }
  };
}
