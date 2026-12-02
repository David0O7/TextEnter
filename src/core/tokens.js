import { pad } from "./utils.js";
import {
  collectChoiceOptions,
  collectGroupCandidates,
  findAnyRecord,
  getActiveProfile,
  getAnyRecordFieldValue,
  getCategoryActiveRecord,
  getCategoryFieldValue,
  getFieldOwnerCategory,
  isAddressableField,
  lookupGroupRecord,
  parseChoiceToken,
  parseProfileTagToken,
} from "./profiles.js";

export function formatDateValue(raw) {
  const date = new Date(raw);
  if (isNaN(date.getTime())) {
    return String(raw || "");
  }
  return pad(date.getDate()) + "." + pad(date.getMonth() + 1) + "." + date.getFullYear();
}

export function todayIso() {
  const now = new Date();
  return now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
}

export function shiftIsoDate(baseIso, days) {
  let base = new Date(baseIso + "T00:00:00");
  if (isNaN(base.getTime())) {
    base = new Date(todayIso() + "T00:00:00");
  }
  base.setDate(base.getDate() + days);
  return base.getFullYear() + "-" + pad(base.getMonth() + 1) + "-" + pad(base.getDate());
}

export function currentTimeValue() {
  const now = new Date();
  return pad(now.getHours()) + ":" + pad(now.getMinutes());
}

