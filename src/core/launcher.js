import { SETTINGS_OPEN_FLAG, SETTINGS_OPEN_MAX_AGE, SETTINGS_PARAM } from "./config.js";
import { safeGet, safeSet } from "./storage.js";

export const SETTINGS_URL = "https://david0o7.github.io/TextEnter/settings.html";

export function isBlankTab() {
  return window.location.href.indexOf("about:blank") === 0;
}

export function isHostedSettingsPage() {
  return window.location.hostname === "david0o7.github.io" && /\/TextEnter\/settings\.html$/i.test(window.location.pathname || "");
}

export function isBlankSettingsTab() {
  if (!isBlankTab()) return false;
  try {
    const raw = safeGet(SETTINGS_OPEN_FLAG, "");
    if (!raw) return false;
    const data = JSON.parse(raw);
    return Boolean(data && data.at && Date.now() - Number(data.at) < SETTINGS_OPEN_MAX_AGE);
  } catch {
    return false;
  }
}

export function blankSettingsHostUrl() {
  if (!isBlankTab() && !isHostedSettingsPage()) return "";
  try {
    const raw = safeGet(SETTINGS_OPEN_FLAG, "");
    const data = raw ? JSON.parse(raw) : null;
    if (data && typeof data.url === "string" && /^https?:\/\//i.test(data.url)) {
      return data.url;
    }
  } catch {
    /* ignore */
  }
  return "";
}

export function isSettingsMode() {
  return isHostedSettingsPage() || window.location.search.indexOf(SETTINGS_PARAM + "=1") !== -1 || isBlankSettingsTab();
}

export function openSettingsPage() {
  if (isSettingsMode()) return;
  try {
    safeSet(SETTINGS_OPEN_FLAG, JSON.stringify({ at: Date.now(), url: window.location.href }));
  } catch {
    /* ignore */
  }

  let opened = null;
  try {
    if (typeof GM_openInTab === "function") {
      opened = GM_openInTab(SETTINGS_URL, { active: true, insert: true, setParent: true });
    } else {
      opened = window.open(SETTINGS_URL, "_blank");
    }
  } catch {
    opened = null;
  }

  let confirmed = false;
  const onMessage = (event) => {
    if (event.data === "textenter:settings-opened") {
      confirmed = true;
      window.removeEventListener("message", onMessage);
    }
  };
  window.addEventListener("message", onMessage);
  window.setTimeout(() => {
    window.removeEventListener("message", onMessage);
    try {
      const raw = safeGet(SETTINGS_OPEN_FLAG, "");
      const data = raw ? JSON.parse(raw) : null;
      if (data && data.confirmed) confirmed = true;
    } catch {
      /* ignore */
    }
    if (confirmed) return;
    try {
      if (opened && typeof opened.close === "function") opened.close();
    } catch {
      /* ignore */
    }
    const url = new URL(window.location.href);
    url.searchParams.set(SETTINGS_PARAM, "1");
    const finalUrl = url.toString();
    if (typeof GM_openInTab === "function") {
      GM_openInTab(finalUrl, { active: true, insert: true, setParent: true });
    } else {
      window.open(finalUrl, "_blank");
    }
  }, 4000);
}
