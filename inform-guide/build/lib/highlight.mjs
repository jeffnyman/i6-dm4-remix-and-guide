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

export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ---- Inform 6 --------------------------------------------------------------

// Statement / control-flow keywords and common built-in routines.
const I6_KEYWORDS = new Set([
  'box', 'break', 'continue', 'do', 'else', 'font', 'for', 'give', 'has',
  'hasnt', 'if', 'inversion', 'jump', 'move', 'new_line', 'objectloop', 'ofclass',
  'print', 'print_ret', 'quit', 'read', 'remove', 'restore', 'return', 'rfalse',
  'rtrue', 'save', 'spaces', 'string', 'style', 'switch', 'to', 'until', 'while',
  'with', 'class', 'private', 'has', 'notin', 'in', 'or', 'provides',
]);

// Top-level directives.
const I6_DIRECTIVES = new Set([
  'Abbreviate', 'Array', 'Attribute', 'Class', 'Constant', 'Default',
  'Dictionary', 'End', 'Endif', 'Extend', 'Fake_Action', 'Global', 'Ifdef',
  'Iffalse', 'Ifndef', 'Ifnot', 'Iftrue', 'Import', 'Include', 'Link',
  'Lowstring', 'Message', 'Nearby', 'Object', 'Property', 'Replace', 'Serial',
  'Statusline', 'Stub', 'Switches', 'System_file', 'Trace', 'Verb', 'Version',
  'Zcharacter', 'Undef', 'Origsource',
]);

const I6_LITERALS = new Set(['true', 'false', 'nothing', 'self', 'sender']);

const isIdentStart = (c) => /[A-Za-z_]/.test(c);
const isIdent = (c) => /[A-Za-z0-9_]/.test(c);

// Wrap escaped string content, tinting Inform's in-string escapes (^, ~, @..).
function renderI6String(raw) {
  const escaped = escapeHtml(raw);
  const withEscapes = escaped.replace(
    /(@@\d+|@\{[0-9A-Fa-f]*\}|@[^\s@]{0,2}|\^|~)/g,
    '<span class="tok-esc">$1</span>',
  );
  return `<span class="tok-str">${withEscapes}</span>`;
}

function highlightInform6(src) {
  const out = [];
  const n = src.length;
  let i = 0;
  const raw = (t) => out.push(escapeHtml(t));
  const span = (cls, t) => out.push(`<span class="${cls}">${escapeHtml(t)}</span>`);

  while (i < n) {
    const c = src[i];

    // Line comment: `!` to end of line (outside strings, handled below).
    if (c === '!') {
      let j = i + 1;
      while (j < n && src[j] !== '\n') j++;
      span('tok-comment', src.slice(i, j));
      i = j;
      continue;
    }

    // Double-quoted string.
    if (c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== '"') j++;
      if (j < n) j++; // include closing quote
      out.push(renderI6String(src.slice(i, j)));
      i = j;
      continue;
    }

    // Single-quoted dictionary word / character literal.
    if (c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== "'") j++;
      if (j < n) j++;
      span('tok-dict', src.slice(i, j));
      i = j;
      continue;
    }

    // Assembly opcode or ##Action / #constant construct.
    if (c === '@') {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
      span('tok-asm', src.slice(i, j));
      i = j;
      continue;
    }
    if (c === '#') {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(src[j])) j++;
      span('tok-meta', src.slice(i, j));
      i = j;
      continue;
    }

    // Numbers: $hex, $$binary, decimal.
    if (c === '$') {
      let j = i + 1;
      if (src[j] === '$') {
        j++;
        while (j < n && /[01]/.test(src[j])) j++;
      } else {
        while (j < n && /[0-9a-fA-F]/.test(src[j])) j++;
      }
      span('tok-num', src.slice(i, j));
      i = j;
      continue;
    }
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < n && /[0-9]/.test(src[j])) j++;
      span('tok-num', src.slice(i, j));
      i = j;
      continue;
    }

    // Identifier / keyword / directive.
    if (isIdentStart(c)) {
      let j = i;
      while (j < n && isIdent(src[j])) j++;
      const word = src.slice(i, j);
      if (I6_DIRECTIVES.has(word)) span('tok-directive', word);
      else if (I6_KEYWORDS.has(word)) span('tok-keyword', word);
      else if (I6_LITERALS.has(word)) span('tok-literal', word);
      else raw(word);
      i = j;
      continue;
    }

    // Anything else: emit one escaped character.
    raw(c);
    i++;
  }
  return out.join('');
}

// ---- C (minimal; only 8 blocks in the guide) -------------------------------

const C_KEYWORDS = new Set([
  'auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do',
  'double', 'else', 'enum', 'extern', 'float', 'for', 'goto', 'if', 'int',
  'long', 'register', 'return', 'short', 'signed', 'sizeof', 'static',
  'struct', 'switch', 'typedef', 'union', 'unsigned', 'void', 'volatile',
  'while',
]);

function highlightC(src) {
  const out = [];
  const n = src.length;
  let i = 0;
  const raw = (t) => out.push(escapeHtml(t));
  const span = (cls, t) => out.push(`<span class="${cls}">${escapeHtml(t)}</span>`);

  while (i < n) {
    const c = src[i];
    const c2 = src[i + 1];

    if (c === '/' && c2 === '*') {
      let j = i + 2;
      while (j < n && !(src[j] === '*' && src[j + 1] === '/')) j++;
      j = Math.min(n, j + 2);
      span('tok-comment', src.slice(i, j));
      i = j;
      continue;
    }
    if (c === '/' && c2 === '/') {
      let j = i + 2;
      while (j < n && src[j] !== '\n') j++;
      span('tok-comment', src.slice(i, j));
      i = j;
      continue;
    }
    if (c === '#') {
      let j = i + 1;
      while (j < n && src[j] !== '\n') j++;
      span('tok-meta', src.slice(i, j));
      i = j;
      continue;
    }
    if (c === '"' || c === "'") {
      const q = c;
      let j = i + 1;
      while (j < n && src[j] !== q) {
        if (src[j] === '\\') j++;
        j++;
      }
      if (j < n) j++;
      span('tok-str', src.slice(i, j));
      i = j;
      continue;
    }
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < n && /[0-9a-fA-FxX.]/.test(src[j])) j++;
      span('tok-num', src.slice(i, j));
      i = j;
      continue;
    }
    if (isIdentStart(c)) {
      let j = i;
      while (j < n && isIdent(src[j])) j++;
      const word = src.slice(i, j);
      if (C_KEYWORDS.has(word)) span('tok-keyword', word);
      else raw(word);
      i = j;
      continue;
    }
    raw(c);
    i++;
  }
  return out.join('');
}

// ---- dispatch --------------------------------------------------------------

// Returns highlighted inner HTML for a code block, or escaped plain text for
// languages we don't highlight. Never throws.
export function highlight(code, lang) {
  const language = (lang || '').trim().toLowerCase();
  try {
    if (language === 'inform6') return highlightInform6(code);
    if (language === 'c') return highlightC(code);
  } catch {
    /* fall through to plain */
  }
  return escapeHtml(code);
}