export function shiftClock(baseTime, hours) {
  const parsed = String(baseTime || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  let h = 0;
  let m = 0;
  if (parsed) {
    h = Number(parsed[1]);
    m = Number(parsed[2]);
    if (h < 0 || h > 23 || m < 0 || m > 59) {
      h = 0;
      m = 0;
    }
  } else {
    const now = new Date();
    h = now.getHours();
    m = now.getMinutes();
  }
  let total = h * 60 + m + hours * 60;
  total = ((total % 1440) + 1440) % 1440;
  return pad(Math.floor(total / 60)) + ":" + pad(total % 60);
}

export function pickRandom(list) {
  if (!list || list.length === 0) {
    return "";
  }
  return list[Math.floor(Math.random() * list.length)];
}

export function parseLabelSuffix(rest) {
  const s = String(rest || "").trim();
  if (!s) {
    return { label: "", consumed: true };
  }
  const m = s.match(/^\(\s*(?:"([^"]+)"|'([^']+)'|([^()"']+?))\s*\)\s*$/);
  if (!m) {
    return null;
  }
  return { label: String(m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]).trim(), consumed: true };
}

export function parseIndexedDateToken(token) {
  const s = String(token || "").trim();
  const m = s.match(/^date([1-9])?\s*([+-]\d+)?\s*(\(.*\))?\s*$/i);
  if (!m) {
    return null;
  }
  let label = "";
  if (m[3]) {
    const parsed = parseLabelSuffix(m[3]);
    if (!parsed) return null;
    label = parsed.label;
  }
  return { index: m[1] ? Number(m[1]) : 1, shift: m[2] ? Number(m[2]) : 0, label };
}

export function parseIndexedTimeToken(token) {
  const s = String(token || "").trim();
  const m = s.match(/^time([1-9])?\s*([+-]\d+)?\s*(\(.*\))?\s*$/i);
  if (!m || /^timetoday/i.test(s)) {
    return null;
  }
  let label = "";
  if (m[3]) {
    const parsed = parseLabelSuffix(m[3]);
    if (!parsed) return null;
    label = parsed.label;
  }
  return { index: m[1] ? Number(m[1]) : 1, shift: m[2] ? Number(m[2]) : 0, label };
}

export function parseTextToken(token) {
  const s = String(token || "").trim();
  const m = s.match(/^text([1-9])?\s*(\(.*\))?\s*$/i);
  if (!m) {
    return null;
  }
  let label = "";
  if (m[2]) {
    const parsed = parseLabelSuffix(m[2]);
    if (!parsed) return null;
    label = parsed.label;
  }
  return { index: m[1] ? Number(m[1]) : 1, label, base: "text" + (m[1] || "") };
}

export function parseLabeledTodayToken(token) {
  const s = String(token || "").trim();
  const m = s.match(/^(datetoday|timetoday)\s*([+-]\d+)?\s*(\(.*\))?\s*$/i);
  if (!m) {
    return null;
  }
  let label = "";
  if (m[3]) {
    const parsed = parseLabelSuffix(m[3]);
    if (!parsed) return null;
    label = parsed.label;
  }
  return { kind: m[1].toLowerCase(), shift: m[2] ? Number(m[2]) : 0, label };
}

export function parseLabeledCustomToken(token) {
  const s = String(token || "").trim();
  const m = s.match(/^([a-zA-Z_а-яА-ЯёЁ][a-zA-Z0-9_а-яА-ЯёЁ]*)\s*(\(.*\))?\s*$/);
  if (!m) {
    return null;
  }
  const name = m[1];
  const lowered = name.toLowerCase();
  if (
    lowered === "date" ||
    lowered === "time" ||
    lowered === "datetoday" ||
    lowered === "timetoday" ||
    /^date[1-9]$/i.test(name) ||
    /^time[1-9]$/i.test(name)
  ) {
    return null;
  }
  let label = "";
  if (m[2]) {
    const parsed = parseLabelSuffix(m[2]);
    if (!parsed) return null;
    label = parsed.label;
  }
  return { name, label };
}

export function dateBaseKey(parsed) {
  return parsed.label ? "label:" + parsed.label.trim().toLowerCase() : "index:" + parsed.index;
}

export function timeBaseKey(parsed) {
  return parsed.label ? "label:" + parsed.label.trim().toLowerCase() : "index:" + parsed.index;
}

export function dateBaseTitle(parsed) {
  if (parsed.label) {
    return parsed.label + (parsed.shift ? " (" + (parsed.shift > 0 ? "+" : "") + parsed.shift + " дн.)" : "");
  }
  return parsed.index > 1 ? "Дата " + parsed.index : "Дата 1";
}

export function timeBaseTitle(parsed) {
  if (parsed.label) {
    return parsed.label + (parsed.shift ? " (" + (parsed.shift > 0 ? "+" : "") + parsed.shift + " ч.)" : "");
  }
  return parsed.index > 1 ? "Время " + parsed.index : "Время 1";
}

export function collectDateBases(template) {
  const text = String((template && template.body) || "");
  const re = /\{\{\s*([^{}]+?)\s*\}\}/g;
  const seen = new Set();
  const out = [];
  let m;
  while ((m = re.exec(text))) {
    const p = parseIndexedDateToken(m[1]);
    if (!p) continue;
    const key = dateBaseKey(p);
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ key, index: p.index, label: p.label || "" });
    }
  }
  return out;
}

export function collectTimeBases(template) {
  const text = String((template && template.body) || "");
  const re = /\{\{\s*([^{}]+?)\s*\}\}/g;
  const seen = new Set();
  const out = [];
  let m;
  while ((m = re.exec(text))) {
    const p = parseIndexedTimeToken(m[1]);
    if (!p) continue;
    const key = timeBaseKey(p);
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ key, index: p.index, label: p.label || "" });
    }
  }
  return out;
}

export function findCustomVariable(name, cfg) {
  const vars = (cfg && cfg.customVariables) || [];
  return vars.find((item) => item.name === name) || null;
}

function numericValueOfVariable(name, cfg) {
  const item = findCustomVariable(name, cfg);
  if (!item) return null;
  const parsed = Number(String(item.value || "").replace(/,/g, "."));
  return isNaN(parsed) ? 0 : parsed;
}

