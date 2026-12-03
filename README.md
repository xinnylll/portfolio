# Xinyuan Lan

A full-screen portrait drawn from a precomputed cloud of small glowing dots. Dots leave a ring and arc into place, a band of light crosses the portrait once, and the head turns to follow the cursor light. Case-study pages stay at their original full-resolution images.

## Run it

```bash
npm install
npm run dev
```

The dev server prints a local address. The loader follows the portrait file as it downloads. Move the pointer once she has assembled. On a phone, drag across the portrait.

`npm run build` writes a static site to `dist/`. `npm run preview` serves that build. After changing the bust model, run `node scripts/bake-portrait.mjs` to rebuild `src/assets/portrait.bin`.

## Published site

Pushes to `master` build and publish the [GitHub Pages site](https://xinnylll.github.io/portfolio/).

The site bundles Three.js with the page. Reduced motion skips the flight, the shine, and the head turn.
