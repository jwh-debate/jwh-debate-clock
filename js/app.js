import {
  BUILT_IN_FORMATS,
  chooseRecordingMime,
  copyFormat,
  formatClock,
  milestoneFor,
  normalizeDuration,
  prepUse,
  recordingExtension,
  spokenTime,
  validateImportedFormat
} from "./core.js";
import {
  canUseBrowserDatabase,
  deleteBrowserRecording,
  readBrowserPrepHistory,
  readBrowserRecordings,
  replaceBrowserPrepHistory,
  saveBrowserRecording
} from "./browser-storage.js";
import {
  normalizeAlarmVolume,
  playSynthAlarm,
  SOUND_OPTIONS,
  validSoundId
} from "./sounds.js";
import {
  notificationCopy,
  shouldNotify,
  validNotificationMode
} from "./notifications.js";
import {
  characterSpacingValue,
  DEFAULT_CUSTOM_COLORS,
  fontCssStack,
  improvePalette,
  lineSpacingValue,
  normalizeCustomColors,
  paletteReport,
  paletteVariables,
  validCharacterSpacing,
  validFontFamily,
  validLineSpacing
} from "./appearance.js";

const STORAGE_KEY = "jwh-debate-clock:v1";
const NATIVE_STORAGE_KEY = "preferences-v1";
const RECORDINGS_STORAGE_KEY = "recordings-v1";
const PREP_HISTORY_STORAGE_KEY = "prep-history-v1";
const CUSTOM_SOUND_KEY = "jwh-debate-clock:custom-alarm:v1";
const MAX_CUSTOM_SOUND_BYTES = 1_000_000;
const MAX_CUSTOM_SOUND_SECONDS = 10;

const defaults = {
  formatId: "hs-policy",
  customFormat: null,
  settings: {
    affName: "Affirmative",
    negName: "Negative",
    theme: "system",
    contrast: "standard",
    textSize: "100",
    fontFamily: "system",
    characterSpacing: "standard",
    lineSpacing: "standard",
    customColorsEnabled: false,
    customColors: { ...DEFAULT_CUSTOM_COLORS },
    sound: true,
    soundId: "xrexs",
    soundVolume: 75,
    notificationMode: "off",
    visualAlerts: true,
    announce: true,
    techMode: "countup",
    techSeconds: 600,
    recordingStorage: "ask",
    savePrepHistory: false
  }
};

const state = {
  ...loadPreferences(),
  customSound: loadCustomSound(),
  segmentIndex: 0,
  mode: "speech",
  running: false,
  lastTick: 0,
  segmentRemaining: [],
  adjustments: [],
  adjustmentHistory: [],
  prepRemaining: { aff: 0, neg: 0 },
  techRemaining: { shared: 0, aff: 0, neg: 0 },
  techElapsed: { shared: 0 },
  roundId: "",
  activePrepSession: null,
  prepHistory: [],
  recordings: [],
  recording: {
    status: "idle",
    recorder: null,
    stream: null,
    chunks: [],
    startedAt: 0,
    context: null
  },
  lastRenderedTenth: null,
  toastTimeout: null,
  visualAlertTimeout: null
};

let editorFormat = null;
let wakeLock = null;
let audioContext = null;
let nativeStorageReady = false;
let browserStorageReady = false;
let activeRecordingUrl = null;
let activeAlarmStop = null;
let activeCustomAudio = null;
const recordingBlobs = new Map();

const $ = (selector) => document.querySelector(selector);
const elements = {
  preset: $("#preset-select"),
  roundTitle: $("#round-title"),
  roundPosition: $("#round-position"),
  timerPanel: $("#timer-panel"),
  phaseKind: $("#phase-kind"),
  phaseSide: $("#phase-side"),
  phaseName: $("#phase-name"),
  phaseDetail: $("#phase-detail"),
  progress: $("#timer-progress"),
  startLabel: $("#start-label"),
  returnSpeech: $("#return-speech-button"),
  returnSpeechLabel: $("#return-speech-label"),
  reviewCount: $("#review-count"),
  reviewDialog: $("#review-dialog"),
  focusButton: $("#focus-button"),
  timerDisplay: $("#timer-display"),
  timerStatus: $("#timer-status"),
  adjustmentNote: $("#adjustment-note"),
  start: $("#start-button"),
  reset: $("#reset-button"),
  previous: $("#previous-button"),
  next: $("#next-button"),
  record: $("#record-button"),
  recordingIndicator: $("#recording-indicator"),
  recordingElapsed: $("#recording-elapsed"),
  undoTime: $("#undo-time-button"),
  bankGrid: $("#bank-grid"),
  sequence: $("#sequence-list"),
  nextUp: $("#next-up"),
  privacySummary: $("#privacy-summary"),
  recordingsList: $("#recordings-list"),
  recordingsEmpty: $("#recordings-empty"),
  prepHistoryList: $("#prep-history-list"),
  prepEmpty: $("#prep-empty"),
  recordingPlayer: $("#recording-player"),
  audioPlayerWrap: $("#audio-player-wrap"),
  audioPlayerLabel: $("#audio-player-label"),
  announcer: $("#announcer"),
  toast: $("#toast"),
  settingsDialog: $("#settings-dialog"),
  formatDialog: $("#format-dialog"),
  customTimeDialog: $("#custom-time-dialog"),
  recordingConsentDialog: $("#recording-consent-dialog"),
  confirmDialog: $("#confirm-dialog"),
  milestoneBanner: $("#milestone-banner")
};

initialize();

function initialize() {
  if (!BUILT_IN_FORMATS[state.formatId] && !(state.formatId === "custom" && state.customFormat)) {
    state.formatId = defaults.formatId;
  }
  applyAppearance();
  renderSoundOptions();
  renderPresetOptions();
  resetRound(false);
  bindEvents();
  initializeNativeShell();
  registerBrowserServiceWorker();
  window.setInterval(tick, 100);
}

function loadPreferences() {
  try {
    return normalizePreferences(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return copyFormat(defaults);
  }
}

function loadCustomSound() {
  try {
    const value = JSON.parse(localStorage.getItem(CUSTOM_SOUND_KEY));
    if (!value || typeof value !== "object") return null;
    if (typeof value.dataUrl !== "string" || !value.dataUrl.startsWith("data:audio/") || value.dataUrl.length > 1_500_000) return null;
    return {
      name: String(value.name || "Custom alarm").slice(0, 120),
      mimeType: String(value.mimeType || "audio/mpeg").slice(0, 80),
      duration: Math.max(0, Math.min(MAX_CUSTOM_SOUND_SECONDS, Number(value.duration) || 0)),
      dataUrl: value.dataUrl,
      persistent: true
    };
  } catch {
    return null;
  }
}

function normalizePreferences(stored) {
  const settings = { ...defaults.settings, ...(stored?.settings || {}) };
  if (!["ask", "session", "local"].includes(settings.recordingStorage)) settings.recordingStorage = "ask";
  if (!["system", "light", "dark"].includes(settings.theme)) settings.theme = "system";
  if (!["standard", "high"].includes(settings.contrast)) settings.contrast = "standard";
  if (!["100", "112", "125", "150"].includes(String(settings.textSize))) settings.textSize = "100";
  settings.fontFamily = validFontFamily(settings.fontFamily);
  settings.characterSpacing = validCharacterSpacing(settings.characterSpacing);
  settings.lineSpacing = validLineSpacing(settings.lineSpacing);
  settings.customColorsEnabled = Boolean(settings.customColorsEnabled);
  settings.customColors = normalizeCustomColors(settings.customColors);
  settings.soundId = validSoundId(settings.soundId);
  settings.soundVolume = normalizeAlarmVolume(settings.soundVolume);
  settings.notificationMode = validNotificationMode(settings.notificationMode);
  settings.visualAlerts = settings.visualAlerts !== false;
  settings.savePrepHistory = Boolean(settings.savePrepHistory);
  return {
    formatId: stored?.formatId || defaults.formatId,
    customFormat: stored?.customFormat ? validateImportedFormat(stored.customFormat) : null,
    settings
  };
}

function persistPreferences() {
  const payload = JSON.stringify({
    formatId: state.formatId,
    customFormat: state.customFormat,
    settings: state.settings
  });
  localStorage.setItem(STORAGE_KEY, payload);
  if (nativeStorageReady) {
    window.Neutralino.storage.setData(NATIVE_STORAGE_KEY, payload).catch(() => {
      // Browser storage remains a functional fallback if native storage is unavailable.
    });
  }
}

function currentFormat() {
  if (state.formatId === "custom" && state.customFormat) return state.customFormat;
  return BUILT_IN_FORMATS[state.formatId] || BUILT_IN_FORMATS[defaults.formatId];
}

function resetRound(announce = true) {
  pauseTimer();
  const format = currentFormat();
  state.running = false;
  state.mode = "speech";
  state.roundId = createId("round");
  state.segmentIndex = 0;
  state.segmentRemaining = format.segments.map((segment) => segment.seconds * 1000);
  state.adjustments = format.segments.map(() => 0);
  state.adjustmentHistory = [];
  state.prepRemaining = { aff: format.prep.aff * 1000, neg: format.prep.neg * 1000 };
  const techMilliseconds = state.settings.techSeconds * 1000;
  state.techRemaining = { shared: techMilliseconds, aff: techMilliseconds, neg: techMilliseconds };
  state.techElapsed = { shared: 0 };
  state.lastRenderedTenth = null;
  persistPreferences();
  renderAll();
  if (announce) announceMessage(`New ${format.name} round. ${format.segments[0].name}.`);
}

function bindEvents() {
  elements.start.addEventListener("click", toggleTimer);
  elements.reset.addEventListener("click", resetActiveClock);
  elements.previous.addEventListener("click", () => moveSegment(-1));
  elements.next.addEventListener("click", () => moveSegment(1));
  elements.record.addEventListener("click", toggleRecording);
  $("#new-round-button").addEventListener("click", requestRoundReset);

  elements.preset.addEventListener("change", async (event) => {
    const previous = state.formatId;
    if (hasRoundProgress() && !(await confirmReset("Changing formats resets every clock in this round."))) {
      elements.preset.value = previous;
      return;
    }
    await stopRecording();
    state.formatId = event.target.value;
    persistPreferences();
    resetRound();
  });

  document.querySelectorAll("[data-add-time]").forEach((button) => {
    button.addEventListener("click", () => addAgreedTime(Number(button.dataset.addTime)));
  });
  $("#custom-time-button").addEventListener("click", openCustomTimeDialog);
  elements.undoTime.addEventListener("click", undoAgreedTime);

  elements.bankGrid.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-bank]");
    if (!button) return;
    useBank(button.dataset.bank);
  });
  elements.returnSpeech.addEventListener("click", () => activateMode("speech"));
  elements.sequence.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-segment]");
    if (button) jumpToSegment(Number(button.dataset.segment));
  });
  $("#review-button").addEventListener("click", openReview);
  elements.focusButton.addEventListener("click", toggleFocusMode);
  $("#exit-focus-button").addEventListener("click", () => setFocusMode(false));
  elements.reviewDialog.addEventListener("click", (event) => {
    if (event.target === elements.reviewDialog) elements.reviewDialog.close();
  });
  document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog")?.close("cancel"));
  });
  document.querySelectorAll("[data-settings-tab]").forEach((tab) => {
    tab.addEventListener("click", () => selectSettingsTab(tab.dataset.settingsTab));
    tab.addEventListener("keydown", handleSettingsTabKey);
  });
  $("#settings-form").addEventListener("submit", (event) => { event.preventDefault(); saveSettings(); });
  $("#custom-time-form").addEventListener("submit", (event) => { event.preventDefault(); applyCustomTime(); });
  $("#format-form").addEventListener("submit", (event) => event.preventDefault());
  $("#recording-consent-form").addEventListener("submit", (event) => { event.preventDefault(); acceptRecordingConsent(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && state.running) requestWakeLock();
  });

  $("#settings-button").addEventListener("click", openSettings);
  $("#tech-mode-setting").addEventListener("change", updateTechDurationVisibility);
  $("#alarm-sound-setting").addEventListener("change", updateSoundDescription);
  $("#alarm-volume-setting").addEventListener("input", updateSoundVolumeLabel);
  $("#preview-sound-button").addEventListener("click", previewSelectedSound);
  $("#custom-sound-input").addEventListener("change", importCustomSound);
  $("#remove-custom-sound-button").addEventListener("click", removeCustomSound);
  $("#notification-mode-setting").addEventListener("change", updateNotificationStatus);
  $("#test-notification-button").addEventListener("click", testSystemNotification);
  $("#dismiss-milestone-banner").addEventListener("click", dismissMilestoneBanner);
  $("#custom-colors-setting").addEventListener("change", updateAppearanceCustomizer);
  $("#font-family-setting").addEventListener("change", updateAppearanceCustomizer);
  $("#text-size-setting").addEventListener("change", updateAppearanceCustomizer);
  $("#character-spacing-setting").addEventListener("change", updateAppearanceCustomizer);
  $("#line-spacing-setting").addEventListener("change", updateAppearanceCustomizer);
  document.querySelectorAll("#custom-color-fields input[type='color']").forEach((input) => {
    input.addEventListener("input", updateAppearanceCustomizer);
  });
  $("#improve-contrast-button").addEventListener("click", improveAppearanceContrast);
  $("#reset-appearance-button").addEventListener("click", resetAppearanceChoices);
  $("#erase-saved-data-button").addEventListener("click", eraseAllSavedData);

  elements.recordingsList.addEventListener("click", handleRecordingAction);
  $("#clear-prep-button").addEventListener("click", clearPrepHistory);
  $("#export-prep-button").addEventListener("click", exportPrepHistory);

  $("#edit-format-button").addEventListener("click", openFormatEditor);
  $("#add-segment-button").addEventListener("click", addEditorSegment);
  $("#save-format-button").addEventListener("click", saveCustomFormat);
  $("#export-format-button").addEventListener("click", exportFormat);
  $("#import-format-input").addEventListener("change", importFormat);
  $("#segment-editor").addEventListener("input", updateEditorField);
  $("#segment-editor").addEventListener("input", updateFormatTotal);
  $("#segment-editor").addEventListener("change", updateEditorField);
  $("#segment-editor").addEventListener("click", handleEditorAction);

  document.addEventListener("keydown", handleShortcut);
  document.addEventListener("keyup", (event) => {
    if (event.code === "Space" && shortcutApplies(event)) event.preventDefault();
  });
  window.addEventListener("beforeunload", shutdownApp);
}

