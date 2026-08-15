export const SOUND_OPTIONS = Object.freeze([
  { id: "xrexs", label: "XREXS-style double beep", description: "Piercing high beep–beep; the default." },
  { id: "classic", label: "Classic digital beeps", description: "Familiar mid-high timer beeps." },
  { id: "gentle", label: "Gentle chime", description: "Soft, rounded ascending notes." },
  { id: "bell", label: "Clear bell", description: "A bright bell with a longer decay." },
  { id: "marimba", label: "Wooden marimba", description: "Warm, short percussive notes." },
  { id: "low", label: "Low-frequency pulse", description: "Deeper pulses for people who miss high tones." },
  { id: "sonar", label: "Sonar sweep", description: "Smooth descending electronic sweeps." },
  { id: "bright", label: "Bright chord", description: "A positive three-note musical alert." },
  { id: "retro", label: "Retro two-tone", description: "Alternating arcade-style square tones." },
  { id: "siren", label: "Urgent siren", description: "Attention-getting rising and falling tones." },
  { id: "spoken", label: "Spoken announcement", description: "Says “Thirty seconds” or “Time.”" },
  { id: "custom", label: "My custom sound", description: "Use a locally imported audio clip." }
]);

const SYNTH_SOUND_IDS = new Set(SOUND_OPTIONS.map((option) => option.id).filter((id) => !["spoken", "custom"].includes(id)));

export function validSoundId(value) {
  return SOUND_OPTIONS.some((option) => option.id === value) ? value : "xrexs";
}

export function normalizeAlarmVolume(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 75;
  return Math.max(0, Math.min(100, Math.round(number)));
}

export function playSynthAlarm(context, requestedId, volume = 75, full = true) {
  const id = SYNTH_SOUND_IDS.has(requestedId) ? requestedId : "xrexs";
  const start = context.currentTime + 0.025;
  const master = context.createGain();
  const sources = [];
  const normalizedVolume = normalizeAlarmVolume(volume) / 100;
  master.gain.setValueAtTime(Math.max(0.0001, normalizedVolume), start);
  master.connect(context.destination);

  const tone = ({ offset = 0, duration = 0.2, frequency, endFrequency = frequency, type = "sine", level = 0.16 }) => {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const begins = start + offset;
    const ends = begins + duration;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, begins);
    if (endFrequency !== frequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, ends);
    envelope.gain.setValueAtTime(0.0001, begins);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), begins + Math.min(0.012, duration / 4));
    envelope.gain.setValueAtTime(Math.max(0.0002, level), Math.max(begins + 0.013, ends - Math.min(0.05, duration / 3)));
    envelope.gain.exponentialRampToValueAtTime(0.0001, ends);
    oscillator.connect(envelope).connect(master);
    oscillator.start(begins);
    oscillator.stop(ends + 0.01);
    sources.push(oscillator);
  };

  const chord = (offset, frequencies, duration, type = "sine", level = 0.08) => {
    frequencies.forEach((frequency) => tone({ offset, duration, frequency, type, level }));
  };

  if (id === "xrexs") {
    const cycles = full ? [0, 0.78, 1.56] : [0];
    cycles.forEach((offset) => {
      tone({ offset, duration: 0.19, frequency: 2850, type: "square", level: 0.17 });
      tone({ offset: offset + 0.32, duration: 0.19, frequency: 2850, type: "square", level: 0.17 });
    });
  } else if (id === "classic") {
    (full ? [0, 0.28, 0.56, 0.98, 1.26, 1.54] : [0, 0.28]).forEach((offset) =>
      tone({ offset, duration: 0.16, frequency: 920, type: "square", level: 0.12 })
    );
  } else if (id === "gentle") {
    (full ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25]).forEach((frequency, index) =>
      tone({ offset: index * 0.22, duration: 0.72, frequency, type: "sine", level: 0.11 })
    );
  } else if (id === "bell") {
    const offsets = full ? [0, 0.9] : [0];
    offsets.forEach((offset) => {
      tone({ offset, duration: 1.25, frequency: 784, type: "sine", level: 0.12 });
      tone({ offset, duration: 1.05, frequency: 1568, type: "sine", level: 0.055 });
      tone({ offset, duration: 0.8, frequency: 2352, type: "sine", level: 0.028 });
    });
  } else if (id === "marimba") {
    (full ? [392, 523.25, 659.25, 523.25] : [392, 523.25]).forEach((frequency, index) =>
      tone({ offset: index * 0.2, duration: 0.3, frequency, type: "triangle", level: 0.15 })
    );
  } else if (id === "low") {
    (full ? [0, 0.42, 0.84, 1.26] : [0, 0.42]).forEach((offset) =>
      tone({ offset, duration: 0.3, frequency: 196, type: "sine", level: 0.24 })
    );
  } else if (id === "sonar") {
    (full ? [0, 0.58, 1.16] : [0]).forEach((offset) =>
      tone({ offset, duration: 0.48, frequency: 1100, endFrequency: 420, type: "sine", level: 0.14 })
    );
  } else if (id === "bright") {
    chord(0, [523.25, 659.25, 783.99], full ? 1.2 : 0.72, "triangle", 0.075);
    if (full) chord(0.72, [659.25, 783.99, 1046.5], 1.1, "triangle", 0.07);
  } else if (id === "retro") {
    (full ? [660, 880, 660, 880, 990, 1320] : [660, 880]).forEach((frequency, index) =>
      tone({ offset: index * 0.18, duration: 0.14, frequency, type: "square", level: 0.1 })
    );
  } else if (id === "siren") {
    tone({ offset: 0, duration: full ? 0.85 : 0.55, frequency: 520, endFrequency: 1120, type: "sawtooth", level: 0.11 });
    if (full) {
      tone({ offset: 0.86, duration: 0.85, frequency: 1120, endFrequency: 520, type: "sawtooth", level: 0.11 });
      tone({ offset: 1.72, duration: 0.85, frequency: 520, endFrequency: 1120, type: "sawtooth", level: 0.11 });
    }
  }

  return () => {
    const now = context.currentTime;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    } catch { /* The sound may already have ended. */ }
    sources.forEach((source) => {
      try { source.stop(now + 0.04); } catch { /* The source may already be stopped. */ }
    });
    globalThis.setTimeout?.(() => {
      try { master.disconnect(); } catch { /* Already disconnected. */ }
    }, 80);
  };
}
