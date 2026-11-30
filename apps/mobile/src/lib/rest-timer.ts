import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Vibration } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Rest lengths offered after a set (seconds); 0 = no automatic rest. */
export const REST_CHOICES = [0, 15, 30, 45, 60, 90, 120, 180] as const;

interface RestState {
  /** Chosen rest after each finished set (remembered on the device). */
  seconds: number;
  /** When the running rest ends (ms epoch); null = no rest running. */
  endsAt: number | null;
  /** Length of the running rest, for the progress bar. */
  total: number;
  setSeconds(s: number): void;
  /** Called from the tap that ticks a set: starts the rest (and unlocks sound on iPhone). */
  start(): void;
  add(delta: number): void;
  stop(): void;
}

export const useRestTimer = create<RestState>()(
  persist(
    (set, get) => ({
      seconds: 90,
      endsAt: null,
      total: 0,
      setSeconds: (seconds) => set({ seconds }),
      start: () => {
        const { seconds } = get();
        if (!seconds) return;
        unlockSound();
        set({ endsAt: Date.now() + seconds * 1000, total: seconds });
      },
      add: (delta) => {
        const { endsAt, total } = get();
        if (!endsAt) return;
        const next = Math.max(Date.now() + 1000, endsAt + delta * 1000);
        set({ endsAt: next, total: Math.max(total + delta, 1) });
      },
      stop: () => set({ endsAt: null, total: 0 }),
    }),
    {
      name: 'metis.rest',
      storage: createJSONStorage(() => AsyncStorage),
      // Only the chosen length is remembered; a running rest belongs to this workout.
      partialize: (s) => ({ seconds: s.seconds }),
    },
  ),
);

// ── Sound ─────────────────────────────────────────────────────────────────────
// Web Audio tones: no sound file to download, works offline. iPhone only allows sound after a
// tap, so the context is created/resumed in the tap that starts the rest.
type AudioCtx = {
  state: string;
  currentTime: number;
  destination: unknown;
  resume(): Promise<void>;
  createOscillator(): {
    type: string;
    frequency: { value: number };
    connect(n: unknown): void;
    start(t: number): void;
    stop(t: number): void;
  };
  createGain(): {
    gain: {
      setValueAtTime(v: number, t: number): void;
      exponentialRampToValueAtTime(v: number, t: number): void;
    };
    connect(n: unknown): void;
  };
};
let ctx: AudioCtx | null = null;

function unlockSound() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const w = window as unknown as {
      AudioContext?: new () => AudioCtx;
      webkitAudioContext?: new () => AudioCtx;
    };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

/** Rest is over: three short rising beeps and a vibration (where the phone allows it). */
export function restDoneSignal() {
  try {
    Vibration.vibrate(Platform.OS === 'web' ? [200, 100, 200] : 400);
  } catch {
    // Not every browser can vibrate (iPhone cannot); the sound still plays.
  }
  if (!ctx) return;
  const t0 = ctx.currentTime;
  [880, 988, 1175].forEach((hz, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = 'sine';
    osc.frequency.value = hz;
    const t = t0 + i * 0.22;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain);
    gain.connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  });
}
