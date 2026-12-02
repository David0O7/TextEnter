import { SETTINGS_OPEN_FLAG, normalize } from "../../core/config.js";
import { isBlankTab, isHostedSettingsPage } from "../../core/launcher.js";
import { backupCurrentConfig, safeGet, safeSet, saveConfig } from "../../core/storage.js";
import { renderDatabaseTab } from "./databaseTab.js";
import { renderGeneralTab } from "./generalTab.js";
import { renderHelpTab } from "./helpTab.js";
import {
  clearDraftAutosave,
  createSettingsState,
  isDraftDirty,
  persistUiState,
  readDraftAutosave,
  saveDraftAutosave,
} from "./state.js";
import { SETTINGS_CSS } from "./styles.js";
import { renderTemplatesTab } from "./templatesTab.js";
import { exportDraftJson, exportShareLink, openImportModal, showToast } from "./uiHelpers.js";
import { renderVariablesTab } from "./variablesTab.js";

function confirmSettingsPageAlive() {
  if (!isHostedSettingsPage() && !isBlankTab()) return;
  try {
    const rawFlag = safeGet(SETTINGS_OPEN_FLAG, "");
    const flagData = rawFlag ? JSON.parse(rawFlag) : {};
    flagData.at = Date.now();
    flagData.confirmed = true;
    safeSet(SETTINGS_OPEN_FLAG, JSON.stringify(flagData));
  } catch {
    /* ignore */
  }
  try {
    if (window.opener && typeof window.opener.postMessage === "function") {
      window.opener.postMessage("textenter:settings-opened", "*");
    }
  } catch {
    /* ignore */
  }
  if (isBlankTab()) {
    try {
      window.setInterval(() => {
        const raw = safeGet(SETTINGS_OPEN_FLAG, "");
        const data = raw ? JSON.parse(raw) : {};
        data.at = Date.now();
        data.confirmed = true;
        safeSet(SETTINGS_OPEN_FLAG, JSON.stringify(data));
      }, 10000);
    } catch {
      /* ignore */
    }
  }
}

function resetHostDocument() {
  try {
    document.title = "TextEnter — Настройки";
  } catch {
    /* ignore */
  }
  try {
    if (document.documentElement) {
      document.documentElement.removeAttribute("class");
      document.documentElement.removeAttribute("style");
      document.documentElement.style.background = "#090c12";
    }
    if (document.head) {
      const hostStyles = document.head.querySelectorAll('style, link[rel="stylesheet"], link[rel*="icon"]');
      hostStyles.forEach((el) => {
        if (el.parentNode) el.parentNode.removeChild(el);
      });
      if (!document.head.querySelector('meta[name="viewport"]')) {
        const vp = document.createElement("meta");
        vp.setAttribute("name", "viewport");
        vp.setAttribute("content", "width=device-width, initial-scale=1");
        document.head.appendChild(vp);
      }
    }
    if (!document.body) {
      document.documentElement.appendChild(document.createElement("body"));
    }
    document.body.removeAttribute("class");
    document.body.removeAttribute("style");
    document.body.style.margin = "0";
    document.body.style.background = "#090c12";
    document.body.innerHTML = "";
  } catch {
    try {
      document.documentElement.innerHTML = "<head><title>TextEnter — Настройки</title></head><body></body>";
    } catch {
      /* ignore */
    }
  }
}

