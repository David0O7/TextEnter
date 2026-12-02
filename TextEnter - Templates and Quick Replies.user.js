// ==UserScript==
// @name         TextEnter - Templates and Quick Replies
// @namespace    https://textenter.local/
// @version      0.6.2
// @description  Message templates, tags, // menu, custom variables, tagged people profiles, backups, and isolated settings workspace
// @author       TextEnter Studio
// @license      MIT
// @homepageURL  https://github.com/David0O7/TextEnter
// @supportURL   https://github.com/David0O7/TextEnter/issues
// @updateURL    https://raw.githubusercontent.com/David0O7/TextEnter/main/TextEnter%20-%20Templates%20and%20Quick%20Replies.user.js
// @downloadURL  https://raw.githubusercontent.com/David0O7/TextEnter/main/TextEnter%20-%20Templates%20and%20Quick%20Replies.user.js
// @match        *://*/*
// @match        https://david0o7.github.io/TextEnter/settings.html*
// @include      about:blank*
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        GM_setClipboard
// @run-at       document-idle
// ==/UserScript==

/* ==UserConfig==
general:
  triggerPrefix:
    title: Префикс тега
    description: Символ для вызова меню шаблонов (по умолчанию /)
    type: text
    default: /
  typingDelay:
    title: Задержка печати (мс)
    description: Пауза между символами при вставке (0 = мгновенно)
    type: number
    default: 0
    min: 0
    max: 200
  hotkeyMenu:
    title: Хоткей меню папок
    description: Сочетание клавиш для открытия меню папок (например ctrl+shift+k)
    type: text
    default: ctrl+shift+k
  hotkeySettings:
    title: Хоткей настроек
    description: Сочетание клавиш для открытия полной страницы настроек (david0o7.github.io/TextEnter/settings.html)
    type: text
    default: ctrl+shift+l
==/UserConfig== */

