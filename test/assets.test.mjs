import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const resourcesRoot = path.join(projectRoot, "resources");

test("every local stylesheet, icon, and script referenced by the app exists", async () => {
  const html = await readFile(path.join(resourcesRoot, "index.html"), "utf8");
  const references = [...html.matchAll(/(?:href|src)="(?:\.\/|\/)([^"]+)"/g)].map((match) => match[1]);
  assert.ok(references.length >= 4);
  for (const reference of references) {
    await access(path.join(resourcesRoot, reference));
  }
});

test("HTML ids are unique", async () => {
  const html = await readFile(path.join(resourcesRoot, "index.html"), "utf8");
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length);
});
