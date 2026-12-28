import type { SoundLevel } from '../core/types';

/** Short synthesised interface sounds, tuned for phone speakers. There are no audio files. */
const VOLUME: Record<SoundLevel, number> = { soft: 0.45, crisp: 0.8, loud: 1.25 };
let context: AudioContext | null = null;
let output: GainNode;
let hiss: AudioBuffer;
let level: () => SoundLevel | null = () => null;

/** `current` returns the loudness to play at, or null for silence. */
export const setSoundLevel = (current: typeof level): void => {
  level = current;
};

interface Note {
  type: OscillatorType;
  from: number;
  to?: number;
  gain: number;
  length: number;
  delay?: number;
}

interface Noise {
  frequency: number;
  q: number;
  gain: number;
  length: number;
}

function engine(): AudioContext {
  if (!context) {
    context = new AudioContext();
    output = context.createGain();
    // Keeps loud presses from distorting small speakers.
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.12;
    output.connect(compressor).connect(context.destination);
    hiss = context.createBuffer(1, Math.floor(context.sampleRate * 0.12), context.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (context.state === 'suspended') void context.resume();
  return context;
}

function play(notes: Note[], vibration?: number | number[], noise?: Noise): void {
  const loudness = level();
  if (!loudness) return;
  if (vibration) navigator.vibrate?.(vibration);
  try {
    const ctx = engine();
    output.gain.value = VOLUME[loudness];
    const start = ctx.currentTime + 0.002;
    const fade = (gain: number, t: number, length: number) => {
      const node = ctx.createGain();
      node.gain.setValueAtTime(gain, t);
      node.gain.exponentialRampToValueAtTime(0.001, t + length);
      node.connect(output);
      return node;
    };
    if (noise) {
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      source.buffer = hiss;
      filter.type = 'bandpass';
      filter.frequency.value = noise.frequency;
      filter.Q.value = noise.q;
      source.connect(filter).connect(fade(noise.gain, start, noise.length));
      source.start(start);
      source.stop(start + noise.length + 0.006);
    }
    for (const n of notes) {
      const t = start + (n.delay ?? 0);
      const osc = ctx.createOscillator();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.from, t);
      if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, t + n.length);
      osc.connect(fade(n.gain, t, n.length));
      osc.start(t);
      osc.stop(t + n.length + 0.006);
    }
  } catch {
    // Sound is decoration. Never let it interrupt an action.
  }
}

export const sound = {
  /** A calculator key, or anything saved. */
  thock: () =>
    play([{ type: 'triangle', from: 760, to: 240, gain: 0.55, length: 0.048 }], 8, {
      frequency: 2200,
      q: 1.4,
      gain: 0.55,
      length: 0.018,
    }),
  /** A navigation key latching. Each one is pitched slightly higher. */
  latch: (index: number) => {
    const pitch = 1 + index * 0.04;
    play(
      [
        { type: 'triangle', from: 520 * pitch, to: 170, gain: 0.68, length: 0.064, delay: 0.03 },
        { type: 'sine', from: 1720 * pitch, to: 1320, gain: 0.32, length: 0.055, delay: 0.03 },
      ],
      [14, 16, 8],
      { frequency: 2400, q: 1.8, gain: 0.45, length: 0.016 },
    );
  },
  /** The big + button. */
  plunger: () =>
    play([{ type: 'triangle', from: 420, to: 150, gain: 0.75, length: 0.09 }], [18, 12, 10], {
      frequency: 1650,
      q: 2,
      gain: 0.58,
      length: 0.024,
    }),
  tick: () => play([{ type: 'sine', from: 1150, to: 420, gain: 0.16, length: 0.03 }], 6),
  chord: () =>
    play(
      [523.25, 659.25, 783.99, 1046.5].map((from, i) => ({
        type: 'sine' as const,
        from,
        gain: 0.14,
        length: 0.28,
        delay: i * 0.045,
      })),
      [12, 24, 18],
    ),
};
