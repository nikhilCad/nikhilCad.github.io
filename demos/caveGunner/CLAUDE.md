# Cave Gunner
Top-down cave exploration game. Phaser 4, TypeScript, Vite.

- Read `docs/ART_DIRECTION.md` before you add or change art, effects, monsters, regions or any text the player sees. Update it in the same change if a rule changes.
- `src/world/` (except `ChunkManager.ts`), `src/combat/`, `src/motion.ts`, `src/heroPose.ts` and `src/audio/score.ts` do not import Phaser, so they can be tested without a browser. Keep it that way.
- World generation uses seeded random numbers only. Never use `Math.random()` there.
- `public/art/` is generated. Change the painters in `tools/art/` and run `npm run art -- <sheet>`.
- Checks: `npm test` and `npm run build`.