export function evaluateMathExpression(source, cfg) {
  const input = String(source || "").trim().replace(/,/g, ".");
  if (!input) {
    return "";
  }
  let pos = 0;

  function skipSpaces() {
    while (pos < input.length && input.charAt(pos) === " ") {
      pos += 1;
    }
  }

  function parseExpression() {
    let value = parseTerm();
    while (true) {
      skipSpaces();
      const char = input.charAt(pos);
      if (char === "+") {
        pos += 1;
        value += parseTerm();
      } else if (char === "-") {
        pos += 1;
        value -= parseTerm();
      } else {
        return value;
      }
    }
  }

  function parseTerm() {
    let value = parseFactor();
    while (true) {
      skipSpaces();
      const char = input.charAt(pos);
      if (char === "*") {
        pos += 1;
        value *= parseFactor();
      } else if (char === "/") {
        pos += 1;
        const divisor = parseFactor();
        if (divisor === 0) throw new Error("division by zero");
        value /= divisor;
      } else if (char === "%") {
        pos += 1;
        const modulo = parseFactor();
        if (modulo === 0) throw new Error("modulo by zero");
        value %= modulo;
      } else {
        return value;
      }
    }
  }

  function parseFactor() {
    skipSpaces();
    const char = input.charAt(pos);
    if (char === "+") {
      pos += 1;
      return parseFactor();
    }
    if (char === "-") {
      pos += 1;
      return -parseFactor();
    }
    if (char === "(") {
      pos += 1;
      const inner = parseExpression();
      skipSpaces();
      if (input.charAt(pos) !== ")") {
        throw new Error("missing closing bracket");
      }
      pos += 1;
      return inner;
    }

    const numberMatch = /^\d+(\.\d+)?/.exec(input.slice(pos));
    if (numberMatch) {
      pos += numberMatch[0].length;
      return Number(numberMatch[0]);
    }

    const nameMatch = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(input.slice(pos));
    if (nameMatch) {
      pos += nameMatch[0].length;
      const resolved = numericValueOfVariable(nameMatch[0], cfg);
      if (resolved === null) {
        throw new Error("unknown variable: " + nameMatch[0]);
      }
      return resolved;
    }

    throw new Error("unexpected character: " + char);
  }

  try {
    const result = parseExpression();
    skipSpaces();
    if (pos !== input.length || typeof result !== "number" || !isFinite(result)) {
      return "[math-error]";
    }
    return String(Math.round(result * 1000000) / 1000000);
  } catch {
    return "[math-error]";
  }
}

export function resolveFunctionExpression(expr, cfg) {
  const source = String(expr || "").trim();
  const splitIndex = source.indexOf(":");
  if (splitIndex <= 0) {
    return null;
  }
  const fn = source.slice(0, splitIndex).trim().toLowerCase();
  const arg = source.slice(splitIndex + 1).trim();

  if (fn === "date") {
    return arg ? formatDateValue(arg) : formatDateValue(todayIso());
  }
  if (fn === "pick") {
    return pickRandom(
      arg
        .split("|")
        .map((item) => item.trim())
        .filter(Boolean)
    );
  }
  if (fn === "upper") {
    return arg.toUpperCase();
  }
  if (fn === "lower") {
    return arg.toLowerCase();
  }
  if (fn === "calc" || fn === "math") {
    return evaluateMathExpression(arg, cfg);
  }
  return null;
}