function initializeNativeShell() {
  try {
    if (!window.Neutralino?.init) {
      hydrateBrowserStorage();
      return;
    }
    window.Neutralino.events.on("ready", hydrateNativePreferences);
    window.Neutralino.init();
  } catch {
    hydrateBrowserStorage();
  }
}

function registerBrowserServiceWorker() {
  if (window.Neutralino || !("serviceWorker" in navigator) || !["http:", "https:"].includes(location.protocol)) return;
  navigator.serviceWorker.register("./service-worker.js").catch(() => {
    // Offline installation is optional; the live browser app still works.
  });
}

async function hydrateBrowserStorage() {
  if (!canUseBrowserDatabase()) return;
  try {
    const [savedRecordings, savedPrep] = await Promise.all([
      readBrowserRecordings(),
      readBrowserPrepHistory()
    ]);
    state.recordings = savedRecordings.map((item) => {
      const metadata = sanitizeRecordingMetadata(item);
      if (!metadata || !(item.blob instanceof Blob)) return null;
      metadata.backend = "browser";
      recordingBlobs.set(metadata.id, item.blob);
      return metadata;
    }).filter(Boolean).slice(0, 200);
    state.prepHistory = savedPrep.map((item) => {
      const entry = sanitizePrepEntry(item);
      if (entry) entry.backend = "browser";
      return entry;
    }).filter(Boolean).slice(0, 200);
    browserStorageReady = true;
    renderReview();
  } catch {
    browserStorageReady = false;
  }
}

async function hydrateNativePreferences() {
  try {
    const stored = normalizePreferences(JSON.parse(await window.Neutralino.storage.getData(NATIVE_STORAGE_KEY)));
    state.formatId = stored.formatId;
    state.customFormat = stored.customFormat;
    state.settings = stored.settings;
    if (!BUILT_IN_FORMATS[state.formatId] && !(state.formatId === "custom" && state.customFormat)) {
      state.formatId = defaults.formatId;
    }
    applyAppearance();
    renderPresetOptions();
  } catch {
    // A first launch has no record yet; the current defaults become the first record.
  }
  nativeStorageReady = true;
  state.recordings = await readNativeList(RECORDINGS_STORAGE_KEY, sanitizeRecordingMetadata);
  state.prepHistory = await readNativeList(PREP_HISTORY_STORAGE_KEY, sanitizePrepEntry);
  resetRound(false);
}

async function readNativeList(key, sanitizer) {
  try {
    const value = JSON.parse(await window.Neutralino.storage.getData(key));
    if (!Array.isArray(value)) return [];
    return value.map(sanitizer).filter(Boolean).slice(0, 200);
  } catch {
    return [];
  }
}

function renderAll() {
  const format = currentFormat();
  elements.roundTitle.textContent = format.name;
  elements.preset.value = state.formatId;
  renderBanks();
  renderClock(true);
  renderSequence();
  renderReview();
}

function renderClock(force = false) {
  const clock = activeClock();
  const tenth = Math.floor(clock.milliseconds / 100);
  if (!force && tenth === state.lastRenderedTenth) return;
  state.lastRenderedTenth = tenth;

  const isOvertime = !clock.countUp && clock.milliseconds < 0;
  const isWarning = !clock.countUp && !isOvertime && clock.milliseconds <= 30000;
  const display = formatClock(clock.milliseconds, clock.countUp);
  elements.timerDisplay.textContent = display;
  elements.timerDisplay.setAttribute("aria-label", spokenTime(clock.milliseconds, clock.countUp));
  elements.phaseName.textContent = clock.short;
  elements.phaseDetail.textContent = clock.detail;
  elements.phaseKind.textContent = clock.kind;
  elements.phaseSide.textContent = clock.sideLabel;
  const stage = elements.timerPanel;
  stage.dataset.side = clock.side;
  stage.dataset.overtime = String(isOvertime);
  stage.dataset.warning = String(isWarning);
  stage.dataset.running = String(state.running);
  stage.dataset.mode = state.mode === "speech" ? "speech" : "bank";
  document.body.dataset.side = clock.side;

  const fraction = clock.countUp || !clock.total
    ? 0
    : isOvertime ? 1 : 1 - Math.max(0, clock.milliseconds) / clock.total;
  elements.progress.style.transform = `scaleX(${Math.min(1, Math.max(0, fraction)).toFixed(4)})`;
  elements.progress.parentElement.hidden = clock.countUp;

  if (state.running) elements.timerStatus.textContent = isOvertime ? "Overtime" : "Running";
  else if (isOvertime) elements.timerStatus.textContent = "Paused · overtime";
  else if (clock.milliseconds !== clock.total && !clock.countUp) elements.timerStatus.textContent = "Paused";
  else if (clock.countUp && clock.milliseconds > 0) elements.timerStatus.textContent = "Paused";
  else elements.timerStatus.textContent = "Ready";

  elements.startLabel.textContent = state.running ? "Pause" : "Start";
  elements.start.setAttribute("aria-label", `${state.running ? "Pause" : "Start"} ${clock.short}`);
  elements.start.setAttribute("aria-pressed", String(state.running));
  elements.previous.disabled = state.segmentIndex === 0;
  elements.next.disabled = state.segmentIndex === currentFormat().segments.length - 1;
  elements.record.disabled = state.mode !== "speech" || state.recording.status === "stopping";

  const inSpeech = state.mode === "speech";
  document.querySelector(".mav-controls").hidden = !inSpeech;
  const adjusted = state.adjustments[state.segmentIndex] || 0;
  elements.adjustmentNote.hidden = !inSpeech || adjusted === 0;
  elements.adjustmentNote.textContent = `Includes +${formatClock(adjusted)} agreed time`;
  elements.undoTime.hidden = !inSpeech || !state.adjustmentHistory.some((item) => item.index === state.segmentIndex);

  const segment = currentFormat().segments[state.segmentIndex];
  elements.returnSpeech.hidden = inSpeech;
  if (!inSpeech) {
    elements.returnSpeechLabel.textContent = `Back to ${segment.short} · ${formatClock(state.segmentRemaining[state.segmentIndex])}`;
  }

  if (inSpeech) {
    elements.roundPosition.textContent = `Speech ${state.segmentIndex + 1} of ${currentFormat().segments.length}`;
  } else {
    elements.roundPosition.textContent = `${segment.short} on hold · speech ${state.segmentIndex + 1} of ${currentFormat().segments.length}`;
  }
  document.title = `${display} · ${clock.short} · jwh Debate Clock`;
  updateBankTimes();
}

