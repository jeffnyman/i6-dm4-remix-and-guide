<!--
Copyright (C) 2026 Software Freedom Conservancy, Inc.

This file is part of The Inform 6 Programmer's Guide.

The Inform 6 Programmer's Guide gives you freedom: you can redistribute it
and/or modify it under the terms of the GNU General Public License as published
by the Free Software Foundation, either version 3 of the License, or (at your
option) any later version.

The Inform 6 Programmer's Guide is distributed in the hope that it will be
useful, but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public
License for more details.

You should have received a copy of the GNU General Public License along with The
Inform 6 Programmer's Guide. If not, see <https://www.gnu.org/licenses/>.

SPDX-FileCopyrightText: 2026 Software Freedom Conservancy, Inc.
SPDX-License-Identifier: GPL-3.0-or-later
-->

# Guide build system

This renders the Markdown sources into a responsive HTML website.

## Install and run

The only requirements are Node.js and the markdown-it package.

```bash
cd build
npm install                   # or: sudo apt install nodejs node-markdown-it
node build.mjs                # build the website -> ../dist/site
node build.mjs --serve        # build it and serve it at http://localhost:8080
```

### CLI options

```bash
node build.mjs [site] [options]

  --out <dir>       output directory        (default: ../dist)
  --guide <dir>     guide source directory  (default: ../guide)
  --theme <name>    site stylesheet theme: default | jxself  (default: default)
  --serve           after building, serve the site locally
  --port <n>        port for --serve         (default: 8080)
```

## Reading settings

Every page has an "Aa" button in the bottom-right corner that opens reading
settings: a light/dark/auto theme switch, and sliders for text size, line
spacing, letter spacing, and word spacing. The choices are saved in the
browser's localStorage and applied on every page. The script is
assets/reader.js; it drives CSS custom properties defined in assets/site.css.

The jxself theme has a single dark palette, so its build hides the theme switch
and keeps the other settings.

## Source revision stamp

The preface's Source Code section reads "This edition was built from 
{{SOURCE_VERSION}}." (in guide/front-matter/preface.md). At build time the 
`{{SOURCE_VERSION}}` placeholder is replaced with the exact revision the build 
came from, so a published page or PDF can be traced back to a precise git 
commit. For a known revision it renders as a 12-character commit abbreviation 
and the commit date, with the full 40-character hash preserved in the title 
attribute of the <code> element. A build from a working tree with uncommitted 
changes adds ", with local uncommitted changes".

The revision is resolved in this order:

1. Live git metadata - the normal case, building from a checkout.
2. git-stamp.txt - The $Format: keywords are expanded by git archive
   so a build made from a downloaded source tarball - is still stamped 
   correctly. In a normal checkout these keywords stay literal and step 1 is 
   used instead.
3. "an unknown revision" - the fallback when neither is available (for
   example, sources copied without .git and not produced by git archive), so
   a build never fails for lack of provenance. The colophon then reads "This
   edition was built from an unknown revision."
