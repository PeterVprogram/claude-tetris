# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running the game

No build step or dependencies. Open directly or serve with any static server:

```bash
open index.html                  # macOS direct open
python3 -m http.server 8000      # then visit http://localhost:8000
```

## Architecture

Three files, no framework, no bundler:

- **`index.html`** — DOM structure: `<canvas id="board">` (300×600px) for the playfield, `<canvas id="next-canvas">` (120×120px) for the preview, sidebar HUD (`#score`, `#lines`, `#level`), and a shared overlay `#overlay` for both PAUSA y FIN DEL JUEGO states.
- **`style.css`** — Dark/retro arcade theme; uses CSS variables, flexbox, and `backdrop-filter` on overlays.
- **`game.js`** — All game logic (~305 lines, `'use strict'`, no modules).

### game.js internals

| Concern | Key identifiers |
|---|---|
| Board state | `board` — `ROWS×COLS` matrix; `0` = empty, `1–7` = piece color index |
| Piece representation | `{ type, shape, x, y }` where `shape` is a 2-D matrix |
| Rotation | `rotateCW(shape)` — transpose + reverse; `tryRotate()` applies wall kicks `[0,±1,±2]` |
| Collision | `collide(shape, ox, oy)` — checks bounds and board occupancy |
| Game loop | `loop(ts)` via `requestAnimationFrame`; `dropAccum` tracks elapsed ms against `dropInterval` |
| Line clear | `clearLines()` — iterates board bottom-up, splices full rows, prepends empty row |
| Scoring | `LINE_SCORES = [0,100,300,500,800]` × `level`; hard drop +2/cell, soft drop +1/row |
| Speed | `dropInterval = max(100, 1000 − (level−1) × 90)` ms; level = `floor(lines/10) + 1` |
| Ghost piece | `ghostY()` — projects current piece down until collision; drawn at `globalAlpha = 0.2` |
| State flags | `paused`, `gameOver`, `animId` (RAF handle) |

### Game flow

`init()` → `spawn()` → `requestAnimationFrame(loop)`. Each frame: accumulate dt → auto-drop or `lockPiece()` → `draw()`. `lockPiece()` = `merge()` + `clearLines()` + `spawn()`. If `spawn()` immediately collides → `endGame()`.

### Pause menu

`P` or `Esc` calls `togglePause()`, which shows `#pause-menu` (separate from `#overlay`, which is now game over only). Code lives in the `// ==== PAUSA ====` block of game.js: Reanudar, Reiniciar (`init()`), Ver controles (toggle), Nivel inicial (1-10, saved in `localStorage['tetris-start-level']`; `init()` uses it for `level`/`dropInterval`, and level-ups are `startLevel + floor(lines/10)`). On resume `dropAccum` is reset and game keys are ignored for 150 ms (`ignoreKeysUntil`).

## Tunable constants (top of game.js)

`COLS` (10), `ROWS` (20), `BLOCK` (30 px), `COLORS` (array indexed 1–7), `LINE_SCORES`. If you change `COLS`/`ROWS`/`BLOCK`, update the canvas `width`/`height` attributes in `index.html` to match (`COLS×BLOCK` and `ROWS×BLOCK`).

### Skins

`SKINS` (bloque `// ==== SKINS ====` al final de game.js) define `retro`, `neon`, `pastel`, `pixel`; cada una tiene `colors` (índices 1–8), `background`, `gridLine` y `drawBlock(context, x, y, colorIndex, size, alpha)`. El `drawBlock()` global delega en la skin activa (`currentSkin`). `applySkin(name)` aplica el cambio sin recargar (clase `skin-*` en `body`, `--canvas-bg`/`--grid-line` inline si la skin los define, y redibuja). Selector `#skin-select`; se guarda en `localStorage` bajo `tetris-skin` (el tema claro/oscuro sigue en `tetris-theme`).

### High scores

Code lives in the `// ==== RECORDS ====` block of `game.js`. `localStorage['tetris-records']` = `{ top: [{name, score, lines, combo, date}] (max 5, sorted), bestCombo, maxLines }`; corrupted JSON falls back to empty. `clearLines()` calls `recordClear(cleared)` (combo = consecutive locks that clear >= 1 line); `endGame()` calls `showGameOverRecords()`; `init()` is now triggered by the `#start-screen` "Jugar" button (`started` flag gates keyboard input, and keys are ignored while the name input is focused). Names are rendered with `textContent`, max 12 chars.