function activeClock() {
  const format = currentFormat();
  const segment = format.segments[state.segmentIndex];
  const affName = state.settings.affName || "Affirmative";
  const negName = state.settings.negName || "Negative";
  const sideNames = { aff: affName, neg: negName, neutral: "Both sides" };

  if (state.mode === "speech") {
    return {
      milliseconds: state.segmentRemaining[state.segmentIndex],
      set: (value) => { state.segmentRemaining[state.segmentIndex] = value; },
      countUp: false,
      name: `${segment.short} · ${segment.name}`,
      short: segment.short,
      detail: segment.name,
      total: format.segments[state.segmentIndex].seconds * 1000 + (state.adjustments[state.segmentIndex] || 0),
      kind: segment.kind,
      side: segment.side,
      sideLabel: sideNames[segment.side]
    };
  }

  if (state.mode.startsWith("prep-")) {
    const team = state.mode.slice(5);
    return {
      milliseconds: state.prepRemaining[team],
      set: (value) => { state.prepRemaining[team] = value; },
      countUp: false,
      name: `${team === "aff" ? affName : negName} prep`,
      short: "Prep",
      detail: `${team === "aff" ? affName : negName} · before ${segment.short}`,
      total: format.prep[team] * 1000,
      kind: "Prep time",
      side: team,
      sideLabel: team === "aff" ? affName : negName
    };
  }

  if (state.mode === "tech-shared") {
    const countUp = state.settings.techMode === "countup";
    return {
      milliseconds: countUp ? state.techElapsed.shared : state.techRemaining.shared,
      set: (value) => {
        if (countUp) state.techElapsed.shared = value;
        else state.techRemaining.shared = value;
      },
      countUp,
      name: "Shared tech time",
      short: "Tech",
      detail: countUp ? "Open-ended · counting up" : "Shared allowance",
      total: countUp ? 0 : state.settings.techSeconds * 1000,
      kind: countUp ? "Open-ended tech" : "Tech allowance",
      side: "neutral",
      sideLabel: "Both sides"
    };
  }

  const team = state.mode.slice(5);
  return {
    milliseconds: state.techRemaining[team],
    set: (value) => { state.techRemaining[team] = value; },
    countUp: false,
    name: `${team === "aff" ? affName : negName} tech`,
    short: "Tech",
    detail: `${team === "aff" ? affName : negName} allowance`,
    total: state.settings.techSeconds * 1000,
    kind: "Tech allowance",
    side: team,
    sideLabel: team === "aff" ? affName : negName
  };
}

function tick() {
  updateRecordingIndicator();
  if (!state.running) return;
  const now = performance.now();
  const delta = Math.max(now - state.lastTick, 0);
  state.lastTick = now;
  const clock = activeClock();
  const previous = clock.milliseconds;
  clock.set(clock.countUp ? previous + delta : previous - delta);

  if (!clock.countUp) {
    const milestone = milestoneFor(previous, clock.milliseconds);
    if (milestone !== null) handleMilestone(milestone, clock);
  }
  renderClock();
}

function toggleTimer() {
  if (state.running) pauseTimer();
  else startTimer();
}

function startTimer() {
  state.running = true;
  state.lastTick = performance.now();
  requestWakeLock();
  if (state.mode.startsWith("prep-") && !state.activePrepSession) {
    const team = state.mode.slice(5);
    state.activePrepSession = {
      team,
      startedRemainingMs: state.prepRemaining[team],
      startedAt: new Date().toISOString(),
      segmentIndex: state.segmentIndex
    };
  }
  ensureAudioContext();
  renderBanks();
  renderClock(true);
  announceMessage(`${activeClock().name} started.`);
}

function pauseTimer() {
  stopActiveAlarm();
  dismissMilestoneBanner();
  if (!state.running) return;
  tick();
  state.running = false;
  releaseWakeLock();
  finalizePrepSession();
  renderBanks();
  renderClock(true);
  announceMessage(`${activeClock().name} paused at ${spokenTime(activeClock().milliseconds, activeClock().countUp)}.`);
}

function resetActiveClock() {
  pauseTimer();
  const format = currentFormat();
  if (state.mode === "speech") {
    state.segmentRemaining[state.segmentIndex] = format.segments[state.segmentIndex].seconds * 1000 + state.adjustments[state.segmentIndex];
  } else if (state.mode.startsWith("prep-")) {
    const team = state.mode.slice(5);
    state.prepRemaining[team] = format.prep[team] * 1000;
  } else if (state.mode === "tech-shared") {
    state.techElapsed.shared = 0;
    state.techRemaining.shared = state.settings.techSeconds * 1000;
  } else {
    state.techRemaining[state.mode.slice(5)] = state.settings.techSeconds * 1000;
  }
  state.lastRenderedTenth = null;
  renderBanks();
  renderClock(true);
  announceMessage(`${activeClock().name} reset.`);
}

function moveSegment(direction) {
  return jumpToSegment(state.segmentIndex + direction);
}

async function jumpToSegment(index) {
  const next = Math.max(0, Math.min(currentFormat().segments.length - 1, index));
  if (next === state.segmentIndex && state.mode === "speech") return;
  pauseTimer();
  await stopRecording();
  state.segmentIndex = next;
  state.mode = "speech";
  state.lastRenderedTenth = null;
  renderAll();
  announceMessage(`${activeClock().name}. ${spokenTime(activeClock().milliseconds)}.`);
}

async function activateMode(mode) {
  pauseTimer();
  if (mode !== "speech") await stopRecording();
  if (mode === "speech") state.mode = "speech";
  else if (["prep-aff", "prep-neg", "tech-shared", "tech-aff", "tech-neg"].includes(mode)) state.mode = mode;
  else return;
  state.lastRenderedTenth = null;
  renderAll();
  announceMessage(`${activeClock().name}. ${spokenTime(activeClock().milliseconds, activeClock().countUp)}.`);
}

async function useBank(mode) {
  if (mode === state.mode) {
    toggleTimer();
    return;
  }
  await activateMode(mode);
  if (state.mode === mode && mode !== "speech") startTimer();
}

function addAgreedTime(seconds) {
  if (state.mode !== "speech" || seconds <= 0) return;
  const milliseconds = seconds * 1000;
  state.segmentRemaining[state.segmentIndex] += milliseconds;
  state.adjustments[state.segmentIndex] += milliseconds;
  state.adjustmentHistory.push({ index: state.segmentIndex, milliseconds });
  state.lastRenderedTenth = null;
  renderSequence();
  renderClock(true);
  showToast(`Added ${formatClock(milliseconds)} to ${currentFormat().segments[state.segmentIndex].short}.`);
  announceMessage(`Added ${spokenTime(milliseconds).replace(" remaining", "")} of agreed time.`);
}

function undoAgreedTime() {
  for (let i = state.adjustmentHistory.length - 1; i >= 0; i -= 1) {
    const item = state.adjustmentHistory[i];
    if (item.index !== state.segmentIndex) continue;
    state.segmentRemaining[item.index] -= item.milliseconds;
    state.adjustments[item.index] -= item.milliseconds;
    state.adjustmentHistory.splice(i, 1);
    state.lastRenderedTenth = null;
    renderSequence();
    renderClock(true);
    showToast(`Removed the last +${formatClock(item.milliseconds)} adjustment.`);
    return;
  }
}

function openCustomTimeDialog() {
  $("#custom-minutes").value = "1";
  $("#custom-seconds").value = "0";
  elements.customTimeDialog.showModal();
  $("#custom-minutes").focus();
}

function applyCustomTime() {
  const seconds = normalizeDuration($("#custom-minutes").value, $("#custom-seconds").value);
  if (seconds < 1) {
    showToast("Enter at least one second.");
    return;
  }
  elements.customTimeDialog.close();
  addAgreedTime(seconds);
}

function handleMilestone(milestone, clock) {
  const messages = {
    60000: "One minute remaining.",
    30000: "Thirty seconds remaining.",
    10000: "Ten seconds remaining.",
    0: "Time. Overtime has started."
  };
  if (state.settings.announce) announceMessage(messages[milestone]);
  if (state.settings.sound && (milestone === 30000 || milestone === 0)) playAlert(milestone === 0);
  if (milestone === 30000 || milestone === 0) handleTimerNotifications(milestone, clock);
  if (milestone === 0) document.title = `TIME · ${clock.short} · jwh Debate Clock`;
}

function ensureAudioContext(force = false) {
  if ((!state.settings.sound && !force) || audioContext) {
    audioContext?.resume?.().catch(() => {});
    return;
  }
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (AudioContext) audioContext = new AudioContext();
}

function playAlert(atTime, options = {}) {
  stopActiveAlarm();
  const soundId = validSoundId(options.soundId || state.settings.soundId);
  const volume = normalizeAlarmVolume(options.volume ?? state.settings.soundVolume);

  if (soundId === "custom") {
    if (!state.customSound?.dataUrl) {
      showToast("Import a custom sound before selecting this option.");
      return;
    }
    const audio = new Audio(state.customSound.dataUrl);
    audio.volume = volume / 100;
    activeCustomAudio = audio;
    activeAlarmStop = () => {
      audio.pause();
      audio.currentTime = 0;
      if (activeCustomAudio === audio) activeCustomAudio = null;
    };
    audio.addEventListener("ended", () => {
      if (activeCustomAudio === audio) activeCustomAudio = null;
      if (activeAlarmStop) activeAlarmStop = null;
    }, { once: true });
    audio.play().catch(() => showToast("The custom sound could not be played by this device."));
    return;
  }

  if (soundId === "spoken" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined") {
    const utterance = new SpeechSynthesisUtterance(atTime ? "Time" : "Thirty seconds");
    utterance.volume = volume / 100;
    utterance.rate = 0.92;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    activeAlarmStop = () => window.speechSynthesis.cancel();
    return;
  }

  ensureAudioContext(true);
  if (!audioContext) return;
  audioContext.resume?.().catch(() => {});
  activeAlarmStop = playSynthAlarm(audioContext, soundId, volume, atTime);
}

function stopActiveAlarm() {
  if (activeAlarmStop) {
    try { activeAlarmStop(); } catch { /* The sound may already have ended. */ }
  }
  activeAlarmStop = null;
  if (activeCustomAudio) {
    activeCustomAudio.pause();
    activeCustomAudio = null;
  }
}

function handleTimerNotifications(milestone, clock) {
  const copy = notificationCopy(milestone, clock.name);
  if (state.settings.visualAlerts) showMilestoneBanner(copy, milestone === 0);
  if (shouldNotify(state.settings.notificationMode, milestone)) {
    showSystemNotification(copy).catch(() => {
      // The in-app alert remains available if an operating-system notification fails.
    });
  }
}

function showMilestoneBanner(copy, urgent = false) {
  window.clearTimeout(state.visualAlertTimeout);
  $("#milestone-banner-title").textContent = copy.title.replace(" · jwh Debate Clock", "");
  $("#milestone-banner-message").textContent = copy.body;
  elements.milestoneBanner.dataset.urgent = String(urgent);
  elements.milestoneBanner.hidden = false;
  state.visualAlertTimeout = window.setTimeout(dismissMilestoneBanner, urgent ? 15000 : 8000);
}

