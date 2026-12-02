import { profileBuiltinFields, sanitizeProfileFieldName, sanitizeTag } from "./profiles.js";

export const STORE_KEY = "textenter_config_v3";
export const SETTINGS_PARAM = "textenter_settings";
export const SETTINGS_OPEN_FLAG = "textenter_settings_open_v1";
export const SETTINGS_OPEN_MAX_AGE = 15000;
export const LEGACY_STORE_KEY = "formix_tm_config_v3";
export const BACKUP_INDEX_KEY = "textenter_backups_v3";
export const BACKUP_KEY_PREFIX = "textenter_backup_v3_";
export const LEGACY_BACKUP_INDEX_KEY = "formix_tm_backups_v3";
export const LEGACY_BACKUP_KEY_PREFIX = "formix_tm_backup_v3_";
export const MAX_BACKUPS = 10;

export const DEFAULT_CONFIG = {
  version: 3,
  stamp: "4-1448",
  typingDelay: 0,
  triggerPrefix: "/",
  hotkeyMenu: "ctrl+shift+k",
  hotkeySettings: "ctrl+shift+l",
  folders: ["Общие", "Продажи", "Поддержка"],
  folderPreferences: [],
  customVariables: [
    { id: "var-promo", name: "promo_word", value: "скидка" },
    { id: "var-deadline", name: "deadline", value: "{{date+3}}" },
    { id: "var-today", name: "today_date", value: "{{datetoday}}" },
  ],
  profile: {
    name: "Иван",
    surname: "Иванов",
    email: "hello@example.com",
    phone: "+7 999 000-00-00",
    company: "TextEnter",
    position: "",
  },
  profiles: [],
  activeProfileId: "",
  profileFields: [],
  recordSets: [],
  folderDomains: {},
  folderDomainModes: {},
  folderIcons: {},
  templates: [
    {
      id: "tpl-hello",
      name: "Приветствие клиента",
      tag: "hi",
      folder: "Продажи",
      domains: [],
      body: "[[Здравствуйте|Добрый день|Приветствую]], {{name}}!\nМеня зовут {{fullname}}, компания {{company}}. Чем могу помочь?",
      previewBeforeInsert: false,
    },
    {
      id: "tpl-price",
      name: "Отправка прайса",
      tag: "price",
      folder: "Продажи",
      domains: [],
      body: "Отправляю актуальный прайс на {{date}}.\nЕсли нужны индивидуальные условия — напишите, подберём вариант.",
      previewBeforeInsert: false,
    },
    {
      id: "tpl-order",
      name: "Уточнение заказа",
      tag: "order",
      folder: "Поддержка",
      domains: [],
      body: "Подскажите, пожалуйста, номер заказа и удобное время для связи.\nНаши контакты: {{phone}}, {{email}}.",
      previewBeforeInsert: false,
    },
    {
      id: "tpl-thanks",
      name: "Благодарность",
      tag: "ty",
      folder: "Общие",
      domains: [],
      body: "[[Спасибо за обращение|Благодарю за ваше сообщение|Спасибо, что написали]]! Хорошего дня 🙂",
      previewBeforeInsert: false,
    },
  ],
};

export function isTagUsable(tag) {
  return sanitizeTag(tag).length > 0;
}

export function tagKey(tag) {
  return sanitizeTag(tag);
}

export function cleanDomainList(raw) {
  const arr = Array.isArray(raw) ? raw : String(raw || "").split(/[\n,]+/);
  const seen = new Set();
  const out = [];
  arr.forEach((d) => {
    const clean = String(d || "").trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  });
  return out;
}

