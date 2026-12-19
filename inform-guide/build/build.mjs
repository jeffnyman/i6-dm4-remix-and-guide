#!/usr/bin/env node
// Copyright (C) 2026 Software Freedom Conservancy, Inc.
//
// This file is part of The Inform 6 Programmer's Guide.
//
// The Inform 6 Programmer's Guide gives you freedom: you can redistribute it
// and/or modify it under the terms of the GNU General Public License as published
// by the Free Software Foundation, either version 3 of the License, or (at your
// option) any later version.
//
// The Inform 6 Programmer's Guide is distributed in the hope that it will be
// useful, but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public
// License for more details.
//
// You should have received a copy of the GNU General Public License along with The
// Inform 6 Programmer's Guide. If not, see <https://www.gnu.org/licenses/>.
//
// SPDX-FileCopyrightText: 2026 Software Freedom Conservancy, Inc.
// SPDX-License-Identifier: GPL-3.0-or-later

// build.mjs - command-line entry point for the guide build system.
//
// Usage:
//   node build.mjs [site] [options]
//
// Options:
//   --out <dir>     Output directory (default: ../dist)
//   --guide <dir>   Guide source directory (default: ../guide)
//   --theme <name>  Site stylesheet theme: "default" or "jxself"
//   --serve         After building the site, serve it locally
//   --port <n>      Port for --serve (default: 8080)
//
// Produces:
//   <out>/site/…    the responsive HTML website

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest } from './lib/manifest.mjs';
import { createMarkdown } from './lib/markdown.mjs';
import { buildSectionMap } from './lib/render.mjs';
import { writeSite } from './lib/site.mjs';
import { escapeHtml } from './lib/highlight.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

