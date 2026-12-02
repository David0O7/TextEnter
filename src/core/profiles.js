export function profileBuiltinFields() {
  return ["name", "surname", "fullname", "email", "phone", "company", "position"];
}

export function sanitizeTag(raw) {
  return String(raw || "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]/g, "")
    .toLowerCase();
}

export function sanitizeProfileFieldName(raw) {
  return String(raw || "")
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]/g, "")
    .toLowerCase();
}

export function getActiveProfile(cfg) {
  const list = Array.isArray(cfg.profiles) ? cfg.profiles : [];
  const activeId = cfg.activeProfileId || "";
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].id === activeId) {
      return list[i];
    }
  }
  return list[0] || cfg.profile || { name: "", surname: "", email: "", phone: "", company: "", position: "", fields: {} };
}

export function profileDisplayName(p) {
  if (!p) {
    return "";
  }
  const full = ((p.name || "") + " " + (p.surname || "")).trim();
  return full || p.company || p.email || p.tag || "Без имени";
}

export function templateUsesProfileVars(template) {
  const body = String((template && template.body) || "");
  return /\{\{\s*(name|surname|fullname|email|phone|company|position)\s*\}\}/.test(body);
}

export function parseProfileTagToken(token) {
  const s = String(token || "").trim();
  const idx = s.indexOf(":");
  if (idx <= 0) {
    return null;
  }
  const field = sanitizeProfileFieldName(s.slice(0, idx));
  const tag = sanitizeTag(s.slice(idx + 1));
  if (!field || !tag) {
    return null;
  }
  if (field === "date" || field === "pick" || field === "upper" || field === "lower" || field === "calc" || field === "math") {
    return null;
  }
  return { field, tag };
}