export function normalize(input) {
  const source = input && typeof input === "object" ? input : {};
  const list = Array.isArray(source.templates) ? source.templates : [];
  const profile = source.profile && typeof source.profile === "object" ? source.profile : {};
  const folders = Array.isArray(source.folders) ? source.folders : [];
  const folderPreferences = Array.isArray(source.folderPreferences) ? source.folderPreferences : [];
  const customVariables = Array.isArray(source.customVariables) ? source.customVariables : [];
  const rawProfiles = Array.isArray(source.profiles) ? source.profiles : [];

  let legacyProfile = {
    name: String(profile.name || ""),
    surname: String(profile.surname || ""),
    email: String(profile.email || ""),
    phone: String(profile.phone || ""),
    company: String(profile.company || ""),
    position: String(profile.position || ""),
  };

  const rawProfileFields = Array.isArray(source.profileFields) ? source.profileFields : [];
  const rawFolderDomains = source.folderDomains && typeof source.folderDomains === "object" && !Array.isArray(source.folderDomains) ? source.folderDomains : {};
  const folderDomains = {};
  Object.keys(rawFolderDomains).forEach((k) => {
    const name = String(k || "").trim();
    const cleaned = cleanDomainList(rawFolderDomains[k]);
    if (name && cleaned.length) {
      folderDomains[name] = cleaned;
    }
  });

  const rawDomainModes = source.folderDomainModes && typeof source.folderDomainModes === "object" && !Array.isArray(source.folderDomainModes) ? source.folderDomainModes : {};
  const folderDomainModes = {};
  Object.keys(rawDomainModes).forEach((k) => {
    const name = String(k || "").trim();
    const mode = String(rawDomainModes[k] || "").trim().toLowerCase();
    if (name && (mode === "only" || mode === "except" || mode === "all")) {
      folderDomainModes[name] = mode;
    }
  });
  Object.keys(folderDomains).forEach((name) => {
    if (!folderDomainModes[name]) {
      folderDomainModes[name] = "only";
    }
  });

  const rawIcons = source.folderIcons && typeof source.folderIcons === "object" && !Array.isArray(source.folderIcons) ? source.folderIcons : {};
  const folderIcons = {};
  Object.keys(rawIcons).forEach((k) => {
    const name = String(k || "").trim();
    const icon = Array.from(String(rawIcons[k] || "").trim()).slice(0, 4).join("");
    if (name && icon) {
      folderIcons[name] = icon;
    }
  });

  function cleanProfileFields(raw) {
    const out = {};
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      Object.keys(raw).forEach((k) => {
        const key = sanitizeProfileFieldName(k);
        if (key) {
          out[key] = String(raw[k] == null ? "" : raw[k]);
        }
      });
    }
    return out;
  }

  const profiles = rawProfiles
    .filter((item) => item && typeof item === "object")
    .map((item, index) => ({
      id: String(item.id || "prof-" + index),
      tag: sanitizeTag(item.tag),
      name: String(item.name || ""),
      surname: String(item.surname || ""),
      email: String(item.email || ""),
      phone: String(item.phone || ""),
      company: String(item.company || ""),
      position: String(item.position || ""),
      fields: cleanProfileFields(item.fields),
    }));

  if (!profiles.length) {
    if (legacyProfile.name || legacyProfile.surname || legacyProfile.email || legacyProfile.phone || legacyProfile.company || legacyProfile.position) {
      profiles.push({
        id: "prof-default",
        tag: "",
        name: legacyProfile.name,
        surname: legacyProfile.surname,
        email: legacyProfile.email,
        phone: legacyProfile.phone,
        company: legacyProfile.company,
        position: legacyProfile.position,
        fields: {},
      });
    } else {
      profiles.push({ id: "prof-default", tag: "", name: "", surname: "", email: "", phone: "", company: "", position: "", fields: {} });
    }
  }

  const seenFieldNames = new Set();
  const profileFields = rawProfileFields
    .filter((item) => item && typeof item === "object")
    .map((item, index) => ({
      id: String(item.id || "pf-" + index),
      name: sanitizeProfileFieldName(item.name),
    }))
    .filter((item) => {
      if (!item.name || seenFieldNames.has(item.name) || profileBuiltinFields().includes(item.name)) {
        return false;
      }
      seenFieldNames.add(item.name);
      return true;
    });

  const rawSets = Array.isArray(source.recordSets) ? source.recordSets : [];
  const recordSets = rawSets
    .filter((item) => item && typeof item === "object")
    .map((item, si) => {
      const seenSetFields = new Set();
      const setFields = (Array.isArray(item.fields) ? item.fields : [])
        .filter((f) => f && typeof f === "object")
        .map((f, fi) => ({
          id: String(f.id || "rf-" + si + "-" + fi),
          name: sanitizeProfileFieldName(f.name),
        }))
        .filter((f) => {
          if (!f.name || seenSetFields.has(f.name)) return false;
          seenSetFields.add(f.name);
          return true;
        });

      const records = (Array.isArray(item.records) ? item.records : [])
        .filter((r) => r && typeof r === "object")
        .map((r, ri) => {
          const values = {};
          if (r.values && typeof r.values === "object" && !Array.isArray(r.values)) {
            Object.keys(r.values).forEach((k) => {
              const key = sanitizeProfileFieldName(k);
              if (key) {
                values[key] = String(r.values[k] == null ? "" : r.values[k]);
              }
            });
          }
          return {
            id: String(r.id || "rec-" + si + "-" + ri),
            tag: sanitizeTag(r.tag),
            values,
          };
        });

      let activeRid = String(item.activeRecordId || "");
      if (!records.some((r) => r.id === activeRid)) {
        activeRid = records[0] ? records[0].id : "";
      }

      return {
        id: String(item.id || "set-" + si),
        name: String(item.name || "").trim() || "Справочник " + (si + 1),
        fields: setFields,
        records,
        activeRecordId: activeRid,
      };
    });

  let activeProfileId = String(source.activeProfileId || "");
  if (!profiles.some((p) => p.id === activeProfileId)) {
    activeProfileId = profiles[0].id;
  }
  const activeProf = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  legacyProfile = {
    name: activeProf.name,
    surname: activeProf.surname,
    email: activeProf.email,
    phone: activeProf.phone,
    company: activeProf.company,
    position: activeProf.position,
  };

  return {
    version: 3,
    stamp: typeof source.stamp === "string" ? source.stamp : "",
    typingDelay: Math.max(0, Number(source.typingDelay) || 0),
    triggerPrefix: typeof source.triggerPrefix === "string" && source.triggerPrefix ? source.triggerPrefix : "/",
    hotkeyMenu: typeof source.hotkeyMenu === "string" ? source.hotkeyMenu : "ctrl+shift+k",
    hotkeySettings: typeof source.hotkeySettings === "string" ? source.hotkeySettings : "ctrl+shift+l",
    profile: legacyProfile,
    profiles,
    activeProfileId,
    profileFields,
    folderDomains,
    folderDomainModes,
    folderIcons,
    recordSets,
    folders: folders.map((f) => String(f || "").trim()).filter(Boolean),
    folderPreferences: folderPreferences
      .filter((item) => item && typeof item === "object")
      .map((item) => ({
        name: String(item.name || "").trim(),
        mode: item.mode === "always_open" || item.mode === "always_collapsed" ? item.mode : "default",
      }))
      .filter((item) => item.name.length > 0),
    customVariables: customVariables
      .filter((item) => item && typeof item === "object")
      .map((item, index) => ({
        id: String(item.id || "var-" + index),
        name: String(item.name || "").trim(),
        value: String(item.value || ""),
      }))
      .filter((item) => item.name.length > 0),
    templates: list
      .filter((item) => item && typeof item === "object")
      .map((item, index) => ({
        id: String(item.id || "tpl-" + index),
        name: String(item.name || "Без названия"),
        tag: sanitizeTag(item.tag),
        folder: String(item.folder || "Общие"),
        domains: Array.isArray(item.domains)
          ? item.domains.map((d) => String(d || "").trim().toLowerCase()).filter(Boolean)
          : [],
        body: String(item.body || ""),
        previewBeforeInsert: item.previewBeforeInsert === true,
      })),
  };
}

