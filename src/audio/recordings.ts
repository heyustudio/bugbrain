import { assetUrl } from '../assets';
import type { CanopyLevelSpec } from '../game/types';

// Trim in dB relative to the shipped MP3s. Music sits around -27 LUFS,
// the forest around -37, and the short owl call around -25.
const trim = {
  menu: -7.4, opening: -7.3, reunion: -11.5,
  morning: -10.8, day: -16.2, night: -13,
  owl: -13.2,
};

type Recording = keyof typeof trim;
export type Background = Exclude<Recording, 'owl'>;

export const forest: Record<CanopyLevelSpec['scenery'], Background> = {
  glade: 'morning', brook: 'morning', hollow: 'day', canopy: 'day', twilight: 'night',
};

export async function loadRecording(ctx: BaseAudioContext, name: Recording, signal?: AbortSignal) {
  const response = await fetch(assetUrl(`assets/audio/${name}.mp3`), { signal });
  if (!response.ok) throw new Error(`Audio ${name}: ${response.status}`);
  return ctx.decodeAudioData(await response.arrayBuffer());
}

export function playRecording(output: GainNode, name: Recording, buffer: AudioBuffer) {
  const ctx = output.context;
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  const volume = 10 ** (trim[name] / 20);
  source.buffer = buffer;
  source.loop = name !== 'owl';
  if (name === 'morning' || name === 'day' || name === 'night') {
    // Each crossfaded forest loop repeats its first half-second at the end.
    // Loop inside that overlap to skip encoder padding on both sides.
    source.loopStart = .13;
    source.loopEnd = source.loopStart + 56;
  }
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(volume, ctx.currentTime, source.loop ? .1 : .004);
  source.connect(gain).connect(output);
  source.start(0, source.loopStart);
  return () => {
    gain.gain.setTargetAtTime(0, ctx.currentTime, .06);
    source.stop(ctx.currentTime + .4);
  };
}
