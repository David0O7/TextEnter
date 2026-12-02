import {
  cleanDomainList,
  effectiveFolderDomains,
  ensureUniqueTagInList,
  findDuplicateTagKeys,
  folderDisplayName,
  folderIcon,
  folderListFrom,
  getFolderDomainMode,
  getFolderMode,
  tagKey,
  validateDraft,
} from "../../core/config.js";
import { profileBuiltinFields, sanitizeTag } from "../../core/profiles.js";
import { analyzeTokenKind, renderText } from "../../core/tokens.js";
import { escapeHtml } from "../../core/utils.js";

export function renderTemplatesTab(target, state, { onDirtyChange, onNavBadgeUpdate, notify }) {
  target.innerHTML = "";
  const draft = state.draft;

  // Issues banner
  const issuesWrap = document.createElement("div");
  target.appendChild(issuesWrap);

  function renderIssues() {
    issuesWrap.innerHTML = "";
    const allIssues = validateDraft(draft, analyzeTokenKind);
    if (!allIssues.length) return;
    const box = document.createElement("div");
    box.className = "te-banner";
    const head = document.createElement("div");
    head.className = "te-muted";
    head.style.marginBottom = "4px";
    head.textContent = `⚠ Проблем в черновике: ${allIssues.length} (сохранение разрешено, но проверьте)`;
    box.appendChild(head);
    allIssues.slice(0, 8).forEach((issue) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "te-issue-btn";
      btn.textContent = `• ${issue.tplName}: ${issue.msg}`;
      btn.addEventListener("click", () => {
        state.selectedTemplateId = issue.tplId;
        renderTree();
        renderEditor();
      });
      box.appendChild(btn);
    });
    if (allIssues.length > 8) {
      const more = document.createElement("div");
      more.className = "te-muted";
      more.textContent = `…и ещё ${allIssues.length - 8}`;
      box.appendChild(more);
    }
    issuesWrap.appendChild(box);
  }

  const split = document.createElement("div");
  split.className = "te-split";
  target.appendChild(split);

  const leftPanel = document.createElement("div");
  leftPanel.className = "te-panel te-stack";
  const rightPanel = document.createElement("div");
  rightPanel.className = "te-panel te-stack";
  split.appendChild(leftPanel);
  split.appendChild(rightPanel);

  // Left: actions
  const topActions = document.createElement("div");
  topActions.className = "te-row-gap";

  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "te-btn primary";
  addBtn.textContent = "+ Шаблон";

  const dupBtn = document.createElement("button");
  dupBtn.type = "button";
  dupBtn.className = "te-btn";
  dupBtn.textContent = "Дублировать";

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "te-btn danger";
  delBtn.textContent = "Удалить";

  const newFolderBtn = document.createElement("button");
  newFolderBtn.type = "button";
  newFolderBtn.className = "te-btn sm";
  newFolderBtn.textContent = "+ Папка";

  const fixTagsBtn = document.createElement("button");
  fixTagsBtn.type = "button";
  fixTagsBtn.className = "te-btn sm";
  fixTagsBtn.textContent = "🛠 Теги";
  fixTagsBtn.title = "Почистить мусор в тегах и развести дубли";

  topActions.append(addBtn, dupBtn, delBtn, newFolderBtn, fixTagsBtn);
  leftPanel.appendChild(topActions);

  // Persistent search input (never loses focus!)
  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "te-field";
  searchInput.placeholder = "Поиск по названию, тегу, тексту или папке…";
  searchInput.value = state.templateSearch || "";
  searchInput.addEventListener("input", () => {
    state.templateSearch = searchInput.value;
    renderTree();
  });
  leftPanel.appendChild(searchInput);

  // Bulk bar mount
  const bulkMount = document.createElement("div");
  leftPanel.appendChild(bulkMount);

  // Tree mount
  const treeEl = document.createElement("div");
  treeEl.className = "te-list";
  leftPanel.appendChild(treeEl);

  function selectedTemplate() {
    return draft.templates.find((t) => t.id === state.selectedTemplateId) || null;
  }

  function renderBulkBar() {
    bulkMount.innerHTML = "";
    const ids = Object.keys(state.selectedIds);
    if (!ids.length) return;
    const bar = document.createElement("div");
    bar.className = "te-banner";
    bar.style.marginBottom = "0";
    bar.style.display = "flex";
    bar.style.flexWrap = "wrap";
    bar.style.gap = "6px";
    bar.style.alignItems = "center";

    const lbl = document.createElement("span");
    lbl.className = "te-muted";
    lbl.textContent = `Выбрано: ${ids.length}`;

    const moveSel = document.createElement("select");
    moveSel.className = "te-field";
    moveSel.style.width = "auto";
    moveSel.style.padding = "4px 8px";
    moveSel.style.fontSize = "11px";
    const defOpt = document.createElement("option");
    defOpt.value = "";
    defOpt.textContent = "Переместить в папку…";
    moveSel.appendChild(defOpt);
    folderListFrom(draft).forEach((f) => {
      const o = document.createElement("option");
      o.value = f;
      o.textContent = f;
      moveSel.appendChild(o);
    });
    moveSel.addEventListener("change", () => {
      if (!moveSel.value) return;
      const targetFolder = moveSel.value;
      draft.templates.forEach((t) => {
        if (state.selectedIds[t.id]) t.folder = targetFolder;
      });
      state.selectedIds = {};
      onDirtyChange();
      renderBulkBar();
      renderTree();
      renderEditor();
    });

    const delSelBtn = document.createElement("button");
    delSelBtn.type = "button";
    delSelBtn.className = "te-btn sm danger";
    delSelBtn.textContent = "Удалить выбранные";
    delSelBtn.addEventListener("click", () => {
      const idSet = new Set(ids);
      draft.templates = draft.templates.filter((t) => !idSet.has(t.id));
      state.selectedIds = {};
      if (!selectedTemplate()) {
        state.selectedTemplateId = draft.templates[0] ? draft.templates[0].id : "";
      }
      onDirtyChange();
      onNavBadgeUpdate();
      renderIssues();
      renderBulkBar();
      renderTree();
      renderEditor();
    });

    const clrBtn = document.createElement("button");
    clrBtn.type = "button";
    clrBtn.className = "te-btn sm ghost";
    clrBtn.textContent = "Снять";
    clrBtn.addEventListener("click", () => {
      state.selectedIds = {};
      renderBulkBar();
      renderTree();
    });

    bar.append(lbl, moveSel, delSelBtn, clrBtn);
    bulkMount.appendChild(bar);
  }

  let draggedId = "";

  function moveTemplateTo(dragId, targetId, after) {
    if (!dragId || dragId === targetId) return;
    const fromIdx = draft.templates.findIndex((t) => t.id === dragId);
    const toIdx = draft.templates.findIndex((t) => t.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = draft.templates.splice(fromIdx, 1);
    moved.folder = draft.templates.find((t) => t.id === targetId)?.folder || moved.folder;
    const newToIdx = draft.templates.findIndex((t) => t.id === targetId);
    draft.templates.splice(after ? newToIdx + 1 : newToIdx, 0, moved);
    onDirtyChange();
    renderTree();
    renderEditor();
  }

  function moveTemplateToFolder(dragId, folder) {
    const item = draft.templates.find((t) => t.id === dragId);
    if (!item) return;
    item.folder = folder;
    onDirtyChange();
    renderTree();
    renderEditor();
  }

  function openFolderModal(folder) {
    const backdrop = document.createElement("div");
    backdrop.className = "te-modal-backdrop";
    const modal = document.createElement("div");
    modal.className = "te-modal";

    const curName = folder;
    const curIcon = folderIcon(folder, draft);
    const curMode = getFolderMode(folder, draft);
    const curDomMode = getFolderDomainMode(folder, draft);
    const curDomains = (draft.folderDomains && draft.folderDomains[folder]) || [];

    modal.innerHTML =
      `<div class="te-section-title" style="margin:0">Настройки папки «${escapeHtml(folder)}»</div>` +
      `<div class="te-grid-2">` +
      `<div><label class="te-label">Название</label><input id="fm-name" class="te-field" /></div>` +
      `<div><label class="te-label">Иконка (эмодзи)</label><input id="fm-icon" class="te-field" maxlength="4" placeholder="📁" /></div>` +
      `</div>` +
      `<div class="te-grid-2">` +
      `<div><label class="te-label">Поведение в списке</label><select id="fm-pref" class="te-field">` +
      `<option value="default">По умолчанию</option><option value="always_open">Всегда раскрыта</option><option value="always_collapsed">Всегда свёрнута</option></select></div>` +
      `<div><label class="te-label">Режим доменов</label><select id="fm-dmode" class="te-field">` +
      `<option value="all">На всех сайтах</option><option value="only">Только на указанных</option><option value="except">На всех, кроме указанных</option></select></div>` +
      `</div>` +
      `<div><label class="te-label">Домены (через запятую)</label><input id="fm-doms" class="te-field" placeholder="mail.google.com, web.telegram.org" /></div>` +
      `<div class="te-row-gap" style="justify-content:space-between">` +
      `<button type="button" class="te-btn danger" id="fm-del">Удалить папку</button>` +
      `<div class="te-row-gap"><button type="button" class="te-btn" id="fm-cancel">Отмена</button><button type="button" class="te-btn primary" id="fm-save">Применить</button></div>` +
      `</div>`;

    const nameEl = modal.querySelector("#fm-name");
    const iconEl = modal.querySelector("#fm-icon");
    const prefEl = modal.querySelector("#fm-pref");
    const dmodeEl = modal.querySelector("#fm-dmode");
    const domsEl = modal.querySelector("#fm-doms");
    nameEl.value = curName;
    iconEl.value = curIcon;
    prefEl.value = curMode;
    dmodeEl.value = curDomMode;
    domsEl.value = curDomains.join(", ");

    const close = () => {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    };
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });
    modal.querySelector("#fm-cancel").addEventListener("click", close);

    modal.querySelector("#fm-del").addEventListener("click", () => {
      if (folderListFrom(draft).length <= 1) {
        notify("Нельзя удалить последнюю папку", "err");
        return;
      }
      const fallback = folderListFrom(draft).find((f) => f !== folder) || "Общие";
      draft.templates.forEach((t) => {
        if ((t.folder || "Общие") === folder) t.folder = fallback;
      });
      draft.folders = draft.folders.filter((f) => f !== folder);
      delete draft.folderDomains[folder];
      delete draft.folderDomainModes[folder];
      delete draft.folderIcons[folder];
      onDirtyChange();
      close();
      renderTree();
      renderEditor();
    });

    modal.querySelector("#fm-save").addEventListener("click", () => {
      const nextName = String(nameEl.value || "").trim() || folder;
      if (nextName !== folder) {
        draft.folders = draft.folders.map((f) => (f === folder ? nextName : f));
        if (!draft.folders.includes(nextName)) draft.folders.push(nextName);
        draft.templates.forEach((t) => {
          if ((t.folder || "Общие") === folder) t.folder = nextName;
        });
        if (draft.folderDomains[folder]) {
          draft.folderDomains[nextName] = draft.folderDomains[folder];
          delete draft.folderDomains[folder];
        }
        if (draft.folderDomainModes[folder]) {
          draft.folderDomainModes[nextName] = draft.folderDomainModes[folder];
          delete draft.folderDomainModes[folder];
        }
        if (draft.folderIcons[folder]) {
          draft.folderIcons[nextName] = draft.folderIcons[folder];
          delete draft.folderIcons[folder];
        }
      }

      const ic = Array.from(String(iconEl.value || "").trim()).slice(0, 4).join("");
      if (ic) draft.folderIcons[nextName] = ic;
      else delete draft.folderIcons[nextName];

      draft.folderPreferences = (draft.folderPreferences || []).filter((p) => p.name !== folder && p.name !== nextName);
      if (prefEl.value !== "default") {
        draft.folderPreferences.push({ name: nextName, mode: prefEl.value });
      }

      draft.folderDomainModes[nextName] = dmodeEl.value;
      const doms = cleanDomainList(domsEl.value);
      if (doms.length) draft.folderDomains[nextName] = doms;
      else delete draft.folderDomains[nextName];

      onDirtyChange();
      close();
      renderTree();
      renderEditor();
    });

    backdrop.appendChild(modal);
    target.appendChild(backdrop);
  }

  function renderTree() {
    treeEl.innerHTML = "";
    const q = String(state.templateSearch || "").trim().toLowerCase();
    const dupes = findDuplicateTagKeys(draft);
    const folders = folderListFrom(draft);

    folders.forEach((folder) => {
      const items = draft.templates.filter((tpl) => {
        if ((tpl.folder || "Общие") !== folder) return false;
        if (!q) return true;
        return (
          String(tpl.name || "").toLowerCase().includes(q) ||
          String(tpl.tag || "").toLowerCase().includes(q) ||
          String(tpl.body || "").toLowerCase().includes(q) ||
          folder.toLowerCase().includes(q)
        );
      });

      if (q && !items.length) return;

      const prefMode = getFolderMode(folder, draft);
      const isCollapsed = q
        ? false
        : state.collapsedFolders[folder] !== undefined
          ? state.collapsedFolders[folder]
          : prefMode === "always_collapsed";

      const head = document.createElement("button");
      head.type = "button";
      head.className = "te-folder-head";
      head.innerHTML =
        `<span class="chev">${isCollapsed ? "▶" : "▼"}</span>` +
        `<span>${escapeHtml(folderDisplayName(folder, draft))}</span>` +
        `<span class="cnt">${items.length}</span>`;

      const gear = document.createElement("span");
      gear.textContent = "⚙";
      gear.title = "Настроить папку";
      gear.style.marginLeft = "6px";
      gear.style.color = "#94a3b8";
      gear.addEventListener("click", (e) => {
        e.stopPropagation();
        openFolderModal(folder);
      });
      head.appendChild(gear);

      head.addEventListener("click", () => {
        state.collapsedFolders[folder] = !isCollapsed;
        renderTree();
      });

      head.addEventListener("dragover", (e) => {
        if (draggedId) {
          e.preventDefault();
          head.classList.add("te-droptarget");
        }
      });
      head.addEventListener("dragleave", () => head.classList.remove("te-droptarget"));
      head.addEventListener("drop", (e) => {
        e.preventDefault();
        head.classList.remove("te-droptarget");
        if (draggedId) {
          moveTemplateToFolder(draggedId, folder);
          draggedId = "";
        }
      });

      treeEl.appendChild(head);

      if (isCollapsed) return;

      items.forEach((tpl) => {
        const row = document.createElement("div");
        row.className = tpl.id === state.selectedTemplateId ? "te-item active" : "te-item";
        row.draggable = true;

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = Boolean(state.selectedIds[tpl.id]);
        cb.style.marginTop = "3px";
        cb.addEventListener("click", (e) => e.stopPropagation());
        cb.addEventListener("change", () => {
          if (cb.checked) state.selectedIds[tpl.id] = true;
          else delete state.selectedIds[tpl.id];
          renderBulkBar();
        });

        const bodyDiv = document.createElement("div");
        bodyDiv.className = "te-item-body";
        const k = tagKey(tpl.tag);
        const prefix = draft.triggerPrefix || "/";
        const tagHtml = k
          ? `<span class="te-tag-pill"${dupes[k] > 1 ? ' style="color:#fca5a5;background:rgba(239,68,68,0.18)"' : ""}>${escapeHtml(prefix + k)}</span>`
          : "";
        bodyDiv.innerHTML =
          `<div class="te-item-title">${tagHtml}${escapeHtml(tpl.name || "Без названия")}</div>` +
          `<div class="te-item-sub">${escapeHtml(String(tpl.body || "").replace(/\s+/g, " ").slice(0, 65))}</div>`;

        row.append(cb, bodyDiv);
        row.addEventListener("click", () => {
          state.selectedTemplateId = tpl.id;
          renderTree();
          renderEditor();
        });

        row.addEventListener("dragstart", () => {
          draggedId = tpl.id;
        });
        row.addEventListener("dragover", (e) => {
          if (draggedId && draggedId !== tpl.id) {
            e.preventDefault();
            row.classList.add("te-droptarget");
          }
        });
        row.addEventListener("dragleave", () => row.classList.remove("te-droptarget"));
        row.addEventListener("drop", (e) => {
          e.preventDefault();
          row.classList.remove("te-droptarget");
          if (draggedId && draggedId !== tpl.id) {
            const rect = row.getBoundingClientRect();
            const after = e.clientY > rect.top + rect.height / 2;
            moveTemplateTo(draggedId, tpl.id, after);
            draggedId = "";
          }
        });

        treeEl.appendChild(row);
      });
    });
  }

  function renderEditor() {
    rightPanel.innerHTML = "";
    const tpl = selectedTemplate();
    if (!tpl) {
      rightPanel.innerHTML = `<p class="te-muted">Выберите шаблон слева или создайте новый.</p>`;
      return;
    }

    const row1 = document.createElement("div");
    row1.className = "te-grid-2";
    row1.innerHTML =
      `<div><label class="te-label">Название шаблона</label><input id="e-name" class="te-field" /></div>` +
      `<div><label class="te-label">Тег (без префикса)</label><input id="e-tag" class="te-field" placeholder="например: hi" /></div>`;

    const row2 = document.createElement("div");
    row2.className = "te-grid-2";
    row2.innerHTML =
      `<div><label class="te-label">Папка</label><select id="e-folder" class="te-field"></select></div>` +
      `<div><label class="te-label">Домены (пусто = правило папки)</label><input id="e-domains" class="te-field" /></div>`;

    const previewToggleRow = document.createElement("label");
    previewToggleRow.className = "te-row-gap";
    previewToggleRow.style.cursor = "pointer";
    previewToggleRow.innerHTML = `<input type="checkbox" id="e-prev-chk" /><span class="te-muted">Всегда показывать окно предпросмотра перед вставкой</span>`;

    const tagWarn = document.createElement("div");
    tagWarn.className = "te-muted";
    tagWarn.style.color = "#fbbf24";

    const bodyWrap = document.createElement("div");
    bodyWrap.style.position = "relative";
    bodyWrap.innerHTML = `<label class="te-label">Текст шаблона (поддерживает <code>{{...}}</code> и <code>[[а|б]]</code>)</label><textarea id="e-body" class="te-field" rows="8"></textarea>`;

    const suggestBox = document.createElement("div");
    suggestBox.className = "te-suggest";
    suggestBox.style.display = "none";
    bodyWrap.appendChild(suggestBox);

    const tokenBar = document.createElement("div");
    tokenBar.className = "te-token-bar";
    [
      ["{{name}}", "Имя"],
      ["{{fullname}}", "ФИО"],
      ["{{date}}", "Дата"],
      ["{{date+3}}", "Дата +3"],
      ["{{time}}", "Время"],
      ["{{text}}", "Ввод"],
      ["[[Привет|Добрый день]]", "Выбор"],
      ["{{calc:100*0.2}}", "Формула"],
    ].forEach(([tok, label]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "te-token-btn";
      b.textContent = label;
      b.title = tok;
      b.addEventListener("click", () => {
        const ta = bodyWrap.querySelector("#e-body");
        const start = ta.selectionStart || 0;
        const end = ta.selectionEnd || 0;
        ta.value = ta.value.slice(0, start) + tok + ta.value.slice(end);
        ta.focus();
        ta.setSelectionRange(start + tok.length, start + tok.length);
        tpl.body = ta.value;
        onDirtyChange();
        refreshParsedAndPreview();
      });
      tokenBar.appendChild(b);
    });

    const tokParseEl = document.createElement("div");
    tokParseEl.className = "te-tokparse";

    const previewBox = document.createElement("div");
    previewBox.className = "te-preview-box";
    previewBox.innerHTML = `<div class="te-label">Предпросмотр результата</div><div id="e-live-prev" class="te-preview-text"></div>`;

    rightPanel.append(row1, tagWarn, row2, previewToggleRow, bodyWrap, tokenBar, tokParseEl, previewBox);

    const nameEl = row1.querySelector("#e-name");
    const tagEl = row1.querySelector("#e-tag");
    const folderEl = row2.querySelector("#e-folder");
    const domainsEl = row2.querySelector("#e-domains");
    const prevChk = previewToggleRow.querySelector("#e-prev-chk");
    const bodyEl = bodyWrap.querySelector("#e-body");
    const livePrevEl = previewBox.querySelector("#e-live-prev");

    folderListFrom(draft).forEach((f) => {
      const o = document.createElement("option");
      o.value = f;
      o.textContent = f;
      folderEl.appendChild(o);
    });

    nameEl.value = tpl.name || "";
    tagEl.value = tpl.tag || "";
    folderEl.value = tpl.folder || "Общие";
    const inherited = effectiveFolderDomains(tpl, draft);
    domainsEl.placeholder = inherited.length ? `От папки: ${inherited.join(", ")}` : "example.com, crm.site.ru";
    domainsEl.value = (tpl.domains || []).join(", ");
    prevChk.checked = tpl.previewBeforeInsert === true;
    bodyEl.value = tpl.body || "";

    function refreshTagWarn() {
      const clean = sanitizeTag(tagEl.value);
      const dupes = findDuplicateTagKeys(draft);
      if (clean && dupes[clean] > 1) {
        tagWarn.textContent = `⚠ Тег "${clean}" используется в нескольких шаблонах`;
      } else {
        tagWarn.textContent = "";
      }
    }

    function refreshParsedAndPreview() {
      tokParseEl.innerHTML = "";
      const re = /\{\{\s*([^{}]+?)\s*\}\}/g;
      const seen = new Set();
      let m;
      while ((m = re.exec(tpl.body || ""))) {
        const t = String(m[1] || "").trim();
        if (!t || seen.has(t)) continue;
        seen.add(t);
        const info = analyzeTokenKind(t, draft);
        const span = document.createElement("span");
        let cls = "te-tok";
        if (info.kind === "datetime") cls += " date";
        else if (info.kind === "custom") cls += " custom";
        else if (info.kind === "func") cls += " func";
        else if (info.kind === "builtin" || info.kind === "profile") cls += " builtin";
        else if (info.kind.startsWith("unknown")) cls += " bad";
        span.className = cls;
        span.textContent = `{{${t}}}`;
        tokParseEl.appendChild(span);
      }
      livePrevEl.textContent = renderText(tpl.body || "", draft, null) || "—";
    }

    // {{ Autocomplete
    let suggestIdx = 0;
    let suggestItems = [];
    let suggestFrom = -1;
    let suggestTo = -1;

    function buildCatalog() {
      const items = [
        { token: "{{name}}", desc: "Имя активного профиля" },
        { token: "{{fullname}}", desc: "Полное имя" },
        { token: "{{email}}", desc: "Email" },
        { token: "{{phone}}", desc: "Телефон" },
        { token: "{{company}}", desc: "Компания" },
        { token: "{{date}}", desc: "Дата (выбирается при вставке)" },
        { token: "{{date+3}}", desc: "Дата +3 дня" },
        { token: "{{datetoday}}", desc: "Сегодняшняя дата" },
        { token: "{{time}}", desc: "Время" },
        { token: "{{text}}", desc: "Свободный ввод при вставке" },
        { token: "{{calc:}}", desc: "Математическая формула" },
        { token: "{{pick:а|б}}", desc: "Случайный выбор" },
      ];
      (draft.customVariables || []).forEach((v) => {
        items.push({ token: `{{${v.name}}}`, desc: `Переменная: ${v.value || "пусто"}` });
      });
      profileBuiltinFields().concat((draft.profileFields || []).map((f) => f.name)).forEach((f) => {
        if (!items.some((i) => i.token === `{{${f}}}`)) {
          items.push({ token: `{{${f}}}`, desc: "Поле профиля" });
        }
      });
      return items;
    }

    function closeSuggest() {
      suggestBox.style.display = "none";
      suggestItems = [];
    }

    function applySuggest(item) {
      if (!item || suggestFrom < 0) return;
      const val = bodyEl.value;
      bodyEl.value = val.slice(0, suggestFrom) + item.token + val.slice(suggestTo);
      const nextPos = suggestFrom + item.token.length;
      bodyEl.focus();
      bodyEl.setSelectionRange(nextPos, nextPos);
      tpl.body = bodyEl.value;
      closeSuggest();
      onDirtyChange();
      refreshParsedAndPreview();
    }

    function updateSuggest() {
      const pos = bodyEl.selectionStart || 0;
      const before = bodyEl.value.slice(0, pos);
      const m = before.match(/\{\{([a-zA-Zа-яА-ЯёЁ0-9_:-]*)$/);
      if (!m) {
        closeSuggest();
        return;
      }
      const q = m[1].toLowerCase();
      suggestFrom = pos - m[0].length;
      suggestTo = pos;
      suggestItems = buildCatalog().filter((i) => i.token.toLowerCase().includes(q) || i.desc.toLowerCase().includes(q)).slice(0, 12);
      if (!suggestItems.length) {
        closeSuggest();
        return;
      }
      suggestIdx = 0;
      suggestBox.innerHTML = "";
      suggestItems.forEach((item, idx) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = idx === suggestIdx ? "active" : "";
        b.innerHTML = `${escapeHtml(item.token)}<small>${escapeHtml(item.desc)}</small>`;
        b.addEventListener("mousedown", (e) => {
          e.preventDefault();
          applySuggest(item);
        });
        suggestBox.appendChild(b);
      });
      suggestBox.style.display = "block";
    }

    bodyEl.addEventListener("keydown", (e) => {
      if (suggestBox.style.display !== "block" || !suggestItems.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        suggestIdx = (suggestIdx + 1) % suggestItems.length;
        Array.from(suggestBox.children).forEach((c, i) => c.classList.toggle("active", i === suggestIdx));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        suggestIdx = (suggestIdx - 1 + suggestItems.length) % suggestItems.length;
        Array.from(suggestBox.children).forEach((c, i) => c.classList.toggle("active", i === suggestIdx));
      } else if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        applySuggest(suggestItems[suggestIdx]);
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeSuggest();
      }
    });

    nameEl.addEventListener("input", () => {
      tpl.name = nameEl.value;
      onDirtyChange();
      renderTree();
    });
    tagEl.addEventListener("input", () => {
      tpl.tag = sanitizeTag(tagEl.value);
      refreshTagWarn();
      onDirtyChange();
      renderIssues();
      renderTree();
    });
    folderEl.addEventListener("change", () => {
      tpl.folder = folderEl.value || "Общие";
      onDirtyChange();
      renderTree();
      renderEditor();
    });
    domainsEl.addEventListener("input", () => {
      tpl.domains = cleanDomainList(domainsEl.value);
      onDirtyChange();
    });
    prevChk.addEventListener("change", () => {
      tpl.previewBeforeInsert = prevChk.checked;
      onDirtyChange();
    });
    bodyEl.addEventListener("input", () => {
      tpl.body = bodyEl.value;
      onDirtyChange();
      refreshParsedAndPreview();
      renderIssues();
      updateSuggest();
    });

    refreshTagWarn();
    refreshParsedAndPreview();
  }

  // Toolbar handlers
  addBtn.addEventListener("click", () => {
    const next = {
      id: "tpl-" + Date.now(),
      name: "Новый шаблон",
      tag: ensureUniqueTagInList("tag" + (draft.templates.length + 1), draft.templates),
      folder: folderListFrom(draft)[0] || "Общие",
      domains: [],
      body: "Текст шаблона",
      previewBeforeInsert: false,
    };
    draft.templates.unshift(next);
    state.selectedTemplateId = next.id;
    onDirtyChange();
    onNavBadgeUpdate();
    renderIssues();
    renderTree();
    renderEditor();
  });

  dupBtn.addEventListener("click", () => {
    const cur = selectedTemplate();
    if (!cur) return;
    const copy = {
      id: "tpl-" + Date.now(),
      name: cur.name + " (копия)",
      tag: ensureUniqueTagInList((sanitizeTag(cur.tag) || "tag") + "2", draft.templates),
      folder: cur.folder,
      domains: Array.isArray(cur.domains) ? cur.domains.slice() : [],
      body: cur.body,
      previewBeforeInsert: cur.previewBeforeInsert === true,
    };
    draft.templates.unshift(copy);
    state.selectedTemplateId = copy.id;
    onDirtyChange();
    onNavBadgeUpdate();
    renderIssues();
    renderTree();
    renderEditor();
  });

  delBtn.addEventListener("click", () => {
    const cur = selectedTemplate();
    if (!cur) return;
    const idx = draft.templates.indexOf(cur);
    draft.templates = draft.templates.filter((t) => t.id !== cur.id);
    state.selectedTemplateId = draft.templates[0] ? draft.templates[0].id : "";
    onDirtyChange();
    onNavBadgeUpdate();
    renderIssues();
    renderTree();
    renderEditor();
    notify(`Шаблон удалён: ${cur.name}`, "ok", {
      label: "Отменить",
      fn: () => {
        draft.templates.splice(Math.min(idx, draft.templates.length), 0, cur);
        state.selectedTemplateId = cur.id;
        onDirtyChange();
        onNavBadgeUpdate();
        renderIssues();
        renderTree();
        renderEditor();
      },
    });
  });

  newFolderBtn.addEventListener("click", () => {
    const name = window.prompt("Название новой папки:");
    if (!name || !name.trim()) return;
    const clean = name.trim();
    if (!draft.folders.includes(clean)) {
      draft.folders.push(clean);
      onDirtyChange();
      renderTree();
      renderEditor();
    }
  });

  fixTagsBtn.addEventListener("click", () => {
    let fixed = 0;
    let renamed = 0;
    const taken = new Set();
    draft.templates.forEach((tpl) => {
      const clean = sanitizeTag(tpl.tag);
      if (clean !== tpl.tag) {
        tpl.tag = clean;
        fixed += 1;
      }
      if (!clean) return;
      if (taken.has(clean)) {
        let i = 2;
        while (taken.has(clean + i)) i += 1;
        tpl.tag = clean + i;
        taken.add(clean + i);
        renamed += 1;
      } else {
        taken.add(clean);
      }
    });
    onDirtyChange();
    renderIssues();
    renderTree();
    renderEditor();
    notify(`Почищено тегов: ${fixed}, разведено дублей: ${renamed}`, "ok");
  });

  renderIssues();
  renderBulkBar();
  renderTree();
  renderEditor();
}
