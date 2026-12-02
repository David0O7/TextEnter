import { listBackups, readBackupEntry } from "../../core/storage.js";
import { hotkeyLabel } from "../../core/utils.js";

function cleanHotkey(raw) {
  return String(raw || "").trim().toLowerCase().replace(/\s+/g, "");
}

function attachHotkeyCapture(recBtn, inputEl, onChange) {
  let capturing = false;
  let cleanup = null;

  function stop() {
    capturing = false;
    recBtn.textContent = "Записать";
    recBtn.classList.remove("primary");
    if (cleanup) {
      cleanup();
      cleanup = null;
    }
  }

  recBtn.addEventListener("click", () => {
    if (capturing) {
      stop();
      return;
    }
    capturing = true;
    recBtn.textContent = "Нажмите клавиши…";
    recBtn.classList.add("primary");

    const onKey = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const k = String(event.key || "");
      if (k === "Escape") {
        stop();
        return;
      }
      if (k === "Control" || k === "Shift" || k === "Alt" || k === "Meta") {
        return;
      }
      let letter = k.toLowerCase();
      const m = /^Key([A-Z])$/.exec(String(event.code || ""));
      if (m) letter = m[1].toLowerCase();
      if (!letter || letter.length > 12) return;

      const parts = [];
      if (event.ctrlKey || event.metaKey) parts.push("ctrl");
      if (event.altKey) parts.push("alt");
      if (event.shiftKey) parts.push("shift");
      parts.push(letter);
      inputEl.value = parts.join("+");
      onChange();
      stop();
    };

    window.addEventListener("keydown", onKey, true);
    cleanup = () => window.removeEventListener("keydown", onKey, true);
  });
}

