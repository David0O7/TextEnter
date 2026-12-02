export function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function pad(value) {
  return value < 10 ? "0" + value : String(value);
}

export function debugLog(...args) {
  try {
    if (typeof window !== "undefined" && window.localStorage && window.localStorage.getItem("textenter_debug") === "1") {
      console.log("[TextEnter]", ...args);
    }
  } catch {
    /* ignore */
  }
}

export function base64UrlEncode(text) {
  const bytes = new TextEncoder().encode(String(text || ""));
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlDecode(data) {
  let s = String(data || "").replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) {
    s += "=";
  }
  const binary = atob(s);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function copyTextToClipboard(text, fallbackPromptTitle) {
  try {
    if (typeof GM_setClipboard === "function") {
      GM_setClipboard(text, "text");
      return true;
    }
  } catch (error) {
    debugLog("copyTextToClipboard: GM_setClipboard failed", error);
  }
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
      return true;
    }
  } catch (error) {
    debugLog("copyTextToClipboard: navigator.clipboard failed", error);
  }
  if (typeof window !== "undefined" && typeof window.prompt === "function") {
    window.prompt(fallbackPromptTitle || "Скопируйте текст:", text);
  }
  return false;
}

export function downloadJsonFile(filename, text) {
  try {
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
      URL.revokeObjectURL(url);
    }, 500);
    return true;
  } catch (error) {
    debugLog("downloadJsonFile: failed", error);
    return false;
  }
}

export function hotkeyParts(spec) {
  const parts = { ctrl: false, shift: false, alt: false, key: "" };
  String(spec || "")
    .toLowerCase()
    .split("+")
    .forEach((p) => {
      const token = String(p || "").trim();
      if (token === "ctrl" || token === "control" || token === "cmd") {
        parts.ctrl = true;
      } else if (token === "shift") {
        parts.shift = true;
      } else if (token === "alt") {
        parts.alt = true;
      } else if (token) {
        parts.key = token;
      }
    });
  return parts;
}

export function hotkeyMatches(spec, event) {
  const parts = hotkeyParts(spec);
  if (!parts.key) {
    return false;
  }
  const mod = event.ctrlKey || event.metaKey;
  if (parts.ctrl !== mod || parts.shift !== event.shiftKey || parts.alt !== event.altKey) {
    return false;
  }
  const key = String(event.key || "").toLowerCase();
  const codeMatch = /^Key([A-Z])$/.exec(String(event.code || ""));
  const codeKey = codeMatch ? codeMatch[1].toLowerCase() : "";
  return key === parts.key || codeKey === parts.key;
}

export function hotkeyLabel(spec) {
  const parts = hotkeyParts(spec);
  if (!parts.key) {
    return "";
  }
  const out = [];
  if (parts.ctrl) out.push("Ctrl");
  if (parts.alt) out.push("Alt");
  if (parts.shift) out.push("Shift");
  out.push(parts.key.toUpperCase());
  return out.join("+");
}