export function getFolderMode(folderName, cfg) {
  const list = (cfg && cfg.folderPreferences) || [];
  const found = list.find((item) => item.name === folderName);
  return found ? found.mode : "default";
}

export function folderIcon(folderName, cfg) {
  const map = cfg && cfg.folderIcons && typeof cfg.folderIcons === "object" ? cfg.folderIcons : {};
  return map[folderName] ? String(map[folderName]) : "";
}

export function folderDisplayName(folderName, cfg) {
  const icon = folderIcon(folderName, cfg);
  return (icon ? icon + " " : "") + String(folderName || "");
}

export function getFolderDomainMode(folderName, cfg) {
  const map = cfg && cfg.folderDomainModes && typeof cfg.folderDomainModes === "object" ? cfg.folderDomainModes : {};
  const mode = map[folderName];
  if (mode === "only" || mode === "except" || mode === "all") {
    return mode;
  }
  const domains = cfg && cfg.folderDomains && typeof cfg.folderDomains === "object" ? cfg.folderDomains[folderName] : null;
  return domains && domains.length ? "only" : "all";
}

export function folderDomainMatches(folderName, host, cfg) {
  const mode = getFolderDomainMode(folderName, cfg);
  if (mode === "all") {
    return true;
  }
  const list = cfg && cfg.folderDomains && typeof cfg.folderDomains === "object" ? cfg.folderDomains[folderName] : null;
  const domains = Array.isArray(list) ? list : [];
  if (!domains.length) {
    return true;
  }
  const h = String(host || "").toLowerCase();
  const hit = domains.some((domainRaw) => {
    const domain = String(domainRaw || "").trim().toLowerCase();
    if (!domain) return false;
    return h === domain || h.endsWith("." + domain);
  });
  return mode === "only" ? hit : !hit;
}

