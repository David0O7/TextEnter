import { getCaretRect } from "../dom/fields.js";
import {
  collectChoiceOptions,
  collectGroupCandidates,
  getFieldOwnerCategory,
  isAddressableField,
  parseChoiceToken,
  parseProfileTagToken,
  profileDisplayName,
} from "../core/profiles.js";
import {
  collectDateBases,
  collectTimeBases,
  currentTimeValue,
  dateBaseKey,
  dateBaseTitle,
  findCustomVariable,
  getEditableVariables,
  parseIndexedDateToken,
  parseIndexedTimeToken,
  parseLabeledCustomToken,
  parseLabeledTodayToken,
  parseTextToken,
  randomizeTemplateText,
  resolveTokens,
  timeBaseKey,
  timeBaseTitle,
  todayIso,
} from "../core/tokens.js";

let previewHost = null;
let previewEl = null;
let previewState = null;

export function isPreviewOpen() {
  return Boolean(previewState);
}

export function getPreviewElements() {
  return { host: previewHost, el: previewEl };
}

function ensurePreview() {
  if (previewHost && document.documentElement.contains(previewHost)) {
    return;
  }

  previewHost = document.createElement("div");
  previewHost.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;";

  const shadow = previewHost.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = [
    "* { box-sizing: border-box; font-family: Inter, 'Segoe UI', system-ui, -apple-system, sans-serif; }",
    ".pop { position: fixed; width: min(560px, calc(100vw - 16px)); border: 1px solid rgba(148,163,184,0.2); border-radius: 14px; background: #0f131b; color: #e2e8f0; box-shadow: 0 24px 60px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.04); overflow: hidden; }",
    ".head { padding: 12px 16px; border-bottom: 1px solid rgba(148,163,184,0.12); display: flex; align-items: center; justify-content: space-between; gap: 10px; background: #141a26; }",
    ".head-title { font-size: 13px; font-weight: 600; color: #f8fafc; }",
    ".head-sub { font-size: 11px; color: #94a3b8; }",
    ".body { padding: 14px 16px; display: grid; gap: 12px; max-height: 58vh; overflow: auto; }",
    ".line { display: grid; gap: 6px; }",
    ".line label { font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; }",
    ".field { width: 100%; border: 1px solid rgba(148,163,184,0.2); border-radius: 8px; padding: 8px 10px; background: #0a0e16; color: #f1f5f9; font-size: 13px; outline: none; }",
    ".field:focus { border-color: #6366f1; box-shadow: 0 0 0 2px rgba(99,102,241,0.25); }",
    ".preview { white-space: pre-wrap; background: #090d14; border: 1px solid rgba(148,163,184,0.16); border-radius: 10px; padding: 12px; font-size: 13px; line-height: 1.6; color: #e2e8f0; }",
    ".inline-wrap { display: inline-flex; align-items: center; gap: 4px; vertical-align: baseline; background: rgba(99,102,241,0.12); border: 1px solid rgba(99,102,241,0.45); border-radius: 6px; padding: 2px 6px; margin: 1px 2px; }",
    ".inline-wrap.warn { background: rgba(245,158,11,0.12); border-color: rgba(245,158,11,0.5); }",
    ".inline-wrap.err { background: rgba(239,68,68,0.15); border-color: rgba(239,68,68,0.7); }",
    ".inline-input { background: transparent; border: 0; color: #f8fafc; font-size: 12px; outline: none; min-width: 72px; font-family: inherit; }",
    ".inline-select { background: #141a26; border: 0; color: #f8fafc; font-size: 12px; outline: none; border-radius: 4px; padding: 1px 4px; }",
    ".derived-chip { display: inline-block; background: rgba(56,189,248,0.12); border: 1px solid rgba(56,189,248,0.35); color: #bae6fd; border-radius: 6px; padding: 1px 6px; font-size: 12px; margin: 1px 2px; }",
    ".actions { padding: 12px 16px; border-top: 1px solid rgba(148,163,184,0.12); display: flex; justify-content: flex-end; gap: 8px; background: #141a26; }",
    ".btn { border: 1px solid rgba(148,163,184,0.2); background: #1e293b; color: #e2e8f0; border-radius: 8px; padding: 7px 14px; font-size: 12px; font-weight: 500; cursor: pointer; }",
    ".btn:hover { border-color: #6366f1; }",
    ".btn.primary { background: #6366f1; border-color: #6366f1; color: #fff; }",
    ".btn.primary:hover { background: #4f46e5; }",
    ".err-msg { font-size: 12px; color: #fca5a5; }",
  ].join("\n");

  previewEl = document.createElement("div");
  previewEl.className = "pop";
  shadow.appendChild(style);
  shadow.appendChild(previewEl);
  document.documentElement.appendChild(previewHost);
}

