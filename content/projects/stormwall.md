---
title: 'Stormwall: Browser Jet Combat'
date: 2026-11-16
tags: ["JavaScript", "three.js", "WebGL"]
summary: "Arcade jet-combat game in three.js: one mission inside a storm front, with raymarched volumetric clouds, screen-space rain and procedural terrain."
showtoc: false
draft: false
hideAuthor: true
demo:
  dir: jet_sim
  build: npm ci --no-audit --no-fund && npx vite build --base={base} --outDir={out} --emptyOutDir
  source: [index.html, "src/*.js", "src/shaders/*.js", src/style.css]
---

Click the game to give it keyboard focus, or open it full screen. Quality presets use the `q` URL parameter: `?q=low`, `?q=high` (default), `?q=ultra`.

 - Built an arcade flight-combat game in **three.js** with one mission: find and destroy enemy fighters hiding in a storm front, then stop a bomber strike on the air base.
 - Rendered **volumetric clouds** by raymarching a 3D noise texture driven by a 2D weather map, composited in a multi-pass render pipeline.
 - Added **screen-space rain** with a water-droplet simulation, procedural terrain, sea and sky shaders, and baked Blender models for the aircraft.
 - Wrote an arcade flight model, enemy AI (fighter, ace, bomber), missiles and guns, with keyboard and gamepad input.
