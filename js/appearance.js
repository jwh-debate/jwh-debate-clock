export const FONT_OPTIONS = Object.freeze([
  { id: "system", label: "System default" },
  { id: "opendyslexic", label: "OpenDyslexic · designed for dyslexia" },
  { id: "hyperlegible", label: "Atkinson Hyperlegible · reading accessibility" },
  { id: "sans", label: "Plain sans serif" },
  { id: "serif", label: "Book-style serif" },
  { id: "mono", label: "Monospaced" }
]);

export const CHARACTER_SPACING_OPTIONS = Object.freeze(["standard", "relaxed", "wide"]);
export const LINE_SPACING_OPTIONS = Object.freeze(["standard", "comfortable", "extra"]);

export const DEFAULT_CUSTOM_COLORS = Object.freeze({
  background: "#f6f5fb",
  surface: "#ffffff",
  text: "#211d31",
  accent: "#5b4acb"
});

const FONT_STACKS = Object.freeze({
  system: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", Inter, Roboto, system-ui, sans-serif',
  opendyslexic: '"OpenDyslexic", system-ui, sans-serif',
  hyperlegible: '"Atkinson Hyperlegible", system-ui, sans-serif',
  sans: 'Arial, "Helvetica Neue", Helvetica, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"SFMono-Regular", Consolas, "Liberation Mono", monospace'
});

const CHARACTER_SPACING_VALUES = Object.freeze({
  standard: "0em",
  relaxed: "0.025em",
  wide: "0.06em"
});

const LINE_SPACING_VALUES = Object.freeze({
  standard: "1.5",
  comfortable: "1.7",
  extra: "1.9"
});

export function validFontFamily(value) {
  return FONT_OPTIONS.some((option) => option.id === value) ? value : "system";
}

export function validCharacterSpacing(value) {
  return CHARACTER_SPACING_OPTIONS.includes(value) ? value : "standard";
}

export function validLineSpacing(value) {
  return LINE_SPACING_OPTIONS.includes(value) ? value : "standard";
}

export function fontCssStack(value) {
  return FONT_STACKS[validFontFamily(value)];
}

export function characterSpacingValue(value) {
  return CHARACTER_SPACING_VALUES[validCharacterSpacing(value)];
}

export function lineSpacingValue(value) {
  return LINE_SPACING_VALUES[validLineSpacing(value)];
}

export function sanitizeHexColor(value, fallback) {
  const normalizedFallback = /^#[0-9a-f]{6}$/i.test(fallback) ? fallback.toLowerCase() : "#000000";
  return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : normalizedFallback;
}

export function normalizeCustomColors(value) {
  const input = value && typeof value === "object" ? value : {};
  return Object.fromEntries(Object.entries(DEFAULT_CUSTOM_COLORS).map(([key, fallback]) => [
    key,
    sanitizeHexColor(input[key], fallback)
  ]));
}

function rgbFromHex(value) {
  const color = sanitizeHexColor(value, "#000000").slice(1);
  return [0, 2, 4].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16));
}

function hexFromRgb(channels) {
  return `#${channels.map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0")).join("")}`;
}

function blendHex(first, second, firstWeight) {
  const a = rgbFromHex(first);
  const b = rgbFromHex(second);
  const weight = Math.max(0, Math.min(1, Number(firstWeight) || 0));
  return hexFromRgb(a.map((channel, index) => channel * weight + b[index] * (1 - weight)));
}

function relativeLuminance(color) {
  const channels = rgbFromHex(color).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(first, second) {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function bestTextColor(background) {
  return contrastRatio("#000000", background) >= contrastRatio("#ffffff", background) ? "#000000" : "#ffffff";
}

export function paletteReport(value) {
  const colors = normalizeCustomColors(value);
  const backgroundRatio = contrastRatio(colors.text, colors.background);
  const surfaceRatio = contrastRatio(colors.text, colors.surface);
  const accentText = bestTextColor(colors.accent);
  const accentRatio = contrastRatio(accentText, colors.accent);
  return {
    colors,
    backgroundRatio,
    surfaceRatio,
    accentRatio,
    accentText,
    minimumTextRatio: Math.min(backgroundRatio, surfaceRatio),
    meetsAA: backgroundRatio >= 4.5 && surfaceRatio >= 4.5 && accentRatio >= 4.5
  };
}

export function improvePalette(value) {
  const colors = normalizeCustomColors(value);
  const candidates = ["#000000", "#ffffff"].map((text) => ({
    text,
    minimum: Math.min(contrastRatio(text, colors.background), contrastRatio(text, colors.surface))
  })).sort((a, b) => b.minimum - a.minimum);
  colors.text = candidates[0].text;
  if (candidates[0].minimum < 4.5) colors.surface = colors.background;
  return colors;
}

export function paletteVariables(value) {
  const report = paletteReport(value);
  const { colors } = report;
  const hoverMix = report.accentText === "#ffffff" ? "#000000" : "#ffffff";
  const focus = contrastRatio(colors.accent, colors.background) >= 3 ? colors.accent : bestTextColor(colors.background);
  const primaryReadable = contrastRatio(colors.accent, colors.background) >= 4.5 && contrastRatio(colors.accent, colors.surface) >= 4.5
    ? colors.accent
    : colors.text;
  return {
    "--bg": colors.background,
    "--surface": colors.surface,
    "--surface-soft": blendHex(colors.surface, colors.background, 0.72),
    "--surface-strong": blendHex(colors.surface, colors.text, 0.84),
    "--text": colors.text,
    "--muted": blendHex(colors.text, colors.background, 0.72),
    "--border": blendHex(colors.text, colors.background, 0.22),
    "--primary": colors.accent,
    "--primary-readable": primaryReadable,
    "--primary-hover": blendHex(colors.accent, hoverMix, 0.86),
    "--primary-text": report.accentText,
    "--focus": focus
  };
}
