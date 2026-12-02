import {
  findDuplicateTagKeys,
  folderDisplayName,
  hostMatchesTemplate,
  tagKey,
} from "../core/config.js";
import { getCaretRect } from "../dom/fields.js";

const menu = {
  open: false,
  items: [],
  index: 0,
  start: -1,
  field: null,
  mode: "none",
  folder: "",
  query: "",
};

let menuHost = null;
let menuEl = null;
let menuSearchEl = null;
let getConfigFn = null;
let onSelectTemplateFn = null;

export function initMenu(getConfig, onSelectTemplate) {
  getConfigFn = getConfig;
  onSelectTemplateFn = onSelectTemplate;
}

export function getMenuState() {
  return menu;
}

export function getMenuElements() {
  return { host: menuHost, el: menuEl };
}

function ensureMenu() {
  if (menuHost && document.documentElement.contains(menuHost)) {
    return;
  }

  menuHost = document.createElement("div");
  menuHost.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;";

  const shadow = menuHost.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = [
    "* { box-sizing: border-box; font-family: Inter, 'Segoe UI', system-ui, -apple-system, sans-serif; }",
    ".box { position: fixed; min-width: 310px; max-width: 440px; max-height: 340px; display: none; grid-template-rows: auto 1fr auto; border-radius: 12px; border: 1px solid rgba(148,163,184,0.2); background: #0f131b; color: #e2e8f0; box-shadow: 0 20px 50px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.04); overflow: hidden; }",
    ".box.open { display: grid; }",
    ".head { padding: 8px 10px; border-bottom: 1px solid rgba(148,163,184,0.12); background: #141a26; display: flex; align-items: center; gap: 6px; }",
    ".search { width: 100%; border: 1px solid rgba(148,163,184,0.2); border-radius: 8px; background: #0a0e16; color: #f1f5f9; padding: 6px 10px; font-size: 12px; outline: none; }",
    ".search:focus { border-color: #6366f1; }",
    ".list { max-height: 236px; overflow: auto; padding: 4px; }",
    ".row { display: block; width: 100%; border: 0; background: transparent; color: #e2e8f0; text-align: left; cursor: pointer; padding: 7px 10px; border-radius: 8px; }",
    ".row:hover, .row.active { background: #1e293b; }",
    ".tag { color: #818cf8; font-family: ui-monospace, Menlo, Consolas, monospace; font-weight: 600; }",
    ".state { float: right; color: #94a3b8; font-size: 11px; }",
    ".meta { display: block; margin-top: 2px; color: #94a3b8; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }",
    ".empty { padding: 14px; color: #94a3b8; font-size: 12px; text-align: center; }",
    ".foot { padding: 6px 10px; border-top: 1px solid rgba(148,163,184,0.12); background: #141a26; display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: #64748b; }",
  ].join("\n");

  menuEl = document.createElement("div");
  menuEl.className = "box";
  shadow.appendChild(style);
  shadow.appendChild(menuEl);
  document.documentElement.appendChild(menuHost);
}

function getMenuItems(query) {
  const cfg = getConfigFn();
  const host = window.location.hostname || "";
  const q = String(query || "").trim().toLowerCase();
  const dupes = findDuplicateTagKeys(cfg);
  const filtered = cfg.templates.filter((template) => {
    if (!hostMatchesTemplate(template, cfg, host)) return false;
    if (!q) return true;
    return (
      String(template.tag || "").toLowerCase().includes(q) ||
      String(template.name || "").toLowerCase().includes(q) ||
      String(template.folder || "").toLowerCase().includes(q) ||
      String(template.body || "").toLowerCase().includes(q)
    );
  });

  filtered.sort((a, b) => {
    const aTag = tagKey(a.tag);
    const bTag = tagKey(b.tag);
    const aExact = aTag === q ? 0 : 1;
    const bExact = bTag === q ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    const aStarts = aTag.indexOf(q) === 0 ? 0 : 1;
    const bStarts = bTag.indexOf(q) === 0 ? 0 : 1;
    if (q && aStarts !== bStarts) return aStarts - bStarts;
    const aNarrow = a.domains && a.domains.length ? 0 : 1;
    const bNarrow = b.domains && b.domains.length ? 0 : 1;
    if (aNarrow !== bNarrow) return aNarrow - bNarrow;
    if (aTag !== bTag) return aTag < bTag ? -1 : 1;
    return String(a.name) < String(b.name) ? -1 : 1;
  });

  return filtered.map((template) => {
    const key = tagKey(template.tag);
    return {
      kind: "template",
      template,
      isDuplicate: Boolean(key && dupes[key] > 1),
      dupeCount: key && dupes[key] > 1 ? dupes[key] : 0,
    };
  });
}

