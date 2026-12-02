import test from "node:test";
import assert from "node:assert/strict";

import { DEFAULT_CONFIG, mergeDraftData, normalize, validateDraft } from "../src/core/config.js";
import { analyzeTokenKind, evaluateMathExpression, resolveTokens } from "../src/core/tokens.js";
import { base64UrlDecode, base64UrlEncode, hotkeyMatches } from "../src/core/utils.js";

test("base64UrlEncode and base64UrlDecode round-trip Cyrillic and emoji", () => {
  const original = JSON.stringify([{ name: "Приветствие 👋", body: "Здравствуйте, {{name}}!" }]);
  const encoded = base64UrlEncode(original);
  assert.ok(!encoded.includes("+") && !encoded.includes("/") && !encoded.includes("="));
  assert.equal(base64UrlDecode(encoded), original);
});

test("normalize migrates legacy profile and folderDomains", () => {
  const cfg = normalize({
    profile: { name: "Анна", surname: "Петрова", email: "a@b.c", phone: "123", company: "Acme" },
    folderDomains: { Продажи: ["CRM.Example.com", ""] },
    templates: [{ name: "Test", tag: "Hi There!", folder: "Продажи", body: "Hello" }],
  });
  assert.equal(cfg.profiles.length, 1);
  assert.equal(cfg.profiles[0].name, "Анна");
  assert.equal(cfg.folderDomainModes["Продажи"], "only");
  assert.deepEqual(cfg.folderDomains["Продажи"], ["crm.example.com"]);
  assert.equal(cfg.templates[0].tag, "hithere");
});

test("evaluateMathExpression handles precedence, variables, and errors", () => {
  const cfg = normalize({
    customVariables: [
      { id: "1", name: "summa", value: "1000" },
      { id: "2", name: "rate", value: "0,2" },
    ],
  });
  assert.equal(evaluateMathExpression("2 + 3 * 4", cfg), "14");
  assert.equal(evaluateMathExpression("(2 + 3) * 4", cfg), "20");
  assert.equal(evaluateMathExpression("summa * rate", cfg), "200");
  assert.equal(evaluateMathExpression("10 / 0", cfg), "[math-error]");
  assert.equal(evaluateMathExpression("unknown_var + 1", cfg), "[math-error]");
});

test("resolveTokens resolves builtins, profile tags, functions, and dates", () => {
  const cfg = normalize({
    profiles: [
      { id: "p1", tag: "ivan", name: "Иван", surname: "Иванов", phone: "+7999", email: "i@x.ru", company: "TE", fields: { telegram: "@ivan" } },
    ],
    profileFields: [{ id: "pf1", name: "telegram" }],
    activeProfileId: "p1",
    customVariables: [{ id: "v1", name: "price", value: "500" }],
  });

  const out = resolveTokens("{{fullname}} | {{phone:ivan}} | {{telegram}} | {{calc:price*2}} | {{upper:ok}}", cfg, null);
  assert.equal(out, "Иван Иванов | +7999 | @ivan | 1000 | OK");

  const dated = resolveTokens("{{date}} -> {{date+3}}", cfg, { __date_base_iso: "2026-01-10" });
  assert.equal(dated, "10.01.2026 -> 13.01.2026");
});

test("mergeDraftData deduplicates conflicting tags", () => {
  const draft = normalize(DEFAULT_CONFIG);
  const stats = mergeDraftData(draft, {
    templates: [{ id: "tpl-hello", name: "Dup", tag: "hi", folder: "Общие", body: "yo" }],
  });
  assert.equal(stats.templates, 1);
  const tags = draft.templates.map((t) => t.tag);
  assert.ok(tags.includes("hi"));
  assert.ok(tags.includes("hi2"));
});

test("validateDraft catches unclosed braces, duplicate tags, and unknown vars", () => {
  const cfg = normalize({
    templates: [
      { id: "1", name: "A", tag: "dup", body: "Привет {{missing_var}}" },
      { id: "2", name: "B", tag: "dup", body: "Oops {{name" },
    ],
  });
  const issues = validateDraft(cfg, analyzeTokenKind);
  assert.ok(issues.some((i) => i.msg.includes("дублируется тег")));
  assert.ok(issues.some((i) => i.msg.includes("неизвестная переменная")));
  assert.ok(issues.some((i) => i.msg.includes("незакрытая скобка")));
});

test("hotkeyMatches works with event.code for non-Latin keyboard layouts", () => {
  const ev = { ctrlKey: true, metaKey: false, shiftKey: true, altKey: false, key: "л", code: "KeyK" };
  assert.equal(hotkeyMatches("ctrl+shift+k", ev), true);
  assert.equal(hotkeyMatches("ctrl+shift+l", ev), false);
});
