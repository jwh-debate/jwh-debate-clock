export const BUILT_IN_FORMATS = {
  "hs-policy": {
    id: "hs-policy",
    name: "High School Policy",
    prep: { aff: 480, neg: 480 },
    segments: [
      ["1AC", "First Affirmative Constructive", 480, "aff", "Constructive"],
      ["CX", "Negative cross-examines 1AC", 180, "neutral", "Cross-examination"],
      ["1NC", "First Negative Constructive", 480, "neg", "Constructive"],
      ["CX", "Affirmative cross-examines 1NC", 180, "neutral", "Cross-examination"],
      ["2AC", "Second Affirmative Constructive", 480, "aff", "Constructive"],
      ["CX", "Negative cross-examines 2AC", 180, "neutral", "Cross-examination"],
      ["2NC", "Second Negative Constructive", 480, "neg", "Constructive"],
      ["CX", "Affirmative cross-examines 2NC", 180, "neutral", "Cross-examination"],
      ["1NR", "First Negative Rebuttal", 300, "neg", "Rebuttal"],
      ["1AR", "First Affirmative Rebuttal", 300, "aff", "Rebuttal"],
      ["2NR", "Second Negative Rebuttal", 300, "neg", "Rebuttal"],
      ["2AR", "Second Affirmative Rebuttal", 300, "aff", "Rebuttal"]
    ].map(toSegment)
  },
  "college-policy": {
    id: "college-policy",
    name: "College Policy",
    prep: { aff: 600, neg: 600 },
    segments: [
      ["1AC", "First Affirmative Constructive", 540, "aff", "Constructive"],
      ["CX", "Negative cross-examines 1AC", 180, "neutral", "Cross-examination"],
      ["1NC", "First Negative Constructive", 540, "neg", "Constructive"],
      ["CX", "Affirmative cross-examines 1NC", 180, "neutral", "Cross-examination"],
      ["2AC", "Second Affirmative Constructive", 540, "aff", "Constructive"],
      ["CX", "Negative cross-examines 2AC", 180, "neutral", "Cross-examination"],
      ["2NC", "Second Negative Constructive", 540, "neg", "Constructive"],
      ["CX", "Affirmative cross-examines 2NC", 180, "neutral", "Cross-examination"],
      ["1NR", "First Negative Rebuttal", 360, "neg", "Rebuttal"],
      ["1AR", "First Affirmative Rebuttal", 360, "aff", "Rebuttal"],
      ["2NR", "Second Negative Rebuttal", 360, "neg", "Rebuttal"],
      ["2AR", "Second Affirmative Rebuttal", 360, "aff", "Rebuttal"]
    ].map(toSegment)
  },
  "lincoln-douglas": {
    id: "lincoln-douglas",
    name: "Lincoln–Douglas",
    prep: { aff: 240, neg: 240 },
    segments: [
      ["1AC", "Affirmative Constructive", 360, "aff", "Constructive"],
      ["CX", "Negative cross-examines Affirmative", 180, "neutral", "Cross-examination"],
      ["1NC", "Negative Constructive", 420, "neg", "Constructive"],
      ["CX", "Affirmative cross-examines Negative", 180, "neutral", "Cross-examination"],
      ["1AR", "First Affirmative Rebuttal", 240, "aff", "Rebuttal"],
      ["NR", "Negative Rebuttal", 360, "neg", "Rebuttal"],
      ["2AR", "Second Affirmative Rebuttal", 180, "aff", "Rebuttal"]
    ].map(toSegment)
  }
};

function toSegment([short, name, seconds, side, kind], index) {
  return { id: `segment-${index + 1}`, short, name, seconds, side, kind };
}

export function copyFormat(format) {
  return JSON.parse(JSON.stringify(format));
}

export function normalizeDuration(minutes, seconds) {
  const mins = Math.max(0, Math.min(99, Number.parseInt(minutes, 10) || 0));
  const secs = Math.max(0, Math.min(59, Number.parseInt(seconds, 10) || 0));
  return mins * 60 + secs;
}

export function formatClock(totalMilliseconds, countUp = false) {
  const rawSeconds = countUp
    ? Math.max(0, Math.floor(totalMilliseconds / 1000))
    : Math.ceil(Math.abs(totalMilliseconds) / 1000);
  const minutes = Math.floor(rawSeconds / 60);
  const seconds = rawSeconds % 60;
  const text = `${minutes}:${String(seconds).padStart(2, "0")}`;
  return !countUp && totalMilliseconds < 0 ? `+${text}` : text;
}

export function spokenTime(totalMilliseconds, countUp = false) {
  const rawSeconds = countUp
    ? Math.max(0, Math.floor(totalMilliseconds / 1000))
    : Math.ceil(Math.abs(totalMilliseconds) / 1000);
  const minutes = Math.floor(rawSeconds / 60);
  const seconds = rawSeconds % 60;
  const parts = [];
  if (minutes) parts.push(`${minutes} ${minutes === 1 ? "minute" : "minutes"}`);
  if (seconds || !minutes) parts.push(`${seconds} ${seconds === 1 ? "second" : "seconds"}`);
  if (!countUp && totalMilliseconds < 0) parts.push("overtime");
  else if (!countUp) parts.push("remaining");
  else parts.push("elapsed");
  return parts.join(" ");
}

export function validateImportedFormat(value) {
  if (!value || typeof value !== "object") throw new Error("The file does not contain a format.");
  if (typeof value.name !== "string" || !value.name.trim()) throw new Error("The format needs a name.");
  if (!Array.isArray(value.segments) || value.segments.length < 1 || value.segments.length > 40) {
    throw new Error("The format needs between 1 and 40 speeches.");
  }
  const sides = new Set(["aff", "neg", "neutral"]);
  const segments = value.segments.map((segment, index) => {
    if (!segment || typeof segment !== "object") throw new Error(`Speech ${index + 1} is invalid.`);
    const seconds = Math.round(Number(segment.seconds));
    if (!Number.isFinite(seconds) || seconds < 1 || seconds > 5999) {
      throw new Error(`Speech ${index + 1} needs a duration between 1 second and 99:59.`);
    }
    const side = sides.has(segment.side) ? segment.side : "neutral";
    return {
      id: `segment-${index + 1}`,
      short: String(segment.short || `S${index + 1}`).slice(0, 12),
      name: String(segment.name || `Speech ${index + 1}`).slice(0, 80),
      seconds,
      side,
      kind: String(segment.kind || "Speech").slice(0, 32)
    };
  });
  return {
    id: "custom",
    name: value.name.trim().slice(0, 40),
    prep: {
      aff: Math.max(0, Math.min(5940, Math.round(Number(value.prep?.aff) || 0))),
      neg: Math.max(0, Math.min(5940, Math.round(Number(value.prep?.neg) || 0)))
    },
    segments
  };
}

export function milestoneFor(previousMs, currentMs) {
  const thresholds = [60000, 30000, 10000, 0];
  return thresholds.filter((threshold) => previousMs > threshold && currentMs <= threshold).at(-1) ?? null;
}

export function chooseRecordingMime(isSupported) {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/mp4",
    "audio/webm",
    "audio/ogg;codecs=opus"
  ];
  return candidates.find((type) => isSupported(type)) || "";
}

export function recordingExtension(mimeType) {
  if (mimeType.includes("mp4")) return "m4a";
  if (mimeType.includes("ogg")) return "ogg";
  return "webm";
}

export function prepUse(startedRemainingMs, remainingMs) {
  return Math.max(0, Math.round(startedRemainingMs - remainingMs));
}
