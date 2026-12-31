let audio;

// A soft plucked note. Browsers allow sound only after a click, which is when this runs.
export function playNote(frequency) {
  try {
    audio ??= new AudioContext();
    const now = audio.currentTime, gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    gain.connect(audio.destination);
    const tone = audio.createOscillator();
    tone.type = 'triangle';
    tone.frequency.value = frequency;
    tone.connect(gain);
    tone.start(now);
    tone.stop(now + 1.2);
  } catch { /* No sound is fine. */ }
}

export const wantsMotion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
