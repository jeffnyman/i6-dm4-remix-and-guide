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

import { createRequire } from 'node:module';
import { highlight, escapeHtml } from './highlight.mjs';

// Load markdown-it via CommonJS resolution so it works whether it was installed
// locally by npm (build/node_modules) or system-wide by a distro package
// (e.g. `apt install node-markdown-it`, which lands in /usr/share/nodejs).
const require = createRequire(import.meta.url);
let MarkdownIt;
try {
  MarkdownIt = require('markdown-it');
} catch (e) {
  throw new Error(
    'The "markdown-it" module could not be loaded.\n' +
    'Install it, e.g.:  sudo apt install node-markdown-it\n',
  );
}

const ALLOWED_INLINE_HTML = /^<\/?(?:sub|sup|br)\s*\/?>$/i;

// ---- heading helpers -------------------------------------------------------

// Detect a leading section number in a heading's raw inline text.
// Returns the canonical number string (letters upper-cased) or null.
function detectSectionNumber(content, level) {
  const t = content.trim();
  if (level === 1) {
    let m = t.match(/^Chapter\s+(\d+)\b/i);
    if (m) return m[1];
    m = t.match(/^Appendix\s+([A-Za-z])\b/i);
    if (m) return m[1].toUpperCase();
    return null;
  }
  // Section headings: an optional "§", then either a dotted number
  // ("1", "1.1.4") or a letter with at least one dotted group ("A.1").
  let m = t.match(/^§?\s*(\d+(?:\.\d+)*)(?=\s|$)/);
  if (m) return m[1];
  m = t.match(/^§?\s*([A-Za-z](?:\.\d+)+)(?=\s|$)/);
  if (m) return m[1].toUpperCase();
  return null;
}