export function parseChoiceToken(token) {
  const s = String(token || "").trim();
  const m = s.match(/^([a-zA-Zа-яА-ЯёЁ0-9_-]+)\s*:\s*#([a-zA-Zа-яА-ЯёЁ0-9_-]*)$/);
  if (!m) {
    return null;
  }
  const field = sanitizeProfileFieldName(m[1]);
  return field ? { field, group: sanitizeTag(m[2] || "") } : null;
}

export function isProfileFieldName(field, cfg) {
  const f = sanitizeProfileFieldName(field);
  if (!f) {
    return false;
  }
  if (profileBuiltinFields().includes(f)) {
    return true;
  }
  const custom = Array.isArray(cfg && cfg.profileFields) ? cfg.profileFields : [];
  return custom.some((item) => item && item.name === f);
}

export function findProfileByTag(tag, list) {
  const key = sanitizeTag(tag);
  if (!key || !Array.isArray(list)) {
    return null;
  }
  return list.find((p) => p && sanitizeTag(p.tag) === key) || null;
}

export function getProfileFieldValue(person, field) {
  if (!person || !field) {
    return "";
  }
  const f = sanitizeProfileFieldName(field);
  if (f === "fullname") {
    return ((person.name || "") + " " + (person.surname || "")).trim();
  }
  if (f === "name" || f === "surname" || f === "email" || f === "phone" || f === "company" || f === "position") {
    return String(person[f] || "");
  }
  const fields = person.fields && typeof person.fields === "object" ? person.fields : {};
  return String(fields[f] != null ? fields[f] : "");
}

export function getFieldOwnerCategory(field, cfg) {
  const f = sanitizeProfileFieldName(field);
  if (!f) {
    return null;
  }
  if (isProfileFieldName(f, cfg)) {
    return { kind: "people" };
  }
  const sets = Array.isArray(cfg && cfg.recordSets) ? cfg.recordSets : [];
  for (let i = 0; i < sets.length; i += 1) {
    const s = sets[i];
    if (Array.isArray(s.fields) && s.fields.some((item) => item && item.name === f)) {
      return { kind: "set", set: s };
    }
  }
  return null;
}

export function getCategoryActiveRecord(cat, cfg, overrides) {
  if (!cat) {
    return null;
  }
  if (cat.kind === "people") {
    return overrides && overrides.__profile ? overrides.__profile : getActiveProfile(cfg);
  }
  const s = cat.set;
  if (!s || !Array.isArray(s.records) || !s.records.length) {
    return null;
  }
  const activeId = s.activeRecordId || "";
  return s.records.find((r) => r && r.id === activeId) || s.records[0];
}

export function getCategoryFieldValue(cat, rec, field) {
  if (!cat || !rec) {
    return "";
  }
  if (cat.kind === "people") {
    return getProfileFieldValue(rec, field);
  }
  const f = sanitizeProfileFieldName(field);
  const values = rec.values && typeof rec.values === "object" ? rec.values : {};
  return String(values[f] != null ? values[f] : "");
}

export function findAnyRecord(tag, cfg) {
  const key = sanitizeTag(tag);
  if (!key || !cfg) {
    return null;
  }
  const person = findProfileByTag(key, cfg.profiles);
  if (person) {
    return { kind: "person", rec: person };
  }
  const sets = Array.isArray(cfg.recordSets) ? cfg.recordSets : [];
  for (let i = 0; i < sets.length; i += 1) {
    const recs = Array.isArray(sets[i].records) ? sets[i].records : [];
    const hit = recs.find((r) => r && sanitizeTag(r.tag) === key);
    if (hit) {
      return { kind: "record", rec: hit, set: sets[i] };
    }
  }
  return null;
}

export function isAddressableField(field, cfg) {
  const f = sanitizeProfileFieldName(field);
  if (!f) {
    return false;
  }
  if (isProfileFieldName(f, cfg)) {
    return true;
  }
  const sets = Array.isArray(cfg && cfg.recordSets) ? cfg.recordSets : [];
  return sets.some((s) => Array.isArray(s.fields) && s.fields.some((item) => item && item.name === f));
}

export function getAnyRecordFieldValue(hit, field) {
  if (!hit || !hit.rec) {
    return "";
  }
  if (hit.kind === "person") {
    return getProfileFieldValue(hit.rec, field);
  }
  const f = sanitizeProfileFieldName(field);
  const values = hit.rec.values && typeof hit.rec.values === "object" ? hit.rec.values : {};
  return String(values[f] != null ? values[f] : "");
}

export function collectGroupCandidates(cfg) {
  const out = [];
  (Array.isArray(cfg && cfg.profiles) ? cfg.profiles : []).forEach((p) => {
    if (!p) return;
    out.push({ key: "p:" + p.id, label: "Люди: " + profileDisplayName(p) + (p.tag ? " (" + p.tag + ")" : ""), kind: "person", rec: p });
  });
  (Array.isArray(cfg && cfg.recordSets) ? cfg.recordSets : []).forEach((s) => {
    if (!s) return;
    (Array.isArray(s.records) ? s.records : []).forEach((r) => {
      if (!r) return;
      const firstVal = (s.fields || []).map((f) => r.values && r.values[f.name]).find((v) => v && String(v).trim());
      const label = (s.name || "Справочник") + ": " + (firstVal || r.tag || r.id);
      out.push({ key: "r:" + s.id + ":" + r.id, label: label + (r.tag ? " (" + r.tag + ")" : ""), kind: "record", rec: r, set: s });
    });
  });
  return out;
}

export function lookupGroupRecord(sel, cfg) {
  if (!sel || !cfg) {
    return null;
  }
  if (sel.indexOf("p:") === 0) {
    const pid = sel.slice(2);
    const p = (cfg.profiles || []).find((item) => item && item.id === pid);
    return p ? { kind: "person", rec: p } : null;
  }
  if (sel.indexOf("r:") === 0) {
    const rest = sel.slice(2);
    const sep = rest.indexOf(":");
    const sid = sep !== -1 ? rest.slice(0, sep) : "";
    const rid = sep !== -1 ? rest.slice(sep + 1) : "";
    const s = (cfg.recordSets || []).find((item) => item && item.id === sid);
    const r = s && Array.isArray(s.records) ? s.records.find((item) => item && item.id === rid) : null;
    return r ? { kind: "record", rec: r, set: s } : null;
  }
  return null;
}

export function collectChoiceOptions(field, cfg) {
  const f = sanitizeProfileFieldName(field);
  if (!f || !cfg) {
    return [];
  }
  const seen = new Set();
  const out = [];
  const add = (v) => {
    const s = String(v == null ? "" : v).trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  };
  (Array.isArray(cfg.profiles) ? cfg.profiles : []).forEach((p) => {
    if (p) add(getProfileFieldValue(p, f));
  });
  (Array.isArray(cfg.recordSets) ? cfg.recordSets : []).forEach((s) => {
    if (!s || !Array.isArray(s.records)) return;
    s.records.forEach((r) => {
      if (r && r.values && Object.prototype.hasOwnProperty.call(r.values, f)) {
        add(r.values[f]);
      }
    });
  });
  return out;
}
