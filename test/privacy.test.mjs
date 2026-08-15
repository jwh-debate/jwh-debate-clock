import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canUseBrowserDatabase } from "../resources/js/browser-storage.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("recording permissions are narrowly scoped and no network API is allowed", async () => {
  const config = JSON.parse(await readFile(path.join(root, "neutralino.config.json"), "utf8"));
  assert.ok(config.nativeAllowList.includes("filesystem.writeBinaryFile"));
  assert.ok(config.nativeAllowList.includes("filesystem.readBinaryFile"));
  assert.ok(config.nativeAllowList.includes("os.showSaveDialog"));
  assert.ok(config.nativeAllowList.includes("os.showNotification"));
  assert.ok(!config.nativeAllowList.some((permission) => permission.startsWith("net")));
  assert.ok(!config.nativeAllowList.includes("filesystem.*"));
  assert.ok(!config.nativeAllowList.includes("os.*"));
});

test("macOS package explains microphone use before the system permission prompt", async () => {
  const plist = await readFile(path.join(root, "packaging", "Info.plist"), "utf8");
  assert.match(plist, /NSMicrophoneUsageDescription/);
  assert.match(plist, /only when you choose to record a debate speech/);
});

test("privacy-first recording choice is present and defaults to asking", async () => {
  const html = await readFile(path.join(root, "resources", "index.html"), "utf8");
  const app = await readFile(path.join(root, "resources", "js", "app.js"), "utf8");
  assert.match(html, /Session only/);
  assert.match(html, /never uploads recordings/);
  assert.match(app, /recordingStorage: "ask"/);
  assert.doesNotMatch(app, /\bfetch\s*\(/);
});

test("browser edition has private persistent storage and offline app metadata", async () => {
  const html = await readFile(path.join(root, "resources", "index.html"), "utf8");
  const manifest = JSON.parse(await readFile(path.join(root, "resources", "manifest.webmanifest"), "utf8"));
  const worker = await readFile(path.join(root, "resources", "service-worker.js"), "utf8");
  const browserStorage = await readFile(path.join(root, "resources", "js", "browser-storage.js"), "utf8");
  assert.match(html, /manifest\.webmanifest/);
  assert.equal(manifest.display, "standalone");
  assert.match(worker, /CACHE_NAME/);
  assert.match(worker, /notifications\.js/);
  assert.match(browserStorage, /indexedDB\.open/);
  assert.equal(canUseBrowserDatabase(null), false);
  assert.equal(canUseBrowserDatabase({ open() {} }), true);
});

test("official desktop build targets are present", async () => {
  const targets = [
    "neutralino-mac_x64",
    "neutralino-mac_arm64",
    "neutralino-mac_universal",
    "neutralino-win_x64.exe",
    "neutralino-linux_x64",
    "neutralino-linux_arm64",
    "neutralino-linux_armhf"
  ];
  for (const target of targets) await access(path.join(root, "bin", target));
});
