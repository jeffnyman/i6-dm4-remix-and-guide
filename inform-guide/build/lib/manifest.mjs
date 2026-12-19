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

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

// Part groupings, in reading order. `dir` is relative to the guide root.
const PARTS = [
  { id: 'part1', dir: 'part1-language', title: 'Part 1: The Inform 6 Language' },
  { id: 'part2', dir: 'part2-compiler', title: 'Part 2: The Inform 6 Compiler' },
  { id: 'part3', dir: 'part3-library', title: 'Part 3: The Inform Standard Library' },
  { id: 'part4', dir: 'part4-vm', title: 'Part 4: Target Virtual Machines' },
  { id: 'part5', dir: 'part5-advanced', title: 'Part 5: Advanced Topics' },
];

// Read the first level-1 heading ("# ...") from a Markdown file.
function readTitle(path, fallback) {
  try {
    const text = readFileSync(path, 'utf8');
    const m = text.match(/^#[ \t]+(.+?)[ \t]*$/m);
    if (m) return m[1].trim();
  } catch { /* fall through */ }
  return fallback;
}

// Derive a short, stable output key/basename from a source filename:
//   ch01-lexical-structure.md   -> ch01
//   appendix-a-grammar-...md     -> appendix-a
//   conventions.md               -> conventions
function outputKey(file) {
  const stem = basename(file, '.md');
  const ch = stem.match(/^(ch\d+)/i);
  if (ch) return ch[1].toLowerCase();
  const ap = stem.match(/^(appendix-[a-z])/i);
  if (ap) return ap[1].toLowerCase();
  return stem.toLowerCase();
}

function listMarkdown(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f.toLowerCase() !== 'readme.md')
    .sort((a, b) => a.localeCompare(b, 'en'));
}

// Returns the full document model.
//
//   {
//     cover:    <doc>,                 // title.md, the site home page source
//     docs:     [<doc>, ...],          // every rendered page, in reading order
//     parts:    [{title, docs:[...]}], // parts with their chapters (for nav)
//     frontMatter: [<doc>, ...],       // conventions, preface (rendered pages)
//     appendices:  [<doc>, ...],
//   }
//
// A <doc> is: { key, kind, sourcePath, outputName, title, partTitle? }
export function buildManifest(guideDir) {
  const fmDir = join(guideDir, 'front-matter');

  const cover = {
    key: 'index',
    kind: 'cover',
    sourcePath: join(fmDir, 'title.md'),
    outputName: 'index.html',
    title: readTitle(join(fmDir, 'title.md'), 'The Inform 6 Programmer’s Guide'),
  };

  // Front matter that becomes ordinary rendered pages, in reading order:
  // preface, then conventions.
  const frontMatter = [];
  for (const [file, fallback] of [
    ['preface.md', 'Preface'],
    ['conventions.md', 'Conventions Used in This Guide'],
  ]) {
    const sourcePath = join(fmDir, file);
    if (!existsSync(sourcePath)) continue;
    const key = outputKey(file);
    frontMatter.push({
      key,
      kind: 'front-matter',
      sourcePath,
      outputName: `${key}.html`,
      title: readTitle(sourcePath, fallback),
    });
  }

  const parts = [];
  for (const part of PARTS) {
    const dir = join(guideDir, part.dir);
    if (!existsSync(dir)) continue;
    const docs = listMarkdown(dir).map((file) => {
      const sourcePath = join(dir, file);
      const key = outputKey(file);
      return {
        key,
        kind: 'chapter',
        sourcePath,
        outputName: `${key}.html`,
        title: readTitle(sourcePath, key),
        partTitle: part.title,
      };
    });
    parts.push({ id: part.id, title: part.title, docs });
  }

  const apDir = join(guideDir, 'appendices');
  const appendices = existsSync(apDir)
    ? listMarkdown(apDir).map((file) => {
        const sourcePath = join(apDir, file);
        const key = outputKey(file);
        return {
          key,
          kind: 'appendix',
          sourcePath,
          outputName: `${key}.html`,
          title: readTitle(sourcePath, key),
        };
      })
    : [];

  // Reading order for prev/next navigation: front matter,
  // then every chapter part-by-part, then the appendices.
  const docs = [
    ...frontMatter,
    ...parts.flatMap((p) => p.docs),
    ...appendices,
  ];

  return { cover, docs, parts, frontMatter, appendices };
}