function dismissMilestoneBanner() {
  window.clearTimeout(state.visualAlertTimeout);
  state.visualAlertTimeout = null;
  if (elements.milestoneBanner) elements.milestoneBanner.hidden = true;
}

async function notificationPermissionAvailable(requestIfNeeded = false) {
  if (nativeStorageReady && window.Neutralino?.os?.showNotification) return true;
  if (!("Notification" in window) || !window.isSecureContext) return false;
  if (window.Notification.permission === "granted") return true;
  if (window.Notification.permission === "denied" || !requestIfNeeded) return false;
  return (await window.Notification.requestPermission()) === "granted";
}

async function showSystemNotification(copy) {
  if (nativeStorageReady && window.Neutralino?.os?.showNotification) {
    await window.Neutralino.os.showNotification(copy.title, copy.body, copy.icon);
    return true;
  }
  if (!(await notificationPermissionAvailable(false))) return false;
  const notification = new window.Notification(copy.title, {
    body: copy.body,
    icon: "./icons/appIcon.png",
    tag: `jwh-debate-clock-${copy.icon.toLowerCase()}`
  });
  notification.addEventListener("click", () => window.focus(), { once: true });
  return true;
}

async function testSystemNotification() {
  const allowed = await notificationPermissionAvailable(true);
  updateNotificationStatus();
  const copy = {
    title: "Test · jwh Debate Clock",
    body: "Computer notifications are working. Sounds remain a separate setting.",
    icon: "INFO"
  };
  if (!allowed) {
    showToast("Notifications are unavailable or were not allowed. The in-app visual alert still works.");
    showMilestoneBanner(copy, false);
    return;
  }
  try {
    await showSystemNotification(copy);
    if ($("#visual-alert-setting").checked) showMilestoneBanner(copy, false);
    showToast("Test notification sent.");
  } catch {
    showToast("The operating system could not display the test notification.");
  }
}

function updateNotificationStatus() {
  const status = $("#notification-status");
  const mode = validNotificationMode($("#notification-mode-setting").value);
  if (mode === "off") {
    status.textContent = "Computer notifications are off. Permission is requested only when you enable or test them.";
    return;
  }
  if (nativeStorageReady && window.Neutralino?.os?.showNotification) {
    status.textContent = "The desktop app will use operating-system notifications. Sounds remain optional.";
    return;
  }
  if (!("Notification" in window) || !window.isSecureContext) {
    status.textContent = "System notifications are unavailable here. Use the HTTPS site or the large in-app visual alert.";
    return;
  }
  const labels = {
    granted: "Browser notification permission is granted.",
    denied: "Browser notification permission is blocked. Change this site's permission to enable it.",
    default: "Permission will be requested when you save this setting or press Test notification."
  };
  status.textContent = labels[window.Notification.permission] || labels.default;
}

async function toggleRecording() {
  if (state.recording.status === "recording") {
    await stopRecording();
    return;
  }
  if (state.recording.status === "idle") await startRecording();
}

async function startRecording() {
  if (state.mode !== "speech") {
    showToast("Return to a speech before recording.");
    return;
  }
  if (state.settings.recordingStorage === "ask") {
    const accepted = await requestRecordingConsent();
    if (!accepted) return;
  }
  if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === "undefined") {
    showToast("Audio recording is not supported by this system web view.");
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    const mimeType = chooseRecordingMime((type) => window.MediaRecorder.isTypeSupported(type));
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const segment = currentFormat().segments[state.segmentIndex];
    state.recording = {
      status: "recording",
      recorder,
      stream,
      chunks: [],
      startedAt: Date.now(),
      stopResolve: null,
      context: {
        formatName: currentFormat().name,
        segmentIndex: state.segmentIndex,
        short: segment.short,
        name: segment.name,
        side: segment.side,
        roundId: state.roundId
      }
    };
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data?.size) state.recording.chunks.push(event.data);
    });
    recorder.addEventListener("stop", finalizeRecording, { once: true });
    recorder.addEventListener("error", () => {
      releaseMicrophone();
      resetRecordingState();
      updateRecordingUi();
      showToast("Recording stopped because the microphone reported an error.");
    }, { once: true });
    recorder.start(1000);
    updateRecordingUi();
    announceMessage(`Recording ${segment.short} started. Audio is ${state.settings.recordingStorage === "local" ? "saved locally" : "session only"}.`);
  } catch (error) {
    const denied = error?.name === "NotAllowedError" || error?.name === "SecurityError";
    showToast(denied
      ? "Microphone access was not granted. You can allow it in system privacy settings."
      : "The microphone could not be started. Check that another app is not using it.");
  }
}

function requestRecordingConsent() {
  $("input[name='recording-consent'][value='session']").checked = true;
  $("#consent-save-prep").checked = state.settings.savePrepHistory;
  elements.recordingConsentDialog.returnValue = "";
  elements.recordingConsentDialog.showModal();
  return new Promise((resolve) => {
    elements.recordingConsentDialog.addEventListener("close", () => {
      resolve(elements.recordingConsentDialog.returnValue === "accepted");
    }, { once: true });
  });
}

function acceptRecordingConsent() {
  state.settings.recordingStorage = $("input[name='recording-consent']:checked").value;
  state.settings.savePrepHistory = $("#consent-save-prep").checked;
  persistPreferences();
  if (state.settings.savePrepHistory) persistPrepHistory();
  elements.recordingConsentDialog.close("accepted");
  renderReview();
}

function stopRecording() {
  if (state.recording.status === "stopping") {
    return new Promise((resolve) => {
      const priorResolve = state.recording.stopResolve;
      state.recording.stopResolve = () => {
        priorResolve?.();
        resolve();
      };
    });
  }
  if (state.recording.status !== "recording") return Promise.resolve();
  state.recording.status = "stopping";
  updateRecordingUi();
  return new Promise((resolve) => {
    state.recording.stopResolve = resolve;
    try {
      state.recording.recorder.stop();
    } catch {
      releaseMicrophone();
      resetRecordingState();
      updateRecordingUi();
      resolve();
    }
  });
}

async function finalizeRecording() {
  const snapshot = state.recording;
  if (!snapshot.context) {
    const resolveStop = snapshot.stopResolve;
    releaseMicrophone();
    resetRecordingState();
    updateRecordingUi();
    resolveStop?.();
    return;
  }
  const mimeType = snapshot.recorder?.mimeType || snapshot.chunks[0]?.type || "audio/webm";
  const blob = new Blob(snapshot.chunks, { type: mimeType });
  const durationMs = Math.max(0, Date.now() - snapshot.startedAt);
  const id = createId("recording");
  const extension = recordingExtension(mimeType);
  const createdAt = new Date().toISOString();
  const fileName = `${safeFilePart(snapshot.context.short)}-${createdAt.replaceAll(":", "-")}-${id}.${extension}`;
  const metadata = {
    id,
    name: `${snapshot.context.short} · ${snapshot.context.name}`,
    short: snapshot.context.short,
    formatName: snapshot.context.formatName,
    side: snapshot.context.side,
    roundId: snapshot.context.roundId,
    createdAt,
    durationMs,
    mimeType,
    fileName,
    storage: "session",
    backend: "session"
  };

  releaseMicrophone();
  let fileSaved = false;
  let browserSaved = false;
  try {
    if (state.settings.recordingStorage === "local" && nativeStorageReady) {
      await saveRecordingFile(metadata, blob);
      fileSaved = true;
      metadata.storage = "local";
      metadata.backend = "native";
    } else if (state.settings.recordingStorage === "local" && browserStorageReady) {
      metadata.storage = "local";
      metadata.backend = "browser";
      await saveBrowserRecording(metadata, blob);
      browserSaved = true;
      recordingBlobs.set(id, blob);
    } else {
      recordingBlobs.set(id, blob);
    }
    state.recordings.unshift(metadata);
    if (metadata.storage === "local") await persistRecordingMetadata();
    showToast(`${metadata.short} recording ${metadata.storage === "local" ? "saved on this device" : "kept for this session"}.`);
    announceMessage(`${metadata.short} recording stopped and ${metadata.storage === "local" ? "saved locally" : "kept for this session"}.`);
  } catch {
    if (fileSaved) {
      try { await window.Neutralino.filesystem.remove(await recordingFilePath(metadata.fileName)); } catch { /* Best effort cleanup. */ }
    }
    if (browserSaved) {
      try { await deleteBrowserRecording(metadata.id); } catch { /* Best effort cleanup. */ }
    }
    metadata.storage = "session";
    metadata.backend = "session";
    recordingBlobs.set(id, blob);
    if (!state.recordings.includes(metadata)) state.recordings.unshift(metadata);
    persistRecordingMetadata().catch(() => {});
    showToast("Local saving failed, so the recording is session-only. Export it before closing the app.");
  } finally {
    const resolveStop = snapshot.stopResolve;
    resetRecordingState();
    updateRecordingUi();
    renderReview();
    resolveStop?.();
  }
}

function releaseMicrophone() {
  state.recording.stream?.getTracks().forEach((track) => track.stop());
}

function resetRecordingState() {
  state.recording = {
    status: "idle",
    recorder: null,
    stream: null,
    chunks: [],
    startedAt: 0,
    stopResolve: null,
    context: null
  };
}

function updateRecordingUi() {
  const isRecording = state.recording.status === "recording";
  const isStopping = state.recording.status === "stopping";
  elements.record.setAttribute("aria-pressed", String(isRecording || isStopping));
  const recordLabel = isRecording ? "Stop recording" : isStopping ? "Saving recording" : "Record speech";
  elements.record.setAttribute("aria-label", recordLabel);
  elements.record.title = `${recordLabel} (D)`;
  elements.record.dataset.state = state.recording.status;
  elements.record.disabled = state.mode !== "speech" || isStopping;
  elements.recordingIndicator.hidden = !isRecording;
  updateRecordingIndicator();
}

function updateRecordingIndicator() {
  if (state.recording.status !== "recording") return;
  elements.recordingElapsed.textContent = formatClock(Date.now() - state.recording.startedAt, true);
}

async function saveRecordingFile(metadata, blob) {
  const directory = await recordingsDirectory();
  try {
    await window.Neutralino.filesystem.createDirectory(directory);
  } catch {
    // The directory normally already exists after the first saved recording.
  }
  const filePath = await recordingFilePath(metadata.fileName);
  await window.Neutralino.filesystem.writeBinaryFile(filePath, await blob.arrayBuffer());
}

async function recordingsDirectory() {
  return window.Neutralino.filesystem.getJoinedPath(window.NL_DATAPATH, "recordings");
}

async function recordingFilePath(fileName) {
  if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) throw new Error("Unsafe recording filename.");
  return window.Neutralino.filesystem.getJoinedPath(await recordingsDirectory(), fileName);
}

