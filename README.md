# Xinyuan Lan

A full-screen portrait drawn from 66,000 soft glowing dots. The browser samples a 3D bust with a smooth, featureless face. Dots leave a ring and arc into place, a band of light crosses the portrait once, and the head turns to follow the cursor light.

## Run it

```bash
npm install
npm run dev
```

The dev server prints a local address. The page streams the model, so the loader counts real download progress. Move the pointer once she has assembled. On a phone, drag across the portrait.

`npm run build` writes a static site to `dist/`. `npm run preview` serves that build.

## Published site

Pushes to `main` build and publish the [GitHub Pages site](https://xinnylll.github.io/Xinyuan-Lan_portfolio2/).

Vite bundles the portrait model with the site. Three.js 0.170.0 loads from jsDelivr. Reduced motion skips the flight, the shine, and the head turn.