export function closePreview() {
  previewState = null;
  if (previewHost && previewHost.parentNode) {
    previewHost.parentNode.removeChild(previewHost);
  }
  previewHost = null;
  previewEl = null;
}

function positionPreview(field) {
  if (!previewEl || !field) return;
  const rect = getCaretRect(field) || field.getBoundingClientRect();
  const estimatedHeight = 360;
  const hasSpaceBelow = window.innerHeight - rect.bottom > estimatedHeight;
  const top = hasSpaceBelow ? rect.bottom + 8 : Math.max(8, rect.top - estimatedHeight - 8);
  previewEl.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 568)) + "px";
  previewEl.style.top = top + "px";
}

export function openInsertPreview(field, template, removeCount, getConfig, onCommit) {
  ensurePreview();
  const config = getConfig();
  const editable = getEditableVariables(template, config);
  const values = {};
  const touched = {};
  let errorNames = [];
  const sourceText = randomizeTemplateText(template.body);
  const editableMap = {};
  const wrappersMap = {};
  let finalValueNode = null;
  let errorLabelNode = null;
  let interactivePreviewNode = null;

  const baseDateByKey = {};
  const baseTimeByKey = {};
  collectDateBases(template).forEach((base) => {
    baseDateByKey[base.key] = todayIso();
  });
  collectTimeBases(template).forEach((base) => {
    baseTimeByKey[base.key] = currentTimeValue();
  });

  const derivedChips = [];
  const customInputsByName = {};
  const choiceSelectsByKey = {};
  const choiceGroupSels = {};
  let previewProfileId = config.activeProfileId;

  editable.forEach((item) => {
    if (item.type === "base_date" || item.type === "base_time") {
      touched[item.name] = true;
      return;
    }
    if (item.token) editableMap[item.token] = item;
    if (item.type === "choice_token") {
      if (item.group) {
        touched[item.name] = true;
        return;
      }
      values[item.name] = item.value || "";
      touched[item.name] = true;
      return;
    }
    if (values[item.name] === undefined) {
      values[item.name] = "";
      touched[item.name] = false;
    }
  });

  editable.forEach((item) => {
    if (item.type === "choice_token" && item.group && !(item.group in choiceGroupSels)) {
      const cands = collectGroupCandidates(config);
      choiceGroupSels[item.group] = cands.length ? cands[0].key : null;
    }
  });

  function buildOverrides() {
    const ov = { __dateBases: { ...baseDateByKey }, __timeBases: { ...baseTimeByKey }, __groupSels: {} };
    Object.keys(choiceGroupSels).forEach((g) => {
      if (choiceGroupSels[g]) ov.__groupSels[g] = choiceGroupSels[g];
    });
    if (baseDateByKey["index:1"]) ov.__date_base_iso = baseDateByKey["index:1"];
    if (baseTimeByKey["index:1"]) ov.__time_base = baseTimeByKey["index:1"];
    Object.keys(values).forEach((k) => {
      ov[k] = values[k];
    });
    const profList = Array.isArray(config.profiles) ? config.profiles : [];
    const found = profList.find((p) => p.id === previewProfileId);
    if (found) ov.__profile = found;
    return ov;
  }

  function readyText() {
    return resolveTokens(sourceText, config, buildOverrides());
  }

  function refreshFinalPreview() {
    if (finalValueNode) {
      finalValueNode.textContent = readyText();
    }
  }

  function updateDerivedChips(kind, baseKey) {
    try {
      const ov = buildOverrides();
      derivedChips.forEach((chip) => {
        if (chip.kind === kind && chip.baseKey === baseKey && chip.node && chip.node.parentNode) {
          chip.node.textContent = resolveTokens(chip.tokenFull, config, ov);
        }
      });
    } catch {
      /* ignore */
    }
  }

  function paintErrors() {
    Object.keys(wrappersMap).forEach((key) => {
      wrappersMap[key].forEach((node) => {
        node.classList.toggle("err", errorNames.includes(key));
        node.classList.toggle("warn", !errorNames.includes(key));
      });
    });
    if (errorLabelNode) {
      errorLabelNode.textContent = errorNames.length ? "Заполните выделенные поля перед вставкой." : "";
    }
  }

  function inlineDateWrapper(parsed, baseKey, tokenFull) {
    const wrap = document.createElement("span");
    wrap.className = "inline-wrap";
    wrap.title = dateBaseTitle(parsed);

    const input = document.createElement("input");
    input.type = "date";
    input.className = "inline-input";
    input.value = baseDateByKey[baseKey] || todayIso();
    input.addEventListener("input", () => {
      baseDateByKey[baseKey] = input.value || todayIso();
      updateDerivedChips("date", baseKey);
      refreshFinalPreview();
    });
    wrap.appendChild(input);

    if (parsed.shift !== 0) {
      const badge = document.createElement("span");
      badge.className = "derived-chip";
      badge.textContent = resolveTokens(tokenFull, config, buildOverrides());
      derivedChips.push({ kind: "date", baseKey, tokenFull, node: badge });
      wrap.appendChild(badge);
    }
    return wrap;
  }

  function inlineTimeWrapper(parsed, baseKey, tokenFull) {
    const wrap = document.createElement("span");
    wrap.className = "inline-wrap";
    wrap.title = timeBaseTitle(parsed);

    const input = document.createElement("input");
    input.type = "time";
    input.className = "inline-input";
    input.value = baseTimeByKey[baseKey] || currentTimeValue();
    input.addEventListener("input", () => {
      baseTimeByKey[baseKey] = input.value || currentTimeValue();
      updateDerivedChips("time", baseKey);
      refreshFinalPreview();
    });
    wrap.appendChild(input);

    if (parsed.shift !== 0) {
      const badge = document.createElement("span");
      badge.className = "derived-chip";
      badge.textContent = resolveTokens(tokenFull, config, buildOverrides());
      derivedChips.push({ kind: "time", baseKey, tokenFull, node: badge });
      wrap.appendChild(badge);
    }
    return wrap;
  }

  function inlineGroupSelect(group, tokenFull) {
    const wrap = document.createElement("span");
    wrap.className = "inline-wrap";
    const select = document.createElement("select");
    select.className = "inline-select";
    const cands = collectGroupCandidates(config);
    cands.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.key;
      opt.textContent = c.label;
      if (choiceGroupSels[group] === c.key) opt.selected = true;
      select.appendChild(opt);
    });
    select.addEventListener("change", () => {
      choiceGroupSels[group] = select.value;
      renderInteractivePreview(interactivePreviewNode);
      refreshFinalPreview();
    });
    wrap.appendChild(select);
    const valBadge = document.createElement("span");
    valBadge.className = "derived-chip";
    valBadge.textContent = resolveTokens(tokenFull, config, buildOverrides()) || "—";
    wrap.appendChild(valBadge);
    return wrap;
  }

  function renderInteractivePreview(container) {
    if (!container) return;
    container.innerHTML = "";
    derivedChips.length = 0;
    Object.keys(wrappersMap).forEach((k) => delete wrappersMap[k]);
    Object.keys(customInputsByName).forEach((k) => delete customInputsByName[k]);
    Object.keys(choiceSelectsByKey).forEach((k) => delete choiceSelectsByKey[k]);

    const seenDateBase = new Set();
    const seenTimeBase = new Set();
    const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(sourceText))) {
      if (match.index > lastIndex) {
        container.appendChild(document.createTextNode(sourceText.slice(lastIndex, match.index)));
      }
      const token = String(match[1] || "").trim();
      const full = match[0];

      const dParsed = parseIndexedDateToken(token);
      if (dParsed) {
        const bk = dateBaseKey(dParsed);
        if (!seenDateBase.has(bk)) {
          seenDateBase.add(bk);
          container.appendChild(inlineDateWrapper(dParsed, bk, full));
        } else {
          const chip = document.createElement("span");
          chip.className = "derived-chip";
          chip.textContent = resolveTokens(full, config, buildOverrides());
          derivedChips.push({ kind: "date", baseKey: bk, tokenFull: full, node: chip });
          container.appendChild(chip);
        }
        lastIndex = regex.lastIndex;
        continue;
      }

      const tParsed = parseIndexedTimeToken(token);
      if (tParsed) {
        const bk = timeBaseKey(tParsed);
        if (!seenTimeBase.has(bk)) {
          seenTimeBase.add(bk);
          container.appendChild(inlineTimeWrapper(tParsed, bk, full));
        } else {
          const chip = document.createElement("span");
          chip.className = "derived-chip";
          chip.textContent = resolveTokens(full, config, buildOverrides());
          derivedChips.push({ kind: "time", baseKey: bk, tokenFull: full, node: chip });
          container.appendChild(chip);
        }
        lastIndex = regex.lastIndex;
        continue;
      }

      const choiceTok = parseChoiceToken(token);
      if (choiceTok) {
        if (choiceTok.group) {
          container.appendChild(inlineGroupSelect(choiceTok.group, full));
        } else {
          const opts = collectChoiceOptions(choiceTok.field, config);
          const wrap = document.createElement("span");
          wrap.className = "inline-wrap";
          const sel = document.createElement("select");
          sel.className = "inline-select";
          opts.forEach((o) => {
            const opt = document.createElement("option");
            opt.value = o;
            opt.textContent = o;
            if (values[token] === o) opt.selected = true;
            sel.appendChild(opt);
          });
          sel.addEventListener("change", () => {
            values[token] = sel.value;
            (choiceSelectsByKey[token] || []).forEach((other) => {
              if (other !== sel) other.value = sel.value;
            });
            refreshFinalPreview();
          });
          if (!choiceSelectsByKey[token]) choiceSelectsByKey[token] = [];
          choiceSelectsByKey[token].push(sel);
          wrap.appendChild(sel);
          container.appendChild(wrap);
        }
        lastIndex = regex.lastIndex;
        continue;
      }

      const item = editableMap[token];
      if (item && item.type === "text_token") {
        const wrap = document.createElement("span");
        wrap.className = "inline-wrap warn";
        const input = document.createElement("input");
        input.type = "text";
        input.className = "inline-input";
        input.placeholder = item.label || item.name;
        input.value = values[item.name] || "";
        input.addEventListener("input", () => {
          values[item.name] = input.value;
          touched[item.name] = Boolean(input.value.trim());
          errorNames = errorNames.filter((n) => n !== item.name);
          (customInputsByName[item.name] || []).forEach((other) => {
            if (other !== input) other.value = input.value;
          });
          paintErrors();
          refreshFinalPreview();
        });
        if (!wrappersMap[item.name]) wrappersMap[item.name] = [];
        wrappersMap[item.name].push(wrap);
        if (!customInputsByName[item.name]) customInputsByName[item.name] = [];
        customInputsByName[item.name].push(input);
        wrap.appendChild(input);
        container.appendChild(wrap);
        lastIndex = regex.lastIndex;
        continue;
      }

      const resolved = resolveTokens(full, config, buildOverrides());
      container.appendChild(document.createTextNode(resolved));
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < sourceText.length) {
      container.appendChild(document.createTextNode(sourceText.slice(lastIndex)));
    }
    paintErrors();
  }

  function commitInsert() {
    const missing = editable
      .filter((item) => item.type === "text_token" && !touched[item.name] && !String(values[item.name] || "").trim())
      .map((item) => item.name);
    if (missing.length > 0) {
      errorNames = Array.from(new Set(missing));
      paintErrors();
      return;
    }
    const text = readyText();
    closePreview();
    onCommit(text);
  }

  function render() {
    previewEl.innerHTML = "";
    const head = document.createElement("div");
    head.className = "head";
    const titleWrap = document.createElement("div");
    const t = document.createElement("div");
    t.className = "head-title";
    t.textContent = template.name || "Предпросмотр шаблона";
    const sub = document.createElement("div");
    sub.className = "head-sub";
    sub.textContent = template.tag ? "/" + template.tag : template.folder || "Общие";
    titleWrap.appendChild(t);
    titleWrap.appendChild(sub);
    head.appendChild(titleWrap);
    previewEl.appendChild(head);

    const body = document.createElement("div");
    body.className = "body";

    if (Array.isArray(config.profiles) && config.profiles.length > 1) {
      const profRow = document.createElement("div");
      profRow.className = "line";
      const lbl = document.createElement("label");
      lbl.textContent = "Профиль для подстановки";
      const sel = document.createElement("select");
      sel.className = "field";
      config.profiles.forEach((p) => {
        const opt = document.createElement("option");
        opt.value = p.id;
        opt.textContent = profileDisplayName(p) + (p.tag ? " (" + p.tag + ")" : "");
        if (p.id === previewProfileId) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", () => {
        previewProfileId = sel.value;
        renderInteractivePreview(interactivePreviewNode);
        refreshFinalPreview();
      });
      profRow.appendChild(lbl);
      profRow.appendChild(sel);
      body.appendChild(profRow);
    }

    const intLine = document.createElement("div");
    intLine.className = "line";
    const intLbl = document.createElement("label");
    intLbl.textContent = "Заполните параметры прямо в тексте";
    interactivePreviewNode = document.createElement("div");
    interactivePreviewNode.className = "preview";
    intLine.appendChild(intLbl);
    intLine.appendChild(interactivePreviewNode);
    body.appendChild(intLine);

    const finLine = document.createElement("div");
    finLine.className = "line";
    const finLbl = document.createElement("label");
    finLbl.textContent = "Итоговый текст";
    finalValueNode = document.createElement("div");
    finalValueNode.className = "preview";
    finLine.appendChild(finLbl);
    finLine.appendChild(finalValueNode);
    body.appendChild(finLine);

    errorLabelNode = document.createElement("div");
    errorLabelNode.className = "err-msg";
    body.appendChild(errorLabelNode);

    previewEl.appendChild(body);

    const actions = document.createElement("div");
    actions.className = "actions";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn";
    cancelBtn.textContent = "Отмена (Esc)";
    cancelBtn.addEventListener("click", closePreview);

    const insertBtn = document.createElement("button");
    insertBtn.type = "button";
    insertBtn.className = "btn primary";
    insertBtn.textContent = "Вставить";
    insertBtn.addEventListener("click", commitInsert);

    actions.appendChild(cancelBtn);
    actions.appendChild(insertBtn);
    previewEl.appendChild(actions);

    renderInteractivePreview(interactivePreviewNode);
    refreshFinalPreview();
    positionPreview(field);

    const firstInput = previewEl.querySelector(".inline-input, .inline-select");
    if (firstInput) {
      firstInput.focus();
    }
  }

  previewState = { field, template, removeCount, commitInsert };
  render();
}