async function persistRecordingMetadata(list = state.recordings) {
  if (!nativeStorageReady) return;
  const savedOnly = list.filter((recording) => recording.storage === "local" && recording.backend !== "browser");
  await window.Neutralino.storage.setData(RECORDINGS_STORAGE_KEY, JSON.stringify(savedOnly));
}

function finalizePrepSession() {
  const session = state.activePrepSession;
  if (!session) return;
  state.activePrepSession = null;
  const usedMs = prepUse(session.startedRemainingMs, state.prepRemaining[session.team]);
  if (usedMs < 500) return;
  const segment = currentFormat().segments[session.segmentIndex];
  const entry = {
    id: createId("prep"),
    roundId: state.roundId,
    formatName: currentFormat().name,
    team: session.team,
    teamName: session.team === "aff" ? state.settings.affName : state.settings.negName,
    beforeSpeech: segment?.short || `Speech ${session.segmentIndex + 1}`,
    startedAt: session.startedAt,
    stoppedAt: new Date().toISOString(),
    usedMs,
    remainingMs: state.prepRemaining[session.team],
    storage: state.settings.savePrepHistory ? "local" : "session",
    backend: state.settings.savePrepHistory ? (nativeStorageReady ? "native" : "browser") : "session"
  };
  state.prepHistory.unshift(entry);
  state.prepHistory = state.prepHistory.slice(0, 100);
  if (state.settings.savePrepHistory) persistPrepHistory();
  renderReview();
}

function persistPrepHistory() {
  if (state.settings.savePrepHistory) {
    state.prepHistory.forEach((entry) => {
      entry.storage = "local";
      entry.backend = nativeStorageReady ? "native" : "browser";
    });
  }
  const savedOnly = state.prepHistory.filter((entry) => entry.storage === "local");
  if (nativeStorageReady) {
    return window.Neutralino.storage.setData(PREP_HISTORY_STORAGE_KEY, JSON.stringify(savedOnly));
  }
  if (browserStorageReady) return replaceBrowserPrepHistory(savedOnly);
  return Promise.resolve();
}

function renderReview() {
  const recordingModeLabels = { ask: "Recordings ask first", session: "Recordings are session-only", local: "Recordings save locally" };
  elements.privacySummary.textContent = `${recordingModeLabels[state.settings.recordingStorage]} · prep log ${state.settings.savePrepHistory ? "saves locally" : "is session-only"}`;
  renderRecordings();
  renderPrepHistory();
  const count = state.recordings.length + state.prepHistory.length;
  elements.reviewCount.textContent = String(count);
  elements.reviewCount.hidden = count === 0;
  updateRecordingUi();
}

function renderRecordings() {
  elements.recordingsEmpty.hidden = state.recordings.length > 0;
  elements.recordingsList.innerHTML = state.recordings.map((recording) => `
    <li class="history-item">
      <div class="history-item-title">
        <strong>${escapeHtml(recording.name)}</strong>
        <small>${escapeHtml(recording.formatName)} · ${formatDateTime(recording.createdAt)} · ${formatClock(recording.durationMs, true)}</small>
        <span class="storage-badge">${recording.storage === "local" ? "Saved locally" : "Session only"}</span>
      </div>
      <div class="history-item-actions" aria-label="Actions for ${escapeHtml(recording.name)}">
        <button class="pill-button small" type="button" data-recording-action="play" data-recording-id="${recording.id}">Play</button>
        <button class="pill-button small ghost" type="button" data-recording-action="export" data-recording-id="${recording.id}">Export</button>
        <button class="text-button danger-text" type="button" data-recording-action="delete" data-recording-id="${recording.id}">Delete</button>
      </div>
    </li>`).join("");
}

function renderPrepHistory() {
  elements.prepEmpty.hidden = state.prepHistory.length > 0;
  $("#clear-prep-button").disabled = state.prepHistory.length === 0;
  $("#export-prep-button").disabled = state.prepHistory.length === 0;
  elements.prepHistoryList.innerHTML = state.prepHistory.map((entry) => `
    <li class="history-item">
      <div class="history-item-title">
        <strong>${escapeHtml(entry.teamName)} prep before ${escapeHtml(entry.beforeSpeech)}</strong>
        <small>${formatDateTime(entry.stoppedAt)} · ${escapeHtml(entry.formatName)}</small>
      </div>
      <span class="storage-badge">${entry.storage === "local" ? "Saved locally" : "Session"}</span>
      <p class="history-detail">Used ${formatClock(entry.usedMs, true)} · ${formatClock(entry.remainingMs)} remaining</p>
    </li>`).join("");
}

async function handleRecordingAction(event) {
  const button = event.target.closest("button[data-recording-action]");
  if (!button) return;
  const recording = state.recordings.find((item) => item.id === button.dataset.recordingId);
  if (!recording) return;
  if (button.dataset.recordingAction === "play") await playRecording(recording);
  else if (button.dataset.recordingAction === "export") await exportRecording(recording);
  else if (button.dataset.recordingAction === "delete") await deleteRecording(recording);
}

async function recordingBlob(recording) {
  if (recording.storage === "session") return recordingBlobs.get(recording.id) || null;
  if (recording.backend === "browser") return recordingBlobs.get(recording.id) || null;
  const bytes = await window.Neutralino.filesystem.readBinaryFile(await recordingFilePath(recording.fileName));
  return new Blob([bytes], { type: recording.mimeType });
}

async function playRecording(recording) {
  try {
    const blob = await recordingBlob(recording);
    if (!blob) throw new Error("Recording data is unavailable.");
    if (activeRecordingUrl) URL.revokeObjectURL(activeRecordingUrl);
    activeRecordingUrl = URL.createObjectURL(blob);
    elements.recordingPlayer.src = activeRecordingUrl;
    elements.audioPlayerLabel.textContent = recording.name;
    elements.audioPlayerWrap.hidden = false;
    try { await elements.recordingPlayer.play(); } catch { /* Native controls remain available. */ }
  } catch {
    showToast("This recording could not be opened. It may have been moved or deleted outside the app.");
  }
}

async function exportRecording(recording) {
  try {
    const blob = await recordingBlob(recording);
    if (!blob) throw new Error("Recording data is unavailable.");
    await saveBlobWithDialog(blob, `${safeFilePart(recording.short)}-${recording.createdAt.slice(0, 10)}.${recordingExtension(recording.mimeType)}`, [recordingExtension(recording.mimeType)]);
  } catch {
    showToast("The recording could not be exported.");
  }
}

async function deleteRecording(recording) {
  const confirmed = await confirmAction({
    title: "Delete this recording?",
    message: `${recording.name} will be removed from this app. Export it first if you want a copy.`,
    confirmLabel: "Delete recording"
  });
  if (!confirmed) return;
  try {
    if (recording.storage === "local" && recording.backend === "browser") {
      await deleteBrowserRecording(recording.id);
    } else if (recording.storage === "local") {
      await window.Neutralino.filesystem.remove(await recordingFilePath(recording.fileName));
    }
    recordingBlobs.delete(recording.id);
    state.recordings = state.recordings.filter((item) => item.id !== recording.id);
    await persistRecordingMetadata();
    if (elements.audioPlayerLabel.textContent === recording.name) clearAudioPlayer();
    renderReview();
    showToast("Recording deleted.");
  } catch {
    showToast("The recording could not be deleted. Check file permissions and try again.");
  }
}

async function clearPrepHistory() {
  const confirmed = await confirmAction({
    title: "Clear prep history?",
    message: "Every saved and session prep snapshot will be removed. This does not change the current prep clocks.",
    confirmLabel: "Clear history"
  });
  if (!confirmed) return;
  state.prepHistory = [];
  await persistPrepHistory();
  renderReview();
  showToast("Prep history cleared.");
}

async function eraseAllSavedData() {
  const confirmed = await confirmAction({
    title: "Erase all saved review data?",
    message: "All recordings and prep snapshots known to this app will be deleted from this device. Export anything you want to keep first.",
    confirmLabel: "Erase all data"
  });
  if (!confirmed) return;
  const failed = [];
  for (const recording of state.recordings) {
    if (recording.storage !== "local") continue;
    try {
      if (recording.backend === "browser") await deleteBrowserRecording(recording.id);
      else await window.Neutralino.filesystem.remove(await recordingFilePath(recording.fileName));
    } catch {
      failed.push(recording);
    }
  }
  const retainedBrowserBlobs = failed
    .filter((recording) => recording.backend === "browser" && recordingBlobs.has(recording.id))
    .map((recording) => [recording.id, recordingBlobs.get(recording.id)]);
  recordingBlobs.clear();
  retainedBrowserBlobs.forEach(([id, blob]) => recordingBlobs.set(id, blob));
  state.recordings = failed;
  state.prepHistory = [];
  await Promise.all([persistRecordingMetadata(), persistPrepHistory()]);
  clearAudioPlayer();
  renderReview();
  showToast(failed.length ? `${failed.length} recording could not be erased.` : "Saved recordings and prep history erased.");
}