export function randomizeTemplateText(raw) {
  return String(raw || "").replace(/\[\[([\s\S]*?)\]\]/g, (_full, group) =>
    pickRandom(
      String(group)
        .split("|")
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

export function resolveTokens(text, cfg, overrides, depth) {
  const sourceText = String(text || "");
  const now = new Date();
  const currentDepth = depth || 0;
  const selectedDateIso = overrides && overrides.__date_base_iso ? overrides.__date_base_iso : todayIso();
  const selectedTime = overrides && overrides.__time_base ? overrides.__time_base : currentTimeValue();
  const dateBasesMap = overrides && overrides.__dateBases ? overrides.__dateBases : null;
  const timeBasesMap = overrides && overrides.__timeBases ? overrides.__timeBases : null;

  function baseDateIsoForParsed(parsed) {
    if (parsed.label && dateBasesMap && dateBasesMap[dateBaseKey(parsed)] != null) {
      return dateBasesMap[dateBaseKey(parsed)];
    }
    if (!parsed.label && dateBasesMap && dateBasesMap["index:" + parsed.index] != null) {
      return dateBasesMap["index:" + parsed.index];
    }
    if (!parsed.label && parsed.index === 1) {
      return selectedDateIso;
    }
    if (!parsed.label && overrides && overrides["__date_base_iso" + parsed.index]) {
      return overrides["__date_base_iso" + parsed.index];
    }
    return todayIso();
  }

  function baseTimeForParsed(parsed) {
    if (parsed.label && timeBasesMap && timeBasesMap[timeBaseKey(parsed)] != null) {
      return timeBasesMap[timeBaseKey(parsed)];
    }
    if (!parsed.label && timeBasesMap && timeBasesMap["index:" + parsed.index] != null) {
      return timeBasesMap["index:" + parsed.index];
    }
    if (!parsed.label && parsed.index === 1) {
      return selectedTime;
    }
    if (!parsed.label && overrides && overrides["__time_base" + parsed.index]) {
      return overrides["__time_base" + parsed.index];
    }
    return currentTimeValue();
  }

  const builtInProf = overrides && overrides.__profile ? overrides.__profile : getActiveProfile(cfg);
  const builtIn = {
    name: builtInProf.name || "",
    surname: builtInProf.surname || "",
    fullname: ((builtInProf.name || "") + " " + (builtInProf.surname || "")).trim(),
    email: builtInProf.email || "",
    phone: builtInProf.phone || "",
    company: builtInProf.company || "",
    position: builtInProf.position || "",
    timetoday: pad(now.getHours()) + ":" + pad(now.getMinutes()),
    datetoday: pad(now.getDate()) + "." + pad(now.getMonth() + 1) + "." + now.getFullYear(),
  };

  const memory = {};

  function resolveCustomVar(name, d) {
    const cd = d || 0;
    if (cd > 5) return "[var-loop]";
    if (Object.prototype.hasOwnProperty.call(memory, name)) return memory[name];
    if (overrides && Object.prototype.hasOwnProperty.call(overrides, name)) {
      memory[name] = overrides[name];
      return overrides[name];
    }
    const item = findCustomVariable(name, cfg);
    if (!item) return null;
    memory[name] = "[var-loop]";
    const result = resolveTokens(String(item.value || ""), cfg, overrides, cd + 1);
    memory[name] = result;
    return result;
  }

  return sourceText.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (full, token) => {
    if (overrides && Object.prototype.hasOwnProperty.call(overrides, token)) {
      return overrides[token];
    }
    const indexedDate = parseIndexedDateToken(token);
    if (indexedDate) {
      return formatDateValue(shiftIsoDate(baseDateIsoForParsed(indexedDate), indexedDate.shift));
    }
    const labeledToday = parseLabeledTodayToken(token);
    if (labeledToday) {
      if (labeledToday.kind === "datetoday") {
        return formatDateValue(shiftIsoDate(todayIso(), labeledToday.shift));
      }
      return shiftClock(currentTimeValue(), labeledToday.shift);
    }
    const indexedTime = parseIndexedTimeToken(token);
    if (indexedTime) {
      return shiftClock(baseTimeForParsed(indexedTime), indexedTime.shift);
    }
    const choiceTok = parseChoiceToken(token);
    if (choiceTok) {
      if (choiceTok.group) {
        const gsel = overrides && overrides.__groupSels ? overrides.__groupSels[choiceTok.group] : null;
        let ghit = gsel ? lookupGroupRecord(gsel, cfg) : null;
        if (!ghit) {
          const cands = collectGroupCandidates(cfg);
          ghit = cands.length ? lookupGroupRecord(cands[0].key, cfg) : null;
        }
        if (ghit) {
          const gval = getAnyRecordFieldValue(ghit, choiceTok.field);
          if (String(gval).indexOf("{{") !== -1 && currentDepth < 5) {
            return resolveTokens(String(gval), cfg, overrides, currentDepth + 1);
          }
          return String(gval);
        }
        return "";
      }
      const choiceOpts = collectChoiceOptions(choiceTok.field, cfg);
      return choiceOpts.length ? choiceOpts[0] : "";
    }
    const profTok = parseProfileTagToken(token);
    if (profTok && isAddressableField(profTok.field, cfg)) {
      const hit = findAnyRecord(profTok.tag, cfg);
      if (hit) {
        const pval = getAnyRecordFieldValue(hit, profTok.field);
        if (String(pval).indexOf("{{") !== -1 && currentDepth < 5) {
          return resolveTokens(String(pval), cfg, overrides, currentDepth + 1);
        }
        return String(pval);
      }
      return full;
    }
    const functionValue = resolveFunctionExpression(token, cfg);
    if (functionValue !== null) {
      return functionValue;
    }
    if (Object.prototype.hasOwnProperty.call(builtIn, token)) {
      return builtIn[token];
    }
    const labeledCustom = parseLabeledCustomToken(token);
    if (labeledCustom && findCustomVariable(labeledCustom.name, cfg)) {
      const labeledVal = resolveCustomVar(labeledCustom.name, currentDepth);
      if (labeledVal !== null) return labeledVal;
    }
    const custom = resolveCustomVar(token, currentDepth);
    if (custom !== null) {
      return custom;
    }
    if (parseTextToken(token)) {
      return "";
    }
    if (token.indexOf(":") === -1 && token.indexOf("(") === -1) {
      const owner = getFieldOwnerCategory(token, cfg);
      if (owner) {
        const arec = getCategoryActiveRecord(owner, cfg, overrides);
        if (arec) {
          const aval = getCategoryFieldValue(owner, arec, token);
          if (String(aval).indexOf("{{") !== -1 && currentDepth < 5) {
            return resolveTokens(String(aval), cfg, overrides, currentDepth + 1);
          }
          return String(aval == null ? "" : aval);
        }
        return "";
      }
    }
    return full;
  });
}

export function renderText(raw, cfg, overrides) {
  return resolveTokens(randomizeTemplateText(raw), cfg, overrides);
}

export function getEditableVariables(template, cfg) {
  const text = String((template && template.body) || "");
  const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
  const found = new Set();
  const list = [];

  collectDateBases(template).forEach((base) => {
    const id = "__base_date_" + base.key.replace(/[^a-z0-9]+/gi, "_");
    list.push({
      id,
      name: id,
      type: "base_date",
      baseKey: base.key,
      baseLabel: base.label || "",
      dateIndex: base.index,
      value: todayIso(),
    });
  });

  collectTimeBases(template).forEach((base) => {
    const id = "__base_time_" + base.key.replace(/[^a-z0-9]+/gi, "_");
    list.push({
      id,
      name: id,
      type: "base_time",
      baseKey: base.key,
      baseLabel: base.label || "",
      timeIndex: base.index,
      value: currentTimeValue(),
    });
  });

  let match;
  while ((match = regex.exec(text))) {
    const token = String(match[1] || "").trim();
    if (!token || found.has(token)) continue;

    if (parseIndexedDateToken(token) || parseIndexedTimeToken(token) || parseLabeledTodayToken(token)) {
      found.add(token);
      continue;
    }

    const profTagTok = parseProfileTagToken(token);
    if (profTagTok && isAddressableField(profTagTok.field, cfg)) {
      found.add(token);
      continue;
    }

    const choiceTok = parseChoiceToken(token);
    if (choiceTok) {
      found.add(token);
      const choiceOpts = collectChoiceOptions(choiceTok.field, cfg);
      const choiceGroup = choiceTok.group || "";
      const hasGroupCands = Boolean(choiceGroup) && collectGroupCandidates(cfg).length > 0;
      if (choiceOpts.length || hasGroupCands) {
        list.push({
          id: "__choice__" + token,
          name: token,
          token,
          field: choiceTok.field,
          group: choiceGroup,
          type: "choice_token",
          options: choiceOpts,
          value: choiceOpts[0] || "",
        });
      }
      continue;
    }

    const textTok = parseTextToken(token);
    if (textTok && !findCustomVariable(textTok.base, cfg)) {
      found.add(token);
      list.push({
        id: "__text__" + token,
        name: textTok.base,
        token,
        label: textTok.label,
        type: "text_token",
        value: "",
      });
      continue;
    }

    const labeledCustom = parseLabeledCustomToken(token);
    if (labeledCustom && findCustomVariable(labeledCustom.name, cfg)) {
      const v = findCustomVariable(labeledCustom.name, cfg);
      found.add(token);
      list.push({
        id: v.id + "::" + token,
        name: labeledCustom.name,
        token,
        label: labeledCustom.label,
        type: "text_token",
        value: v.value || "",
      });
      continue;
    }

    if (token.indexOf(":") !== -1) continue;

    const plainCustom = parseLabeledCustomToken(token);
    const varName = plainCustom ? plainCustom.name : token;
    const variable = findCustomVariable(varName, cfg);
    if (!variable) continue;
    found.add(token);
    list.push({
      id: variable.id + "::" + token,
      name: variable.name,
      token,
      label: plainCustom && plainCustom.label ? plainCustom.label : "",
      type: "text_token",
      value: variable.value || "",
    });
  }
  return list;
}

export function shouldPreviewBeforeInsert(template, cfg) {
  return template.previewBeforeInsert === true || getEditableVariables(template, cfg).length > 0;
}

export function analyzeTokenKind(token, cfg) {
  const t = String(token || "").trim();
  if (!t) {
    return { kind: "empty" };
  }
  if (parseIndexedDateToken(t) || parseIndexedTimeToken(t) || parseLabeledTodayToken(t)) {
    return { kind: "datetime" };
  }
  const choiceTok = parseChoiceToken(t);
  if (choiceTok) {
    if (collectChoiceOptions(choiceTok.field, cfg).length) {
      return { kind: "choice" };
    }
    return { kind: "unknown-choice", field: choiceTok.field };
  }
  const profTok = parseProfileTagToken(t);
  if (profTok && isAddressableField(profTok.field, cfg)) {
    if (findAnyRecord(profTok.tag, cfg)) {
      return { kind: "profile" };
    }
    return { kind: "unknown-person", tag: profTok.tag };
  }
  if (t.indexOf(":") !== -1) {
    const fn = t.slice(0, t.indexOf(":")).trim().toLowerCase();
    if (fn === "date" || fn === "pick" || fn === "upper" || fn === "lower" || fn === "calc" || fn === "math") {
      return { kind: "func", fn, arg: t.slice(t.indexOf(":") + 1) };
    }
    return { kind: "unknown-func" };
  }
  if (
    Object.prototype.hasOwnProperty.call(
      { name: 1, surname: 1, fullname: 1, email: 1, phone: 1, company: 1, position: 1, timetoday: 1, datetoday: 1 },
      t
    )
  ) {
    return { kind: "builtin" };
  }
  const labeled = parseLabeledCustomToken(t);
  const varName = labeled ? labeled.name : t;
  if ((cfg.customVariables || []).some((v) => v.name === varName)) {
    return { kind: "custom", name: varName };
  }
  if (t.indexOf(":") === -1 && t.indexOf("(") === -1 && getFieldOwnerCategory(t, cfg)) {
    return { kind: "profile" };
  }
  if (parseTextToken(t)) {
    return { kind: "textinput" };
  }
  return { kind: "unknown-var" };
}
