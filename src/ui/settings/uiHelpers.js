import {
  mergeDraftData,
  normalize,
  tagKey,
} from "../../core/config.js";
import { blankSettingsHostUrl } from "../../core/launcher.js";
import { base64UrlDecode, base64UrlEncode, copyTextToClipboard, downloadJsonFile } from "../../core/utils.js";

let toastBox = null;

export function showToast(shadowOrRoot, message, kind, action) {
  try {
    const parent = shadowOrRoot || document.body;
    if (!toastBox || !parent.contains(toastBox)) {
      toastBox = document.createElement("div");
      toastBox.style.cssText =
        "position:fixed;bottom:20px;right:20px;z-index:2147483647;display:flex;flex-direction:column;gap:8px;";
      parent.appendChild(toastBox);
    }
    const el = document.createElement("div");
    const bg = kind === "err" ? "#450a0a" : kind === "ok" ? "#052e16" : "#151c2a";
    const border = kind === "err" ? "#ef4444" : kind === "ok" ? "#22c55e" : "#334155";
    el.style.cssText =
      `background:${bg};color:#f8fafc;border:1px solid ${border};border-radius:10px;` +
      "padding:10px 14px;font-size:13px;max-width:400px;box-shadow:0 12px 32px rgba(0,0,0,0.5);" +
      "white-space:pre-line;display:flex;gap:10px;align-items:center;";
    const textSpan = document.createElement("span");
    textSpan.style.flex = "1";
    textSpan.textContent = String(message || "");
    el.appendChild(textSpan);

    if (action && action.label && typeof action.fn === "function") {
      const actBtn = document.createElement("button");
      actBtn.type = "button";
      actBtn.className = "te-btn sm primary";
      actBtn.textContent = action.label;
      actBtn.addEventListener("click", () => {
        action.fn();
        if (el.parentNode) el.parentNode.removeChild(el);
      });
      el.appendChild(actBtn);
    }
    toastBox.appendChild(el);
    window.setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, action ? 8000 : 4500);
  } catch {
    /* ignore */
  }
}

export function exportDraftJson(state, notify) {
  const text = JSON.stringify(normalize(state.draft), null, 2);
  copyTextToClipboard(text, "Скопируйте JSON-конфиг TextEnter");
  downloadJsonFile("textenter-config.json", text);
  notify("JSON-конфиг скопирован в буфер и скачан", "ok");
}

export function exportShareLink(state, notify) {
  const picked = state.draft.templates.filter((t) => state.selectedIds[t.id]);
  const payload = picked.length > 0 ? picked : state.draft.templates;
  try {
    const code = base64UrlEncode(JSON.stringify(payload));
    const base = blankSettingsHostUrl() || window.location.origin + window.location.pathname;
    const link = base + "#textenter=" + code;
    copyTextToClipboard(link, "Скопируйте ссылку на шаблоны");
    notify(`Ссылка на ${payload.length} шаблон(ов) скопирована в буфер обмена`, "ok");
  } catch (error) {
    notify("Не удалось создать ссылку: " + error, "err");
  }
}

export function openImportModal(root, state, onDone, notify) {
  const backdrop = document.createElement("div");
  backdrop.className = "te-modal-backdrop";

  const modal = document.createElement("div");
  modal.className = "te-modal";
  modal.innerHTML =
    `<div class="te-section-title" style="margin:0">Импорт JSON или ссылки</div>` +
    `<p class="te-muted">Вставьте JSON-конфиг или ссылку <code>#textenter=...</code>, либо выберите файл с диска.</p>` +
    `<textarea class="te-field" rows="6" placeholder='{"templates":[...]} или https://...#textenter=...'></textarea>` +
    `<div class="te-row-gap" style="justify-content:space-between">` +
    `<button type="button" class="te-btn" data-act="file">Выбрать .json файл…</button>` +
    `<div class="te-row-gap">` +
    `<button type="button" class="te-btn" data-act="cancel">Отмена</button>` +
    `<button type="button" class="te-btn primary" data-act="merge">Объединить</button>` +
    `<button type="button" class="te-btn danger" data-act="replace">Заменить всё</button>` +
    `</div></div>`;

  const textarea = modal.querySelector("textarea");
  const close = () => {
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
  };

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });

  modal.querySelector('[data-act="cancel"]').addEventListener("click", close);
  modal.querySelector('[data-act="file"]').addEventListener("click", () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        textarea.value = String(reader.result || "");
      };
      reader.readAsText(file);
    });
    input.click();
  });

  function processRaw(mode) {
    const raw = String(textarea.value || "").trim();
    if (!raw) return;
    let hashPos = raw.indexOf("#textenter=");
    let prefixLen = 11;
    if (hashPos === -1) {
      hashPos = raw.indexOf("#formix=");
      prefixLen = 8;
    }
    try {
      if (hashPos !== -1) {
        const items = JSON.parse(base64UrlDecode(raw.slice(hashPos + prefixLen)));
        if (!Array.isArray(items)) throw new Error("Неверный формат ссылки");
        const taken = new Set(state.draft.templates.map((t) => tagKey(t.tag)).filter(Boolean));
        let added = 0;
        items.forEach((item) => {
          const clean = normalize({ templates: [item], folders: [], folderPreferences: [], customVariables: [] }).templates[0];
          if (!clean) return;
          clean.id = "tpl-" + Date.now() + "-" + added;
          if (clean.tag && taken.has(tagKey(clean.tag))) {
            let i = 2;
            while (taken.has(tagKey(clean.tag) + i)) i += 1;
            clean.tag = tagKey(clean.tag) + i;
          }
          if (clean.tag) taken.add(tagKey(clean.tag));
          state.draft.templates.unshift(clean);
          added += 1;
        });
        state.selectedTemplateId = state.draft.templates[0] ? state.draft.templates[0].id : "";
        close();
        notify(`Импортировано шаблонов: ${added}. Нажмите «Сохранить».`, "ok");
        onDone();
        return;
      }

      const parsed = JSON.parse(raw);
      if (mode === "replace") {
        state.draft = normalize(parsed);
        state.selectedTemplateId = state.draft.templates[0] ? state.draft.templates[0].id : "";
        state.selectedVariableId = state.draft.customVariables[0] ? state.draft.customVariables[0].id : "";
        state.selectedIds = {};
        notify("Черновик полностью заменён. Нажмите «Сохранить».", "ok");
      } else {
        const stats = mergeDraftData(state.draft, parsed);
        notify(
          `Объединено: +${stats.templates} шабл., +${stats.vars} перем., +${stats.profiles} профилей, +${stats.folders} папок.`,
          "ok"
        );
      }
      close();
      onDone();
    } catch (error) {
      notify("Ошибка импорта: " + error, "err");
    }
  }

  modal.querySelector('[data-act="merge"]').addEventListener("click", () => processRaw("merge"));
  modal.querySelector('[data-act="replace"]').addEventListener("click", () => processRaw("replace"));

  backdrop.appendChild(modal);
  root.appendChild(backdrop);
  textarea.focus();
}
