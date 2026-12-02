const INPUT_SELECTOR =
  "textarea, input[type=text], input[type=search], input[type=email], input[type=url], input[type=tel], input:not([type])";

export function resolveEventField(event) {
  if (!event) return null;
  const path = typeof event.composedPath === "function" ? event.composedPath() : null;
  const target = path && path.length ? path[0] : event.target;
  if (isField(target)) {
    return target;
  }
  if (target && target.closest) {
    const editableHost = target.closest("[contenteditable]");
    if (editableHost && editableHost.isContentEditable) {
      return editableHost;
    }
  }
  return null;
}

export function isField(node) {
  if (!node || node.nodeType !== 1) {
    return false;
  }
  if (node.matches && node.matches(INPUT_SELECTOR)) {
    return !node.readOnly && !node.disabled;
  }
  return Boolean(node.isContentEditable);
}

export function isInput(node) {
  return Boolean(node && (node.tagName === "TEXTAREA" || node.tagName === "INPUT"));
}

export function readValue(field) {
  if (isInput(field)) {
    return field.value || "";
  }
  return field ? field.innerText || "" : "";
}

export function caretPosition(field) {
  if (isInput(field)) {
    return typeof field.selectionStart === "number" ? field.selectionStart : readValue(field).length;
  }
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return readValue(field).length;
  }
  const range = selection.getRangeAt(0).cloneRange();
  range.selectNodeContents(field);
  range.setEnd(selection.getRangeAt(0).endContainer, selection.getRangeAt(0).endOffset);
  return range.toString().length;
}

export function textBeforeCaret(field) {
  if (isInput(field)) {
    return readValue(field).slice(0, caretPosition(field));
  }
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    return "";
  }
  const range = selection.getRangeAt(0).cloneRange();
  range.selectNodeContents(field);
  range.setEnd(selection.getRangeAt(0).endContainer, selection.getRangeAt(0).endOffset);
  return range.toString();
}

function setNativeValue(field, value) {
  const proto = field.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
  if (descriptor && descriptor.set) {
    descriptor.set.call(field, value);
  } else {
    field.value = value;
  }
}

function dispatchInput(field, data) {
  let event;
  try {
    event = new InputEvent("input", { bubbles: true, cancelable: false, data: data || null, inputType: "insertText" });
  } catch {
    event = new Event("input", { bubbles: true });
  }
  field.dispatchEvent(event);
}

export function insertText(field, text) {
  if (!text) return;
  if (isInput(field)) {
    const start = caretPosition(field);
    const value = readValue(field);
    setNativeValue(field, value.slice(0, start) + text + value.slice(start));
    const next = start + text.length;
    field.setSelectionRange(next, next);
    dispatchInput(field, text);
    return;
  }
  field.focus();
  let ok = false;
  try {
    ok = document.execCommand("insertText", false, text);
  } catch {
    ok = false;
  }
  if (!ok) {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      range.deleteContents();
      const node = document.createTextNode(text);
      range.insertNode(node);
      range.setStartAfter(node);
      range.setEndAfter(node);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    dispatchInput(field, text);
  }
}

export function deleteBackward(field, count) {
  if (!count || count <= 0) return;
  if (isInput(field)) {
    const start = caretPosition(field);
    const value = readValue(field);
    const from = Math.max(0, start - count);
    setNativeValue(field, value.slice(0, from) + value.slice(start));
    field.setSelectionRange(from, from);
    dispatchInput(field, null);
    return;
  }
  const selection = window.getSelection();
  if (selection && typeof selection.modify === "function" && selection.rangeCount > 0) {
    try {
      for (let i = 0; i < count; i += 1) {
        selection.modify("extend", "backward", "character");
      }
      if (!selection.isCollapsed) {
        document.execCommand("delete", false, null);
        return;
      }
    } catch {
      /* fallback below */
    }
  }
  for (let i = 0; i < count; i += 1) {
    document.execCommand("delete", false, null);
  }
}

export function typeText(field, text, typingDelay, done) {
  const delay = Math.max(0, Number(typingDelay) || 0);
  if (delay === 0) {
    insertText(field, text);
    if (done) done();
    return;
  }
  let index = 0;
  function step() {
    if (index >= text.length) {
      if (done) done();
      return;
    }
    insertText(field, text.charAt(index));
    index += 1;
    window.setTimeout(step, delay);
  }
  step();
}

export function getCaretRect(field) {
  if (!field) return null;
  if (isInput(field)) {
    const rect = field.getBoundingClientRect();
    if (field.tagName === "INPUT") {
      return { left: rect.left, top: rect.top, bottom: rect.bottom, right: rect.right, height: rect.height };
    }
    try {
      const style = window.getComputedStyle(field);
      const mirror = document.createElement("div");
      const props = [
        "direction", "boxSizing", "width", "height", "overflowX", "overflowY",
        "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth",
        "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
        "fontStyle", "fontVariant", "fontWeight", "fontStretch", "fontSize",
        "fontSizeAdjust", "lineHeight", "fontFamily", "textAlign", "textTransform",
        "textIndent", "textDecoration", "letterSpacing", "wordSpacing", "tabSize",
      ];
      mirror.style.position = "fixed";
      mirror.style.visibility = "hidden";
      mirror.style.whiteSpace = "pre-wrap";
      mirror.style.wordWrap = "break-word";
      mirror.style.left = rect.left + "px";
      mirror.style.top = rect.top + "px";
      props.forEach((p) => {
        mirror.style[p] = style[p];
      });
      const pos = caretPosition(field);
      mirror.textContent = (field.value || "").slice(0, pos);
      const span = document.createElement("span");
      span.textContent = "\u200b";
      mirror.appendChild(span);
      document.body.appendChild(mirror);
      const spanRect = span.getBoundingClientRect();
      const top = Math.min(rect.bottom, Math.max(rect.top, spanRect.top - field.scrollTop));
      const left = Math.min(rect.right - 20, Math.max(rect.left, spanRect.left - field.scrollLeft));
      const lineH = parseFloat(style.lineHeight) || 20;
      document.body.removeChild(mirror);
      return { left, top, bottom: top + lineH, right: left + 2, height: lineH };
    } catch {
      return rect;
    }
  }
  try {
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0).cloneRange();
      range.collapse(true);
      const rects = range.getClientRects();
      if (rects && rects.length > 0 && (rects[0].width > 0 || rects[0].height > 0 || rects[0].top > 0)) {
        return rects[0];
      }
      const r = range.getBoundingClientRect();
      if (r && (r.top > 0 || r.left > 0)) {
        return r;
      }
    }
  } catch {
    /* fallback to field rect */
  }
  return field.getBoundingClientRect();
}
