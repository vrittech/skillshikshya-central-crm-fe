/**
 * A short two-note alert sound, made in the browser (no sound file).
 *
 * Browsers only play sound after the person has clicked or typed on the
 * page once. `primeChime` gets the sound ready on that first click, so a
 * later alert can play even while the tab is in the background. If the
 * page has had no click yet, the sound waits for the first one.
 */
import { audioContext } from "@/lib/audio-waveform";

let ctx: AudioContext | null = null;
let waiting = false;

function context(): AudioContext | null {
  ctx ??= audioContext();
  return ctx;
}

function tones(ac: AudioContext) {
  const start = ac.currentTime + 0.02;
  // Two rising notes, played twice.
  [0, 0.7].forEach((offset) => {
    [
      { freq: 659.25, at: 0 },
      { freq: 880, at: 0.18 },
    ].forEach(({ freq, at }) => {
      const t = start + offset + at;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  });
}

function onFirstGesture(run: () => void) {
  const go = () => {
    window.removeEventListener("pointerdown", go);
    window.removeEventListener("keydown", go);
    run();
  };
  window.addEventListener("pointerdown", go);
  window.addEventListener("keydown", go);
}

/** Call once when the app loads: readies the sound on the first click or key. */
export function primeChime() {
  onFirstGesture(() => void context()?.resume().catch(() => undefined));
}

export function playChime() {
  const ac = context();
  if (!ac) return;
  if (ac.state === "running") {
    tones(ac);
    return;
  }
  void ac
    .resume()
    .then(() => {
      if (ac.state === "running") tones(ac);
      else throw new Error("not allowed yet");
    })
    .catch(() => {
      if (waiting) return;
      waiting = true;
      onFirstGesture(() => {
        waiting = false;
        void ac.resume().then(() => tones(ac)).catch(() => undefined);
      });
    });
}
