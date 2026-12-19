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

import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeHtml } from './highlight.mjs';
import { renderArticle } from './render.mjs';

const ASSETS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');

// Resolve the site stylesheet for a theme. "default" is the base assets/site.css
// as-is; any other name appends assets/theme-<name>.css after the base. Because
// the base declares its light and dark tokens under zero-specificity :where()
// selectors, the theme's plain :root declarations override all of them
// (including the dark blocks the reading settings switch on), so only tokens
// and a few theme-specific rules need redefining - all layout still comes from
// the base stylesheet. Themes have a single fixed palette, so the reading
// settings hide their light/dark switch for them (see pageShell).
function composeSiteCss(theme) {
  const base = readFileSync(join(ASSETS_DIR, 'site.css'), 'utf8');
  if (!theme || theme === 'default') return base;
  const themeFile = join(ASSETS_DIR, `theme-${theme}.css`);
  if (!existsSync(themeFile)) {
    const available = ['default', ...readdirSync(ASSETS_DIR)
      .filter((f) => f.startsWith('theme-') && f.endsWith('.css'))
      .map((f) => f.slice('theme-'.length, -'.css'.length))];
    throw new Error(
      `Unknown site theme "${theme}". Available: ${available.join(', ')}.`,
    );
  }
  return `${base}\n${readFileSync(themeFile, 'utf8')}`;
}

// Build the sidebar navigation. `currentKey` marks the active page.
function navHtml(manifest, currentKey) {
  const item = (doc) => {
    const active = doc.key === currentKey ? ' class="active" aria-current="page"' : '';
    return `<li><a href="${doc.outputName}"${active}>${escapeHtml(doc.title)}</a></li>`;
  };
  const groups = [];

  groups.push(
    `<div class="nav-group"><p class="nav-group-title">Front Matter</p><ul>` +
      manifest.frontMatter.map(item).join('') +
      `</ul></div>`,
  );

  for (const part of manifest.parts) {
    groups.push(
      `<div class="nav-group"><p class="nav-group-title">${escapeHtml(part.title)}</p><ul>` +
        part.docs.map(item).join('') +
        `</ul></div>`,
    );
  }

  if (manifest.appendices.length) {
    groups.push(
      `<div class="nav-group"><p class="nav-group-title">Appendices</p><ul>` +
        manifest.appendices.map(item).join('') +
        `</ul></div>`,
    );
  }

  return (
    `<nav class="sidebar" id="sidebar" aria-label="Guide contents">` +
    `<a class="brand" href="index.html">The Inform 6<br>Programmer’s Guide</a>` +
    `<div class="nav-scroll">${groups.join('')}</div>` +
    `</nav>`
  );
}

function prevNextHtml(order, index) {
  const prev = index > 0 ? order[index - 1] : null;
  const next = index < order.length - 1 ? order[index + 1] : null;
  const parts = [];
  parts.push(
    prev
      ? `<a class="pn pn-prev" href="${prev.outputName}"><span class="pn-dir">Previous</span>` +
          `<span class="pn-title">${escapeHtml(prev.title)}</span></a>`
      : `<span class="pn pn-empty"></span>`,
  );
  parts.push(
    next
      ? `<a class="pn pn-next" href="${next.outputName}"><span class="pn-dir">Next</span>` +
          `<span class="pn-title">${escapeHtml(next.title)}</span></a>`
      : `<span class="pn pn-empty"></span>`,
  );
  return `<nav class="prevnext" aria-label="Chapter navigation">${parts.join('')}</nav>`;
}

function pageShell({ title, bookTitle, nav, main, currentKey, themeSwitch }) {
  const readerThemes = themeSwitch ? '' : ' data-reader-themes="off"';
  return `<!DOCTYPE html>
<html lang="en" data-page="${escapeHtml(currentKey)}"${readerThemes}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="color-scheme" content="light dark">
<link rel="stylesheet" href="assets/site.css">
<script src="assets/reader.js"></script>
</head>
<body>
<a class="skip-link" href="#content">Skip to content</a>
<input type="checkbox" id="nav-toggle" class="nav-toggle" aria-label="Show or hide navigation">
<header class="topbar">
<label class="icon-btn menu-btn" for="nav-toggle" title="Toggle navigation">
<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
<span class="sr-only">Menu</span>
</label>
<a class="topbar-title" href="index.html">${escapeHtml(bookTitle)}</a>
</header>
<label class="backdrop" for="nav-toggle" aria-hidden="true"></label>
<div class="layout">
${nav}
<main class="content" id="content">
${main}
</main>
</div>
</body>
</html>`;
}

// The landing page: title-page hero plus the full clickable table of contents.
function tableOfContents(manifest) {
  const link = (doc) => `<li><a href="${doc.outputName}">${escapeHtml(doc.title)}</a></li>`;
  const sections = [];

  sections.push(
    `<section class="toc-group"><h2>Front Matter</h2><ol class="toc-list">` +
      manifest.frontMatter.map(link).join('') +
      `</ol></section>`,
  );
  for (const part of manifest.parts) {
    sections.push(
      `<section class="toc-group"><h2>${escapeHtml(part.title)}</h2><ol class="toc-list">` +
        part.docs.map(link).join('') +
        `</ol></section>`,
    );
  }
  if (manifest.appendices.length) {
    sections.push(
      `<section class="toc-group"><h2>Appendices</h2><ol class="toc-list">` +
        manifest.appendices.map(link).join('') +
        `</ol></section>`,
    );
  }
  return `<div class="toc">${sections.join('')}</div>`;
}

export function writeSite(manifest, md, sectionMap, outDir, options = {}) {
  const assetsOut = join(outDir, 'assets');
  mkdirSync(assetsOut, { recursive: true });
  writeFileSync(join(assetsOut, 'site.css'), composeSiteCss(options.theme));
  copyFileSync(join(ASSETS_DIR, 'reader.js'), join(assetsOut, 'reader.js'));
  const themeSwitch = !options.theme || options.theme === 'default';

  const bookTitle = manifest.cover.title;
  // prev/next order: landing page, then every document in reading order.
  const order = [
    { key: 'index', outputName: 'index.html', title: 'Home' },
    ...manifest.docs,
  ];

  // Landing page (index.html): hero from title.md + table of contents.
  const hero = renderArticle(md, manifest.cover, { sectionMap, version: options.version });
  const indexMain =
    `<article class="doc hero">${hero.html}</article>` +
    `<h2 class="toc-heading">Contents</h2>` +
    tableOfContents(manifest) +
    prevNextHtml(order, 0);
  writeFileSync(
    join(outDir, 'index.html'),
    pageShell({
      title: bookTitle,
      bookTitle,
      nav: navHtml(manifest, 'index'),
      main: indexMain,
      currentKey: 'index',
      themeSwitch,
    }),
  );

  // One page per document.
  for (const doc of manifest.docs) {
    const { html } = renderArticle(md, doc, { sectionMap, version: options.version });
    const orderIndex = order.findIndex((d) => d.outputName === doc.outputName);
    const main = `<article class="doc">${html}</article>${prevNextHtml(order, orderIndex)}`;
    writeFileSync(
      join(outDir, doc.outputName),
      pageShell({
        title: `${doc.title} - ${bookTitle}`,
        bookTitle,
        nav: navHtml(manifest, doc.key),
        main,
        currentKey: doc.key,
        themeSwitch,
      }),
    );
  }

  return manifest.docs.length + 1;
}
