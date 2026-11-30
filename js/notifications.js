export const NOTIFICATION_MODES = Object.freeze([
  { id: "off", label: "Off" },
  { id: "time", label: "At time only" },
  { id: "thirty-time", label: "At 30 seconds and time" }
]);

export function validNotificationMode(value) {
  return NOTIFICATION_MODES.some((mode) => mode.id === value) ? value : "off";
}

export function shouldNotify(mode, milestone) {
  const normalized = validNotificationMode(mode);
  if (normalized === "time") return milestone === 0;
  if (normalized === "thirty-time") return milestone === 30000 || milestone === 0;
  return false;
}

export function notificationCopy(milestone, clockName = "Current speech") {
  const name = String(clockName || "Current speech").slice(0, 120);
  if (milestone === 0) {
    return {
      title: "Time · jwh Debate Clock",
      body: `${name}: Time. Overtime has started.`,
      icon: "WARNING"
    };
  }
  return {
    title: "30 seconds · jwh Debate Clock",
    body: `${name}: 30 seconds remaining.`,
    icon: "INFO"
  };
}
