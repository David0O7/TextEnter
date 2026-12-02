import { normalize } from "../../core/config.js";
import { safeGet, safeSet } from "../../core/storage.js";

export const UI_STATE_KEY = "textenter_settings_ui_v1";
export const DRAFT_SAVE_KEY = "textenter_draft_autosave_v1";

export function createSettingsState(initialConfig) {
  const draft = normalize(JSON.parse(JSON.stringify(initialConfig)));
  const state = {
    draft,
    savedSnapshot: JSON.stringify(initialConfig),
    activeTab: "templates",
    selectedTemplateId: draft.templates[0] ? draft.templates[0].id : "",
    selectedVariableId: draft.customVariables[0] ? draft.customVariables[0].id : "",
    templateSearch: "",
    collapsedFolders: {},
    selectedIds: {},
    dbCat: "people",
    dbRecId: draft.activeProfileId || (draft.profiles[0] ? draft.profiles[0].id : ""),
    folderModal: "",
    autosaveStatus: "",
  };

  try {
    const rawUi = safeGet(UI_STATE_KEY, "");
    if (rawUi) {
      const ui = JSON.parse(rawUi);
      if (ui && typeof ui === "object") {
        if (["templates", "variables", "general", "settings", "help"].includes(ui.tab)) {
          state.activeTab = ui.tab;
        }
        if (ui.tplId && draft.templates.some((t) => t.id === ui.tplId)) {
          state.selectedTemplateId = ui.tplId;
        }
        if (ui.varId && draft.customVariables.some((v) => v.id === ui.varId)) {
          state.selectedVariableId = ui.varId;
        }
      }
    }
  } catch {
    /* ignore */
  }

  return state;
}

export function isDraftDirty(state) {
  try {
    return JSON.stringify(normalize(state.draft)) !== state.savedSnapshot;
  } catch {
    return true;
  }
}

export function persistUiState(state) {
  try {
    safeSet(
      UI_STATE_KEY,
      JSON.stringify({
        tab: state.activeTab,
        tplId: state.selectedTemplateId,
        varId: state.selectedVariableId,
      })
    );
  } catch {
    /* ignore */
  }
}

export function saveDraftAutosave(state) {
  if (!isDraftDirty(state)) return false;
  try {
    safeSet(
      DRAFT_SAVE_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        draft: normalize(state.draft),
      })
    );
    const d = new Date();
    const pad = (n) => (n < 10 ? "0" + n : String(n));
    state.autosaveStatus = `Черновик автосохранён в ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return true;
  } catch {
    return false;
  }
}

export function clearDraftAutosave() {
  try {
    safeSet(DRAFT_SAVE_KEY, "");
  } catch {
    /* ignore */
  }
}

export function readDraftAutosave(state) {
  try {
    const raw = safeGet(DRAFT_SAVE_KEY, "");
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || !saved.draft) return null;
    if (JSON.stringify(normalize(saved.draft)) === state.savedSnapshot) {
      clearDraftAutosave();
      return null;
    }
    return saved;
  } catch {
    return null;
  }
}
