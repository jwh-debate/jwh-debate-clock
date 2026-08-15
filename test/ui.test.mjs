import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("hidden conditional controls cannot cover active controls in WebKit", async () => {
  const css = await readFile(path.join(root, "resources", "styles.css"), "utf8");
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
});

test("New round always confirms, resets, and gives visible feedback", async () => {
  const html = await readFile(path.join(root, "resources", "index.html"), "utf8");
  const app = await readFile(path.join(root, "resources", "js", "app.js"), "utf8");
  assert.match(html, /id="new-round-button"[^>]*type="button"/);
  assert.match(app, /async function requestRoundReset\(\)[\s\S]*await confirmReset/);
  assert.match(app, /async function requestRoundReset\(\)[\s\S]*showToast\(`New \$\{currentFormat\(\)\.name\} round is ready\.`\)/);
  assert.doesNotMatch(app, /if \(!hasRoundProgress\(\) \|\| await confirmReset/);
});