function getFolderRootItems(query) {
  const cfg = getConfigFn();
  const host = window.location.hostname || "";
  const q = String(query || "").trim().toLowerCase();
  const set = new Set();
  cfg.templates.forEach((template) => {
    if (!hostMatchesTemplate(template, cfg, host)) return;
    const folder = template.folder || "Общие";
    if (q && !folder.toLowerCase().includes(q)) return;
    set.add(folder);
  });
  return Array.from(set)
    .sort()
    .map((folder) => ({ kind: "folder", folder }));
}

function getFolderTemplates(folder, query) {
  const cfg = getConfigFn();
  const host = window.location.hostname || "";
  const q = String(query || "").trim().toLowerCase();
  const list = cfg.templates.filter((template) => {
    if (!hostMatchesTemplate(template, cfg, host)) return false;
    if ((template.folder || "Общие") !== folder) return false;
    if (!q) return true;
    return (
      String(template.tag || "").toLowerCase().includes(q) ||
      String(template.name || "").toLowerCase().includes(q) ||
      String(template.body || "").toLowerCase().includes(q)
    );
  });
  const items = [{ kind: "back" }];
  list.forEach((template) => items.push({ kind: "template", template }));
  return items;
}

function positionMenu(field) {
  if (!menuEl || !field) return;
  const rect = getCaretRect(field) || field.getBoundingClientRect();
  let top = rect.bottom + 8;
  if (top > window.innerHeight - 280) {
    top = Math.max(8, rect.top - 290);
  }
  menuEl.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 340)) + "px";
  menuEl.style.top = top + "px";
}

function renderMenu() {
  const cfg = getConfigFn();
  let searchHadFocus = false;
  let searchSelStart = -1;
  let searchSelEnd = -1;
  try {
    if (menuSearchEl && menuHost && menuHost.shadowRoot) {
      searchHadFocus = menuHost.shadowRoot.activeElement === menuSearchEl;
      if (searchHadFocus) {
        searchSelStart = menuSearchEl.selectionStart;
        searchSelEnd = menuSearchEl.selectionEnd;
      }
    }
  } catch {
    /* ignore */
  }

  menuEl.innerHTML = "";
  const head = document.createElement("div");
  head.className = "head";
  menuSearchEl = document.createElement("input");
  menuSearchEl.type = "text";
  menuSearchEl.className = "search";
  menuSearchEl.placeholder = menu.mode === "folder-root" ? "Поиск папки..." : "Поиск шаблона...";
  menuSearchEl.value = menu.query || "";
  menuSearchEl.addEventListener("input", () => {
    menu.query = menuSearchEl.value;
    menu.index = 0;
    if (menu.mode === "tag") menu.items = getMenuItems(menu.query);
    else if (menu.mode === "folder-root") menu.items = getFolderRootItems(menu.query);
    else if (menu.mode === "folder-items") menu.items = getFolderTemplates(menu.folder, menu.query);
    renderMenu();
  });
  menuSearchEl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      menu.index = menu.items.length ? (menu.index + 1) % menu.items.length : 0;
      renderMenuActiveOnly();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      menu.index = menu.items.length ? (menu.index - 1 + menu.items.length) % menu.items.length : 0;
      renderMenuActiveOnly();
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      commitMenuSelection();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
    }
  });
  head.appendChild(menuSearchEl);
  menuEl.appendChild(head);

  const list = document.createElement("div");
  list.className = "list";
  if (!menu.items.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "Ничего не найдено";
    list.appendChild(empty);
  } else {
    menu.items.forEach((entry, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = idx === menu.index ? "row active" : "row";
      if (entry.kind === "back") {
        btn.textContent = "← Назад к папкам";
      } else if (entry.kind === "folder") {
        btn.textContent = "📁 " + folderDisplayName(entry.folder, cfg);
      } else {
        const tpl = entry.template;
        const prefix = cfg.triggerPrefix || "/";
        const tagSpan = document.createElement("span");
        tagSpan.className = "tag";
        tagSpan.textContent = tpl.tag ? prefix + tpl.tag + " " : "";
        const nameSpan = document.createElement("span");
        nameSpan.textContent = tpl.name || "Без названия";
        btn.appendChild(tagSpan);
        btn.appendChild(nameSpan);

        if (entry.isDuplicate) {
          const st = document.createElement("span");
          st.className = "state";
          st.textContent = "дубль ×" + entry.dupeCount;
          btn.appendChild(st);
        }
        const meta = document.createElement("span");
        meta.className = "meta";
        meta.textContent = (tpl.folder || "Общие") + " — " + String(tpl.body || "").replace(/\s+/g, " ").slice(0, 60);
        btn.appendChild(meta);
      }
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
        commitMenuSelection(idx);
      });
      list.appendChild(btn);
    });
  }
  menuEl.appendChild(list);

  const foot = document.createElement("div");
  foot.className = "foot";
  foot.innerHTML = "<span>↑↓ выбор • Enter/Tab вставка</span><span>Esc закрыть</span>";
  menuEl.appendChild(foot);

  if (searchHadFocus && menuSearchEl) {
    menuSearchEl.focus();
    if (searchSelStart >= 0) {
      menuSearchEl.setSelectionRange(searchSelStart, searchSelEnd);
    }
  }
}

