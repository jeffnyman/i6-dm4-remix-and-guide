# Inform 6: DM4 Remix and Programmer's Guide

Two Inform 6 references in one repository. Each lives in its own folder and
works on its own.

## dm4-remix/

A remix of the Inform Designer's Manual, Fourth Edition, as plain HTML pages.
There is no build step: open `dm4-remix/index.html` in a browser, or serve the
folder with any static web server.

## inform-guide/

The Inform 6 Programmer's Guide, written in Markdown and rendered to a website
by a small Node.js build.

```bash
cd inform-guide/build
npm install
node build.mjs            # website -> inform-guide/dist/site
node build.mjs --serve    # build it and serve it at http://localhost:8080
```

See `inform-guide/README.md` for the guide itself and
`inform-guide/build/README.md` for the build options.

## Reading settings

Both sites have an "Aa" button in the bottom-right corner of every page. It
switches between light and dark themes and adjusts text size, line spacing,
letter spacing, and word spacing. Choices are saved in the browser and carry
across pages. The two sites save their settings separately.

Settings carry between pages when the site is served over HTTP. Opening the
DM4 pages straight from disk works too, except in Firefox, which treats each
local file as a separate site.