export function hostMatchesTemplate(template, cfg, hostname) {
  const host = String(hostname || "").toLowerCase();
  const own = Array.isArray(template.domains) ? template.domains : [];
  if (own.length) {
    return own.some((domainRaw) => {
      const domain = String(domainRaw || "").trim().toLowerCase();
      if (!domain) return false;
      return host === domain || host.endsWith("." + domain);
    });
  }
  return folderDomainMatches(template.folder || "Общие", host, cfg);
}

export function effectiveFolderDomains(template, cfg) {
  const f = (template && template.folder) || "Общие";
  const list = cfg && cfg.folderDomains && cfg.folderDomains[f];
  return Array.isArray(list) ? list : [];
}

export function findDuplicateTagKeys(cfg) {
  const counts = {};
  (cfg.templates || []).forEach((tpl) => {
    const k = tagKey(tpl.tag);
    if (!k) return;
    counts[k] = (counts[k] || 0) + 1;
  });
  return counts;
}

export function ensureUniqueTagInList(base, list) {
  const clean = sanitizeTag(base) || "tag";
  const taken = new Set((list || []).map((tpl) => tagKey(tpl.tag)).filter(Boolean));
  if (!taken.has(clean)) {
    return clean;
  }
  let i = 2;
  while (taken.has(clean + i)) {
    i += 1;
  }
  return clean + i;
}

export function getTemplatesByTag(tag, cfg, onlyHostMatched, hostname) {
  const key = tagKey(tag);
  if (!key) {
    return [];
  }
  return (cfg.templates || []).filter((tpl) => {
    if (tagKey(tpl.tag) !== key) return false;
    if (onlyHostMatched && !hostMatchesTemplate(tpl, cfg, hostname)) return false;
    return true;
  });
}

export function folderListFrom(source) {
  const map = new Set();
  const out = [];
  const add = (name) => {
    const clean = String(name || "").trim();
    if (!clean || map.has(clean)) return;
    map.add(clean);
    out.push(clean);
  };
  (source.folders || []).forEach(add);
  (source.templates || []).forEach((tpl) => add(tpl.folder || "Общие"));
  if (!out.length) {
    add("Общие");
  }
  return out;
}

