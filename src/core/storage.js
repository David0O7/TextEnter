import {
  BACKUP_INDEX_KEY,
  BACKUP_KEY_PREFIX,
  DEFAULT_CONFIG,
  LEGACY_BACKUP_INDEX_KEY,
  LEGACY_BACKUP_KEY_PREFIX,
  LEGACY_STORE_KEY,
  MAX_BACKUPS,
  STORE_KEY,
  normalize,
} from "./config.js";
import { copyTextToClipboard, debugLog, downloadJsonFile } from "./utils.js";

let legacyLocalCleaned = false;
let legacyKeysMigrated = false;
let configDirty = false;

export function gmSyncAvailable() {
  return typeof GM_setValue === "function" && typeof GM_getValue === "function";
}

export function safeGet(key, fallback) {
  try {
    if (typeof GM_getValue === "function") {
      return GM_getValue(key, fallback);
    }
  } catch (error) {
    debugLog("safeGet: GM_getValue failed", error);
  }
  try {
    const local = window.localStorage.getItem(key);
    return local === null ? fallback : local;
  } catch {
    return fallback;
  }
}

export function safeSet(key, value) {
  if (gmSyncAvailable()) {
    try {
      GM_setValue(key, value);
      return;
    } catch (error) {
      debugLog("safeSet: GM_setValue failed", error);
    }
  }
  try {
    if (typeof GM !== "undefined" && GM && typeof GM.setValue === "function") {
      GM.setValue(key, value).catch(() => {});
    }
  } catch (error) {
    debugLog("safeSet: GM.setValue failed", error);
  }
  if (!gmSyncAvailable()) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      debugLog("safeSet: localStorage failed", error);
    }
  }
}

function cleanupLegacyLocalStorage() {
  if (legacyLocalCleaned || !gmSyncAvailable()) {
    return;
  }
  legacyLocalCleaned = true;
  try {
    window.localStorage.removeItem(LEGACY_STORE_KEY);
  } catch {
    /* ignore */
  }
}

function migrateLegacyStorage() {
  if (legacyKeysMigrated || !gmSyncAvailable()) {
    return;
  }
  legacyKeysMigrated = true;
  try {
    if (!GM_getValue(STORE_KEY, "")) {
      const oldConfig = GM_getValue(LEGACY_STORE_KEY, "");
      if (oldConfig) {
        GM_setValue(STORE_KEY, oldConfig);
        debugLog("migrateLegacyStorage: config migrated from", LEGACY_STORE_KEY);
      }
    }
    if (!GM_getValue(BACKUP_INDEX_KEY, "")) {
      const oldIndexRaw = GM_getValue(LEGACY_BACKUP_INDEX_KEY, "");
      if (oldIndexRaw && oldIndexRaw !== "[]") {
        const stamps = JSON.parse(oldIndexRaw);
        if (Array.isArray(stamps)) {
          stamps.forEach((stamp) => {
            const entry = GM_getValue(LEGACY_BACKUP_KEY_PREFIX + stamp, "");
            if (entry) {
              GM_setValue(BACKUP_KEY_PREFIX + stamp, entry);
            }
          });
          GM_setValue(BACKUP_INDEX_KEY, oldIndexRaw);
          debugLog("migrateLegacyStorage:", stamps.length, "backups migrated");
        }
      }
    }
  } catch (error) {
    debugLog("migrateLegacyStorage: failed", error);
  }
}

export function loadConfig() {
  migrateLegacyStorage();
  let raw = "";
  try {
    if (typeof GM_getValue === "function") {
      raw = GM_getValue(STORE_KEY, "");
    }
  } catch (error) {
    debugLog("loadConfig: GM_getValue failed", error);
  }
  if (!raw) {
    let legacy = "";
    try {
      legacy = window.localStorage.getItem(LEGACY_STORE_KEY);
    } catch {
      /* ignore */
    }
    if (legacy) {
      raw = legacy;
      if (gmSyncAvailable()) {
        try {
          GM_setValue(STORE_KEY, legacy);
          window.localStorage.removeItem(LEGACY_STORE_KEY);
        } catch (error) {
          debugLog("loadConfig: legacy migration failed", error);
        }
      }
    }
  }
  cleanupLegacyLocalStorage();
  if (raw) {
    try {
      return normalize(JSON.parse(raw));
    } catch (error) {
      debugLog("loadConfig: config parse failed", error);
    }
  }
  const fallback = normalize(DEFAULT_CONFIG);
  safeSet(STORE_KEY, JSON.stringify(fallback));
  return fallback;
}

export function saveConfig(cfg) {
  configDirty = true;
  safeSet(STORE_KEY, JSON.stringify(cfg));
}

