import { isSettingsMode, openSettingsPage } from "./core/launcher.js";
import {
  exportConfigPrompt,
  hydrateConfigAsync,
  importConfigPrompt,
  loadConfig,
  subscribeConfigChanges,
  subscribeUserConfigChanges,
} from "./core/storage.js";
import { startRuntime } from "./runtime/index.js";
import { renderSettingsPage } from "./ui/settings/index.js";

if (!window.__textEnterLoaded) {
  window.__textEnterLoaded = true;

  let config = loadConfig();
  const getConfig = () => config;
  const setConfig = (next) => {
    config = next;
  };

  try {
    if (typeof GM_registerMenuCommand === "function") {
      GM_registerMenuCommand("TextEnter: Настройки расширения", openSettingsPage);
      GM_registerMenuCommand("TextEnter: Импорт JSON", () => importConfigPrompt(getConfig, setConfig));
      GM_registerMenuCommand("TextEnter: Экспорт JSON", () => exportConfigPrompt(getConfig()));
    }
  } catch {
    /* ignore */
  }

  hydrateConfigAsync(getConfig, setConfig);
  subscribeConfigChanges(setConfig);
  subscribeUserConfigChanges(getConfig, setConfig);

  if (isSettingsMode()) {
    renderSettingsPage(getConfig, setConfig);
  } else {
    startRuntime(getConfig, openSettingsPage);
  }
}