async function exportPrepHistory() {
  if (!state.prepHistory.length) return;
  const rows = [
    ["Date", "Format", "Team", "Before speech", "Used seconds", "Remaining seconds"],
    ...state.prepHistory.map((entry) => [
      entry.stoppedAt,
      entry.formatName,
      entry.teamName,
      entry.beforeSpeech,
      Math.round(entry.usedMs / 1000),
      Math.round(entry.remainingMs / 1000)
    ])
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  await saveBlobWithDialog(new Blob([csv], { type: "text/csv" }), "jwh-prep-history.csv", ["csv"]);
}

async function saveBlobWithDialog(blob, defaultName, extensions) {
  if (nativeStorageReady) {
    const path = await window.Neutralino.os.showSaveDialog("Export from jwh Debate Clock", {
      defaultPath: defaultName,
      filters: [{ name: "Export file", extensions }],
      forceOverwrite: false
    });
    if (!path) return;
    await window.Neutralino.filesystem.writeBinaryFile(path, await blob.arrayBuffer());
    showToast("Export saved.");
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = defaultName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function clearAudioPlayer() {
  elements.recordingPlayer.pause();
  elements.recordingPlayer.removeAttribute("src");
  elements.audioPlayerWrap.hidden = true;
  if (activeRecordingUrl) URL.revokeObjectURL(activeRecordingUrl);
  activeRecordingUrl = null;
}

function sanitizeRecordingMetadata(recording) {
  if (!recording || typeof recording !== "object") return null;
  if (!/^[a-zA-Z0-9._-]+$/.test(recording.fileName || "")) return null;
  const id = String(recording.id || "").replace(/[^a-zA-Z0-9_-]/g, "") || createId("recording");
  return {
    id,
    name: String(recording.name || "Speech recording").slice(0, 120),
    short: String(recording.short || "Speech").slice(0, 12),
    formatName: String(recording.formatName || "Debate").slice(0, 40),
    side: ["aff", "neg", "neutral"].includes(recording.side) ? recording.side : "neutral",
    roundId: String(recording.roundId || ""),
    createdAt: validIso(recording.createdAt),
    durationMs: Math.max(0, Number(recording.durationMs) || 0),
    mimeType: String(recording.mimeType || "audio/webm").slice(0, 80),
    fileName: recording.fileName,
    storage: "local",
    backend: recording.backend === "browser" ? "browser" : "native"
  };
}

function sanitizePrepEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const id = String(entry.id || "").replace(/[^a-zA-Z0-9_-]/g, "") || createId("prep");
  return {
    id,
    roundId: String(entry.roundId || ""),
    formatName: String(entry.formatName || "Debate").slice(0, 40),
    team: entry.team === "neg" ? "neg" : "aff",
    teamName: String(entry.teamName || (entry.team === "neg" ? "Negative" : "Affirmative")).slice(0, 32),
    beforeSpeech: String(entry.beforeSpeech || "Speech").slice(0, 16),
    startedAt: validIso(entry.startedAt),
    stoppedAt: validIso(entry.stoppedAt),
    usedMs: Math.max(0, Number(entry.usedMs) || 0),
    remainingMs: Number(entry.remainingMs) || 0,
    storage: "local",
    backend: entry.backend === "browser" ? "browser" : "native"
  };
}

function validIso(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? new Date().toISOString() : date.toISOString();
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function csvCell(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function renderBanks() {
  const affName = escapeHtml(state.settings.affName || "Affirmative");
  const negName = escapeHtml(state.settings.negName || "Negative");
  const format = currentFormat();
  const tech = state.settings.techSeconds * 1000;
  const groups = { aff: [], shared: [], neg: [] };

  groups.aff.push(bankCard("prep-aff", affName, "Prep", state.prepRemaining.aff, format.prep.aff * 1000, false, "A", "aff"));
  groups.neg.push(bankCard("prep-neg", negName, "Prep", state.prepRemaining.neg, format.prep.neg * 1000, false, "G", "neg"));

  if (state.settings.techMode === "countup") {
    groups.shared.push(bankCard("tech-shared", "Both teams", "Tech", state.techElapsed.shared, 0, true, "", "neutral"));
  } else if (state.settings.techMode === "shared") {
    groups.shared.push(bankCard("tech-shared", "Shared", "Tech", state.techRemaining.shared, tech, false, "", "neutral"));
  } else if (state.settings.techMode === "per-team") {
    groups.aff.push(bankCard("tech-aff", affName, "Tech", state.techRemaining.aff, tech, false, "", "aff"));
    groups.neg.push(bankCard("tech-neg", negName, "Tech", state.techRemaining.neg, tech, false, "", "neg"));
  }

  elements.bankGrid.dataset.hasShared = String(groups.shared.length > 0);
  elements.bankGrid.innerHTML = Object.entries(groups)
    .filter(([, cards]) => cards.length)
    .map(([group, cards]) => `<div class="bank-col" data-col="${group}">${cards.join("")}</div>`)
    .join("");
}

function bankCard(mode, team, label, milliseconds, total, countUp, shortcut, side) {
  const isActive = state.mode === mode;
  const running = isActive && state.running;
  const action = running ? "Pause" : isActive ? "Resume" : "Start";
  const shortcutText = shortcut ? ` (${shortcut})` : "";
  const fraction = countUp || !total ? 0 : 1 - Math.max(0, milliseconds) / total;
  const empty = !countUp && milliseconds <= 0;
  return `
    <button class="bank-card" type="button" data-bank="${mode}" data-bank-card="${mode}" data-side="${side}" data-active="${isActive}" data-running="${running}" data-empty="${empty}" aria-pressed="${running}" aria-label="${action} ${stripTags(team)} ${label.toLowerCase()}${shortcutText}">
      <span class="bank-top">
        <span class="bank-label"><span class="bank-kind">${label}</span><span class="bank-team">${team}</span></span>
        ${shortcut ? `<kbd aria-hidden="true">${shortcut}</kbd>` : ""}
      </span>
      <span class="bank-time" data-bank-time="${mode}">${formatClock(milliseconds, countUp)}</span>
      <span class="bank-meter" aria-hidden="true"><span data-bank-meter="${mode}" style="transform:scaleX(${fraction.toFixed(4)})"></span></span>
      <span class="bank-action" data-bank-action="${mode}">${running ? "Running · tap to pause" : isActive ? "Paused · tap to resume" : empty ? "Used up" : "Tap to start"}</span>
    </button>`;
}

function updateBankTimes() {
  const format = currentFormat();
  const tech = state.settings.techSeconds * 1000;
  const values = {
    "prep-aff": [state.prepRemaining.aff, false, format.prep.aff * 1000],
    "prep-neg": [state.prepRemaining.neg, false, format.prep.neg * 1000],
    "tech-shared": state.settings.techMode === "countup"
      ? [state.techElapsed.shared, true, 0]
      : [state.techRemaining.shared, false, tech],
    "tech-aff": [state.techRemaining.aff, false, tech],
    "tech-neg": [state.techRemaining.neg, false, tech]
  };
  Object.entries(values).forEach(([mode, [milliseconds, countUp, total]]) => {
    const target = document.querySelector(`[data-bank-time="${mode}"]`);
    if (target) target.textContent = formatClock(milliseconds, countUp);
    const meter = document.querySelector(`[data-bank-meter="${mode}"]`);
    if (meter && total) meter.style.transform = `scaleX(${Math.min(1, 1 - Math.max(0, milliseconds) / total).toFixed(4)})`;
    const card = document.querySelector(`[data-bank-card="${mode}"]`);
    if (card) card.dataset.empty = String(!countUp && milliseconds <= 0);
  });
}

function renderSequence() {
  const format = currentFormat();
  elements.sequence.innerHTML = format.segments.map((segment, index) => {
    const status = index < state.segmentIndex ? "done" : index === state.segmentIndex ? "current" : "upcoming";
    return `
    <li data-status="${status}" data-side="${segment.side}">
      <button type="button" data-segment="${index}" ${status === "current" ? 'aria-current="step"' : ""} aria-label="Go to speech ${index + 1}: ${escapeHtml(segment.name)}" title="${escapeHtml(segment.name)}">
        <span class="sequence-name">${escapeHtml(segment.short)}</span>
        <span class="sequence-time">${formatClock(segment.seconds * 1000 + state.adjustments[index])}</span>
      </button>
    </li>`;
  }).join("");
  centerCurrentSequenceItem();
  const next = format.segments[state.segmentIndex + 1];
  elements.nextUp.textContent = next ? `Next: ${next.name} · ${formatClock(next.seconds * 1000)}` : "Final speech";
}

function centerCurrentSequenceItem() {
  // Scroll only the sequence strip; scrollIntoView would also move the page.
  const list = elements.sequence;
  const current = list.querySelector('[aria-current="step"]')?.parentElement;
  if (!current || list.scrollWidth <= list.clientWidth) return;
  const target = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
  list.scrollTo?.({ left: Math.max(0, target), behavior: "smooth" });
}

function renderPresetOptions() {
  const builtIns = Object.values(BUILT_IN_FORMATS).map((format) =>
    `<option value="${format.id}">${escapeHtml(format.name)}</option>`
  );
  if (state.customFormat) builtIns.push(`<option value="custom">${escapeHtml(state.customFormat.name)} · Custom</option>`);
  elements.preset.innerHTML = builtIns.join("");
  elements.preset.value = state.formatId;
}

function renderSoundOptions() {
  $("#alarm-sound-setting").innerHTML = SOUND_OPTIONS.map((option) =>
    `<option value="${option.id}">${escapeHtml(option.label)}</option>`
  ).join("");
}

function updateSoundDescription() {
  const selected = SOUND_OPTIONS.find((option) => option.id === $("#alarm-sound-setting").value) || SOUND_OPTIONS[0];
  $("#alarm-sound-description").textContent = selected.description;
  updateCustomSoundStatus();
}

function updateSoundVolumeLabel() {
  $("#alarm-volume-value").textContent = `${normalizeAlarmVolume($("#alarm-volume-setting").value)}%`;
}

function updateCustomSoundStatus() {
  const status = $("#custom-sound-status");
  const removeButton = $("#remove-custom-sound-button");
  removeButton.disabled = !state.customSound;
  if (!state.customSound) {
    status.textContent = "No custom sound imported. Clips must be audio files, 10 seconds or shorter, and 1 MB or smaller.";
    return;
  }
  const duration = state.customSound.duration ? ` · ${state.customSound.duration.toFixed(1)} seconds` : "";
  const persistence = state.customSound.persistent ? "saved on this device" : "available for this session";
  status.textContent = `${state.customSound.name}${duration} · ${persistence}.`;
}

function previewSelectedSound() {
  const soundId = validSoundId($("#alarm-sound-setting").value);
  if (soundId === "custom" && !state.customSound) {
    showToast("Import an audio clip before previewing the custom sound.");
    $("#custom-sound-input").focus();
    return;
  }
  playAlert(true, {
    soundId,
    volume: $("#alarm-volume-setting").value
  });
  announceMessage(`Previewing ${SOUND_OPTIONS.find((option) => option.id === soundId)?.label || "alarm sound"}.`);
}

async function importCustomSound(event) {
  const input = event.currentTarget;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (!file.type.startsWith("audio/")) {
    showToast("Choose an audio file for the custom alarm.");
    return;
  }
  if (file.size > MAX_CUSTOM_SOUND_BYTES) {
    showToast("Custom alarm files must be 1 MB or smaller.");
    return;
  }

  try {
    const duration = await audioFileDuration(file);
    if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_CUSTOM_SOUND_SECONDS) {
      showToast("Choose an audio clip that is 10 seconds or shorter.");
      return;
    }
    const customSound = {
      name: file.name.slice(0, 120),
      mimeType: file.type.slice(0, 80),
      duration,
      dataUrl: await fileAsDataUrl(file),
      persistent: true
    };
    try {
      localStorage.setItem(CUSTOM_SOUND_KEY, JSON.stringify(customSound));
    } catch {
      customSound.persistent = false;
    }
    state.customSound = customSound;
    $("#alarm-sound-setting").value = "custom";
    updateSoundDescription();
    showToast(customSound.persistent ? "Custom alarm saved on this device." : "Storage was full, so the custom alarm is session-only.");
    previewSelectedSound();
  } catch {
    showToast("That audio file could not be read. Try MP3, WAV, M4A, OGG, or WebM.");
  }
}

function audioFileDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const finish = (callback, value) => {
      window.clearTimeout(timeout);
      URL.revokeObjectURL(url);
      callback(value);
    };
    const timeout = window.setTimeout(() => finish(reject, new Error("Audio metadata timed out.")), 5000);
    audio.preload = "metadata";
    audio.addEventListener("loadedmetadata", () => finish(resolve, audio.duration), { once: true });
    audio.addEventListener("error", () => finish(reject, new Error("Invalid audio file.")), { once: true });
    audio.src = url;
  });
}

function fileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(reader.result), { once: true });
    reader.addEventListener("error", () => reject(reader.error || new Error("File reading failed.")), { once: true });
    reader.readAsDataURL(file);
  });
}

function removeCustomSound() {
  if (!state.customSound) return;
  stopActiveAlarm();
  state.customSound = null;
  localStorage.removeItem(CUSTOM_SOUND_KEY);
  if (state.settings.soundId === "custom") {
    state.settings.soundId = "xrexs";
    persistPreferences();
  }
  $("#alarm-sound-setting").value = "xrexs";
  updateSoundDescription();
  showToast("The imported custom alarm was removed from this device.");
}

function readAppearanceColors() {
  return normalizeCustomColors({
    background: $("#background-color-setting").value,
    surface: $("#surface-color-setting").value,
    text: $("#text-color-setting").value,
    accent: $("#accent-color-setting").value
  });
}

function setAppearanceColorInputs(value) {
  const colors = normalizeCustomColors(value);
  $("#background-color-setting").value = colors.background;
  $("#surface-color-setting").value = colors.surface;
  $("#text-color-setting").value = colors.text;
  $("#accent-color-setting").value = colors.accent;
}

function updateAppearanceCustomizer() {
  const enabled = $("#custom-colors-setting").checked;
  $("#custom-color-fields").hidden = !enabled;
  $("#custom-colors-setting").setAttribute("aria-expanded", String(enabled));

  const report = paletteReport(readAppearanceColors());
  const preview = $("#appearance-preview");
  const previewButton = $("#appearance-preview-button");
  const fontScale = Math.max(1, Math.min(1.5, Number($("#text-size-setting").value) / 100 || 1));
  if (enabled) {
    preview.style.background = report.colors.surface;
    preview.style.color = report.colors.text;
    preview.style.borderColor = report.colors.text;
    preview.style.boxShadow = `0 0 0 8px ${report.colors.background}`;
    previewButton.style.background = report.colors.accent;
    previewButton.style.color = report.accentText;
  } else {
    ["background", "color", "border-color", "box-shadow"].forEach((property) => preview.style.removeProperty(property));
    ["background", "color"].forEach((property) => previewButton.style.removeProperty(property));
  }
  preview.style.fontFamily = fontCssStack($("#font-family-setting").value);
  preview.style.fontSize = `${fontScale}rem`;
  preview.style.letterSpacing = characterSpacingValue($("#character-spacing-setting").value);
  preview.style.lineHeight = lineSpacingValue($("#line-spacing-setting").value);

  const status = $("#color-contrast-status");
  status.dataset.pass = String(report.meetsAA);
  const pageRatio = report.backgroundRatio.toFixed(1);
  const panelRatio = report.surfaceRatio.toFixed(1);
  const buttonRatio = report.accentRatio.toFixed(1);
  status.textContent = report.meetsAA
    ? `Meets WCAG AA: text ${pageRatio}:1 on the page, ${panelRatio}:1 on panels, and button text ${buttonRatio}:1.`
    : `Below WCAG AA: text is ${pageRatio}:1 on the page and ${panelRatio}:1 on panels. Aim for at least 4.5:1 or press Improve contrast.`;
}

function improveAppearanceContrast() {
  setAppearanceColorInputs(improvePalette(readAppearanceColors()));
  updateAppearanceCustomizer();
  announceMessage("Colors adjusted to meet minimum text contrast.");
}

function resetAppearanceChoices() {
  $("#theme-setting").value = "system";
  $("#contrast-setting").value = "standard";
  $("#text-size-setting").value = "100";
  $("#font-family-setting").value = "system";
  $("#character-spacing-setting").value = "standard";
  $("#line-spacing-setting").value = "standard";
  $("#custom-colors-setting").checked = false;
  setAppearanceColorInputs(DEFAULT_CUSTOM_COLORS);
  updateAppearanceCustomizer();
  showToast("Appearance choices reset in this form. Save settings to apply them.");
}

function openSettings() {
  const settings = state.settings;
  $("#aff-name").value = settings.affName;
  $("#neg-name").value = settings.negName;
  $("#theme-setting").value = settings.theme;
  $("#contrast-setting").value = settings.contrast;
  $("#text-size-setting").value = settings.textSize;
  $("#font-family-setting").value = settings.fontFamily;
  $("#character-spacing-setting").value = settings.characterSpacing;
  $("#line-spacing-setting").value = settings.lineSpacing;
  $("#custom-colors-setting").checked = settings.customColorsEnabled;
  setAppearanceColorInputs(settings.customColors);
  $("#sound-setting").checked = settings.sound;
  $("#alarm-sound-setting").value = settings.soundId;
  $("#alarm-volume-setting").value = settings.soundVolume;
  $("#notification-mode-setting").value = settings.notificationMode;
  $("#visual-alert-setting").checked = settings.visualAlerts;
  $("#announce-setting").checked = settings.announce;
  $("#tech-mode-setting").value = settings.techMode;
  $("#tech-minutes").value = Math.floor(settings.techSeconds / 60);
  $("#tech-seconds").value = settings.techSeconds % 60;
  $("#recording-storage-setting").value = settings.recordingStorage;
  $("#save-prep-setting").checked = settings.savePrepHistory;
  updateTechDurationVisibility();
  updateSoundDescription();
  updateSoundVolumeLabel();
  updateNotificationStatus();
  updateAppearanceCustomizer();
  selectSettingsTab("round");
  elements.settingsDialog.showModal();
  $("#aff-name").focus();
}

function updateTechDurationVisibility() {
  const mode = $("#tech-mode-setting").value;
  $("#tech-duration-fields").hidden = mode === "countup" || mode === "off";
}

async function saveSettings() {
  const previousTechMode = state.settings.techMode;
  const previousTechSeconds = state.settings.techSeconds;
  const techSeconds = normalizeDuration($("#tech-minutes").value, $("#tech-seconds").value);
  const techMode = $("#tech-mode-setting").value;
  const soundId = validSoundId($("#alarm-sound-setting").value);
  let notificationMode = validNotificationMode($("#notification-mode-setting").value);
  if (["shared", "per-team"].includes(techMode) && techSeconds < 1) {
    showToast("A fixed tech allowance needs at least one second.");
    $("#tech-minutes").focus();
    return;
  }
  if (soundId === "custom" && !state.customSound) {
    showToast("Import a custom sound or choose another alarm style.");
    $("#alarm-sound-setting").focus();
    return;
  }
  if (notificationMode !== "off" && !(await notificationPermissionAvailable(true))) {
    notificationMode = "off";
    $("#notification-mode-setting").value = "off";
    updateNotificationStatus();
    showToast("Notifications were not allowed, so they remain off. The in-app visual alert can still be used.");
  }
  state.settings = {
    affName: $("#aff-name").value.trim() || "Affirmative",
    negName: $("#neg-name").value.trim() || "Negative",
    theme: $("#theme-setting").value,
    contrast: $("#contrast-setting").value,
    textSize: $("#text-size-setting").value,
    fontFamily: validFontFamily($("#font-family-setting").value),
    characterSpacing: validCharacterSpacing($("#character-spacing-setting").value),
    lineSpacing: validLineSpacing($("#line-spacing-setting").value),
    customColorsEnabled: $("#custom-colors-setting").checked,
    customColors: readAppearanceColors(),
    sound: $("#sound-setting").checked,
    soundId,
    soundVolume: normalizeAlarmVolume($("#alarm-volume-setting").value),
    notificationMode,
    visualAlerts: $("#visual-alert-setting").checked,
    announce: $("#announce-setting").checked,
    techMode,
    techSeconds,
    recordingStorage: $("#recording-storage-setting").value,
    savePrepHistory: $("#save-prep-setting").checked
  };
  if (previousTechMode !== techMode || previousTechSeconds !== techSeconds) {
    state.techRemaining = { shared: techSeconds * 1000, aff: techSeconds * 1000, neg: techSeconds * 1000 };
    state.techElapsed = { shared: 0 };
    if (state.mode.startsWith("tech")) state.mode = "speech";
  }
  persistPreferences();
  if (!state.settings.visualAlerts) dismissMilestoneBanner();
  if (state.settings.savePrepHistory) persistPrepHistory();
  applyAppearance();
  elements.settingsDialog.close();
  renderAll();
  showToast("Settings saved.");
}

function applyAppearance() {
  const root = document.documentElement;
  if (state.settings.theme === "system") root.removeAttribute("data-theme");
  else root.dataset.theme = state.settings.theme;
  root.dataset.contrast = state.settings.contrast;
  root.dataset.font = validFontFamily(state.settings.fontFamily);
  root.dataset.characterSpacing = validCharacterSpacing(state.settings.characterSpacing);
  root.dataset.lineSpacing = validLineSpacing(state.settings.lineSpacing);
  root.dataset.customColors = String(state.settings.customColorsEnabled);
  root.style.setProperty("--font-scale", String(Number(state.settings.textSize) / 100));
  const variables = paletteVariables(state.settings.customColors);
  Object.keys(variables).forEach((property) => root.style.removeProperty(property));
  if (state.settings.customColorsEnabled) {
    Object.entries(variables).forEach(([property, value]) => root.style.setProperty(property, value));
  }
}

function openFormatEditor() {
  editorFormat = copyFormat(currentFormat());
  $("#format-name").value = editorFormat.name;
  $("#aff-prep-minutes").value = Math.floor(editorFormat.prep.aff / 60);
  $("#neg-prep-minutes").value = Math.floor(editorFormat.prep.neg / 60);
  renderEditorSegments();
  elements.formatDialog.showModal();
  $("#format-name").focus();
}

