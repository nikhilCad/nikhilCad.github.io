---
title: 'Cave Gunner: Top-Down Cave Exploration'
date: 2026-12-24
tags: ["TypeScript", "Phaser", "WebGL"]
summary: "Top-down action game in Phaser 4 and TypeScript: a seeded procedural cave with six regions, bosses, reactive ground and art painted by code."
showtoc: false
draft: false
hideAuthor: true
demo:
  dir: caveGunner
  build: npm ci --no-audit --no-fund && npx vite build --base={base} --outDir={out} --emptyOutDir
  source: [src/main.ts, src/scenes/CaveScene.ts, src/Player.ts, src/Monsters.ts, src/combat/Battle.ts, src/combat/Elements.ts, src/world/cave.ts, src/world/biome.ts, src/audio/score.ts, tools/art/brush.ts]
---

Click the game to give it keyboard focus, or open it full screen. The cave comes from the `seed` URL parameter and progress is saved per seed, so open it full screen and keep that URL to continue later.

| Keys | Action |
|---|---|
| W A S D / arrows | Move |
| J / Space / click | Swing |
| K / Shift | Dash |
| L | Shoot |
| Q | Change gun |
| E, F | Use, drink |
| Tab | Map and other pages |
| M | Mute |

 - Built a top-down exploration game in **Phaser 4** and **TypeScript**, with a cave **generated from a seed** and streamed in chunks.
 - Made the ground part of combat: storm water carries lightning, ice slides, grass burns and tall grass hides the player. The same rules apply to monsters.
 - Painted the sprites with code: scripts in `tools/art/` draw every sheet.
 - Kept world generation and combat rules free of Phaser, so they are tested without a browser.