/* global GM_getValue, GM_setValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_openInTab, GM_setClipboard */
(() => {
  // src/core/profiles.js
  function profileBuiltinFields() {
    return ["name", "surname", "fullname", "email", "phone", "company", "position"];
  }
  function sanitizeTag(raw) {
    return String(raw || "").trim().replace(/\s+/g, "").replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]/g, "").toLowerCase();
  }
  function sanitizeProfileFieldName(raw) {
    return String(raw || "").trim().replace(/\s+/g, "_").replace(/[^a-zA-Zа-яА-ЯёЁ0-9_-]/g, "").toLowerCase();
  }
  function getActiveProfile(cfg) {
    const list = Array.isArray(cfg.profiles) ? cfg.profiles : [];
    const activeId = cfg.activeProfileId || "";
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].id === activeId) {
        return list[i];
      }
    }
    return list[0] || cfg.profile || { name: "", surname: "", email: "", phone: "", company: "", position: "", fields: {} };
  }
  function profileDisplayName(p) {
    if (!p) {
      return "";
    }
    const full = ((p.name || "") + " " + (p.surname || "")).trim();
    return full || p.company || p.email || p.tag || "\u0411\u0435\u0437 \u0438\u043C\u0435\u043D\u0438";
  }
  function parseProfileTagToken(token) {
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
  function parseChoiceToken(token) {
    const s = String(token || "").trim();
    const m = s.match(/^([a-zA-Zа-яА-ЯёЁ0-9_-]+)\s*:\s*#([a-zA-Zа-яА-ЯёЁ0-9_-]*)$/);
    if (!m) {
      return null;
    }
    const field = sanitizeProfileFieldName(m[1]);
    return field ? { field, group: sanitizeTag(m[2] || "") } : null;
  }
  function isProfileFieldName(field, cfg) {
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
  function findProfileByTag(tag, list) {
    const key = sanitizeTag(tag);
    if (!key || !Array.isArray(list)) {
      return null;
    }
    return list.find((p) => p && sanitizeTag(p.tag) === key) || null;
  }
  function getProfileFieldValue(person, field) {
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
  function getFieldOwnerCategory(field, cfg) {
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
  function getCategoryActiveRecord(cat, cfg, overrides) {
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
  function getCategoryFieldValue(cat, rec, field) {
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
  function findAnyRecord(tag, cfg) {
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
  function isAddressableField(field, cfg) {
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
  function getAnyRecordFieldValue(hit, field) {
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
  function collectGroupCandidates(cfg) {
    const out = [];
    (Array.isArray(cfg && cfg.profiles) ? cfg.profiles : []).forEach((p) => {
      if (!p) return;
      out.push({ key: "p:" + p.id, label: "\u041B\u044E\u0434\u0438: " + profileDisplayName(p) + (p.tag ? " (" + p.tag + ")" : ""), kind: "person", rec: p });
    });
    (Array.isArray(cfg && cfg.recordSets) ? cfg.recordSets : []).forEach((s) => {
      if (!s) return;
      (Array.isArray(s.records) ? s.records : []).forEach((r) => {
        if (!r) return;
        const firstVal = (s.fields || []).map((f) => r.values && r.values[f.name]).find((v) => v && String(v).trim());
        const label = (s.name || "\u0421\u043F\u0440\u0430\u0432\u043E\u0447\u043D\u0438\u043A") + ": " + (firstVal || r.tag || r.id);
        out.push({ key: "r:" + s.id + ":" + r.id, label: label + (r.tag ? " (" + r.tag + ")" : ""), kind: "record", rec: r, set: s });
      });
    });
    return out;
  }
  function lookupGroupRecord(sel, cfg) {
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
  function collectChoiceOptions(field, cfg) {
    const f = sanitizeProfileFieldName(field);
    if (!f || !cfg) {
      return [];
    }
    const seen = /* @__PURE__ */ new Set();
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

  // src/core/config.js
  var STORE_KEY = "textenter_config_v3";
  var SETTINGS_PARAM = "textenter_settings";
  var SETTINGS_OPEN_FLAG = "textenter_settings_open_v1";
  var SETTINGS_OPEN_MAX_AGE = 15e3;
  var LEGACY_STORE_KEY = "formix_tm_config_v3";
  var BACKUP_INDEX_KEY = "textenter_backups_v3";
  var BACKUP_KEY_PREFIX = "textenter_backup_v3_";
  var LEGACY_BACKUP_INDEX_KEY = "formix_tm_backups_v3";
  var LEGACY_BACKUP_KEY_PREFIX = "formix_tm_backup_v3_";
  var MAX_BACKUPS = 10;
  var DEFAULT_CONFIG = {
    version: 3,
    stamp: "4-1448",
    typingDelay: 0,
    triggerPrefix: "/",
    hotkeyMenu: "ctrl+shift+k",
    hotkeySettings: "ctrl+shift+l",
    folders: ["\u041E\u0431\u0449\u0438\u0435", "\u041F\u0440\u043E\u0434\u0430\u0436\u0438", "\u041F\u043E\u0434\u0434\u0435\u0440\u0436\u043A\u0430"],
    folderPreferences: [],
    customVariables: [
      { id: "var-promo", name: "promo_word", value: "\u0441\u043A\u0438\u0434\u043A\u0430" },
      { id: "var-deadline", name: "deadline", value: "{{date+3}}" },
      { id: "var-today", name: "today_date", value: "{{datetoday}}" }
    ],
    profile: {
      name: "\u0418\u0432\u0430\u043D",
      surname: "\u0418\u0432\u0430\u043D\u043E\u0432",
      email: "hello@example.com",
      phone: "+7 999 000-00-00",
      company: "TextEnter",
      position: ""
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
        name: "\u041F\u0440\u0438\u0432\u0435\u0442\u0441\u0442\u0432\u0438\u0435 \u043A\u043B\u0438\u0435\u043D\u0442\u0430",
        tag: "hi",
        folder: "\u041F\u0440\u043E\u0434\u0430\u0436\u0438",
        domains: [],
        body: "[[\u0417\u0434\u0440\u0430\u0432\u0441\u0442\u0432\u0443\u0439\u0442\u0435|\u0414\u043E\u0431\u0440\u044B\u0439 \u0434\u0435\u043D\u044C|\u041F\u0440\u0438\u0432\u0435\u0442\u0441\u0442\u0432\u0443\u044E]], {{name}}!\n\u041C\u0435\u043D\u044F \u0437\u043E\u0432\u0443\u0442 {{fullname}}, \u043A\u043E\u043C\u043F\u0430\u043D\u0438\u044F {{company}}. \u0427\u0435\u043C \u043C\u043E\u0433\u0443 \u043F\u043E\u043C\u043E\u0447\u044C?",
        previewBeforeInsert: false
      },
      {
        id: "tpl-price",
        name: "\u041E\u0442\u043F\u0440\u0430\u0432\u043A\u0430 \u043F\u0440\u0430\u0439\u0441\u0430",
        tag: "price",
        folder: "\u041F\u0440\u043E\u0434\u0430\u0436\u0438",
        domains: [],
        body: "\u041E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u044E \u0430\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u044B\u0439 \u043F\u0440\u0430\u0439\u0441 \u043D\u0430 {{date}}.\n\u0415\u0441\u043B\u0438 \u043D\u0443\u0436\u043D\u044B \u0438\u043D\u0434\u0438\u0432\u0438\u0434\u0443\u0430\u043B\u044C\u043D\u044B\u0435 \u0443\u0441\u043B\u043E\u0432\u0438\u044F \u2014 \u043D\u0430\u043F\u0438\u0448\u0438\u0442\u0435, \u043F\u043E\u0434\u0431\u0435\u0440\u0451\u043C \u0432\u0430\u0440\u0438\u0430\u043D\u0442.",
        previewBeforeInsert: false
      },
      {
        id: "tpl-order",
        name: "\u0423\u0442\u043E\u0447\u043D\u0435\u043D\u0438\u0435 \u0437\u0430\u043A\u0430\u0437\u0430",
        tag: "order",
        folder: "\u041F\u043E\u0434\u0434\u0435\u0440\u0436\u043A\u0430",
        domains: [],
        body: "\u041F\u043E\u0434\u0441\u043A\u0430\u0436\u0438\u0442\u0435, \u043F\u043E\u0436\u0430\u043B\u0443\u0439\u0441\u0442\u0430, \u043D\u043E\u043C\u0435\u0440 \u0437\u0430\u043A\u0430\u0437\u0430 \u0438 \u0443\u0434\u043E\u0431\u043D\u043E\u0435 \u0432\u0440\u0435\u043C\u044F \u0434\u043B\u044F \u0441\u0432\u044F\u0437\u0438.\n\u041D\u0430\u0448\u0438 \u043A\u043E\u043D\u0442\u0430\u043A\u0442\u044B: {{phone}}, {{email}}.",
        previewBeforeInsert: false
      },
      {
        id: "tpl-thanks",
        name: "\u0411\u043B\u0430\u0433\u043E\u0434\u0430\u0440\u043D\u043E\u0441\u0442\u044C",
        tag: "ty",
        folder: "\u041E\u0431\u0449\u0438\u0435",
        domains: [],
        body: "[[\u0421\u043F\u0430\u0441\u0438\u0431\u043E \u0437\u0430 \u043E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435|\u0411\u043B\u0430\u0433\u043E\u0434\u0430\u0440\u044E \u0437\u0430 \u0432\u0430\u0448\u0435 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435|\u0421\u043F\u0430\u0441\u0438\u0431\u043E, \u0447\u0442\u043E \u043D\u0430\u043F\u0438\u0441\u0430\u043B\u0438]]! \u0425\u043E\u0440\u043E\u0448\u0435\u0433\u043E \u0434\u043D\u044F \u{1F642}",
        previewBeforeInsert: false
      }
    ]
  };
  function tagKey(tag) {
    return sanitizeTag(tag);
  }
  function cleanDomainList(raw) {
    const arr = Array.isArray(raw) ? raw : String(raw || "").split(/[\n,]+/);
    const seen = /* @__PURE__ */ new Set();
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
  function normalize(input) {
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
      position: String(profile.position || "")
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
    const profiles = rawProfiles.filter((item) => item && typeof item === "object").map((item, index) => ({
      id: String(item.id || "prof-" + index),
      tag: sanitizeTag(item.tag),
      name: String(item.name || ""),
      surname: String(item.surname || ""),
      email: String(item.email || ""),
      phone: String(item.phone || ""),
      company: String(item.company || ""),
      position: String(item.position || ""),
      fields: cleanProfileFields(item.fields)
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
          fields: {}
        });
      } else {
        profiles.push({ id: "prof-default", tag: "", name: "", surname: "", email: "", phone: "", company: "", position: "", fields: {} });
      }
    }
    const seenFieldNames = /* @__PURE__ */ new Set();
    const profileFields = rawProfileFields.filter((item) => item && typeof item === "object").map((item, index) => ({
      id: String(item.id || "pf-" + index),
      name: sanitizeProfileFieldName(item.name)
    })).filter((item) => {
      if (!item.name || seenFieldNames.has(item.name) || profileBuiltinFields().includes(item.name)) {
        return false;
      }
      seenFieldNames.add(item.name);
      return true;
    });
    const rawSets = Array.isArray(source.recordSets) ? source.recordSets : [];
    const recordSets = rawSets.filter((item) => item && typeof item === "object").map((item, si) => {
      const seenSetFields = /* @__PURE__ */ new Set();
      const setFields = (Array.isArray(item.fields) ? item.fields : []).filter((f) => f && typeof f === "object").map((f, fi) => ({
        id: String(f.id || "rf-" + si + "-" + fi),
        name: sanitizeProfileFieldName(f.name)
      })).filter((f) => {
        if (!f.name || seenSetFields.has(f.name)) return false;
        seenSetFields.add(f.name);
        return true;
      });
      const records = (Array.isArray(item.records) ? item.records : []).filter((r) => r && typeof r === "object").map((r, ri) => {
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
          values
        };
      });
      let activeRid = String(item.activeRecordId || "");
      if (!records.some((r) => r.id === activeRid)) {
        activeRid = records[0] ? records[0].id : "";
      }
      return {
        id: String(item.id || "set-" + si),
        name: String(item.name || "").trim() || "\u0421\u043F\u0440\u0430\u0432\u043E\u0447\u043D\u0438\u043A " + (si + 1),
        fields: setFields,
        records,
        activeRecordId: activeRid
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
      position: activeProf.position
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
      folderPreferences: folderPreferences.filter((item) => item && typeof item === "object").map((item) => ({
        name: String(item.name || "").trim(),
        mode: item.mode === "always_open" || item.mode === "always_collapsed" ? item.mode : "default"
      })).filter((item) => item.name.length > 0),
      customVariables: customVariables.filter((item) => item && typeof item === "object").map((item, index) => ({
        id: String(item.id || "var-" + index),
        name: String(item.name || "").trim(),
        value: String(item.value || "")
      })).filter((item) => item.name.length > 0),
      templates: list.filter((item) => item && typeof item === "object").map((item, index) => ({
        id: String(item.id || "tpl-" + index),
        name: String(item.name || "\u0411\u0435\u0437 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u044F"),
        tag: sanitizeTag(item.tag),
        folder: String(item.folder || "\u041E\u0431\u0449\u0438\u0435"),
        domains: Array.isArray(item.domains) ? item.domains.map((d) => String(d || "").trim().toLowerCase()).filter(Boolean) : [],
        body: String(item.body || ""),
        previewBeforeInsert: item.previewBeforeInsert === true
      }))
    };
  }
  function getFolderMode(folderName, cfg) {
    const list = cfg && cfg.folderPreferences || [];
    const found = list.find((item) => item.name === folderName);
    return found ? found.mode : "default";
  }
  function folderIcon(folderName, cfg) {
    const map = cfg && cfg.folderIcons && typeof cfg.folderIcons === "object" ? cfg.folderIcons : {};
    return map[folderName] ? String(map[folderName]) : "";
  }
  function folderDisplayName(folderName, cfg) {
    const icon = folderIcon(folderName, cfg);
    return (icon ? icon + " " : "") + String(folderName || "");
  }
  function getFolderDomainMode(folderName, cfg) {
    const map = cfg && cfg.folderDomainModes && typeof cfg.folderDomainModes === "object" ? cfg.folderDomainModes : {};
    const mode = map[folderName];
    if (mode === "only" || mode === "except" || mode === "all") {
      return mode;
    }
    const domains = cfg && cfg.folderDomains && typeof cfg.folderDomains === "object" ? cfg.folderDomains[folderName] : null;
    return domains && domains.length ? "only" : "all";
  }
  function folderDomainMatches(folderName, host, cfg) {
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
  function hostMatchesTemplate(template, cfg, hostname) {
    const host = String(hostname || "").toLowerCase();
    const own = Array.isArray(template.domains) ? template.domains : [];
    if (own.length) {
      return own.some((domainRaw) => {
        const domain = String(domainRaw || "").trim().toLowerCase();
        if (!domain) return false;
        return host === domain || host.endsWith("." + domain);
      });
    }
    return folderDomainMatches(template.folder || "\u041E\u0431\u0449\u0438\u0435", host, cfg);
  }
  function effectiveFolderDomains(template, cfg) {
    const f = template && template.folder || "\u041E\u0431\u0449\u0438\u0435";
    const list = cfg && cfg.folderDomains && cfg.folderDomains[f];
    return Array.isArray(list) ? list : [];
  }
  function findDuplicateTagKeys(cfg) {
    const counts = {};
    (cfg.templates || []).forEach((tpl) => {
      const k = tagKey(tpl.tag);
      if (!k) return;
      counts[k] = (counts[k] || 0) + 1;
    });
    return counts;
  }
  function ensureUniqueTagInList(base, list) {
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
  function getTemplatesByTag(tag, cfg, onlyHostMatched, hostname) {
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
  function folderListFrom(source) {
    const map = /* @__PURE__ */ new Set();
    const out = [];
    const add = (name) => {
      const clean = String(name || "").trim();
      if (!clean || map.has(clean)) return;
      map.add(clean);
      out.push(clean);
    };
    (source.folders || []).forEach(add);
    (source.templates || []).forEach((tpl) => add(tpl.folder || "\u041E\u0431\u0449\u0438\u0435"));
    if (!out.length) {
      add("\u041E\u0431\u0449\u0438\u0435");
    }
    return out;
  }
  function mergeDraftData(draft, incoming) {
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
  function validateDraft(source, analyzeTokenKindFn) {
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
        issues.push({ tplId: tpl.id, tplName: tpl.name || "(\u0431\u0435\u0437 \u0438\u043C\u0435\u043D\u0438)", msg: '\u0434\u0443\u0431\u043B\u0438\u0440\u0443\u0435\u0442\u0441\u044F \u0442\u0435\u0433 "' + k + '"' });
      }
      const body = String(tpl.body || "");
      const openCount = (body.match(/\{\{/g) || []).length;
      const closeCount = (body.match(/\}\}/g) || []).length;
      if (openCount !== closeCount) {
        issues.push({ tplId: tpl.id, tplName: tpl.name || "(\u0431\u0435\u0437 \u0438\u043C\u0435\u043D\u0438)", msg: "\u043D\u0435\u0437\u0430\u043A\u0440\u044B\u0442\u0430\u044F \u0441\u043A\u043E\u0431\u043A\u0430 {{ \u0438\u043B\u0438 }}" });
      }
      const re = /\{\{\s*([^{}]+?)\s*\}\}/g;
      let m;
      while (m = re.exec(body)) {
        const info = analyzeTokenKindFn(m[1], source);
        if (info.kind === "unknown-var") {
          issues.push({ tplId: tpl.id, tplName: tpl.name || "(\u0431\u0435\u0437 \u0438\u043C\u0435\u043D\u0438)", msg: "\u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0430\u044F {{" + m[1] + "}}" });
        } else if (info.kind === "unknown-func") {
          issues.push({ tplId: tpl.id, tplName: tpl.name || "(\u0431\u0435\u0437 \u0438\u043C\u0435\u043D\u0438)", msg: "\u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u0444\u0443\u043D\u043A\u0446\u0438\u044F {{" + m[1] + "}}" });
        } else if (info.kind === "unknown-person") {
          issues.push({ tplId: tpl.id, tplName: tpl.name || "(\u0431\u0435\u0437 \u0438\u043C\u0435\u043D\u0438)", msg: '\u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u0442\u0435\u0433 \u043F\u0440\u043E\u0444\u0438\u043B\u044F "' + info.tag + '" \u0432 {{' + m[1] + "}}" });
        } else if (info.kind === "unknown-choice") {
          issues.push({ tplId: tpl.id, tplName: tpl.name || "(\u0431\u0435\u0437 \u0438\u043C\u0435\u043D\u0438)", msg: '\u043D\u0435\u0442 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0439 \u0434\u043B\u044F \u0432\u044B\u0431\u043E\u0440\u0430 \u043F\u043E \u043F\u043E\u043B\u044E "' + info.field + '" \u0432 {{' + m[1] + "}}" });
        }
      }
    });
    return issues;
  }

  // src/core/utils.js
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  function pad(value) {
    return value < 10 ? "0" + value : String(value);
  }
  function debugLog(...args) {
    try {
      if (typeof window !== "undefined" && window.localStorage && window.localStorage.getItem("textenter_debug") === "1") {
        console.log("[TextEnter]", ...args);
      }
    } catch {
    }
  }
  function base64UrlEncode(text) {
    const bytes = new TextEncoder().encode(String(text || ""));
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function base64UrlDecode(data) {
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
  function copyTextToClipboard(text, fallbackPromptTitle) {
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
        navigator.clipboard.writeText(text).catch(() => {
        });
        return true;
      }
    } catch (error) {
      debugLog("copyTextToClipboard: navigator.clipboard failed", error);
    }
    if (typeof window !== "undefined" && typeof window.prompt === "function") {
      window.prompt(fallbackPromptTitle || "\u0421\u043A\u043E\u043F\u0438\u0440\u0443\u0439\u0442\u0435 \u0442\u0435\u043A\u0441\u0442:", text);
    }
    return false;
  }
  function downloadJsonFile(filename, text) {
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
  function hotkeyParts(spec) {
    const parts = { ctrl: false, shift: false, alt: false, key: "" };
    String(spec || "").toLowerCase().split("+").forEach((p) => {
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
  function hotkeyMatches(spec, event) {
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
  function hotkeyLabel(spec) {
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

  // src/core/storage.js
  var legacyLocalCleaned = false;
  var legacyKeysMigrated = false;
  var configDirty = false;
  function gmSyncAvailable() {
    return typeof GM_setValue === "function" && typeof GM_getValue === "function";
  }
  function safeGet(key, fallback) {
    try {
      if (typeof GM_getValue === "function") {
        return GM_getValue(key, fallback);
      }
    } catch (error) {
      debugLog("safeGet: GM_getValue failed", error);
    }
    try {
      const local = window.localStorage.getItem(key);
      return local === null ? fallback : local;
    } catch {
      return fallback;
    }
  }
  function safeSet(key, value) {
    if (gmSyncAvailable()) {
      try {
        GM_setValue(key, value);
        return;
      } catch (error) {
        debugLog("safeSet: GM_setValue failed", error);
      }
    }
    try {
      if (typeof GM !== "undefined" && GM && typeof GM.setValue === "function") {
        GM.setValue(key, value).catch(() => {
        });
      }
    } catch (error) {
      debugLog("safeSet: GM.setValue failed", error);
    }
    if (!gmSyncAvailable()) {
      try {
        window.localStorage.setItem(key, value);
      } catch (error) {
        debugLog("safeSet: localStorage failed", error);
      }
    }
  }
  function cleanupLegacyLocalStorage() {
    if (legacyLocalCleaned || !gmSyncAvailable()) {
      return;
    }
    legacyLocalCleaned = true;
    try {
      window.localStorage.removeItem(LEGACY_STORE_KEY);
    } catch {
    }
  }
  function migrateLegacyStorage() {
    if (legacyKeysMigrated || !gmSyncAvailable()) {
      return;
    }
    legacyKeysMigrated = true;
    try {
      if (!GM_getValue(STORE_KEY, "")) {
        const oldConfig = GM_getValue(LEGACY_STORE_KEY, "");
        if (oldConfig) {
          GM_setValue(STORE_KEY, oldConfig);
          debugLog("migrateLegacyStorage: config migrated from", LEGACY_STORE_KEY);
        }
      }
      if (!GM_getValue(BACKUP_INDEX_KEY, "")) {
        const oldIndexRaw = GM_getValue(LEGACY_BACKUP_INDEX_KEY, "");
        if (oldIndexRaw && oldIndexRaw !== "[]") {
          const stamps = JSON.parse(oldIndexRaw);
          if (Array.isArray(stamps)) {
            stamps.forEach((stamp) => {
              const entry = GM_getValue(LEGACY_BACKUP_KEY_PREFIX + stamp, "");
              if (entry) {
                GM_setValue(BACKUP_KEY_PREFIX + stamp, entry);
              }
            });
            GM_setValue(BACKUP_INDEX_KEY, oldIndexRaw);
            debugLog("migrateLegacyStorage:", stamps.length, "backups migrated");
          }
        }
      }
    } catch (error) {
      debugLog("migrateLegacyStorage: failed", error);
    }
  }
  function loadConfig() {
    migrateLegacyStorage();
    let raw = "";
    try {
      if (typeof GM_getValue === "function") {
        raw = GM_getValue(STORE_KEY, "");
      }
    } catch (error) {
      debugLog("loadConfig: GM_getValue failed", error);
    }
    if (!raw) {
      let legacy = "";
      try {
        legacy = window.localStorage.getItem(LEGACY_STORE_KEY);
      } catch {
      }
      if (legacy) {
        raw = legacy;
        if (gmSyncAvailable()) {
          try {
            GM_setValue(STORE_KEY, legacy);
            window.localStorage.removeItem(LEGACY_STORE_KEY);
          } catch (error) {
            debugLog("loadConfig: legacy migration failed", error);
          }
        }
      }
    }
    cleanupLegacyLocalStorage();
    if (raw) {
      try {
        return normalize(JSON.parse(raw));
      } catch (error) {
        debugLog("loadConfig: config parse failed", error);
      }
    }
    const fallback = normalize(DEFAULT_CONFIG);
    safeSet(STORE_KEY, JSON.stringify(fallback));
    return fallback;
  }
  function saveConfig(cfg) {
    configDirty = true;
    safeSet(STORE_KEY, JSON.stringify(cfg));
  }
  function hydrateConfigAsync(getCurrent, onUpdate) {
    try {
      if (typeof GM !== "undefined" && GM && typeof GM.getValue === "function") {
        GM.getValue(STORE_KEY, "").then((raw) => {
          if (!raw || configDirty) return;
          try {
            const parsed = normalize(JSON.parse(raw));
            if (JSON.stringify(parsed) !== JSON.stringify(getCurrent())) {
              debugLog("hydrateConfigAsync: applying newer config from GM storage");
              onUpdate(parsed);
            }
          } catch (error) {
            debugLog("hydrateConfigAsync: parse failed", error);
          }
        }).catch((error) => {
          debugLog("hydrateConfigAsync: GM.getValue failed", error);
        });
      }
    } catch (error) {
      debugLog("hydrateConfigAsync: setup failed", error);
    }
  }
  function subscribeConfigChanges(onChange) {
    try {
      if (typeof GM_addValueChangeListener === "function") {
        GM_addValueChangeListener(STORE_KEY, (_name, _oldVal, newVal, remote) => {
          if (!remote || !newVal) return;
          try {
            const parsed = normalize(JSON.parse(String(newVal)));
            debugLog("subscribeConfigChanges: live config update from another tab");
            onChange(parsed);
          } catch (error) {
            debugLog("subscribeConfigChanges: parse failed", error);
          }
        });
      }
    } catch (error) {
      debugLog("subscribeConfigChanges: failed", error);
    }
  }
  function subscribeUserConfigChanges(getConfig, setConfig) {
    const keys = [
      ["general.triggerPrefix", (cfg, v) => {
        const s = String(v || "/").trim();
        if (s) cfg.triggerPrefix = s;
      }],
      ["general.typingDelay", (cfg, v) => {
        cfg.typingDelay = Math.max(0, Number(v) || 0);
      }],
      ["general.hotkeyMenu", (cfg, v) => {
        cfg.hotkeyMenu = String(v || "").trim().toLowerCase();
      }],
      ["general.hotkeySettings", (cfg, v) => {
        cfg.hotkeySettings = String(v || "").trim().toLowerCase();
      }]
    ];
    try {
      if (typeof GM_addValueChangeListener === "function") {
        keys.forEach(([key, apply]) => {
          GM_addValueChangeListener(key, (_name, _oldVal, newVal) => {
            const next = normalize(JSON.parse(JSON.stringify(getConfig())));
            apply(next, newVal);
            setConfig(next);
            saveConfig(next);
            debugLog("subscribeUserConfigChanges:", key, "->", newVal);
          });
        });
      }
    } catch (error) {
      debugLog("subscribeUserConfigChanges: failed", error);
    }
  }
  function readBackupIndex() {
    try {
      const raw = safeGet(BACKUP_INDEX_KEY, "[]");
      const arr = JSON.parse(raw || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (error) {
      debugLog("readBackupIndex: failed", error);
      return [];
    }
  }
  function writeBackupIndex(arr) {
    safeSet(BACKUP_INDEX_KEY, JSON.stringify(arr));
  }
  function backupCurrentConfig(cfg) {
    try {
      const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
      safeSet(BACKUP_KEY_PREFIX + stamp, JSON.stringify(cfg));
      const idx = readBackupIndex();
      idx.unshift(stamp);
      while (idx.length > MAX_BACKUPS) {
        const old = idx.pop();
        try {
          safeSet(BACKUP_KEY_PREFIX + old, "");
        } catch {
        }
      }
      writeBackupIndex(idx);
    } catch (error) {
      debugLog("backupCurrentConfig: failed", error);
    }
  }
  function listBackups() {
    return readBackupIndex();
  }
  function readBackupEntry(stamp) {
    const raw = safeGet(BACKUP_KEY_PREFIX + stamp, "");
    if (!raw) {
      throw new Error("empty backup");
    }
    return normalize(JSON.parse(raw));
  }
  function exportConfigPrompt(cfg) {
    const text = JSON.stringify(cfg, null, 2);
    copyTextToClipboard(text, "\u0421\u043A\u043E\u043F\u0438\u0440\u0443\u0439\u0442\u0435 JSON-\u043A\u043E\u043D\u0444\u0438\u0433 TextEnter");
    downloadJsonFile("textenter-config.json", text);
    window.alert("\u041A\u043E\u043D\u0444\u0438\u0433 \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D \u0432 \u0431\u0443\u0444\u0435\u0440 \u043E\u0431\u043C\u0435\u043D\u0430 \u0438 \u0441\u043A\u0430\u0447\u0430\u043D \u043A\u0430\u043A \u0444\u0430\u0439\u043B textenter-config.json");
  }
  function importConfigPrompt(getCurrent, onImported) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.style.display = "none";
    const cleanup = () => {
      if (input.parentNode) input.parentNode.removeChild(input);
    };
    input.addEventListener("cancel", cleanup);
    input.addEventListener("change", () => {
      cleanup();
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = normalize(JSON.parse(String(reader.result || "")));
            backupCurrentConfig(getCurrent());
            saveConfig(parsed);
            onImported(parsed);
            window.alert("\u041A\u043E\u043D\u0444\u0438\u0433\u0443\u0440\u0430\u0446\u0438\u044F \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0430. \u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0430 \u0432 \u0431\u044D\u043A\u0430\u043F\u0430\u0445.");
          } catch (error) {
            window.alert("\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 JSON: " + error);
          }
        };
        reader.onerror = () => {
          window.alert("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0444\u0430\u0439\u043B: " + file.name);
        };
        reader.readAsText(file);
      } catch (error) {
        window.alert("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0444\u0430\u0439\u043B: " + error);
      }
    });
    document.documentElement.appendChild(input);
    input.click();
  }

  // src/core/launcher.js
  var SETTINGS_URL = "https://david0o7.github.io/TextEnter/settings.html";
  function isBlankTab() {
    return window.location.href.indexOf("about:blank") === 0;
  }
  function isHostedSettingsPage() {
    return window.location.hostname === "david0o7.github.io" && /\/TextEnter\/settings\.html$/i.test(window.location.pathname || "");
  }
  function isBlankSettingsTab() {
    if (!isBlankTab()) return false;
    try {
      const raw = safeGet(SETTINGS_OPEN_FLAG, "");
      if (!raw) return false;
      const data = JSON.parse(raw);
      return Boolean(data && data.at && Date.now() - Number(data.at) < SETTINGS_OPEN_MAX_AGE);
    } catch {
      return false;
    }
  }
  function blankSettingsHostUrl() {
    if (!isBlankTab() && !isHostedSettingsPage()) return "";
    try {
      const raw = safeGet(SETTINGS_OPEN_FLAG, "");
      const data = raw ? JSON.parse(raw) : null;
      if (data && typeof data.url === "string" && /^https?:\/\//i.test(data.url)) {
        return data.url;
      }
    } catch {
    }
    return "";
  }
  function isSettingsMode() {
    return isHostedSettingsPage() || window.location.search.indexOf(SETTINGS_PARAM + "=1") !== -1 || isBlankSettingsTab();
  }
  function openSettingsPage() {
    if (isSettingsMode()) return;
    try {
      safeSet(SETTINGS_OPEN_FLAG, JSON.stringify({ at: Date.now(), url: window.location.href }));
    } catch {
    }
    let opened = null;
    try {
      if (typeof GM_openInTab === "function") {
        opened = GM_openInTab(SETTINGS_URL, { active: true, insert: true, setParent: true });
      } else {
        opened = window.open(SETTINGS_URL, "_blank");
      }
    } catch {
      opened = null;
    }
    let confirmed = false;
    const onMessage = (event) => {
      if (event.data === "textenter:settings-opened") {
        confirmed = true;
        window.removeEventListener("message", onMessage);
      }
    };
    window.addEventListener("message", onMessage);
    window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      try {
        const raw = safeGet(SETTINGS_OPEN_FLAG, "");
        const data = raw ? JSON.parse(raw) : null;
        if (data && data.confirmed) confirmed = true;
      } catch {
      }
      if (confirmed) return;
      try {
        if (opened && typeof opened.close === "function") opened.close();
      } catch {
      }
      const url = new URL(window.location.href);
      url.searchParams.set(SETTINGS_PARAM, "1");
      const finalUrl = url.toString();
      if (typeof GM_openInTab === "function") {
        GM_openInTab(finalUrl, { active: true, insert: true, setParent: true });
      } else {
        window.open(finalUrl, "_blank");
      }
    }, 4e3);
  }

  // src/core/tokens.js
  function formatDateValue(raw) {
    const date = new Date(raw);
    if (isNaN(date.getTime())) {
      return String(raw || "");
    }
    return pad(date.getDate()) + "." + pad(date.getMonth() + 1) + "." + date.getFullYear();
  }
  function todayIso() {
    const now = /* @__PURE__ */ new Date();
    return now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  }
  function shiftIsoDate(baseIso, days) {
    let base = /* @__PURE__ */ new Date(baseIso + "T00:00:00");
    if (isNaN(base.getTime())) {
      base = /* @__PURE__ */ new Date(todayIso() + "T00:00:00");
    }
    base.setDate(base.getDate() + days);
    return base.getFullYear() + "-" + pad(base.getMonth() + 1) + "-" + pad(base.getDate());
  }
  function currentTimeValue() {
    const now = /* @__PURE__ */ new Date();
    return pad(now.getHours()) + ":" + pad(now.getMinutes());
  }
  function shiftClock(baseTime, hours) {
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
      const now = /* @__PURE__ */ new Date();
      h = now.getHours();
      m = now.getMinutes();
    }
    let total = h * 60 + m + hours * 60;
    total = (total % 1440 + 1440) % 1440;
    return pad(Math.floor(total / 60)) + ":" + pad(total % 60);
  }
  function pickRandom(list) {
    if (!list || list.length === 0) {
      return "";
    }
    return list[Math.floor(Math.random() * list.length)];
  }
  function parseLabelSuffix(rest) {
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
  function parseIndexedDateToken(token) {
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
  function parseIndexedTimeToken(token) {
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
  function parseTextToken(token) {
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
  function parseLabeledTodayToken(token) {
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
  function parseLabeledCustomToken(token) {
    const s = String(token || "").trim();
    const m = s.match(/^([a-zA-Z_а-яА-ЯёЁ][a-zA-Z0-9_а-яА-ЯёЁ]*)\s*(\(.*\))?\s*$/);
    if (!m) {
      return null;
    }
    const name = m[1];
    const lowered = name.toLowerCase();
    if (lowered === "date" || lowered === "time" || lowered === "datetoday" || lowered === "timetoday" || /^date[1-9]$/i.test(name) || /^time[1-9]$/i.test(name)) {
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
  function dateBaseKey(parsed) {
    return parsed.label ? "label:" + parsed.label.trim().toLowerCase() : "index:" + parsed.index;
  }
  function timeBaseKey(parsed) {
    return parsed.label ? "label:" + parsed.label.trim().toLowerCase() : "index:" + parsed.index;
  }
  function dateBaseTitle(parsed) {
    if (parsed.label) {
      return parsed.label + (parsed.shift ? " (" + (parsed.shift > 0 ? "+" : "") + parsed.shift + " \u0434\u043D.)" : "");
    }
    return parsed.index > 1 ? "\u0414\u0430\u0442\u0430 " + parsed.index : "\u0414\u0430\u0442\u0430 1";
  }
  function timeBaseTitle(parsed) {
    if (parsed.label) {
      return parsed.label + (parsed.shift ? " (" + (parsed.shift > 0 ? "+" : "") + parsed.shift + " \u0447.)" : "");
    }
    return parsed.index > 1 ? "\u0412\u0440\u0435\u043C\u044F " + parsed.index : "\u0412\u0440\u0435\u043C\u044F 1";
  }
  function collectDateBases(template) {
    const text = String(template && template.body || "");
    const re = /\{\{\s*([^{}]+?)\s*\}\}/g;
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    let m;
    while (m = re.exec(text)) {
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
  function collectTimeBases(template) {
    const text = String(template && template.body || "");
    const re = /\{\{\s*([^{}]+?)\s*\}\}/g;
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    let m;
    while (m = re.exec(text)) {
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
  function findCustomVariable(name, cfg) {
    const vars = cfg && cfg.customVariables || [];
    return vars.find((item) => item.name === name) || null;
  }
  function numericValueOfVariable(name, cfg) {
    const item = findCustomVariable(name, cfg);
    if (!item) return null;
    const parsed = Number(String(item.value || "").replace(/,/g, "."));
    return isNaN(parsed) ? 0 : parsed;
  }
  function evaluateMathExpression(source, cfg) {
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
      return String(Math.round(result * 1e6) / 1e6);
    } catch {
      return "[math-error]";
    }
  }
  function resolveFunctionExpression(expr, cfg) {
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
        arg.split("|").map((item) => item.trim()).filter(Boolean)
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
  function randomizeTemplateText(raw) {
    return String(raw || "").replace(
      /\[\[([\s\S]*?)\]\]/g,
      (_full, group) => pickRandom(
        String(group).split("|").map((item) => item.trim()).filter(Boolean)
      )
    );
  }
  function resolveTokens(text, cfg, overrides, depth) {
    const sourceText = String(text || "");
    const now = /* @__PURE__ */ new Date();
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
      datetoday: pad(now.getDate()) + "." + pad(now.getMonth() + 1) + "." + now.getFullYear()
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
  function renderText(raw, cfg, overrides) {
    return resolveTokens(randomizeTemplateText(raw), cfg, overrides);
  }
  function getEditableVariables(template, cfg) {
    const text = String(template && template.body || "");
    const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
    const found = /* @__PURE__ */ new Set();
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
        value: todayIso()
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
        value: currentTimeValue()
      });
    });
    let match;
    while (match = regex.exec(text)) {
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
            value: choiceOpts[0] || ""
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
          value: ""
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
          value: v.value || ""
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
        value: variable.value || ""
      });
    }
    return list;
  }
  function shouldPreviewBeforeInsert(template, cfg) {
    return template.previewBeforeInsert === true || getEditableVariables(template, cfg).length > 0;
  }
  function analyzeTokenKind(token, cfg) {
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
    if (Object.prototype.hasOwnProperty.call(
      { name: 1, surname: 1, fullname: 1, email: 1, phone: 1, company: 1, position: 1, timetoday: 1, datetoday: 1 },
      t
    )) {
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

  // src/dom/fields.js
  var INPUT_SELECTOR = "textarea, input[type=text], input[type=search], input[type=email], input[type=url], input[type=tel], input:not([type])";
  function resolveEventField(event) {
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
  function isField(node) {
    if (!node || node.nodeType !== 1) {
      return false;
    }
    if (node.matches && node.matches(INPUT_SELECTOR)) {
      return !node.readOnly && !node.disabled;
    }
    return Boolean(node.isContentEditable);
  }
  function isInput(node) {
    return Boolean(node && (node.tagName === "TEXTAREA" || node.tagName === "INPUT"));
  }
  function readValue(field) {
    if (isInput(field)) {
      return field.value || "";
    }
    return field ? field.innerText || "" : "";
  }
  function caretPosition(field) {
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
  function textBeforeCaret(field) {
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
  function insertText(field, text) {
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
  function deleteBackward(field, count) {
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
      }
    }
    for (let i = 0; i < count; i += 1) {
      document.execCommand("delete", false, null);
    }
  }
  function typeText(field, text, typingDelay, done) {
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
  function getCaretRect(field) {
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
          "direction",
          "boxSizing",
          "width",
          "height",
          "overflowX",
          "overflowY",
          "borderTopWidth",
          "borderRightWidth",
          "borderBottomWidth",
          "borderLeftWidth",
          "paddingTop",
          "paddingRight",
          "paddingBottom",
          "paddingLeft",
          "fontStyle",
          "fontVariant",
          "fontWeight",
          "fontStretch",
          "fontSize",
          "fontSizeAdjust",
          "lineHeight",
          "fontFamily",
          "textAlign",
          "textTransform",
          "textIndent",
          "textDecoration",
          "letterSpacing",
          "wordSpacing",
          "tabSize"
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
        span.textContent = "\u200B";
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
    }
    return field.getBoundingClientRect();
  }

  // src/runtime/menu.js
  var menu = {
    open: false,
    items: [],
    index: 0,
    start: -1,
    field: null,
    mode: "none",
    folder: "",
    query: ""
  };
  var menuHost = null;
  var menuEl = null;
  var menuSearchEl = null;
  var getConfigFn = null;
  var onSelectTemplateFn = null;
  function initMenu(getConfig, onSelectTemplate) {
    getConfigFn = getConfig;
    onSelectTemplateFn = onSelectTemplate;
  }
  function getMenuState() {
    return menu;
  }
  function getMenuElements() {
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
      ".foot { padding: 6px 10px; border-top: 1px solid rgba(148,163,184,0.12); background: #141a26; display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: #64748b; }"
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
      return String(template.tag || "").toLowerCase().includes(q) || String(template.name || "").toLowerCase().includes(q) || String(template.folder || "").toLowerCase().includes(q) || String(template.body || "").toLowerCase().includes(q);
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
        dupeCount: key && dupes[key] > 1 ? dupes[key] : 0
      };
    });
  }
  function getFolderRootItems(query) {
    const cfg = getConfigFn();
    const host = window.location.hostname || "";
    const q = String(query || "").trim().toLowerCase();
    const set = /* @__PURE__ */ new Set();
    cfg.templates.forEach((template) => {
      if (!hostMatchesTemplate(template, cfg, host)) return;
      const folder = template.folder || "\u041E\u0431\u0449\u0438\u0435";
      if (q && !folder.toLowerCase().includes(q)) return;
      set.add(folder);
    });
    return Array.from(set).sort().map((folder) => ({ kind: "folder", folder }));
  }
  function getFolderTemplates(folder, query) {
    const cfg = getConfigFn();
    const host = window.location.hostname || "";
    const q = String(query || "").trim().toLowerCase();
    const list = cfg.templates.filter((template) => {
      if (!hostMatchesTemplate(template, cfg, host)) return false;
      if ((template.folder || "\u041E\u0431\u0449\u0438\u0435") !== folder) return false;
      if (!q) return true;
      return String(template.tag || "").toLowerCase().includes(q) || String(template.name || "").toLowerCase().includes(q) || String(template.body || "").toLowerCase().includes(q);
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
    }
    menuEl.innerHTML = "";
    const head = document.createElement("div");
    head.className = "head";
    menuSearchEl = document.createElement("input");
    menuSearchEl.type = "text";
    menuSearchEl.className = "search";
    menuSearchEl.placeholder = menu.mode === "folder-root" ? "\u041F\u043E\u0438\u0441\u043A \u043F\u0430\u043F\u043A\u0438..." : "\u041F\u043E\u0438\u0441\u043A \u0448\u0430\u0431\u043B\u043E\u043D\u0430...";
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
      empty.textContent = "\u041D\u0438\u0447\u0435\u0433\u043E \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E";
      list.appendChild(empty);
    } else {
      menu.items.forEach((entry, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = idx === menu.index ? "row active" : "row";
        if (entry.kind === "back") {
          btn.textContent = "\u2190 \u041D\u0430\u0437\u0430\u0434 \u043A \u043F\u0430\u043F\u043A\u0430\u043C";
        } else if (entry.kind === "folder") {
          btn.textContent = "\u{1F4C1} " + folderDisplayName(entry.folder, cfg);
        } else {
          const tpl = entry.template;
          const prefix = cfg.triggerPrefix || "/";
          const tagSpan = document.createElement("span");
          tagSpan.className = "tag";
          tagSpan.textContent = tpl.tag ? prefix + tpl.tag + " " : "";
          const nameSpan = document.createElement("span");
          nameSpan.textContent = tpl.name || "\u0411\u0435\u0437 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u044F";
          btn.appendChild(tagSpan);
          btn.appendChild(nameSpan);
          if (entry.isDuplicate) {
            const st = document.createElement("span");
            st.className = "state";
            st.textContent = "\u0434\u0443\u0431\u043B\u044C \xD7" + entry.dupeCount;
            btn.appendChild(st);
          }
          const meta = document.createElement("span");
          meta.className = "meta";
          meta.textContent = (tpl.folder || "\u041E\u0431\u0449\u0438\u0435") + " \u2014 " + String(tpl.body || "").replace(/\s+/g, " ").slice(0, 60);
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
    foot.innerHTML = "<span>\u2191\u2193 \u0432\u044B\u0431\u043E\u0440 \u2022 Enter/Tab \u0432\u0441\u0442\u0430\u0432\u043A\u0430</span><span>Esc \u0437\u0430\u043A\u0440\u044B\u0442\u044C</span>";
    menuEl.appendChild(foot);
    if (searchHadFocus && menuSearchEl) {
      menuSearchEl.focus();
      if (searchSelStart >= 0) {
        menuSearchEl.setSelectionRange(searchSelStart, searchSelEnd);
      }
    }
  }
  function renderMenuActiveOnly() {
    if (!menuEl) return;
    const rows = menuEl.querySelectorAll(".row");
    for (let i = 0; i < rows.length; i += 1) {
      rows[i].classList.toggle("active", i === menu.index);
      if (i === menu.index && rows[i].scrollIntoView) {
        rows[i].scrollIntoView({ block: "nearest" });
      }
    }
  }
  function openTagMenu(field, query, start) {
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
  function openFolderMenu(field, query, start, folder) {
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
  function closeMenu() {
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
  function commitMenuSelection(explicitIndex) {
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
      removeCount = -1;
    } else if ((menu.mode === "folder-root" || menu.mode === "folder-items") && start >= 0) {
      removeCount = -1;
    }
    closeMenu();
    onSelectTemplateFn(field, entry.template, start, removeCount);
  }

  // src/runtime/preview.js
  var previewHost = null;
  var previewEl = null;
  var previewState = null;
  function isPreviewOpen() {
    return Boolean(previewState);
  }
  function getPreviewElements() {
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
      ".err-msg { font-size: 12px; color: #fca5a5; }"
    ].join("\n");
    previewEl = document.createElement("div");
    previewEl.className = "pop";
    shadow.appendChild(style);
    shadow.appendChild(previewEl);
    document.documentElement.appendChild(previewHost);
  }
  function closePreview() {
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
  function openInsertPreview(field, template, removeCount, getConfig, onCommit) {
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
      if (values[item.name] === void 0) {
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
        errorLabelNode.textContent = errorNames.length ? "\u0417\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u0435 \u0432\u044B\u0434\u0435\u043B\u0435\u043D\u043D\u044B\u0435 \u043F\u043E\u043B\u044F \u043F\u0435\u0440\u0435\u0434 \u0432\u0441\u0442\u0430\u0432\u043A\u043E\u0439." : "";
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
      valBadge.textContent = resolveTokens(tokenFull, config, buildOverrides()) || "\u2014";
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
      const seenDateBase = /* @__PURE__ */ new Set();
      const seenTimeBase = /* @__PURE__ */ new Set();
      const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
      let lastIndex = 0;
      let match;
      while (match = regex.exec(sourceText)) {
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
      const missing = editable.filter((item) => item.type === "text_token" && !touched[item.name] && !String(values[item.name] || "").trim()).map((item) => item.name);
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
      t.textContent = template.name || "\u041F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u0448\u0430\u0431\u043B\u043E\u043D\u0430";
      const sub = document.createElement("div");
      sub.className = "head-sub";
      sub.textContent = template.tag ? "/" + template.tag : template.folder || "\u041E\u0431\u0449\u0438\u0435";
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
        lbl.textContent = "\u041F\u0440\u043E\u0444\u0438\u043B\u044C \u0434\u043B\u044F \u043F\u043E\u0434\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438";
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
      intLbl.textContent = "\u0417\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u0435 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u043F\u0440\u044F\u043C\u043E \u0432 \u0442\u0435\u043A\u0441\u0442\u0435";
      interactivePreviewNode = document.createElement("div");
      interactivePreviewNode.className = "preview";
      intLine.appendChild(intLbl);
      intLine.appendChild(interactivePreviewNode);
      body.appendChild(intLine);
      const finLine = document.createElement("div");
      finLine.className = "line";
      const finLbl = document.createElement("label");
      finLbl.textContent = "\u0418\u0442\u043E\u0433\u043E\u0432\u044B\u0439 \u0442\u0435\u043A\u0441\u0442";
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
      cancelBtn.textContent = "\u041E\u0442\u043C\u0435\u043D\u0430 (Esc)";
      cancelBtn.addEventListener("click", closePreview);
      const insertBtn = document.createElement("button");
      insertBtn.type = "button";
      insertBtn.className = "btn primary";
      insertBtn.textContent = "\u0412\u0441\u0442\u0430\u0432\u0438\u0442\u044C";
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

  // src/runtime/index.js
  function startRuntime(getConfig, openSettingsFn) {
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
      const pattern = new RegExp("(?:^|\\s)(" + escapeRegex(cfg.triggerPrefix || "/") + "([a-zA-Z\u0430-\u044F\u0410-\u042F0-9_-]+))$");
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
      const singleRe = new RegExp("(?:^|\\s)(" + prefixRe + "([a-zA-Z\u0430-\u044F\u0410-\u042F0-9_-]*))$");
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
      const menu2 = getMenuState();
      if (menu2.open) {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          menu2.index = menu2.items.length ? (menu2.index + 1) % menu2.items.length : 0;
          renderMenuActiveOnly();
          return;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          menu2.index = menu2.items.length ? (menu2.index - 1 + menu2.items.length) % menu2.items.length : 0;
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

  // src/ui/settings/databaseTab.js
  function renderDatabaseTab(target, state, { onDirtyChange, onNavBadgeUpdate, notify }) {
    target.innerHTML = "";
    const draft = state.draft;
    const header = document.createElement("div");
    header.className = "te-section-title";
    header.innerHTML = `<span>\u0411\u0430\u0437\u0430 \u0434\u0430\u043D\u043D\u044B\u0445: \u043B\u044E\u0434\u0438 \u0438 \u0441\u043F\u0440\u0430\u0432\u043E\u0447\u043D\u0438\u043A\u0438</span><span class="te-muted">\u041F\u043E\u0434\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430: <code>{{\u043F\u043E\u043B\u0435}}</code> (\u0430\u043A\u0442\u0438\u0432\u043D\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C) \u0438\u043B\u0438 <code>{{\u043F\u043E\u043B\u0435:\u0442\u0435\u0433}}</code></span>`;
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
    addSetBtn.textContent = "+ \u0421\u043F\u0440\u0430\u0432\u043E\u0447\u043D\u0438\u043A";
    addSetBtn.addEventListener("click", () => {
      const idx = draft.recordSets.length + 1;
      const next = {
        id: "set-" + Date.now(),
        name: "\u0421\u043F\u0440\u0430\u0432\u043E\u0447\u043D\u0438\u043A " + idx,
        fields: [{ id: "rf-" + Date.now(), name: "\u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435" }],
        records: [],
        activeRecordId: ""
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
        return { kind: "people", name: "\u041B\u044E\u0434\u0438 (\u043F\u0440\u043E\u0444\u0438\u043B\u0438)" };
      }
      const found = draft.recordSets.find((s) => s.id === state.dbCat);
      if (found) return { kind: "set", set: found, name: found.name };
      state.dbCat = "people";
      return { kind: "people", name: "\u041B\u044E\u0434\u0438 (\u043F\u0440\u043E\u0444\u0438\u043B\u0438)" };
    }
    function renderCategoryBar() {
      seg.innerHTML = "";
      const peopleBtn = document.createElement("button");
      peopleBtn.type = "button";
      peopleBtn.className = state.dbCat === "people" ? "te-seg-btn active" : "te-seg-btn";
      peopleBtn.textContent = `\u{1F464} \u041B\u044E\u0434\u0438 (${draft.profiles.length})`;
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
        btn.textContent = `\u{1F5C2} ${s.name} (${s.records.length})`;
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
      addRecBtn.textContent = desc.kind === "people" ? "+ \u0427\u0435\u043B\u043E\u0432\u0435\u043A" : "+ \u0417\u0430\u043F\u0438\u0441\u044C";
      addRecBtn.addEventListener("click", () => {
        if (desc.kind === "people") {
          const next = { id: "prof-" + Date.now(), tag: "", name: "\u041D\u043E\u0432\u044B\u0439", surname: "", email: "", phone: "", company: "", position: "", fields: {} };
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
        renBtn.textContent = "\u041F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C";
        renBtn.addEventListener("click", () => {
          const name = window.prompt("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0441\u043F\u0440\u0430\u0432\u043E\u0447\u043D\u0438\u043A\u0430:", desc.set.name);
          if (name && name.trim()) {
            desc.set.name = name.trim();
            onDirtyChange();
            renderAll();
          }
        });
        const delSetBtn = document.createElement("button");
        delSetBtn.type = "button";
        delSetBtn.className = "te-btn sm danger";
        delSetBtn.textContent = "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0441\u043F\u0440\u0430\u0432\u043E\u0447\u043D\u0438\u043A";
        delSetBtn.addEventListener("click", () => {
          if (!window.confirm(`\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0441\u043F\u0440\u0430\u0432\u043E\u0447\u043D\u0438\u043A \xAB${desc.set.name}\xBB?`)) return;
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
        listEl.innerHTML = `<div class="te-muted" style="padding:12px">\u0417\u0430\u043F\u0438\u0441\u0435\u0439 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.</div>`;
      } else {
        records.forEach((rec) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = rec.id === state.dbRecId ? "te-item active" : "te-item";
          const label = desc.kind === "people" ? profileDisplayName(rec) : desc.set.fields.map((f) => rec.values[f.name]).find((v) => v && String(v).trim()) || rec.tag || "\u0411\u0435\u0437 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u044F";
          const tagBadge = rec.tag ? `<span class="te-tag-pill">:${escapeHtml(rec.tag)}</span>` : "";
          const activeMark = rec.id === activeId ? ` <span style="color:#22c55e;font-size:11px">\u2605 \u0430\u043A\u0442\u0438\u0432\u043D\u0430\u044F</span>` : "";
          btn.innerHTML = `<div class="te-item-body"><div class="te-item-title">${tagBadge}${escapeHtml(label)}${activeMark}</div></div>`;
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
        right.innerHTML = `<p class="te-muted">\u0421\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u0437\u0430\u043F\u0438\u0441\u044C \u0441\u043B\u0435\u0432\u0430 \u0434\u043B\u044F \u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u044F.</p>`;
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
      setActBtn.textContent = rec.id === activeId ? "\u2605 \u0410\u043A\u0442\u0438\u0432\u043D\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C" : "\u0421\u0434\u0435\u043B\u0430\u0442\u044C \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0439";
      setActBtn.addEventListener("click", () => {
        if (desc.kind === "people") draft.activeProfileId = rec.id;
        else desc.set.activeRecordId = rec.id;
        onDirtyChange();
        renderAll();
      });
      const delRecBtn = document.createElement("button");
      delRecBtn.type = "button";
      delRecBtn.className = "te-btn danger";
      delRecBtn.textContent = "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u044C";
      delRecBtn.addEventListener("click", () => {
        if (desc.kind === "people") {
          if (draft.profiles.length <= 1) {
            notify("\u041D\u0435\u043B\u044C\u0437\u044F \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u043F\u0440\u043E\u0444\u0438\u043B\u044C", "err");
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
      const tagRow = document.createElement("div");
      tagRow.innerHTML = `<label class="te-label">\u0422\u0435\u0433 \u0437\u0430\u043F\u0438\u0441\u0438 (\u0434\u043B\u044F \u0430\u0434\u0440\u0435\u0441\u0430\u0446\u0438\u0438 {{\u043F\u043E\u043B\u0435:\u0442\u0435\u0433}})</label><input id="db-tag" class="te-field" placeholder="ivan \u0438\u043B\u0438 client1" />`;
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
          ["name", "\u0418\u043C\u044F {{name}}"],
          ["surname", "\u0424\u0430\u043C\u0438\u043B\u0438\u044F {{surname}}"],
          ["email", "Email {{email}}"],
          ["phone", "\u0422\u0435\u043B\u0435\u0444\u043E\u043D {{phone}}"],
          ["company", "\u041A\u043E\u043C\u043F\u0430\u043D\u0438\u044F {{company}}"],
          ["position", "\u0414\u043E\u043B\u0436\u043D\u043E\u0441\u0442\u044C {{position}}"]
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
      const customList = desc.kind === "people" ? draft.profileFields : desc.set.fields;
      const customBox = document.createElement("div");
      customBox.className = "te-stack";
      customBox.innerHTML = `<div class="te-label" style="margin-top:6px">\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u043F\u043E\u043B\u044F</div>`;
      customList.forEach((f) => {
        const row = document.createElement("div");
        row.className = "te-grid-3";
        const lbl = document.createElement("span");
        lbl.innerHTML = `<code>{{${escapeHtml(f.name)}}}</code>`;
        const inp = document.createElement("input");
        inp.className = "te-field";
        inp.value = desc.kind === "people" ? rec.fields && rec.fields[f.name] || "" : rec.values && rec.values[f.name] || "";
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
        rmBtn.textContent = "\u2715";
        rmBtn.title = "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u043E\u043B\u0435 \u0438\u0437 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438";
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
      newFieldInp.placeholder = "\u041D\u043E\u0432\u043E\u0435 \u043F\u043E\u043B\u0435 (\u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440: telegram, inn, address)";
      const addFieldBtn = document.createElement("button");
      addFieldBtn.type = "button";
      addFieldBtn.className = "te-btn";
      addFieldBtn.textContent = "+ \u041F\u043E\u043B\u0435";
      addFieldBtn.addEventListener("click", () => {
        const clean = sanitizeProfileFieldName(newFieldInp.value);
        if (!clean) return;
        if (desc.kind === "people" && (profileBuiltinFields().includes(clean) || draft.profileFields.some((x) => x.name === clean))) {
          notify("\u0422\u0430\u043A\u043E\u0435 \u043F\u043E\u043B\u0435 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C", "err");
          return;
        }
        if (desc.kind === "set" && desc.set.fields.some((x) => x.name === clean)) {
          notify("\u0422\u0430\u043A\u043E\u0435 \u043F\u043E\u043B\u0435 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C", "err");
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

  // src/ui/settings/generalTab.js
  function cleanHotkey(raw) {
    return String(raw || "").trim().toLowerCase().replace(/\s+/g, "");
  }
  function attachHotkeyCapture(recBtn, inputEl, onChange) {
    let capturing = false;
    let cleanup = null;
    function stop() {
      capturing = false;
      recBtn.textContent = "\u0417\u0430\u043F\u0438\u0441\u0430\u0442\u044C";
      recBtn.classList.remove("primary");
      if (cleanup) {
        cleanup();
        cleanup = null;
      }
    }
    recBtn.addEventListener("click", () => {
      if (capturing) {
        stop();
        return;
      }
      capturing = true;
      recBtn.textContent = "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043A\u043B\u0430\u0432\u0438\u0448\u0438\u2026";
      recBtn.classList.add("primary");
      const onKey = (event) => {
        event.preventDefault();
        event.stopPropagation();
        const k = String(event.key || "");
        if (k === "Escape") {
          stop();
          return;
        }
        if (k === "Control" || k === "Shift" || k === "Alt" || k === "Meta") {
          return;
        }
        let letter = k.toLowerCase();
        const m = /^Key([A-Z])$/.exec(String(event.code || ""));
        if (m) letter = m[1].toLowerCase();
        if (!letter || letter.length > 12) return;
        const parts = [];
        if (event.ctrlKey || event.metaKey) parts.push("ctrl");
        if (event.altKey) parts.push("alt");
        if (event.shiftKey) parts.push("shift");
        parts.push(letter);
        inputEl.value = parts.join("+");
        onChange();
        stop();
      };
      window.addEventListener("keydown", onKey, true);
      cleanup = () => window.removeEventListener("keydown", onKey, true);
    });
  }
  function renderGeneralTab(target, state, { onDirtyChange, onRestored, notify }) {
    target.innerHTML = "";
    const draft = state.draft;
    const title = document.createElement("div");
    title.className = "te-section-title";
    title.textContent = "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u043F\u043E\u0432\u0435\u0434\u0435\u043D\u0438\u044F \u0438 \u0440\u0435\u0437\u0435\u0440\u0432\u043D\u044B\u0435 \u043A\u043E\u043F\u0438\u0438";
    target.appendChild(title);
    const grid = document.createElement("div");
    grid.className = "te-stack";
    target.appendChild(grid);
    const inputCard = document.createElement("div");
    inputCard.className = "te-card";
    inputCard.innerHTML = `<div class="te-ref-title">\u0422\u0440\u0438\u0433\u0433\u0435\u0440 \u0438 \u0432\u0441\u0442\u0430\u0432\u043A\u0430 \u0442\u0435\u043A\u0441\u0442\u0430</div>`;
    const row2 = document.createElement("div");
    row2.className = "te-grid-2";
    const prefixWrap = document.createElement("div");
    prefixWrap.innerHTML = `<label class="te-label">\u041F\u0440\u0435\u0444\u0438\u043A\u0441 \u0432\u044B\u0437\u043E\u0432\u0430 \u0442\u0435\u0433\u0430</label><input id="te-prefix" class="te-field" maxlength="4" placeholder="/" />`;
    const delayWrap = document.createElement("div");
    delayWrap.innerHTML = `<label class="te-label">\u0417\u0430\u0434\u0435\u0440\u0436\u043A\u0430 \u043F\u0435\u0447\u0430\u0442\u0438 (\u043C\u0441 \u043D\u0430 \u0441\u0438\u043C\u0432\u043E\u043B, 0 = \u043C\u0433\u043D\u043E\u0432\u0435\u043D\u043D\u043E)</label><input id="te-delay" type="number" min="0" max="200" class="te-field" />`;
    row2.appendChild(prefixWrap);
    row2.appendChild(delayWrap);
    inputCard.appendChild(row2);
    grid.appendChild(inputCard);
    const prefixEl = prefixWrap.querySelector("#te-prefix");
    const delayEl = delayWrap.querySelector("#te-delay");
    prefixEl.value = draft.triggerPrefix || "/";
    delayEl.value = String(Math.max(0, Number(draft.typingDelay) || 0));
    function syncGeneral() {
      draft.triggerPrefix = String(prefixEl.value || "/").trim() || "/";
      draft.typingDelay = Math.max(0, Number(delayEl.value) || 0);
      onDirtyChange();
    }
    prefixEl.addEventListener("input", syncGeneral);
    delayEl.addEventListener("input", syncGeneral);
    const hkCard = document.createElement("div");
    hkCard.className = "te-card";
    hkCard.innerHTML = `<div class="te-ref-title">\u0413\u043E\u0440\u044F\u0447\u0438\u0435 \u043A\u043B\u0430\u0432\u0438\u0448\u0438</div><p class="te-muted">\u041E\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u043F\u043E\u043B\u0435 \u043F\u0443\u0441\u0442\u044B\u043C, \u0447\u0442\u043E\u0431\u044B \u043E\u0442\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u0441\u043E\u0447\u0435\u0442\u0430\u043D\u0438\u0435.</p>`;
    const hkGrid = document.createElement("div");
    hkGrid.className = "te-grid-2";
    function makeHotkeyField(label, value, onUpdate) {
      const wrap = document.createElement("div");
      const lbl = document.createElement("label");
      lbl.className = "te-label";
      lbl.textContent = label;
      const row = document.createElement("div");
      row.className = "te-grid-3";
      const inp = document.createElement("input");
      inp.className = "te-field";
      inp.placeholder = "ctrl+shift+k";
      inp.value = value || "";
      const recBtn = document.createElement("button");
      recBtn.type = "button";
      recBtn.className = "te-btn";
      recBtn.textContent = "\u0417\u0430\u043F\u0438\u0441\u0430\u0442\u044C";
      const clrBtn = document.createElement("button");
      clrBtn.type = "button";
      clrBtn.className = "te-btn ghost";
      clrBtn.textContent = "\u2715";
      clrBtn.title = "\u041E\u0447\u0438\u0441\u0442\u0438\u0442\u044C";
      const preview = document.createElement("div");
      preview.className = "te-muted";
      preview.style.marginTop = "4px";
      const updatePreview = () => {
        const lblText2 = hotkeyLabel(inp.value);
        preview.textContent = lblText2 ? `\u0410\u043A\u0442\u0438\u0432\u043D\u043E: ${lblText2}` : "\u041E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u043E";
        onUpdate(cleanHotkey(inp.value));
        onDirtyChange();
      };
      inp.addEventListener("input", updatePreview);
      clrBtn.addEventListener("click", () => {
        inp.value = "";
        updatePreview();
      });
      attachHotkeyCapture(recBtn, inp, updatePreview);
      row.appendChild(inp);
      row.appendChild(recBtn);
      row.appendChild(clrBtn);
      wrap.appendChild(lbl);
      wrap.appendChild(row);
      wrap.appendChild(preview);
      const lblText = hotkeyLabel(inp.value);
      preview.textContent = lblText ? `\u0410\u043A\u0442\u0438\u0432\u043D\u043E: ${lblText}` : "\u041E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u043E";
      return wrap;
    }
    hkGrid.appendChild(
      makeHotkeyField("\u041C\u0435\u043D\u044E \u043F\u0430\u043F\u043E\u043A (\u0432 \u043F\u043E\u043B\u0435 \u0432\u0432\u043E\u0434\u0430)", draft.hotkeyMenu, (val) => {
        draft.hotkeyMenu = val;
      })
    );
    hkGrid.appendChild(
      makeHotkeyField("\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438", draft.hotkeySettings, (val) => {
        draft.hotkeySettings = val;
      })
    );
    hkCard.appendChild(hkGrid);
    grid.appendChild(hkCard);
    const bkpCard = document.createElement("div");
    bkpCard.className = "te-card";
    bkpCard.innerHTML = `<div class="te-ref-title">\u0420\u0435\u0437\u0435\u0440\u0432\u043D\u044B\u0435 \u043A\u043E\u043F\u0438\u0438 \u043A\u043E\u043D\u0444\u0438\u0433\u0430</div><p class="te-muted">\u0421\u043E\u0437\u0434\u0430\u044E\u0442\u0441\u044F \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438 \u043F\u0440\u0438 \u043A\u0430\u0436\u0434\u043E\u043C \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0438 (\u0445\u0440\u0430\u043D\u044F\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435 10 \u0432\u0435\u0440\u0441\u0438\u0439).</p>`;
    const backups = listBackups();
    if (!backups.length) {
      const empty = document.createElement("div");
      empty.className = "te-muted";
      empty.textContent = "\u041F\u043E\u043A\u0430 \u043D\u0435\u0442 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0445 \u0431\u044D\u043A\u0430\u043F\u043E\u0432.";
      bkpCard.appendChild(empty);
    } else {
      backups.forEach((stamp) => {
        const row = document.createElement("div");
        row.className = "te-backup-row";
        const label = document.createElement("span");
        label.className = "te-muted";
        label.style.color = "#e2e8f0";
        label.textContent = stamp.replace("T", " ").replace(/Z$/, "");
        const restoreBtn = document.createElement("button");
        restoreBtn.type = "button";
        restoreBtn.className = "te-btn sm";
        restoreBtn.textContent = "\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u0432 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A";
        restoreBtn.addEventListener("click", () => {
          try {
            const parsed = readBackupEntry(stamp);
            state.draft = parsed;
            state.selectedTemplateId = parsed.templates[0] ? parsed.templates[0].id : "";
            state.selectedVariableId = parsed.customVariables[0] ? parsed.customVariables[0].id : "";
            notify("\u0411\u044D\u043A\u0430\u043F \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D \u0432 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A. \u041D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C\xBB \u0434\u043B\u044F \u043F\u0440\u0438\u043C\u0435\u043D\u0435\u043D\u0438\u044F.", "ok");
            onRestored();
          } catch (error) {
            notify("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0431\u044D\u043A\u0430\u043F: " + error, "err");
          }
        });
        row.appendChild(label);
        row.appendChild(restoreBtn);
        bkpCard.appendChild(row);
      });
    }
    grid.appendChild(bkpCard);
    const dbgCard = document.createElement("div");
    dbgCard.className = "te-card";
    dbgCard.innerHTML = `<div class="te-ref-title">\u0414\u0438\u0430\u0433\u043D\u043E\u0441\u0442\u0438\u043A\u0430</div>`;
    const dbgRow = document.createElement("label");
    dbgRow.className = "te-row-gap";
    dbgRow.style.cursor = "pointer";
    const dbgCheck = document.createElement("input");
    dbgCheck.type = "checkbox";
    try {
      dbgCheck.checked = window.localStorage.getItem("textenter_debug") === "1";
    } catch {
      dbgCheck.checked = false;
    }
    dbgCheck.addEventListener("change", () => {
      try {
        if (dbgCheck.checked) window.localStorage.setItem("textenter_debug", "1");
        else window.localStorage.removeItem("textenter_debug");
        notify(dbgCheck.checked ? "\u041B\u043E\u0433\u0438 [TextEnter] \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u044B \u0432 \u043A\u043E\u043D\u0441\u043E\u043B\u0438" : "\u041B\u043E\u0433\u0438 \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u044B", "ok");
      } catch {
      }
    });
    const dbgTxt = document.createElement("span");
    dbgTxt.className = "te-muted";
    dbgTxt.textContent = "\u0412\u043A\u043B\u044E\u0447\u0438\u0442\u044C \u043F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0435 \u043B\u043E\u0433\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u0435 [TextEnter] \u0432 \u043A\u043E\u043D\u0441\u043E\u043B\u044C \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430";
    dbgRow.appendChild(dbgCheck);
    dbgRow.appendChild(dbgTxt);
    dbgCard.appendChild(dbgRow);
    grid.appendChild(dbgCard);
  }

  // src/ui/settings/helpTab.js
  var HELP_CARDS = [
    {
      title: "\u0414\u0430\u0442\u044B \u0438 \u0432\u0440\u0435\u043C\u044F",
      note: "\u0412 \u043E\u043A\u043D\u0435 \u0432\u0441\u0442\u0430\u0432\u043A\u0438 \u043C\u043E\u0436\u043D\u043E \u0432\u044B\u0431\u0440\u0430\u0442\u044C \u043B\u044E\u0431\u0443\u044E \u0434\u0430\u0442\u0443/\u0432\u0440\u0435\u043C\u044F \u2014 \u0432\u0441\u0435 \u0441\u0434\u0432\u0438\u0433\u0438 \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u0430\u044E\u0442\u0441\u044F \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438.",
      rows: [
        ["{{date}}", "\u0422\u0435\u043A\u0443\u0449\u0430\u044F \u0434\u0430\u0442\u0430 (\u043C\u043E\u0436\u043D\u043E \u043C\u0435\u043D\u044F\u0442\u044C \u043F\u0440\u0438 \u0432\u0441\u0442\u0430\u0432\u043A\u0435), \u0444\u043E\u0440\u043C\u0430\u0442 \u0414\u0414.\u041C\u041C.\u0413\u0413\u0413\u0413"],
        ["{{date+3}} / {{date-2}}", "\u0421\u0434\u0432\u0438\u0433 \u0432 \u0434\u043D\u044F\u0445 \u043E\u0442 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0439 \u0434\u0430\u0442\u044B"],
        ['{{date("\u0414\u0430\u0442\u0430 \u0432\u044B\u0435\u0437\u0434\u0430")}}', "\u041E\u0442\u0434\u0435\u043B\u044C\u043D\u0430\u044F \u043D\u0435\u0437\u0430\u0432\u0438\u0441\u0438\u043C\u0430\u044F \u0434\u0430\u0442\u0430 \u0441 \u043F\u043E\u0434\u043F\u0438\u0441\u044C\u044E \u0432 \u043E\u043A\u043D\u0435 \u0432\u0441\u0442\u0430\u0432\u043A\u0438"],
        ["{{date2+7}}", "\u0412\u0442\u043E\u0440\u0430\u044F \u043D\u0435\u0437\u0430\u0432\u0438\u0441\u0438\u043C\u0430\u044F \u0434\u0430\u0442\u0430 \u0432 \u043E\u0434\u043D\u043E\u043C \u0448\u0430\u0431\u043B\u043E\u043D\u0435 (\u0434\u043E 9)"],
        ["{{datetoday}} / {{datetoday+3}}", "\u0412\u0441\u0435\u0433\u0434\u0430 \u0441\u0435\u0433\u043E\u0434\u043D\u044F\u0448\u043D\u044F\u044F \u0434\u0430\u0442\u0430 (\u0431\u0435\u0437 \u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u044F \u043F\u0440\u0438 \u0432\u0441\u0442\u0430\u0432\u043A\u0435)"],
        ["{{time}} / {{time+2}}", "\u0422\u0435\u043A\u0443\u0449\u0435\u0435 \u0432\u0440\u0435\u043C\u044F \u0427\u0427:\u041C\u041C \u0441\u043E \u0441\u0434\u0432\u0438\u0433\u043E\u043C \u0432 \u0447\u0430\u0441\u0430\u0445"],
        ["{{timetoday}}", "\u0412\u0441\u0435\u0433\u0434\u0430 \u0442\u0435\u043A\u0443\u0449\u0435\u0435 \u0432\u0440\u0435\u043C\u044F"]
      ]
    },
    {
      title: "\u041F\u0440\u043E\u0444\u0438\u043B\u0438 \u0438 \u0431\u0430\u0437\u0430 \u0434\u0430\u043D\u043D\u044B\u0445",
      note: "\u041F\u043E\u043B\u044F \u0431\u0435\u0440\u0443\u0442\u0441\u044F \u0438\u0437 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0439 \u0437\u0430\u043F\u0438\u0441\u0438 \u0432\u043E \u0432\u043A\u043B\u0430\u0434\u043A\u0435 \xAB\u0411\u0430\u0437\u0430 \u0434\u0430\u043D\u043D\u044B\u0445\xBB \u0438\u043B\u0438 \u043F\u043E \u0442\u0435\u0433\u0443.",
      rows: [
        ["{{name}} {{surname}} {{fullname}}", "\u0418\u043C\u044F, \u0444\u0430\u043C\u0438\u043B\u0438\u044F, \u043F\u043E\u043B\u043D\u043E\u0435 \u0438\u043C\u044F \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0433\u043E \u043F\u0440\u043E\u0444\u0438\u043B\u044F"],
        ["{{email}} {{phone}} {{company}} {{position}}", "\u041A\u043E\u043D\u0442\u0430\u043A\u0442\u044B \u0438 \u0434\u043E\u043B\u0436\u043D\u043E\u0441\u0442\u044C \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0433\u043E \u043F\u0440\u043E\u0444\u0438\u043B\u044F"],
        ["{{name:ivan}} / {{phone:ivan}}", "\u041F\u043E\u043B\u0435 \u043A\u043E\u043D\u043A\u0440\u0435\u0442\u043D\u043E\u0439 \u0437\u0430\u043F\u0438\u0441\u0438 \u043F\u043E \u0435\u0451 \u0442\u0435\u0433\u0443 (\u043B\u044E\u0434\u0438 \u0438\u043B\u0438 \u0441\u043F\u0440\u0430\u0432\u043E\u0447\u043D\u0438\u043A)"],
        ["{{telegram}}", "\u041F\u0440\u043E\u0438\u0437\u0432\u043E\u043B\u044C\u043D\u043E\u0435 \u043F\u043E\u043B\u0435 \u0438\u0437 \u0431\u0430\u0437\u044B \u0434\u0430\u043D\u043D\u044B\u0445 (\u0431\u0435\u0437 \u0443\u043A\u0430\u0437\u0430\u043D\u0438\u044F \u0442\u0435\u0433\u0430 \u2014 \u0430\u043A\u0442\u0438\u0432\u043D\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C)"],
        ["{{\u0443\u0441\u043B\u0443\u0433\u0430:#}}", "\u0412\u044B\u043F\u0430\u0434\u0430\u044E\u0449\u0438\u0439 \u0441\u043F\u0438\u0441\u043E\u043A \u0432\u0441\u0435\u0445 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0439 \u043F\u043E\u043B\u044F \u043F\u0440\u0438 \u0432\u0441\u0442\u0430\u0432\u043A\u0435"],
        ["{{\u0442\u043E\u0432\u0430\u0440:#g1}} \u0438 {{\u0446\u0435\u043D\u0430:#g1}}", "\u0421\u0432\u044F\u0437\u0430\u043D\u043D\u044B\u0439 \u0432\u044B\u0431\u043E\u0440: \u0432\u044B\u0431\u043E\u0440 \u043E\u0434\u043D\u043E\u0439 \u0437\u0430\u043F\u0438\u0441\u0438 \u0437\u0430\u043F\u043E\u043B\u043D\u044F\u0435\u0442 \u0432\u0441\u0435 \u043F\u043E\u043B\u044F \u0433\u0440\u0443\u043F\u043F\u044B #g1"]
      ]
    },
    {
      title: "\u0412\u044B\u0431\u043E\u0440\u043A\u0438, \u0442\u0435\u043A\u0441\u0442 \u0438 \u0444\u043E\u0440\u043C\u0443\u043B\u044B",
      note: "\u0421\u043B\u0443\u0447\u0430\u0439\u043D\u044B\u0439 \u0432\u044B\u0431\u043E\u0440, \u0440\u0443\u0447\u043D\u043E\u0439 \u0432\u0432\u043E\u0434 \u043F\u0440\u0438 \u0432\u0441\u0442\u0430\u0432\u043A\u0435 \u0438 \u043C\u0430\u0442\u0435\u043C\u0430\u0442\u0438\u043A\u0430.",
      rows: [
        ["[[\u041F\u0440\u0438\u0432\u0435\u0442|\u0414\u043E\u0431\u0440\u044B\u0439 \u0434\u0435\u043D\u044C|\u0417\u0434\u0440\u0430\u0432\u0441\u0442\u0432\u0443\u0439\u0442\u0435]]", "\u0421\u043B\u0443\u0447\u0430\u0439\u043D\u044B\u0439 \u0432\u0430\u0440\u0438\u0430\u043D\u0442 \u0442\u0435\u043A\u0441\u0442\u0430 \u043F\u0440\u0438 \u043A\u0430\u0436\u0434\u043E\u0439 \u0432\u0441\u0442\u0430\u0432\u043A\u0435"],
        ["{{pick:\u0432\u0430\u0440\u0438\u0430\u043D\u0442 1|\u0432\u0430\u0440\u0438\u0430\u043D\u0442 2}}", "\u0421\u043B\u0443\u0447\u0430\u0439\u043D\u044B\u0439 \u0432\u0430\u0440\u0438\u0430\u043D\u0442 (\u0444\u0443\u043D\u043A\u0446\u0438\u044F)"],
        ['{{text}} / {{text("\u041A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439")}}', "\u041E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E\u0435 \u043F\u043E\u043B\u0435 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u0433\u043E \u0432\u0432\u043E\u0434\u0430 \u0432 \u043E\u043A\u043D\u0435 \u0432\u0441\u0442\u0430\u0432\u043A\u0438"],
        ["{{calc:summa*0.2}}", "\u041C\u0430\u0442\u0435\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u043E\u0435 \u0432\u044B\u0440\u0430\u0436\u0435\u043D\u0438\u0435 (+ - * / % \u0438 \u0441\u043A\u043E\u0431\u043A\u0438) \u0441 \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u044B\u043C\u0438"],
        ["{{upper:\u0442\u0435\u043A\u0441\u0442}} / {{lower:\u0422\u0415\u041A\u0421\u0422}}", "\u041F\u0440\u0435\u043E\u0431\u0440\u0430\u0437\u043E\u0432\u0430\u043D\u0438\u0435 \u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0430"]
      ]
    },
    {
      title: "\u041A\u0430\u043A \u0432\u044B\u0437\u044B\u0432\u0430\u0442\u044C \u0448\u0430\u0431\u043B\u043E\u043D\u044B",
      note: "\u0420\u0430\u0431\u043E\u0442\u0430\u0435\u0442 \u0432 \u043B\u044E\u0431\u044B\u0445 \u0442\u0435\u043A\u0441\u0442\u043E\u0432\u044B\u0445 \u043F\u043E\u043B\u044F\u0445, textarea \u0438 rich-\u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440\u0430\u0445.",
      rows: [
        ["/\u0442\u0435\u0433 + \u041F\u0440\u043E\u0431\u0435\u043B / Tab / Enter", "\u041C\u0433\u043D\u043E\u0432\u0435\u043D\u043D\u0430\u044F \u0432\u0441\u0442\u0430\u0432\u043A\u0430 \u0448\u0430\u0431\u043B\u043E\u043D\u0430 \u043F\u043E \u0442\u0435\u0433\u0443"],
        ["/\u0447\u0430\u0441\u0442\u044C_\u0442\u0435\u0433\u0430", "\u041E\u0442\u043A\u0440\u044B\u0432\u0430\u0435\u0442 \u043C\u0435\u043D\u044E \u043F\u043E\u0438\u0441\u043A\u0430 \u043F\u043E \u0442\u0435\u0433\u0443, \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u044E \u0438 \u0441\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u043C\u0443"],
        ["//", "\u041E\u0442\u043A\u0440\u044B\u0432\u0430\u0435\u0442 \u0434\u0435\u0440\u0435\u0432\u043E \u043F\u0430\u043F\u043E\u043A \u0441 \u0448\u0430\u0431\u043B\u043E\u043D\u0430\u043C\u0438"],
        ["Ctrl+Shift+K", "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043C\u0435\u043D\u044E \u043F\u0430\u043F\u043E\u043A \u0432 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u043C \u043F\u043E\u043B\u0435 (\u043D\u0430\u0441\u0442\u0440\u0430\u0438\u0432\u0430\u0435\u0442\u0441\u044F)"],
        ["Ctrl+Shift+L", "\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443 \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043A (\u043D\u0430\u0441\u0442\u0440\u0430\u0438\u0432\u0430\u0435\u0442\u0441\u044F)"]
      ]
    }
  ];
  function renderHelpTab(target, notify) {
    target.innerHTML = "";
    const header = document.createElement("div");
    header.className = "te-section-title";
    header.innerHTML = `<span>\u0421\u043F\u0440\u0430\u0432\u043A\u0430 \u043F\u043E \u0441\u0438\u043D\u0442\u0430\u043A\u0441\u0438\u0441\u0443</span><span class="te-muted">\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u043B\u044E\u0431\u0443\u044E \u043A\u043E\u043D\u0441\u0442\u0440\u0443\u043A\u0446\u0438\u044E, \u0447\u0442\u043E\u0431\u044B \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C</span>`;
    target.appendChild(header);
    const search = document.createElement("input");
    search.type = "search";
    search.className = "te-field";
    search.placeholder = "\u041F\u043E\u0438\u0441\u043A \u043F\u043E \u0441\u043F\u0440\u0430\u0432\u043A\u0435 (\u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440: date, calc, #, //)...";
    search.style.marginBottom = "14px";
    target.appendChild(search);
    const grid = document.createElement("div");
    grid.className = "te-stack";
    target.appendChild(grid);
    function renderCards(filter) {
      grid.innerHTML = "";
      const q = String(filter || "").trim().toLowerCase();
      HELP_CARDS.forEach((card) => {
        const rows = q ? card.rows.filter(([code, desc]) => code.toLowerCase().includes(q) || desc.toLowerCase().includes(q)) : card.rows;
        if (!rows.length) return;
        const el = document.createElement("div");
        el.className = "te-ref-card";
        const title = document.createElement("div");
        title.className = "te-ref-title";
        title.textContent = card.title;
        const note = document.createElement("div");
        note.className = "te-muted";
        note.style.marginBottom = "8px";
        note.textContent = card.note;
        el.appendChild(title);
        el.appendChild(note);
        rows.forEach(([code, desc]) => {
          const row = document.createElement("div");
          row.className = "te-ref-row";
          const codeEl = document.createElement("code");
          codeEl.textContent = code;
          codeEl.title = "\u041D\u0430\u0436\u043C\u0438\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C";
          codeEl.addEventListener("click", () => {
            copyTextToClipboard(code);
            notify(`\u0421\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u043E: ${code}`, "ok");
          });
          const descEl = document.createElement("span");
          descEl.className = "d";
          descEl.textContent = desc;
          row.appendChild(codeEl);
          row.appendChild(descEl);
          el.appendChild(row);
        });
        grid.appendChild(el);
      });
    }
    search.addEventListener("input", () => renderCards(search.value));
    renderCards("");
  }

  // src/ui/settings/state.js
  var UI_STATE_KEY = "textenter_settings_ui_v1";
  var DRAFT_SAVE_KEY = "textenter_draft_autosave_v1";
  function createSettingsState(initialConfig) {
    const draft = normalize(JSON.parse(JSON.stringify(initialConfig)));
    const state = {
      draft,
      savedSnapshot: JSON.stringify(initialConfig),
      activeTab: "templates",
      selectedTemplateId: draft.templates[0] ? draft.templates[0].id : "",
      selectedVariableId: draft.customVariables[0] ? draft.customVariables[0].id : "",
      templateSearch: "",
      collapsedFolders: {},
      selectedIds: {},
      dbCat: "people",
      dbRecId: draft.activeProfileId || (draft.profiles[0] ? draft.profiles[0].id : ""),
      folderModal: "",
      autosaveStatus: ""
    };
    try {
      const rawUi = safeGet(UI_STATE_KEY, "");
      if (rawUi) {
        const ui = JSON.parse(rawUi);
        if (ui && typeof ui === "object") {
          if (["templates", "variables", "general", "settings", "help"].includes(ui.tab)) {
            state.activeTab = ui.tab;
          }
          if (ui.tplId && draft.templates.some((t) => t.id === ui.tplId)) {
            state.selectedTemplateId = ui.tplId;
          }
          if (ui.varId && draft.customVariables.some((v) => v.id === ui.varId)) {
            state.selectedVariableId = ui.varId;
          }
        }
      }
    } catch {
    }
    return state;
  }
  function isDraftDirty(state) {
    try {
      return JSON.stringify(normalize(state.draft)) !== state.savedSnapshot;
    } catch {
      return true;
    }
  }
  function persistUiState(state) {
    try {
      safeSet(
        UI_STATE_KEY,
        JSON.stringify({
          tab: state.activeTab,
          tplId: state.selectedTemplateId,
          varId: state.selectedVariableId
        })
      );
    } catch {
    }
  }
  function saveDraftAutosave(state) {
    if (!isDraftDirty(state)) return false;
    try {
      safeSet(
        DRAFT_SAVE_KEY,
        JSON.stringify({
          savedAt: Date.now(),
          draft: normalize(state.draft)
        })
      );
      const d = /* @__PURE__ */ new Date();
      const pad2 = (n) => n < 10 ? "0" + n : String(n);
      state.autosaveStatus = `\u0427\u0435\u0440\u043D\u043E\u0432\u0438\u043A \u0430\u0432\u0442\u043E\u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D \u0432 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
      return true;
    } catch {
      return false;
    }
  }
  function clearDraftAutosave() {
    try {
      safeSet(DRAFT_SAVE_KEY, "");
    } catch {
    }
  }
  function readDraftAutosave(state) {
    try {
      const raw = safeGet(DRAFT_SAVE_KEY, "");
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (!saved || !saved.draft) return null;
      if (JSON.stringify(normalize(saved.draft)) === state.savedSnapshot) {
        clearDraftAutosave();
        return null;
      }
      return saved;
    } catch {
      return null;
    }
  }

  // src/ui/settings/styles.js
  var SETTINGS_CSS = `
:host, #te-root {
  --bg-app: #090c12;
  --bg-surface: #0f141e;
  --bg-elevated: #151c2a;
  --bg-input: #0a0e16;
  --bg-hover: rgba(148, 163, 184, 0.08);
  --border: rgba(148, 163, 184, 0.14);
  --border-strong: rgba(148, 163, 184, 0.24);
  --text: #e2e8f0;
  --text-muted: #94a3b8;
  --text-dim: #64748b;
  --accent: #6366f1;
  --accent-hover: #4f46e5;
  --accent-soft: rgba(99, 102, 241, 0.14);
  --ok: #22c55e;
  --warn: #f59e0b;
  --danger: #ef4444;
  --radius: 12px;
  --radius-sm: 8px;
  font-family: Inter, 'Segoe UI', system-ui, -apple-system, sans-serif;
  color: var(--text);
}

*, *::before, *::after { box-sizing: border-box; }
h1, h2, h3, p { margin: 0; }
button, input, textarea, select { font-family: inherit; }

#te-root {
  min-height: 100vh;
  background: var(--bg-app);
  padding: 20px 24px 48px;
}

.te-shell {
  max-width: 1400px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Header */
.te-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  padding: 14px 18px;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}
.te-brand { display: flex; flex-direction: column; gap: 3px; }
.te-brand h1 { font-size: 18px; font-weight: 700; letter-spacing: -0.01em; color: #f8fafc; display: flex; align-items: center; gap: 8px; }
.te-brand h1 span { color: #818cf8; }
.te-brand-sub { font-size: 12px; color: var(--text-muted); display: flex; align-items: center; gap: 10px; }
.te-autosave { color: var(--text-dim); font-size: 12px; }
.te-header-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }

/* Buttons */
.te-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: var(--text);
  border-radius: var(--radius-sm);
  padding: 7px 12px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, transform 0.05s;
}
.te-btn:hover { border-color: var(--accent); background: #1b2436; }
.te-btn:active { transform: translateY(1px); }
.te-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; }
.te-btn.primary:hover { background: var(--accent-hover); border-color: var(--accent-hover); }
.te-btn.primary.dirty { box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.55); }
.te-btn.danger { border-color: rgba(239, 68, 68, 0.4); color: #fca5a5; background: rgba(127, 29, 29, 0.2); }
.te-btn.danger:hover { border-color: var(--danger); background: rgba(127, 29, 29, 0.38); }
.te-btn.sm { padding: 4px 9px; font-size: 11px; }
.te-btn.ghost { background: transparent; border-color: transparent; color: var(--text-muted); }
.te-btn.ghost:hover { background: var(--bg-hover); color: var(--text); border-color: transparent; }

/* Layout */
.te-layout {
  display: grid;
  grid-template-columns: 230px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.te-nav {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  position: sticky;
  top: 16px;
}

.te-nav-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-muted);
  border-radius: var(--radius-sm);
  padding: 9px 12px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.te-nav-btn:hover { background: var(--bg-hover); color: var(--text); }
.te-nav-btn.active {
  background: var(--accent-soft);
  border-color: rgba(99, 102, 241, 0.4);
  color: #fff;
  font-weight: 600;
}
.te-badge {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.14);
  color: var(--text-muted);
}
.te-nav-btn.active .te-badge { background: rgba(99, 102, 241, 0.3); color: #c7d2fe; }

.te-content {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px;
  min-width: 0;
}

/* Inputs & Form controls */
.te-field {
  display: block;
  width: 100%;
  border: 1px solid var(--border-strong);
  background: var(--bg-input);
  color: var(--text);
  border-radius: var(--radius-sm);
  padding: 8px 11px;
  font-size: 13px;
  outline: none;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.te-field:focus { border-color: var(--accent); box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2); }
select.te-field { appearance: auto; }
textarea.te-field { resize: vertical; line-height: 1.55; }

.te-label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-bottom: 5px;
}

.te-section-title {
  font-size: 14px;
  font-weight: 600;
  color: #f8fafc;
  margin-bottom: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.te-muted { color: var(--text-muted); font-size: 12px; line-height: 1.55; }

/* Grid helpers */
.te-split { display: grid; grid-template-columns: 330px minmax(0, 1fr); gap: 16px; align-items: start; }
.te-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.te-grid-3 { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; align-items: center; }
.te-stack { display: flex; flex-direction: column; gap: 10px; }
.te-row-gap { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

.te-panel {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 14px;
  background: #0c1018;
  min-width: 0;
}

/* Lists & Folder tree */
.te-list {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  max-height: 540px;
  overflow: auto;
  background: var(--bg-input);
  padding: 4px;
}
.te-folder-head {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  border: 1px solid transparent;
  background: var(--bg-elevated);
  color: var(--text);
  border-radius: 7px;
  padding: 6px 9px;
  margin: 4px 0 2px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}
.te-folder-head:hover { border-color: var(--accent); }
.te-folder-head .chev { color: #818cf8; width: 12px; font-size: 10px; }
.te-folder-head .cnt { margin-left: auto; color: var(--text-dim); font-weight: 400; font-size: 11px; }

.te-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  padding: 7px 9px;
  border-radius: 7px;
  cursor: pointer;
  text-align: left;
  transition: background 0.12s;
}
.te-item:hover { background: var(--bg-hover); }
.te-item.active { background: var(--accent-soft); border-color: rgba(99, 102, 241, 0.35); }
.te-item-body { flex: 1; min-width: 0; }
.te-item-title { font-size: 13px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.te-item-sub { font-size: 11px; color: var(--text-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.te-tag-pill {
  display: inline-block;
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 11px;
  color: #818cf8;
  background: rgba(99, 102, 241, 0.12);
  padding: 0 5px;
  border-radius: 4px;
  margin-right: 5px;
}
.te-droptarget { outline: 2px dashed var(--accent) !important; outline-offset: -2px; }

/* Token chips & preview */
.te-token-bar { display: flex; gap: 6px; flex-wrap: wrap; }
.te-token-btn {
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: #c7d2fe;
  border-radius: 6px;
  padding: 3px 8px;
  font-size: 11px;
  cursor: pointer;
}
.te-token-btn:hover { border-color: var(--accent); }

.te-tokparse { display: flex; gap: 6px; flex-wrap: wrap; }
.te-tok {
  display: inline-block;
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 11px;
  border: 1px solid var(--border-strong);
  background: var(--bg-elevated);
  color: #dbeafe;
  font-family: ui-monospace, Menlo, Consolas, monospace;
}
.te-tok.date { border-color: #6366f1; color: #c7d2fe; }
.te-tok.time { border-color: #0891b2; color: #a5f3fc; }
.te-tok.custom { border-color: #d97706; color: #fcd34d; }
.te-tok.func { border-color: #9333ea; color: #e9d5ff; }
.te-tok.builtin { border-color: #16a34a; color: #bbf7d0; }
.te-tok.bad { border-color: #ef4444; color: #fca5a5; }

.te-preview-box {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: #080b10;
  padding: 12px;
}
.te-preview-text {
  white-space: pre-wrap;
  min-height: 54px;
  color: #e2e8f0;
  font-size: 13px;
  line-height: 1.6;
}

/* Issues & banners */
.te-banner {
  border: 1px solid rgba(245, 158, 11, 0.35);
  background: rgba(245, 158, 11, 0.08);
  border-radius: var(--radius-sm);
  padding: 10px 12px;
  margin-bottom: 12px;
}
.te-banner.danger {
  border-color: rgba(239, 68, 68, 0.35);
  background: rgba(239, 68, 68, 0.08);
}
.te-issue-btn {
  background: none;
  border: 0;
  color: #fdba74;
  font-size: 12px;
  cursor: pointer;
  text-align: left;
  display: block;
  padding: 2px 0;
}
.te-issue-btn:hover { text-decoration: underline; }

/* Autocomplete suggest */
.te-suggest {
  position: absolute;
  z-index: 60;
  min-width: 260px;
  max-width: 380px;
  max-height: 240px;
  overflow: auto;
  border: 1px solid var(--accent);
  border-radius: 10px;
  background: var(--bg-surface);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.6);
  padding: 4px;
}
.te-suggest button {
  display: block;
  width: 100%;
  text-align: left;
  border: 0;
  background: transparent;
  color: var(--text);
  padding: 7px 9px;
  border-radius: 7px;
  cursor: pointer;
  font-size: 12px;
  font-family: ui-monospace, Menlo, Consolas, monospace;
}
.te-suggest button.active, .te-suggest button:hover { background: var(--bg-elevated); }
.te-suggest button small { display: block; color: var(--text-muted); font-size: 11px; font-family: inherit; }

/* Modals */
.te-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  background: rgba(0, 0, 0, 0.65);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.te-modal {
  background: var(--bg-surface);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius);
  padding: 18px;
  max-width: 480px;
  width: 100%;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* Segmented control */
.te-segmented {
  display: inline-flex;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 3px;
  gap: 3px;
  flex-wrap: wrap;
}
.te-seg-btn {
  border: 0;
  background: transparent;
  color: var(--text-muted);
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.te-seg-btn.active { background: var(--accent); color: #fff; }

/* Help & Ref cards */
.te-ref-card {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 14px;
  background: #0c1018;
}
.te-ref-title { font-weight: 600; font-size: 13px; color: #f8fafc; margin-bottom: 4px; }
.te-ref-row { display: flex; gap: 10px; padding: 4px 0; align-items: baseline; }
.te-ref-row code {
  flex: 0 0 auto;
  cursor: pointer;
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  padding: 2px 7px;
  border-radius: 6px;
  color: #c7d2fe;
  font-size: 12px;
}
.te-ref-row code:hover { border-color: var(--accent); }
.te-ref-row .d { color: var(--text-muted); font-size: 12px; }

/* Cards & Backups */
.te-card {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 14px;
  background: #0c1018;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.te-backup-row {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 9px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  background: var(--bg-input);
}

code {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  padding: 1px 5px;
  border-radius: 5px;
  color: #c7d2fe;
  font-size: 12px;
}

@media (max-width: 960px) {
  .te-layout { grid-template-columns: 1fr; }
  .te-nav { position: static; flex-direction: row; flex-wrap: wrap; }
  .te-nav-btn { width: auto; }
  .te-split { grid-template-columns: 1fr; }
  .te-grid-2 { grid-template-columns: 1fr; }
}
`;

  // src/ui/settings/templatesTab.js
  function renderTemplatesTab(target, state, { onDirtyChange, onNavBadgeUpdate, notify }) {
    target.innerHTML = "";
    const draft = state.draft;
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
      head.textContent = `\u26A0 \u041F\u0440\u043E\u0431\u043B\u0435\u043C \u0432 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A\u0435: ${allIssues.length} (\u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u0435 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u043E, \u043D\u043E \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435)`;
      box.appendChild(head);
      allIssues.slice(0, 8).forEach((issue) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "te-issue-btn";
        btn.textContent = `\u2022 ${issue.tplName}: ${issue.msg}`;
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
        more.textContent = `\u2026\u0438 \u0435\u0449\u0451 ${allIssues.length - 8}`;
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
    const topActions = document.createElement("div");
    topActions.className = "te-row-gap";
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "te-btn primary";
    addBtn.textContent = "+ \u0428\u0430\u0431\u043B\u043E\u043D";
    const dupBtn = document.createElement("button");
    dupBtn.type = "button";
    dupBtn.className = "te-btn";
    dupBtn.textContent = "\u0414\u0443\u0431\u043B\u0438\u0440\u043E\u0432\u0430\u0442\u044C";
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "te-btn danger";
    delBtn.textContent = "\u0423\u0434\u0430\u043B\u0438\u0442\u044C";
    const newFolderBtn = document.createElement("button");
    newFolderBtn.type = "button";
    newFolderBtn.className = "te-btn sm";
    newFolderBtn.textContent = "+ \u041F\u0430\u043F\u043A\u0430";
    const fixTagsBtn = document.createElement("button");
    fixTagsBtn.type = "button";
    fixTagsBtn.className = "te-btn sm";
    fixTagsBtn.textContent = "\u{1F6E0} \u0422\u0435\u0433\u0438";
    fixTagsBtn.title = "\u041F\u043E\u0447\u0438\u0441\u0442\u0438\u0442\u044C \u043C\u0443\u0441\u043E\u0440 \u0432 \u0442\u0435\u0433\u0430\u0445 \u0438 \u0440\u0430\u0437\u0432\u0435\u0441\u0442\u0438 \u0434\u0443\u0431\u043B\u0438";
    topActions.append(addBtn, dupBtn, delBtn, newFolderBtn, fixTagsBtn);
    leftPanel.appendChild(topActions);
    const searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.className = "te-field";
    searchInput.placeholder = "\u041F\u043E\u0438\u0441\u043A \u043F\u043E \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u044E, \u0442\u0435\u0433\u0443, \u0442\u0435\u043A\u0441\u0442\u0443 \u0438\u043B\u0438 \u043F\u0430\u043F\u043A\u0435\u2026";
    searchInput.value = state.templateSearch || "";
    searchInput.addEventListener("input", () => {
      state.templateSearch = searchInput.value;
      renderTree();
    });
    leftPanel.appendChild(searchInput);
    const bulkMount = document.createElement("div");
    leftPanel.appendChild(bulkMount);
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
      lbl.textContent = `\u0412\u044B\u0431\u0440\u0430\u043D\u043E: ${ids.length}`;
      const moveSel = document.createElement("select");
      moveSel.className = "te-field";
      moveSel.style.width = "auto";
      moveSel.style.padding = "4px 8px";
      moveSel.style.fontSize = "11px";
      const defOpt = document.createElement("option");
      defOpt.value = "";
      defOpt.textContent = "\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u0432 \u043F\u0430\u043F\u043A\u0443\u2026";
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
      delSelBtn.textContent = "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0435";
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
      clrBtn.textContent = "\u0421\u043D\u044F\u0442\u044C";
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
      const curDomains = draft.folderDomains && draft.folderDomains[folder] || [];
      modal.innerHTML = `<div class="te-section-title" style="margin:0">\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u043F\u0430\u043F\u043A\u0438 \xAB${escapeHtml(folder)}\xBB</div><div class="te-grid-2"><div><label class="te-label">\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435</label><input id="fm-name" class="te-field" /></div><div><label class="te-label">\u0418\u043A\u043E\u043D\u043A\u0430 (\u044D\u043C\u043E\u0434\u0437\u0438)</label><input id="fm-icon" class="te-field" maxlength="4" placeholder="\u{1F4C1}" /></div></div><div class="te-grid-2"><div><label class="te-label">\u041F\u043E\u0432\u0435\u0434\u0435\u043D\u0438\u0435 \u0432 \u0441\u043F\u0438\u0441\u043A\u0435</label><select id="fm-pref" class="te-field"><option value="default">\u041F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E</option><option value="always_open">\u0412\u0441\u0435\u0433\u0434\u0430 \u0440\u0430\u0441\u043A\u0440\u044B\u0442\u0430</option><option value="always_collapsed">\u0412\u0441\u0435\u0433\u0434\u0430 \u0441\u0432\u0451\u0440\u043D\u0443\u0442\u0430</option></select></div><div><label class="te-label">\u0420\u0435\u0436\u0438\u043C \u0434\u043E\u043C\u0435\u043D\u043E\u0432</label><select id="fm-dmode" class="te-field"><option value="all">\u041D\u0430 \u0432\u0441\u0435\u0445 \u0441\u0430\u0439\u0442\u0430\u0445</option><option value="only">\u0422\u043E\u043B\u044C\u043A\u043E \u043D\u0430 \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u044B\u0445</option><option value="except">\u041D\u0430 \u0432\u0441\u0435\u0445, \u043A\u0440\u043E\u043C\u0435 \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u044B\u0445</option></select></div></div><div><label class="te-label">\u0414\u043E\u043C\u0435\u043D\u044B (\u0447\u0435\u0440\u0435\u0437 \u0437\u0430\u043F\u044F\u0442\u0443\u044E)</label><input id="fm-doms" class="te-field" placeholder="mail.google.com, web.telegram.org" /></div><div class="te-row-gap" style="justify-content:space-between"><button type="button" class="te-btn danger" id="fm-del">\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u0430\u043F\u043A\u0443</button><div class="te-row-gap"><button type="button" class="te-btn" id="fm-cancel">\u041E\u0442\u043C\u0435\u043D\u0430</button><button type="button" class="te-btn primary" id="fm-save">\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C</button></div></div>`;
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
          notify("\u041D\u0435\u043B\u044C\u0437\u044F \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u044E\u044E \u043F\u0430\u043F\u043A\u0443", "err");
          return;
        }
        const fallback = folderListFrom(draft).find((f) => f !== folder) || "\u041E\u0431\u0449\u0438\u0435";
        draft.templates.forEach((t) => {
          if ((t.folder || "\u041E\u0431\u0449\u0438\u0435") === folder) t.folder = fallback;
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
          draft.folders = draft.folders.map((f) => f === folder ? nextName : f);
          if (!draft.folders.includes(nextName)) draft.folders.push(nextName);
          draft.templates.forEach((t) => {
            if ((t.folder || "\u041E\u0431\u0449\u0438\u0435") === folder) t.folder = nextName;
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
          if ((tpl.folder || "\u041E\u0431\u0449\u0438\u0435") !== folder) return false;
          if (!q) return true;
          return String(tpl.name || "").toLowerCase().includes(q) || String(tpl.tag || "").toLowerCase().includes(q) || String(tpl.body || "").toLowerCase().includes(q) || folder.toLowerCase().includes(q);
        });
        if (q && !items.length) return;
        const prefMode = getFolderMode(folder, draft);
        const isCollapsed = q ? false : state.collapsedFolders[folder] !== void 0 ? state.collapsedFolders[folder] : prefMode === "always_collapsed";
        const head = document.createElement("button");
        head.type = "button";
        head.className = "te-folder-head";
        head.innerHTML = `<span class="chev">${isCollapsed ? "\u25B6" : "\u25BC"}</span><span>${escapeHtml(folderDisplayName(folder, draft))}</span><span class="cnt">${items.length}</span>`;
        const gear = document.createElement("span");
        gear.textContent = "\u2699";
        gear.title = "\u041D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C \u043F\u0430\u043F\u043A\u0443";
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
          const tagHtml = k ? `<span class="te-tag-pill"${dupes[k] > 1 ? ' style="color:#fca5a5;background:rgba(239,68,68,0.18)"' : ""}>${escapeHtml(prefix + k)}</span>` : "";
          bodyDiv.innerHTML = `<div class="te-item-title">${tagHtml}${escapeHtml(tpl.name || "\u0411\u0435\u0437 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u044F")}</div><div class="te-item-sub">${escapeHtml(String(tpl.body || "").replace(/\s+/g, " ").slice(0, 65))}</div>`;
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
        rightPanel.innerHTML = `<p class="te-muted">\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0448\u0430\u0431\u043B\u043E\u043D \u0441\u043B\u0435\u0432\u0430 \u0438\u043B\u0438 \u0441\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u043D\u043E\u0432\u044B\u0439.</p>`;
        return;
      }
      const row1 = document.createElement("div");
      row1.className = "te-grid-2";
      row1.innerHTML = `<div><label class="te-label">\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0448\u0430\u0431\u043B\u043E\u043D\u0430</label><input id="e-name" class="te-field" /></div><div><label class="te-label">\u0422\u0435\u0433 (\u0431\u0435\u0437 \u043F\u0440\u0435\u0444\u0438\u043A\u0441\u0430)</label><input id="e-tag" class="te-field" placeholder="\u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440: hi" /></div>`;
      const row2 = document.createElement("div");
      row2.className = "te-grid-2";
      row2.innerHTML = `<div><label class="te-label">\u041F\u0430\u043F\u043A\u0430</label><select id="e-folder" class="te-field"></select></div><div><label class="te-label">\u0414\u043E\u043C\u0435\u043D\u044B (\u043F\u0443\u0441\u0442\u043E = \u043F\u0440\u0430\u0432\u0438\u043B\u043E \u043F\u0430\u043F\u043A\u0438)</label><input id="e-domains" class="te-field" /></div>`;
      const previewToggleRow = document.createElement("label");
      previewToggleRow.className = "te-row-gap";
      previewToggleRow.style.cursor = "pointer";
      previewToggleRow.innerHTML = `<input type="checkbox" id="e-prev-chk" /><span class="te-muted">\u0412\u0441\u0435\u0433\u0434\u0430 \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0442\u044C \u043E\u043A\u043D\u043E \u043F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440\u0430 \u043F\u0435\u0440\u0435\u0434 \u0432\u0441\u0442\u0430\u0432\u043A\u043E\u0439</span>`;
      const tagWarn = document.createElement("div");
      tagWarn.className = "te-muted";
      tagWarn.style.color = "#fbbf24";
      const bodyWrap = document.createElement("div");
      bodyWrap.style.position = "relative";
      bodyWrap.innerHTML = `<label class="te-label">\u0422\u0435\u043A\u0441\u0442 \u0448\u0430\u0431\u043B\u043E\u043D\u0430 (\u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u0442 <code>{{...}}</code> \u0438 <code>[[\u0430|\u0431]]</code>)</label><textarea id="e-body" class="te-field" rows="8"></textarea>`;
      const suggestBox = document.createElement("div");
      suggestBox.className = "te-suggest";
      suggestBox.style.display = "none";
      bodyWrap.appendChild(suggestBox);
      const tokenBar = document.createElement("div");
      tokenBar.className = "te-token-bar";
      [
        ["{{name}}", "\u0418\u043C\u044F"],
        ["{{fullname}}", "\u0424\u0418\u041E"],
        ["{{date}}", "\u0414\u0430\u0442\u0430"],
        ["{{date+3}}", "\u0414\u0430\u0442\u0430 +3"],
        ["{{time}}", "\u0412\u0440\u0435\u043C\u044F"],
        ["{{text}}", "\u0412\u0432\u043E\u0434"],
        ["[[\u041F\u0440\u0438\u0432\u0435\u0442|\u0414\u043E\u0431\u0440\u044B\u0439 \u0434\u0435\u043D\u044C]]", "\u0412\u044B\u0431\u043E\u0440"],
        ["{{calc:100*0.2}}", "\u0424\u043E\u0440\u043C\u0443\u043B\u0430"]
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
      previewBox.innerHTML = `<div class="te-label">\u041F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u0430</div><div id="e-live-prev" class="te-preview-text"></div>`;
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
      folderEl.value = tpl.folder || "\u041E\u0431\u0449\u0438\u0435";
      const inherited = effectiveFolderDomains(tpl, draft);
      domainsEl.placeholder = inherited.length ? `\u041E\u0442 \u043F\u0430\u043F\u043A\u0438: ${inherited.join(", ")}` : "example.com, crm.site.ru";
      domainsEl.value = (tpl.domains || []).join(", ");
      prevChk.checked = tpl.previewBeforeInsert === true;
      bodyEl.value = tpl.body || "";
      function refreshTagWarn() {
        const clean = sanitizeTag(tagEl.value);
        const dupes = findDuplicateTagKeys(draft);
        if (clean && dupes[clean] > 1) {
          tagWarn.textContent = `\u26A0 \u0422\u0435\u0433 "${clean}" \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F \u0432 \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u0438\u0445 \u0448\u0430\u0431\u043B\u043E\u043D\u0430\u0445`;
        } else {
          tagWarn.textContent = "";
        }
      }
      function refreshParsedAndPreview() {
        tokParseEl.innerHTML = "";
        const re = /\{\{\s*([^{}]+?)\s*\}\}/g;
        const seen = /* @__PURE__ */ new Set();
        let m;
        while (m = re.exec(tpl.body || "")) {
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
        livePrevEl.textContent = renderText(tpl.body || "", draft, null) || "\u2014";
      }
      let suggestIdx = 0;
      let suggestItems = [];
      let suggestFrom = -1;
      let suggestTo = -1;
      function buildCatalog() {
        const items = [
          { token: "{{name}}", desc: "\u0418\u043C\u044F \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0433\u043E \u043F\u0440\u043E\u0444\u0438\u043B\u044F" },
          { token: "{{fullname}}", desc: "\u041F\u043E\u043B\u043D\u043E\u0435 \u0438\u043C\u044F" },
          { token: "{{email}}", desc: "Email" },
          { token: "{{phone}}", desc: "\u0422\u0435\u043B\u0435\u0444\u043E\u043D" },
          { token: "{{company}}", desc: "\u041A\u043E\u043C\u043F\u0430\u043D\u0438\u044F" },
          { token: "{{date}}", desc: "\u0414\u0430\u0442\u0430 (\u0432\u044B\u0431\u0438\u0440\u0430\u0435\u0442\u0441\u044F \u043F\u0440\u0438 \u0432\u0441\u0442\u0430\u0432\u043A\u0435)" },
          { token: "{{date+3}}", desc: "\u0414\u0430\u0442\u0430 +3 \u0434\u043D\u044F" },
          { token: "{{datetoday}}", desc: "\u0421\u0435\u0433\u043E\u0434\u043D\u044F\u0448\u043D\u044F\u044F \u0434\u0430\u0442\u0430" },
          { token: "{{time}}", desc: "\u0412\u0440\u0435\u043C\u044F" },
          { token: "{{text}}", desc: "\u0421\u0432\u043E\u0431\u043E\u0434\u043D\u044B\u0439 \u0432\u0432\u043E\u0434 \u043F\u0440\u0438 \u0432\u0441\u0442\u0430\u0432\u043A\u0435" },
          { token: "{{calc:}}", desc: "\u041C\u0430\u0442\u0435\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u0444\u043E\u0440\u043C\u0443\u043B\u0430" },
          { token: "{{pick:\u0430|\u0431}}", desc: "\u0421\u043B\u0443\u0447\u0430\u0439\u043D\u044B\u0439 \u0432\u044B\u0431\u043E\u0440" }
        ];
        (draft.customVariables || []).forEach((v) => {
          items.push({ token: `{{${v.name}}}`, desc: `\u041F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0430\u044F: ${v.value || "\u043F\u0443\u0441\u0442\u043E"}` });
        });
        profileBuiltinFields().concat((draft.profileFields || []).map((f) => f.name)).forEach((f) => {
          if (!items.some((i) => i.token === `{{${f}}}`)) {
            items.push({ token: `{{${f}}}`, desc: "\u041F\u043E\u043B\u0435 \u043F\u0440\u043E\u0444\u0438\u043B\u044F" });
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
        tpl.folder = folderEl.value || "\u041E\u0431\u0449\u0438\u0435";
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
    addBtn.addEventListener("click", () => {
      const next = {
        id: "tpl-" + Date.now(),
        name: "\u041D\u043E\u0432\u044B\u0439 \u0448\u0430\u0431\u043B\u043E\u043D",
        tag: ensureUniqueTagInList("tag" + (draft.templates.length + 1), draft.templates),
        folder: folderListFrom(draft)[0] || "\u041E\u0431\u0449\u0438\u0435",
        domains: [],
        body: "\u0422\u0435\u043A\u0441\u0442 \u0448\u0430\u0431\u043B\u043E\u043D\u0430",
        previewBeforeInsert: false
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
        name: cur.name + " (\u043A\u043E\u043F\u0438\u044F)",
        tag: ensureUniqueTagInList((sanitizeTag(cur.tag) || "tag") + "2", draft.templates),
        folder: cur.folder,
        domains: Array.isArray(cur.domains) ? cur.domains.slice() : [],
        body: cur.body,
        previewBeforeInsert: cur.previewBeforeInsert === true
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
      notify(`\u0428\u0430\u0431\u043B\u043E\u043D \u0443\u0434\u0430\u043B\u0451\u043D: ${cur.name}`, "ok", {
        label: "\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C",
        fn: () => {
          draft.templates.splice(Math.min(idx, draft.templates.length), 0, cur);
          state.selectedTemplateId = cur.id;
          onDirtyChange();
          onNavBadgeUpdate();
          renderIssues();
          renderTree();
          renderEditor();
        }
      });
    });
    newFolderBtn.addEventListener("click", () => {
      const name = window.prompt("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043D\u043E\u0432\u043E\u0439 \u043F\u0430\u043F\u043A\u0438:");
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
      const taken = /* @__PURE__ */ new Set();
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
      notify(`\u041F\u043E\u0447\u0438\u0449\u0435\u043D\u043E \u0442\u0435\u0433\u043E\u0432: ${fixed}, \u0440\u0430\u0437\u0432\u0435\u0434\u0435\u043D\u043E \u0434\u0443\u0431\u043B\u0435\u0439: ${renamed}`, "ok");
    });
    renderIssues();
    renderBulkBar();
    renderTree();
    renderEditor();
  }

  // src/ui/settings/uiHelpers.js
  var toastBox = null;
  function showToast(shadowOrRoot, message, kind, action) {
    try {
      const parent = shadowOrRoot || document.body;
      if (!toastBox || !parent.contains(toastBox)) {
        toastBox = document.createElement("div");
        toastBox.style.cssText = "position:fixed;bottom:20px;right:20px;z-index:2147483647;display:flex;flex-direction:column;gap:8px;";
        parent.appendChild(toastBox);
      }
      const el = document.createElement("div");
      const bg = kind === "err" ? "#450a0a" : kind === "ok" ? "#052e16" : "#151c2a";
      const border = kind === "err" ? "#ef4444" : kind === "ok" ? "#22c55e" : "#334155";
      el.style.cssText = `background:${bg};color:#f8fafc;border:1px solid ${border};border-radius:10px;padding:10px 14px;font-size:13px;max-width:400px;box-shadow:0 12px 32px rgba(0,0,0,0.5);white-space:pre-line;display:flex;gap:10px;align-items:center;`;
      const textSpan = document.createElement("span");
      textSpan.style.flex = "1";
      textSpan.textContent = String(message || "");
      el.appendChild(textSpan);
      if (action && action.label && typeof action.fn === "function") {
        const actBtn = document.createElement("button");
        actBtn.type = "button";
        actBtn.className = "te-btn sm primary";
        actBtn.textContent = action.label;
        actBtn.addEventListener("click", () => {
          action.fn();
          if (el.parentNode) el.parentNode.removeChild(el);
        });
        el.appendChild(actBtn);
      }
      toastBox.appendChild(el);
      window.setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, action ? 8e3 : 4500);
    } catch {
    }
  }
  function exportDraftJson(state, notify) {
    const text = JSON.stringify(normalize(state.draft), null, 2);
    copyTextToClipboard(text, "\u0421\u043A\u043E\u043F\u0438\u0440\u0443\u0439\u0442\u0435 JSON-\u043A\u043E\u043D\u0444\u0438\u0433 TextEnter");
    downloadJsonFile("textenter-config.json", text);
    notify("JSON-\u043A\u043E\u043D\u0444\u0438\u0433 \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D \u0432 \u0431\u0443\u0444\u0435\u0440 \u0438 \u0441\u043A\u0430\u0447\u0430\u043D", "ok");
  }
  function exportShareLink(state, notify) {
    const picked = state.draft.templates.filter((t) => state.selectedIds[t.id]);
    const payload = picked.length > 0 ? picked : state.draft.templates;
    try {
      const code = base64UrlEncode(JSON.stringify(payload));
      const base = blankSettingsHostUrl() || window.location.origin + window.location.pathname;
      const link = base + "#textenter=" + code;
      copyTextToClipboard(link, "\u0421\u043A\u043E\u043F\u0438\u0440\u0443\u0439\u0442\u0435 \u0441\u0441\u044B\u043B\u043A\u0443 \u043D\u0430 \u0448\u0430\u0431\u043B\u043E\u043D\u044B");
      notify(`\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 ${payload.length} \u0448\u0430\u0431\u043B\u043E\u043D(\u043E\u0432) \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u0430 \u0432 \u0431\u0443\u0444\u0435\u0440 \u043E\u0431\u043C\u0435\u043D\u0430`, "ok");
    } catch (error) {
      notify("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0437\u0434\u0430\u0442\u044C \u0441\u0441\u044B\u043B\u043A\u0443: " + error, "err");
    }
  }
  function openImportModal(root, state, onDone, notify) {
    const backdrop = document.createElement("div");
    backdrop.className = "te-modal-backdrop";
    const modal = document.createElement("div");
    modal.className = "te-modal";
    modal.innerHTML = `<div class="te-section-title" style="margin:0">\u0418\u043C\u043F\u043E\u0440\u0442 JSON \u0438\u043B\u0438 \u0441\u0441\u044B\u043B\u043A\u0438</div><p class="te-muted">\u0412\u0441\u0442\u0430\u0432\u044C\u0442\u0435 JSON-\u043A\u043E\u043D\u0444\u0438\u0433 \u0438\u043B\u0438 \u0441\u0441\u044B\u043B\u043A\u0443 <code>#textenter=...</code>, \u043B\u0438\u0431\u043E \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0444\u0430\u0439\u043B \u0441 \u0434\u0438\u0441\u043A\u0430.</p><textarea class="te-field" rows="6" placeholder='{"templates":[...]} \u0438\u043B\u0438 https://...#textenter=...'></textarea><div class="te-row-gap" style="justify-content:space-between"><button type="button" class="te-btn" data-act="file">\u0412\u044B\u0431\u0440\u0430\u0442\u044C .json \u0444\u0430\u0439\u043B\u2026</button><div class="te-row-gap"><button type="button" class="te-btn" data-act="cancel">\u041E\u0442\u043C\u0435\u043D\u0430</button><button type="button" class="te-btn primary" data-act="merge">\u041E\u0431\u044A\u0435\u0434\u0438\u043D\u0438\u0442\u044C</button><button type="button" class="te-btn danger" data-act="replace">\u0417\u0430\u043C\u0435\u043D\u0438\u0442\u044C \u0432\u0441\u0451</button></div></div>`;
    const textarea = modal.querySelector("textarea");
    const close = () => {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    };
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close();
    });
    modal.querySelector('[data-act="cancel"]').addEventListener("click", close);
    modal.querySelector('[data-act="file"]').addEventListener("click", () => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json,application/json";
      input.addEventListener("change", () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          textarea.value = String(reader.result || "");
        };
        reader.readAsText(file);
      });
      input.click();
    });
    function processRaw(mode) {
      const raw = String(textarea.value || "").trim();
      if (!raw) return;
      let hashPos = raw.indexOf("#textenter=");
      let prefixLen = 11;
      if (hashPos === -1) {
        hashPos = raw.indexOf("#formix=");
        prefixLen = 8;
      }
      try {
        if (hashPos !== -1) {
          const items = JSON.parse(base64UrlDecode(raw.slice(hashPos + prefixLen)));
          if (!Array.isArray(items)) throw new Error("\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0444\u043E\u0440\u043C\u0430\u0442 \u0441\u0441\u044B\u043B\u043A\u0438");
          const taken = new Set(state.draft.templates.map((t) => tagKey(t.tag)).filter(Boolean));
          let added = 0;
          items.forEach((item) => {
            const clean = normalize({ templates: [item], folders: [], folderPreferences: [], customVariables: [] }).templates[0];
            if (!clean) return;
            clean.id = "tpl-" + Date.now() + "-" + added;
            if (clean.tag && taken.has(tagKey(clean.tag))) {
              let i = 2;
              while (taken.has(tagKey(clean.tag) + i)) i += 1;
              clean.tag = tagKey(clean.tag) + i;
            }
            if (clean.tag) taken.add(tagKey(clean.tag));
            state.draft.templates.unshift(clean);
            added += 1;
          });
          state.selectedTemplateId = state.draft.templates[0] ? state.draft.templates[0].id : "";
          close();
          notify(`\u0418\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0448\u0430\u0431\u043B\u043E\u043D\u043E\u0432: ${added}. \u041D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C\xBB.`, "ok");
          onDone();
          return;
        }
        const parsed = JSON.parse(raw);
        if (mode === "replace") {
          state.draft = normalize(parsed);
          state.selectedTemplateId = state.draft.templates[0] ? state.draft.templates[0].id : "";
          state.selectedVariableId = state.draft.customVariables[0] ? state.draft.customVariables[0].id : "";
          state.selectedIds = {};
          notify("\u0427\u0435\u0440\u043D\u043E\u0432\u0438\u043A \u043F\u043E\u043B\u043D\u043E\u0441\u0442\u044C\u044E \u0437\u0430\u043C\u0435\u043D\u0451\u043D. \u041D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C\xBB.", "ok");
        } else {
          const stats = mergeDraftData(state.draft, parsed);
          notify(
            `\u041E\u0431\u044A\u0435\u0434\u0438\u043D\u0435\u043D\u043E: +${stats.templates} \u0448\u0430\u0431\u043B., +${stats.vars} \u043F\u0435\u0440\u0435\u043C., +${stats.profiles} \u043F\u0440\u043E\u0444\u0438\u043B\u0435\u0439, +${stats.folders} \u043F\u0430\u043F\u043E\u043A.`,
            "ok"
          );
        }
        close();
        onDone();
      } catch (error) {
        notify("\u041E\u0448\u0438\u0431\u043A\u0430 \u0438\u043C\u043F\u043E\u0440\u0442\u0430: " + error, "err");
      }
    }
    modal.querySelector('[data-act="merge"]').addEventListener("click", () => processRaw("merge"));
    modal.querySelector('[data-act="replace"]').addEventListener("click", () => processRaw("replace"));
    backdrop.appendChild(modal);
    root.appendChild(backdrop);
    textarea.focus();
  }

  // src/ui/settings/variablesTab.js
  function renderVariablesTab(target, state, { onDirtyChange, onNavBadgeUpdate }) {
    target.innerHTML = "";
    const draft = state.draft;
    const title = document.createElement("div");
    title.className = "te-section-title";
    title.innerHTML = `<span>\u041F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C\u0441\u043A\u0438\u0435 \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u044B\u0435</span><span class="te-muted">\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439\u0442\u0435 <code>{{\u0438\u043C\u044F}}</code> \u0432\u043D\u0443\u0442\u0440\u0438 \u043B\u044E\u0431\u044B\u0445 \u0448\u0430\u0431\u043B\u043E\u043D\u043E\u0432</span>`;
    target.appendChild(title);
    const sandbox = document.createElement("div");
    sandbox.className = "te-panel";
    sandbox.style.marginBottom = "14px";
    sandbox.innerHTML = `<label class="te-label">\u041F\u0435\u0441\u043E\u0447\u043D\u0438\u0446\u0430 \u0432\u044B\u0440\u0430\u0436\u0435\u043D\u0438\u0439 (\u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0431\u0435\u0437 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F)</label><input id="te-sandbox-in" class="te-field" placeholder='\u041D\u0430\u043F\u0440\u0438\u043C\u0435\u0440: "\u0421\u043A\u0438\u0434\u043A\u0430 {{calc:1200*0.2}} \u0434\u043E {{date+3}} \u2014 {{pick:\u0434\u0430|\u043D\u0435\u0442}}"' /><div id="te-sandbox-out" class="te-preview-box te-preview-text" style="margin-top:8px;min-height:38px">\u0420\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442 \u043F\u043E\u044F\u0432\u0438\u0442\u0441\u044F \u0437\u0434\u0435\u0441\u044C\u2026</div>`;
    target.appendChild(sandbox);
    const sIn = sandbox.querySelector("#te-sandbox-in");
    const sOut = sandbox.querySelector("#te-sandbox-out");
    sIn.addEventListener("input", () => {
      try {
        sOut.textContent = renderText(sIn.value || "", draft, null) || "\u2014";
      } catch (err) {
        sOut.textContent = "\u041E\u0448\u0438\u0431\u043A\u0430: " + err;
      }
    });
    const split = document.createElement("div");
    split.className = "te-split";
    target.appendChild(split);
    const left = document.createElement("div");
    left.className = "te-panel te-stack";
    const right = document.createElement("div");
    right.className = "te-panel te-stack";
    split.appendChild(left);
    split.appendChild(right);
    const actions = document.createElement("div");
    actions.className = "te-row-gap";
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "te-btn primary";
    addBtn.textContent = "+ \u041F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0430\u044F";
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "te-btn danger";
    delBtn.textContent = "\u0423\u0434\u0430\u043B\u0438\u0442\u044C";
    actions.appendChild(addBtn);
    actions.appendChild(delBtn);
    left.appendChild(actions);
    const listEl = document.createElement("div");
    listEl.className = "te-list";
    left.appendChild(listEl);
    function getSelected() {
      return draft.customVariables.find((v) => v.id === state.selectedVariableId) || null;
    }
    function renderList() {
      listEl.innerHTML = "";
      if (!draft.customVariables.length) {
        listEl.innerHTML = `<div class="te-muted" style="padding:12px">\u041F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u044B\u0445 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442.</div>`;
        return;
      }
      draft.customVariables.forEach((item) => {
        const usedIn = draft.templates.filter((t) => String(t.body || "").includes("{{" + item.name)).length;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = item.id === state.selectedVariableId ? "te-item active" : "te-item";
        btn.innerHTML = `<div class="te-item-body"><div class="te-item-title"><code>{{${item.name}}}</code></div><div class="te-item-sub">${item.value || "\u041F\u0443\u0441\u0442\u043E"} \u2022 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F: ${usedIn}</div></div>`;
        btn.addEventListener("click", () => {
          state.selectedVariableId = item.id;
          renderList();
          renderEditor();
        });
        listEl.appendChild(btn);
      });
    }
    function renderEditor() {
      right.innerHTML = "";
      const current = getSelected();
      if (!current) {
        right.innerHTML = `<p class="te-muted">\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u0443\u044E \u0441\u043B\u0435\u0432\u0430 \u0438\u043B\u0438 \u0441\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u043D\u043E\u0432\u0443\u044E.</p>`;
        return;
      }
      right.innerHTML = `<div class="te-grid-2"><div><label class="te-label">\u0418\u043C\u044F \u043F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u043E\u0439</label><input id="v-name" class="te-field" placeholder="summa" /></div><div><label class="te-label">\u0412\u0441\u0442\u0430\u0432\u043A\u0430 \u0432 \u0448\u0430\u0431\u043B\u043E\u043D</label><input id="v-usage" class="te-field" readonly /></div></div><div><label class="te-label">\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435 (\u0442\u0435\u043A\u0441\u0442, \u0434\u0430\u0442\u0430 \u0438\u043B\u0438 \u0444\u043E\u0440\u043C\u0443\u043B\u0430)</label><textarea id="v-val" class="te-field" rows="5" placeholder="150000 \u0438\u043B\u0438 {{calc:summa*0.2}}"></textarea></div><div class="te-muted">\u041F\u0440\u0438\u043C\u0435\u0440\u044B: <code>150000</code>, <code>{{date+3}}</code>, <code>{{calc:summa*0.2}}</code>, <code>{{pick:\u0434\u0430|\u043D\u0435\u0442}}</code>.</div>`;
      const nameEl = right.querySelector("#v-name");
      const usageEl = right.querySelector("#v-usage");
      const valEl = right.querySelector("#v-val");
      nameEl.value = current.name;
      usageEl.value = `{{${current.name}}}`;
      valEl.value = current.value;
      const saveVar = () => {
        const cleaned = nameEl.value.replace(/\s+/g, "_").toLowerCase() || "new_var";
        current.name = cleaned;
        current.value = valEl.value;
        usageEl.value = `{{${cleaned}}}`;
        onDirtyChange();
        renderList();
      };
      nameEl.addEventListener("input", saveVar);
      valEl.addEventListener("input", saveVar);
    }
    addBtn.addEventListener("click", () => {
      const next = { id: "var-" + Date.now(), name: "new_var_" + (draft.customVariables.length + 1), value: "" };
      draft.customVariables.unshift(next);
      state.selectedVariableId = next.id;
      onDirtyChange();
      onNavBadgeUpdate();
      renderList();
      renderEditor();
    });
    delBtn.addEventListener("click", () => {
      const current = getSelected();
      if (!current) return;
      draft.customVariables = draft.customVariables.filter((v) => v.id !== current.id);
      state.selectedVariableId = draft.customVariables[0] ? draft.customVariables[0].id : "";
      onDirtyChange();
      onNavBadgeUpdate();
      renderList();
      renderEditor();
    });
    renderList();
    renderEditor();
  }

  // src/ui/settings/index.js
  function confirmSettingsPageAlive() {
    if (!isHostedSettingsPage() && !isBlankTab()) return;
    try {
      const rawFlag = safeGet(SETTINGS_OPEN_FLAG, "");
      const flagData = rawFlag ? JSON.parse(rawFlag) : {};
      flagData.at = Date.now();
      flagData.confirmed = true;
      safeSet(SETTINGS_OPEN_FLAG, JSON.stringify(flagData));
    } catch {
    }
    try {
      if (window.opener && typeof window.opener.postMessage === "function") {
        window.opener.postMessage("textenter:settings-opened", "*");
      }
    } catch {
    }
    if (isBlankTab()) {
      try {
        window.setInterval(() => {
          const raw = safeGet(SETTINGS_OPEN_FLAG, "");
          const data = raw ? JSON.parse(raw) : {};
          data.at = Date.now();
          data.confirmed = true;
          safeSet(SETTINGS_OPEN_FLAG, JSON.stringify(data));
        }, 1e4);
      } catch {
      }
    }
  }
  function resetHostDocument() {
    try {
      document.title = "TextEnter \u2014 \u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438";
    } catch {
    }
    try {
      if (document.documentElement) {
        document.documentElement.removeAttribute("class");
        document.documentElement.removeAttribute("style");
        document.documentElement.style.background = "#090c12";
      }
      if (document.head) {
        const hostStyles = document.head.querySelectorAll('style, link[rel="stylesheet"], link[rel*="icon"]');
        hostStyles.forEach((el) => {
          if (el.parentNode) el.parentNode.removeChild(el);
        });
        if (!document.head.querySelector('meta[name="viewport"]')) {
          const vp = document.createElement("meta");
          vp.setAttribute("name", "viewport");
          vp.setAttribute("content", "width=device-width, initial-scale=1");
          document.head.appendChild(vp);
        }
      }
      if (!document.body) {
        document.documentElement.appendChild(document.createElement("body"));
      }
      document.body.removeAttribute("class");
      document.body.removeAttribute("style");
      document.body.style.margin = "0";
      document.body.style.background = "#090c12";
      document.body.innerHTML = "";
    } catch {
      try {
        document.documentElement.innerHTML = "<head><title>TextEnter \u2014 \u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438</title></head><body></body>";
      } catch {
      }
    }
  }
  function renderSettingsPage(getConfig, setConfig) {
    confirmSettingsPageAlive();
    resetHostDocument();
    const host = document.createElement("div");
    host.id = "textenter-settings-host";
    document.body.appendChild(host);
    let shadow = host;
    try {
      if (host.attachShadow) {
        shadow = host.attachShadow({ mode: "open" });
      }
    } catch {
      shadow = host;
    }
    const style = document.createElement("style");
    style.textContent = SETTINGS_CSS;
    shadow.appendChild(style);
    const root = document.createElement("div");
    root.id = "te-root";
    shadow.appendChild(root);
    const state = createSettingsState(getConfig());
    const notify = (msg, kind, action) => showToast(shadow, msg, kind, action);
    const shell = document.createElement("div");
    shell.className = "te-shell";
    root.appendChild(shell);
    const restoreMount = document.createElement("div");
    shell.appendChild(restoreMount);
    const header = document.createElement("header");
    header.className = "te-header";
    header.innerHTML = `<div class="te-brand"><h1>Text<span>Enter</span> <span style="font-size:12px;font-weight:500;color:#64748b">\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438</span></h1><div class="te-brand-sub"><span>\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F \u043F\u0440\u0438\u043C\u0435\u043D\u044F\u044E\u0442\u0441\u044F \u043F\u043E \u043A\u043D\u043E\u043F\u043A\u0435 \xAB\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C\xBB</span><span id="te-autosave" class="te-autosave"></span></div></div><div class="te-header-actions"><button type="button" class="te-btn primary" id="te-save">\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C (Ctrl+S)</button><button type="button" class="te-btn" id="te-import">\u0418\u043C\u043F\u043E\u0440\u0442</button><button type="button" class="te-btn" id="te-export">\u042D\u043A\u0441\u043F\u043E\u0440\u0442</button><button type="button" class="te-btn" id="te-share">\u041F\u043E\u0434\u0435\u043B\u0438\u0442\u044C\u0441\u044F</button><button type="button" class="te-btn danger" id="te-reset">\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C</button></div>`;
    shell.appendChild(header);
    const saveBtn = header.querySelector("#te-save");
    const autosaveEl = header.querySelector("#te-autosave");
    const layout = document.createElement("div");
    layout.className = "te-layout";
    shell.appendChild(layout);
    const nav = document.createElement("nav");
    nav.className = "te-nav";
    const content = document.createElement("main");
    content.className = "te-content";
    layout.appendChild(nav);
    layout.appendChild(content);
    const TABS = [
      { id: "templates", label: "\u0428\u0430\u0431\u043B\u043E\u043D\u044B", icon: "\u{1F4C4}" },
      { id: "variables", label: "\u041F\u0435\u0440\u0435\u043C\u0435\u043D\u043D\u044B\u0435", icon: "\u{1F9E9}" },
      { id: "general", label: "\u0411\u0430\u0437\u0430 \u0434\u0430\u043D\u043D\u044B\u0445", icon: "\u{1F464}" },
      { id: "settings", label: "\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438", icon: "\u2699" },
      { id: "help", label: "\u0421\u043F\u0440\u0430\u0432\u043A\u0430", icon: "\u2754" }
    ];
    function refreshDirty() {
      const dirty = isDraftDirty(state);
      saveBtn.textContent = "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C (Ctrl+S)" + (dirty ? " \u2022" : "");
      saveBtn.classList.toggle("dirty", dirty);
      document.title = (dirty ? "* " : "") + "TextEnter \u2014 \u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438";
      autosaveEl.textContent = state.autosaveStatus || "";
    }
    function renderNav() {
      nav.innerHTML = "";
      const counts = {
        templates: state.draft.templates.length,
        variables: state.draft.customVariables.length,
        general: (state.draft.profiles.length || 0) + state.draft.recordSets.reduce((n, s) => n + (s.records || []).length, 0)
      };
      TABS.forEach((tab) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = state.activeTab === tab.id ? "te-nav-btn active" : "te-nav-btn";
        const badge = counts[tab.id] !== void 0 ? `<span class="te-badge">${counts[tab.id]}</span>` : "";
        btn.innerHTML = `<span>${tab.icon} ${tab.label}</span>${badge}`;
        btn.addEventListener("click", () => {
          state.activeTab = tab.id;
          persistUiState(state);
          renderNav();
          renderActiveTab();
        });
        nav.appendChild(btn);
      });
    }
    function renderActiveTab() {
      const callbacks = {
        onDirtyChange: () => {
          refreshDirty();
          persistUiState(state);
        },
        onNavBadgeUpdate: renderNav,
        onRestored: () => {
          refreshDirty();
          renderNav();
          renderActiveTab();
        },
        notify
      };
      if (state.activeTab === "templates") {
        renderTemplatesTab(content, state, callbacks);
      } else if (state.activeTab === "variables") {
        renderVariablesTab(content, state, callbacks);
      } else if (state.activeTab === "general") {
        renderDatabaseTab(content, state, callbacks);
      } else if (state.activeTab === "settings") {
        renderGeneralTab(content, state, callbacks);
      } else {
        renderHelpTab(content, notify);
      }
      persistUiState(state);
    }
    function commitSave() {
      backupCurrentConfig(getConfig());
      const next = normalize(state.draft);
      setConfig(next);
      saveConfig(next);
      state.draft = normalize(JSON.parse(JSON.stringify(next)));
      state.savedSnapshot = JSON.stringify(next);
      state.autosaveStatus = "";
      clearDraftAutosave();
      refreshDirty();
      renderNav();
      notify("\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E! \u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0430 \u0432 \u0431\u044D\u043A\u0430\u043F\u044B.", "ok");
    }
    saveBtn.addEventListener("click", commitSave);
    header.querySelector("#te-export").addEventListener("click", () => exportDraftJson(state, notify));
    header.querySelector("#te-share").addEventListener("click", () => exportShareLink(state, notify));
    header.querySelector("#te-import").addEventListener("click", () => {
      openImportModal(
        root,
        state,
        () => {
          refreshDirty();
          renderNav();
          renderActiveTab();
        },
        notify
      );
    });
    header.querySelector("#te-reset").addEventListener("click", () => {
      const cur = getConfig();
      state.draft = normalize(JSON.parse(JSON.stringify(cur)));
      state.savedSnapshot = JSON.stringify(cur);
      state.selectedTemplateId = state.draft.templates[0] ? state.draft.templates[0].id : "";
      state.selectedVariableId = state.draft.customVariables[0] ? state.draft.customVariables[0].id : "";
      state.selectedIds = {};
      clearDraftAutosave();
      refreshDirty();
      renderNav();
      renderActiveTab();
      notify("\u041D\u0435\u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u044B", "ok");
    });
    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key || "").toLowerCase() === "s") {
        e.preventDefault();
        commitSave();
      }
    });
    root.addEventListener("dragover", (e) => {
      if (e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).includes("Files")) {
        e.preventDefault();
      }
    });
    root.addEventListener("drop", (e) => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (!files || !files.length) return;
      const file = files[0];
      if (!/\.json$/i.test(file.name)) return;
      e.preventDefault();
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = normalize(JSON.parse(String(reader.result || "")));
          state.draft = parsed;
          state.selectedTemplateId = parsed.templates[0] ? parsed.templates[0].id : "";
          refreshDirty();
          renderNav();
          renderActiveTab();
          notify(`\u0417\u0430\u0433\u0440\u0443\u0436\u0435\u043D \u0444\u0430\u0439\u043B ${file.name}. \u041D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C\xBB \u0434\u043B\u044F \u043F\u0440\u0438\u043C\u0435\u043D\u0435\u043D\u0438\u044F.`, "ok");
        } catch (err) {
          notify("\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 JSON: " + err, "err");
        }
      };
      reader.readAsText(file);
    });
    const saved = readDraftAutosave(state);
    if (saved) {
      const banner = document.createElement("div");
      banner.className = "te-banner";
      const dt = new Date(saved.savedAt || Date.now()).toLocaleString();
      banner.innerHTML = `<div class="te-row-gap" style="justify-content:space-between"><span class="te-muted" style="color:#fde68a">\u041D\u0430\u0439\u0434\u0435\u043D\u0430 \u043D\u0435\u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u0430\u044F \u043A\u043E\u043F\u0438\u044F \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A\u0430 \u043E\u0442 ${dt}. \u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C?</span><div class="te-row-gap"><button type="button" class="te-btn sm primary" id="te-rec-yes">\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C</button><button type="button" class="te-btn sm" id="te-rec-no">\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C</button></div></div>`;
      banner.querySelector("#te-rec-yes").addEventListener("click", () => {
        state.draft = normalize(saved.draft);
        state.selectedTemplateId = state.draft.templates[0] ? state.draft.templates[0].id : "";
        restoreMount.innerHTML = "";
        refreshDirty();
        renderNav();
        renderActiveTab();
      });
      banner.querySelector("#te-rec-no").addEventListener("click", () => {
        clearDraftAutosave();
        restoreMount.innerHTML = "";
      });
      restoreMount.appendChild(banner);
    }
    window.setInterval(() => {
      if (saveDraftAutosave(state)) {
        refreshDirty();
      }
    }, 15e3);
    window.addEventListener("beforeunload", () => saveDraftAutosave(state));
    refreshDirty();
    renderNav();
    renderActiveTab();
  }

  // src/main.js
  if (!window.__textEnterLoaded) {
    window.__textEnterLoaded = true;
    let config = loadConfig();
    const getConfig = () => config;
    const setConfig = (next) => {
      config = next;
    };
    try {
      if (typeof GM_registerMenuCommand === "function") {
        GM_registerMenuCommand("TextEnter: \u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u044F", openSettingsPage);
        GM_registerMenuCommand("TextEnter: \u0418\u043C\u043F\u043E\u0440\u0442 JSON", () => importConfigPrompt(getConfig, setConfig));
        GM_registerMenuCommand("TextEnter: \u042D\u043A\u0441\u043F\u043E\u0440\u0442 JSON", () => exportConfigPrompt(getConfig()));
      }
    } catch {
    }
    hydrateConfigAsync(getConfig, setConfig);
    subscribeConfigChanges(setConfig);
    subscribeUserConfigChanges(getConfig, setConfig);
    if (isSettingsMode()) {
      renderSettingsPage(getConfig, setConfig);
    } else {
      startRuntime(getConfig, openSettingsPage);
    }
  }
})();