function renderEditorSegments(focusIndex = null) {
  $("#segment-editor").innerHTML = editorFormat.segments.map((segment, index) => `
    <div class="segment-row" data-segment-row="${index}" data-side="${segment.side}">
      <span class="segment-number" aria-hidden="true">${index + 1}</span>
      <label><span class="row-label">Short name</span><input data-field="short" data-index="${index}" maxlength="12" value="${escapeHtml(segment.short)}"></label>
      <label><span class="row-label">Full name</span><input data-field="name" data-index="${index}" maxlength="80" value="${escapeHtml(segment.name)}"></label>
      <label><span class="row-label">Kind</span><input data-field="kind" data-index="${index}" maxlength="32" value="${escapeHtml(segment.kind)}"></label>
      <label><span class="row-label">Side</span>
        <select data-field="side" data-index="${index}">
          <option value="aff" ${segment.side === "aff" ? "selected" : ""}>Affirmative</option>
          <option value="neg" ${segment.side === "neg" ? "selected" : ""}>Negative</option>
          <option value="neutral" ${segment.side === "neutral" ? "selected" : ""}>Both / neutral</option>
        </select>
      </label>
      <div class="segment-duration" role="group" aria-label="Duration for ${escapeHtml(segment.short)}">
        <label><span class="row-label">Min</span><input data-field="minutes" data-index="${index}" type="number" min="0" max="99" value="${Math.floor(segment.seconds / 60)}" inputmode="numeric" aria-label="Minutes"></label>
        <span class="duration-colon" aria-hidden="true">:</span>
        <label><span class="row-label">Sec</span><input data-field="seconds" data-index="${index}" type="number" min="0" max="59" value="${segment.seconds % 60}" inputmode="numeric" aria-label="Seconds"></label>
      </div>
      <div class="segment-actions" role="group" aria-label="Actions for ${escapeHtml(segment.short)}">
        <button class="mini-icon" type="button" data-action="up" data-index="${index}" aria-label="Move ${escapeHtml(segment.short)} earlier" ${index === 0 ? "disabled" : ""}>↑</button>
        <button class="mini-icon" type="button" data-action="down" data-index="${index}" aria-label="Move ${escapeHtml(segment.short)} later" ${index === editorFormat.segments.length - 1 ? "disabled" : ""}>↓</button>
        <button class="mini-icon danger-text" type="button" data-action="delete" data-index="${index}" aria-label="Delete ${escapeHtml(segment.short)}" ${editorFormat.segments.length === 1 ? "disabled" : ""}>×</button>
      </div>
    </div>`).join("");
  updateFormatTotal();
  if (focusIndex !== null) {
    document.querySelector(`[data-segment-row="${focusIndex}"] input`)?.focus();
  }
}

function updateFormatTotal() {
  if (!editorFormat) return;
  const total = editorFormat.segments.reduce((sum, segment) => sum + segment.seconds, 0);
  $("#format-total").textContent = formatClock(total * 1000);
}

function updateEditorField(event) {
  const input = event.target.closest("[data-field]");
  if (!input || !editorFormat) return;
  const index = Number(input.dataset.index);
  const segment = editorFormat.segments[index];
  if (!segment) return;
  if (input.dataset.field === "minutes" || input.dataset.field === "seconds") {
    const row = input.closest(".segment-row");
    segment.seconds = normalizeDuration(
      row.querySelector('[data-field="minutes"]').value,
      row.querySelector('[data-field="seconds"]').value
    );
  } else {
    segment[input.dataset.field] = input.value;
    if (input.dataset.field === "side") input.closest(".segment-row").dataset.side = input.value;
  }
}

function handleEditorAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button || !editorFormat) return;
  const index = Number(button.dataset.index);
  const action = button.dataset.action;
  if (action === "delete" && editorFormat.segments.length > 1) {
    editorFormat.segments.splice(index, 1);
    renderEditorSegments(Math.min(index, editorFormat.segments.length - 1));
  } else if (action === "up" && index > 0) {
    [editorFormat.segments[index - 1], editorFormat.segments[index]] = [editorFormat.segments[index], editorFormat.segments[index - 1]];
    renderEditorSegments(index - 1);
  } else if (action === "down" && index < editorFormat.segments.length - 1) {
    [editorFormat.segments[index + 1], editorFormat.segments[index]] = [editorFormat.segments[index], editorFormat.segments[index + 1]];
    renderEditorSegments(index + 1);
  }
}

function addEditorSegment() {
  editorFormat.segments.push({
    id: `segment-${editorFormat.segments.length + 1}`,
    short: "New",
    name: "New speech",
    kind: "Speech",
    side: "neutral",
    seconds: 300
  });
  renderEditorSegments(editorFormat.segments.length - 1);
}

async function saveCustomFormat() {
  try {
    editorFormat.name = $("#format-name").value;
    editorFormat.prep.aff = normalizeDuration($("#aff-prep-minutes").value, 0);
    editorFormat.prep.neg = normalizeDuration($("#neg-prep-minutes").value, 0);
    const custom = validateImportedFormat(editorFormat);
    if (hasRoundProgress() && !(await confirmReset("Saving this format starts a new round with the edited timings."))) return;
    await stopRecording();
    state.customFormat = custom;
    state.formatId = "custom";
    persistPreferences();
    renderPresetOptions();
    elements.formatDialog.close();
    resetRound();
    showToast("Custom format saved on this device.");
  } catch (error) {
    showToast(error.message);
  }
}

function exportFormat() {
  try {
    const value = validateImportedFormat({
      ...editorFormat,
      name: $("#format-name").value,
      prep: {
        aff: normalizeDuration($("#aff-prep-minutes").value, 0),
        neg: normalizeDuration($("#neg-prep-minutes").value, 0)
      }
    });
    const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slugify(value.name)}.debate-format.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Format export created.");
  } catch (error) {
    showToast(error.message);
  }
}

function importFormat(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      editorFormat = validateImportedFormat(JSON.parse(reader.result));
      $("#format-name").value = editorFormat.name;
      $("#aff-prep-minutes").value = Math.floor(editorFormat.prep.aff / 60);
      $("#neg-prep-minutes").value = Math.floor(editorFormat.prep.neg / 60);
      renderEditorSegments();
      showToast("Format imported. Review it, then save.");
    } catch (error) {
      showToast(`Could not import: ${error.message}`);
    } finally {
      event.target.value = "";
    }
  });
  reader.readAsText(file);
}

function shortcutApplies(event) {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return false;
  if (document.querySelector("dialog[open]")) return false;
  const target = event.target;
  if (target?.isContentEditable) return false;
  if (/^(SELECT|TEXTAREA)$/.test(target?.tagName)) return false;
  if (target?.tagName === "INPUT" && !["checkbox", "radio", "button", "range"].includes(target.type)) return false;
  return true;
}

function handleShortcut(event) {
  if (event.key === "Escape" && document.body.dataset.focus === "true" && !document.querySelector("dialog[open]")) {
    setFocusMode(false);
    return;
  }
  if (!shortcutApplies(event)) return;
  const key = event.key.toLowerCase();
  if (event.code === "Space") {
    // Space always means start/pause, even when another button has focus.
    event.preventDefault();
    if (!event.repeat) toggleTimer();
  } else if (key === "n") moveSegment(1);
  else if (key === "p") moveSegment(-1);
  else if (key === "r") resetActiveClock();
  else if (key === "a") useBank("prep-aff");
  else if (key === "g") useBank("prep-neg");
  else if (key === "d") toggleRecording();
  else if (key === "f") toggleFocusMode();
}

function openReview() {
  renderReview();
  elements.reviewDialog.showModal();
}

function toggleFocusMode() {
  setFocusMode(document.body.dataset.focus !== "true");
}

function setFocusMode(enabled) {
  document.body.dataset.focus = String(enabled);
  elements.focusButton.setAttribute("aria-pressed", String(enabled));
  $("#exit-focus-button").hidden = !enabled;
  try {
    if (enabled && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    if (!enabled && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  } catch { /* Fullscreen is optional; focus mode still works. */ }
  announceMessage(enabled ? "Focus mode on. Press Escape or F to exit." : "Focus mode off.");
}

function selectSettingsTab(name) {
  document.querySelectorAll("[data-settings-tab]").forEach((tab) => {
    const selected = tab.dataset.settingsTab === name;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  $("#settings-panels").setAttribute("aria-labelledby", `settings-tab-${name}`);
  document.querySelectorAll("[data-settings-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.settingsPanel !== name;
  });
}

function handleSettingsTabKey(event) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const tabs = [...document.querySelectorAll("[data-settings-tab]")];
  const index = tabs.indexOf(event.currentTarget);
  let next = index;
  if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
  if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = tabs.length - 1;
  selectSettingsTab(tabs[next].dataset.settingsTab);
  tabs[next].focus();
}

async function requestWakeLock() {
  try {
    if (!navigator.wakeLock || wakeLock) return;
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener?.("release", () => { wakeLock = null; });
  } catch {
    wakeLock = null;
  }
}

function releaseWakeLock() {
  try { wakeLock?.release?.(); } catch { /* Already released. */ }
  wakeLock = null;
}

function hasRoundProgress() {
  const format = currentFormat();
  return state.running ||
    state.recording.status !== "idle" ||
    state.segmentIndex !== 0 ||
    state.mode !== "speech" ||
    state.segmentRemaining.some((remaining, index) => remaining !== format.segments[index].seconds * 1000) ||
    state.prepRemaining.aff !== format.prep.aff * 1000 ||
    state.prepRemaining.neg !== format.prep.neg * 1000 ||
    state.techElapsed.shared !== 0 ||
    state.adjustments.some(Boolean);
}

async function requestRoundReset() {
  const confirmed = await confirmReset("This resets all speech, prep, tech, and agreed-time clocks. Saved recordings and prep history are kept.");
  if (!confirmed) return;
  await stopRecording();
  resetRound();
  showToast(`New ${currentFormat().name} round is ready.`);
}

function confirmReset(message) {
  return confirmAction({
    title: "Start a new round?",
    message,
    confirmLabel: "Reset round",
    cancelLabel: "Keep round"
  });
}

function confirmAction({ title, message, confirmLabel = "Confirm", cancelLabel = "Cancel" }) {
  $("#confirm-title").textContent = title;
  $("#confirm-message").textContent = message;
  $("#confirm-accept-button").textContent = confirmLabel;
  $("#confirm-cancel-button").textContent = cancelLabel;
  elements.confirmDialog.returnValue = "";
  elements.confirmDialog.showModal();
  $("#confirm-cancel-button").focus();
  return new Promise((resolve) => {
    elements.confirmDialog.addEventListener("close", () => resolve(elements.confirmDialog.returnValue === "confirm"), { once: true });
  });
}

function announceMessage(message) {
  elements.announcer.textContent = "";
  window.setTimeout(() => { elements.announcer.textContent = message; }, 25);
}

function showToast(message) {
  window.clearTimeout(state.toastTimeout);
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  state.toastTimeout = window.setTimeout(() => { elements.toast.hidden = true; }, 3200);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function stripTags(value) {
  const element = document.createElement("div");
  element.innerHTML = value;
  return element.textContent;
}

function shutdownApp() {
  stopActiveAlarm();
  pauseTimer();
  if (state.recording.status === "recording") {
    try { state.recording.recorder.stop(); } catch { /* The process is closing. */ }
  }
  releaseMicrophone();
  if (activeRecordingUrl) URL.revokeObjectURL(activeRecordingUrl);
}

function createId(prefix) {
  const token = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${token}`;
}

function safeFilePart(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "speech";
}

function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "debate-format";
}
