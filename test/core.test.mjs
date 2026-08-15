import test from "node:test";
import assert from "node:assert/strict";
import {
  BUILT_IN_FORMATS,
  chooseRecordingMime,
  formatClock,
  milestoneFor,
  normalizeDuration,
  prepUse,
  recordingExtension,
  spokenTime,
  validateImportedFormat
} from "../resources/js/core.js";

test("built-in formats include the expected policy and LD timing", () => {
  assert.equal(BUILT_IN_FORMATS["hs-policy"].segments[0].seconds, 480);
  assert.equal(BUILT_IN_FORMATS["college-policy"].segments[0].seconds, 540);
  assert.deepEqual(
    BUILT_IN_FORMATS["lincoln-douglas"].segments.map((segment) => segment.seconds),
    [360, 180, 420, 180, 240, 360, 180]
  );
});

test("clock formatting handles countdown, overtime, and count-up", () => {
  assert.equal(formatClock(480000), "8:00");
  assert.equal(formatClock(59999), "1:00");
  assert.equal(formatClock(-1001), "+0:02");
  assert.equal(formatClock(61999, true), "1:01");
  assert.equal(spokenTime(-15000), "15 seconds overtime");
});

test("duration input is bounded and normalized", () => {
  assert.equal(normalizeDuration("2", "30"), 150);
  assert.equal(normalizeDuration("-5", "70"), 59);
  assert.equal(normalizeDuration("1000", "0"), 5940);
});

test("milestones fire only when a threshold is crossed", () => {
  assert.equal(milestoneFor(61000, 59950), 60000);
  assert.equal(milestoneFor(59950, 31000), null);
  assert.equal(milestoneFor(31000, 29900), 30000);
  assert.equal(milestoneFor(1000, -5), 0);
  assert.equal(milestoneFor(61000, -5), 0);
});

test("imported formats are sanitized", () => {
  const result = validateImportedFormat({
    name: " Practice ",
    prep: { aff: 300, neg: 240 },
    segments: [{ short: "AC", name: "Aff case", seconds: 360, side: "aff", kind: "Constructive" }]
  });
  assert.equal(result.name, "Practice");
  assert.equal(result.id, "custom");
  assert.equal(result.segments[0].seconds, 360);
  assert.throws(() => validateImportedFormat({ name: "Empty", segments: [] }));
});

test("recording format selection works across Windows and macOS web views", () => {
  assert.equal(chooseRecordingMime((type) => type === "audio/mp4"), "audio/mp4");
  assert.equal(chooseRecordingMime(() => false), "");
  assert.equal(recordingExtension("audio/mp4"), "m4a");
  assert.equal(recordingExtension("audio/webm;codecs=opus"), "webm");
});

test("prep snapshots calculate usage without allowing negative values", () => {
  assert.equal(prepUse(480000, 455500), 24500);
  assert.equal(prepUse(1000, 1500), 0);
});
