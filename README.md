# Noa Ellsworth

A full-screen portrait of a fictional botanist, drawn entirely from 66,000 soft glowing dots. The bust is sampled in the browser from a single untextured model. Dots leave a ring and arc into place, a band of light crosses her once, and after that the cursor is the light: it brightens whatever it is near, and her head turns to follow.

## Run it

```bash
npm install
npm run dev
```

The dev server prints a local address. The page streams the model, so the loader counts real download progress. Move the pointer once she has assembled. On a phone, drag across the portrait.

`npm run build` writes a static site to `dist/`. `npm run preview` serves that build.

## Published site

Pushes to `main` build the page and publish it with GitHub Pages:

https://xinnylll.github.io/noa-ellsworth/

The portrait loads three.js 0.170.0 and the bust from the network. Nothing is installed behind an account, and reduced motion skips the flight, the shine, and the head turn.