// Human-readable heading title: strip the leading "§", code backticks, and
// emphasis markers so it reads cleanly in navigation and the table of contents.
export function plainTitle(content) {
  return content
    .replace(/^§\s*/, '')
    .replace(/`/g, '')
    .replace(/\*\*/g, '')
    .replace(/(^|\s)\*(\S)/g, '$1$2')
    .replace(/(\S)\*(\s|$)/g, '$1$2')
    .trim();
}

function slug(content) {
  return plainTitle(content)
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

// ---- markdown-it plugins ---------------------------------------------------

// Drop HTML comments; keep an allowlist of inline tags; escape everything else.
function sanitizeHtmlPlugin(md) {
  md.core.ruler.push('sanitize_html', (state) => {
    for (const tok of state.tokens) {
      if (tok.type === 'html_block') {
        if (/^\s*<!--/.test(tok.content)) tok.content = '';
        else tok.content = escapeHtml(tok.content);
      }
      if (tok.children) {
        for (const child of tok.children) {
          if (child.type !== 'html_inline') continue;
          const c = child.content.trim();
          if (/^<!--/.test(c)) child.content = '';
          else if (!ALLOWED_INLINE_HTML.test(c)) child.content = escapeHtml(child.content);
        }
      }
    }
  });
}

// Assign a stable id to every heading and record numbered sections in env.
function headingIdPlugin(md) {
  md.core.ruler.push('heading_ids', (state) => {
    const env = state.env || {};
    const dockey = env.dockey || 'doc';
    const counts = new Map();
    env.headings = [];
    const toks = state.tokens;
    for (let i = 0; i < toks.length; i++) {
      if (toks[i].type !== 'heading_open') continue;
      const inline = toks[i + 1];
      const content = (inline && inline.content) || '';
      const level = Number(toks[i].tag.slice(1)) || 1;
      const sec = detectSectionNumber(content, level);
      let id;
      if (sec) {
        id = 'sec-' + sec.replace(/\./g, '-');
      } else {
        let base = slug(content) || 'section';
        const seen = counts.get(base) || 0;
        counts.set(base, seen + 1);
        if (seen) base = `${base}-${seen}`;
        id = `${dockey}--${base}`;
      }
      toks[i].attrSet('id', id);
      // Record the id/level on the matching heading_close so the renderer can
      // append a static permalink anchor (revealed on hover by CSS, no JS).
      const close = toks[i + 2];
      if (close && close.type === 'heading_close') close.meta = { anchorId: id, level };
      env.headings.push({ level, id, sec, title: plainTitle(content) });
    }
  });
}

// Turn "§1.1.4" / "§A.5" prose references into links, using env.sectionMap
// (built in the first pass) and env.resolveHref.
const XREF_RE = /§ ?\s?(\d+(?:\.\d+)*|[A-Za-z](?:\.\d+)*)/g;

function xrefPlugin(md) {
  md.core.ruler.push('linkify_xrefs', (state) => {
    const env = state.env || {};
    const map = env.sectionMap;
    const resolveHref = env.resolveHref;
    if (!map || !resolveHref) return;

    let inHeading = false;
    for (const tok of state.tokens) {
      if (tok.type === 'heading_open') inHeading = true;
      else if (tok.type === 'heading_close') inHeading = false;
      if (inHeading) continue;
      if (tok.type !== 'inline' || !tok.children) continue;
      tok.children = rewriteChildren(tok.children, map, resolveHref, state);
    }
  });
}

function rewriteChildren(children, map, resolveHref, state) {
  const out = [];
  for (const child of children) {
    if (child.type !== 'text') {
      out.push(child);
      continue;
    }
    const text = child.content;
    XREF_RE.lastIndex = 0;
    let last = 0;
    let m;
    let matched = false;
    while ((m = XREF_RE.exec(text)) !== null) {
      const key = m[1].toUpperCase();
      const entry = map.get(key);
      if (!entry) continue;
      matched = true;
      if (m.index > last) {
        const t = new state.Token('text', '', 0);
        t.content = text.slice(last, m.index);
        out.push(t);
      }
      const href = resolveHref(entry);
      const open = new state.Token('link_open', 'a', 1);
      open.attrSet('href', href);
      open.attrSet('class', 'xref');
      const label = new state.Token('text', '', 0);
      label.content = m[0];
      const close = new state.Token('link_close', 'a', -1);
      out.push(open, label, close);
      last = m.index + m[0].length;
    }
    if (!matched) {
      out.push(child);
    } else if (last < text.length) {
      const t = new state.Token('text', '', 0);
      t.content = text.slice(last);
      out.push(t);
    }
  }
  return out;
}

// ---- factory ---------------------------------------------------------------

export function createMarkdown() {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
    breaks: false,
  });

  sanitizeHtmlPlugin(md);
  headingIdPlugin(md);
  xrefPlugin(md);

  // Append a static permalink anchor to h2-h4 headings (pure HTML; CSS reveals
  // it on hover).
  md.renderer.rules.heading_close = (tokens, idx, options, env, self) => {
    const meta = tokens[idx].meta;
    let anchor = '';
    if (meta && meta.anchorId && meta.level >= 2 && meta.level <= 4) {
      anchor =
        `<a class="heading-anchor" href="#${meta.anchorId}" aria-hidden="true" tabindex="-1">#</a>`;
    }
    return anchor + self.renderToken(tokens, idx, options);
  };

  // Highlight fenced code; bare fences render as escaped plain text.
  md.renderer.rules.fence = (tokens, idx) => {
    const tok = tokens[idx];
    const info = (tok.info || '').trim();
    const lang = info.split(/\s+/)[0] || '';
    const inner = highlight(tok.content, lang);
    const langClass = lang ? ` class="language-${escapeHtml(lang)}"` : '';
    const dataLang = lang ? ` data-lang="${escapeHtml(lang)}"` : '';
    return `<pre${dataLang}><code${langClass}>${inner}</code></pre>\n`;
  };

  // Open external links safely in a new tab.
  const defaultLinkOpen =
    md.renderer.rules.link_open ||
    ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const href = tokens[idx].attrGet('href') || '';
    if (/^https?:\/\//i.test(href)) {
      tokens[idx].attrSet('target', '_blank');
      tokens[idx].attrSet('rel', 'noopener noreferrer');
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  return md;
}