export function mergeDraftData(draft, incoming) {
  const inc = normalize(incoming);
  const takenTags = new Set(draft.templates.map((t) => tagKey(t.tag)).filter(Boolean));
  const takenIds = new Set(draft.templates.map((t) => t.id));
  const stats = { templates: 0, vars: 0, profiles: 0, folders: 0 };

  inc.folders.forEach((f) => {
    if (!draft.folders.includes(f)) {
      draft.folders.push(f);
      stats.folders += 1;
    }
  });
  Object.keys(inc.folderDomains).forEach((f) => {
    if (!draft.folderDomains[f]) {
      draft.folderDomains[f] = inc.folderDomains[f];
    }
  });
  Object.keys(inc.folderDomainModes).forEach((f) => {
    if (!draft.folderDomainModes[f]) {
      draft.folderDomainModes[f] = inc.folderDomainModes[f];
    }
  });
  Object.keys(inc.folderIcons).forEach((f) => {
    if (!draft.folderIcons[f]) {
      draft.folderIcons[f] = inc.folderIcons[f];
    }
  });

  inc.templates.forEach((t, idx) => {
    const copy = JSON.parse(JSON.stringify(t));
    if (takenIds.has(copy.id)) {
      copy.id = "tpl-" + Date.now() + "-" + idx;
    }
    takenIds.add(copy.id);
    if (copy.tag && takenTags.has(tagKey(copy.tag))) {
      let i = 2;
      while (takenTags.has(tagKey(copy.tag) + i)) {
        i += 1;
      }
      copy.tag = tagKey(copy.tag) + i;
    }
    if (copy.tag) takenTags.add(tagKey(copy.tag));
    draft.templates.push(copy);
    stats.templates += 1;
  });

  const existingVars = new Set(draft.customVariables.map((v) => v.name));
  inc.customVariables.forEach((v, idx) => {
    if (!existingVars.has(v.name)) {
      draft.customVariables.push({ id: "var-" + Date.now() + "-" + idx, name: v.name, value: v.value });
      existingVars.add(v.name);
      stats.vars += 1;
    }
  });

  const existingProfTags = new Set(draft.profiles.map((p) => sanitizeTag(p.tag)).filter(Boolean));
  inc.profiles.forEach((p, idx) => {
    const hasData = p.name || p.surname || p.email || p.phone || p.company || p.position;
    if (!hasData && !p.tag) return;
    if (p.tag && existingProfTags.has(sanitizeTag(p.tag))) return;
    const copy = JSON.parse(JSON.stringify(p));
    copy.id = "prof-" + Date.now() + "-" + idx;
    if (copy.tag) existingProfTags.add(sanitizeTag(copy.tag));
    draft.profiles.push(copy);
    stats.profiles += 1;
  });

  const existingFields = new Set(draft.profileFields.map((f) => f.name));
  inc.profileFields.forEach((f, idx) => {
    if (!existingFields.has(f.name)) {
      draft.profileFields.push({ id: "pf-" + Date.now() + "-" + idx, name: f.name });
      existingFields.add(f.name);
    }
  });

  return stats;
}

export function validateDraft(source, analyzeTokenKindFn) {
  const issues = [];
  const tagCounts = {};
  (source.templates || []).forEach((tpl) => {
    const k = tagKey(tpl.tag);
    if (k) {
      tagCounts[k] = (tagCounts[k] || 0) + 1;
    }
  });
  (source.templates || []).forEach((tpl) => {
    const k = tagKey(tpl.tag);
    if (k && tagCounts[k] > 1) {
      issues.push({ tplId: tpl.id, tplName: tpl.name || "(без имени)", msg: 'дублируется тег "' + k + '"' });
    }
    const body = String(tpl.body || "");
    const openCount = (body.match(/\{\{/g) || []).length;
    const closeCount = (body.match(/\}\}/g) || []).length;
    if (openCount !== closeCount) {
      issues.push({ tplId: tpl.id, tplName: tpl.name || "(без имени)", msg: "незакрытая скобка {{ или }}" });
    }
    const re = /\{\{\s*([^{}]+?)\s*\}\}/g;
    let m;
    while ((m = re.exec(body))) {
      const info = analyzeTokenKindFn(m[1], source);
      if (info.kind === "unknown-var") {
        issues.push({ tplId: tpl.id, tplName: tpl.name || "(без имени)", msg: "неизвестная переменная {{" + m[1] + "}}" });
      } else if (info.kind === "unknown-func") {
        issues.push({ tplId: tpl.id, tplName: tpl.name || "(без имени)", msg: "неизвестная функция {{" + m[1] + "}}" });
      } else if (info.kind === "unknown-person") {
        issues.push({ tplId: tpl.id, tplName: tpl.name || "(без имени)", msg: 'не найден тег профиля "' + info.tag + '" в {{' + m[1] + "}}" });
      } else if (info.kind === "unknown-choice") {
        issues.push({ tplId: tpl.id, tplName: tpl.name || "(без имени)", msg: 'нет значений для выбора по полю "' + info.field + '" в {{' + m[1] + "}}" });
      }
    }
  });
  return issues;
}
