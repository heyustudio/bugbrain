# Bug Brain

Wire Ruby’s senses to her feet and help her eat every aphid. **Sunlit Canopy** is a six-level forest puzzle game inspired by Tom Morton’s *Bug Brain* (2000). It runs in a browser with WebGL 2 — **[play it on GitHub Pages](https://heyustudio.github.io/neural-networks-game/)**.

## How to play

- Pick a stop on the forest path. Ruby marks the first unsolved level.
- The blue symbols sense the world. The orange ladybugs walk or turn. Drag between gold dots or tap a pair to connect them.
- Drag a block by its center to move it. Drag spare parts onto the board to add them.
- Tap a block or wire to open its slider. Every active blue sensor gives one spark, and each lightning bolt on a neuron is one spark it needs to fire. Gold wires add sparks, pink wires subtract them, and two bolts double the signal. The lit trail previews the route while you adjust the slider.
- Solid branches carry Ruby safely. An open edge is a drop.
- Tap Play to run the circuit. Tap the forest for a single step, or drag across it to rewind or advance. The lightbulb demonstrates one move on the board. Use Undo to step back an edit or Reset board to restore the starting circuit.

Each level awards a star for finishing and two more for meeting the block and move targets. The browser saves wiring, best scores and sound preferences.

## Keyboard

Use Tab and Enter to connect dots or open a part’s controls. Focus its slider and press an arrow key to adjust it. Delete removes a focused block or wire. Left and Right step through a paused run when the slider is closed. R resets Ruby. Escape closes the current tool or opens the menu. Ctrl/Cmd+Z undoes an edit.

## Development

After installing dependencies, use `npm run dev` for the local app, `npm test` for the engine and scene tests, and `npm run build` followed by `npm run preview` to check production.

### Level geometry

Each entry in `src/game/levels.ts` defines solid grid cells, actors, goals and scenery. Coordinates run east along positive X and south along positive Y. The four direction indices follow east, south, west and north.

`compileTerrain` in `src/game/terrain.ts` builds the lookup used by sensors, movement and scene assembly. In `src/iso`, the renderer traces the exposed cell edges, preserves holes and rounds the bark. One grid step is one world unit. Three.js uses X and Z for the ground and Y for elevation. The camera fits the footprint. Projection and picking use the same camera at any viewport size.

Ruby’s legs sample the branch mesh. A failed run moves to the last supported point before gravity takes over. The prediction trail, fall marker and animation all use the same contact calculation. Tree decorations render behind a separate depth buffer so they cannot block a route. The forest images in `public/assets/forest` provide scenery and materials only.

New canopy layouts need no level-specific path art or camera offsets. The tests exercise generated shapes, all four exits of every playable cell, contact timing, solutions, hints and saved circuits. Later ground-based chapters can reuse the surface and camera code with their own movement rules.

Lilita One and Fredoka licenses are in `public/assets/fonts`. See [issue #2](https://github.com/heyustudio/neural-networks-game/issues/2) for the chapter plan. The transformer prototype remains on `archive/v1-transformer-prototype` and the `v1-transformer-prototype` tag.
