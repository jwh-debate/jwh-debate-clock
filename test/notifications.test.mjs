import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  notificationCopy,
  NOTIFICATION_MODES,
  shouldNotify,
  validNotificationMode
} from "../resources/js/notifications.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("notification modes are safe and cover the requested milestones", () => {
  assert.deepEqual(NOTIFICATION_MODES.map((mode) => mode.id), ["off", "time", "thirty-time"]);
  assert.equal(validNotificationMode("thirty-time"), "thirty-time");
  assert.equal(validNotificationMode("unexpected"), "off");
  assert.equal(shouldNotify("off", 0), false);
  assert.equal(shouldNotify("time", 30000), false);
  assert.equal(shouldNotify("time", 0), true);
  assert.equal(shouldNotify("thirty-time", 30000), true);
  assert.equal(shouldNotify("thirty-time", 0), true);
});

test("notification text identifies both timer milestones", () => {
  assert.match(notificationCopy(30000, "1AC").title, /30 seconds/);
  assert.match(notificationCopy(30000, "1AC").body, /1AC/);
  assert.match(notificationCopy(0, "1AC").title, /Time/);
  assert.match(notificationCopy(0, "1AC").body, /Overtime has started/);
});

test("system notifications are opt-in and an accessible visual fallback is available", async () => {
  const app = await readFile(path.join(root, "resources", "js", "app.js"), "utf8");
  const html = await readFile(path.join(root, "resources", "index.html"), "utf8");
  assert.match(app, /notificationMode: "off"/);
  assert.match(app, /visualAlerts: true/);
  assert.match(app, /Notification\.requestPermission/);
  assert.match(app, /Neutralino\.os\.showNotification/);
  assert.match(html, /id="milestone-banner"/);
  assert.match(html, /id="dismiss-milestone-banner"[^>]+aria-label="Dismiss timer alert"/);
  assert.match(html, /Permission is requested only when you enable or test them/);
});
