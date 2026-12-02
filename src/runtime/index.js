import { getTemplatesByTag } from "../core/config.js";
import { sanitizeTag } from "../core/profiles.js";
import { renderText, shouldPreviewBeforeInsert } from "../core/tokens.js";
import { debugLog, escapeRegex, hotkeyMatches } from "../core/utils.js";
import {
  caretPosition,
  deleteBackward,
  isField,
  resolveEventField,
  textBeforeCaret,
  typeText,
} from "../dom/fields.js";
import {
  closeMenu,
  commitMenuSelection,
  getMenuElements,
  getMenuState,
  initMenu,
  openFolderMenu,
  openTagMenu,
  renderMenuActiveOnly,
} from "./menu.js";
import { closePreview, getPreviewElements, isPreviewOpen, openInsertPreview } from "./preview.js";

export function startRuntime(getConfig, openSettingsFn) {
  function applyTemplate(field, template, removeCount, readyText) {
    const cfg = getConfig();
    field.focus();
    deleteBackward(field, removeCount || 0);
    const message = typeof readyText === "string" ? readyText : renderText(template.body, cfg, null);
    typeText(field, message, cfg.typingDelay);
  }

  function startTemplateInsert(field, template, removeCount) {
    const cfg = getConfig();
    if (shouldPreviewBeforeInsert(template, cfg)) {
      openInsertPreview(field, template, removeCount, getConfig, (text) => {
        applyTemplate(field, template, removeCount, text);
      });
      return;
    }
    applyTemplate(field, template, removeCount);
  }

  initMenu(getConfig, (field, template, start, removeFlag) => {
    let removeCount = 0;
    if (removeFlag === -1 && start >= 0) {
      removeCount = Math.max(0, caretPosition(field) - start);
    }
    startTemplateInsert(field, template, removeCount);
  });

  function tryTagExpand(field) {
    const cfg = getConfig();
    const before = textBeforeCaret(field);
    const pattern = new RegExp("(?:^|\\s)(" + escapeRegex(cfg.triggerPrefix || "/") + "([a-zA-Zа-яА-Я0-9_-]+))$");
    const match = before.match(pattern);
    if (!match) return false;
    const tag = sanitizeTag(match[2]);
    if (!tag) return false;
    const candidates = getTemplatesByTag(tag, cfg, true, window.location.hostname || "");
    if (candidates.length === 0) return false;
    if (candidates.length > 1) {
      openTagMenu(field, tag, caretPosition(field) - match[1].length);
      return true;
    }
    startTemplateInsert(field, candidates[0], match[1].length);
    return true;
  }

  function handleInput(event) {
    const field = resolveEventField(event);
    if (!field) return;
    const cfg = getConfig();
    const before = textBeforeCaret(field);

    const doubleMatch = before.match(/(?:^|\s)\/\/(?!\/)([a-zA-Zа-яА-Я0-9_-]*)$/);
    if (doubleMatch) {
      const fullLen = doubleMatch[0].length;
      const charBefore = before.charAt(before.length - fullLen - 1);
      if (charBefore !== ":") {
        const prefixSpaces = /^\s/.test(doubleMatch[0]) ? 1 : 0;
        openFolderMenu(field, doubleMatch[1], caretPosition(field) - fullLen + prefixSpaces, "");
        return;
      }
    }

    const prefix = cfg.triggerPrefix || "/";
    const prefixRe = escapeRegex(prefix);
    const singleRe = new RegExp("(?:^|\\s)(" + prefixRe + "([a-zA-Zа-яА-Я0-9_-]*))$");
    const singleMatch = before.match(singleRe);
    if (singleMatch && singleMatch[2] && singleMatch[2].length >= 1) {
      if (!(prefix === "/" && singleMatch[1].indexOf("//") === 0)) {
        openTagMenu(field, singleMatch[2], caretPosition(field) - singleMatch[1].length);
        return;
      }
    }

    closeMenu();
  }

  function handleKeydown(event) {
    const menu = getMenuState();
    if (menu.open) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        menu.index = menu.items.length ? (menu.index + 1) % menu.items.length : 0;
        renderMenuActiveOnly();
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        menu.index = menu.items.length ? (menu.index - 1 + menu.items.length) % menu.items.length : 0;
        renderMenuActiveOnly();
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        commitMenuSelection();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }
    }

    if (isPreviewOpen() && event.key === "Escape") {
      closePreview();
      return;
    }

    const field = resolveEventField(event);
    if (!field) return;

    if (event.key === " " || event.key === "Tab" || event.key === "Enter") {
      if (tryTagExpand(field)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
  }

  function handleGlobalHotkeys(event) {
    try {
      const cfg = getConfig();
      if (hotkeyMatches(cfg.hotkeyMenu, event)) {
        let field = resolveEventField(event);
        if (!field && document.activeElement && isField(document.activeElement)) {
          field = document.activeElement;
        }
        if (field) {
          event.preventDefault();
          event.stopPropagation();
          openFolderMenu(field, "", caretPosition(field), "");
        }
      } else if (hotkeyMatches(cfg.hotkeySettings, event)) {
        event.preventDefault();
        event.stopPropagation();
        openSettingsFn();
      }
    } catch (error) {
      debugLog("handleGlobalHotkeys: failed", error);
    }
  }

  function handleOutsideClick(event) {
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];
    const menuEls = getMenuElements();
    if (getMenuState().open && menuEls.el && menuEls.host && !path.includes(menuEls.el) && !path.includes(menuEls.host)) {
      closeMenu();
    }
    const prevEls = getPreviewElements();
    if (isPreviewOpen() && prevEls.el && prevEls.host && !path.includes(prevEls.el) && !path.includes(prevEls.host)) {
      closePreview();
    }
  }

  document.addEventListener("input", handleInput, true);
  document.addEventListener("keydown", handleKeydown, true);
  document.addEventListener("keydown", handleGlobalHotkeys, true);
  document.addEventListener("mousedown", handleOutsideClick, true);
  window.addEventListener("scroll", () => {
    closeMenu();
    closePreview();
  }, true);
  window.addEventListener("resize", () => {
    closeMenu();
    closePreview();
  }, true);
}