// Resolve the source revision this build was produced from. It fills the
// "{{SOURCE_VERSION}}" placeholder in the guide (see the preface's Source Code
// section) so a published page can be traced back to an exact git commit.
// Resolution order, most authoritative first:
//   1. Live git metadata - the normal case, building from a working tree.
//   2. build/git-stamp.txt keywords expanded by `git archive` (export-subst),
//      so a build from a cgit/GitHub source snapshot with no .git is stamped.
//   3. null - the caller renders a plain "unknown revision", so a build never
//      fails for lack of provenance (e.g. sources copied without .git).
// Returns { commit, date, dirty } or null.
function readSourceVersion() {
  const git = (args) =>
    execFileSync('git', args, { cwd: HERE, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  try {
    const commit = git(['rev-parse', 'HEAD']);
    if (commit) {
      let date = '';
      try { date = git(['show', '-s', '--format=%cs', 'HEAD']); } catch { /* keep empty */ }
      let dirty = false;
      // Exit code 1 => tracked files differ from HEAD (staged or unstaged).
      // Untracked files are ignored: they do not change the built output.
      try { git(['diff', '--quiet', 'HEAD']); } catch { dirty = true; }
      return { commit, date, dirty };
    }
  } catch { /* not a git checkout; fall through to the archive stamp */ }

  try {
    const raw = readFileSync(join(HERE, 'git-stamp.txt'), 'utf8');
    // A literal "$Format:" means the keywords were never expanded (a plain
    // checkout, or sources not produced by `git archive`): treat as absent.
    if (!raw.includes('$Format:')) {
      const field = (name) => {
        const m = raw.match(new RegExp('^' + name + ':\\s*(.+)$', 'm'));
        return m ? m[1].trim() : '';
      };
      const commit = field('commit');
      if (commit) return { commit, date: field('date'), dirty: false };
    }
  } catch { /* no stamp file available */ }

  return null;
}

// Render the resolved revision as the HTML that replaces {{SOURCE_VERSION}}.
// It supplies the whole phrase after "built from " in the preface, so the
// unknown case reads "an unknown revision" rather than "commit unknown". For a
// known revision the visible text is "commit <12-hex> (date)"; the full 40-char
// hash rides along in the <code> title attribute for exactness.
function formatSourceVersion(info) {
  if (!info || !info.commit) return 'an unknown revision';
  const short = escapeHtml(info.commit.slice(0, 12));
  const full = escapeHtml(info.commit);
  const notes = [];
  if (info.date) notes.push(escapeHtml(info.date));
  if (info.dirty) notes.push('with local uncommitted changes');
  const suffix = notes.length ? ` (${notes.join(', ')})` : '';
  return `commit <code title="${full}">${short}</code>${suffix}`;
}

// A compact plain-text form of the revision for the build log.
function describeSourceVersion(info) {
  if (!info || !info.commit) return 'unknown revision';
  const notes = [];
  if (info.date) notes.push(info.date);
  if (info.dirty) notes.push('dirty');
  return info.commit.slice(0, 12) + (notes.length ? ` (${notes.join(', ')})` : '');
}

function parseArgs(argv) {
  const opts = {
    out: resolve(HERE, '..', 'dist'),
    guide: resolve(HERE, '..', 'guide'),
    theme: 'default',
    serve: false,
    port: 8080,
  };
  const rest = [...argv];
  while (rest.length) {
    const a = rest.shift();
    if (a === 'site') continue; // the only target; accepted for familiarity
    else if (a === '--out') opts.out = resolve(rest.shift());
    else if (a === '--guide') opts.guide = resolve(rest.shift());
    else if (a === '--theme') opts.theme = rest.shift();
    else if (a === '--serve') opts.serve = true;
    else if (a === '--port') opts.port = Number(rest.shift()) || 8080;
    else if (a === '-h' || a === '--help') opts.help = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(rootDir, port) {
  const root = resolve(rootDir);
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let rel = normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
      if (rel.endsWith('/')) rel += 'index.html';
      let filePath = join(root, rel);
      if (!filePath.startsWith(root)) { res.writeHead(403).end('Forbidden'); return; }
      let info;
      try {
        info = await stat(filePath);
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
        return;
      }
      if (info.isDirectory()) filePath = join(filePath, 'index.html');
      const body = await readFile(filePath);
      res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
      res.end(body);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' }).end('Server error');
    }
  });
  server.listen(port, () => {
    console.log(`\n  Serving site at http://localhost:${port}/  (Ctrl+C to stop)\n`);
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Usage: node build.mjs [site] [--out dir] [--guide dir] [--theme name] [--serve] [--port n]');
    return;
  }

  const t0 = Date.now();
  console.log(`Building the Inform 6 Programmer's Guide`);
  console.log(`  guide:  ${opts.guide}`);
  console.log(`  output: ${opts.out}`);

  const manifest = buildManifest(opts.guide);
  console.log(
    `  model:  ${manifest.docs.length} pages ` +
      `(${manifest.frontMatter.length} front matter, ` +
      `${manifest.parts.reduce((n, p) => n + p.docs.length, 0)} chapters, ` +
      `${manifest.appendices.length} appendices)`,
  );

  const md = createMarkdown();
  const sectionMap = buildSectionMap(md, [manifest.cover, ...manifest.docs]);
  console.log(`  xrefs:  ${sectionMap.size} section anchors registered`);

  const sourceInfo = readSourceVersion();
  const sourceVersion = formatSourceVersion(sourceInfo);
  console.log(`  source: ${describeSourceVersion(sourceInfo)}`);

  const siteOut = join(opts.out, 'site');
  const pages = writeSite(manifest, md, sectionMap, siteOut, { theme: opts.theme, version: sourceVersion });
  const themeNote = opts.theme && opts.theme !== 'default' ? ` (theme: ${opts.theme})` : '';
  console.log(`\n✓ Website: ${pages} pages → ${siteOut}${themeNote}`);

  console.log(`\nDone in ${((Date.now() - t0) / 1000).toFixed(1)}s.`);

  if (opts.serve) {
    serveStatic(join(opts.out, 'site'), opts.port);
  }
}

main().catch((err) => {
  console.error('\nBuild failed:', err && err.stack ? err.stack : err);
  process.exit(1);
});