export function renderMenuActiveOnly() {
  if (!menuEl) return;
  const rows = menuEl.querySelectorAll(".row");
  for (let i = 0; i < rows.length; i += 1) {
    rows[i].classList.toggle("active", i === menu.index);
    if (i === menu.index && rows[i].scrollIntoView) {
      rows[i].scrollIntoView({ block: "nearest" });
    }
  }
}

export function openTagMenu(field, query, start) {
  ensureMenu();
  menu.open = true;
  menu.mode = "tag";
  menu.folder = "";
  menu.field = field;
  menu.start = start;
  menu.query = query || "";
  menu.items = getMenuItems(query);
  if (menu.index >= menu.items.length) menu.index = 0;
  renderMenu();
  positionMenu(field);
  menuEl.classList.add("open");
}

export function openFolderMenu(field, query, start, folder) {
  ensureMenu();
  menu.open = true;
  menu.field = field;
  menu.start = start;
  menu.query = query || "";
  if (folder) {
    menu.mode = "folder-items";
    menu.folder = folder;
    menu.items = getFolderTemplates(folder, query);
  } else {
    menu.mode = "folder-root";
    menu.folder = "";
    menu.items = getFolderRootItems(query);
  }
  if (menu.index >= menu.items.length) menu.index = 0;
  renderMenu();
  positionMenu(field);
  menuEl.classList.add("open");
}

export function closeMenu() {
  menu.open = false;
  menu.items = [];
  menu.index = 0;
  menu.start = -1;
  menu.field = null;
  menu.mode = "none";
  menu.folder = "";
  menu.query = "";
  if (menuEl) menuEl.classList.remove("open");
}

export function commitMenuSelection(explicitIndex) {
  const idx = typeof explicitIndex === "number" ? explicitIndex : menu.index;
  const entry = menu.items[idx];
  if (!entry || !menu.field) return;
  if (entry.kind === "back") {
    menu.index = 0;
    openFolderMenu(menu.field, "", menu.start, "");
    return;
  }
  if (entry.kind === "folder") {
    menu.index = 0;
    openFolderMenu(menu.field, "", menu.start, entry.folder);
    return;
  }
  const field = menu.field;
  const start = menu.start;
  let removeCount = 0;
  if (menu.mode === "tag" && start >= 0) {
    // will be calculated from caret in runtime
    removeCount = -1;
  } else if ((menu.mode === "folder-root" || menu.mode === "folder-items") && start >= 0) {
    removeCount = -1;
  }
  closeMenu();
  onSelectTemplateFn(field, entry.template, start, removeCount);
}
