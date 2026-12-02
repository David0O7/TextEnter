import { renderText } from "../../core/tokens.js";

export function renderVariablesTab(target, state, { onDirtyChange, onNavBadgeUpdate }) {
  target.innerHTML = "";
  const draft = state.draft;

  const title = document.createElement("div");
  title.className = "te-section-title";
  title.innerHTML = `<span>Пользовательские переменные</span><span class="te-muted">Используйте <code>{{имя}}</code> внутри любых шаблонов</span>`;
  target.appendChild(title);

  // Live Sandbox
  const sandbox = document.createElement("div");
  sandbox.className = "te-panel";
  sandbox.style.marginBottom = "14px";
  sandbox.innerHTML =
    `<label class="te-label">Песочница выражений (проверка без сохранения)</label>` +
    `<input id="te-sandbox-in" class="te-field" placeholder='Например: "Скидка {{calc:1200*0.2}} до {{date+3}} — {{pick:да|нет}}"' />` +
    `<div id="te-sandbox-out" class="te-preview-box te-preview-text" style="margin-top:8px;min-height:38px">Результат появится здесь…</div>`;
  target.appendChild(sandbox);

  const sIn = sandbox.querySelector("#te-sandbox-in");
  const sOut = sandbox.querySelector("#te-sandbox-out");
  sIn.addEventListener("input", () => {
    try {
      sOut.textContent = renderText(sIn.value || "", draft, null) || "—";
    } catch (err) {
      sOut.textContent = "Ошибка: " + err;
    }
  });

  const split = document.createElement("div");
  split.className = "te-split";
  target.appendChild(split);

  const left = document.createElement("div");
  left.className = "te-panel te-stack";
  const right = document.createElement("div");
  right.className = "te-panel te-stack";
  split.appendChild(left);
  split.appendChild(right);

  const actions = document.createElement("div");
  actions.className = "te-row-gap";
  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "te-btn primary";
  addBtn.textContent = "+ Переменная";
  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "te-btn danger";
  delBtn.textContent = "Удалить";
  actions.appendChild(addBtn);
  actions.appendChild(delBtn);
  left.appendChild(actions);

  const listEl = document.createElement("div");
  listEl.className = "te-list";
  left.appendChild(listEl);

  function getSelected() {
    return draft.customVariables.find((v) => v.id === state.selectedVariableId) || null;
  }

  function renderList() {
    listEl.innerHTML = "";
    if (!draft.customVariables.length) {
      listEl.innerHTML = `<div class="te-muted" style="padding:12px">Переменных пока нет.</div>`;
      return;
    }
    draft.customVariables.forEach((item) => {
      const usedIn = draft.templates.filter((t) => String(t.body || "").includes("{{" + item.name)).length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = item.id === state.selectedVariableId ? "te-item active" : "te-item";
      btn.innerHTML =
        `<div class="te-item-body">` +
        `<div class="te-item-title"><code>{{${item.name}}}</code></div>` +
        `<div class="te-item-sub">${item.value || "Пусто"} • используется: ${usedIn}</div>` +
        `</div>`;
      btn.addEventListener("click", () => {
        state.selectedVariableId = item.id;
        renderList();
        renderEditor();
      });
      listEl.appendChild(btn);
    });
  }

  function renderEditor() {
    right.innerHTML = "";
    const current = getSelected();
    if (!current) {
      right.innerHTML = `<p class="te-muted">Выберите переменную слева или создайте новую.</p>`;
      return;
    }
    right.innerHTML =
      `<div class="te-grid-2">` +
      `<div><label class="te-label">Имя переменной</label><input id="v-name" class="te-field" placeholder="summa" /></div>` +
      `<div><label class="te-label">Вставка в шаблон</label><input id="v-usage" class="te-field" readonly /></div>` +
      `</div>` +
      `<div><label class="te-label">Значение (текст, дата или формула)</label><textarea id="v-val" class="te-field" rows="5" placeholder="150000 или {{calc:summa*0.2}}"></textarea></div>` +
      `<div class="te-muted">Примеры: <code>150000</code>, <code>{{date+3}}</code>, <code>{{calc:summa*0.2}}</code>, <code>{{pick:да|нет}}</code>.</div>`;

    const nameEl = right.querySelector("#v-name");
    const usageEl = right.querySelector("#v-usage");
    const valEl = right.querySelector("#v-val");
    nameEl.value = current.name;
    usageEl.value = `{{${current.name}}}`;
    valEl.value = current.value;

    const saveVar = () => {
      const cleaned = nameEl.value.replace(/\s+/g, "_").toLowerCase() || "new_var";
      current.name = cleaned;
      current.value = valEl.value;
      usageEl.value = `{{${cleaned}}}`;
      onDirtyChange();
      renderList();
    };
    nameEl.addEventListener("input", saveVar);
    valEl.addEventListener("input", saveVar);
  }

  addBtn.addEventListener("click", () => {
    const next = { id: "var-" + Date.now(), name: "new_var_" + (draft.customVariables.length + 1), value: "" };
    draft.customVariables.unshift(next);
    state.selectedVariableId = next.id;
    onDirtyChange();
    onNavBadgeUpdate();
    renderList();
    renderEditor();
  });

  delBtn.addEventListener("click", () => {
    const current = getSelected();
    if (!current) return;
    draft.customVariables = draft.customVariables.filter((v) => v.id !== current.id);
    state.selectedVariableId = draft.customVariables[0] ? draft.customVariables[0].id : "";
    onDirtyChange();
    onNavBadgeUpdate();
    renderList();
    renderEditor();
  });

  renderList();
  renderEditor();
}
