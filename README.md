# Bug Brain

One gust sends Ruby tumbling from her family’s nest. In **Climbing Home**, wire her senses to her feet and follow the aphids up the Great Oak. Chapter 1 has 20 puzzles and 60 stars to collect. Inspired by Tom Morton’s *Bug Brain* (2000), the game runs in a browser with WebGL 2. **[Play on GitHub Pages](https://heyustudio.github.io/bugbrain/)**.

## How to play

- Start at the roots. Each clear opens the next branch. Scroll up the oak to see what’s ahead, tap Ruby’s portrait to find her again, or use the book to replay the opening.
- The blue symbols sense the world. The orange ladybugs walk or turn. Drag between gold dots or tap a pair to connect them.
- Tap the plus sign to add a neuron or drag one onto the board. Drag a block by its center to move it.
- Tap a block or wire to see its controls. Each active sensor gives one spark. The bolts on a neuron show how many sparks it needs to fire. Gold wires add sparks, pink wires subtract them, and two bolts double the signal. The lit trail previews the route while you adjust the slider.
- The available weights depend on the puzzle. In Crossroads Filter and Double Sparks, pink wires go into neurons.
- Solid branches carry Ruby safely. An open edge is a drop. Stay still in an owl’s shadow, even when Ruby needs to turn.
- A sensor for berries or dew lights up when Ruby stands on the matching landmark. A neuron can remember a spark by sending it back to itself on the next move.
- Tap Play to run the circuit. Tap the forest for a single step, or drag across it to rewind or advance. The lightbulb demonstrates one move on the board. Use Undo to step back an edit or Reset board to restore the starting circuit.

Each level awards a star for finishing and one each for meeting the block and move targets. You can earn those stars on different attempts. Pause to see your targets or skip a tough branch. A skip opens the next level without awarding stars. Revisit the skipped stop at any time. Clear the final puzzle to bring Ruby home, then tap the nest to replay the reunion.

The browser saves wiring, best scores, skips, story progress and sound preferences. Returning players keep the stars they earned on the six original puzzles, even where those puzzles have moved up the tree.

## Audio

The speaker button on the home screen or pause menu mutes all sound. Some browsers wait for your first tap or keypress before playing music. The owl hoots as soon as its shadow touches a branch.

The menu and map use HarumachiMusic’s *Let’s Go to the Park* (170322). The opening and reunion use *Funny Fails* (294839) and *A Feel Good Day* (423977) by the same artist. The forest loops come from freesound_community (morning, 28889), audiopapkin (day, 296528) and eryliaa (night, 451153). The owl call comes from lazychillzone (223549).

## Keyboard

Use Tab and Enter to connect dots or open a part’s controls. Focus its slider and press an arrow key to adjust it. Delete removes a focused block or wire. Left and Right step through a paused run when the slider is closed. R resets Ruby. Escape closes the current tool or opens the menu. Ctrl/Cmd+Z undoes an edit.

## Development

After installing dependencies, use `npm run dev` for the local app, `npm test` for the engine and scene tests, and `npm run build` followed by `npm run preview` to check production.

### Level geometry

Each entry in `src/game/levels.ts` defines a branch diagram, sensors, actions, goals and scenery. The arrow gives Ruby’s starting direction. A dot is open air, `#` is bark, `a` is an aphid, `b` is a berry, `d` is dew and `@` is the last aphid in the nest. Coordinates run east along positive X and south along positive Y. The four direction indices follow east, south, west and north.

The optional `starter` adds parts for new lessons. The lightbulb uses `hintSolution` to demonstrate one possible circuit. The simulator awards a win for collecting every aphid with any valid circuit, and the tests play each example to its move and block targets.

`compileTerrain` in `src/game/terrain.ts` builds the lookup used by sensors, movement and scene assembly. In `src/iso`, the renderer traces the exposed cell edges, preserves holes and rounds the bark. One grid step is one world unit. Three.js uses X and Z for the ground and Y for elevation. The camera fits the footprint. Projection and picking use the same camera at any viewport size.

Ruby’s legs sample the branch mesh. A failed run moves to the last supported point before gravity takes over. The prediction trail, fall marker and animation all use the same contact calculation. Tree decorations render behind a separate depth buffer so they cannot block a route. The forest images in `public/assets/forest` provide scenery and materials only.

New canopy layouts need no level-specific path art or camera offsets. The tests exercise generated shapes, all four exits of every playable cell, contact timing, solutions, hints and saved circuits. Later ground-based chapters can reuse the surface and camera code with their own movement rules.

Lilita One and Fredoka licenses are in `public/assets/fonts`. See [issue #2](https://github.com/heyustudio/bugbrain/issues/2) for the chapter plan. The transformer prototype remains on `archive/v1-transformer-prototype` and the `v1-transformer-prototype` tag.
