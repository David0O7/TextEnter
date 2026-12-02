import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";

const USERSCRIPT_BANNER = `// ==UserScript==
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

/* global GM_getValue, GM_setValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_openInTab, GM_setClipboard */`;

const outFile = path.resolve("TextEnter - Templates and Quick Replies.user.js");

await esbuild.build({
  entryPoints: [path.resolve("src/main.js")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  minify: false,
  keepNames: false,
  legalComments: "none",
  banner: {
    js: USERSCRIPT_BANNER,
  },
  outfile: outFile,
});

const stat = fs.statSync(outFile);
console.log(`Built ${path.basename(outFile)} (${(stat.size / 1024).toFixed(1)} KB)`);
