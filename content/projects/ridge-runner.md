---
title: 'Ridge Runner: Jet Combat over the Alps'
date: 2026-12-23
tags: ["JavaScript", "three.js", "WebGL"]
summary: "Jet-combat game in three.js over real Swiss terrain, from Interlaken to the Jungfrau: eight missions, free flight, a full cockpit and changing weather."
showtoc: false
draft: false
hideAuthor: true
demo:
  dir: ridge-runner
  play: Play (75 MB download)
  build: npm ci --no-audit --no-fund && npx vite build --base={base} --outDir={out} --emptyOutDir
  source: [index.html, src/main.js, src/flight.js, src/combat.js, src/mission.js, src/missions.js, src/terrain.js, src/ground.js, src/forest.js, src/post.js, src/worldgen.worker.js]
---

Press Play, or open it full screen. It needs a desktop browser with a good GPU, and the first load downloads about 75 MB.

| Input | Action |
|---|---|
| Mouse | Point where to fly |
| W A S D | Stick |
| Shift / X | Throttle up / down |
| Left button / Space | Gun |
| F, G, T | Missile, flares, next target |
| C, H, M | Camera, HUD, sound |
| P / Esc | Pause |

 - Built a jet-combat game in **three.js** with an eight-mission campaign and free flight, with mouse, keyboard and gamepad input.
 - Rendered a 28 km square of the Bernese Alps from **swisstopo** height data and aerial photos, and streamed sharper ground tiles around the camera.
 - Placed real buildings, roads, cable cars and waterfalls from **OpenStreetMap** data.
 - Added a flyable cockpit view, weather, times of day, and an in-game video recorder.

Credits: terrain and imagery from the Federal Office of Topography swisstopo. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. F-16 model from [FlightGear](https://github.com/NikolaiVChr/f16), GPL-2.0. Trees and rocks from [Poly Haven](https://polyhaven.com), CC0.
