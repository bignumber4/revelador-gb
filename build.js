#!/usr/bin/env node
/*
 * Builds Revelador GB's single-file page from the sources in src/. Node only, no dependencies.
 * Part of Revelador GB. Copyright (C) 2026 bignumber4. SPDX-License-Identifier: GPL-3.0-or-later
 *
 *   node build.js              beta/index.html: the test version, served at /beta/
 *   node build.js --stable     index.html: the public page (publishes what the sources hold now)
 *   node build.js --check      tells whether both pages are up to date and untouched (exit 1 if not)
 *   node build.js --core FILE  the processing core alone; in Node, require(FILE) gives the GBX API
 *   --force                    overwrite a built page even if it was edited by hand
 *
 * src/page.html is the page, with lines "<!-- @include FILE -->" that are replaced by that file. The files in
 * src/core/ are pieces of one script and share its scope: they are split for reading, not separate modules.
 * Every built page ends with a line holding the sha256 of the rest, so a page edited by hand is noticed
 * instead of being silently overwritten.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const PAGE = path.join(SRC, 'page.html');
const OUT = { beta: path.join(ROOT, 'beta', 'index.html'), stable: path.join(ROOT, 'index.html') };
const INCLUDE = /^<!-- @include (\S+) -->\n$/;
const SEAL = (hash) => `<!-- Built from src/ by build.js: edit src/, not this file. sha256 ${hash} -->\n`;
const SEALED = /<!-- Built from src\/ by build\.js: edit src\/, not this file\. sha256 ([0-9a-f]{64}) -->\n$/;

// The test page: same code, plus what tells it apart from the public one.
const BETA = [
  // the icons are one folder up
  [/href="apple-touch-icon\.png"/g, 'href="../apple-touch-icon.png"', 2],
  // keep it out of search engines
  [/<meta charset="utf-8">\n/, '$&<meta name="robots" content="noindex">\n', 1],
  // say so at the top, with the way back to the public page
  [/<body>\n/, '$&<p style="max-width:560px;margin:0 auto 12px;padding:6px 14px;border-radius:999px;background:#A3195B;' +
    'color:#fff;font:600 13px/1.4 -apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;text-align:center">' +
    'BETA · versión de pruebas / test version · <a href="../" style="color:#fff">estable / stable</a></p>\n', 1],
];

const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const rel = (file) => path.relative(process.cwd(), file) || file;
const lines = (text) => text.match(/[^\n]*\n|[^\n]+$/g) || [];
function fail(msg) { console.error(msg); process.exit(1); }

// The core files share one scope: a function declared in two of them would silently take the place of the first
function checkNames() {
  const seen = {};
  for (const line of lines(read(PAGE))) {
    const m = INCLUDE.exec(line);
    if (!m || !m[1].startsWith('core/')) continue;
    for (const [, name] of read(path.join(SRC, m[1])).matchAll(/^ {2}(?:function|const|let) ([\w$]+)/gm)) {
      if (seen[name]) throw new Error(`build.js: ${name} is declared in src/${seen[name]} and again in src/${m[1]}; rename one of them`);
      seen[name] = m[1];
    }
  }
}

// src/page.html with every include expanded; with `only`, just the included files whose path starts with it
function expand(only) {
  checkNames();
  let out = '';
  for (const line of lines(read(PAGE))) {
    const m = INCLUDE.exec(line);
    if (m) { if (!only || m[1].startsWith(only)) out += read(path.join(SRC, m[1])); }
    else if (!only) out += line;
  }
  return out;
}

function betaPage(html) {
  for (const [re, to, n] of BETA) {
    const found = (html.match(new RegExp(re.source, 'g')) || []).length;
    if (found !== n) throw new Error(`build.js: expected ${n} match(es) of ${re} in src/page.html for the beta page, found ${found}`);
    html = html.replace(re, to);
  }
  return html;
}

// the page as built.js last wrote it, or ok = false if it was changed since (or never built)
function unseal(text) {
  const m = SEALED.exec(text);
  if (!m) return { body: text, ok: false };
  const body = text.slice(0, m.index);
  return { body, ok: sha(body) === m[1] };
}

function build(kind) { const html = expand(); return kind === 'beta' ? betaPage(html) : html; }

function write(kind, force) {
  const file = OUT[kind], body = build(kind);
  const exists = fs.existsSync(file);
  if (exists && !force && !unseal(read(file)).ok) {
    fail(`${rel(file)} was edited by hand (or not made by build.js). Move those changes to src/ and run again,\n` +
      'or add --force to overwrite them.');
  }
  const text = body + SEAL(sha(body));
  const same = exists && fs.readFileSync(file, 'utf8') === text;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!same) fs.writeFileSync(file, text);
  console.log(`${rel(file)}: ${same ? 'already up to date' : 'written'}`);
}

function check() {
  let bad = 0;
  for (const kind of ['beta', 'stable']) {
    const file = OUT[kind];
    if (!fs.existsSync(file)) { console.log(`${rel(file)}: missing`); bad++; continue; }
    const cur = unseal(read(file));
    if (!cur.ok) { console.log(`${rel(file)}: edited by hand; move the changes to src/`); bad++; continue; }
    if (cur.body === build(kind)) console.log(`${rel(file)}: up to date with src/`);
    else if (kind === 'beta') { console.log(`${rel(file)}: out of date; run node build.js`); bad++; }
    else console.log(`${rel(file)}: not the same as src/ (unpublished changes; node build.js --stable publishes them)`);
  }
  process.exit(bad ? 1 : 0);
}

const args = process.argv.slice(2);
const known = new Set(['--stable', '--check', '--core', '--force']);
const coreAt = args.indexOf('--core');
for (let i = 0; i < args.length; i++) {
  if (i === coreAt + 1 && coreAt >= 0) continue;
  if (!known.has(args[i])) fail(`build.js: unknown option ${args[i]}\nusage: node build.js [--stable | --check | --core FILE] [--force]`);
}
try {
  if (args.includes('--check')) check();
  else if (coreAt >= 0) {
    const file = args[coreAt + 1];
    if (!file || file.startsWith('--')) fail('usage: node build.js --core FILE');
    fs.writeFileSync(file, expand('core/'));
    console.log(`${file}: processing core written`);
  } else write(args.includes('--stable') ? 'stable' : 'beta', args.includes('--force'));
} catch (err) {
  fail(err.message);
}
