import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";

const USERSCRIPT_BANNER = `// ==UserScript==
// @name         TextEnter - Templates and Quick Replies
// @namespace    https://textenter.local/
// @version      0.6.1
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
