import { profileBuiltinFields, profileDisplayName, sanitizeProfileFieldName, sanitizeTag } from "../../core/profiles.js";
import { escapeHtml } from "../../core/utils.js";

export function renderDatabaseTab(target, state, { onDirtyChange, onNavBadgeUpdate, notify }) {
  target.innerHTML = "";
  const draft = state.draft;

  const header = document.createElement("div");
  header.className = "te-section-title";
  header.innerHTML = `<span>База данных: люди и справочники</span><span class="te-muted">Подстановка: <code>{{поле}}</code> (активная запись) или <code>{{поле:тег}}</code></span>`;
  target.appendChild(header);

  const topBar = document.createElement("div");
  topBar.className = "te-row-gap";
  topBar.style.marginBottom = "14px";
  const seg = document.createElement("div");
  seg.className = "te-segmented";
  topBar.appendChild(seg);

  const addSetBtn = document.createElement("button");
  addSetBtn.type = "button";
  addSetBtn.className = "te-btn sm";
  addSetBtn.textContent = "+ Справочник";
  addSetBtn.addEventListener("click", () => {
    const idx = draft.recordSets.length + 1;
    const next = {
      id: "set-" + Date.now(),
      name: "Справочник " + idx,
      fields: [{ id: "rf-" + Date.now(), name: "название" }],
      records: [],
      activeRecordId: "",
    };
    draft.recordSets.push(next);
    state.dbCat = next.id;
    state.dbRecId = "";
    onDirtyChange();
    onNavBadgeUpdate();
    renderAll();
  });
  topBar.appendChild(addSetBtn);
  target.appendChild(topBar);

  const split = document.createElement("div");
  split.className = "te-split";
  target.appendChild(split);

  const left = document.createElement("div");
  left.className = "te-panel te-stack";
  const right = document.createElement("div");
  right.className = "te-panel te-stack";
  split.appendChild(left);
  split.appendChild(right);

  function getCatDescriptor() {
    if (state.dbCat === "people") {
      return { kind: "people", name: "Люди (профили)" };
    }
    const found = draft.recordSets.find((s) => s.id === state.dbCat);
    if (found) return { kind: "set", set: found, name: found.name };
    state.dbCat = "people";
    return { kind: "people", name: "Люди (профили)" };
  }

  function renderCategoryBar() {
    seg.innerHTML = "";
    const peopleBtn = document.createElement("button");
    peopleBtn.type = "button";
    peopleBtn.className = state.dbCat === "people" ? "te-seg-btn active" : "te-seg-btn";
    peopleBtn.textContent = `👤 Люди (${draft.profiles.length})`;
    peopleBtn.addEventListener("click", () => {
      state.dbCat = "people";
      state.dbRecId = draft.activeProfileId || (draft.profiles[0] ? draft.profiles[0].id : "");
      renderAll();
    });
    seg.appendChild(peopleBtn);

    draft.recordSets.forEach((s) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = state.dbCat === s.id ? "te-seg-btn active" : "te-seg-btn";
      btn.textContent = `🗂 ${s.name} (${s.records.length})`;
      btn.addEventListener("click", () => {
        state.dbCat = s.id;
        state.dbRecId = s.activeRecordId || (s.records[0] ? s.records[0].id : "");
        renderAll();
      });
      seg.appendChild(btn);
    });
  }

  function renderLeft(desc) {
    left.innerHTML = "";
    const actions = document.createElement("div");
    actions.className = "te-row-gap";

    const addRecBtn = document.createElement("button");
    addRecBtn.type = "button";
    addRecBtn.className = "te-btn primary";
    addRecBtn.textContent = desc.kind === "people" ? "+ Человек" : "+ Запись";
    addRecBtn.addEventListener("click", () => {
      if (desc.kind === "people") {
        const next = { id: "prof-" + Date.now(), tag: "", name: "Новый", surname: "", email: "", phone: "", company: "", position: "", fields: {} };
        draft.profiles.push(next);
        state.dbRecId = next.id;
      } else {
        const next = { id: "rec-" + Date.now(), tag: "", values: {} };
        desc.set.records.push(next);
        if (!desc.set.activeRecordId) desc.set.activeRecordId = next.id;
        state.dbRecId = next.id;
      }
      onDirtyChange();
      onNavBadgeUpdate();
      renderAll();
    });
    actions.appendChild(addRecBtn);

    if (desc.kind === "set") {
      const renBtn = document.createElement("button");
      renBtn.type = "button";
      renBtn.className = "te-btn sm";
      renBtn.textContent = "Переименовать";
      renBtn.addEventListener("click", () => {
        const name = window.prompt("Название справочника:", desc.set.name);
        if (name && name.trim()) {
          desc.set.name = name.trim();
          onDirtyChange();
          renderAll();
        }
      });
      const delSetBtn = document.createElement("button");
      delSetBtn.type = "button";
      delSetBtn.className = "te-btn sm danger";
      delSetBtn.textContent = "Удалить справочник";
      delSetBtn.addEventListener("click", () => {
        if (!window.confirm(`Удалить справочник «${desc.set.name}»?`)) return;
        draft.recordSets = draft.recordSets.filter((s) => s.id !== desc.set.id);
        state.dbCat = "people";
        state.dbRecId = draft.activeProfileId || (draft.profiles[0] ? draft.profiles[0].id : "");
        onDirtyChange();
        onNavBadgeUpdate();
        renderAll();
      });
      actions.appendChild(renBtn);
      actions.appendChild(delSetBtn);
    }

    left.appendChild(actions);

    const listEl = document.createElement("div");
    listEl.className = "te-list";
    const records = desc.kind === "people" ? draft.profiles : desc.set.records;
    const activeId = desc.kind === "people" ? draft.activeProfileId : desc.set.activeRecordId;

    if (!records.length) {
      listEl.innerHTML = `<div class="te-muted" style="padding:12px">Записей пока нет.</div>`;
    } else {
      records.forEach((rec) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = rec.id === state.dbRecId ? "te-item active" : "te-item";
        const label =
          desc.kind === "people"
            ? profileDisplayName(rec)
            : desc.set.fields.map((f) => rec.values[f.name]).find((v) => v && String(v).trim()) || rec.tag || "Без названия";
        const tagBadge = rec.tag ? `<span class="te-tag-pill">:${escapeHtml(rec.tag)}</span>` : "";
        const activeMark = rec.id === activeId ? ` <span style="color:#22c55e;font-size:11px">★ активная</span>` : "";
        btn.innerHTML =
          `<div class="te-item-body">` +
          `<div class="te-item-title">${tagBadge}${escapeHtml(label)}${activeMark}</div>` +
          `</div>`;
        btn.addEventListener("click", () => {
          state.dbRecId = rec.id;
          renderLeft(desc);
          renderRight(desc);
        });
        listEl.appendChild(btn);
      });
    }
    left.appendChild(listEl);
  }

  function renderRight(desc) {
    right.innerHTML = "";
    const records = desc.kind === "people" ? draft.profiles : desc.set.records;
    const rec = records.find((r) => r.id === state.dbRecId) || records[0] || null;
    if (!rec) {
      right.innerHTML = `<p class="te-muted">Создайте запись слева для редактирования.</p>`;
      return;
    }
    state.dbRecId = rec.id;

    const activeId = desc.kind === "people" ? draft.activeProfileId : desc.set.activeRecordId;
    const topActions = document.createElement("div");
    topActions.className = "te-row-gap";
    topActions.style.justifyContent = "space-between";

    const setActBtn = document.createElement("button");
    setActBtn.type = "button";
    setActBtn.className = rec.id === activeId ? "te-btn primary" : "te-btn";
    setActBtn.textContent = rec.id === activeId ? "★ Активная запись" : "Сделать активной";
    setActBtn.addEventListener("click", () => {
      if (desc.kind === "people") draft.activeProfileId = rec.id;
      else desc.set.activeRecordId = rec.id;
      onDirtyChange();
      renderAll();
    });

    const delRecBtn = document.createElement("button");
    delRecBtn.type = "button";
    delRecBtn.className = "te-btn danger";
    delRecBtn.textContent = "Удалить запись";
    delRecBtn.addEventListener("click", () => {
      if (desc.kind === "people") {
        if (draft.profiles.length <= 1) {
          notify("Нельзя удалить последний профиль", "err");
          return;
        }
        draft.profiles = draft.profiles.filter((p) => p.id !== rec.id);
        if (draft.activeProfileId === rec.id) draft.activeProfileId = draft.profiles[0].id;
        state.dbRecId = draft.profiles[0].id;
      } else {
        desc.set.records = desc.set.records.filter((r) => r.id !== rec.id);
        if (desc.set.activeRecordId === rec.id) desc.set.activeRecordId = desc.set.records[0] ? desc.set.records[0].id : "";
        state.dbRecId = desc.set.records[0] ? desc.set.records[0].id : "";
      }
      onDirtyChange();
      onNavBadgeUpdate();
      renderAll();
    });

    topActions.appendChild(setActBtn);
    topActions.appendChild(delRecBtn);
    right.appendChild(topActions);

    // Tag field
    const tagRow = document.createElement("div");
    tagRow.innerHTML = `<label class="te-label">Тег записи (для адресации {{поле:тег}})</label><input id="db-tag" class="te-field" placeholder="ivan или client1" />`;
    const tagEl = tagRow.querySelector("#db-tag");
    tagEl.value = rec.tag || "";
    tagEl.addEventListener("input", () => {
      rec.tag = sanitizeTag(tagEl.value);
      onDirtyChange();
      renderLeft(desc);
    });
    right.appendChild(tagRow);

    if (desc.kind === "people") {
      const builtinGrid = document.createElement("div");
      builtinGrid.className = "te-grid-2";
      const fields = [
        ["name", "Имя {{name}}"],
        ["surname", "Фамилия {{surname}}"],
        ["email", "Email {{email}}"],
        ["phone", "Телефон {{phone}}"],
        ["company", "Компания {{company}}"],
        ["position", "Должность {{position}}"],
      ];
      fields.forEach(([key, label]) => {
        const w = document.createElement("div");
        w.innerHTML = `<label class="te-label">${label}</label><input class="te-field" />`;
        const inp = w.querySelector("input");
        inp.value = rec[key] || "";
        inp.addEventListener("input", () => {
          rec[key] = inp.value;
          onDirtyChange();
          renderLeft(desc);
        });
        builtinGrid.appendChild(w);
      });
      right.appendChild(builtinGrid);
    }

    // Custom fields
    const customList = desc.kind === "people" ? draft.profileFields : desc.set.fields;
    const customBox = document.createElement("div");
    customBox.className = "te-stack";
    customBox.innerHTML = `<div class="te-label" style="margin-top:6px">Дополнительные поля</div>`;

    customList.forEach((f) => {
      const row = document.createElement("div");
      row.className = "te-grid-3";
      const lbl = document.createElement("span");
      lbl.innerHTML = `<code>{{${escapeHtml(f.name)}}}</code>`;
      const inp = document.createElement("input");
      inp.className = "te-field";
      inp.value = desc.kind === "people" ? (rec.fields && rec.fields[f.name]) || "" : (rec.values && rec.values[f.name]) || "";
      inp.addEventListener("input", () => {
        if (desc.kind === "people") {
          if (!rec.fields) rec.fields = {};
          rec.fields[f.name] = inp.value;
        } else {
          if (!rec.values) rec.values = {};
          rec.values[f.name] = inp.value;
        }
        onDirtyChange();
        renderLeft(desc);
      });
      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "te-btn sm ghost";
      rmBtn.textContent = "✕";
      rmBtn.title = "Удалить поле из категории";
      rmBtn.addEventListener("click", () => {
        if (desc.kind === "people") {
          draft.profileFields = draft.profileFields.filter((x) => x.id !== f.id);
        } else {
          desc.set.fields = desc.set.fields.filter((x) => x.id !== f.id);
        }
        onDirtyChange();
        renderRight(desc);
      });
      row.appendChild(lbl);
      row.appendChild(inp);
      row.appendChild(rmBtn);
      customBox.appendChild(row);
    });

    const addFieldRow = document.createElement("div");
    addFieldRow.className = "te-row-gap";
    const newFieldInp = document.createElement("input");
    newFieldInp.className = "te-field";
    newFieldInp.style.flex = "1";
    newFieldInp.placeholder = "Новое поле (например: telegram, inn, address)";
    const addFieldBtn = document.createElement("button");
    addFieldBtn.type = "button";
    addFieldBtn.className = "te-btn";
    addFieldBtn.textContent = "+ Поле";
    addFieldBtn.addEventListener("click", () => {
      const clean = sanitizeProfileFieldName(newFieldInp.value);
      if (!clean) return;
      if (desc.kind === "people" && (profileBuiltinFields().includes(clean) || draft.profileFields.some((x) => x.name === clean))) {
        notify("Такое поле уже есть", "err");
        return;
      }
      if (desc.kind === "set" && desc.set.fields.some((x) => x.name === clean)) {
        notify("Такое поле уже есть", "err");
        return;
      }
      if (desc.kind === "people") draft.profileFields.push({ id: "pf-" + Date.now(), name: clean });
      else desc.set.fields.push({ id: "rf-" + Date.now(), name: clean });
      onDirtyChange();
      renderRight(desc);
    });
    addFieldRow.appendChild(newFieldInp);
    addFieldRow.appendChild(addFieldBtn);
    customBox.appendChild(addFieldRow);
    right.appendChild(customBox);
  }

  function renderAll() {
    const desc = getCatDescriptor();
    renderCategoryBar();
    renderLeft(desc);
    renderRight(desc);
  }

  renderAll();
}