export function hydrateConfigAsync(getCurrent, onUpdate) {
  try {
    if (typeof GM !== "undefined" && GM && typeof GM.getValue === "function") {
      GM.getValue(STORE_KEY, "")
        .then((raw) => {
          if (!raw || configDirty) return;
          try {
            const parsed = normalize(JSON.parse(raw));
            if (JSON.stringify(parsed) !== JSON.stringify(getCurrent())) {
              debugLog("hydrateConfigAsync: applying newer config from GM storage");
              onUpdate(parsed);
            }
          } catch (error) {
            debugLog("hydrateConfigAsync: parse failed", error);
          }
        })
        .catch((error) => {
          debugLog("hydrateConfigAsync: GM.getValue failed", error);
        });
    }
  } catch (error) {
    debugLog("hydrateConfigAsync: setup failed", error);
  }
}

export function subscribeConfigChanges(onChange) {
  try {
    if (typeof GM_addValueChangeListener === "function") {
      GM_addValueChangeListener(STORE_KEY, (_name, _oldVal, newVal, remote) => {
        if (!remote || !newVal) return;
        try {
          const parsed = normalize(JSON.parse(String(newVal)));
          debugLog("subscribeConfigChanges: live config update from another tab");
          onChange(parsed);
        } catch (error) {
          debugLog("subscribeConfigChanges: parse failed", error);
        }
      });
    }
  } catch (error) {
    debugLog("subscribeConfigChanges: failed", error);
  }
}

export function subscribeUserConfigChanges(getConfig, setConfig) {
  const keys = [
    ["general.triggerPrefix", (cfg, v) => { const s = String(v || "/").trim(); if (s) cfg.triggerPrefix = s; }],
    ["general.typingDelay", (cfg, v) => { cfg.typingDelay = Math.max(0, Number(v) || 0); }],
    ["general.hotkeyMenu", (cfg, v) => { cfg.hotkeyMenu = String(v || "").trim().toLowerCase(); }],
    ["general.hotkeySettings", (cfg, v) => { cfg.hotkeySettings = String(v || "").trim().toLowerCase(); }],
  ];
  try {
    if (typeof GM_addValueChangeListener === "function") {
      keys.forEach(([key, apply]) => {
        GM_addValueChangeListener(key, (_name, _oldVal, newVal) => {
          const next = normalize(JSON.parse(JSON.stringify(getConfig())));
          apply(next, newVal);
          setConfig(next);
          saveConfig(next);
          debugLog("subscribeUserConfigChanges:", key, "->", newVal);
        });
      });
    }
  } catch (error) {
    debugLog("subscribeUserConfigChanges: failed", error);
  }
}

export function readBackupIndex() {
  try {
    const raw = safeGet(BACKUP_INDEX_KEY, "[]");
    const arr = JSON.parse(raw || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch (error) {
    debugLog("readBackupIndex: failed", error);
    return [];
  }
}

export function writeBackupIndex(arr) {
  safeSet(BACKUP_INDEX_KEY, JSON.stringify(arr));
}

export function backupCurrentConfig(cfg) {
  try {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    safeSet(BACKUP_KEY_PREFIX + stamp, JSON.stringify(cfg));
    const idx = readBackupIndex();
    idx.unshift(stamp);
    while (idx.length > MAX_BACKUPS) {
      const old = idx.pop();
      try {
        safeSet(BACKUP_KEY_PREFIX + old, "");
      } catch {
        /* ignore */
      }
    }
    writeBackupIndex(idx);
  } catch (error) {
    debugLog("backupCurrentConfig: failed", error);
  }
}

export function listBackups() {
  return readBackupIndex();
}

export function readBackupEntry(stamp) {
  const raw = safeGet(BACKUP_KEY_PREFIX + stamp, "");
  if (!raw) {
    throw new Error("empty backup");
  }
  return normalize(JSON.parse(raw));
}

export function exportConfigPrompt(cfg) {
  const text = JSON.stringify(cfg, null, 2);
  copyTextToClipboard(text, "Скопируйте JSON-конфиг TextEnter");
  downloadJsonFile("textenter-config.json", text);
  window.alert("Конфиг скопирован в буфер обмена и скачан как файл textenter-config.json");
}

export function importConfigPrompt(getCurrent, onImported) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.style.display = "none";
  const cleanup = () => {
    if (input.parentNode) input.parentNode.removeChild(input);
  };
  input.addEventListener("cancel", cleanup);
  input.addEventListener("change", () => {
    cleanup();
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = normalize(JSON.parse(String(reader.result || "")));
          backupCurrentConfig(getCurrent());
          saveConfig(parsed);
          onImported(parsed);
          window.alert("Конфигурация обновлена. Предыдущая версия сохранена в бэкапах.");
        } catch (error) {
          window.alert("Неверный JSON: " + error);
        }
      };
      reader.onerror = () => {
        window.alert("Не удалось прочитать файл: " + file.name);
      };
      reader.readAsText(file);
    } catch (error) {
      window.alert("Не удалось прочитать файл: " + error);
    }
  });
  document.documentElement.appendChild(input);
  input.click();
}
