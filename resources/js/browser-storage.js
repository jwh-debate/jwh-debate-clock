const DATABASE_NAME = "jwh-debate-clock";
const DATABASE_VERSION = 1;
const RECORDINGS_STORE = "recordings";
const PREP_STORE = "prep-history";

let databasePromise = null;

export function canUseBrowserDatabase(value = globalThis.indexedDB) {
  return Boolean(value && typeof value.open === "function");
}

function openDatabase() {
  if (!canUseBrowserDatabase()) return Promise.reject(new Error("IndexedDB is unavailable."));
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.addEventListener("upgradeneeded", () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(RECORDINGS_STORE)) {
        database.createObjectStore(RECORDINGS_STORE, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(PREP_STORE)) {
        database.createObjectStore(PREP_STORE, { keyPath: "id" });
      }
    });
    request.addEventListener("success", () => resolve(request.result), { once: true });
    request.addEventListener("error", () => reject(request.error || new Error("Could not open browser storage.")), { once: true });
    request.addEventListener("blocked", () => reject(new Error("Browser storage upgrade was blocked.")), { once: true });
  });

  return databasePromise;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result), { once: true });
    request.addEventListener("error", () => reject(request.error || new Error("Browser storage request failed.")), { once: true });
  });
}

function transactionComplete(transaction) {
  return new Promise((resolve, reject) => {
    transaction.addEventListener("complete", resolve, { once: true });
    transaction.addEventListener("abort", () => reject(transaction.error || new Error("Browser storage transaction was aborted.")), { once: true });
    transaction.addEventListener("error", () => reject(transaction.error || new Error("Browser storage transaction failed.")), { once: true });
  });
}

async function getAll(storeName) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readonly");
  const values = await requestResult(transaction.objectStore(storeName).getAll());
  await transactionComplete(transaction);
  return values;
}

async function put(storeName, value) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).put(value);
  await transactionComplete(transaction);
}

async function remove(storeName, key) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).delete(key);
  await transactionComplete(transaction);
}

async function replaceAll(storeName, values) {
  const database = await openDatabase();
  const transaction = database.transaction(storeName, "readwrite");
  const store = transaction.objectStore(storeName);
  store.clear();
  values.forEach((value) => store.put(value));
  await transactionComplete(transaction);
}

export function readBrowserRecordings() {
  return getAll(RECORDINGS_STORE);
}

export function saveBrowserRecording(metadata, blob) {
  return put(RECORDINGS_STORE, { ...metadata, blob });
}

export function deleteBrowserRecording(id) {
  return remove(RECORDINGS_STORE, id);
}

export function clearBrowserRecordings() {
  return replaceAll(RECORDINGS_STORE, []);
}

export function readBrowserPrepHistory() {
  return getAll(PREP_STORE);
}

export function replaceBrowserPrepHistory(entries) {
  return replaceAll(PREP_STORE, entries);
}
