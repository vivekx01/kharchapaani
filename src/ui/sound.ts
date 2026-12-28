/** Short synthesised interface sounds. There are no audio files. */
let context: AudioContext | null = null;
let enabled = () => false;

export const setSoundCheck = (check: () => boolean): void => {
  enabled = check;
};

interface Note {
  type: OscillatorType;
  from: number;
  to?: number;
  glide?: number;
  gain: number;
  length: number;
  delay?: number;
}

const jitter = (v: number, amount = 0.06) => v * (1 + (Math.random() * 2 - 1) * amount);

function play(notes: Note[], vibration?: number | number[]): void {
  if (!enabled()) return;
  if (vibration) navigator.vibrate?.(vibration);
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    for (const n of notes) {
      const t = context.currentTime + (n.delay ?? 0);
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(jitter(n.from), t);
      if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, t + (n.glide ?? n.length));
      gain.gain.setValueAtTime(n.gain, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.length);
      osc.connect(gain).connect(context.destination);
      osc.start(t);
      osc.stop(t + n.length + 0.01);
    }
  } catch {
    // Sound is decoration. Never let it interrupt an action.
  }
}

export const sound = {
  thock: () => play([{ type: 'triangle', from: 190, to: 62, gain: 0.2, length: 0.06 }], 10),
  tick: () => play([{ type: 'sine', from: 1150, to: 420, gain: 0.12, length: 0.03 }], 6),
  clack: () =>
    play(
      [
        { type: 'square', from: 520, to: 140, gain: 0.08, length: 0.028 },
        { type: 'square', from: 780, to: 140, gain: 0.08, length: 0.028, delay: 0.032 },
      ],
      [8, 18, 12],
    ),
  chord: () =>
    play(
      [523.25, 659.25, 783.99, 1046.5].map((from, i) => ({
        type: 'sine' as const,
        from,
        gain: 0.1,
        length: 0.28,
        delay: i * 0.045,
      })),
      [12, 24, 18],
    ),
  whoosh: () => play([{ type: 'sine', from: 220, to: 480, gain: 0.06, length: 0.09 }]),
};