export function renderSettingsPage(getConfig, setConfig) {
  confirmSettingsPageAlive();
  resetHostDocument();

  const host = document.createElement("div");
  host.id = "textenter-settings-host";
  document.body.appendChild(host);

  let shadow = host;
  try {
    if (host.attachShadow) {
      shadow = host.attachShadow({ mode: "open" });
    }
  } catch {
    shadow = host;
  }

  const style = document.createElement("style");
  style.textContent = SETTINGS_CSS;
  shadow.appendChild(style);

  const root = document.createElement("div");
  root.id = "te-root";
  shadow.appendChild(root);

  const state = createSettingsState(getConfig());
  const notify = (msg, kind, action) => showToast(shadow, msg, kind, action);

  // Build persistent shell
  const shell = document.createElement("div");
  shell.className = "te-shell";
  root.appendChild(shell);

  const restoreMount = document.createElement("div");
  shell.appendChild(restoreMount);

  const header = document.createElement("header");
  header.className = "te-header";
  header.innerHTML =
    `<div class="te-brand">` +
    `<h1>Text<span>Enter</span> <span style="font-size:12px;font-weight:500;color:#64748b">Настройки</span></h1>` +
    `<div class="te-brand-sub"><span>Изменения применяются по кнопке «Сохранить»</span><span id="te-autosave" class="te-autosave"></span></div>` +
    `</div>` +
    `<div class="te-header-actions">` +
    `<button type="button" class="te-btn primary" id="te-save">Сохранить (Ctrl+S)</button>` +
    `<button type="button" class="te-btn" id="te-import">Импорт</button>` +
    `<button type="button" class="te-btn" id="te-export">Экспорт</button>` +
    `<button type="button" class="te-btn" id="te-share">Поделиться</button>` +
    `<button type="button" class="te-btn danger" id="te-reset">Отменить</button>` +
    `</div>`;
  shell.appendChild(header);

  const saveBtn = header.querySelector("#te-save");
  const autosaveEl = header.querySelector("#te-autosave");

  const layout = document.createElement("div");
  layout.className = "te-layout";
  shell.appendChild(layout);

  const nav = document.createElement("nav");
  nav.className = "te-nav";
  const content = document.createElement("main");
  content.className = "te-content";
  layout.appendChild(nav);
  layout.appendChild(content);

  const TABS = [
    { id: "templates", label: "Шаблоны", icon: "📄" },
    { id: "variables", label: "Переменные", icon: "🧩" },
    { id: "general", label: "База данных", icon: "👤" },
    { id: "settings", label: "Настройки", icon: "⚙" },
    { id: "help", label: "Справка", icon: "❔" },
  ];

  function refreshDirty() {
    const dirty = isDraftDirty(state);
    saveBtn.textContent = "Сохранить (Ctrl+S)" + (dirty ? " •" : "");
    saveBtn.classList.toggle("dirty", dirty);
    document.title = (dirty ? "* " : "") + "TextEnter — Настройки";
    autosaveEl.textContent = state.autosaveStatus || "";
  }

  function renderNav() {
    nav.innerHTML = "";
    const counts = {
      templates: state.draft.templates.length,
      variables: state.draft.customVariables.length,
      general:
        (state.draft.profiles.length || 0) +
        state.draft.recordSets.reduce((n, s) => n + (s.records || []).length, 0),
    };
    TABS.forEach((tab) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = state.activeTab === tab.id ? "te-nav-btn active" : "te-nav-btn";
      const badge = counts[tab.id] !== undefined ? `<span class="te-badge">${counts[tab.id]}</span>` : "";
      btn.innerHTML = `<span>${tab.icon} ${tab.label}</span>${badge}`;
      btn.addEventListener("click", () => {
        state.activeTab = tab.id;
        persistUiState(state);
        renderNav();
        renderActiveTab();
      });
      nav.appendChild(btn);
    });
  }

  function renderActiveTab() {
    const callbacks = {
      onDirtyChange: () => {
        refreshDirty();
        persistUiState(state);
      },
      onNavBadgeUpdate: renderNav,
      onRestored: () => {
        refreshDirty();
        renderNav();
        renderActiveTab();
      },
      notify,
    };

    if (state.activeTab === "templates") {
      renderTemplatesTab(content, state, callbacks);
    } else if (state.activeTab === "variables") {
      renderVariablesTab(content, state, callbacks);
    } else if (state.activeTab === "general") {
      renderDatabaseTab(content, state, callbacks);
    } else if (state.activeTab === "settings") {
      renderGeneralTab(content, state, callbacks);
    } else {
      renderHelpTab(content, notify);
    }
    persistUiState(state);
  }

  function commitSave() {
    backupCurrentConfig(getConfig());
    const next = normalize(state.draft);
    setConfig(next);
    saveConfig(next);
    state.draft = normalize(JSON.parse(JSON.stringify(next)));
    state.savedSnapshot = JSON.stringify(next);
    state.autosaveStatus = "";
    clearDraftAutosave();
    refreshDirty();
    renderNav();
    notify("Сохранено! Предыдущая версия добавлена в бэкапы.", "ok");
  }

  saveBtn.addEventListener("click", commitSave);
  header.querySelector("#te-export").addEventListener("click", () => exportDraftJson(state, notify));
  header.querySelector("#te-share").addEventListener("click", () => exportShareLink(state, notify));
  header.querySelector("#te-import").addEventListener("click", () => {
    openImportModal(
      root,
      state,
      () => {
        refreshDirty();
        renderNav();
        renderActiveTab();
      },
      notify
    );
  });
  header.querySelector("#te-reset").addEventListener("click", () => {
    const cur = getConfig();
    state.draft = normalize(JSON.parse(JSON.stringify(cur)));
    state.savedSnapshot = JSON.stringify(cur);
    state.selectedTemplateId = state.draft.templates[0] ? state.draft.templates[0].id : "";
    state.selectedVariableId = state.draft.customVariables[0] ? state.draft.customVariables[0].id : "";
    state.selectedIds = {};
    clearDraftAutosave();
    refreshDirty();
    renderNav();
    renderActiveTab();
    notify("Несохранённые изменения отменены", "ok");
  });

  // Ctrl+S / Cmd+S
  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && String(e.key || "").toLowerCase() === "s") {
      e.preventDefault();
      commitSave();
    }
  });

  // Drag & drop JSON file anywhere
  root.addEventListener("dragover", (e) => {
    if (e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).includes("Files")) {
      e.preventDefault();
    }
  });
  root.addEventListener("drop", (e) => {
    const files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) return;
    const file = files[0];
    if (!/\.json$/i.test(file.name)) return;
    e.preventDefault();
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = normalize(JSON.parse(String(reader.result || "")));
        state.draft = parsed;
        state.selectedTemplateId = parsed.templates[0] ? parsed.templates[0].id : "";
        refreshDirty();
        renderNav();
        renderActiveTab();
        notify(`Загружен файл ${file.name}. Нажмите «Сохранить» для применения.`, "ok");
      } catch (err) {
        notify("Неверный JSON: " + err, "err");
      }
    };
    reader.readAsText(file);
  });

  // Autosave recovery banner
  const saved = readDraftAutosave(state);
  if (saved) {
    const banner = document.createElement("div");
    banner.className = "te-banner";
    const dt = new Date(saved.savedAt || Date.now()).toLocaleString();
    banner.innerHTML =
      `<div class="te-row-gap" style="justify-content:space-between">` +
      `<span class="te-muted" style="color:#fde68a">Найдена несохранённая копия черновика от ${dt}. Восстановить?</span>` +
      `<div class="te-row-gap">` +
      `<button type="button" class="te-btn sm primary" id="te-rec-yes">Восстановить</button>` +
      `<button type="button" class="te-btn sm" id="te-rec-no">Сбросить</button>` +
      `</div></div>`;
    banner.querySelector("#te-rec-yes").addEventListener("click", () => {
      state.draft = normalize(saved.draft);
      state.selectedTemplateId = state.draft.templates[0] ? state.draft.templates[0].id : "";
      restoreMount.innerHTML = "";
      refreshDirty();
      renderNav();
      renderActiveTab();
    });
    banner.querySelector("#te-rec-no").addEventListener("click", () => {
      clearDraftAutosave();
      restoreMount.innerHTML = "";
    });
    restoreMount.appendChild(banner);
  }

  window.setInterval(() => {
    if (saveDraftAutosave(state)) {
      refreshDirty();
    }
  }, 15000);
  window.addEventListener("beforeunload", () => saveDraftAutosave(state));

  refreshDirty();
  renderNav();
  renderActiveTab();
}
