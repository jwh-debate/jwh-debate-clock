import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  contrastRatio,
  DEFAULT_CUSTOM_COLORS,
  improvePalette,
  normalizeCustomColors,
  paletteReport,
  paletteVariables,
  validCharacterSpacing,
  validFontFamily,
  validLineSpacing
} from "../resources/js/appearance.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("font and spacing preferences reject unknown stored values", () => {
  assert.equal(validFontFamily("hyperlegible"), "hyperlegible");
  assert.equal(validFontFamily("opendyslexic"), "opendyslexic");
  assert.equal(validFontFamily("remote-font"), "system");
  assert.equal(validCharacterSpacing("wide"), "wide");
  assert.equal(validCharacterSpacing("huge"), "standard");
  assert.equal(validLineSpacing("comfortable"), "comfortable");
  assert.equal(validLineSpacing("cramped"), "standard");
});

test("custom colors are normalized and measured using WCAG contrast math", () => {
  assert.equal(contrastRatio("#000000", "#ffffff"), 21);
  assert.deepEqual(normalizeCustomColors({ text: "not-a-color" }), DEFAULT_CUSTOM_COLORS);
  assert.equal(paletteReport(DEFAULT_CUSTOM_COLORS).meetsAA, true);
  assert.equal(paletteReport({
    background: "#ffffff",
    surface: "#ffffff",
    text: "#eeeeee",
    accent: "#eeeeee"
  }).meetsAA, false);
});

test("Improve contrast produces an AA palette and readable button text", () => {
  const unsafe = {
    background: "#ffffff",
    surface: "#111111",
    text: "#777777",
    accent: "#eeeeee"
  };
  const improved = improvePalette(unsafe);
  assert.equal(paletteReport(improved).meetsAA, true);
  const variables = paletteVariables(improved);
  assert.equal(variables["--primary-text"], "#000000");
});

test("appearance controls and offline font assets are included", async () => {
  const [html, css, app, worker, atkinsonLicense, openDyslexicLicense] = await Promise.all([
    readFile(path.join(root, "resources", "index.html"), "utf8"),
    readFile(path.join(root, "resources", "styles.css"), "utf8"),
    readFile(path.join(root, "resources", "js", "app.js"), "utf8"),
    readFile(path.join(root, "resources", "service-worker.js"), "utf8"),
    readFile(path.join(root, "resources", "fonts", "AtkinsonHyperlegible-OFL.txt"), "utf8"),
    readFile(path.join(root, "resources", "fonts", "OpenDyslexic-OFL.txt"), "utf8")
  ]);
  assert.match(html, /OpenDyslexic · designed for dyslexia/);
  assert.match(html, /Atkinson Hyperlegible · reading accessibility/);
  assert.match(html, /id="custom-colors-setting"/);
  assert.match(html, /id="color-contrast-status"[^>]+aria-live="polite"/);
  assert.match(css, /@font-face[\s\S]*AtkinsonHyperlegible-Regular\.woff2/);
  assert.match(css, /@font-face[\s\S]*OpenDyslexic-Regular\.woff2/);
  assert.match(app, /fontFamily: "system"/);
  assert.match(app, /customColorsEnabled: false/);
  assert.match(worker, /AtkinsonHyperlegible-Regular\.woff2/);
  assert.match(worker, /OpenDyslexic-Regular\.woff2/);
  assert.match(worker, /appearance\.js/);
  assert.match(atkinsonLicense, /SIL OPEN FONT LICENSE Version 1\.1/);
  assert.match(openDyslexicLicense, /SIL OPEN FONT LICENSE Version 1\.1/);
});
