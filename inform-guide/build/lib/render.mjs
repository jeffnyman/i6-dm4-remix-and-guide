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

import { readFileSync } from 'node:fs';

// Map: canonical section number -> { outputName, anchor, dockey, title, level }
export function buildSectionMap(md, docs) {
  const map = new Map();
  for (const doc of docs) {
    const src = readFileSync(doc.sourcePath, 'utf8');
    const env = { dockey: doc.key };
    md.parse(src, env);
    for (const h of env.headings || []) {
      if (!h.sec) continue;
      const key = h.sec.toUpperCase();
      if (map.has(key)) continue; // first definition wins
      map.set(key, {
        outputName: doc.outputName,
        anchor: h.id,
        dockey: doc.key,
        title: h.title,
        level: h.level,
      });
    }
  }
  return map;
}

// Render one document to article HTML for the site. `version`, if
// given, is the HTML that replaces the literal "{{SOURCE_VERSION}}" placeholder
// (used in the preface's Source Code section). The substitution runs on the
// rendered HTML - after markdown-it and its HTML sanitizer - so the injected
// markup passes through verbatim; documents without the token are unaffected.
export function renderArticle(md, doc, { sectionMap, version }) {
  const src = readFileSync(doc.sourcePath, 'utf8');
  const env = {
    dockey: doc.key,
    sectionMap,
    resolveHref(entry) {
      const samePage = entry.dockey === doc.key;
      return samePage ? `#${entry.anchor}` : `${entry.outputName}#${entry.anchor}`;
    },
  };
  let html = md.render(src, env);
  // split/join, not replace(): a literal swap that never treats the version's
  // characters as regex or "$" replacement patterns.
  if (version) html = html.split('{{SOURCE_VERSION}}').join(version);
  return { html, headings: env.headings || [] };
}
