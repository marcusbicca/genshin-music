import { describe, expect, it } from 'vite-plus/test';
import { PITCHES } from '../src/lib/core/sharedConfig';
import {
  countOffScale,
  suggestOctaveOnScale,
  suggestSongScale,
} from '../src/lib/core/Songs/midiImport';

const notes = (...midi: number[]) => midi.map((value) => ({ midi: value }));

describe('one scale for the whole song', () => {
  it('counts the notes outside a major scale', () => {
    // C major: C D E F G A B; C# and F# are outside it
    expect(countOffScale(notes(60, 61, 62, 66, 67), 'C', PITCHES)).toBe(2);
    expect(countOffScale(notes(61, 66), 'A', PITCHES)).toBe(0);
  });

  it('picks the scale that holds every track together, not each track on its own', () => {
    // A melody from E to E with no D fits E major alone, and a bass with D but no G# fits D major
    // alone; together they only fit A major, which is the song's scale
    const melody = notes(64, 66, 68, 69, 71, 73, 76, 88);
    const bass = notes(50, 52, 54, 57, 59, 61, 62);
    expect(suggestSongScale([melody, bass], 'C', PITCHES)).toEqual({ pitch: 'A', offScale: 0 });
  });

  it('keeps the file key on a tie', () => {
    // C D E G A sit in both C major and G major
    expect(suggestSongScale([notes(60, 62, 64, 67, 69)], 'G', PITCHES).pitch).toBe('G');
  });

  it('chooses the octave counting what a range extension can take on the same scale', () => {
    // a piano part higher than Piano's 15 buttons: one octave down, its top goes to Winter Piano
    const part = notes(81, 83, 85, 86, 88, 90, 93, 95, 97);
    const alone = suggestOctaveOnScale(part, ['Piano'], 'A');
    const withExtension = suggestOctaveOnScale(part, ['Piano', 'WinterPiano'], 'A');
    expect(withExtension.unplayable).toBeLessThanOrEqual(alone.unplayable);
    expect(withExtension.unplayable).toBe(0);
  });
});
