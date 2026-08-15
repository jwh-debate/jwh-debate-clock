import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeAlarmVolume, playSynthAlarm, SOUND_OPTIONS, validSoundId } from "../resources/js/sounds.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("XREXS-style alarm is the default and the library spans hearing preferences", async () => {
  const app = await readFile(path.join(root, "resources", "js", "app.js"), "utf8");
  assert.equal(SOUND_OPTIONS[0].id, "xrexs");
  assert.ok(SOUND_OPTIONS.length >= 12);
  assert.ok(SOUND_OPTIONS.some((option) => option.id === "low"));
  assert.ok(SOUND_OPTIONS.some((option) => option.id === "spoken"));
  assert.ok(SOUND_OPTIONS.some((option) => option.id === "custom"));
  assert.match(app, /soundId: "xrexs"/);
});

test("sound preferences are normalized safely", () => {
  assert.equal(validSoundId("bell"), "bell");
  assert.equal(validSoundId("not-a-sound"), "xrexs");
  assert.equal(normalizeAlarmVolume(-10), 0);
  assert.equal(normalizeAlarmVolume(42.4), 42);
  assert.equal(normalizeAlarmVolume(500), 100);
  assert.equal(normalizeAlarmVolume("bad"), 75);
});

test("every synthesized alarm schedules audio and can be stopped", () => {
  const parameter = () => ({
    value: 1,
    setValueAtTime(value) { this.value = value; },
    exponentialRampToValueAtTime(value) { this.value = value; },
    cancelScheduledValues() {}
  });
  const context = {
    currentTime: 1,
    destination: {},
    oscillatorCount: 0,
    createGain() {
      return { gain: parameter(), connect(destination) { return destination; }, disconnect() {} };
    },
    createOscillator() {
      this.oscillatorCount += 1;
      return {
        frequency: parameter(),
        connect(destination) { return destination; },
        start() {},
        stop() {}
      };
    }
  };
  for (const option of SOUND_OPTIONS.filter((item) => !["spoken", "custom"].includes(item.id))) {
    const before = context.oscillatorCount;
    const stop = playSynthAlarm(context, option.id, 75, true);
    assert.ok(context.oscillatorCount > before, `${option.id} did not schedule an oscillator`);
    assert.equal(typeof stop, "function");
    stop();
  }
});

test("custom alarms are local, bounded, previewable, and removable", async () => {
  const app = await readFile(path.join(root, "resources", "js", "app.js"), "utf8");
  const html = await readFile(path.join(root, "resources", "index.html"), "utf8");
  assert.match(app, /MAX_CUSTOM_SOUND_BYTES = 1_000_000/);
  assert.match(app, /MAX_CUSTOM_SOUND_SECONDS = 10/);
  assert.match(html, /id="preview-sound-button"/);
  assert.match(html, /id="custom-sound-input"/);
  assert.match(html, /id="remove-custom-sound-button"/);
  assert.match(html, /Imported sounds remain only on this device/);
});