export function renderGeneralTab(target, state, { onDirtyChange, onRestored, notify }) {
  target.innerHTML = "";
  const draft = state.draft;

  const title = document.createElement("div");
  title.className = "te-section-title";
  title.textContent = "Настройки поведения и резервные копии";
  target.appendChild(title);

  const grid = document.createElement("div");
  grid.className = "te-stack";
  target.appendChild(grid);

  // Card 1: Input & Trigger
  const inputCard = document.createElement("div");
  inputCard.className = "te-card";
  inputCard.innerHTML = `<div class="te-ref-title">Триггер и вставка текста</div>`;
  const row2 = document.createElement("div");
  row2.className = "te-grid-2";

  const prefixWrap = document.createElement("div");
  prefixWrap.innerHTML = `<label class="te-label">Префикс вызова тега</label><input id="te-prefix" class="te-field" maxlength="4" placeholder="/" />`;
  const delayWrap = document.createElement("div");
  delayWrap.innerHTML = `<label class="te-label">Задержка печати (мс на символ, 0 = мгновенно)</label><input id="te-delay" type="number" min="0" max="200" class="te-field" />`;

  row2.appendChild(prefixWrap);
  row2.appendChild(delayWrap);
  inputCard.appendChild(row2);
  grid.appendChild(inputCard);

  const prefixEl = prefixWrap.querySelector("#te-prefix");
  const delayEl = delayWrap.querySelector("#te-delay");
  prefixEl.value = draft.triggerPrefix || "/";
  delayEl.value = String(Math.max(0, Number(draft.typingDelay) || 0));

  function syncGeneral() {
    draft.triggerPrefix = String(prefixEl.value || "/").trim() || "/";
    draft.typingDelay = Math.max(0, Number(delayEl.value) || 0);
    onDirtyChange();
  }
  prefixEl.addEventListener("input", syncGeneral);
  delayEl.addEventListener("input", syncGeneral);

  // Card 2: Hotkeys
  const hkCard = document.createElement("div");
  hkCard.className = "te-card";
  hkCard.innerHTML = `<div class="te-ref-title">Горячие клавиши</div><p class="te-muted">Оставьте поле пустым, чтобы отключить сочетание.</p>`;

  const hkGrid = document.createElement("div");
  hkGrid.className = "te-grid-2";

  function makeHotkeyField(label, value, onUpdate) {
    const wrap = document.createElement("div");
    const lbl = document.createElement("label");
    lbl.className = "te-label";
    lbl.textContent = label;
    const row = document.createElement("div");
    row.className = "te-grid-3";
    const inp = document.createElement("input");
    inp.className = "te-field";
    inp.placeholder = "ctrl+shift+k";
    inp.value = value || "";
    const recBtn = document.createElement("button");
    recBtn.type = "button";
    recBtn.className = "te-btn";
    recBtn.textContent = "Записать";
    const clrBtn = document.createElement("button");
    clrBtn.type = "button";
    clrBtn.className = "te-btn ghost";
    clrBtn.textContent = "✕";
    clrBtn.title = "Очистить";

    const preview = document.createElement("div");
    preview.className = "te-muted";
    preview.style.marginTop = "4px";
    const updatePreview = () => {
      const lblText = hotkeyLabel(inp.value);
      preview.textContent = lblText ? `Активно: ${lblText}` : "Отключено";
      onUpdate(cleanHotkey(inp.value));
      onDirtyChange();
    };
    inp.addEventListener("input", updatePreview);
    clrBtn.addEventListener("click", () => {
      inp.value = "";
      updatePreview();
    });
    attachHotkeyCapture(recBtn, inp, updatePreview);

    row.appendChild(inp);
    row.appendChild(recBtn);
    row.appendChild(clrBtn);
    wrap.appendChild(lbl);
    wrap.appendChild(row);
    wrap.appendChild(preview);
    const lblText = hotkeyLabel(inp.value);
    preview.textContent = lblText ? `Активно: ${lblText}` : "Отключено";
    return wrap;
  }

  hkGrid.appendChild(
    makeHotkeyField("Меню папок (в поле ввода)", draft.hotkeyMenu, (val) => {
      draft.hotkeyMenu = val;
    })
  );
  hkGrid.appendChild(
    makeHotkeyField("Открыть настройки", draft.hotkeySettings, (val) => {
      draft.hotkeySettings = val;
    })
  );
  hkCard.appendChild(hkGrid);
  grid.appendChild(hkCard);

  // Card 3: Backups
  const bkpCard = document.createElement("div");
  bkpCard.className = "te-card";
  bkpCard.innerHTML = `<div class="te-ref-title">Резервные копии конфига</div><p class="te-muted">Создаются автоматически при каждом сохранении (хранятся последние 10 версий).</p>`;
  const backups = listBackups();
  if (!backups.length) {
    const empty = document.createElement("div");
    empty.className = "te-muted";
    empty.textContent = "Пока нет сохранённых бэкапов.";
    bkpCard.appendChild(empty);
  } else {
    backups.forEach((stamp) => {
      const row = document.createElement("div");
      row.className = "te-backup-row";
      const label = document.createElement("span");
      label.className = "te-muted";
      label.style.color = "#e2e8f0";
      label.textContent = stamp.replace("T", " ").replace(/Z$/, "");
      const restoreBtn = document.createElement("button");
      restoreBtn.type = "button";
      restoreBtn.className = "te-btn sm";
      restoreBtn.textContent = "Восстановить в черновик";
      restoreBtn.addEventListener("click", () => {
        try {
          const parsed = readBackupEntry(stamp);
          state.draft = parsed;
          state.selectedTemplateId = parsed.templates[0] ? parsed.templates[0].id : "";
          state.selectedVariableId = parsed.customVariables[0] ? parsed.customVariables[0].id : "";
          notify("Бэкап загружен в черновик. Нажмите «Сохранить» для применения.", "ok");
          onRestored();
        } catch (error) {
          notify("Не удалось прочитать бэкап: " + error, "err");
        }
      });
      row.appendChild(label);
      row.appendChild(restoreBtn);
      bkpCard.appendChild(row);
    });
  }
  grid.appendChild(bkpCard);

  // Card 4: Debug
  const dbgCard = document.createElement("div");
  dbgCard.className = "te-card";
  dbgCard.innerHTML = `<div class="te-ref-title">Диагностика</div>`;
  const dbgRow = document.createElement("label");
  dbgRow.className = "te-row-gap";
  dbgRow.style.cursor = "pointer";
  const dbgCheck = document.createElement("input");
  dbgCheck.type = "checkbox";
  try {
    dbgCheck.checked = window.localStorage.getItem("textenter_debug") === "1";
  } catch {
    dbgCheck.checked = false;
  }
  dbgCheck.addEventListener("change", () => {
    try {
      if (dbgCheck.checked) window.localStorage.setItem("textenter_debug", "1");
      else window.localStorage.removeItem("textenter_debug");
      notify(dbgCheck.checked ? "Логи [TextEnter] включены в консоли" : "Логи отключены", "ok");
    } catch {
      /* ignore */
    }
  });
  const dbgTxt = document.createElement("span");
  dbgTxt.className = "te-muted";
  dbgTxt.textContent = "Включить подробное логирование [TextEnter] в консоль браузера";
  dbgRow.appendChild(dbgCheck);
  dbgRow.appendChild(dbgTxt);
  dbgCard.appendChild(dbgRow);
  grid.appendChild(dbgCard);
}
